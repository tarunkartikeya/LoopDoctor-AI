/**
 * @file pid_controller.h
 * @brief LoopDoctor AI - Closed-Loop PID Controller with Hard Safety Limits
 * @version 1.0.0
 */

#ifndef INC_PID_CONTROLLER_H_
#define INC_PID_CONTROLLER_H_

#include <stdint.h>
#include <stdbool.h>

#define MAX_SETPOINT_RPM 3000.0f
#define MIN_SETPOINT_RPM 0.0f
#define MAX_PWM_DUTY_PERCENT 100.0f
#define MIN_PWM_DUTY_PERCENT -100.0f
#define MAX_CURRENT_LIMIT_AMPS 2.5f

typedef struct {
    float Kp;               /* Proportional Gain */
    float Ki;               /* Integral Gain */
    float Kd;               /* Derivative Gain */
    float integral;         /* Accumulated Integral State */
    float prev_error;       /* Previous Error for Derivative */
    float prev_derivative;  /* Filtered Derivative State */
    float dt;               /* Sample time step in seconds */
    float out_min;          /* Lower actuator limit (-100.0%) */
    float out_max;          /* Upper actuator limit (+100.0%) */
    float max_integral;     /* Anti-windup clamping threshold */
    bool is_saturated;      /* Actuator saturation flag */
    bool is_safe_halted;    /* Emergency safe halt flag */
} PID_Controller_t;

/* Function Prototypes */
void PID_Init(PID_Controller_t* pid, float Kp, float Ki, float Kd, float dt);
void PID_Reset(PID_Controller_t* pid);
float PID_Update(PID_Controller_t* pid, float setpoint, float feedback);
void PID_SetGains(PID_Controller_t* pid, float Kp, float Ki, float Kd);
void PID_EmergencyHalt(PID_Controller_t* pid);

#endif /* INC_PID_CONTROLLER_H_ */
