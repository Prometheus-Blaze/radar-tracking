"""Application configuration, parameter bounds, and runtime limits."""

from __future__ import annotations

import os
from dataclasses import dataclass, field

DEFAULT_CORS_ORIGINS: tuple[str, ...] = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
)
DEFAULT_CORS_ORIGIN_REGEX = r"https://.*\.vercel\.app"


def _load_cors_origins() -> tuple[str, ...]:
    raw = os.getenv("CORS_ORIGINS", "")
    extra = tuple(origin.strip().rstrip("/") for origin in raw.split(",") if origin.strip())
    return tuple(dict.fromkeys((*DEFAULT_CORS_ORIGINS, *extra)))


def _load_cors_origin_regex() -> str | None:
    raw = os.getenv("CORS_ORIGIN_REGEX")
    if raw is None:
        return DEFAULT_CORS_ORIGIN_REGEX
    stripped = raw.strip()
    return stripped if stripped else None


@dataclass(frozen=True)
class AppSettings:
    """Centralized configuration for the RADAR LAB FastAPI service."""

    title: str = "RADAR LAB — Kalman Trajectory Estimation API"
    version: str = "1.0.0"
    api_prefix: str = "/api/v1"
    max_sessions: int = 100
    min_ws_interval_sec: float = 0.025
    cors_origins: tuple[str, ...] = field(default_factory=_load_cors_origins)
    cors_origin_regex: str | None = field(default_factory=_load_cors_origin_regex)


settings = AppSettings()
