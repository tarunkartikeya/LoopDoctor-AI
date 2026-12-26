/**
 * LoopDoctor AI - Photorealistic 3D Virtual Digital Twin Laboratory Engine
 * Built with Three.js and OrbitControls.
 *
 * Photorealistic Real-Life Hardware Models:
 * 1. STM32 NUCLEO-F446RE: White FR-4 PCB with crisp silkscreen, LQFP-64 MCU with 64 gull-wing pins,
 *    metal-can crystal, tactile Blue B1 User & Black B2 Reset buttons, mini-USB port, Morpho headers,
 *    and blinking LD2 heartbeat LED.
 * 2. L293D Motor Driver Module: Blue PCB with silkscreen, DIP-16 IC in socket, green screw terminal blocks
 *    with slotted screw heads, aluminum electrolytic capacitor with scored top, and direction LEDs.
 * 3. 12V Brushed DC Motor: Zinc-plated brushed steel can with vent cutouts, front brass sleeve bearing collar,
 *    M3 screws, rotating D-cut ground steel shaft, black rear brush cap with solder eyelets and hookup wires.
 * 4. Precision Optical Rotary Encoder: 20-PPR slotted wheel with brass hub and set-screw, U-shaped
 *    photo-interrupter module with IR lens, trimmer potentiometer, and pulse LED.
 * 5. DHT11 Sensor: Signature sky-blue molded plastic case with 4 vertical ventilation louvers,
 *    embossed "DHT11" text, breakout PCB and male header pins.
 * 6. HC-SR04 Ultrasonic Sensor: Blue PCB, dual aluminum cylindrical transducers with protective wire mesh
 *    and "T" / "R" acoustic stamps, 4MHz quartz crystal, and animated spherical acoustic wavefronts.
 * 7. Benchtop DC Power Supply: Dark charcoal powder-coated steel instrument cabinet, dynamic glowing
 *    digital LED 7-segment readouts for Voltage (V) and Current (A), knurled rotary knobs, and banana posts.
 * 8. Real-Life Wiring & Environment: ESD anti-static rubber workbench mat with grid markings, flexible
 *    jumper wires with black Dupont 2.54mm connector boots, studio lighting and soft shadows.
 */

class DigitalTwin3D {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        if (!this.container) return;

        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.controls = null;
        this.animFrameId = null;

        // Interactive 3D Objects
        this.selectableObjects = [];
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        this.selectedComponent = null;

        // Animated Component Handles
        this.motorShaft = null;
        this.encoderDisc = null;
        this.ultrasonicRings = [];
        this.stm32Led = null;
        this.stm32LedMat = null;
        this.driverLed1Mat = null;
        this.driverLed2Mat = null;
        this.encoderLedMat = null;
        this.powerSupplyScreenMesh = null;
        this.psCanvas = null;
        this.psTexture = null;
        this.targetObstacle = null;
        this.wireHarnesses = [];

        // Component Mesh Handles for 3D Interaction & Billboards
        this.meshNucleo = null;
        this.meshDriver = null;
        this.meshMotor = null;
        this.meshEncoder = null;
        this.meshDHT11 = null;
        this.meshHCSR04 = null;
        this.meshPowerSupply = null;

        // Floating 3D Billboard Callout Labels
        this.componentLabels = [];
        this.labelsVisible = true;

        // Dynamic State Cache
        this.latestState = null;
        this.shaftRotationAngle = 0.0;
        this.isWireHighlightMode = false;

