/**
 ******************************************************************************
 * @file           : main.c
 * @brief          : LoopDoctor AI - Intelligent Control-Loop Oscillation Detector
 *                   Firmware Target: STM32 NUCLEO-F446RE (ARM Cortex-M4 @ 180MHz)
 ******************************************************************************
 */

/* USER CODE BEGIN Includes */
#include "main.h"
#include "telemetry_protocol.h"
#include "pid_controller.h"
#include <stdio.h>
#include <string.h>
#include <math.h>
/* USER CODE END Includes */

/* USER CODE BEGIN PV */
/* Global Controller and Protocol Instances */
PID_Controller_t hpid;
TelemetryFrame_t current_telemetry;
uint32_t telemetry_sequence = 0;
volatile bool sampling_tick_flag = false;
volatile uint32_t system_tick_ms = 0;

/* Telemetry Buffers */
char tx_buffer[MAX_UART_TX_BUFFER_SIZE];
char rx_buffer[MAX_UART_RX_BUFFER_SIZE];
uint16_t rx_index = 0;

/* Operational States */
typedef enum {
    MODE_PHYSICAL_HARDWARE = 0,
    MODE_ON_CHIP_EMULATION = 1
} OperatingMode_t;

OperatingMode_t current_operating_mode = MODE_ON_CHIP_EMULATION;

/* Target Setpoint and Internal State */
float target_setpoint_rpm = 1500.0f;
float motor_speed_rpm = 0.0f;
float motor_speed_derivative = 0.0f;
/* USER CODE END PV */

/* Private function prototypes -----------------------------------------------*/
void SystemClock_Config(void);
static void MX_GPIO_Init(void);
static void MX_USART2_UART_Init(void);
static void MX_TIM1_Init(void);
static void MX_TIM3_Init(void);
static void MX_TIM6_Init(void);

/* USER CODE BEGIN 0 */
/**
 * @brief  50 Hz Periodic Timer Callback (Sample interval: 20 ms)
 */
void HAL_TIM_PeriodElapsedCallback(void) {
    sampling_tick_flag = true;
    system_tick_ms += TELEMETRY_SAMPLE_INTERVAL_MS;
}

/**
 * @brief  Process Host Command and return ACK / REJECT
 */
void Process_Incoming_Host_Command(const char* rx_cmd_str) {
    HostCommand_t cmd;
    if (Telemetry_ParseHostCommand(rx_cmd_str, &cmd)) {
        if (cmd.protocol_version != PROTOCOL_VERSION) {
            uint16_t len = Telemetry_FormatAck(cmd.sequence, CMD_REJECT_INVALID_VERSION, "Version Mismatch", tx_buffer, sizeof(tx_buffer));
            // Transmit ACK
            return;
        }

        if (strcmp(cmd.command_type, "SAFE_DEFAULT") == 0) {
            PID_EmergencyHalt(&hpid);
            target_setpoint_rpm = 0.0f;
            Telemetry_FormatAck(cmd.sequence, CMD_ACK_OK, "Safe Default Applied", tx_buffer, sizeof(tx_buffer));
        } else if (strcmp(cmd.command_type, "RETEST") == 0) {
            PID_Reset(&hpid);
            motor_speed_rpm = 0.0f;
            Telemetry_FormatAck(cmd.sequence, CMD_ACK_OK, "Retest Sequence Started", tx_buffer, sizeof(tx_buffer));
        } else {
            Telemetry_FormatAck(cmd.sequence, CMD_ACK_OK, "Command Acknowledged", tx_buffer, sizeof(tx_buffer));
        }
    }
}
/* USER CODE END 0 */

/**
  * @brief  The application entry point.
  * @retval int
  */
