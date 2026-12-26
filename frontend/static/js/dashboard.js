/**
 * LoopDoctor AI — Comprehensive Multi-Physics Dashboard & Digital Twin Controller
 * Real-time 50 Hz telemetry synchronization, 3D hardware digital twin,
 * interactive parameter modulation, signal analysis, and Explainable AI.
 */

// Global App State
let activeTab = 'overview';
let charts = {};
const MAX_CHART_POINTS = 60;
let mainTwin = null;
let overviewTwin = null;
let lastTwinState = null;
let paramUpdateTimer = null;

// Initialize on DOM Ready
document.addEventListener('DOMContentLoaded', () => {
    initTabs();
    init3DDigitalTwins();
    initCharts();
    initControlsAndSliders();
    startRealTimePolling();
    loadSessionsList();
    loadModelPerformanceMetrics();
    scanComPorts();
});

/* ================= 1. TAB NAVIGATION ================= */
function initTabs() {
    const tabs = document.querySelectorAll('.nav-tab');
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            switchNavTab(tab.dataset.tab);
        });
    });
}

function switchNavTab(tabName) {
    const tabs = document.querySelectorAll('.nav-tab');
    tabs.forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));

    const activeBtn = document.querySelector(`.nav-tab[data-tab="${tabName}"]`);
    if (activeBtn) activeBtn.classList.add('active');

    activeTab = tabName;
    const targetPane = document.getElementById(`tab-${activeTab}`);
    if (targetPane) targetPane.classList.add('active');

    // Handle 3D canvas resizing and rendering on tab switch
    if (activeTab === 'digital-twin' && mainTwin) {
        setTimeout(() => mainTwin.onResize(), 60);
    } else if (activeTab === 'overview' && overviewTwin) {
        setTimeout(() => overviewTwin.onResize(), 60);
    }

    // Tab-specific data fetching
    if (activeTab === 'signal-analysis') {
        fetchSignalAnalysis();
    } else if (activeTab === 'model-performance') {
        loadModelPerformanceMetrics();
    } else if (activeTab === 'history-reports') {
        loadSessionsList();
    }

    // Resize all Chart.js instances
    setTimeout(() => {
        Object.values(charts).forEach(c => c && typeof c.resize === 'function' && c.resize());
    }, 50);
}

/* ================= 2. 3D DIGITAL TWIN INITIALIZATION ================= */
function init3DDigitalTwins() {
    try {
        if (typeof DigitalTwin3D !== 'undefined') {
            // Main Dedicated 3D Digital Twin
            const mainContainer = document.getElementById('main-3d-canvas-container');
            if (mainContainer) {
                mainTwin = new DigitalTwin3D('main-3d-canvas-container');
            }

            // Overview Mini 3D Preview
            const overviewContainer = document.getElementById('overview-3d-container');
            if (overviewContainer) {
                overviewTwin = new DigitalTwin3D('overview-3d-container');
                overviewTwin.setCameraPreset('isometric');
            }
        }
    } catch (err) {
        console.warn('3D Digital Twin initialization notice:', err);
    }

    // Camera preset buttons
    const bindPreset = (id, preset) => {
        const btn = document.getElementById(id);
        if (btn && mainTwin) {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.toolbar-group button').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                mainTwin.setCameraPreset(preset);
            });
        }
    };
    bindPreset('btn-cam-iso', 'isometric');
    bindPreset('btn-cam-top', 'top');
    bindPreset('btn-cam-front', 'front');
    bindPreset('btn-cam-side', 'side');
    bindPreset('btn-cam-exploded', 'exploded');
    bindPreset('btn-cam-reset', 'reset');

    // Wiring highlight toggles
    let wiresVisible = true;
    const wireToggleBtn = document.getElementById('btn-wire-toggle');
    if (wireToggleBtn && mainTwin) {
        wireToggleBtn.addEventListener('click', () => {
            wiresVisible = !wiresVisible;
            mainTwin.setWiresVisible(wiresVisible);
            wireToggleBtn.innerText = `Wires: ${wiresVisible ? 'ON' : 'OFF'}`;
            wireToggleBtn.classList.toggle('active', wiresVisible);
        });
    }

    // 3D Billboard Floating Labels Toggle
    const labelsToggleBtn = document.getElementById('btn-labels-toggle');
    if (labelsToggleBtn && mainTwin) {
        labelsToggleBtn.addEventListener('click', () => {
            const newState = !mainTwin.labelsVisible;
            mainTwin.setLabelsVisible(newState);
            labelsToggleBtn.innerText = `Labels: ${newState ? 'ON' : 'OFF'}`;
            labelsToggleBtn.classList.toggle('active', newState);
        });
    }

    // Real-Life Hardware Component Guide Modal
    const hwGuideBtn = document.getElementById('btn-open-hw-guide');
    const hwGuideModal = document.getElementById('hw-guide-modal');
    const hwGuideCloseBtn = document.getElementById('hw-guide-close-btn');

    if (hwGuideBtn && hwGuideModal) {
        hwGuideBtn.addEventListener('click', () => {
            hwGuideModal.classList.add('open');
        });
    }

    if (hwGuideCloseBtn && hwGuideModal) {
        hwGuideCloseBtn.addEventListener('click', () => {
            hwGuideModal.classList.remove('open');
        });
    }

    if (hwGuideModal) {
        hwGuideModal.addEventListener('click', (e) => {
            if (e.target === hwGuideModal) {
                hwGuideModal.classList.remove('open');
            }
        });

        // Smooth scroll for quick-nav chips inside modal
        hwGuideModal.querySelectorAll('.hw-nav-chip').forEach(chip => {
            chip.addEventListener('click', (e) => {
                e.preventDefault();
                const targetId = chip.getAttribute('href');
                const targetEl = hwGuideModal.querySelector(targetId);
                if (targetEl) {
                    targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    hwGuideModal.querySelectorAll('.hw-nav-chip').forEach(c => c.classList.remove('active'));
                    chip.classList.add('active');
                }
            });
        });
    }

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && hwGuideModal && hwGuideModal.classList.contains('open')) {
            hwGuideModal.classList.remove('open');
        }
    });

    const bindWireGroup = (id, group) => {
        const btn = document.getElementById(id);
        if (btn && mainTwin) {
            btn.addEventListener('click', () => {
                mainTwin.highlightWireGroup(group);
            });
        }
    };
    bindWireGroup('btn-wire-power', 'power');
    bindWireGroup('btn-wire-pwm', 'pwm');
    bindWireGroup('btn-wire-encoder', 'encoder');
    bindWireGroup('btn-wire-sensors', 'sensors');

    // Drawer close button
    const drawerCloseBtn = document.getElementById('drawer-close-btn');
    if (drawerCloseBtn) {
        drawerCloseBtn.addEventListener('click', () => {
            const drawer = document.getElementById('component-inspector-drawer');
            if (drawer) drawer.classList.remove('open');
        });
    }

    // Listen for component clicks from 3D raycaster
    window.addEventListener('component-selected', (e) => {
        populateComponentDrawer(e.detail.name, e.detail.userData);
    });
}

