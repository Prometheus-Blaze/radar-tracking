# Mathematical Model — 2D Constant Velocity Kalman Filter

This document derives and explains the discrete-time linear state-space formulation implemented in [`backend/app/core/state_space.py`](../backend/app/core/state_space.py) and [`backend/app/core/kalman_filter.py`](../backend/app/core/kalman_filter.py).

## 1. State Vector

The target kinematics in the 2D Cartesian radar plane are represented by a 4-dimensional state vector:

$$
\mathbf{x}_k = \begin{bmatrix} p_x \\ p_y \\ v_x \\ v_y \end{bmatrix} \in \mathbb{R}^4
$$

where $(p_x, p_y)$ denotes target Cartesian position in meters ($\text{m}$) and $(v_x, v_y)$ denotes Cartesian velocity in meters per second ($\text{m/s}$) at discrete time $t_k = k \Delta t$.

## 2. State Transition & Continuous White Acceleration Process Noise

Over sampling interval $\Delta t > 0$ seconds, the constant-velocity transition matrix is:

$$
F(\Delta t) =
\begin{bmatrix}
1 & 0 & \Delta t & 0 \\
0 & 1 & 0 & \Delta t \\
0 & 0 & 1 & 0 \\
0 & 0 & 0 & 1
\end{bmatrix}
$$

Target dynamics follow:

$$
\mathbf{x}_k = F \mathbf{x}_{k-1} + \mathbf{w}_{k-1}, \qquad \mathbf{w}_{k-1} \sim \mathcal{N}(\mathbf{0}, Q)
$$

Using the Continuous White Noise Acceleration (CWNA) model with scalar acceleration power spectral intensity $q \ge 0$ (units: $(\text{m/s}^2)^2 / \text{Hz} = \text{m}^2 / \text{s}^3$), the discrete process covariance matrix is:

$$
Q(q, \Delta t) = q
\begin{bmatrix}
\frac{\Delta t^4}{4} & 0 & \frac{\Delta t^3}{2} & 0 \\
0 & \frac{\Delta t^4}{4} & 0 & \frac{\Delta t^3}{2} \\
\frac{\Delta t^3}{2} & 0 & \Delta t^2 & 0 \\
0 & \frac{\Delta t^3}{2} & 0 & \Delta t^2
\end{bmatrix}
$$

**Distinction between $Q$ and $R$:**
- $Q$ models uncertainty in target motion (e.g., slight accelerations or maneuvers deviating from strict constant velocity).
- $R$ models uncertainty in radar sensor observations.

## 3. Observation Model

The simulated radar sensor measures noisy Cartesian position without directly measuring velocity:

$$
H =
\begin{bmatrix}
1 & 0 & 0 & 0 \\
0 & 1 & 0 & 0
\end{bmatrix}
$$

$$
\mathbf{z}_k = H \mathbf{x}_k + \mathbf{v}_k, \qquad \mathbf{v}_k \sim \mathcal{N}(\mathbf{0}, R)
$$

with diagonal measurement covariance:

$$
R =
\begin{bmatrix}
\sigma_x^2 & 0 \\
0 & \sigma_y^2
\end{bmatrix}
$$

Default isotropic settings use $\sigma_x = \sigma_y = \sigma_z$, giving $R = \sigma_z^2 I_2$, while the core engine supports independent $(\sigma_x, \sigma_y)$.

## 4. Initialization (Single-Pass Without Double-Counting)

Upon receiving the first valid position observation $\mathbf{z}_{k_0} = [z_{x,k_0}, z_{y,k_0}]^T$:

$$
\hat{\mathbf{x}}_{k_0|k_0} =
\begin{bmatrix}
z_{x,k_0} \\
z_{y,k_0} \\
v_{x,\text{init}} \\
v_{y,\text{init}}
\end{bmatrix},
\qquad
P_{k_0|k_0} = \operatorname{diag}\!\left(\sigma_x^2,\; \sigma_y^2,\; \sigma_{v,0}^2,\; \sigma_{v,0}^2\right)
$$

