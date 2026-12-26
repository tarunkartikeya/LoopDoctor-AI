# LoopDoctor AI — STM32 Firmware Guide (NUCLEO-F446RE)

## 1. Overview
This firmware runs on the **STM32 NUCLEO-F446RE** development board (ARM Cortex-M4 @ 180 MHz). It implements:
- High-rate closed-loop PID control and encoder acquisition at 50 Hz.
- 20 kHz Complementary Timer PWM motor driver actuation (`TIM1_CH1` on `PA8`).
- Non-blocking line-delimited JSON telemetry over `USART2` (115200 8N1 via ST-LINK Virtual COM Port on `PA2/PA3`).
- Host command parser with safety authorization and bidirectional ACK/REJECT codes.
- Local autonomous safety fallback (safe clamping, watchdog, and graceful emergency halt).

---

## 2. STM32CubeMX Peripheral & Pinout Configuration

| Peripheral | Mode / Setting | Pin Mapping | Purpose |
| :--- | :--- | :--- | :--- |
| **RCC** | Crystal / Ceramic Resonator (HSE 8 MHz) | `PH0-OSC_IN`, `PH1-OSC_OUT` | 180 MHz PLL Clock Source |
| **SYS** | Serial Wire Debug (SWD) + SysTick | `PA13-SWDIO`, `PA14-SWCLK` | Debugging & Flashing via ST-LINK |
| **USART2** | Asynchronous, 115200 Baud, 8N1 | `PA2 (TX)`, `PA3 (RX)` | USB Virtual COM Port Telemetry Link |
| **TIM1** | PWM Generation CH1 (20 kHz) | `PA8 (TIM1_CH1)` | Motor H-Bridge Speed Control Signal |
| **TIM3** | Encoder Mode (`TIM_ENCODERMODE_TI12`) | `PA6 (TIM3_CH1)`, `PA7 (TIM3_CH2)` | Quadrature Speed Feedback Acquisition |
| **TIM6** | Base Timer with Interrupt (50 Hz / 20 ms) | Internal Interrupt `TIM6_DAC_IRQn` | Periodic Control Loop & Telemetry Sampling |
| **GPIO** | Output Push-Pull | `PA5 (LD2_Pin)` | On-board Green Status LED |
| **GPIO** | Input with Pull-Up / EXTI | `PC13 (B1_Pin)` | Blue User Pushbutton |

### Clock Tree Configuration (STM32CubeMX)
1. **Input:** 8 MHz HSE from ST-LINK MCO.
2. **PLL Source:** HSE $\rightarrow$ `PLLM = /8`, `PLLN = *360`, `PLLP = /2`.
3. **SYSCLK:** 180 MHz (Maximum Cortex-M4 performance).
4. **AHB Prescaler:** `/1` (180 MHz).
5. **APB1 Prescaler:** `/4` (45 MHz, Timers @ 90 MHz).
6. **APB2 Prescaler:** `/2` (90 MHz, Timers @ 180 MHz).

---

## 3. Step-by-Step STM32CubeIDE Project Creation

1. Open **STM32CubeIDE** $\rightarrow$ `File` $\rightarrow$ `New` $\rightarrow$ `STM32 Project`.
2. Select **Board Selector** tab $\rightarrow$ Search `NUCLEO-F446RE` $\rightarrow$ Click Next.
3. Project Name: `LoopDoctor_Firmware` $\rightarrow$ Targeted Language: `C` $\rightarrow$ Finish.
4. When prompted *"Initialize all peripherals with default mode?"*, select **Yes**.
5. In the `.ioc` Device Configuration Tool:
   - Configure **TIM1** as PWM Generation on CH1 (`PA8`). Set `Prescaler = 0`, `Counter Period = 8999` (for 20 kHz PWM from 180 MHz APB2).
   - Configure **TIM3** as Combined Channels $\rightarrow$ `Encoder Mode` on `PA6/PA7`.
   - Configure **TIM6** with `Prescaler = 899`, `Counter Period = 1999` (for 50 Hz tick from 90 MHz APB1 timer clock). Enable `TIM6 global interrupt` in NVIC.
   - Configure **USART2** to `115200 Baud Rate`, `8 Bits`, `None Parity`, `1 Stop Bit`.
6. Click `Project` $\rightarrow$ `Generate Code` (`Ctrl + S`).
7. Copy:
   - `pid_controller.h` and `telemetry_protocol.h` into `Core/Inc/`
   - `pid_controller.c` and `telemetry_protocol.c` into `Core/Src/`
   - Copy the custom user blocks from our `firmware/Core/Src/main.c` into the generated `main.c` between `/* USER CODE BEGIN ... */` and `/* USER CODE END ... */`.

---

## 4. Building and Flashing

1. Connect the STM32 NUCLEO-F446RE to your Windows laptop using a USB mini-B cable.
2. In STM32CubeIDE, click **Project** $\rightarrow$ **Build All** (`Ctrl + B`). Verify `0 errors, 0 warnings`.
3. Click **Run** $\rightarrow$ **Debug** or **Run** (`Ctrl + F11`).
4. ST-LINK will flash the binary and start execution. The green LED `LD2` on `PA5` will illuminate.

---

## 5. Verification via Python Host

1. In your Python terminal, run:
   ```powershell
   python -m backend.app
   ```
2. Open `http://127.0.0.1:5000` $\rightarrow$ Go to **System & Ports** tab $\rightarrow$ Click **Scan Ports**.
3. Select `STMicroelectronics STLink Virtual COM Port (COMx)` and click **Connect STM32**.
4. Telemetry frames will begin streaming in real time to the live Chart.js graphs and ML diagnostics engine.