int main(void) {
    /* USER CODE BEGIN 1 */
    /* USER CODE END 1 */

    /* MCU Configuration--------------------------------------------------------*/
    /* Reset of all peripherals, Initializes the Flash interface and the Systick. */
    // HAL_Init();

    /* Configure the system clock to 180 MHz */
    // SystemClock_Config();

    /* Initialize all configured peripherals */
    // MX_GPIO_Init();
    // MX_USART2_UART_Init();
    // MX_TIM1_Init();
    // MX_TIM3_Init();
    // MX_TIM6_Init();

    /* USER CODE BEGIN 2 */
    /* Initialize LoopDoctor PID Controller with conservative tuning */
    PID_Init(&hpid, 0.08f, 0.02f, 0.005f, 0.02f);
    Telemetry_Init();

    // HAL_TIM_Base_Start_IT(&htim6);      /* Start 50 Hz Periodic Sample Timer */
    // HAL_TIM_PWM_Start(&htim1, TIM_CHANNEL_1); /* Start 20 kHz Motor PWM */
    // HAL_TIM_Encoder_Start(&htim3, TIM_ENCODERMODE_TI12); /* Start Encoder */

    /* Status Indication */
    // HAL_GPIO_WritePin(LD2_GPIO_Port, LD2_Pin, GPIO_PIN_SET);
    /* USER CODE END 2 */

    /* Infinite loop */
    /* USER CODE BEGIN WHILE */
    while (1) {
        if (sampling_tick_flag) {
            sampling_tick_flag = false;

            /* 1. Acquire Feedback */
            if (current_operating_mode == MODE_PHYSICAL_HARDWARE) {
                /* Read physical encoder counter */
                // int16_t encoder_delta = (int16_t)__HAL_TIM_GET_COUNTER(&htim3);
                // __HAL_TIM_SET_COUNTER(&htim3, 0);
                // motor_speed_rpm = (float)encoder_delta * (60.0f / (PPR * 0.02f));
            } else {
                /* On-chip emulation of 2nd order response: y'' + 2*zeta*wn*y' + wn^2*y = wn^2*sp */
                float zeta = 0.707f;
                float wn = 10.0f;
                float dt = 0.02f;
                float yddot = (wn * wn) * (target_setpoint_rpm - motor_speed_rpm) - 2.0f * zeta * wn * motor_speed_derivative;
                motor_speed_derivative += yddot * dt;
                motor_speed_rpm += motor_speed_derivative * dt;
                if (motor_speed_rpm < 0.0f) motor_speed_rpm = 0.0f;
            }

            /* 2. Compute PID Control Action */
            float pwm_output = PID_Update(&hpid, target_setpoint_rpm, motor_speed_rpm);
            float controller_output = pwm_output / 100.0f;

            /* 3. Apply PWM Actuation to Hardware Timer */
            if (current_operating_mode == MODE_PHYSICAL_HARDWARE) {
                // uint32_t ccr_val = (uint32_t)(fabsf(pwm_output) * (htim1.Init.Period / 100.0f));
                // __HAL_TIM_SET_COMPARE(&htim1, TIM_CHANNEL_1, ccr_val);
            }

            /* 4. Package Structured Telemetry Frame */
            current_telemetry.protocol_version = PROTOCOL_VERSION;
            current_telemetry.sequence = telemetry_sequence++;
            current_telemetry.timestamp_ms = system_tick_ms;
            current_telemetry.setpoint = target_setpoint_rpm;
            current_telemetry.feedback = motor_speed_rpm;
            current_telemetry.error = target_setpoint_rpm - motor_speed_rpm;
            current_telemetry.controller_output = controller_output;
            current_telemetry.pwm = pwm_output;
            current_telemetry.current = fabsf(controller_output) * 0.8f + 0.05f;
            current_telemetry.sample_interval_ms = TELEMETRY_SAMPLE_INTERVAL_MS;
            strcpy(current_telemetry.scenario_id, (current_operating_mode == MODE_PHYSICAL_HARDWARE) ? "PHYSICAL_RIG" : "MCU_EMULATION");
            strcpy(current_telemetry.safety_state, hpid.is_safe_halted ? "SAFE_HALT" : "READY");
            current_telemetry.saturation_status = hpid.is_saturated;

            /* 5. Transmit Non-Blocking UART Telemetry */
            uint16_t tx_len = Telemetry_SerializeFrame(&current_telemetry, tx_buffer, sizeof(tx_buffer));
            if (tx_len > 0) {
                // HAL_UART_Transmit(&huart2, (uint8_t*)tx_buffer, tx_len, 10);
            }
        }
        /* USER CODE END WHILE */

        /* USER CODE BEGIN 3 */
    }
    /* USER CODE END 3 */
}
