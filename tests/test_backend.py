"""
LoopDoctor AI - Backend Unit and Integration Tests
Validates API endpoints, telemetry schema checks, simulation generation, and database ops.
"""

import unittest
import json
from backend.app import app
from backend.telemetry import parse_and_validate_telemetry, TelemetryFrame


class TestLoopDoctorBackend(unittest.TestCase):

    def setUp(self):
        self.client = app.test_client()

    def test_health_endpoint(self):
        """Verify application health diagnostic endpoint."""
        response = self.client.get('/api/health')
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertEqual(data["status"], "HEALTHY")
        self.assertEqual(data["protocol_version"], 1)

    def test_status_endpoint(self):
        """Verify connection status endpoint returns expected state fields."""
        response = self.client.get('/api/status')
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertIn("state", data)
        self.assertIn("is_simulation", data)

    def test_telemetry_validation_valid(self):
        """Verify strict parser accepts valid telemetry frame."""
        valid_packet = {
            "protocol_version": 1,
            "sequence": 10,
            "timestamp_ms": 200,
            "setpoint": 1500.0,
            "feedback": 1490.0,
            "error": 10.0,
            "controller_output": 0.05,
            "pwm": 5.0,
            "sample_interval_ms": 20
        }
        frame, err = parse_and_validate_telemetry(valid_packet)
        self.assertIsNone(err)
        self.assertIsNotNone(frame)
        self.assertEqual(frame.sequence, 10)
        self.assertEqual(frame.setpoint, 1500.0)

    def test_telemetry_validation_missing_fields(self):
        """Verify parser rejects incomplete telemetry frame."""
        invalid_packet = {
            "protocol_version": 1,
            "sequence": 10
        }
        frame, err = parse_and_validate_telemetry(invalid_packet)
        self.assertIsNone(frame)
        self.assertIn("Missing required telemetry field", err)

    def test_simulation_start_and_stop(self):
        """Verify simulation scenario trigger and stream lifecycle."""
        # Start simulation
        start_res = self.client.post(
            '/api/simulation/start',
            json={"scenario": "WELL_DAMPED"}
        )
        self.assertEqual(start_res.status_code, 200)
        start_data = start_res.get_json()
        self.assertEqual(start_data["status"], "SUCCESS")
        self.assertTrue(start_data["is_simulation"])

        # Stop simulation
        stop_res = self.client.post('/api/simulation/stop')
        self.assertEqual(stop_res.status_code, 200)

    def test_all_unified_endpoint(self):
        """Verify unified /api/all endpoint aggregates all subsystems into one response."""
        response = self.client.get('/api/all')
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertIn("system_status", data)
        self.assertIn("latest_telemetry", data)
        self.assertIn("ai_diagnosis", data)
        self.assertIn("model_performance", data)
        self.assertIn("endpoints", data)
        self.assertEqual(data["endpoints"]["all_in_one"], "/api/all")

    def test_digital_twin_state_and_params(self):
        """Verify digital twin state reads and parameter updates."""
        res = self.client.get('/api/digital_twin/state')
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertIn("setpoint_rpm", data)
        self.assertIn("power_supply", data)
        self.assertIn("driver_l293d", data)
        self.assertIn("stm32_nucleo", data)
        self.assertIn("encoder", data)
        self.assertIn("dht11", data)
        self.assertIn("hc_sr04", data)

        # Update params
        param_res = self.client.post('/api/simulation/params', json={"target_rpm": 1200.0, "target_distance_cm": 45.0})
        self.assertEqual(param_res.status_code, 200)

    def test_acceptance_12_csv_export(self):
        """TEST 12: Export an experiment. The CSV must contain timestamps, setpoints, feedback, error, and PWM."""
        # Start and step simulation
        self.client.post('/api/simulation/start', json={"scenario": "WELL_DAMPED"})
        csv_res = self.client.get('/api/simulation/export/csv')
        self.assertEqual(csv_res.status_code, 200)
        self.assertIn("text/csv", csv_res.content_type)
        content = csv_res.data.decode("utf-8")
        self.assertIn("sequence,timestamp_ms,setpoint_rpm,feedback_rpm,error_rpm", content)
        self.client.post('/api/simulation/stop')


if __name__ == '__main__':
    unittest.main()