        this.init();
    }

    init() {
        const width = this.container.clientWidth || 800;
        const height = this.container.clientHeight || 500;

        // 1. Scene & Background
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x0a0e17);
        this.scene.fog = new THREE.FogExp2(0x0a0e17, 0.012);

        // 2. Camera
        this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
        this.camera.position.set(0, 16, 26);

        // 3. Renderer with antialiasing & high quality shadows
        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.15;
        this.container.appendChild(this.renderer.domElement);

        // 4. OrbitControls
        if (typeof THREE.OrbitControls !== 'undefined') {
            this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
            this.controls.enableDamping = true;
            this.controls.dampingFactor = 0.06;
            this.controls.maxPolarAngle = Math.PI / 2 - 0.02; // Keep camera above workbench
            this.controls.minDistance = 6;
            this.controls.maxDistance = 45;
            this.controls.target.set(0, 1.5, 0);
        }

        // 5. Studio Multi-Point Physical Lighting Setup
        this.setupLighting();

        // 6. Build Photorealistic Real-Life Hardware Assemblies
        this.buildLaboratoryWorkbench();
        this.buildSTM32Nucleo();
        this.buildL293DMotorDriver();
        this.buildDCMotorAndEncoder();
        this.buildDHT11Sensor();
        this.buildHCSR04Sensor();
        this.buildPowerSupplyUnit();
        this.buildWireHarnesses();
        this.buildBillboardLabels();

        // 7. Event Listeners
        window.addEventListener('resize', () => this.onWindowResize());
        this.renderer.domElement.addEventListener('pointerdown', (e) => this.onPointerDown(e));

        // 8. Start Render Loop
        this.animate = this.animate.bind(this);
        this.animate();
    }

    /* ========================================================================= */
    /* LIGHTING SETUP                                                           */
    /* ========================================================================= */
    setupLighting() {
        // Natural ambient light
        const ambient = new THREE.AmbientLight(0xdbeafe, 0.65);
        this.scene.add(ambient);

        // Key light: overhead warm-white studio light casting crisp soft shadows
        const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
        keyLight.position.set(10, 25, 14);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.width = 2048;
        keyLight.shadow.mapSize.height = 2048;
        keyLight.shadow.camera.near = 0.5;
        keyLight.shadow.camera.far = 60;
        const d = 16;
        keyLight.shadow.camera.left = -d;
        keyLight.shadow.camera.right = d;
        keyLight.shadow.camera.top = d;
        keyLight.shadow.camera.bottom = -d;
        keyLight.shadow.bias = -0.0005;
        this.scene.add(keyLight);

        // Fill light: soft cool-white light from front-left
        const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.7);
        fillLight.position.set(-16, 15, 12);
        this.scene.add(fillLight);

        // Rim / Back light: crisp metallic edge highlights
        const rimLight = new THREE.DirectionalLight(0x00f2fe, 0.9);
        rimLight.position.set(-14, 18, -16);
        this.scene.add(rimLight);

        // Under-bench warm point light for depth
        const floorBounce = new THREE.PointLight(0xf59e0b, 0.45, 25);
        floorBounce.position.set(6, 4, 8);
        this.scene.add(floorBounce);
    }

    /* ========================================================================= */
    /* 1. LABORATORY WORKBENCH & ESD MAT                                         */
    /* ========================================================================= */
    buildLaboratoryWorkbench() {
        // Wooden/metal laboratory workbench table
        const tableGeo = new THREE.BoxGeometry(34, 1.0, 24);
        const tableMat = new THREE.MeshStandardMaterial({
            color: 0x0f172a,
            roughness: 0.7,
            metalness: 0.2
        });
        const table = new THREE.Mesh(tableGeo, tableMat);
        table.position.y = -0.5;
        table.receiveShadow = true;
        this.scene.add(table);

        // Beveled aluminum table trim
        const trimGeo = new THREE.BoxGeometry(34.4, 0.25, 24.4);
        const trimMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.2 });
        const trim = new THREE.Mesh(trimGeo, trimMat);
        trim.position.y = -0.12;
        this.scene.add(trim);

        // ESD Anti-Static Rubber Workbench Mat
        const matCanvas = document.createElement('canvas');
        matCanvas.width = 1024;
        matCanvas.height = 1024;
        const ctx = matCanvas.getContext('2d');

        // Deep antistatic slate-blue surface
        ctx.fillStyle = '#0f2038';
        ctx.fillRect(0, 0, 1024, 1024);

        // Fine grid lines
        ctx.strokeStyle = 'rgba(0, 242, 254, 0.12)';
        ctx.lineWidth = 1.5;
        const step = 64;
        for (let x = 0; x <= 1024; x += step) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, 1024);
            ctx.stroke();
        }
        for (let y = 0; y <= 1024; y += step) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(1024, y);
            ctx.stroke();
        }

        // Coordinate and centimeter tick markings
        ctx.fillStyle = 'rgba(0, 242, 254, 0.4)';
        ctx.font = 'bold 16px "JetBrains Mono", monospace';
        ctx.fillText('ESD PROTECTED WORKSTATION • LOOPDOCTOR LAB', 40, 50);
        ctx.fillText('100% SOFTWARE-ONLY MULTI-PHYSICS SIMULATION BENCH', 40, 75);

        const matTexture = new THREE.CanvasTexture(matCanvas);
        const esdGeo = new THREE.BoxGeometry(30, 0.08, 20);
        const esdMat = new THREE.MeshStandardMaterial({
            map: matTexture,
            roughness: 0.65,
            metalness: 0.1
        });
        const esdMatMesh = new THREE.Mesh(esdGeo, esdMat);
        esdMatMesh.position.y = 0.04;
        esdMatMesh.receiveShadow = true;
        this.scene.add(esdMatMesh);

        // Corner ESD grounding brass snap
        const snapGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.15, 24);
        const snapMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.95, roughness: 0.2 });
        const snap = new THREE.Mesh(snapGeo, snapMat);
        snap.position.set(-14.2, 0.12, -9.2);
        this.scene.add(snap);
    }

    /* ========================================================================= */
    /* 2. PHOTOREALISTIC STM32 NUCLEO-F446RE                                     */
    /* ========================================================================= */
    buildSTM32Nucleo() {
        const nucleoGroup = new THREE.Group();
        nucleoGroup.position.set(-8.5, 0.2, 3.5);
        nucleoGroup.name = "STM32_NUCLEO";

        // Generate Photorealistic Nucleo-64 White PCB Texture
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 1024;
        const ctx = canvas.getContext('2d');

        // Crisp White Matte FR-4 Board
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, 1024, 1024);

        // Copper ground planes & routing traces
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.5;
        for (let x = 80; x < 950; x += 40) {
            ctx.beginPath();
            ctx.moveTo(x, 270);
            ctx.lineTo(x + 20, 310);
            ctx.lineTo(x + 20, 950);
            ctx.stroke();
        }

        // Blue ST-LINK Top Section Perforation Strip
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(40, 40, 944, 220);

        // White text on ST-LINK
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 36px Arial, sans-serif';
        ctx.fillText('STMicroelectronics', 70, 95);
        ctx.font = 'bold 26px Arial, sans-serif';
        ctx.fillText('ST-LINK/V2-1 DEBUGGER & UART', 70, 135);

        // Perforation holes line separating ST-Link from Nucleo
        ctx.fillStyle = '#0f172a';
        for (let x = 60; x < 980; x += 36) {
            ctx.beginPath();
            ctx.arc(x, 260, 5, 0, Math.PI * 2);
            ctx.fill();
        }

        // Nucleo Main Board Silkscreen Markings
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 44px Arial, sans-serif';
        ctx.fillText('NUCLEO-F446RE', 280, 340);
        ctx.font = 'bold 22px Arial, sans-serif';
        ctx.fillText('ARM Cortex-M4 @ 180 MHz • FPU • 512KB Flash', 280, 380);
        ctx.fillText('MB1136 rev C • User LED: LD2 (PA5) • User Button: B1 (PC13)', 280, 415);

        // Morpho & Arduino Pin Labels
        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 18px "JetBrains Mono", monospace';
        ctx.fillText('CN7 (MORPHO LEFT)', 60, 480);
        ctx.fillText('CN10 (MORPHO RIGHT)', 780, 480);
        ctx.fillText('D15 D14 ... D0', 780, 750);
        ctx.fillText('A0 A1 A2 A3 A4 A5', 100, 750);
        ctx.fillText('3V3 5V GND VIN', 100, 620);

        // Silver solder pads around board
        ctx.fillStyle = '#cbd5e1';
        for (let y = 300; y < 900; y += 40) {
            ctx.fillRect(60, y, 20, 8);
            ctx.fillRect(944, y, 20, 8);
        }

        const pcbTexture = new THREE.CanvasTexture(canvas);
        const pcbGeo = new THREE.BoxGeometry(6.4, 0.25, 8.2);
        const pcbMat = new THREE.MeshStandardMaterial({
            map: pcbTexture,
            roughness: 0.35,
            metalness: 0.15
        });
        const pcb = new THREE.Mesh(pcbGeo, pcbMat);
        pcb.castShadow = true;
        pcb.receiveShadow = true;
        nucleoGroup.add(pcb);

        // 4 Plated Through-Hole Corner Mounting Holes with Annular Solder Rings
        const makeMountingHole = (x, z) => {
            const holeGroup = new THREE.Group();
            const padGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.27, 24);
            const padMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95, roughness: 0.15 });
            const pad = new THREE.Mesh(padGeo, padMat);
            const drillGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.29, 16);
            const drillMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
            const drill = new THREE.Mesh(drillGeo, drillMat);
            holeGroup.add(pad, drill);
            holeGroup.position.set(x, 0.01, z);
            return holeGroup;
        };
        nucleoGroup.add(
            makeMountingHole(-2.7, -3.6),
            makeMountingHole(2.7, -3.6),
            makeMountingHole(-2.7, 3.6),
            makeMountingHole(2.7, 3.6)
        );

        // Mini-USB Connector (Stamped stainless steel casing with spring tabs)
        const usbShellGeo = new THREE.BoxGeometry(1.2, 0.6, 1.1);
        const usbShellMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.95, roughness: 0.15 });
        const usbShell = new THREE.Mesh(usbShellGeo, usbShellMat);
        usbShell.position.set(0, 0.35, -3.8);
        nucleoGroup.add(usbShell);

        // USB hollow port slot
        const usbHoleGeo = new THREE.BoxGeometry(0.85, 0.35, 0.1);
        const usbHoleMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
        const usbHole = new THREE.Mesh(usbHoleGeo, usbHoleMat);
        usbHole.position.set(0, 0.35, -4.36);
        nucleoGroup.add(usbHole);

        // Physical ST-LINK MCU (STM32F103C8T6 in LQFP-48 on top debugger section)
        const stlinkMcuGroup = new THREE.Group();
        stlinkMcuGroup.position.set(0, 0.22, -2.6);
        const stlinkBody = new THREE.Mesh(
            new THREE.BoxGeometry(1.2, 0.22, 1.2),
            new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.8, metalness: 0.2 })
        );
        stlinkMcuGroup.add(stlinkBody);

        // ST-Link 8.0MHz quartz crystal
        const stlinkXtal = new THREE.Mesh(
            new THREE.BoxGeometry(0.55, 0.22, 0.28),
            new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95, roughness: 0.15 })
        );
        stlinkXtal.position.set(-0.95, 0, 0);
        stlinkMcuGroup.add(stlinkXtal);

        // ST-Link Tri-color status LED (LD1 COM)
        const ld1 = new THREE.Mesh(
            new THREE.BoxGeometry(0.2, 0.15, 0.2),
            new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        ld1.position.set(0.9, 0, 0);
        stlinkMcuGroup.add(ld1);
        nucleoGroup.add(stlinkMcuGroup);

        // Main STM32F446 Microcontroller (LQFP-64 IC with laser etched markings & 64 pins)
        const mcuGroup = new THREE.Group();
        mcuGroup.position.set(0, 0.22, 0.5);

        // Epoxy body with beveled edges
        const mcuBodyGeo = new THREE.BoxGeometry(1.8, 0.28, 1.8);
        const mcuBodyMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.75, metalness: 0.2 });
        const mcuBody = new THREE.Mesh(mcuBodyGeo, mcuBodyMat);
        mcuGroup.add(mcuBody);

        // Pin 1 Index Dot
        const dotGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.05, 16);
        const dotMat = new THREE.MeshBasicMaterial({ color: 0x3f3f46 });
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.position.set(-0.65, 0.15, -0.65);
        mcuGroup.add(dot);

        // Laser-etched text plate
        const icCanvas = document.createElement('canvas');
        icCanvas.width = 256;
        icCanvas.height = 256;
        const icCtx = icCanvas.getContext('2d');
        icCtx.fillStyle = '#18181b';
        icCtx.fillRect(0, 0, 256, 256);
        icCtx.fillStyle = '#71717a';
        icCtx.font = 'bold 28px Arial';
        icCtx.fillText('ARM', 95, 60);
        icCtx.font = 'bold 32px Arial';
        icCtx.fillText('STM32F446', 35, 115);
        icCtx.font = 'bold 26px Arial';
        icCtx.fillText('RET6 GH21V', 40, 165);
        icCtx.fillText('ST e3', 95, 215);

        const icTex = new THREE.CanvasTexture(icCanvas);
        const labelGeo = new THREE.PlaneGeometry(1.5, 1.5);
        const labelMat = new THREE.MeshBasicMaterial({ map: icTex });
        const labelMesh = new THREE.Mesh(labelGeo, labelMat);
        labelMesh.rotation.x = -Math.PI / 2;
        labelMesh.position.y = 0.15;
        mcuGroup.add(labelMesh);

        // 64 Silver Gull-Wing Lead Pins (16 on each of the 4 edges)
        const pinMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.15 });
        const pinWidth = 0.04;
        const pinLength = 0.28;
        const pinHeight = 0.08;
        for (let i = 0; i < 16; i++) {
            const offset = -0.7 + i * 0.093;
            // North / South pins
            const pN = new THREE.Mesh(new THREE.BoxGeometry(pinWidth, pinHeight, pinLength), pinMat);
            pN.position.set(offset, -0.05, -1.0);
            const pS = new THREE.Mesh(new THREE.BoxGeometry(pinWidth, pinHeight, pinLength), pinMat);
            pS.position.set(offset, -0.05, 1.0);
            // East / West pins
            const pE = new THREE.Mesh(new THREE.BoxGeometry(pinLength, pinHeight, pinWidth), pinMat);
            pE.position.set(1.0, -0.05, offset);
            const pW = new THREE.Mesh(new THREE.BoxGeometry(pinLength, pinHeight, pinWidth), pinMat);
            pW.position.set(-1.0, -0.05, offset);

            mcuGroup.add(pN, pS, pE, pW);
        }
        nucleoGroup.add(mcuGroup);

        // Quartz Crystal Oscillator (HC-49 Metal Can with frequency stamp)
        const crystalGeo = new THREE.BoxGeometry(0.9, 0.35, 0.45);
        const crystalMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95, roughness: 0.15 });
        const crystal = new THREE.Mesh(crystalGeo, crystalMat);
        crystal.position.set(-1.4, 0.25, 0.5);
        nucleoGroup.add(crystal);

        // 32.768 kHz RTC Cylindrical Crystal
        const rtcGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.55, 16);
        const rtc = new THREE.Mesh(rtcGeo, crystalMat);
        rtc.rotation.x = Math.PI / 2;
        rtc.position.set(-1.4, 0.2, 1.1);
        nucleoGroup.add(rtc);

        // Dual Morpho Headers (Left CN7 & Right CN10: 2x19 black socket shrouds)
        const headerGeo = new THREE.BoxGeometry(0.55, 0.9, 7.2);
        const headerMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.85 });
        const leftMorpho = new THREE.Mesh(headerGeo, headerMat);
        leftMorpho.position.set(-2.8, 0.5, 0.2);
        const rightMorpho = new THREE.Mesh(headerGeo, headerMat);
        rightMorpho.position.set(2.8, 0.5, 0.2);
        nucleoGroup.add(leftMorpho, rightMorpho);

        // 76 Physical Gold Pin Tips protruding from CN7 and CN10 Morpho Sockets
        const goldTipGeo = new THREE.BoxGeometry(0.065, 0.22, 0.065);
        const goldTipMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.95, roughness: 0.12 });
        for (let r = 0; r < 2; r++) {
            const xL = -2.9 + r * 0.2;
            const xR = 2.7 + r * 0.2;
            for (let c = 0; c < 19; c++) {
                const z = -3.2 + c * 0.355;
                const tipL = new THREE.Mesh(goldTipGeo, goldTipMat);
                tipL.position.set(xL, 0.98, z);
                const tipR = new THREE.Mesh(goldTipGeo, goldTipMat);
                tipR.position.set(xR, 0.98, z);
                nucleoGroup.add(tipL, tipR);
            }
        }

        // Arduino Uno V3 Female Headers (Inner strips)
        const ardHeaderL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.9, 3.2), headerMat);
        ardHeaderL.position.set(-2.1, 0.5, 1.6);
        const ardHeaderR = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.9, 3.8), headerMat);
        ardHeaderR.position.set(2.1, 0.5, 1.3);
        nucleoGroup.add(ardHeaderL, ardHeaderR);

        // Realistic SMD Ceramic Capacitors (0805) and Chip Resistors around MCU
        const makeSmdChip = (isCap, x, z, rotY = 0) => {
            const chipGrp = new THREE.Group();
            const bodyGeo = new THREE.BoxGeometry(0.14, 0.1, 0.18);
            const bodyMat = new THREE.MeshStandardMaterial({
                color: isCap ? 0xa16207 : 0x18181b,
                roughness: 0.6
            });
            chipGrp.add(new THREE.Mesh(bodyGeo, bodyMat));
            const termGeo = new THREE.BoxGeometry(0.142, 0.102, 0.05);
            const termMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95, roughness: 0.2 });
            const t1 = new THREE.Mesh(termGeo, termMat); t1.position.z = 0.09;
            const t2 = new THREE.Mesh(termGeo, termMat); t2.position.z = -0.09;
            chipGrp.add(t1, t2);
            chipGrp.position.set(x, 0.18, z);
            chipGrp.rotation.y = rotY;
            return chipGrp;
        };

        nucleoGroup.add(
            makeSmdChip(true, -1.1, -0.2),
            makeSmdChip(true, 1.1, -0.2),
            makeSmdChip(true, -1.1, 1.2),
            makeSmdChip(true, 1.1, 1.2),
            makeSmdChip(false, -1.3, 0.1, Math.PI / 2),
            makeSmdChip(false, -1.3, 0.9, Math.PI / 2),
            makeSmdChip(true, -0.5, -0.8),
            makeSmdChip(false, 0.5, -0.8),
            makeSmdChip(true, -0.6, 1.7),
            makeSmdChip(false, 0.6, 1.7)
        );

        // Tactile Push Buttons with Silver Metal Frames
        const makeTactileBtn = (capColorHex) => {
            const btnGrp = new THREE.Group();
            const frameGeo = new THREE.BoxGeometry(0.7, 0.25, 0.7);
            const frameMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.9, roughness: 0.2 });
            btnGrp.add(new THREE.Mesh(frameGeo, frameMat));
            const capGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.35, 24);
            const capMat = new THREE.MeshStandardMaterial({ color: capColorHex, roughness: 0.4 });
            const cap = new THREE.Mesh(capGeo, capMat);
            cap.position.y = 0.2;
            btnGrp.add(cap);
            return btnGrp;
        };

        // B1 User Button (Royal Blue)
        const userBtn = makeTactileBtn(0x1d4ed8);
        userBtn.position.set(-1.8, 0.25, -1.2);
        // B2 Reset Button (Black)
        const resetBtn = makeTactileBtn(0x18181b);
        resetBtn.position.set(1.8, 0.25, -1.2);
        nucleoGroup.add(userBtn, resetBtn);

        // Status Green LED LD2 (PA5) - Real SMD 0805 clear package
        const ledPkgGeo = new THREE.BoxGeometry(0.24, 0.16, 0.32);
        this.stm32LedMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
        this.stm32Led = new THREE.Mesh(ledPkgGeo, this.stm32LedMat);
        this.stm32Led.position.set(-0.8, 0.25, -0.6);
        nucleoGroup.add(this.stm32Led);

        // Red Power LED LD3 (5V Power)
        const pwrLedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
        const pwrLed = new THREE.Mesh(ledPkgGeo, pwrLedMat);
        pwrLed.position.set(0.8, 0.25, -0.6);
        nucleoGroup.add(pwrLed);

        // Yellow and Black Jumper Caps (JP5, etc.)
        const jumperGeo = new THREE.BoxGeometry(0.3, 0.6, 0.2);
        const jmpYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
        const jmp1 = new THREE.Mesh(jumperGeo, jmpYellowMat);
        jmp1.position.set(-1.0, 0.35, -2.2);
        const jmp2 = new THREE.Mesh(jumperGeo, new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 }));
        jmp2.position.set(1.0, 0.35, -2.2);
        nucleoGroup.add(jmp1, jmp2);

        this.meshNucleo = pcb;
        this.registerSelectable(pcb, "STM32 NUCLEO-F446RE", "Target MCU (ARM Cortex-M4 @ 180MHz). Executes 50Hz PID loop, measures encoder pulses, and streams UART telemetry.", "stm32");
        this.scene.add(nucleoGroup);
    }

    /* ========================================================================= */
    /* 3. PHOTOREALISTIC L293D DUAL H-BRIDGE MOTOR DRIVER                        */
    /* ========================================================================= */
    buildL293DMotorDriver() {
        const driverGroup = new THREE.Group();
        driverGroup.position.set(-1.0, 0.2, 3.5);
        driverGroup.name = "L293D_DRIVER";

        // Blue FR-4 PCB with Realistic Silkscreen
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');

        // Signature Deep Royal Blue PCB
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(0, 0, 512, 512);

        // Ground copper flood pattern
        ctx.strokeStyle = '#1d4ed8';
        ctx.lineWidth = 1.5;
        for (let y = 30; y < 500; y += 30) {
            ctx.beginPath();
            ctx.moveTo(20, y);
            ctx.lineTo(492, y);
            ctx.stroke();
        }

        // Silkscreen white text and chip outline
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;

        ctx.font = 'bold 24px Arial, sans-serif';
        ctx.fillText('L293D DUAL H-BRIDGE', 105, 45);
        ctx.font = 'bold 16px Arial, sans-serif';
        ctx.fillText('MOTOR DRIVER MODULE', 135, 75);

        // Chip DIP-16 outline with pin 1 notch
        ctx.strokeRect(170, 140, 172, 230);
        ctx.beginPath();
        ctx.arc(256, 140, 16, 0, Math.PI);
        ctx.stroke();

        // Terminal block labels
        ctx.font = 'bold 18px "JetBrains Mono", monospace';
        ctx.fillText('OUT1 OUT2', 360, 440);
        ctx.fillText('VCC2 GND', 40, 440);
        ctx.fillText('IN1 IN2 ENA 5V GND', 120, 120);

        const pcbTex = new THREE.CanvasTexture(canvas);
        const pcbGeo = new THREE.BoxGeometry(5.2, 0.25, 4.6);
        const pcbMat = new THREE.MeshStandardMaterial({ map: pcbTex, roughness: 0.38, metalness: 0.1 });
        const pcb = new THREE.Mesh(pcbGeo, pcbMat);
        pcb.castShadow = true;
        pcb.receiveShadow = true;
        driverGroup.add(pcb);

        // 4 Plated Through-Hole Corner Mounting Holes
        const makeMountingHole = (x, z) => {
            const holeGroup = new THREE.Group();
            const padGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.27, 24);
            const padMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95, roughness: 0.15 });
            const pad = new THREE.Mesh(padGeo, padMat);
            const drillGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.29, 16);
            const drillMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
            const drill = new THREE.Mesh(drillGeo, drillMat);
            holeGroup.add(pad, drill);
            holeGroup.position.set(x, 0.01, z);
            return holeGroup;
        };
        driverGroup.add(
            makeMountingHole(-2.2, -1.9),
            makeMountingHole(2.2, -1.9),
            makeMountingHole(-2.2, 1.9),
            makeMountingHole(2.2, 1.9)
        );

        // DIP-16 IC Socket (Black plastic socket with dual-wipe silver contacts)
        const socketGeo = new THREE.BoxGeometry(3.0, 0.35, 1.4);
        const socketMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.85 });
        const socketMesh = new THREE.Mesh(socketGeo, socketMat);
        socketMesh.position.set(0, 0.25, 0);
        driverGroup.add(socketMesh);

        // L293D Dual H-Bridge Driver IC inside socket with pin 1 notch
        const icGeo = new THREE.BoxGeometry(2.7, 0.32, 1.25);
        const icMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.75 });
        const icMesh = new THREE.Mesh(icGeo, icMat);
        icMesh.position.set(0, 0.45, 0);
        driverGroup.add(icMesh);

        // Pin 1 Index Notch on IC Body
        const notchGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.34, 16, 1, false, 0, Math.PI);
        const notchMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
        const notch = new THREE.Mesh(notchGeo, notchMat);
        notch.rotation.y = -Math.PI / 2;
        notch.position.set(-1.35, 0.45, 0);
        driverGroup.add(notch);

        // IC Laser Marking Text Plate
        const icCanvas = document.createElement('canvas');
        icCanvas.width = 256;
        icCanvas.height = 128;
        const icCtx = icCanvas.getContext('2d');
        icCtx.fillStyle = '#1c1917';
        icCtx.fillRect(0, 0, 256, 128);
        icCtx.fillStyle = '#94a3b8';
        icCtx.font = 'bold 36px Arial, sans-serif';
        icCtx.fillText('L293D', 70, 55);
        icCtx.font = 'bold 20px "JetBrains Mono", monospace';
        icCtx.fillText('ST e3 2058V', 45, 95);
        const icTex = new THREE.CanvasTexture(icCanvas);
        const icLabel = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.1), new THREE.MeshBasicMaterial({ map: icTex }));
        icLabel.rotation.x = -Math.PI / 2;
        icLabel.position.set(0, 0.62, 0);
        driverGroup.add(icLabel);

        // 16 Silver DIP Legs
        const dipPinMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.15 });
        for (let i = 0; i < 8; i++) {
            const zOff = -1.1 + i * 0.31;
            const pinL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.35, 0.08), dipPinMat);
            pinL.position.set(-0.75, 0.25, zOff);
            const pinR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.35, 0.08), dipPinMat);
            pinR.position.set(0.75, 0.25, zOff);
            driverGroup.add(pinL, pinR);
        }

        // 4 Physical 1N4007 Axial Rectifier Diodes (Flyback Protection Clamping)
        const makeDiode = (x, z) => {
            const dGrp = new THREE.Group();
            const bodyGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.55, 16);
            const bodyMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.7 });
            const body = new THREE.Mesh(bodyGeo, bodyMat);
            body.rotation.z = Math.PI / 2;
            dGrp.add(body);
            const bandGeo = new THREE.CylinderGeometry(0.142, 0.142, 0.12, 16);
            const bandMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.9, roughness: 0.2 });
            const band = new THREE.Mesh(bandGeo, bandMat);
            band.rotation.z = Math.PI / 2;
            band.position.x = 0.18;
            dGrp.add(band);
            const wireMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95, roughness: 0.15 });
            const lead1 = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.05, 0.05), wireMat);
            lead1.position.x = -0.38;
            const lead2 = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.05, 0.05), wireMat);
            lead2.position.x = 0.38;
            dGrp.add(lead1, lead2);
            dGrp.position.set(x, 0.32, z);
            return dGrp;
        };

        driverGroup.add(
            makeDiode(1.3, 0.35),
            makeDiode(1.3, -0.35),
            makeDiode(-1.3, 0.35),
            makeDiode(-1.3, -0.35)
        );

        // SOT-223 5V Voltage Regulator (AMS1117-5.0)
        const regGrp = new THREE.Group();
        regGrp.position.set(0, 0.22, 1.6);
        const regBody = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.2, 0.6), new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.7 }));
        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.35), new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95, roughness: 0.2 }));
        tab.position.set(0, 0.05, 0.4);
        const pinGeo = new THREE.BoxGeometry(0.1, 0.06, 0.25);
        const p1 = new THREE.Mesh(pinGeo, new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95 })); p1.position.set(-0.25, 0, -0.4);
        const p2 = new THREE.Mesh(pinGeo, new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95 })); p2.position.set(0, 0, -0.4);
        const p3 = new THREE.Mesh(pinGeo, new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95 })); p3.position.set(0.25, 0, -0.4);
        regGrp.add(regBody, tab, p1, p2, p3);
        driverGroup.add(regGrp);

        // Green Screw Terminal Blocks with Slotted Screw Heads
        const makeTerminalBlock = () => {
            const termGrp = new THREE.Group();
            const housingGeo = new THREE.BoxGeometry(1.4, 1.1, 1.2);
            const housingMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5 });
            termGrp.add(new THREE.Mesh(housingGeo, housingMat));

            // Wire insertion hole slots
            const holeGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.35, 16);
            const holeMat = new THREE.MeshBasicMaterial({ color: 0x0a0a0a });
            const hole1 = new THREE.Mesh(holeGeo, holeMat);
            hole1.position.set(-0.35, 0, 0.62);
            hole1.rotation.x = Math.PI / 2;
            const hole2 = new THREE.Mesh(holeGeo, holeMat);
            hole2.position.set(0.35, 0, 0.62);
            hole2.rotation.x = Math.PI / 2;
            termGrp.add(hole1, hole2);

            // Metal Screws on top with cross slot
            const screwGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.15, 16);
            const screwMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95, roughness: 0.2 });
            const s1 = new THREE.Mesh(screwGeo, screwMat);
            s1.position.set(-0.35, 0.58, 0);
            const s2 = new THREE.Mesh(screwGeo, screwMat);
            s2.position.set(0.35, 0.58, 0);
            termGrp.add(s1, s2);

            return termGrp;
        };

        const termMotor = makeTerminalBlock();
        termMotor.position.set(1.7, 0.6, 1.4);
        const termPower = makeTerminalBlock();
        termPower.position.set(-1.7, 0.6, 1.4);
        driverGroup.add(termMotor, termPower);

        // Aluminum Electrolytic Decoupling Capacitor with Vent Score on Top
        const capGroup = new THREE.Group();
        capGroup.position.set(-1.4, 0.8, -1.0);
        const capBodyGeo = new THREE.CylinderGeometry(0.45, 0.45, 1.3, 24);
        const capBodyMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 });
        const capBody = new THREE.Mesh(capBodyGeo, capBodyMat);
        capGroup.add(capBody);

        // Silver top disk with scored cross vent pattern
        const capTopCanvas = document.createElement('canvas');
        capTopCanvas.width = 128;
        capTopCanvas.height = 128;
        const ctCtx = capTopCanvas.getContext('2d');
        ctCtx.fillStyle = '#cbd5e1';
        ctCtx.fillRect(0, 0, 128, 128);
        ctCtx.strokeStyle = '#475569';
        ctCtx.lineWidth = 4;
        ctCtx.beginPath();
        ctCtx.moveTo(64, 16); ctCtx.lineTo(64, 112);
        ctCtx.moveTo(16, 64); ctCtx.lineTo(112, 64);
        ctCtx.stroke();
        const capTopTex = new THREE.CanvasTexture(capTopCanvas);

        const capTopGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.05, 24);
        const capTopMat = new THREE.MeshStandardMaterial({ map: capTopTex, metalness: 0.85, roughness: 0.2 });
        const capTop = new THREE.Mesh(capTopGeo, capTopMat);
        capTop.position.y = 0.66;
        capGroup.add(capTop);

        // White negative polarity stripe with [ - ] symbols
        const stripeGeo = new THREE.BoxGeometry(0.12, 1.25, 0.46);
        const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
        const stripe = new THREE.Mesh(stripeGeo, stripeMat);
        stripe.position.set(-0.4, 0, 0);
        capGroup.add(stripe);
        driverGroup.add(capGroup);

        // 5-Pin Right Angle Male Input Header
        const headerBarGeo = new THREE.BoxGeometry(2.4, 0.4, 0.35);
        const headerBarMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.9 });
        const headerBar = new THREE.Mesh(headerBarGeo, headerBarMat);
        headerBar.position.set(0, 0.3, -1.8);
        driverGroup.add(headerBar);

        const goldPinMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.95, roughness: 0.15 });
        for (let i = 0; i < 5; i++) {
            const x = -0.8 + i * 0.4;
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.6), goldPinMat);
            p.position.set(x, 0.35, -2.1);
            driverGroup.add(p);
        }

        // Direction Indicator LEDs (Green = Forward, Red = Reverse)
        const ledGeo = new THREE.BoxGeometry(0.2, 0.15, 0.2);
        this.driverLed1Mat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
        this.driverLed1 = new THREE.Mesh(ledGeo, this.driverLed1Mat);
        this.driverLed1.position.set(1.2, 0.25, -0.8);

        this.driverLed2Mat = new THREE.MeshBasicMaterial({ color: 0x334155 });
        this.driverLed2 = new THREE.Mesh(ledGeo, this.driverLed2Mat);
        this.driverLed2.position.set(1.6, 0.25, -0.8);
        driverGroup.add(this.driverLed1, this.driverLed2);

        // Red Power LED with current limiting SMD resistor
        const pwrLed = new THREE.Mesh(ledGeo, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
        pwrLed.position.set(-1.6, 0.25, -0.8);
        driverGroup.add(pwrLed);

        this.meshDriver = pcb;
        this.registerSelectable(pcb, "L293D Motor Driver", "Dual H-Bridge Driver module. Delivers bipolar PWM voltage with 1.4V Darlington drop and flyback protection.", "driver");
        this.scene.add(driverGroup);
    }

    /* ========================================================================= */
    /* 4. PHOTOREALISTIC 12V BRUSHED DC MOTOR & ROTARY OPTICAL ENCODER           */
    /* ========================================================================= */
    buildDCMotorAndEncoder() {
        const motorGroup = new THREE.Group();
        motorGroup.position.set(6.5, 1.8, 3.5);
        motorGroup.name = "DC_MOTOR_ENCODER";

        // Heavy-duty Black Anodized Aluminum L-Bracket with Hex Socket Cap Screws
        const bracketGroup = new THREE.Group();
        const basePlate = new THREE.Mesh(
            new THREE.BoxGeometry(3.8, 0.35, 4.6),
            new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.8 })
        );
        basePlate.position.set(0, -1.6, -0.2);

        const facePlate = new THREE.Mesh(
            new THREE.BoxGeometry(3.8, 3.8, 0.35),
            new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.8 })
        );
        facePlate.position.set(0, 0, -2.2);

        // Center motor clearance pilot hole in bracket face
        const bracketHoleGeo = new THREE.CylinderGeometry(0.7, 0.7, 0.4, 24);
        const bracketHoleMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
        const bHole = new THREE.Mesh(bracketHoleGeo, bracketHoleMat);
        bHole.rotation.x = Math.PI / 2;
        bHole.position.set(0, 0, -2.2);
        bracketGroup.add(basePlate, facePlate, bHole);

        // 4x M4 Hex Socket Head Cap Screws on Bracket Base (Cylindrical with Hex Socket Recess)
        const makeSocketScrew = () => {
            const scGrp = new THREE.Group();
            const headGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.25, 24);
            const headMat = new THREE.MeshStandardMaterial({ color: 0x71717a, metalness: 0.95, roughness: 0.15 });
            const head = new THREE.Mesh(headGeo, headMat);

            // Hexagonal broached socket recess on screw head
            const hexGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.08, 6);
            const hexMat = new THREE.MeshBasicMaterial({ color: 0x18181b });
            const hexRecess = new THREE.Mesh(hexGeo, hexMat);
            hexRecess.position.y = 0.1;

            scGrp.add(head, hexRecess);
            return scGrp;
        };

        const sc1 = makeSocketScrew(); sc1.position.set(-1.3, -1.35, 1.4);
        const sc2 = makeSocketScrew(); sc2.position.set(1.3, -1.35, 1.4);
        const sc3 = makeSocketScrew(); sc3.position.set(-1.3, -1.35, -1.4);
        const sc4 = makeSocketScrew(); sc4.position.set(1.3, -1.35, -1.4);
        bracketGroup.add(sc1, sc2, sc3, sc4);
        motorGroup.add(bracketGroup);

        // Zinc-Plated Rolled Steel Motor Can Body with High-Resolution Silkscreen
        const motorCanCanvas = document.createElement('canvas');
        motorCanCanvas.width = 1024;
        motorCanCanvas.height = 512;
        const canCtx = motorCanCanvas.getContext('2d');

        // Base zinc-plated metallic silver
        canCtx.fillStyle = '#cbd5e1';
        canCtx.fillRect(0, 0, 1024, 512);

        // Fine horizontal brushed metal striations
        for (let y = 0; y < 512; y += 3) {
            canCtx.fillStyle = (y % 6 === 0) ? '#94a3b8' : '#e2e8f0';
            canCtx.fillRect(0, y, 1024, 2);
        }

        // Two Stamped Oblong Cooling Vent Apertures (revealing internal copper armature)
        canCtx.fillStyle = '#0f172a';
        canCtx.fillRect(240, 160, 180, 80);
        canCtx.fillRect(640, 160, 180, 80);

        // Vent border bevel
        canCtx.strokeStyle = '#64748b';
        canCtx.lineWidth = 6;
        canCtx.strokeRect(240, 160, 180, 80);
        canCtx.strokeRect(640, 160, 180, 80);

        // Genuine Industrial Rating Label
        canCtx.fillStyle = '#ffffff';
        canCtx.fillRect(200, 310, 624, 150);
        canCtx.strokeStyle = '#0284c7';
        canCtx.lineWidth = 4;
        canCtx.strokeRect(200, 310, 624, 150);

        canCtx.fillStyle = '#0f172a';
        canCtx.font = 'bold 36px "JetBrains Mono", monospace';
        canCtx.fillText('MABUCHI MOTOR RS-380SH-4535', 220, 355);

        canCtx.font = 'bold 24px Arial, sans-serif';
        canCtx.fillStyle = '#1e293b';
        canCtx.fillText('DC 12V • 3000 RPM • CLASS B INSULATION', 220, 395);

        canCtx.font = '18px "JetBrains Mono", monospace';
        canCtx.fillStyle = '#64748b';
        canCtx.fillText('LOOPDOCTOR LAB • LOT 24A-9811 • [CE] [RoHS]', 220, 430);

        // Barcode pattern on label
        canCtx.fillStyle = '#09090b';
        for (let bx = 710; bx < 800; bx += 6) {
            const bw = (bx % 12 === 0) ? 4 : 2;
            canCtx.fillRect(bx, 340, bw, 80);
        }

        const motorTex = new THREE.CanvasTexture(motorCanCanvas);
        const motorBodyGeo = new THREE.CylinderGeometry(1.4, 1.4, 4.2, 48);
        const motorBodyMat = new THREE.MeshStandardMaterial({
            map: motorTex,
            metalness: 0.9,
            roughness: 0.22
        });
        const motorBody = new THREE.Mesh(motorBodyGeo, motorBodyMat);
        motorBody.rotation.x = Math.PI / 2;
        motorBody.castShadow = true;
        motorGroup.add(motorBody);

        // Internal Armature Rotor Windings (Visible through can vents!)
        const armatureGroup = new THREE.Group();
        armatureGroup.rotation.x = Math.PI / 2;

        // 3-Pole Enameled Copper Magnet Wire Rotor Coils
        const copperWireMat = new THREE.MeshStandardMaterial({
            color: 0xb45309,
            metalness: 0.92,
            roughness: 0.28
        });
        const rotorIronMat = new THREE.MeshStandardMaterial({
            color: 0x334155,
            metalness: 0.8,
            roughness: 0.4
        });

        for (let p = 0; p < 3; p++) {
            const poleAngle = (p / 3) * Math.PI * 2;
            // Iron rotor pole core
            const poleGeo = new THREE.BoxGeometry(0.35, 1.9, 0.45);
            const pole = new THREE.Mesh(poleGeo, rotorIronMat);
            pole.position.set(Math.cos(poleAngle) * 0.75, 0, Math.sin(poleAngle) * 0.75);
            pole.rotation.y = -poleAngle;
            armatureGroup.add(pole);

            // Wound enameled copper magnet wire coil around pole
            const coilGeo = new THREE.CylinderGeometry(0.38, 0.38, 1.6, 16);
            const coil = new THREE.Mesh(coilGeo, copperWireMat);
            coil.position.set(Math.cos(poleAngle) * 0.75, 0, Math.sin(poleAngle) * 0.75);
            coil.rotation.z = Math.PI / 2;
            coil.rotation.y = -poleAngle;
            armatureGroup.add(coil);
        }
        motorGroup.add(armatureGroup);

        // Front Bearing Boss & Sintered Bronze Bushing Collar
        const collarGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.45, 32);
        const collarMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.95, roughness: 0.25 });
        const collar = new THREE.Mesh(collarGeo, collarMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.z = 2.2;
        motorGroup.add(collar);

        // Front Countersunk M3 Mounting Screws (Phillips Cross-Drive Drive)
        const makeCountersunkScrew = () => {
            const sc = new THREE.Group();
            const head = new THREE.Mesh(
                new THREE.CylinderGeometry(0.2, 0.2, 0.08, 24),
                new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.95, roughness: 0.2 })
            );
            head.rotation.x = Math.PI / 2;
            // Phillips cross slot
            const slot1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.05), new THREE.MeshBasicMaterial({ color: 0x09090b }));
            const slot2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.05), new THREE.MeshBasicMaterial({ color: 0x09090b }));
            slot1.position.z = 0.04; slot2.position.z = 0.04;
            sc.add(head, slot1, slot2);
            return sc;
        };
        const fSc1 = makeCountersunkScrew(); fSc1.position.set(-0.9, 0, 2.15);
        const fSc2 = makeCountersunkScrew(); fSc2.position.set(0.9, 0, 2.15);
        motorGroup.add(fSc1, fSc2);

        // Rear Molded Thermoset Plastic End-Bell with Polarity Markings
        const rearCapGeo = new THREE.CylinderGeometry(1.36, 1.36, 0.65, 36);
        const rearCapMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
        const rearCap = new THREE.Mesh(rearCapGeo, rearCapMat);
        rearCap.rotation.x = Math.PI / 2;
        rearCap.position.z = -2.3;
        motorGroup.add(rearCap);

        // Copper Stamped Solder Lugs with Silver Solder Fillets & Wire Stubs
        const lugGeo = new THREE.BoxGeometry(0.35, 0.09, 0.55);
        const lugMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.95, roughness: 0.25 });
        const solderMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.15 });

        // Positive Lug (+) with Red silicone lead
        const lugPlus = new THREE.Mesh(lugGeo, lugMat);
        lugPlus.position.set(0.7, 0, -2.75);
        const solderPlus = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 16), solderMat);
        solderPlus.position.set(0.7, 0.06, -2.8);
        const wireLeadRed = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 16), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
        wireLeadRed.rotation.x = Math.PI / 2;
        wireLeadRed.position.set(0.7, 0.06, -3.1);
        motorGroup.add(lugPlus, solderPlus, wireLeadRed);

        // Negative Lug (-) with Black silicone lead
        const lugMinus = new THREE.Mesh(lugGeo, lugMat);
        lugMinus.position.set(-0.7, 0, -2.75);
        const solderMinus = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 16), solderMat);
        solderMinus.position.set(-0.7, 0.06, -2.8);
        const wireLeadBlack = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 16), new THREE.MeshStandardMaterial({ color: 0x18181b }));
        wireLeadBlack.rotation.x = Math.PI / 2;
        wireLeadBlack.position.set(-0.7, 0.06, -3.1);
        motorGroup.add(lugMinus, solderMinus, wireLeadBlack);

        // Polished Hardened Chrome Steel Rotor Output Shaft with D-Cut Flat Facet
        const shaftGeo = new THREE.CylinderGeometry(0.22, 0.22, 3.8, 32);
        const shaftMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.98, roughness: 0.06 });
        this.motorShaft = new THREE.Mesh(shaftGeo, shaftMat);
        this.motorShaft.rotation.x = Math.PI / 2;
        this.motorShaft.position.z = 2.4;
        this.motorShaft.castShadow = true;

        // Ground D-Cut Flat Facet on Shaft Tip
        const dCutFlat = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.06, 1.4),
            new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.98, roughness: 0.1 })
        );
        dCutFlat.position.set(0, 0.18, 0.8);
        this.motorShaft.add(dCutFlat);
        motorGroup.add(this.motorShaft);

        // 20-PPR Precision Optical Slotted Encoder Wheel Assembly
        const discGroup = new THREE.Group();
        discGroup.position.set(0, 0, 2.7);

        // Machined Solid Brass Hub Collar with Knurled Rim
        const hubGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.38, 32);
        const hubMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.95, roughness: 0.2 });
        const hub = new THREE.Mesh(hubGeo, hubMat);
        hub.rotation.x = Math.PI / 2;

        // Recessed Black Oxide M3 Hex Socket Grub / Set-Screw in Brass Collar
        const grubGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.15, 16);
        const grubMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.6 });
        const grub = new THREE.Mesh(grubGeo, grubMat);
        grub.position.set(0, 0.46, 0);
        discGroup.add(hub, grub);

        // Laser-Cut Jet-Black Acrylic 20-PPR Optical Wheel
        const discWheelGeo = new THREE.CylinderGeometry(1.7, 1.7, 0.08, 64);
        const discWheelMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.25, metalness: 0.2 });
        const discWheel = new THREE.Mesh(discWheelGeo, discWheelMat);
        discWheel.rotation.x = Math.PI / 2;
        discGroup.add(discWheel);

        // 20 Precision Laser-Cut Optical Rectangular Timing Slots around Outer Perimeter
        const slotCutoutMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        for (let i = 0; i < 20; i++) {
            const angle = (i / 20) * Math.PI * 2;
            const slotGeo = new THREE.BoxGeometry(0.12, 0.48, 0.1);
            const slotMesh = new THREE.Mesh(slotGeo, slotCutoutMat);
            slotMesh.position.set(Math.cos(angle) * 1.34, Math.sin(angle) * 1.34, 0);
            slotMesh.rotation.z = angle;
            discGroup.add(slotMesh);
        }

        this.encoderDisc = discGroup;
        motorGroup.add(this.encoderDisc);

        // Photorealistic Speed Sensor Breakout Board (Groove Optical Interrupter Module)
        const sensorUGroup = new THREE.Group();
        sensorUGroup.position.set(1.35, 0, 2.7);

        // High-density Blue FR-4 PCB with Precision Silkscreen
        const sensCanvas = document.createElement('canvas');
        sensCanvas.width = 256;
        sensCanvas.height = 384;
        const sCtx = sensCanvas.getContext('2d');
        sCtx.fillStyle = '#0284c7';
        sCtx.fillRect(0, 0, 256, 384);

        // Silkscreen traces and labels
        sCtx.fillStyle = '#ffffff';
        sCtx.font = 'bold 20px "JetBrains Mono", monospace';
        sCtx.fillText('SPEED SENSOR', 32, 40);
        sCtx.font = '14px Arial, sans-serif';
        sCtx.fillText('VCC GND D0 A0', 40, 360);
        sCtx.fillText('LM393 REV 1.2', 45, 80);

        const sensPcbTex = new THREE.CanvasTexture(sensCanvas);
        const sensPcb = new THREE.Mesh(
            new THREE.BoxGeometry(1.7, 2.4, 0.18),
            new THREE.MeshStandardMaterial({ map: sensPcbTex, roughness: 0.4, metalness: 0.1 })
        );
        sensPcb.position.set(0.7, 0, 0);
        sensorUGroup.add(sensPcb);

        // Plated M3 Corner Mounting Hole with Silver Annular Solder Ring
        const mRingGeo = new THREE.RingGeometry(0.18, 0.28, 24);
        const mRingMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95, roughness: 0.2 });
        const mRing = new THREE.Mesh(mRingGeo, mRingMat);
        mRing.position.set(1.2, 0.85, 0.1);
        sensorUGroup.add(mRing);

        // Molded Polybutylene U-Shaped Photo-Interrupter Chassis (Straddling Disc Rim)
        const uChassisGrp = new THREE.Group();
        uChassisGrp.position.set(-0.05, 0, 0);

        // Base spine of U-channel
        const uSpine = new THREE.Mesh(
            new THREE.BoxGeometry(0.4, 1.4, 1.3),
            new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 })
        );
        uSpine.position.set(0.2, 0, 0);
        // Emitter Arm (Front)
        const uArmFront = new THREE.Mesh(
            new THREE.BoxGeometry(0.45, 1.4, 0.4),
            new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 })
        );
        uArmFront.position.set(-0.15, 0, 0.45);
        // Detector Arm (Rear)
        const uArmRear = new THREE.Mesh(
            new THREE.BoxGeometry(0.45, 1.4, 0.4),
            new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 })
        );
        uArmRear.position.set(-0.15, 0, -0.45);
        uChassisGrp.add(uSpine, uArmFront, uArmRear);

        // Wine-Red Translucent Infrared Emitter Lens (Front Arm)
        const irLensGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.15, 16);
        const irLensMat = new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.2, metalness: 0.3 });
        const irLens = new THREE.Mesh(irLensGeo, irLensMat);
        irLens.rotation.x = Math.PI / 2;
        irLens.position.set(-0.15, 0, 0.22);

        // Blue-Tinted Optical Phototransistor Detector Lens (Rear Arm)
        const photoLensGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.15, 16);
        const photoLensMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.2, metalness: 0.3 });
        const photoLens = new THREE.Mesh(photoLensGeo, photoLensMat);
        photoLens.rotation.x = Math.PI / 2;
        photoLens.position.set(-0.15, 0, -0.22);
        uChassisGrp.add(irLens, photoLens);
        sensorUGroup.add(uChassisGrp);

        // LM393 Dual Comparator SOIC-8 Surface Mount IC
        const lm393Grp = new THREE.Group();
        lm393Grp.position.set(0.85, 0.35, 0.15);
        const lm393Body = new THREE.Mesh(
            new THREE.BoxGeometry(0.55, 0.4, 0.12),
            new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 })
        );
        // Pin 1 dot
        const dotGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.04, 12);
        const dot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0x52525b }));
        dot.position.set(-0.2, 0.12, 0.07);
        lm393Grp.add(lm393Body, dot);

        // 8 Silver Gull-Wing Leadframe Pins
        const lmPinMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95 });
        for (let i = 0; i < 4; i++) {
            const y = 0.12 - i * 0.08;
            const pL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.04), lmPinMat);
            pL.position.set(-0.35, y, 0);
            const pR = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.04), lmPinMat);
            pR.position.set(0.35, y, 0);
            lm393Grp.add(pL, pR);
        }
        sensorUGroup.add(lm393Grp);

        // Signature Blue Bourns 3296W Square Multiturn Cermet Trimmer Potentiometer
        const potGrp = new THREE.Group();
        potGrp.position.set(0.85, -0.35, 0.25);
        const potBodyGeo = new THREE.BoxGeometry(0.48, 0.48, 0.42);
        const potBodyMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 });
        const potBody = new THREE.Mesh(potBodyGeo, potBodyMat);

        // Top Slotted Yellow Brass Adjustment Screw
        const screwTopGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.08, 16);
        const screwTopMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.95, roughness: 0.2 });
        const screwTop = new THREE.Mesh(screwTopGeo, screwTopMat);
        screwTop.position.set(0.12, 0.25, 0);
        // Adjustment slot
        const screwSlot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.04), new THREE.MeshBasicMaterial({ color: 0x09090b }));
        screwSlot.position.set(0.12, 0.29, 0);
        potGrp.add(potBody, screwTop, screwSlot);
        sensorUGroup.add(potGrp);

        // Power Indicator LED (Red SMD 0805)
        const pwrLed = new THREE.Mesh(
            new THREE.BoxGeometry(0.16, 0.12, 0.12),
            new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        pwrLed.position.set(1.3, -0.2, 0.15);

        // Digital Output D0 Pulse Indicator LED (Green SMD 0805 - Pulses with slots!)
        this.encoderLedMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
        this.encoderLed = new THREE.Mesh(
            new THREE.BoxGeometry(0.16, 0.12, 0.12),
            this.encoderLedMat
        );
        this.encoderLed.position.set(1.3, -0.5, 0.15);
        sensorUGroup.add(pwrLed, this.encoderLed);

        // 4-Pin Male 2.54mm Gold Header Pins with Black Plastic Spacer Block
        const headerBlock = new THREE.Mesh(
            new THREE.BoxGeometry(0.9, 0.22, 0.3),
            new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.85 })
        );
        headerBlock.position.set(0.7, -1.15, 0.15);
        sensorUGroup.add(headerBlock);

        const goldPinMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.95, roughness: 0.15 });
        for (let i = 0; i < 4; i++) {
            const x = 0.4 + i * 0.2;
            const pin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.06), goldPinMat);
            pin.position.set(x, -1.35, 0.15);
            sensorUGroup.add(pin);
        }

        motorGroup.add(sensorUGroup);

        this.meshMotor = motorBody;
        this.meshEncoder = discWheel;
        this.registerSelectable(motorBody, "Virtual DC Motor", "12V Brushed DC Motor. Couples electro-mechanical differential equations solved in real time.", "motor");
        this.registerSelectable(discWheel, "Optical Rotary Encoder", "20-PPR Slotted Optical Disc. Generates hardware pulse interrupts to calculate speed in RPM.", "encoder");
        this.scene.add(motorGroup);
    }

    /* ========================================================================= */
    /* 5. PHOTOREALISTIC DHT11 TEMPERATURE & HUMIDITY SENSOR                    */
    /* ========================================================================= */
    buildDHT11Sensor() {
        const dhtGroup = new THREE.Group();
        dhtGroup.position.set(-6.5, 0.8, -4.5);
        dhtGroup.name = "DHT11_SENSOR";

        // Breakout PCB (Blue FR4 with Silkscreen and Plated Mounting Hole)
        const pcbCanvas = document.createElement('canvas');
        pcbCanvas.width = 256;
        pcbCanvas.height = 384;
        const pCtx = pcbCanvas.getContext('2d');
        pCtx.fillStyle = '#0284c7';
        pCtx.fillRect(0, 0, 256, 384);

        // Silkscreen
        pCtx.fillStyle = '#ffffff';
        pCtx.font = 'bold 22px "JetBrains Mono", monospace';
        pCtx.fillText('DHT11 MODULE', 32, 45);
        pCtx.font = '16px Arial, sans-serif';
        pCtx.fillText('VCC  DATA  GND', 40, 360);
        pCtx.font = '14px Arial, sans-serif';
        pCtx.fillText('1-WIRE BUS', 70, 75);

        const pcbTex = new THREE.CanvasTexture(pcbCanvas);
        const pcbGeo = new THREE.BoxGeometry(1.8, 0.2, 3.2);
        const pcbMat = new THREE.MeshStandardMaterial({ map: pcbTex, roughness: 0.4, metalness: 0.1 });
        const pcb = new THREE.Mesh(pcbGeo, pcbMat);
        pcb.position.y = -0.5;
        dhtGroup.add(pcb);

        // Plated Corner M3 Mounting Hole with Silver Annular Pad
        const holeGeo = new THREE.RingGeometry(0.18, 0.28, 24);
        const holeMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95, roughness: 0.2 });
        const holeRing = new THREE.Mesh(holeGeo, holeMat);
        holeRing.position.set(0, -0.39, -1.2);
        holeRing.rotation.x = -Math.PI / 2;
        dhtGroup.add(holeRing);

        // Signature Molded Sky-Blue ABS Plastic Housing with Top Mounting Tab
        const caseGroup = new THREE.Group();
        caseGroup.position.y = 0.55;

        // Top Mounting Eyelet Tab
        const eyeletGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.4, 24);
        const dhtBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45, metalness: 0.05 });
        const eyelet = new THREE.Mesh(eyeletGeo, dhtBlueMat);
        eyelet.position.set(0, 1.15, 0);
        const eyeletHole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.45, 16), new THREE.MeshBasicMaterial({ color: 0x09090b }));
        eyeletHole.position.set(0, 1.15, 0);
        caseGroup.add(eyelet, eyeletHole);

        // Main Shell with High-Res Front Texture
        const dhtCanvas = document.createElement('canvas');
        dhtCanvas.width = 512;
        dhtCanvas.height = 512;
        const dhtCtx = dhtCanvas.getContext('2d');

        // Sky-blue ABS plastic
        dhtCtx.fillStyle = '#0284c7';
        dhtCtx.fillRect(0, 0, 512, 512);

        // Shell bevel border
        dhtCtx.strokeStyle = '#0369a1';
        dhtCtx.lineWidth = 12;
        dhtCtx.strokeRect(10, 10, 492, 492);

        // 4 Vertical Ventilation Louvers (Dark interior cutouts)
        dhtCtx.fillStyle = '#082f49';
        for (let x = 80; x <= 400; x += 90) {
            dhtCtx.fillRect(x, 80, 44, 250);
            // Grille louver shadow bevel
            dhtCtx.strokeStyle = '#0284c7';
            dhtCtx.lineWidth = 4;
            dhtCtx.strokeRect(x, 80, 44, 250);
        }

        // Embossed DHT11 Branding and Spec Markings
        dhtCtx.fillStyle = '#ffffff';
        dhtCtx.font = 'bold 56px Arial, sans-serif';
        dhtCtx.fillText('DHT11', 150, 410);

        dhtCtx.font = 'bold 22px "JetBrains Mono", monospace';
        dhtCtx.fillStyle = '#bae6fd';
        dhtCtx.fillText('HUMIDITY & TEMP SENSOR', 85, 450);

        const dhtTex = new THREE.CanvasTexture(dhtCanvas);
        const caseGeo = new THREE.BoxGeometry(1.6, 2.0, 0.85);
        const caseMat = new THREE.MeshStandardMaterial({ map: dhtTex, roughness: 0.45, metalness: 0.05 });
        const body = new THREE.Mesh(caseGeo, caseMat);
        body.castShadow = true;
        caseGroup.add(body);

        // Visible Internal Sensor Elements (Behind Louvers!)
        // 1. Dark Ceramic Resistive Humidity-Sensing Substrate with Interleaved Comb Electrodes
        const substrateGeo = new THREE.BoxGeometry(1.1, 1.2, 0.1);
        const substrateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
        const substrate = new THREE.Mesh(substrateGeo, substrateMat);
        substrate.position.set(0, 0.1, 0.15);
        // Interleaved silver electrode lines
        for (let y = -0.4; y <= 0.4; y += 0.15) {
            const electrode = new THREE.Mesh(
                new THREE.BoxGeometry(0.85, 0.03, 0.02),
                new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95, roughness: 0.2 })
            );
            electrode.position.set(0, y, 0.06);
            substrate.add(electrode);
        }
        caseGroup.add(substrate);

        // 2. Miniature NTC Bead Thermistor (Dark Green Glass Teardrop Bead on Nickel Leads)
        const thermistorGeo = new THREE.SphereGeometry(0.12, 16, 16);
        const thermistorMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.3, metalness: 0.2 });
        const thermistor = new THREE.Mesh(thermistorGeo, thermistorMat);
        thermistor.scale.set(1.0, 1.4, 0.8);
        thermistor.position.set(0.3, -0.4, 0.25);
        // Nickel leads
        const lead1 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.35, 8), new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.9 }));
        lead1.position.set(0.26, -0.6, 0.25);
        const lead2 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.35, 8), new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.9 }));
        lead2.position.set(0.34, -0.6, 0.25);
        caseGroup.add(thermistor, lead1, lead2);
        dhtGroup.add(caseGroup);

        // SMD 4.7kΩ Pull-Up Resistor (Black with white "472" marking)
        const rSmd = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.12, 0.18),
            new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.8 })
        );
        rSmd.position.set(0.45, -0.38, 0.8);
        // Solder fillets
        const rSol1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.18), new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95 }));
        rSol1.position.set(0.28, -0.38, 0.8);
        const rSol2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.18), new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95 }));
        rSol2.position.set(0.62, -0.38, 0.8);
        dhtGroup.add(rSmd, rSol1, rSol2);

        // SMD 100nF Ceramic Decoupling Capacitor (Terracotta)
        const capSmd = new THREE.Mesh(
            new THREE.BoxGeometry(0.3, 0.14, 0.18),
            new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.5 })
        );
        capSmd.position.set(-0.45, -0.38, 0.8);
        dhtGroup.add(capSmd);

        // Red Power LED
        const pwrLed = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.12, 0.14),
            new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        pwrLed.position.set(0, -0.38, 0.9);
        dhtGroup.add(pwrLed);

        // 3-Pin Male 2.54mm Gold Header with Black Molded Plastic Collar Spacer
        const headerBlock = new THREE.Mesh(
            new THREE.BoxGeometry(0.85, 0.25, 0.3),
            new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.85 })
        );
        headerBlock.position.set(0, -0.7, 1.2);
        dhtGroup.add(headerBlock);

        const goldPinMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.95, roughness: 0.15 });
        for (let i = 0; i < 3; i++) {
            const x = -0.28 + i * 0.28;
            const pin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.06), goldPinMat);
            pin.position.set(x, -0.95, 1.2);
            dhtGroup.add(pin);
        }

        this.meshDHT11 = body;
        this.registerSelectable(body, "DHT11 Sensor", "Digital environmental sensor measuring room conditions, coupled with a dynamic thermal ODE tracking motor casing heating.", "dht11");
        this.scene.add(dhtGroup);
    }

    /* ========================================================================= */
    /* 6. PHOTOREALISTIC HC-SR04 ULTRASONIC DISTANCE SENSOR                      */
    /* ========================================================================= */
    buildHCSR04Sensor() {
        const hcGroup = new THREE.Group();
        hcGroup.position.set(0.5, 1.0, -4.5);
        hcGroup.name = "HC_SR04_SENSOR";

        // Signature High-Density Blue FR-4 PCB with Plated M2 Corner Holes
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#0369a1';
        ctx.fillRect(0, 0, 1024, 512);

        // PCB Silk Bevel Border
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 8;
        ctx.strokeRect(16, 16, 992, 480);

        // Crisp Silkscreen Markings
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 64px Arial, sans-serif';
        ctx.fillText('HC-SR04', 380, 85);

        ctx.font = 'bold 36px "JetBrains Mono", monospace';
        ctx.fillText('VCC   TRIG   ECHO   GND', 240, 460);

        ctx.font = 'bold 24px "JetBrains Mono", monospace';
        ctx.fillStyle = '#bae6fd';
        ctx.fillText('ULTRASONIC RANGEFINDER • REV 2.0', 270, 130);

        const pcbTex = new THREE.CanvasTexture(canvas);
        const pcbGeo = new THREE.BoxGeometry(4.4, 2.1, 0.22);
        const pcbMat = new THREE.MeshStandardMaterial({ map: pcbTex, roughness: 0.4, metalness: 0.1 });
        const pcb = new THREE.Mesh(pcbGeo, pcbMat);
        pcb.castShadow = true;
        hcGroup.add(pcb);

        // 2x Plated M2 Corner Mounting Holes with Silver Annular Rings
        const makeM2Hole = (x, y) => {
            const h = new THREE.Mesh(
                new THREE.RingGeometry(0.12, 0.22, 24),
                new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95, roughness: 0.2 })
            );
            h.position.set(x, y, 0.12);
            return h;
        };
        hcGroup.add(makeM2Hole(-1.95, -0.8), makeM2Hole(1.95, -0.8));

        // Metal HC-49S 4.000 MHz Low-Profile Quartz Crystal Oscillator
        const xtalGeo = new THREE.BoxGeometry(0.75, 0.32, 0.25);
        const xtalMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.95, roughness: 0.15 });
        const crystal = new THREE.Mesh(xtalGeo, xtalMat);
        crystal.position.set(0, 0.3, 0.2);
        hcGroup.add(crystal);

        // LM324 Quad Operational Amplifier SOIC-14 IC
        const lm324Grp = new THREE.Group();
        lm324Grp.position.set(0, -0.3, 0.18);
        const icBody = new THREE.Mesh(
            new THREE.BoxGeometry(1.1, 0.45, 0.12),
            new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 })
        );
        // Pin 1 dot
        const icDot = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 12), new THREE.MeshBasicMaterial({ color: 0x71717a }));
        icDot.position.set(-0.45, 0.12, 0.07);
        lm324Grp.add(icBody, icDot);

        // 14 Silver Gull-Wing Leadframe Pins
        const icPinMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95 });
        for (let i = 0; i < 7; i++) {
            const x = -0.45 + i * 0.15;
            const pTop = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.04), icPinMat);
            pTop.position.set(x, 0.28, 0);
            const pBot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.04), icPinMat);
            pBot.position.set(x, -0.28, 0);
            lm324Grp.add(pTop, pBot);
        }
        hcGroup.add(lm324Grp);

        // Dual Aluminum Cylindrical Acoustic Transducers (T and R) with Protective Wire Mesh
        // and Black Rubber Acoustic Decoupling Grommets
        const makeTransducer = (letter) => {
            const trGroup = new THREE.Group();

            // Black Rubber Acoustic Decoupling Isolation Grommet at PCB Base
            const grommetGeo = new THREE.CylinderGeometry(0.78, 0.78, 0.12, 32);
            const grommetMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
            const grommet = new THREE.Mesh(grommetGeo, grommetMat);
            grommet.rotation.x = Math.PI / 2;
            grommet.position.z = 0.06;
            trGroup.add(grommet);

            // Spun Aluminum Outer Resonator Can
            const canGeo = new THREE.CylinderGeometry(0.72, 0.72, 0.96, 36);
            const canMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95, roughness: 0.16 });
            const can = new THREE.Mesh(canGeo, canMat);
            can.rotation.x = Math.PI / 2;
            can.position.z = 0.54;
            trGroup.add(can);

            // Aluminum Front Rim Bezel
            const rimGeo = new THREE.TorusGeometry(0.70, 0.04, 16, 36);
            const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.12 });
            const rim = new THREE.Mesh(rimGeo, rimMat);
            rim.position.z = 1.02;
            trGroup.add(rim);

            // Front Protective Stainless-Steel Wire Mesh Disk with Stamped Letter T or R
            const meshCanvas = document.createElement('canvas');
            meshCanvas.width = 512;
            meshCanvas.height = 512;
            const mCtx = meshCanvas.getContext('2d');

            mCtx.fillStyle = '#94a3b8';
            mCtx.fillRect(0, 0, 512, 512);

            // Fine acoustic mesh grid lines
            mCtx.strokeStyle = '#64748b';
            mCtx.lineWidth = 1.5;
            for (let g = 0; g <= 512; g += 16) {
                mCtx.beginPath(); mCtx.moveTo(g, 0); mCtx.lineTo(g, 512); mCtx.stroke();
                mCtx.beginPath(); mCtx.moveTo(0, g); mCtx.lineTo(512, g); mCtx.stroke();
            }

            // Concentric acoustic diffraction rings
            mCtx.strokeStyle = '#334155';
            mCtx.lineWidth = 4;
            for (let r = 40; r <= 220; r += 40) {
                mCtx.beginPath();
                mCtx.arc(256, 256, r, 0, Math.PI * 2);
                mCtx.stroke();
            }

            // Stamped bold letter T or R in center
            mCtx.fillStyle = '#0f172a';
            mCtx.font = 'bold 160px Arial, sans-serif';
            mCtx.textAlign = 'center';
            mCtx.textBaseline = 'middle';
            mCtx.fillText(letter, 256, 256);

            const meshTex = new THREE.CanvasTexture(meshCanvas);
            const frontGeo = new THREE.CircleGeometry(0.68, 36);
            const frontMat = new THREE.MeshStandardMaterial({ map: meshTex, roughness: 0.45 });
            const front = new THREE.Mesh(frontGeo, frontMat);
            front.position.z = 1.03;
            trGroup.add(front);

            return trGroup;
        };

        const transT = makeTransducer('T'); // Transmitter
        transT.position.set(-1.25, 0, 0);
        const transR = makeTransducer('R'); // Receiver
        transR.position.set(1.25, 0, 0);
        hcGroup.add(transT, transR);

        // 4 Right-Angle Male 2.54mm Gold Header Pins with Black Plastic Spacer Collar
        const headerBlock = new THREE.Mesh(
            new THREE.BoxGeometry(1.2, 0.25, 0.3),
            new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.85 })
        );
        headerBlock.position.set(0, -1.05, -0.15);
        hcGroup.add(headerBlock);

        const pinMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.95, roughness: 0.15 });
        for (let i = 0; i < 4; i++) {
            const x = -0.45 + i * 0.3;
            const pin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.06), pinMat);
            pin.position.set(x, -1.25, -0.15);
            hcGroup.add(pin);
        }

        // Expanding Acoustic Wavefront Rings
        const ringGeo = new THREE.TorusGeometry(1.2, 0.03, 16, 32);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0x00f2fe, transparent: true, opacity: 0.5 });
        for (let i = 0; i < 3; i++) {
            const ring = new THREE.Mesh(ringGeo, ringMat.clone());
            ring.position.set(0, 0, 1.8 + i * 1.6);
            ring.userData = { initialZ: 1.8 + i * 1.6 };
            hcGroup.add(ring);
            this.ultrasonicRings.push(ring);
        }

        // 3D Movable Target Obstacle with Calibrated Metric Linear Guide Rail
        const obstacleGroup = new THREE.Group();

        // Extruded Machined Aluminum Linear Rail on Workbench
        const railGeo = new THREE.BoxGeometry(0.4, 0.12, 14.0);
        const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.2 });
        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(0, -0.9, 6.5);
        obstacleGroup.add(rail);

        // Sliding Reflector Target Assembly
        const targetGroup = new THREE.Group();
        targetGroup.position.set(0, 0, 6.5);

        // Acoustic Reflector Board (Plywood/Phenolic with High-Visibility Chevron Pattern)
        const targetGeo = new THREE.BoxGeometry(3.0, 2.4, 0.35);
        const targetCanvas = document.createElement('canvas');
        targetCanvas.width = 256;
        targetCanvas.height = 256;
        const tCtx = targetCanvas.getContext('2d');
        tCtx.fillStyle = '#d97706';
        tCtx.fillRect(0, 0, 256, 256);
        // High-vis black warning diagonals
        tCtx.fillStyle = '#18181b';
        tCtx.beginPath();
        tCtx.moveTo(0, 0); tCtx.lineTo(60, 0); tCtx.lineTo(256, 196); tCtx.lineTo(256, 256); tCtx.lineTo(196, 256); tCtx.lineTo(0, 60);
        tCtx.fill();
        tCtx.font = 'bold 24px "JetBrains Mono", monospace';
        tCtx.fillStyle = '#ffffff';
        tCtx.fillText('TARGET', 75, 135);

        const targetTex = new THREE.CanvasTexture(targetCanvas);
        const targetMat = new THREE.MeshStandardMaterial({ map: targetTex, roughness: 0.4 });
        const targetBoard = new THREE.Mesh(targetGeo, targetMat);
        targetBoard.castShadow = true;
        targetGroup.add(targetBoard);

        // Rail Slider Carriage Clamp with Knurled Brass Thumb-Screw
        const carriageGeo = new THREE.BoxGeometry(0.7, 0.3, 0.8);
        const carriageMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.3 });
        const carriage = new THREE.Mesh(carriageGeo, carriageMat);
        carriage.position.set(0, -0.85, 0);
        const thumbScrew = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.14, 0.2, 16),
            new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.95, roughness: 0.2 })
        );
        thumbScrew.rotation.z = Math.PI / 2;
        thumbScrew.position.set(0.4, -0.85, 0);
        targetGroup.add(carriage, thumbScrew);

        this.targetObstacle = targetGroup;
        obstacleGroup.add(this.targetObstacle);
        hcGroup.add(obstacleGroup);

        this.meshHCSR04 = pcb;
        this.registerSelectable(pcb, "HC-SR04 Ultrasonic Sensor", "Acoustic rangefinder calculating obstacle distance from time-of-flight (v = 331.3 + 0.606*T).", "ultrasonic");
        this.registerSelectable(targetBoard, "Ultrasonic Target Obstacle", "Virtual acoustic reflector. Adjust the Distance slider to simulate proximity detection.", "ultrasonic");
        this.scene.add(hcGroup);
    }

    /* ========================================================================= */
    /* 7. PHOTOREALISTIC BENCHTOP DC POWER SUPPLY INSTRUMENT                     */
    /* ========================================================================= */
    buildPowerSupplyUnit() {
        const psGroup = new THREE.Group();
        psGroup.position.set(9.8, 1.8, -4.5);
        psGroup.name = "POWER_SUPPLY";

        // Rugged Instrument Cabinet (Matte dark graphite powder-coat cold-rolled steel)
        const bodyGeo = new THREE.BoxGeometry(5.4, 3.6, 4.4);
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.25 });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.castShadow = true;
        psGroup.add(body);

        // 4x Non-Slip Molded Black Rubber Feet on Cabinet Underside
        const makeFoot = (x, z) => {
            const foot = new THREE.Mesh(
                new THREE.CylinderGeometry(0.3, 0.35, 0.18, 16),
                new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.95 })
            );
            foot.position.set(x, -1.89, z);
            return foot;
        };
        psGroup.add(
            makeFoot(-2.2, -1.7),
            makeFoot(2.2, -1.7),
            makeFoot(-2.2, 1.7),
            makeFoot(2.2, 1.7)
        );

        // Side Cooling Ventilation Louvers (Stamped Horizontal Slots on Left & Right Flanks)
        const louverMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
        for (let i = 0; i < 6; i++) {
            const y = -0.5 + i * 0.25;
            // Left flank louvers
            const louverL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 2.2), louverMat);
            louverL.position.set(-2.72, y, 0);
            // Right flank louvers
            const louverR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 2.2), louverMat);
            louverR.position.set(2.72, y, 0);
            psGroup.add(louverL, louverR);
        }

        // Top Folding Carrying Handle with Silver Pivot Brackets
        const handleGroup = new THREE.Group();
        handleGroup.position.set(0, 1.8, 0);

        const handleGeo = new THREE.TorusGeometry(1.4, 0.14, 16, 32, Math.PI);
        const handleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.25 });
        const handle = new THREE.Mesh(handleGeo, handleMat);
        handleGroup.add(handle);

        // Textured black rubber center grip on handle
        const gripGeo = new THREE.CylinderGeometry(0.2, 0.2, 1.2, 24);
        const gripMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.9 });
        const grip = new THREE.Mesh(gripGeo, gripMat);
        grip.rotation.z = Math.PI / 2;
        grip.position.y = 1.4;
        handleGroup.add(grip);
        psGroup.add(handleGroup);

        // Dynamic Digital 7-Segment Front Panel Display
        this.psCanvas = document.createElement('canvas');
        this.psCanvas.width = 512;
        this.psCanvas.height = 512;
        this.updatePowerSupplyDisplay(12.0, 0.0, 0.0, true);

        this.psTexture = new THREE.CanvasTexture(this.psCanvas);
        const panelGeo = new THREE.PlaneGeometry(5.2, 3.4);
        const panelMat = new THREE.MeshBasicMaterial({ map: this.psTexture });
        this.powerSupplyScreenMesh = new THREE.Mesh(panelGeo, panelMat);
        this.powerSupplyScreenMesh.position.set(0, 0, 2.22);
        psGroup.add(this.powerSupplyScreenMesh);

        // Knurled Rotary Adjustment Knobs (Voltage Coarse/Fine & Current Coarse/Fine)
        const makeKnob = (radius, length, label) => {
            const kGroup = new THREE.Group();
            // Dark knurled cylindrical body
            const knobBase = new THREE.Mesh(
                new THREE.CylinderGeometry(radius, radius, length, 32),
                new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.3 })
            );
            knobBase.rotation.x = Math.PI / 2;

            // Brushed aluminum front cap with indicator tick
            const knobFace = new THREE.Mesh(
                new THREE.CylinderGeometry(radius * 0.9, radius * 0.9, 0.05, 32),
                new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.92, roughness: 0.15 })
            );
            knobFace.rotation.x = Math.PI / 2;
            knobFace.position.z = length / 2 + 0.02;

            // Indicator pointer tick mark
            const tick = new THREE.Mesh(
                new THREE.BoxGeometry(0.04, radius * 0.7, 0.02),
                new THREE.MeshBasicMaterial({ color: 0x09090b })
            );
            tick.position.set(0, radius * 0.45, length / 2 + 0.05);

            kGroup.add(knobBase, knobFace, tick);
            return kGroup;
        };

        // Voltage Coarse & Fine Knobs
        const vCoarseKnob = makeKnob(0.38, 0.42, "VOLT_COARSE");
        vCoarseKnob.position.set(-1.4, -0.65, 2.22);
        const vFineKnob = makeKnob(0.26, 0.35, "VOLT_FINE");
        vFineKnob.position.set(-0.6, -0.65, 2.22);

        // Current Coarse & Fine Knobs
        const iCoarseKnob = makeKnob(0.38, 0.42, "CURR_COARSE");
        iCoarseKnob.position.set(0.2, -0.65, 2.22);
        const iFineKnob = makeKnob(0.26, 0.35, "CURR_FINE");
        iFineKnob.position.set(1.0, -0.65, 2.22);

        psGroup.add(vCoarseKnob, vFineKnob, iCoarseKnob, iFineKnob);

        // Heavy-Duty 4mm Banana Safety Binding Posts (+ Red, - Black, GND Green)
        const makePost = (colorHex) => {
            const pGroup = new THREE.Group();
            // Colored insulating collar
            const postBody = new THREE.Mesh(
                new THREE.CylinderGeometry(0.18, 0.18, 0.45, 24),
                new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35 })
            );
            postBody.rotation.x = Math.PI / 2;

            // Brass center sleeve
            const brassRing = new THREE.Mesh(
                new THREE.CylinderGeometry(0.12, 0.12, 0.48, 16),
                new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.95, roughness: 0.2 })
            );
            brassRing.rotation.x = Math.PI / 2;

            // 4mm central banana plug receptacle hole
            const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 16), new THREE.MeshBasicMaterial({ color: 0x09090b }));
            hole.rotation.x = Math.PI / 2;
            hole.position.z = 0.25;

            pGroup.add(postBody, brassRing, hole);
            return pGroup;
        };

        const postRed = makePost(0xef4444); postRed.position.set(1.6, -1.15, 2.22);
        const postBlack = makePost(0x18181b); postBlack.position.set(2.0, -1.15, 2.22);
        const postGreen = makePost(0x10b981); postGreen.position.set(2.4, -1.15, 2.22);
        psGroup.add(postRed, postBlack, postGreen);

        // Illuminated Red Rocker Power Switch with Bezel Frame
        const switchGroup = new THREE.Group();
        switchGroup.position.set(-2.1, -1.15, 2.22);

        // Black bezel frame
        const swFrame = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.8, 0.12), new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.8 }));
        // Translucent illuminated red rocker actuator
        const swRocker = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.22), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
        swRocker.position.z = 0.08;
        // White "I / O" rocker silkscreen
        const swDot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        swDot.position.set(0, 0.16, 0.2);
        const swCirc = new THREE.Mesh(new THREE.RingGeometry(0.04, 0.07, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        swCirc.position.set(0, -0.16, 0.2);

        switchGroup.add(swFrame, swRocker, swDot, swCirc);
        psGroup.add(switchGroup);

        this.meshPowerSupply = body;
        this.registerSelectable(body, "DC Power Supply", "Configurable 0-24V Bench Instrument. Supplies motor rail voltage, sets current limits, and monitors active power dissipation.", "powersupply");
        this.scene.add(psGroup);
    }

    updatePowerSupplyDisplay(voltage, current, power, isOnline) {
        if (!this.psCanvas) return;
        const ctx = this.psCanvas.getContext('2d');

        // Brushed dark metal panel
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, 0, 512, 512);

        // Header silkscreen
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 20px "JetBrains Mono", monospace';
        ctx.fillText('LOOPDOCTOR LAB PS-3005D', 35, 45);
        ctx.font = '14px Arial, sans-serif';
        ctx.fillText('0-24V 3A REGULATED DC POWER SUPPLY', 35, 70);

        // Recessed Digital LED Display Windows
        ctx.fillStyle = '#09090b';
        ctx.fillRect(35, 95, 215, 110); // Voltage window
        ctx.fillRect(265, 95, 215, 110); // Current window

        // Glowing digital LED digits
        if (isOnline) {
            // Voltage (Cyan LED)
            ctx.fillStyle = '#00f2fe';
            ctx.font = 'bold 64px "JetBrains Mono", monospace';
            ctx.fillText(voltage.toFixed(1), 50, 175);
            ctx.font = 'bold 24px "JetBrains Mono", monospace';
            ctx.fillText('V', 205, 175);

            // Current (Amber LED)
            ctx.fillStyle = '#f59e0b';
            ctx.font = 'bold 64px "JetBrains Mono", monospace';
            ctx.fillText(current.toFixed(2), 280, 175);
            ctx.font = 'bold 24px "JetBrains Mono", monospace';
            ctx.fillText('A', 435, 175);
        } else {
            ctx.fillStyle = '#334155';
            ctx.font = 'bold 64px "JetBrains Mono", monospace';
            ctx.fillText('OFF', 70, 175);
            ctx.fillText('OFF', 300, 175);
        }

        // Status indicators: C.V. (Constant Voltage) and C.C. (Current Clamped)
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(60, 240, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 16px "JetBrains Mono", monospace';
        ctx.fillText('C.V.', 75, 245);

        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(150, 240, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('C.C.', 165, 245);

        // Active Power Metering
        ctx.fillStyle = '#00f2fe';
        ctx.font = 'bold 18px "JetBrains Mono", monospace';
        ctx.fillText(`POWER: ${power.toFixed(1)} W`, 270, 245);

        // Control Knob & Terminal Silk Labels
        ctx.fillStyle = '#94a3b8';
        ctx.font = '14px Arial, sans-serif';
        ctx.fillText('V-COARSE', 45, 485);
        ctx.fillText('V-FINE', 135, 485);
        ctx.fillText('I-COARSE', 215, 485);
        ctx.fillText('I-FINE', 305, 485);
        ctx.fillText('+', 375, 485);
        ctx.fillText('-', 425, 485);
        ctx.fillText('GND', 470, 485);
        ctx.fillText('POWER', 15, 485);

        if (this.psTexture) {
            this.psTexture.needsUpdate = true;
        }
    }

    /* ========================================================================= */
    /* 8. REAL-LIFE HOOKUP WIRE HARNESSES WITH DUPONT CONNECTOR HOUSINGS         */
    /* ========================================================================= */
    buildWireHarnesses() {
        const wireDefs = [
            // 1. Power Supply (+) -> L293D VCC2 (Red)
            { from: [11.4, 0.65, -2.28], mid: [4.0, 0.7, 0.0], to: [-2.7, 0.7, 4.9], color: 0xef4444, label: "+12V Motor Supply Rail", comps: ["POWER_SUPPLY", "L293D_DRIVER"] },
            // 2. Power Supply (-) -> Common Ground (Black)
            { from: [11.8, 0.65, -2.28], mid: [3.5, 0.4, 1.0], to: [-1.0, 0.5, 1.7], color: 0x18181b, label: "Common Ground (GND)", comps: ["POWER_SUPPLY", "L293D_DRIVER", "STM32_NUCLEO"] },
            // 3. STM32 5V -> L293D VCC1 (Red)
            { from: [-6.0, 0.6, 3.7], mid: [-3.8, 0.6, 3.5], to: [-1.0, 0.5, 1.7], color: 0xf87171, label: "+5V Logic Rail", comps: ["STM32_NUCLEO", "L293D_DRIVER"] },
            // 4. STM32 PA8 (TIM1_CH1 PWM) -> L293D ENA (Amber)
            { from: [-5.8, 0.7, 2.8], mid: [-3.5, 0.8, 2.5], to: [-0.2, 0.6, 1.7], color: 0xf59e0b, label: "PA8 (TIM1_CH1) PWM Drive", comps: ["STM32_NUCLEO", "L293D_DRIVER"] },
            // 5. STM32 PB4, PB5 -> L293D IN1, IN2 (Blue)
            { from: [-5.8, 0.7, 2.2], mid: [-3.5, 0.7, 2.2], to: [0.3, 0.6, 1.7], color: 0x3b82f6, label: "PB4/PB5 Direction GPIOs", comps: ["STM32_NUCLEO", "L293D_DRIVER"] },
            // 6. L293D OUT1, OUT2 -> DC Motor Terminals (Orange)
            { from: [0.7, 0.7, 4.9], mid: [3.5, 1.1, 4.5], to: [6.5, 1.8, 0.8], color: 0xf97316, label: "Motor H-Bridge Terminals", comps: ["L293D_DRIVER", "DC_MOTOR_ENCODER"] },
            // 7. Optical Encoder OUT -> STM32 PA6 (Green)
            { from: [7.85, 0.6, 3.65], mid: [1.0, 1.5, 6.2], to: [-5.8, 0.7, 4.2], color: 0x10b981, label: "PA6 Optical Encoder Pulse Feedback", comps: ["DC_MOTOR_ENCODER", "STM32_NUCLEO"] },
            // 8. DHT11 Data -> STM32 PB9 (Purple)
            { from: [-6.5, 0.1, -4.5], mid: [-7.2, 0.6, -0.5], to: [-6.0, 0.7, 1.0], color: 0xa855f7, label: "PB9 DHT11 Environmental Data Link", comps: ["DHT11_SENSOR", "STM32_NUCLEO"] },
            // 9. HC-SR04 Trig/Echo -> STM32 PC7, PC8 (Cyan)
            { from: [0.5, 0.1, -4.5], mid: [-3.0, 0.7, -1.0], to: [-6.0, 0.7, 1.5], color: 0x00f2fe, label: "PC7/PC8 Ultrasonic Trigger & Echo", comps: ["HC_SR04_SENSOR", "STM32_NUCLEO"] }
        ];

        // Dupont 2.54mm Connector Housing Material & Geometry
        const dupontMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.85 });
        const terminalMetalMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95, roughness: 0.2 });

        const makeDupontBoot = () => {
            const bootGrp = new THREE.Group();
            // Black nylon body
            const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.38, 0.18), dupontMat);
            // Side crimp latch window cutout revealing terminal contact
            const windowCut = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.08), terminalMetalMat);
            windowCut.position.y = -0.05;
            bootGrp.add(body, windowCut);
            return bootGrp;
        };

        wireDefs.forEach(def => {
            const p0 = new THREE.Vector3(...def.from);
            const p1 = new THREE.Vector3(...def.mid);
            const p2 = new THREE.Vector3(...def.to);
            const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);

            // Flexible multi-strand silicone-insulated hookup wire tube
            const tubeGeo = new THREE.TubeGeometry(curve, 48, 0.065, 8, false);
            const tubeMat = new THREE.MeshStandardMaterial({
                color: def.color,
                roughness: 0.35,
                metalness: 0.1
            });
            const tube = new THREE.Mesh(tubeGeo, tubeMat);
            tube.userData = { label: def.label, comps: def.comps, baseColor: def.color };
            this.wireHarnesses.push(tube);
            this.scene.add(tube);

            // Black Dupont connector boots with crimp latch windows at wire termination points
            const boot0 = makeDupontBoot();
            boot0.position.copy(p0);
            const boot1 = makeDupontBoot();
            boot1.position.copy(p2);
            this.scene.add(boot0, boot1);
        });

        // Coiled Green/Yellow ESD Grounding Cord from ESD Mat Snap to Bench Frame
        const coilPoints = [];
        const snapPos = new THREE.Vector3(-14.2, 0.12, -9.2);
        const frameGroundPos = new THREE.Vector3(-16.0, -0.4, -11.0);
        const numCoils = 14;
        for (let i = 0; i <= 100; i++) {
            const t = i / 100;
            const px = THREE.MathUtils.lerp(snapPos.x, frameGroundPos.x, t);
            const py = THREE.MathUtils.lerp(snapPos.y, frameGroundPos.y, t) + Math.sin(t * Math.PI * 2 * numCoils) * 0.12;
            const pz = THREE.MathUtils.lerp(snapPos.z, frameGroundPos.z, t) + Math.cos(t * Math.PI * 2 * numCoils) * 0.12;
            coilPoints.push(new THREE.Vector3(px, py, pz));
        }
        const coilCurve = new THREE.CatmullRomCurve3(coilPoints);
        const coilGeo = new THREE.TubeGeometry(coilCurve, 120, 0.04, 6, false);
        const coilMat = new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.4 });
        const esdCoil = new THREE.Mesh(coilGeo, coilMat);
        this.scene.add(esdCoil);
    }

    /* ========================================================================= */
    /* 9. FLOATING 3D BILLBOARD CALLOUT LABELS                                  */
    /* ========================================================================= */
    createBillboardLabel(index, title, subtitle, position, targetMesh, compKey, accentHex = 0x00f2fe) {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 160;
        const ctx = canvas.getContext('2d');

        const accentColorStr = '#' + accentHex.toString(16).padStart(6, '0');

        // Draw HUD Callout pill
        const w = 488;
        const h = 112;
        const x = 12;
        const y = 12;
        const r = 16;

        ctx.save();
        // Background with dark glass fill & glowing border
        ctx.fillStyle = 'rgba(10, 15, 29, 0.94)';
        ctx.strokeStyle = accentColorStr;
        ctx.lineWidth = 3.5;

        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Accent badge circle on the left with number [1], [2], ...
        ctx.fillStyle = accentColorStr;
        ctx.beginPath();
        ctx.arc(x + 48, y + 56, 32, 0, Math.PI * 2);
        ctx.fill();

        // Number inside circle
        ctx.fillStyle = '#0a0f1d';
        ctx.font = '900 34px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${index}`, x + 48, y + 57);

        // Component Title
        ctx.textAlign = 'left';
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 24px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(title, x + 96, y + 42);

        // Subtitle / Technical Specs
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 17px "JetBrains Mono", monospace';
        ctx.fillText(subtitle, x + 96, y + 78);

        // Downward pointer arrow notch at bottom center
        ctx.fillStyle = accentColorStr;
        ctx.beginPath();
        ctx.moveTo(256 - 16, y + h);
        ctx.lineTo(256 + 16, y + h);
        ctx.lineTo(256, y + h + 22);
        ctx.closePath();
        ctx.fill();

        ctx.restore();

        const texture = new THREE.CanvasTexture(canvas);
        texture.minFilter = THREE.LinearFilter;
        const spriteMat = new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            depthTest: false
        });
        const sprite = new THREE.Sprite(spriteMat);
        sprite.position.copy(position);
        sprite.scale.set(4.8, 1.5, 1.0);
        sprite.renderOrder = 999;
        sprite.userData = {
            isBillboard: true,
            targetMesh: targetMesh,
            compKey: compKey,
            title: title
        };

        // Dashed anchor stem line from bottom of label down to the hardware component
        const stemBottomY = Math.max(0.3, position.y - 2.8);
        const lineGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(position.x, position.y - 0.75, position.z),
            new THREE.Vector3(position.x, stemBottomY, position.z)
        ]);
        const lineMat = new THREE.LineDashedMaterial({
            color: accentHex,
            dashSize: 0.25,
            gapSize: 0.15,
            transparent: true,
            opacity: 0.75,
            depthTest: false
        });
        const stemLine = new THREE.Line(lineGeo, lineMat);
        stemLine.computeLineDistances();
        stemLine.renderOrder = 998;

        const labelGroup = new THREE.Group();
        labelGroup.name = `LABEL_${compKey.toUpperCase()}`;
        labelGroup.add(sprite);
        labelGroup.add(stemLine);
        this.scene.add(labelGroup);
        this.componentLabels.push(labelGroup);
        this.selectableObjects.push(sprite);
    }

    buildBillboardLabels() {
        this.createBillboardLabel(
            1,
            "STM32 NUCLEO-F446RE",
            "ARM Cortex-M4 @ 180MHz • Main Controller",
            new THREE.Vector3(-8.5, 3.8, 3.5),
            this.meshNucleo,
            'stm32',
            0x00f2fe
        );
        this.createBillboardLabel(
            2,
            "L293D MOTOR DRIVER",
            "Dual H-Bridge Module • PWM Power Stage",
            new THREE.Vector3(-1.0, 3.8, 3.5),
            this.meshDriver,
            'driver',
            0x3b82f6
        );
        this.createBillboardLabel(
            3,
            "RS-380SH DC MOTOR",
            "12V Brushed Actuator • Coupled ODE Dynamic Twin",
            new THREE.Vector3(5.0, 4.8, 1.8),
            this.meshMotor,
            'motor',
            0xf59e0b
        );
        this.createBillboardLabel(
            4,
            "ROTARY ENCODER",
            "20-PPR Precision Optical Slotted Disc",
            new THREE.Vector3(8.0, 4.6, 5.8),
            this.meshEncoder,
            'encoder',
            0xa855f7
        );
        this.createBillboardLabel(
            5,
            "DHT11 SENSOR",
            "Ambient & Motor Dynamic Joule Thermal Sensor",
            new THREE.Vector3(-6.5, 3.6, -4.5),
            this.meshDHT11,
            'dht11',
            0x38bdf8
        );
        this.createBillboardLabel(
            6,
            "HC-SR04 ULTRASONIC",
            "40kHz Dual Transducer Acoustic Rangefinder",
            new THREE.Vector3(0.5, 3.6, -4.5),
            this.meshHCSR04,
            'ultrasonic',
            0x10b981
        );
        this.createBillboardLabel(
            7,
            "BENCHTOP DC SUPPLY",
            "Regulated 12V / 5A Laboratory Power Supply",
            new THREE.Vector3(9.8, 5.2, -4.5),
            this.meshPowerSupply,
            'powersupply',
            0xef4444
        );
    }

    setLabelsVisible(visible) {
        this.labelsVisible = visible;
        this.componentLabels.forEach(grp => {
            grp.visible = visible;
        });
    }

    registerSelectable(mesh, title, description, compKey = '') {
        mesh.userData.title = title;
        mesh.userData.description = description;
        if (compKey) {
            mesh.userData.compKey = compKey;
        }
        this.selectableObjects.push(mesh);
    }

    onPointerDown(event) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        this.raycaster.setFromCamera(this.mouse, this.camera);
        const intersects = this.raycaster.intersectObjects(this.selectableObjects, true);

        if (intersects.length > 0) {
            const hit = intersects[0].object;
            if (hit.userData && hit.userData.isBillboard && hit.userData.targetMesh) {
                this.selectComponent(hit.userData.targetMesh);
            } else {
                this.selectComponent(hit);
            }
        }
    }

    selectComponent(obj) {
        this.selectedComponent = obj;
        const title = obj.userData.title || "Virtual Component";
        const desc = obj.userData.description || "";
        const compKey = obj.userData.compKey || (obj.parent ? obj.parent.name : "COMPONENT");

        // Highlight connected wires
        if (this.isWireHighlightMode && obj.parent) {
            const compName = obj.parent.name;
            this.wireHarnesses.forEach(wire => {
                if (wire.userData.comps.includes(compName)) {
                    wire.material.emissive = new THREE.Color(0x00f2fe);
                    wire.material.emissiveIntensity = 0.85;
                } else {
                    wire.material.emissive = new THREE.Color(0x000000);
                    wire.material.emissiveIntensity = 0.0;
                }
            });
        }

        // Trigger UI event for Inspector drawer
        const event = new CustomEvent('component-selected', {
            detail: { title, desc, name: compKey, userData: obj.userData }
        });
        window.dispatchEvent(event);
    }

    setWiresVisible(visible) {
        this.wireHarnesses.forEach(wire => {
            wire.visible = visible;
        });
    }

    highlightWireGroup(group) {
        this.wireHarnesses.forEach(wire => {
            const wireDesc = (wire.userData.label || "").toLowerCase();
            const wireComps = (wire.userData.comps || []).map(c => c.toLowerCase());
            let match = false;

            if (group === 'power') {
                match = wireDesc.includes('vcc') || wireDesc.includes('gnd') || wireDesc.includes('12v') || wireDesc.includes('5v') || wireComps.includes('power_supply');
            } else if (group === 'pwm') {
                match = wireDesc.includes('pwm') || wireDesc.includes('dir') || wireDesc.includes('in1') || wireDesc.includes('in2') || wireDesc.includes('ena');
            } else if (group === 'encoder') {
                match = wireDesc.includes('encoder') || wireDesc.includes('pulse') || wireComps.includes('dc_motor_encoder');
            } else if (group === 'sensors') {
                match = wireDesc.includes('dht11') || wireDesc.includes('ultrasonic') || wireDesc.includes('echo') || wireDesc.includes('trig') || wireComps.includes('dht11_sensor') || wireComps.includes('hc_sr04_sensor');
            }

            if (match) {
                wire.material.emissive = new THREE.Color(wire.userData.baseColor || 0x00f2fe);
                wire.material.emissiveIntensity = 0.85;
            } else {
                wire.material.emissive = new THREE.Color(0x000000);
                wire.material.emissiveIntensity = 0.0;
            }
        });
    }

    toggleWireHighlight(enabled) {
        this.isWireHighlightMode = enabled;
        this.wireHarnesses.forEach(wire => {
            if (enabled) {
                wire.material.emissive = new THREE.Color(wire.userData.baseColor);
                wire.material.emissiveIntensity = 0.5;
            } else {
                wire.material.emissive = new THREE.Color(0x000000);
                wire.material.emissiveIntensity = 0.0;
            }
        });
    }

    onResize() {
        this.onWindowResize();
    }

    setCameraPreset(preset) {
        if (!this.controls) return;
        switch (preset) {
            case 'top':
                this.camera.position.set(0, 32, 0.1);
                this.controls.target.set(0, 0, 0);
                break;
            case 'front':
                this.camera.position.set(0, 4, 28);
                this.controls.target.set(0, 1.5, 0);
                break;
            case 'side':
                this.camera.position.set(28, 4, 0);
                this.controls.target.set(0, 1.5, 0);
                break;
            case 'exploded':
                this.camera.position.set(-14, 18, 20);
                this.controls.target.set(-2, 2, 0);
                break;
            case 'isometric':
            case 'reset':
            default:
                this.camera.position.set(0, 16, 26);
                this.controls.target.set(0, 1.5, 0);
                break;
        }
        this.controls.update();
    }

    updateState(state) {
        this.latestState = state;
        if (!state) return;

        // 1. Update Shaft and Encoder Disc Rotation based on angular velocity
        const actualRpm = state.actual_rpm ?? (state.motor ? state.motor.rpm : 0.0);
        const omega = state.angular_velocity ?? (state.motor ? state.motor.angular_velocity : (actualRpm * 2.0 * Math.PI / 60.0));
        this.shaftRotationAngle += omega * 0.02;

        if (this.motorShaft) {
            this.motorShaft.rotation.z = this.shaftRotationAngle;
        }
        if (this.encoderDisc) {
            this.encoderDisc.rotation.z = this.shaftRotationAngle;
        }

        // 2. Pulse Encoder LED whenever slot interrupts optical beam
        if (this.encoderLedMat) {
            const slotState = state.encoder ? state.encoder.slot_state : 0;
            this.encoderLedMat.color.setHex(slotState ? 0xef4444 : 0x1e293b);
        }

        // 3. Pulse STM32 LD2 Green LED
        if (this.stm32LedMat) {
            const isGreen = state.stm32 ? state.stm32.ld2_state : (state.stm32_nucleo ? state.stm32_nucleo.green_led_ld2 : false);
            this.stm32LedMat.color.setHex(isGreen ? 0x10b981 : 0x064e3b);
        }

        // 4. Update Driver Direction LEDs
        if (this.driverLed1Mat && this.driverLed2Mat) {
            const drv = state.driver || state.driver_l293d || {};
            const in1 = drv.in1 || 0;
            const in2 = drv.in2 || 0;
            this.driverLed1Mat.color.setHex(in1 ? 0x10b981 : 0x1e293b);
            this.driverLed2Mat.color.setHex(in2 ? 0xef4444 : 0x1e293b);
        }

        // 5. Update Movable Ultrasonic Target Obstacle Position in 3D
        if (this.targetObstacle) {
            const us = state.ultrasonic || state.hc_sr04 || {};
            const distCm = us.distance_cm ?? (us.target_distance_cm ?? 25.0);
            const zPos = 1.5 + (distCm / 100.0) * 12.0;
            this.targetObstacle.position.z = zPos;
        }

        // 6. Update Dynamic Benchtop Power Supply Display
        const ps = state.power_supply || {};
        const v = ps.voltage_v ?? (ps.voltage ?? 12.0);
        const i = ps.current_a ?? (ps.current_load ?? 0.0);
        const p = ps.power_w ?? (v * i);
        const isOnline = ps.is_enabled ?? (ps.state === 'ON');
        this.updatePowerSupplyDisplay(v, i, p, isOnline);
    }

    animate() {
        this.animFrameId = requestAnimationFrame(this.animate);
        if (this.controls) {
            this.controls.update();
        }

        // Animate expanding ultrasonic wavefront rings
        if (this.ultrasonicRings.length > 0) {
            const time = Date.now() * 0.003;
            this.ultrasonicRings.forEach((ring, index) => {
                const zDist = ((time + index * 1.5) % 8.0);
                ring.position.z = 1.0 + zDist;
                const scale = 0.8 + zDist * 0.45;
                ring.scale.set(scale, scale, 1.0);
                ring.material.opacity = Math.max(0.0, 0.6 - (zDist / 8.0));
            });
        }

        this.renderer.render(this.scene, this.camera);
    }

    onWindowResize() {
        if (!this.container || !this.renderer || !this.camera) return;
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
    }

    destroy() {
        if (this.animFrameId) {
            cancelAnimationFrame(this.animFrameId);
        }
        if (this.renderer && this.renderer.domElement) {
            this.container.removeChild(this.renderer.domElement);
        }
    }
}
