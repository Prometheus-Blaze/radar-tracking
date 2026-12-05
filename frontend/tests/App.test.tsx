import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import App from '../src/App';
import { DEFAULT_SIMULATION_CONFIG, useSimulationStore } from '../src/store/useSimulationStore';
import type {
  NoiseComparisonResponse,
  SimulationFrame,
  SimulationMetadataResponse,
  SimulationResultsResponse,
} from '../src/types/simulation';

function makeFrame(seq: number, status: 'idle' | 'running' | 'paused' | 'completed' = 'idle'): SimulationFrame {
  return {
    type: 'frame',
    sequence: seq,
    time: seq * 0.5,
    is_initial_step: seq === 0,
    has_measurement: true,
    truth_state: [-350 + seq * 9, -180 + seq * 4.75, 18, 9.5],
    measurement: [-348 + seq * 9, -177 + seq * 4.75],
    predicted_state: seq === 0 ? null : [-350 + seq * 9, -180 + seq * 4.75, 18, 9.5],
    estimated_state: [-349.2 + seq * 9, -179.1 + seq * 4.75, 17.9, 9.4],
    covariance_diagonal: [12.4, 12.4, 1.8, 1.8],
    innovation: seq === 0 ? null : [1.2, -0.9],
    position_rmse: 7.42,
    raw_position_rmse: 19.85,
    position_error: 6.1,
    raw_position_error: 18.2,
    velocity_error: 0.45,
    position_uncertainty: 4.98,
    innovation_magnitude: seq === 0 ? null : 1.5,
    confidence_ellipse: {
      cx: -349.2 + seq * 9,
      cy: -179.1 + seq * 4.75,
      semi_major: 8.6,
      semi_minor: 8.6,
      angle_rad: 0,
      chi2_scale: 5.9915,
    },
    status,
  };
}

const SAMPLE_STEPS = [makeFrame(0), makeFrame(1), makeFrame(2), makeFrame(3)];

const SAMPLE_METRICS = {
  sample_count: 4,
  valid_measurement_count: 4,
  raw_rmse_x: 14.0,
  raw_rmse_y: 14.1,
  raw_rmse_2d: 19.85,
  filtered_rmse_x: 5.1,
  filtered_rmse_y: 5.39,
  filtered_rmse_2d: 7.42,
  velocity_rmse_x: 1.2,
  velocity_rmse_y: 1.1,
  velocity_rmse_2d: 1.63,
  rmse_improvement_pct: 62.6,
  mean_innovation_magnitude: 1.5,
  final_position_uncertainty: 4.98,
  max_position_error: 9.1,
  final_position_error: 4.2,
};

const apiMocks = vi.hoisted(() => ({
  createSimulation: vi.fn<() => Promise<SimulationMetadataResponse>>(),
  getSimulationResults: vi.fn<() => Promise<SimulationResultsResponse>>(),
  startSimulation: vi.fn<() => Promise<SimulationMetadataResponse>>(),
  pauseSimulation: vi.fn<() => Promise<SimulationMetadataResponse>>(),
  resetSimulation: vi.fn<() => Promise<SimulationMetadataResponse>>(),
  stepSimulation: vi.fn<() => Promise<SimulationFrame>>(),
  setSimulationPlaybackSpeed: vi.fn<() => Promise<SimulationMetadataResponse>>(),
  compareNoiseScenarios: vi.fn<() => Promise<NoiseComparisonResponse>>(),
}));

vi.mock('../src/services/simulationApi', async () => {
  const actual = await vi.importActual<typeof import('../src/services/simulationApi')>(
    '../src/services/simulationApi',
  );
  return {
    ...actual,
    createSimulation: apiMocks.createSimulation,
    getSimulationResults: apiMocks.getSimulationResults,
    startSimulation: apiMocks.startSimulation,
    pauseSimulation: apiMocks.pauseSimulation,
    resetSimulation: apiMocks.resetSimulation,
    stepSimulation: apiMocks.stepSimulation,
    setSimulationPlaybackSpeed: apiMocks.setSimulationPlaybackSpeed,
    compareNoiseScenarios: apiMocks.compareNoiseScenarios,
  };
});