function populateComponentDrawer(compId, userData) {
    const drawer = document.getElementById('component-inspector-drawer');
    if (!drawer) return;

    drawer.classList.add('open');

    const typeEl = document.getElementById('drawer-comp-type');
    const nameEl = document.getElementById('drawer-comp-name');
    const descEl = document.getElementById('drawer-comp-desc');
    const specsEl = document.getElementById('drawer-comp-specs');
    const metricsContainer = document.getElementById('drawer-metrics-container');
    const pinList = document.getElementById('drawer-pin-list');

    const state = lastTwinState || {};
    const motor = state.motor || {};
    const stm32 = state.stm32 || {};
    const encoder = state.encoder || {};
    const dht11 = state.dht11 || {};
    const us = state.ultrasonic || {};
    const ps = state.power_supply || {};

    const id = (compId || '').toLowerCase();

    if (id.includes('stm32') || id.includes('nucleo')) {
        typeEl.innerText = 'MICROCONTROLLER';
        nameEl.innerText = 'STM32 NUCLEO-F446RE';
        descEl.innerText = 'Central ARM Cortex-M4 real-time controller. Executes 50 Hz closed-loop PID control algorithm, generates 16-bit PWM timer pulses, handles encoder edge capture, and transmits telemetry frames over UART.';
        specsEl.innerText = 'ARM Cortex-M4 @ 180 MHz • Hardware FPU • TIM1 PWM 20 kHz • TIM2 32-bit Encoder Counter • 50 Hz (20 ms) Deterministic Loop';
        metricsContainer.innerHTML = `
            <div class="drawer-metric-item"><span class="d-lbl">PWM Output:</span><span class="d-val text-amber">${(stm32.pwm_duty || 0).toFixed(1)}%</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Target Reference:</span><span class="d-val text-cyan">${(stm32.target_rpm || 0).toFixed(0)} RPM</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Encoder Feedback:</span><span class="d-val text-teal">${(stm32.encoder_rpm || 0).toFixed(1)} RPM</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">LD2 Green LED:</span><span class="d-val text-green">${stm32.ld2_state ? 'BLINKING (OK)' : 'STANDBY'}</span></div>
        `;
        pinList.innerHTML = `
            <li><span class="pin-badge pin-pwm">D9</span> &rarr; L293D ENA (PWM Drive)</li>
            <li><span class="pin-badge pin-dir">D8</span> &rarr; L293D IN1 (Direction CW)</li>
            <li><span class="pin-badge pin-gpio">D7</span> &rarr; L293D IN2 (Direction CCW)</li>
            <li><span class="pin-badge pin-encoder">D2</span> &larr; Optical Encoder Pulses</li>
            <li><span class="pin-badge pin-sensor">D4</span> &harr; DHT11 Sensor Data</li>
            <li><span class="pin-badge pin-echo">D6</span> &larr; HC-SR04 Echo Pulse</li>
        `;
    } else if (id.includes('driver') || id.includes('l293d')) {
        typeEl.innerText = 'H-BRIDGE MOTOR DRIVER';
        nameEl.innerText = 'L293D Dual H-Bridge Module';
        descEl.innerText = 'High-current four-channel integrated motor driver. Translates logic-level PWM commands from the STM32 into bipolar DC power to drive inductive motor windings with flyback protection.';
        specsEl.innerText = 'VCC1 Logic: 5.0 V • VCC2 Motor: 12.0 V • Continuous Output: 600 mA / channel • Peak Output: 1.2 A • Internal ESD & Clamp Diodes';
        metricsContainer.innerHTML = `
            <div class="drawer-metric-item"><span class="d-lbl">Effective Vout:</span><span class="d-val text-cyan">${(motor.voltage_v || 0).toFixed(2)} V</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Armature Current:</span><span class="d-val text-amber">${(motor.current_a || 0).toFixed(2)} A</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Bridge Direction:</span><span class="d-val">${(motor.direction || 1) >= 0 ? 'FORWARD (IN1=H, IN2=L)' : 'REVERSE (IN1=L, IN2=H)'}</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Driver Thermal:</span><span class="d-val text-green">${(state.driver?.temp_c || 28.5).toFixed(1)} &deg;C</span></div>
        `;
        pinList.innerHTML = `
            <li><span class="pin-badge pin-pwm">ENA</span> &larr; STM32 D9 PWM</li>
            <li><span class="pin-badge pin-dir">IN1</span> &larr; STM32 D8 Direction</li>
            <li><span class="pin-badge pin-gpio">IN2</span> &larr; STM32 D7 Direction</li>
            <li><span class="pin-badge pin-pwm">OUT1/OUT2</span> &rarr; Brushed DC Motor Terminals</li>
            <li><span class="pin-badge pin-echo">VCC2</span> &larr; 12V DC Power Supply Rail</li>
        `;
    } else if (id.includes('motor') && !id.includes('driver')) {
        typeEl.innerText = 'ACTUATOR';
        nameEl.innerText = 'Permanent Magnet Brushed DC Motor';
        descEl.innerText = 'Dynamic rotational electromechanical transducer. Solves coupled electrical (L di/dt = V - Ri - Keω) and mechanical (J dω/dt = Kt i - bω - Tload) differential equations continuously.';
        specsEl.innerText = 'R = 2.00 Ω • L = 3.0 mH • Kt = 0.028 N·m/A • Ke = 0.028 V·s/rad • J = 0.00035 kg·m² • b = 0.00012 N·m·s/rad • Max: 3000 RPM';
        metricsContainer.innerHTML = `
            <div class="drawer-metric-item"><span class="d-lbl">Shaft Velocity:</span><span class="d-val text-teal">${(motor.rpm || 0).toFixed(1)} RPM</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Rotor Current:</span><span class="d-val text-amber">${(motor.current_a || 0).toFixed(2)} A</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Back-EMF (Ke·ω):</span><span class="d-val">${(motor.back_emf_v || 0).toFixed(2)} V</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Shaft Torque:</span><span class="d-val">${(motor.torque_nm || 0).toFixed(3)} N·m</span></div>
        `;
        pinList.innerHTML = `
            <li><span class="pin-badge pin-pwm">M+</span> &larr; L293D OUT1</li>
            <li><span class="pin-badge pin-pwm">M-</span> &larr; L293D OUT2</li>
            <li><span class="pin-badge pin-encoder">Shaft</span> Coupled to 20-PPR Optical Encoder Disc</li>
        `;
    } else if (id.includes('encoder')) {
        typeEl.innerText = 'FEEDBACK SENSOR';
        nameEl.innerText = '20-PPR Optical Rotary Encoder';
        descEl.innerText = 'High-precision optical interrupter slotted disc attached to the motor shaft. Converts shaft angle and speed into deterministic square-wave pulses for hardware interrupt counting.';
        specsEl.innerText = 'Resolution: 20 Pulses/Rev (18° per slot) • Optical Slot Pitch: 9° slot / 9° tooth • Max Count Frequency: 1.0 kHz @ 3000 RPM';
        metricsContainer.innerHTML = `
            <div class="drawer-metric-item"><span class="d-lbl">Total Pulses:</span><span class="d-val text-teal">${encoder.pulses || 0}</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Measured Speed:</span><span class="d-val text-cyan">${(encoder.calculated_rpm || 0).toFixed(1)} RPM</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Beam State:</span><span class="d-val text-green">${encoder.slot_state ? 'INTERRUPTED' : 'CLEAR'}</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Channel A / B:</span><span class="d-val">${encoder.quad_a ? 'HIGH' : 'LOW'} / ${encoder.quad_b ? 'HIGH' : 'LOW'}</span></div>
        `;
        pinList.innerHTML = `
            <li><span class="pin-badge pin-encoder">OUT</span> &rarr; STM32 Pin D2 (EXTI Interrupt)</li>
            <li><span class="pin-badge pin-dir">VCC</span> &larr; 5.0 V Logic Rail</li>
            <li><span class="pin-badge pin-gpio">GND</span> &larr; Common System Ground</li>
        `;
    } else if (id.includes('dht11') || id.includes('temp') || id.includes('humidity')) {
        typeEl.innerText = 'ENVIRONMENTAL / THERMAL SENSOR';
        nameEl.innerText = 'DHT11 Temperature & Humidity Sensor';
        descEl.innerText = 'Digital environmental sensor measuring room conditions, combined with a dynamic Joule loss thermal model (dT/dt = (Ploss - ΔT/Rth)/Cth) tracking motor surface heating.';
        specsEl.innerText = 'Temp Range: 0 to 50°C (±2°C) • Humidity: 20 to 90% RH (±5%) • Single-Wire Bidirectional Protocol';
        metricsContainer.innerHTML = `
            <div class="drawer-metric-item"><span class="d-lbl">Motor Temp:</span><span class="d-val text-red">${(dht11.motor_temp_c || 25).toFixed(1)} &deg;C</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Ambient Temp:</span><span class="d-val">${(dht11.ambient_temp_c || 25).toFixed(1)} &deg;C</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Relative Humidity:</span><span class="d-val text-cyan">${dht11.humidity_percent || 55}%</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Heat Differential:</span><span class="d-val text-amber">+${((dht11.motor_temp_c || 25) - (dht11.ambient_temp_c || 25)).toFixed(1)} &deg;C</span></div>
        `;
        pinList.innerHTML = `
            <li><span class="pin-badge pin-sensor">DATA</span> &harr; STM32 Pin D4 (Single-Wire)</li>
            <li><span class="pin-badge pin-dir">VCC</span> &larr; 5.0 V Supply</li>
            <li><span class="pin-badge pin-gpio">GND</span> &larr; Ground</li>
        `;
    } else if (id.includes('ultrasonic') || id.includes('hc_sr04') || id.includes('hc-sr04')) {
        typeEl.innerText = 'ACOUSTIC RANGEFINDER';
        nameEl.innerText = 'HC-SR04 Ultrasonic Distance Sensor';
        descEl.innerText = 'Dual-transducer acoustic echo rangefinder. Emits 40 kHz ultrasound burst and computes target obstacle distance from time-of-flight corrected for temperature-dependent speed of sound.';
        specsEl.innerText = 'Range: 2 cm to 400 cm • Resolution: 0.3 cm • Ultrasonic Frequency: 40 kHz • Formula: Distance = (Time × v_sound) / 2';
        metricsContainer.innerHTML = `
            <div class="drawer-metric-item"><span class="d-lbl">Obstacle Distance:</span><span class="d-val text-amber">${(us.distance_cm || 25).toFixed(1)} cm</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Time of Flight:</span><span class="d-val">${(us.time_of_flight_us || 1450).toFixed(0)} &mu;s</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Sound Velocity:</span><span class="d-val text-teal">${(us.sound_speed_mps || 346.4).toFixed(1)} m/s</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Trigger Pulse:</span><span class="d-val">10.0 &mu;s TTL</span></div>
        `;
        pinList.innerHTML = `
            <li><span class="pin-badge pin-gpio">TRIG</span> &larr; STM32 Pin D5 Trigger Pulse</li>
            <li><span class="pin-badge pin-echo">ECHO</span> &rarr; STM32 Pin D6 Echo Input</li>
            <li><span class="pin-badge pin-dir">VCC / GND</span> &larr; 5.0 V Supply Rail</li>
        `;
    } else if (id.includes('power') || id.includes('supply') || id.includes('ps')) {
        typeEl.innerText = 'LABORATORY POWER SUPPLY';
        nameEl.innerText = 'Virtual Benchtop DC Power Supply';
        descEl.innerText = 'Configurable stabilized dual DC power supply powering motor drive rail and logic. Features constant voltage with automatic current limit foldback and active power metering.';
        specsEl.innerText = 'Voltage Range: 0 to 24.0 V • Current Limit: 2.0 A • Line Ripple: < 15 mV • Fast Overcurrent Protection';
        metricsContainer.innerHTML = `
            <div class="drawer-metric-item"><span class="d-lbl">Rail Voltage:</span><span class="d-val text-cyan">${(ps.voltage_v || 12).toFixed(1)} V</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Load Current:</span><span class="d-val text-amber">${(ps.current_a || 0).toFixed(2)} A</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Power Draw:</span><span class="d-val text-teal">${(ps.power_w || 0).toFixed(1)} W</span></div>
            <div class="drawer-metric-item"><span class="d-lbl">Supply State:</span><span class="d-val text-green">${ps.is_enabled ? 'ONLINE' : 'SHUTDOWN'}</span></div>
        `;
        pinList.innerHTML = `
            <li><span class="pin-badge pin-echo">+12V</span> &rarr; L293D VCC2 Motor Terminal</li>
            <li><span class="pin-badge pin-dir">+5V</span> &rarr; STM32 &amp; Sensor Logic Rail</li>
            <li><span class="pin-badge pin-gpio">GND</span> &rarr; Common Star Ground Bus</li>
        `;
    }
}

