"""Generate Matplotlib diagnostic figures verifying Kalman filter tracking behavior."""

from __future__ import annotations

import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import Ellipse

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.simulation import SimulationConfig, run_noise_comparison, run_simulation  # noqa: E402

OUT_DIR = REPO_ROOT / "docs" / "figures"

BG = "#07111F"
PANEL = "#101F30"
BORDER = "#294054"
TEXT = "#EFF6FC"
MUTED = "#9BAFC1"
TEAL = "#45E6C5"
CYAN = "#57C7FF"
AMBER = "#FFBE5C"
VIOLET = "#A78BFA"
CORAL = "#FF6B7A"


def _style_ax(ax: plt.Axes) -> None:
    ax.set_facecolor(PANEL)
    for spine in ax.spines.values():
        spine.set_color(BORDER)
    ax.tick_params(colors=MUTED, labelsize=9)
    ax.xaxis.label.set_color(TEXT)
    ax.yaxis.label.set_color(TEXT)
    ax.title.set_color(TEXT)
    ax.grid(True, color=BORDER, alpha=0.45, linestyle="--", linewidth=0.7)


def generate_baseline_figure() -> None:
    cfg = SimulationConfig()
    res = run_simulation(cfg)

    times = np.array([s.time for s in res.steps])
    truth = np.array([s.truth_state for s in res.steps])
    est = np.array([s.estimated_state for s in res.steps])
    meas = np.array([s.measurement for s in res.steps if s.measurement is not None])
    pos_err = np.array([s.position_error for s in res.steps])
    raw_err = np.array(
        [s.raw_position_error for s in res.steps if s.raw_position_error is not None]
    )
    unc = np.array([s.position_uncertainty for s in res.steps])

    fig, axes = plt.subplots(1, 2, figsize=(13.5, 5.6), facecolor=BG)
    fig.suptitle(
        "Constant Velocity Kalman Filter — Baseline Tracking Diagnostics "
        f"(seed={cfg.seed}, sigma_z={cfg.measurement_noise_x:.1f} m, "
        f"q={cfg.process_noise_intensity})",
        color=TEXT,
        fontsize=12.5,
        fontweight="bold",
        y=0.97,
    )

    ax0 = axes[0]
    _style_ax(ax0)
    ax0.plot(truth[:, 0], truth[:, 1], color=CYAN, linewidth=2.2, label="Actual Trajectory")
    ax0.scatter(meas[:, 0], meas[:, 1], color=AMBER, s=20, alpha=0.75, label="Noisy Radar Obs")
    ax0.plot(
        est[:, 0],
        est[:, 1],
        color=TEAL,
        linewidth=2.0,
        linestyle="-",
        label="Kalman Estimate",
    )

    # Render 95% confidence ellipses at steps 0, 20, 40, 60, 79
    for idx in [0, 20, 40, 60, len(res.steps) - 1]:
        e = res.steps[idx].confidence_ellipse
        patch = Ellipse(
            xy=(e.cx, e.cy),
            width=2.0 * e.semi_major,
            height=2.0 * e.semi_minor,
            angle=np.degrees(e.angle_rad),
            edgecolor=TEAL,
            facecolor="none",
            linewidth=1.1,
            linestyle=":",
            alpha=0.85,
        )
        ax0.add_patch(patch)

    ax0.set_title("2D Cartesian Trajectory & 95% Confidence Ellipses")
    ax0.set_xlabel("X Position (m)")
    ax0.set_ylabel("Y Position (m)")
    ax0.legend(facecolor=BG, edgecolor=BORDER, labelcolor=TEXT, fontsize=8.5)

    ax1 = axes[1]
    _style_ax(ax1)
    ax1.plot(times, raw_err, color=AMBER, alpha=0.75, linewidth=1.2, label="Raw Measurement Error")
    ax1.plot(times, pos_err, color=TEAL, linewidth=2.0, label="Filtered Position Error")
    ax1.plot(
        times,
        unc,
        color=VIOLET,
        linewidth=1.6,
        linestyle="--",
        label="Estimated Std Norm sqrt(tr(P_pos))",
    )
    ax1.set_title(
        f"Error & Uncertainty (Raw: {res.metrics.raw_rmse_2d:.2f} m -> "
        f"Filt: {res.metrics.filtered_rmse_2d:.2f} m, -{res.metrics.rmse_improvement_pct:.1f}%)",
        fontsize=10.5,
    )
    ax1.set_xlabel("Time (s)")
    ax1.set_ylabel("Distance / Uncertainty (m)")
    ax1.legend(facecolor=BG, edgecolor=BORDER, labelcolor=TEXT, fontsize=8.5)

    fig.tight_layout(rect=(0, 0, 1, 0.93))
    fig.savefig(OUT_DIR / "baseline_trajectory_diagnostics.png", dpi=160, facecolor=BG)
    plt.close(fig)

    print(
        f"[Baseline] raw_rmse_2d={res.metrics.raw_rmse_2d:.3f} m, "
        f"filtered_rmse_2d={res.metrics.filtered_rmse_2d:.3f} m, "
        f"improvement={res.metrics.rmse_improvement_pct:.2f}%, "
        f"velocity_rmse_2d={res.metrics.velocity_rmse_2d:.3f} m/s, "
        f"mean_innov={res.metrics.mean_innovation_magnitude:.3f} m"
    )


