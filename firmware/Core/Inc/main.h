/**
 * @file main.h
 * @brief LoopDoctor AI - Main Header for STM32 NUCLEO-F446RE Firmware
 * @version 1.0.0
 */

#ifndef __MAIN_H
#define __MAIN_H

#ifdef __cplusplus
extern "C" {
#endif

/* Includes */
#include <stdint.h>
#include <stdbool.h>

/* Pin Definitions for STM32 NUCLEO-F446RE */
#define B1_Pin GPIO_PIN_13
#define B1_GPIO_Port GPIOC
#define B1_EXTI_IRQn EXTI15_10_IRQn

#define USART_TX_Pin GPIO_PIN_2
#define USART_TX_GPIO_Port GPIOA
#define USART_RX_Pin GPIO_PIN_3
#define USART_RX_GPIO_Port GPIOA

#define LD2_Pin GPIO_PIN_5
#define LD2_GPIO_Port GPIOA

#define MOTOR_PWM_Pin GPIO_PIN_8
#define MOTOR_PWM_GPIO_Port GPIOA

#define ENCODER_A_Pin GPIO_PIN_6
#define ENCODER_A_GPIO_Port GPIOA
#define ENCODER_B_Pin GPIO_PIN_7
#define ENCODER_B_GPIO_Port GPIOA

#define CURRENT_SENSE_Pin GPIO_PIN_0
#define CURRENT_SENSE_GPIO_Port GPIOA

/* System Clock Frequency: 180 MHz */
#define SYSTEM_CORE_CLOCK_HZ 180000000U

/* Function Prototypes */
void Error_Handler(void);

#ifdef __cplusplus
}
#endif

#endif /* __MAIN_H */