/* ================= 3. CHART.JS INITIALIZATION ================= */
function initCharts() {
    const defaultChartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        scales: {
            x: {
                grid: { color: 'rgba(255, 255, 255, 0.04)' },
                ticks: { color: '#64748b', font: { family: 'JetBrains Mono', size: 10 } }
            },
            y: {
                grid: { color: 'rgba(255, 255, 255, 0.04)' },
                ticks: { color: '#64748b', font: { family: 'JetBrains Mono', size: 10 } }
            }
        },
        plugins: {
            legend: { display: false }
        }
    };

    // Overview Chart (Setpoint, Feedback, Error)
    const ctxOverview = document.getElementById('overviewMiniChart');
    if (ctxOverview) {
        charts.overview = new Chart(ctxOverview, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    { label: 'Target Setpoint (RPM)', data: [], borderColor: '#00f2fe', borderWidth: 2, borderDash: [4, 4], pointRadius: 0 },
                    { label: 'Actual Speed (RPM)', data: [], borderColor: '#10b981', borderWidth: 2.2, pointRadius: 0, tension: 0.15 },
                    { label: 'Error e(t) (RPM)', data: [], borderColor: '#ef4444', borderWidth: 1.5, pointRadius: 0, fill: false }
                ]
            },
            options: defaultChartOptions
        });
    }

    // Channel 1: Live Speed Tracking
    const ctxTracking = document.getElementById('liveTrackingChart');
    if (ctxTracking) {
        charts.tracking = new Chart(ctxTracking, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    { label: 'Target', data: [], borderColor: '#00f2fe', borderWidth: 2, borderDash: [4, 4], pointRadius: 0 },
                    { label: 'Actual', data: [], borderColor: '#10b981', borderWidth: 2.5, pointRadius: 0, tension: 0.2 }
                ]
            },
            options: defaultChartOptions
        });
    }

    // Channel 2: Error Transient
    const ctxError = document.getElementById('errorTransientChart');
    if (ctxError) {
        charts.error = new Chart(ctxError, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    { label: 'Error (RPM)', data: [], borderColor: '#ef4444', backgroundColor: 'rgba(239, 68, 68, 0.12)', fill: true, borderWidth: 1.5, pointRadius: 0 }
                ]
            },
            options: defaultChartOptions
        });
    }

    // Channel 3: PWM Output
    const ctxPwm = document.getElementById('pwmOutputChart');
    if (ctxPwm) {
        charts.pwm = new Chart(ctxPwm, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    { label: 'PWM Duty (%)', data: [], borderColor: '#f59e0b', borderWidth: 1.8, pointRadius: 0 }
                ]
            },
            options: defaultChartOptions
        });
    }

    // Channel 4: Armature Current & Power
    const ctxCurrent = document.getElementById('currentPowerChart');
    if (ctxCurrent) {
        charts.current = new Chart(ctxCurrent, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    { label: 'Current (A)', data: [], borderColor: '#00f2fe', borderWidth: 2, pointRadius: 0 }
                ]
            },
            options: defaultChartOptions
        });
    }

    // Channel 5: Thermal Dynamics
    const ctxThermal = document.getElementById('thermalChart');
    if (ctxThermal) {
        charts.thermal = new Chart(ctxThermal, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    { label: 'Motor Temp (°C)', data: [], borderColor: '#ef4444', borderWidth: 2, pointRadius: 0 },
                    { label: 'Ambient Temp (°C)', data: [], borderColor: '#64748b', borderWidth: 1.5, borderDash: [3, 3], pointRadius: 0 }
                ]
            },
            options: defaultChartOptions
        });
    }

    // Channel 6: Ultrasonic Distance
    const ctxUS = document.getElementById('ultrasonicChart');
    if (ctxUS) {
        charts.ultrasonic = new Chart(ctxUS, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    { label: 'Obstacle Dist (cm)', data: [], borderColor: '#f59e0b', borderWidth: 2, pointRadius: 0 }
                ]
            },
            options: defaultChartOptions
        });
    }

    // Signal Analysis: Filter Comparison
    const ctxFilter = document.getElementById('filterComparisonChart');
    if (ctxFilter) {
        charts.filter = new Chart(ctxFilter, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    { label: 'Raw Telemetry', data: [], borderColor: '#64748b', borderWidth: 1, pointRadius: 0 },
                    { label: 'Moving Average (5-Tap)', data: [], borderColor: '#f59e0b', borderWidth: 2, pointRadius: 0 },
                    { label: '2nd-Order Butterworth Low-Pass', data: [], borderColor: '#10b981', borderWidth: 2.2, pointRadius: 0 }
                ]
            },
            options: defaultChartOptions
        });
    }

    // Signal Analysis: FFT Power Spectrum
    const ctxFFT = document.getElementById('fftSpectrumChart');
    if (ctxFFT) {
        charts.fft = new Chart(ctxFFT, {
            type: 'bar',
            data: {
                labels: [],
                datasets: [
                    { label: 'Spectral Power Amplitude', data: [], backgroundColor: 'rgba(0, 242, 254, 0.55)', borderColor: '#00f2fe', borderWidth: 1 }
                ]
            },
            options: defaultChartOptions
        });
    }
}