def generate_noise_comparison_figure() -> None:
    base = SimulationConfig()
    comp = run_noise_comparison(base)
    order = ["low", "medium", "high"]

    fig, axes = plt.subplots(1, 2, figsize=(13.5, 5.4), facecolor=BG)
    fig.suptitle(
        "Measurement Noise Experiment — Identical Ground Truth Across Low / Medium / High Noise",
        color=TEXT,
        fontsize=12.5,
        fontweight="bold",
        y=0.97,
    )

    ax0 = axes[0]
    _style_ax(ax0)
    colors = {"low": TEAL, "medium": CYAN, "high": CORAL}
    for key in order:
        res = comp[key]
        times = np.array([s.time for s in res.steps])
        run_rmse = np.array([s.running_position_rmse for s in res.steps])
        sigma = res.config.measurement_noise_x
        ax0.plot(
            times,
            run_rmse,
            color=colors[key],
            linewidth=2.0,
            label=f"{key.title()} (sigma={sigma:.0f}m, final={res.metrics.filtered_rmse_2d:.2f}m)",
        )
    ax0.set_title("Cumulative Filtered Position RMSE vs. Time")
    ax0.set_xlabel("Time (s)")
    ax0.set_ylabel("Cumulative RMSE (m)")
    ax0.legend(facecolor=BG, edgecolor=BORDER, labelcolor=TEXT, fontsize=8.5)

    ax1 = axes[1]
    _style_ax(ax1)
    x_idx = np.arange(len(order))
    width = 0.34
    raw_vals = [comp[k].metrics.raw_rmse_2d or 0.0 for k in order]
    filt_vals = [comp[k].metrics.filtered_rmse_2d for k in order]
    ax1.bar(x_idx - width / 2, raw_vals, width, color=AMBER, label="Raw Measurement RMSE")
    ax1.bar(x_idx + width / 2, filt_vals, width, color=TEAL, label="Kalman Filtered RMSE")
    ax1.set_xticks(x_idx)
    ax1.set_xticklabels(["Low (5 m)", "Medium (18 m)", "High (40 m)"])
    ax1.set_title("Raw vs. Filtered 2D Position RMSE by Noise Regime")
    ax1.set_ylabel("2D Position RMSE (m)")
    ax1.legend(facecolor=BG, edgecolor=BORDER, labelcolor=TEXT, fontsize=8.5)

    fig.tight_layout(rect=(0, 0, 1, 0.93))
    fig.savefig(OUT_DIR / "noise_comparison_diagnostics.png", dpi=160, facecolor=BG)
    plt.close(fig)

    for k in order:
        m = comp[k].metrics
        print(
            f"[Noise:{k}] sigma={comp[k].config.measurement_noise_x:.1f} m -> "
            f"raw={m.raw_rmse_2d:.3f} m, filtered={m.filtered_rmse_2d:.3f} m, "
            f"improvement={m.rmse_improvement_pct:.2f}%, vel_rmse={m.velocity_rmse_2d:.3f} m/s"
        )


def generate_piecewise_mismatch_figure() -> None:
    low_q = run_simulation(
        SimulationConfig(
            scenario_mode="piecewise_constant_velocity",
            process_noise_intensity=0.005,
            measurement_noise_x=15.0,
            seed=42,
        )
    )
    high_q = run_simulation(
        SimulationConfig(
            scenario_mode="piecewise_constant_velocity",
            process_noise_intensity=2.0,
            measurement_noise_x=15.0,
            seed=42,
        )
    )

    truth = np.array([s.truth_state for s in low_q.steps])
    est_low_q = np.array([s.estimated_state for s in low_q.steps])
    est_high_q = np.array([s.estimated_state for s in high_q.steps])

    fig, ax = plt.subplots(figsize=(8.0, 5.4), facecolor=BG)
    _style_ax(ax)
    ax.plot(truth[:, 0], truth[:, 1], color=CYAN, linewidth=2.3, label="Actual Piecewise CV Path")
    ax.plot(
        est_low_q[:, 0],
        est_low_q[:, 1],
        color=CORAL,
        linewidth=1.8,
        linestyle="--",
        label=f"Low q=0.005 (RMSE={low_q.metrics.filtered_rmse_2d:.2f} m, lag after turn)",
    )
    ax.plot(
        est_high_q[:, 0],
        est_high_q[:, 1],
        color=TEAL,
        linewidth=2.0,
        label=f"Adaptive q=2.0 (RMSE={high_q.metrics.filtered_rmse_2d:.2f} m, faster recovery)",
    )
    ax.set_title("Advanced Model-Mismatch Experiment — Piecewise Constant Velocity Maneuver")
    ax.set_xlabel("X Position (m)")
    ax.set_ylabel("Y Position (m)")
    ax.legend(facecolor=BG, edgecolor=BORDER, labelcolor=TEXT, fontsize=8.8)

    fig.tight_layout()
    fig.savefig(OUT_DIR / "model_mismatch_piecewise_cv.png", dpi=160, facecolor=BG)
    plt.close(fig)

    print(
        f"[PiecewiseCV] low_q=0.005 rmse={low_q.metrics.filtered_rmse_2d:.3f} m vs "
        f"high_q=2.0 rmse={high_q.metrics.filtered_rmse_2d:.3f} m"
    )


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    generate_baseline_figure()
    generate_noise_comparison_figure()
    generate_piecewise_mismatch_figure()
    print(f"Saved Matplotlib diagnostic figures to {OUT_DIR}")


if __name__ == "__main__":
    main()
