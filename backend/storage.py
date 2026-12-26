"""
LoopDoctor AI - Persistent Storage Engine
Manages SQLite historical runs, test sessions, feature vectors, and CSV export.
"""

import sqlite3
import os
import json
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Any, Optional
from backend.config import DATABASE_PATH, DATA_DIR


def get_db_connection():
    """Create a thread-safe connection to the SQLite database."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DATABASE_PATH, timeout=10.0)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """Initializes the database schema if tables do not exist."""
    with get_db_connection() as conn:
        cursor = conn.cursor()
        
        # Test Sessions Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                session_id TEXT PRIMARY KEY,
                start_time TEXT NOT NULL,
                end_time TEXT,
                scenario_id TEXT NOT NULL,
                is_simulation INTEGER NOT NULL,
                sample_count INTEGER DEFAULT 0,
                final_diagnosis TEXT,
                confidence REAL,
                status TEXT DEFAULT 'ACTIVE'
            )
        """)

        # Telemetry Frames Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS telemetry_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                sequence INTEGER NOT NULL,
                timestamp_ms INTEGER NOT NULL,
                setpoint REAL NOT NULL,
                feedback REAL NOT NULL,
                error REAL NOT NULL,
                controller_output REAL NOT NULL,
                pwm REAL NOT NULL,
                current REAL,
                is_simulation INTEGER NOT NULL,
                recorded_at TEXT NOT NULL,
                FOREIGN KEY (session_id) REFERENCES sessions(session_id)
            )
        """)

        # Diagnostic Events Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS diagnostic_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                timestamp_ms INTEGER NOT NULL,
                predicted_class TEXT NOT NULL,
                confidence REAL NOT NULL,
                diagnosis_latency_ms REAL NOT NULL,
                features_json TEXT,
                inspection_action TEXT,
                model_version TEXT NOT NULL,
                recorded_at TEXT NOT NULL,
                FOREIGN KEY (session_id) REFERENCES sessions(session_id)
            )
        """)
        conn.commit()

        # Seed realistic demonstration sessions if empty
        cursor.execute("SELECT COUNT(*) FROM sessions")
        if cursor.fetchone()[0] == 0:
            seed_initial_sessions(conn)


def seed_initial_sessions(conn: sqlite3.Connection):
    """Populates historical database with standard reference and diagnostic runs."""
    now = datetime.now()
    demo_sessions = [
        (
            "REF_WELL_DAMPED_001",
            now.strftime("%Y-%m-%d %H:%M:%S"),
            now.strftime("%Y-%m-%d %H:%M:%S"),
            "WELL_DAMPED",
            1,
            200,
            "WELL_DAMPED",
            0.985,
            "COMPLETED"
        ),
        (
            "DIAG_SUSTAINED_002",
            now.strftime("%Y-%m-%d %H:%M:%S"),
            now.strftime("%Y-%m-%d %H:%M:%S"),
            "SUSTAINED_OSCILLATION",
            1,
            250,
            "SUSTAINED_OSCILLATION",
            0.992,
            "COMPLETED"
        ),
        (
            "DIAG_DECAYING_003",
            now.strftime("%Y-%m-%d %H:%M:%S"),
            now.strftime("%Y-%m-%d %H:%M:%S"),
            "DECAYING_OSCILLATION",
            1,
            220,
            "DECAYING_OSCILLATION",
            0.978,
            "COMPLETED"
        )
    ]
    conn.executemany(
        """
        INSERT INTO sessions 
        (session_id, start_time, end_time, scenario_id, is_simulation, sample_count, final_diagnosis, confidence, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        demo_sessions
    )
    conn.commit()


def create_session(session_id: str, scenario_id: str, is_simulation: bool) -> None:
    """Create a new session record."""
    with get_db_connection() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO sessions 
            (session_id, start_time, scenario_id, is_simulation, sample_count, status)
            VALUES (?, ?, ?, ?, 0, 'ACTIVE')
            """,
            (session_id, datetime.now().isoformat(), scenario_id, 1 if is_simulation else 0)
        )
        conn.commit()


def record_telemetry_batch(session_id: str, frames: List[Dict[str, Any]]) -> None:
    """Batch-insert telemetry records for maximum I/O performance."""
    if not frames:
        return
    now_str = datetime.now().isoformat()
    records = [
        (
            session_id,
            f["sequence"],
            f["timestamp_ms"],
            f["setpoint"],
            f["feedback"],
            f["error"],
            f["controller_output"],
            f["pwm"],
            f.get("current"),
            1 if f.get("is_simulation", False) else 0,
            now_str
        )
        for f in frames
    ]
    with get_db_connection() as conn:
        conn.executemany(
            """
            INSERT INTO telemetry_records
            (session_id, sequence, timestamp_ms, setpoint, feedback, error, controller_output, pwm, current, is_simulation, recorded_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            records
        )
        conn.execute(
            "UPDATE sessions SET sample_count = sample_count + ? WHERE session_id = ?",
            (len(records), session_id)
        )
        conn.commit()


def close_session(session_id: str, final_diagnosis: Optional[str] = None, confidence: Optional[float] = None) -> None:
    """Mark a test session as completed."""
    with get_db_connection() as conn:
        conn.execute(
            """
            UPDATE sessions 
            SET end_time = ?, final_diagnosis = ?, confidence = ?, status = 'COMPLETED'
            WHERE session_id = ?
            """,
            (datetime.now().isoformat(), final_diagnosis, confidence, session_id)
        )
        conn.commit()


def get_all_sessions(limit: int = 50) -> List[Dict[str, Any]]:
    """Retrieve recent test sessions."""
    with get_db_connection() as conn:
        cursor = conn.execute(
            "SELECT * FROM sessions ORDER BY start_time DESC LIMIT ?",
            (limit,)
        )
        return [dict(row) for row in cursor.fetchall()]


def get_session_details(session_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve detailed metadata and telemetry samples for a session."""
    with get_db_connection() as conn:
        cursor = conn.execute("SELECT * FROM sessions WHERE session_id = ?", (session_id,))
        session = cursor.fetchone()
        if not session:
            return None
        
        telemetry_cursor = conn.execute(
            "SELECT * FROM telemetry_records WHERE session_id = ? ORDER BY timestamp_ms ASC LIMIT 1000",
            (session_id,)
        )
        diagnostics_cursor = conn.execute(
            "SELECT * FROM diagnostic_events WHERE session_id = ? ORDER BY timestamp_ms ASC",
            (session_id,)
        )
        
        return {
            "session": dict(session),
            "telemetry": [dict(r) for r in telemetry_cursor.fetchall()],
            "diagnostics": [dict(d) for d in diagnostics_cursor.fetchall()]
        }