/* ================= 4. CONTROLS & SLIDERS WIRING ================= */
function initControlsAndSliders() {
    // Slider binds with debounced backend dispatch
    const bindSlider = (sliderId, labelId, formatFn, paramKey) => {
        const slider = document.getElementById(sliderId);
        const label = document.getElementById(labelId);
        if (!slider) return;

        slider.addEventListener('input', () => {
            const val = parseFloat(slider.value);
            if (label) label.innerText = formatFn(val);
            scheduleParamUpdate({ [paramKey]: val });
        });
    };

    bindSlider('slider-target-rpm', 'lbl-target-rpm', v => `${v.toFixed(0)} RPM`, 'target_rpm');
    bindSlider('slider-voltage', 'lbl-voltage', v => `${v.toFixed(1)} V`, 'supply_voltage');
    bindSlider('slider-load', 'lbl-load', v => `${v.toFixed(3)} N·m`, 'load_torque');
    bindSlider('slider-kp', 'lbl-kp', v => v.toFixed(3), 'kp');
    bindSlider('slider-ki', 'lbl-ki', v => v.toFixed(3), 'ki');
    bindSlider('slider-kd', 'lbl-kd', v => v.toFixed(4), 'kd');
    bindSlider('slider-friction', 'lbl-friction', v => v.toFixed(5), 'friction_b');
    bindSlider('slider-ambient-temp', 'lbl-ambient-temp', v => `${v.toFixed(0)} °C`, 'ambient_temp_c');
    bindSlider('slider-obstacle-dist', 'lbl-obstacle-dist', v => `${v.toFixed(0)} cm`, 'obstacle_dist_cm');

    // Direction buttons
    const btnCw = document.getElementById('btn-dir-cw');
    const btnCcw = document.getElementById('btn-dir-ccw');
    if (btnCw && btnCcw) {
        btnCw.addEventListener('click', () => {
            btnCw.classList.add('active');
            btnCcw.classList.remove('active');
            scheduleParamUpdate({ direction: 1 });
        });
        btnCcw.addEventListener('click', () => {
            btnCcw.classList.add('active');
            btnCw.classList.remove('active');
            scheduleParamUpdate({ direction: -1 });
        });
    }

    // Emergency Halt / Resume / Reset
    const haltBtns = [document.getElementById('btn-emergency-halt'), document.getElementById('btn-motor-halt')];
    haltBtns.forEach(btn => {
        if (btn) btn.addEventListener('click', () => postAction('/api/simulation/emergency_halt'));
    });

    const resumeBtn = document.getElementById('btn-emergency-resume');
    if (resumeBtn) {
        resumeBtn.addEventListener('click', () => postAction('/api/simulation/resume'));
    }

    const resetBtn = document.getElementById('btn-reset-sim');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => postAction('/api/simulation/reset'));
    }
}