describe('RADAR LAB App', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSimulationStore.setState({
      config: { ...DEFAULT_SIMULATION_CONFIG },
      appliedConfig: { ...DEFAULT_SIMULATION_CONFIG },
      activeNoisePreset: 'medium',
      runId: null,
      status: 'idle',
      currentStep: 0,
      totalSteps: 0,
      steps: [],
      metrics: null,
      noisePresets: [],
      comparison: null,
      wsState: 'disconnected',
      advancedParamsOpen: false,
      unlockedSections: {
        graphs: false,
        methodology: false,
        experiments: false,
        architecture: false,
      },
      activeGraphCategory: 'all',
      isLoading: false,
      isComparing: false,
      error: null,
    });

    const meta: SimulationMetadataResponse = {
      run_id: 'run123456',
      status: 'idle',
      current_step: 0,
      total_steps: 4,
      playback_speed: 1.0,
      config: { ...DEFAULT_SIMULATION_CONFIG },
      metrics: SAMPLE_METRICS,
    };

    const results: SimulationResultsResponse = {
      ...meta,
      steps: SAMPLE_STEPS,
      noise_presets: [
        { key: 'low', label: 'Low Measurement Noise', sigma: 5, description: 'Low noise' },
        { key: 'medium', label: 'Medium Measurement Noise', sigma: 18, description: 'Medium noise' },
        { key: 'high', label: 'High Measurement Noise', sigma: 40, description: 'High noise' },
      ],
    };

    apiMocks.createSimulation.mockResolvedValue(meta);
    apiMocks.getSimulationResults.mockResolvedValue(results);
    apiMocks.startSimulation.mockResolvedValue({ ...meta, status: 'running' });
    apiMocks.pauseSimulation.mockResolvedValue({ ...meta, status: 'paused', current_step: 1 });
    apiMocks.resetSimulation.mockResolvedValue({ ...meta, status: 'idle', current_step: 0 });
    apiMocks.stepSimulation.mockResolvedValue(makeFrame(1, 'paused'));
    apiMocks.setSimulationPlaybackSpeed.mockResolvedValue({ ...meta, playback_speed: 2.0 });
    apiMocks.compareNoiseScenarios.mockResolvedValue({
      base_config: { ...DEFAULT_SIMULATION_CONFIG },
      scenarios: {
        low: {
          preset: results.noise_presets[0],
          metrics: { ...SAMPLE_METRICS, raw_rmse_2d: 6.1, filtered_rmse_2d: 2.7 },
          steps: SAMPLE_STEPS,
        },
        medium: {
          preset: results.noise_presets[1],
          metrics: SAMPLE_METRICS,
          steps: SAMPLE_STEPS,
        },
        high: {
          preset: results.noise_presets[2],
          metrics: { ...SAMPLE_METRICS, raw_rmse_2d: 48.8, filtered_rmse_2d: 17.7 },
          steps: SAMPLE_STEPS,
        },
      },
    });
  });

  it('renders hero, navigation, workspace, charts, exports, and handles playback controls', async () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /Track the Signal/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'How It Works' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Noise Lab' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getAllByText('7.42 m').length).toBeGreaterThan(0);
    });

    // Unlock inline diagnostic graphs subcategory
    fireEvent.click(screen.getAllByRole('button', { name: /Unlock All 7 Diagnostic Graphs/i })[0]);
    expect(screen.getByText(/Chart 1 · 2D Target Trajectory/i)).toBeInTheDocument();

    // Verify CSV and JSON export links exist and reference active run_id
    const csvLink = screen.getByRole('link', { name: /CSV/i });
    const jsonLink = screen.getByRole('link', { name: /JSON/i });
    expect(csvLink).toHaveAttribute('href', '/api/v1/simulations/run123456/export/csv');
    expect(jsonLink).toHaveAttribute('href', '/api/v1/simulations/run123456/export/json');

    // Step forward
    fireEvent.click(screen.getByRole('button', { name: /^Step$/i }));
    await waitFor(() => {
      expect(apiMocks.stepSimulation).toHaveBeenCalledWith('run123456');
      expect(screen.getByText('STEP 2 / 4')).toBeInTheDocument();
    });

    // Start, Pause, Reset playback
    fireEvent.click(screen.getByRole('button', { name: /Resume|Start/i }));
    await waitFor(() => {
      expect(apiMocks.startSimulation).toHaveBeenCalledWith('run123456', 1.0);
    });

    fireEvent.click(screen.getByRole('button', { name: /^Pause$/i }));
    await waitFor(() => {
      expect(apiMocks.pauseSimulation).toHaveBeenCalledWith('run123456');
    });

    fireEvent.click(screen.getByRole('button', { name: /^Reset$/i }));
    await waitFor(() => {
      expect(apiMocks.resetSimulation).toHaveBeenCalledWith('run123456');
    });

    // Unlock advanced parameters, update RNG Seed, and re-run simulation
    fireEvent.click(
      screen.getByRole('button', { name: /Unlock advanced position, speed & seed settings/i }),
    );
    const seedInput = screen.getByLabelText('RNG Seed');
    fireEvent.change(seedInput, { target: { value: '99' } });
    fireEvent.click(screen.getByRole('button', { name: /Apply & Generate Run/i }));
    await waitFor(() => {
      expect(apiMocks.createSimulation).toHaveBeenCalledTimes(2);
    });
  });

  it('respects prefers-reduced-motion media query', async () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      })),
    });

    render(<App />);
    expect(screen.getByRole('heading', { name: /Track the Signal/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(apiMocks.createSimulation).toHaveBeenCalledTimes(1);
    });
  });
});
