export type PlaybackStatus = 'idle' | 'running' | 'paused' | 'completed';

export type ScenarioMode = 'constant_velocity' | 'piecewise_constant_velocity';

export type NoisePresetKey = 'low' | 'medium' | 'high' | 'custom';

export interface SimulationCreateRequest {
  initial_x: number;
  initial_y: number;
  initial_vx: number;
  initial_vy: number;
  dt: number;
  num_steps: number;
  measurement_noise_x: number;
  measurement_noise_y: number | null;
  process_noise_intensity: number;
  initial_velocity_std: number;
  seed: number;
  playback_speed: number;
  scenario_mode: ScenarioMode;
  missing_measurement_rate: number;
}

export interface ConfidenceEllipse {
  cx: number;
  cy: number;
  semi_major: number;
  semi_minor: number;
  angle_rad: number;
  chi2_scale: number;
}

export interface SimulationFrame {
  type: 'frame';
  sequence: number;
  time: number;
  is_initial_step: boolean;
  has_measurement: boolean;
  truth_state: [number, number, number, number];
  measurement: [number, number] | null;
  predicted_state: [number, number, number, number] | null;
  estimated_state: [number, number, number, number];
  covariance_diagonal: [number, number, number, number];
  innovation: [number, number] | null;
  position_rmse: number;
  raw_position_rmse: number | null;
  position_error: number;
  raw_position_error: number | null;
  velocity_error: number;
  position_uncertainty: number;
  innovation_magnitude: number | null;
  confidence_ellipse: ConfidenceEllipse;
  status: PlaybackStatus;
}

export interface SimulationMetrics {
  sample_count: number;
  valid_measurement_count: number;
  raw_rmse_x: number | null;
  raw_rmse_y: number | null;
  raw_rmse_2d: number | null;
  filtered_rmse_x: number;
  filtered_rmse_y: number;
  filtered_rmse_2d: number;
  velocity_rmse_x: number;
  velocity_rmse_y: number;
  velocity_rmse_2d: number;
  rmse_improvement_pct: number | null;
  mean_innovation_magnitude: number | null;
  final_position_uncertainty: number;
  max_position_error: number;
  final_position_error: number;
}

export interface NoisePreset {
  key: 'low' | 'medium' | 'high';
  label: string;
  sigma: number;
  description: string;
}

export interface SimulationMetadataResponse {
  run_id: string;
  status: PlaybackStatus;
  current_step: number;
  total_steps: number;
  playback_speed: number;
  config: SimulationCreateRequest;
  metrics: SimulationMetrics;
}

export interface SimulationResultsResponse {
  run_id: string;
  status: PlaybackStatus;
  current_step: number;
  total_steps: number;
  playback_speed: number;
  config: SimulationCreateRequest;
  metrics: SimulationMetrics;
  steps: SimulationFrame[];
  noise_presets: NoisePreset[];
}

export interface NoiseComparisonEntry {
  preset: NoisePreset;
  metrics: SimulationMetrics;
  steps: SimulationFrame[];
}

export interface NoiseComparisonResponse {
  base_config: SimulationCreateRequest;
  scenarios: Record<'low' | 'medium' | 'high', NoiseComparisonEntry>;
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  active_sessions: number;
  model: string;
}

export type WebSocketState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';