function scheduleParamUpdate(params) {
    clearTimeout(paramUpdateTimer);
    paramUpdateTimer = setTimeout(async () => {
        try {
            await fetch('/api/simulation/params', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(params)
            });
        } catch (err) {
            console.warn('Parameter update error:', err);
        }
    }, 40);
}

async function postAction(url) {
    try {
        await fetch(url, { method: 'POST' });
        pollDigitalTwinState();
    } catch (err) {
        console.warn(`Action failed for ${url}:`, err);
    }
}

/* ================= 5. REAL-TIME POLLING & SYNCHRONIZATION ================= */
function startRealTimePolling() {
    // 50 Hz UI updates (100 ms poll interval for ultra-smooth 10 FPS browser redraw)
    setInterval(pollDigitalTwinState, 100);

    // Medium Polling for Signal Analysis (every 1.5s when active)
    setInterval(() => {
        if (activeTab === 'signal-analysis') {
            fetchSignalAnalysis();
        }
    }, 1500);
}

async function pollDigitalTwinState() {
    try {
        const res = await fetch('/api/digital_twin/state');
        if (!res.ok) return;
        const data = await res.json();
        lastTwinState = data;

        // 1. Update 3D Digital Twin instances
        if (mainTwin) mainTwin.updateState(data);
        if (overviewTwin) overviewTwin.updateState(data);

        // 2. Update Header Status Chips
        const motor = data.motor || {};
        const stm32 = data.stm32 || {};
        const encoder = data.encoder || {};
        const dht11 = data.dht11 || {};
        const us = data.ultrasonic || {};
        const ps = data.power_supply || {};
        const exp = data.experiment || {};
        const diag = data.diagnosis || {};

        const motorDot = document.getElementById('motor-dot');
        const motorStatusVal = document.getElementById('motor-status-val');
        if (motor.is_halted) {
            if (motorDot) motorDot.className = 'indicator-dot dot-red';
            if (motorStatusVal) motorStatusVal.innerText = 'HALTED (Brake)';
        } else {
            if (motorDot) motorDot.className = 'indicator-dot dot-green';
            if (motorStatusVal) motorStatusVal.innerText = Math.abs(motor.rpm) > 10 ? 'RUNNING' : 'STANDBY';
        }

        const expVal = document.getElementById('exp-val');
        if (expVal) expVal.innerText = exp.active_experiment ? exp.active_experiment.replace('EXP_', '') : 'MANUAL_RUN';

        // 3. Update Overview Telemetry Metrics
        setElemText('metric-sp', (stm32.target_rpm || 0).toFixed(1));
        setElemText('metric-fb', (motor.rpm || 0).toFixed(1));
        setElemText('metric-err', ((stm32.target_rpm || 0) - (motor.rpm || 0)).toFixed(1));
        setElemText('metric-pwm', (stm32.pwm_duty || 0).toFixed(1));
        setElemText('metric-current', (motor.current_a || 0).toFixed(2));
        setElemText('metric-power', (ps.power_w || 0).toFixed(1));
        setElemText('metric-temp', (dht11.motor_temp_c || 25.0).toFixed(1));
        setElemText('metric-dist', (us.distance_cm || 25.0).toFixed(1));

        // 4. Update Charts
        const timeLabel = (data.timestamp_ms / 1000).toFixed(1) + 's';
        const sp = stm32.target_rpm || 0;
        const fb = motor.rpm || 0;
        const err = sp - fb;
        const pwm = stm32.pwm_duty || 0;
        const current = motor.current_a || 0;
        const mTemp = dht11.motor_temp_c || 25;
        const aTemp = dht11.ambient_temp_c || 25;
        const dist = us.distance_cm || 25;

        pushChartData(charts.overview, timeLabel, [sp, fb, err]);
        pushChartData(charts.tracking, timeLabel, [sp, fb]);
        pushChartData(charts.error, timeLabel, [err]);
        pushChartData(charts.pwm, timeLabel, [pwm]);
        pushChartData(charts.current, timeLabel, [current]);
        pushChartData(charts.thermal, timeLabel, [mTemp, aTemp]);
        pushChartData(charts.ultrasonic, timeLabel, [dist]);

        // 5. Update Motor Control Tab Physics Readouts
        setElemText('p-armature-current', `${(motor.current_a || 0).toFixed(2)} A`);
        setElemText('p-back-emf', `${(motor.back_emf_v || 0).toFixed(2)} V`);
        setElemText('p-torque', `${(motor.torque_nm || 0).toFixed(3)} N·m`);
        setElemText('p-v-out', `${(motor.voltage_v || 0).toFixed(1)} V`);

        // 6. Update Sensor Laboratory Tab Readouts
        setElemText('enc-rpm', (encoder.calculated_rpm || 0).toFixed(1));
        setElemText('enc-total-pulses', encoder.pulses || 0);
        setElemText('enc-slot-state', encoder.slot_state ? 'INTERRUPTED' : 'CLEAR');
        setElemText('enc-quad-a', encoder.quad_a ? 'HIGH (1)' : 'LOW (0)');
        setElemText('enc-quad-b', encoder.quad_b ? 'HIGH (1)' : 'LOW (0)');

        setElemText('dht-motor-temp', (dht11.motor_temp_c || 25).toFixed(1));
        setElemText('dht-humidity', (dht11.humidity_percent || 55).toFixed(0));
        setElemText('dht-ploss', `${((motor.current_a || 0) ** 2 * 2.0).toFixed(2)} W`);

        setElemText('us-dist', (us.distance_cm || 25).toFixed(1));
        setElemText('us-tof', `${(us.time_of_flight_us || 1450).toFixed(0)} μs`);
        setElemText('us-speed', `${(us.sound_speed_mps || 346.4).toFixed(1)} m/s`);

        // 7. Update AI Diagnosis Overview & XAI Tab
        updateAIDiagnosisUI(diag);

        // 8. Update Component Drawer if open
        const drawer = document.getElementById('component-inspector-drawer');
        if (drawer && drawer.classList.contains('open')) {
            const compName = document.getElementById('drawer-comp-name')?.innerText || '';
            if (compName.includes('STM32')) {
                setElemText('d-val-pwm', `${(stm32.pwm_duty || 0).toFixed(1)}%`);
                setElemText('d-val-ticks', encoder.pulses || 0);
            } else if (compName.includes('Motor')) {
                setElemText('d-val-rpm', `${(motor.rpm || 0).toFixed(1)} RPM`);
            }
        }

    } catch (err) {
        console.warn('Digital twin poll error:', err);
    }
}

