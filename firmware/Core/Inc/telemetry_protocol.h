/**
 * @file telemetry_protocol.h
 * @brief LoopDoctor AI - STM32 NUCLEO-F446RE Telemetry & Safe Command Protocol
 * @version 1.0.0
 */

#ifndef INC_TELEMETRY_PROTOCOL_H_
#define INC_TELEMETRY_PROTOCOL_H_

#include <stdint.h>
#include <stdbool.h>

#define PROTOCOL_VERSION 1
#define TELEMETRY_SAMPLE_INTERVAL_MS 20
#define MAX_UART_TX_BUFFER_SIZE 256
#define MAX_UART_RX_BUFFER_SIZE 128

/* Telemetry Measurement Frame */
typedef struct {
    uint8_t protocol_version;
    uint32_t sequence;
    uint32_t timestamp_ms;
    float setpoint;
    float feedback;
    float error;
    float controller_output;
    float pwm;
    float current;
    uint16_t sample_interval_ms;
    char scenario_id[20];
    char safety_state[16];
    bool saturation_status;
} TelemetryFrame_t;

/* Host Command Packet */
typedef struct {
    uint8_t protocol_version;
    uint32_t sequence;
    char command_type[24];
    float parameter_val;
    uint32_t expiry_timestamp_ms;
} HostCommand_t;

/* MCU Command Acknowledge / Reject Reason Codes */
typedef enum {
    CMD_ACK_OK = 0,
    CMD_REJECT_INVALID_VERSION = 1,
    CMD_REJECT_OUT_OF_BOUNDS = 2,
    CMD_REJECT_EXPIRED = 3,
    CMD_REJECT_UNAUTHORIZED = 4,
    CMD_REJECT_MALFORMED = 5
} CmdAckCode_t;

/* Function Prototypes */
void Telemetry_Init(void);
uint16_t Telemetry_SerializeFrame(const TelemetryFrame_t* frame, char* output_buf, uint16_t max_len);
bool Telemetry_ParseHostCommand(const char* json_str, HostCommand_t* cmd);
uint16_t Telemetry_FormatAck(uint32_t seq, CmdAckCode_t code, const char* reason, char* output_buf, uint16_t max_len);

#endif /* INC_TELEMETRY_PROTOCOL_H_ */
