"""
LoopDoctor AI - Global Configuration & Constants
Defines communication parameters, protocol schemas, file paths, and safety constraints.
"""

from pathlib import Path
import os

# Base Directories
BASE_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = BASE_DIR / "backend"
DATA_DIR = BASE_DIR / "data"
ML_DIR = BASE_DIR / "ml"
MODELS_DIR = ML_DIR / "models"
REPORTS_DIR = ML_DIR / "reports"
STATIC_DIR = BASE_DIR / "frontend" / "static"
TEMPLATES_DIR = BASE_DIR / "frontend" / "templates"

# Database Configuration
DATABASE_PATH = DATA_DIR / "loopdoctor.db"

# Protocol Specifications (Variant 19.01)
PROTOCOL_VERSION = 1
DEFAULT_BAUD_RATE = 115200
DEFAULT_SERIAL_TIMEOUT_SEC = 0.5
MAX_TELEMETRY_BUFFER_LEN = 500  # In-memory sliding window for live UI
TELEMETRY_SAMPLE_INTERVAL_MS = 20  # 50 Hz nominal sampling rate

# Approved Command Types
COMMAND_DIAGNOSIS = "DIAGNOSIS"
COMMAND_INSPECTION_ACTION = "INSPECTION_ACTION"
COMMAND_RETEST = "RETEST"
COMMAND_SAFE_DEFAULT = "SAFE_DEFAULT"
APPROVED_COMMAND_SET = {
    COMMAND_DIAGNOSIS,
    COMMAND_INSPECTION_ACTION,
    COMMAND_RETEST,
    COMMAND_SAFE_DEFAULT
}

# Control Loop Classification Targets (Official Variant 19.01 Taxonomy)
CLASS_WELL_DAMPED = "WELL_DAMPED"
CLASS_SUSTAINED_OSCILLATION = "SUSTAINED_OSCILLATION"
CLASS_DECAYING_OSCILLATION = "DECAYING_OSCILLATION"
CLASS_UNCERTAIN_SAFE = "UNCERTAIN_SAFE"

TARGET_CLASSES = [
    CLASS_WELL_DAMPED,
    CLASS_SUSTAINED_OSCILLATION,
    CLASS_DECAYING_OSCILLATION
]

# System Connection & Operational States
STATE_DISCONNECTED = "DISCONNECTED"
STATE_HARDWARE_CONNECTED = "HARDWARE_CONNECTED"
STATE_WAITING_FOR_TELEMETRY = "WAITING_FOR_TELEMETRY"
STATE_INVALID_TELEMETRY = "INVALID_TELEMETRY"
STATE_SIMULATION_MODE = "SIMULATION_MODE"
STATE_ML_UNAVAILABLE = "ML_UNAVAILABLE"
STATE_NORMAL_INFERENCE = "NORMAL_INFERENCE"
STATE_COMMUNICATION_ERROR = "COMMUNICATION_ERROR"

# Hardware Safety Limits (Enforced strictly on Host & MCU)
SAFETY_LIMITS = {
    "max_setpoint_rpm": 3000.0,
    "min_setpoint_rpm": 0.0,
    "max_pwm_duty_percent": 100.0,
    "max_acceptable_latency_ms": 250.0,
    "stale_telemetry_timeout_sec": 2.0,
    "max_current_amps": 2.5
}