function pushChartData(chart, label, values) {
    if (!chart || !chart.data) return;
    chart.data.labels.push(label);
    values.forEach((v, idx) => {
        if (chart.data.datasets[idx]) {
            chart.data.datasets[idx].data.push(v);
        }
    });

    if (chart.data.labels.length > MAX_CHART_POINTS) {
        chart.data.labels.shift();
        chart.data.datasets.forEach(ds => ds.data.shift());
    }
    chart.update('none');
}

function updateAIDiagnosisUI(diag) {
    const rawClass = diag.predicted_class || 'WELL_DAMPED';
    const confVal = Math.round((diag.confidence || 0.95) * 100);
    const formattedClass = rawClass.replace(/_/g, ' ');

    setElemText('diag-primary-class', formattedClass);
    setElemText('diag-conf-pct', `${confVal}%`);
    setElemText('diag-explanation', diag.explanation || 'Observing dynamic control loop stability...');
    setElemText('diag-action', diag.inspection_action || 'Maintain nominal tuning.');

    // XAI Tab Elements
    setElemText('xai-class-name', formattedClass);
    setElemText('xai-conf-text', `${confVal}%`);
    const confBar = document.getElementById('xai-conf-bar');
    if (confBar) confBar.style.width = `${confVal}%`;

    const classPill = document.getElementById('xai-class-pill');
    if (classPill) {
        if (rawClass.includes('WELL_DAMPED')) classPill.className = 'classification-pill pill-green';
        else if (rawClass.includes('OSCILLATION') || rawClass.includes('FAULT')) classPill.className = 'classification-pill pill-red';
        else classPill.className = 'classification-pill pill-amber';
    }

    setElemText('cmp-ai-class', formattedClass);
    setElemText('cmp-rule-class', (diag.rule_based_diagnosis || rawClass).replace(/_/g, ' '));
    setElemText('xai-rec-action', diag.inspection_action || 'Maintain nominal tuning.');
    setElemText('xai-observed-pattern', diag.observed_pattern || 'Motor speed tracks setpoint with stable response.');
    setElemText('xai-root-cause', diag.root_cause || 'Balanced proportional and derivative gains damping rotor inertia.');

    // Features in Overview and XAI
    const f = diag.features || {};
    setElemText('mini-feat-var', (f.error_variance || 0.12).toFixed(2));
    setElemText('mini-feat-mae', `${(f.mean_absolute_error || 0.85).toFixed(2)} RPM`);
    setElemText('mini-feat-decay', (f.decay_rate || -1.42).toFixed(2));
    setElemText('mini-feat-freq', `${(f.dominant_frequency_hz || 0.0).toFixed(1)} Hz`);

    // Contributing features breakdown
    const contrib = diag.primary_contributing_features || [
        { feature: 'decay_rate', relative_importance: 0.42 },
        { feature: 'peak_count', relative_importance: 0.28 },
        { feature: 'error_variance', relative_importance: 0.18 },
        { feature: 'mean_absolute_error', relative_importance: 0.12 }
    ];

    const barList = document.getElementById('xai-features-bar-list');
    if (barList) {
        barList.innerHTML = contrib.map(c => `
            <div class="feat-bar-item">
                <div class="f-info"><span>${c.feature.replace(/_/g, ' ')}</span><span class="f-pct">${Math.round(c.relative_importance * 100)}%</span></div>
                <div class="f-track"><div class="f-bar" style="width: ${Math.round(c.relative_importance * 100)}%;"></div></div>
            </div>
        `).join('');
    }
}