By default $v_{x,\text{init}} = v_{y,\text{init}} = 0\text{ m/s}$ and $\sigma_{v,0} = 25.0\text{ m/s}$. A predict–update step is **not** run on $\mathbf{z}_{k_0}$, ensuring the initial measurement is never counted twice.

## 5. Recursive Prediction & Measurement Correction

For each subsequent step $k > k_0$:

1. **Prior Prediction:**
   $$
   \hat{\mathbf{x}}_{k|k-1} = F \hat{\mathbf{x}}_{k-1|k-1}, \qquad P_{k|k-1} = F P_{k-1|k-1} F^T + Q
   $$
2. **Missing Measurement Handling:** If radar return $\mathbf{z}_k$ is absent (`None`), measurement update is skipped and the filter propagates $\hat{\mathbf{x}}_{k|k} = \hat{\mathbf{x}}_{k|k-1}$, $P_{k|k} = P_{k|k-1}$.
3. **Innovation & Innovation Covariance:**
   $$
   \mathbf{y}_k = \mathbf{z}_k - H \hat{\mathbf{x}}_{k|k-1}, \qquad S_k = H P_{k|k-1} H^T + R
   $$
4. **Kalman Gain (Cholesky Linear Solve):**
   Instead of inverting $S_k$ explicitly, $K_k = P_{k|k-1} H^T S_k^{-1}$ is computed by solving the symmetric positive-definite linear system
   $$
   S_k K_k^T = H P_{k|k-1}
   $$
   via `scipy.linalg.solve(..., assume_a="pos")`.
5. **State Correction:**
   $$
   \hat{\mathbf{x}}_{k|k} = \hat{\mathbf{x}}_{k|k-1} + K_k \mathbf{y}_k
   $$
6. **Joseph Stabilized Covariance Update:**
   $$
   P_{k|k} = (I - K_k H) P_{k|k-1} (I - K_k H)^T + K_k R K_k^T
   $$
   followed by explicit symmetrization $P_{k|k} \leftarrow \frac{1}{2}(P_{k|k} + P_{k|k}^T)$ and eigenvalue verification to maintain symmetry and positive semidefiniteness.

## 6. Accuracy Metrics & 95% Confidence Ellipse

Against ground truth $\mathbf{x}_k$:

$$
\text{RMSE}_x = \sqrt{\frac{1}{N} \sum_{k=1}^{N} (p_{x,k} - \hat{p}_{x,k})^2}, \quad
\text{RMSE}_y = \sqrt{\frac{1}{N} \sum_{k=1}^{N} (p_{y,k} - \hat{p}_{y,k})^2}, \quad
\text{RMSE}_{2D} = \sqrt{\frac{1}{N} \sum_{k=1}^{N} \left[(p_{x,k} - \hat{p}_{x,k})^2 + (p_{y,k} - \hat{p}_{y,k})^2\right]}
$$

Raw measurement RMSE is computed over valid (non-dropped) sensor observations against the identical ground truth. Percentage improvement is reported as:

$$
\text{Improvement (\%)} = \frac{\text{RMSE}_{2D,\text{raw}} - \text{RMSE}_{2D,\text{filtered}}}{\text{RMSE}_{2D,\text{raw}}} \times 100
$$

The 95% confidence ellipse around $(\hat{p}_{x,k}, \hat{p}_{y,k})$ is extracted from the eigendecomposition of the 2×2 position covariance submatrix $P_{\text{pos}} = P_{k|k}[0:2, 0:2]$ scaled by $\chi^2_{2, 0.95} \approx 5.9915$:

$$
a = \sqrt{\chi^2_{2, 0.95} \lambda_{\max}}, \qquad b = \sqrt{\chi^2_{2, 0.95} \lambda_{\min}}
$$

Note that the confidence ellipse represents estimated Gaussian uncertainty under model assumptions rather than a deterministic guarantee bounding the true target.
