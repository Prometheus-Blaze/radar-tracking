# Scientific Experiments & Empirical Results

All results below were produced directly by executing `backend/scripts/generate_diagnostics.py` against `app/core/` with deterministic seed `42`.

## 1. Baseline Constant Velocity Experiment

**Configuration:**
- Initial state: $p_x = -350.0\text{ m},\; p_y = -180.0\text{ m},\; v_x = 18.0\text{ m/s},\; v_y = 9.5\text{ m/s}$
- Sampling interval: $\Delta t = 0.5\text{ s}$, steps $N = 80$ ($39.5\text{ s}$ duration)
- Measurement noise: $\sigma_z = 18.0\text{ m}$ (isotropic)
- Process noise spectral intensity: $q = 0.25\text{ m}^2/\text{s}^3$
- Initial velocity std: $\sigma_{v,0} = 25.0\text{ m/s}$, `seed = 42`

**Measured Results:**
- Raw Measurement 2D RMSE: `21.991 m`
- Kalman Filtered 2D Position RMSE: `8.657 m`
- RMSE Reduction: `60.63%`
- Velocity 2D RMSE: `4.869 m/s`
- Mean Innovation Magnitude: `21.691 m`

![Baseline Tracking Diagnostics](figures/baseline_trajectory_diagnostics.png)

## 2. Controlled Measurement Noise Comparison (Low / Medium / High)

Using the identical ground-truth path and `seed = 42` (`unit_noise * sigma_z`), three noise regimes were evaluated:

| Regime | $\sigma_z$ ($\text{m}$) | Raw 2D RMSE ($\text{m}$) | Filtered 2D RMSE ($\text{m}$) | Improvement | Velocity RMSE ($\text{m/s}$) |
|---|---:|---:|---:|---:|---:|
| Low Noise | 5.0 | 6.108 | 2.736 | 55.21% | 3.086 |
| Medium Noise | 18.0 | 21.991 | 8.657 | 60.63% | 4.869 |
| High Noise | 40.0 | 48.868 | 17.737 | 63.70% | 5.951 |

**Interpretation:**
- Higher sensor noise $\sigma_z$ proportionally expands raw observation scatter.
- Because $R = \sigma_z^2 I_2$ is supplied to the Kalman filter, Kalman gain $K_k$ automatically shrinks relative weight on noisy observations, yielding strong smoothing (63.70% reduction at $\sigma_z = 40\text{ m}$), though steady-state uncertainty and initial velocity convergence error remain larger than under low noise.

![Measurement Noise Comparison](figures/noise_comparison_diagnostics.png)

## 3. Advanced Model-Mismatch Experiment (Piecewise Constant Velocity)

To demonstrate the assumptions and limitations of the linear constant-velocity model, a mid-flight $65^\circ$ heading change at step $k = 40$ was simulated ($\sigma_z = 15.0\text{ m}$, `seed = 42`):

- **Rigid Process Noise ($q = 0.005\text{ m}^2/\text{s}^3$)**: Filtered 2D RMSE = `56.584 m`. Because covariance $P$ shrinks tightly around the initial velocity estimate before the turn, the filter trusts its linear prior too strongly and overshoots the turn.
- **Adaptive Process Noise ($q = 2.0\text{ m}^2/\text{s}^3$)**: Filtered 2D RMSE = `12.722 m`. Injecting larger process covariance keeps $P_{k|k-1}$ responsive so innovations quickly bend the velocity state toward the new heading.

![Piecewise CV Model Mismatch](figures/model_mismatch_piecewise_cv.png)

## 4. Limitations

- Filter optimality holds strictly under linear constant-velocity motion with zero-mean uncorrelated Gaussian noise.
- Large unmodeled accelerations require higher $q$ (trading steady-state smoothness for agility) or an interactive multiple-model / nonlinear tracker outside the constant-velocity baseline scope.
- The 95% confidence ellipse ($\chi^2_{2,0.95} \approx 5.9915$) depicts modeled Gaussian posterior uncertainty rather than a hard bound when model mismatch occurs.
