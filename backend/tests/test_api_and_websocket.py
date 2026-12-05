"""API and WebSocket integration tests for the RADAR LAB FastAPI service."""

from __future__ import annotations

import csv
import io

from fastapi.testclient import TestClient

from app.main import create_app


def test_health_and_presets() -> None:
    app = create_app()
    with TestClient(app) as client:
        resp = client.get("/api/v1/health")
        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] == "ok"
        assert body["active_sessions"] == 0
        assert "Constant Velocity" in body["model"]

        presets_resp = client.get("/api/v1/simulations/presets")
        assert presets_resp.status_code == 200
        presets = presets_resp.json()
        assert [p["key"] for p in presets] == ["low", "medium", "high"]

        cors_resp = client.get(
            "/api/v1/health",
            headers={"Origin": "https://radar-tracking-preview.vercel.app"},
        )
        assert cors_resp.status_code == 200
        assert (
            cors_resp.headers.get("access-control-allow-origin")
            == "https://radar-tracking-preview.vercel.app"
        )


def test_invalid_simulation_configurations_rejected() -> None:
    app = create_app()
    with TestClient(app) as client:
        for bad_payload in [
            {"dt": 0.0},
            {"dt": -1.0},
            {"num_steps": 2},
            {"num_steps": 5000},
            {"measurement_noise_x": 0.0},
            {"process_noise_intensity": -0.5},
            {"playback_speed": 50.0},
            {"unknown_field": 123},
        ]:
            resp = client.post("/api/v1/simulations", json=bad_payload)
            assert resp.status_code == 422


def test_simulation_lifecycle_exports_and_noise_comparison() -> None:
    app = create_app()
    with TestClient(app) as client:
        create_resp = client.post(
            "/api/v1/simulations",
            json={
                "initial_x": -200.0,
                "initial_y": -100.0,
                "initial_vx": 15.0,
                "initial_vy": 8.0,
                "dt": 0.5,
                "num_steps": 25,
                "measurement_noise_x": 18.0,
                "process_noise_intensity": 0.25,
                "seed": 42,
            },
        )
        assert create_resp.status_code == 201
        meta = create_resp.json()
        run_id = meta["run_id"]
        assert meta["total_steps"] == 25
        assert meta["status"] == "idle"
        assert meta["metrics"]["filtered_rmse_2d"] < meta["metrics"]["raw_rmse_2d"]

        meta_resp = client.get(f"/api/v1/simulations/{run_id}")
        assert meta_resp.status_code == 200
        assert meta_resp.json()["run_id"] == run_id

        results_resp = client.get(f"/api/v1/simulations/{run_id}/results")
        assert results_resp.status_code == 200
        results = results_resp.json()
        assert len(results["steps"]) == 25
        assert results["steps"][0]["is_initial_step"] is True
        assert results["steps"][0]["predicted_state"] is None
        assert results["steps"][1]["predicted_state"] is not None

        # Step, pause, speed, reset
        step_resp = client.post(f"/api/v1/simulations/{run_id}/step")
        assert step_resp.status_code == 200
        assert step_resp.json()["sequence"] == 1
        assert step_resp.json()["status"] == "paused"

        speed_resp = client.patch(
            f"/api/v1/simulations/{run_id}/playback",
            json={"playback_speed": 2.5},
        )
        assert speed_resp.status_code == 200
        assert speed_resp.json()["playback_speed"] == 2.5

        reset_resp = client.post(f"/api/v1/simulations/{run_id}/reset")
        assert reset_resp.status_code == 200
        assert reset_resp.json()["current_step"] == 0
        assert reset_resp.json()["status"] == "idle"

        # CSV export
        csv_resp = client.get(f"/api/v1/simulations/{run_id}/export/csv")
        assert csv_resp.status_code == 200
        assert "text/csv" in csv_resp.headers["content-type"]
        rows = list(csv.reader(io.StringIO(csv_resp.text)))
        assert len(rows) == 26  # header + 25 steps

        # JSON export
        json_resp = client.get(f"/api/v1/simulations/{run_id}/export/json")
        assert json_resp.status_code == 200
        assert json_resp.json()["run_id"] == run_id

        # Noise comparison endpoint
        comp_resp = client.post(
            "/api/v1/simulations/compare-noise",
            json={"num_steps": 30, "seed": 42},
        )
        assert comp_resp.status_code == 200
        scenarios = comp_resp.json()["scenarios"]
        assert set(scenarios.keys()) == {"low", "medium", "high"}
        assert (
            scenarios["low"]["metrics"]["raw_rmse_2d"]
            < scenarios["medium"]["metrics"]["raw_rmse_2d"]
            < scenarios["high"]["metrics"]["raw_rmse_2d"]
        )

        # Missing run_id -> 404
        assert client.get("/api/v1/simulations/nonexistent").status_code == 404


def test_websocket_streaming_and_controls() -> None:
    app = create_app()
    with TestClient(app) as client:
        create_resp = client.post(
            "/api/v1/simulations",
            json={"num_steps": 8, "dt": 0.1, "playback_speed": 4.0, "seed": 42},
        )
        run_id = create_resp.json()["run_id"]

        with client.websocket_connect(f"/api/v1/simulations/{run_id}/stream") as ws:
            initial_frame = ws.receive_json()
            assert initial_frame["type"] == "frame"
            assert initial_frame["sequence"] == 0
            assert initial_frame["status"] == "idle"

            ws.send_json({"action": "ping"})
            pong = ws.receive_json()
            assert pong == {"type": "pong"}

            # Advance single step
            step_resp = client.post(f"/api/v1/simulations/{run_id}/step")
            assert step_resp.status_code == 200
            stepped_frame = ws.receive_json()
            assert stepped_frame["sequence"] == 1
            assert stepped_frame["status"] == "paused"

            # Start full playback until completion
            start_resp = client.post(
                f"/api/v1/simulations/{run_id}/start",
                json={"playback_speed": 4.0},
            )
            assert start_resp.status_code == 200

            seen_sequences: list[int] = []
            last_status = "running"
            while last_status != "completed":
                msg = ws.receive_json()
                assert msg["type"] == "frame"
                seen_sequences.append(msg["sequence"])
                last_status = msg["status"]

            assert seen_sequences[-1] == 7
            assert last_status == "completed"

            # Reset broadcasts step 0
            reset_resp = client.post(f"/api/v1/simulations/{run_id}/reset")
            assert reset_resp.status_code == 200
            reset_frame = ws.receive_json()
            assert reset_frame["sequence"] == 0
            assert reset_frame["status"] == "idle"

        # Unknown run_id WebSocket receives error and closes cleanly
        with client.websocket_connect("/api/v1/simulations/missing_id/stream") as bad_ws:
            err = bad_ws.receive_json()
            assert err["type"] == "error"
