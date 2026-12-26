/**
 * @file pid_controller.c
 * @brief LoopDoctor AI - Closed-Loop PID Controller Implementation
 */

#include "pid_controller.h"
#include <math.h>

void PID_Init(PID_Controller_t* pid, float Kp, float Ki, float Kd, float dt) {
    if (!pid) return;
    pid->Kp = Kp;
    pid->Ki = Ki;
    pid->Kd = Kd;
    pid->dt = (dt > 0.001f) ? dt : 0.02f;
    pid->integral = 0.0f;
    pid->prev_error = 0.0f;
    pid->prev_derivative = 0.0f;
    pid->out_min = MIN_PWM_DUTY_PERCENT;
    pid->out_max = MAX_PWM_DUTY_PERCENT;
    pid->max_integral = 50.0f;
    pid->is_saturated = false;
    pid->is_safe_halted = false;
}

void PID_Reset(PID_Controller_t* pid) {
    if (!pid) return;
    pid->integral = 0.0f;
    pid->prev_error = 0.0f;
    pid->prev_derivative = 0.0f;
    pid->is_saturated = false;
    pid->is_safe_halted = false;
}

float PID_Update(PID_Controller_t* pid, float setpoint, float feedback) {
    if (!pid) return 0.0f;

    /* Hard Safety Check: If halted, immediately force zero output */
    if (pid->is_safe_halted) {
        return 0.0f;
    }

    /* Setpoint Clamping to physically safe limits */
    if (setpoint > MAX_SETPOINT_RPM) setpoint = MAX_SETPOINT_RPM;
    if (setpoint < MIN_SETPOINT_RPM) setpoint = MIN_SETPOINT_RPM;

    /* Error calculation */
    float error = setpoint - feedback;

    /* 1. Proportional Term */
    float P_out = pid->Kp * error;

    /* 2. Integral Term with Anti-Windup Clamping */
    if (!pid->is_saturated || (error * pid->integral < 0.0f)) {
        pid->integral += error * pid->dt;
        /* Anti-windup limit */
        if (pid->integral > pid->max_integral) pid->integral = pid->max_integral;
        else if (pid->integral < -pid->max_integral) pid->integral = -pid->max_integral;
    }
    float I_out = pid->Ki * pid->integral;

    /* 3. Derivative Term with 1st-order Low-Pass Filter (alpha = 0.7) */
    float raw_derivative = (error - pid->prev_error) / pid->dt;
    float filtered_derivative = 0.7f * raw_derivative + 0.3f * pid->prev_derivative;
    float D_out = pid->Kd * filtered_derivative;

    pid->prev_error = error;
    pid->prev_derivative = filtered_derivative;

    /* Total Output */
    float output = P_out + I_out + D_out;

    /* Actuator Saturation Clamping */
    if (output >= pid->out_max) {
        output = pid->out_max;
        pid->is_saturated = true;
    } else if (output <= pid->out_min) {
        output = pid->out_min;
        pid->is_saturated = true;
    } else {
        pid->is_saturated = false;
    }

    return output;
}

void PID_SetGains(PID_Controller_t* pid, float Kp, float Ki, float Kd) {
    if (!pid) return;
    /* Host bounds validation */
    if (Kp >= 0.0f && Kp <= 10.0f) pid->Kp = Kp;
    if (Ki >= 0.0f && Ki <= 20.0f) pid->Ki = Ki;
    if (Kd >= 0.0f && Kd <= 2.0f)  pid->Kd = Kd;
}

void PID_EmergencyHalt(PID_Controller_t* pid) {
    if (!pid) return;
    pid->is_safe_halted = true;
    pid->integral = 0.0f;
}