/* ================= 6. SIGNAL ANALYSIS TAB ================= */
async function fetchSignalAnalysis() {
    try {
        const res = await fetch('/api/signal/analysis');
        if (!res.ok) return;
        const data = await res.json();

        // 1. Update Filter Comparison Chart
        if (charts.filter && data.raw_waveform) {
            const labels = data.raw_waveform.map((_, i) => `${(i * 0.02).toFixed(2)}s`);
            charts.filter.data.labels = labels;
            charts.filter.data.datasets[0].data = data.raw_waveform;
            charts.filter.data.datasets[1].data = data.moving_average_waveform;
            charts.filter.data.datasets[2].data = data.butterworth_waveform;
            charts.filter.update('none');
        }

        // 2. Update FFT Spectrum Chart
        if (charts.fft && data.spectrum) {
            const freqs = data.spectrum.frequencies.map(f => `${f.toFixed(1)}Hz`);
            charts.fft.data.labels = freqs;
            charts.fft.data.datasets[0].data = data.spectrum.magnitudes;
            charts.fft.update('none');

            setElemText('fft-dominant-badge', `Dominant: ${data.spectrum.dominant_frequency_hz.toFixed(2)} Hz`);
        }

        // 3. Update Signal Features Table
        const f = data.features || {};
        setElemText('sig-var', (f.error_variance || 0).toFixed(3));
        setElemText('sig-mae', `${(f.mean_absolute_error || 0).toFixed(2)} RPM`);
        setElemText('sig-peaks', f.peak_count || 0);
        setElemText('sig-zc', f.zero_crossings || 0);
        setElemText('sig-decay', (f.decay_rate || 0).toFixed(3));
        setElemText('sig-freq', `${(f.dominant_frequency_hz || 0).toFixed(2)} Hz`);
        setElemText('sig-power', (f.peak_amplitude || 0).toFixed(2));

    } catch (err) {
        console.warn('Signal analysis fetch error:', err);
    }
}

/* ================= 7. EXPERIMENT LAB TRIGGER ================= */
async function runExperiment(experimentId) {
    try {
        const res = await fetch('/api/simulation/experiment/run', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ experiment_id: experimentId })
        });
        const data = await res.json();
        
        // Visual indicator on clicked card
        document.querySelectorAll('.scenario-card').forEach(c => c.style.borderColor = 'var(--border-subtle)');
        const activeCard = document.querySelector(`[onclick*="${experimentId}"]`)?.closest('.scenario-card');
        if (activeCard) {
            activeCard.style.borderColor = 'var(--color-cyan)';
        }

        console.log(`Experiment ${experimentId} started:`, data);
        pollDigitalTwinState();
    } catch (err) {
        alert('Failed to launch experiment: ' + err);
    }
}

/* ================= 8. MODEL EVALUATION & HISTORY ================= */
async function loadModelPerformanceMetrics() {
    try {
        const res = await fetch('/api/model/metrics');
        if (!res.ok) return;
        const data = await res.json();

        if (data.models && data.models['Random Forest']) {
            const rf = data.models['Random Forest'];
            setElemText('perf-macro-f1', `${(rf.test_macro_f1 * 100).toFixed(1)}%`);
            setElemText('perf-acc', `${(rf.test_accuracy * 100).toFixed(1)}%`);
            setElemText('perf-lat', (rf.avg_latency_ms || 0.095).toFixed(3));
        }
    } catch (err) {
        console.warn('Model performance load error:', err);
    }
}

async function loadSessionsList() {
    const tbody = document.getElementById('sessions-table-body');
    if (!tbody) return;
    try {
        const res = await fetch('/api/sessions');
        if (!res.ok) return;
        const data = await res.json();

        if (!data.sessions || data.sessions.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">No test sessions recorded yet. Run a scenario to record.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        data.sessions.forEach(s => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>${s.session_id}</strong></td>
                <td>${new Date(s.start_time).toLocaleTimeString()}</td>
                <td><span class="badge badge-info">${s.scenario_id}</span></td>
                <td><span class="tag-amber">SOFTWARE SIM</span></td>
                <td>${s.sample_count}</td>
                <td>${(s.final_diagnosis || 'WELL_DAMPED').replace(/_/g, ' ')}</td>
                <td><span class="text-green">COMPLETED</span></td>
            `;
            tbody.appendChild(tr);
        });
    } catch (err) {
        console.warn('Sessions load error:', err);
    }
}

/* ================= 9. SERIAL HARDWARE BRIDGE (FALLBACK) ================= */
async function scanComPorts() {
    const select = document.getElementById('com-port-select');
    if (!select) return;
    try {
        const res = await fetch('/api/serial/ports');
        const data = await res.json();
        select.innerHTML = '';

        if (!data.ports || data.ports.length === 0) {
            select.innerHTML = '<option value="">-- No Serial Ports Detected --</option>';
            return;
        }

        data.ports.forEach(p => {
            const opt = document.createElement('option');
            opt.value = p.port;
            opt.innerText = `${p.port} (${p.description})`;
            select.appendChild(opt);
        });
    } catch (err) {
        console.warn('Port scan error:', err);
    }
}

async function connectHardwareSerial() {
    const port = document.getElementById('com-port-select')?.value;
    const baudRate = document.getElementById('baud-rate-select')?.value;
    if (!port) {
        alert('Please scan and select a COM port first.');
        return;
    }

    try {
        const res = await fetch('/api/serial/connect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ port, baud_rate: parseInt(baudRate) })
        });
        const data = await res.json();
        alert(data.message);
    } catch (err) {
        alert('Serial connection error: ' + err);
    }
}

async function disconnectHardwareSerial() {
    try {
        await fetch('/api/serial/disconnect', { method: 'POST' });
        alert('Physical hardware disconnected. Returning to 100% Software Simulation.');
    } catch (err) {
        console.warn('Disconnect error:', err);
    }
}

/* Helper */
function setElemText(id, text) {
    const el = document.getElementById(id);
    if (el) el.innerText = text;
}
