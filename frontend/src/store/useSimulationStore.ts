import { create } from 'zustand';

import {
  compareNoiseScenarios,
  createSimulation,
  getSimulationResults,
  pauseSimulation,
  resetSimulation,
  setSimulationPlaybackSpeed,
  startSimulation,
  stepSimulation,
} from '../services/simulationApi';
import type {
  NoiseComparisonResponse,
  NoisePreset,
  NoisePresetKey,
  PlaybackStatus,
  SimulationCreateRequest,
  SimulationFrame,
  SimulationMetrics,
  WebSocketState,
} from '../types/simulation';
import {
  playMissedScanTone,
  playRadarConfirmChime,
  playRadarDetectionPing,
} from '../utils/radarAudio';

export const DEFAULT_SIMULATION_CONFIG: SimulationCreateRequest = {
  initial_x: -350.0,
  initial_y: -180.0,
  initial_vx: 18.0,
  initial_vy: 9.5,
  dt: 0.5,
  num_steps: 80,
  measurement_noise_x: 18.0,
  measurement_noise_y: null,
  process_noise_intensity: 0.25,
  initial_velocity_std: 25.0,
  seed: 42,
  playback_speed: 1.0,
  scenario_mode: 'constant_velocity',
  missing_measurement_rate: 0.0,
};

const PRESET_SIGMA: Record<'low' | 'medium' | 'high', number> = {
  low: 5.0,
  medium: 18.0,
  high: 40.0,
};

export type GraphCategory = 'all' | 'trajectory' | 'kinematics' | 'uncertainty';
export type SubcategoryKey = 'graphs' | 'methodology' | 'experiments' | 'architecture';
export type CameraPreset3D = 'perspective' | 'top' | 'follow';

export interface Radar3DLayers {
  sweep: boolean;
  rings: boolean;
  truth: boolean;
  measurements: boolean;
  ellipse: boolean;
}

function inferNoisePreset(sigma: number): NoisePresetKey {
  if (Math.abs(sigma - 5.0) < 0.05) return 'low';
  if (Math.abs(sigma - 18.0) < 0.05) return 'medium';
  if (Math.abs(sigma - 40.0) < 0.05) return 'high';
  return 'custom';
}

interface SimulationStore {
  config: SimulationCreateRequest;
  appliedConfig: SimulationCreateRequest;
  activeNoisePreset: NoisePresetKey;
  runId: string | null;
  status: PlaybackStatus;
  currentStep: number;
  totalSteps: number;
  steps: SimulationFrame[];
  metrics: SimulationMetrics | null;
  noisePresets: NoisePreset[];
  comparison: NoiseComparisonResponse | null;
  wsState: WebSocketState;

  // Interactive 2D/3D radar map controls & sound effects
  showEllipse: boolean;
  showPredictions: boolean;
  showTruth: boolean;
  showInnovationVectors: boolean;
  showRadarRings2D: boolean;
  cameraPreset3D: CameraPreset3D;
  radar3DLayers: Radar3DLayers;
  audioEnabled: boolean;

  // In-page progressive disclosure subcategories (unlocked via highlighted links)
  advancedParamsOpen: boolean;
  unlockedSections: Record<SubcategoryKey, boolean>;
  activeGraphCategory: GraphCategory;

  isLoading: boolean;
  isComparing: boolean;
  error: string | null;

  updateConfigField: <K extends keyof SimulationCreateRequest>(
    key: K,
    value: SimulationCreateRequest[K],
  ) => void;
  selectNoisePreset: (preset: 'low' | 'medium' | 'high') => Promise<void>;
  runNewSimulation: (overrideConfig?: Partial<SimulationCreateRequest>) => Promise<void>;
  loadNoiseComparison: (cfg?: SimulationCreateRequest) => Promise<void>;
  start: () => Promise<void>;
  pause: () => Promise<void>;
  reset: () => Promise<void>;
  step: () => Promise<void>;
  inspectStep: (stepIndex: number) => void;
  changePlaybackSpeed: (speed: number) => Promise<void>;
  applyWebSocketFrame: (frame: SimulationFrame) => void;
  setWsState: (wsState: WebSocketState) => void;
  setDisplayFlag: (
    flag: 'showEllipse' | 'showPredictions' | 'showTruth' | 'showInnovationVectors' | 'showRadarRings2D',
    value: boolean,
  ) => void;
  setCameraPreset3D: (preset: CameraPreset3D) => void;
  toggleRadar3DLayer: (layer: keyof Radar3DLayers) => void;
  toggleAudio: () => void;
  setAdvancedParamsOpen: (open: boolean) => void;
  unlockSection: (
    section: SubcategoryKey,
    options?: { scrollToId?: string; graphCategory?: GraphCategory },
  ) => void;
  setActiveGraphCategory: (cat: GraphCategory) => void;
  clearError: () => void;
}

export const useSimulationStore = create<SimulationStore>((set, get) => ({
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

  showEllipse: true,
  showPredictions: true,
  showTruth: true,
  showInnovationVectors: true,
  showRadarRings2D: true,
  cameraPreset3D: 'perspective',
  radar3DLayers: {
    sweep: true,
    rings: true,
    truth: true,
    measurements: true,
    ellipse: true,
  },
  audioEnabled: false,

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

  updateConfigField: (key, value) => {
    set((state) => {
      const nextConfig = { ...state.config, [key]: value };
      const nextPreset =
        key === 'measurement_noise_x'
          ? inferNoisePreset(Number(value))
          : state.activeNoisePreset;
      return {
        config: nextConfig,
        activeNoisePreset: nextPreset,
      };
    });
  },

  selectNoisePreset: async (preset) => {
    const sigma = PRESET_SIGMA[preset];
    set((state) => ({
      activeNoisePreset: preset,
      config: {
        ...state.config,
        measurement_noise_x: sigma,
        measurement_noise_y: null,
      },
    }));
    await get().runNewSimulation({
      measurement_noise_x: sigma,
      measurement_noise_y: null,
    });
  },

  runNewSimulation: async (overrideConfig) => {
    const mergedConfig: SimulationCreateRequest = {
      ...get().config,
      ...(overrideConfig ?? {}),
    };
    set({
      config: mergedConfig,
      isLoading: true,
      error: null,
    });

    try {
      const meta = await createSimulation(mergedConfig);
      const results = await getSimulationResults(meta.run_id);
      set({
        runId: results.run_id,
        appliedConfig: results.config,
        activeNoisePreset: inferNoisePreset(results.config.measurement_noise_x),
        status: results.status,
        currentStep: results.current_step,
        totalSteps: results.total_steps,
        steps: results.steps,
        metrics: results.metrics,
        noisePresets: results.noise_presets,
        isLoading: false,
      });
      void get().loadNoiseComparison(results.config);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to create simulation on backend.';
      set({ isLoading: false, error: message });
    }
  },

  loadNoiseComparison: async (cfg) => {
    const targetCfg = cfg ?? get().appliedConfig;
    set({ isComparing: true });
    try {
      const comparison = await compareNoiseScenarios(targetCfg);
      set({ comparison, isComparing: false });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to compute noise comparison.';
      set({ isComparing: false, error: message });
    }
  },

  start: async () => {
    const { runId, config } = get();
    if (!runId) return;
    set({ error: null });
    try {
      const meta = await startSimulation(runId, config.playback_speed);
      set({
        status: meta.status,
        currentStep: meta.current_step,
      });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to start playback.',
      });
    }
  },

  pause: async () => {
    const { runId } = get();
    if (!runId) return;
    set({ error: null });
    try {
      const meta = await pauseSimulation(runId);
      set({
        status: meta.status,
        currentStep: meta.current_step,
      });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to pause playback.',
      });
    }
  },

  reset: async () => {
    const { runId } = get();
    if (!runId) return;
    set({ error: null });
    try {
      const meta = await resetSimulation(runId);
      set({
        status: meta.status,
        currentStep: meta.current_step,
      });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to reset playback.',
      });
    }
  },

  step: async () => {
    const { runId } = get();
    if (!runId) return;
    set({ error: null });
    try {
      const frame = await stepSimulation(runId);
      get().applyWebSocketFrame(frame);
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to advance simulation step.',
      });
    }
  },

  inspectStep: (stepIndex) => {
    const { steps, audioEnabled } = get();
    if (steps.length === 0) return;
    const clamped = Math.max(0, Math.min(stepIndex, steps.length - 1));
    const frame = steps[clamped];
    set({ currentStep: clamped });
    if (audioEnabled && frame) {
      if (frame.has_measurement) playRadarDetectionPing();
      else playMissedScanTone();
    }
  },

  changePlaybackSpeed: async (speed) => {
    const { runId } = get();
    set((state) => ({
      config: { ...state.config, playback_speed: speed },
    }));
    if (!runId) return;
    try {
      await setSimulationPlaybackSpeed(runId, speed);
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to update playback speed.',
      });
    }
  },

  applyWebSocketFrame: (frame) => {
    const prevStep = get().currentStep;
    const audioEnabled = get().audioEnabled;
    if (audioEnabled && frame.sequence > prevStep) {
      if (frame.has_measurement) {
        playRadarDetectionPing();
      } else {
        playMissedScanTone();
      }
    }

    set((state) => {
      const nextSteps =
        state.steps.length > frame.sequence
          ? state.steps.map((s, idx) => (idx === frame.sequence ? frame : s))
          : state.steps;
      return {
        currentStep: frame.sequence,
        status: frame.status,
        steps: nextSteps,
      };
    });
  },

  setWsState: (wsState) => set({ wsState }),

  setDisplayFlag: (flag, value) => set({ [flag]: value }),

  setCameraPreset3D: (preset) => set({ cameraPreset3D: preset }),

  toggleRadar3DLayer: (layer) =>
    set((state) => ({
      radar3DLayers: {
        ...state.radar3DLayers,
        [layer]: !state.radar3DLayers[layer],
      },
    })),

  toggleAudio: () => {
    const next = !get().audioEnabled;
    set({ audioEnabled: next });
    if (next) {
      playRadarConfirmChime();
    }
  },

  setAdvancedParamsOpen: (open) => set({ advancedParamsOpen: open }),

  unlockSection: (section, options) => {
    set((state) => ({
      unlockedSections: { ...state.unlockedSections, [section]: true },
      ...(options?.graphCategory ? { activeGraphCategory: options.graphCategory } : {}),
    }));
    if (options?.scrollToId && typeof document !== 'undefined') {
      window.requestAnimationFrame(() => {
        document.getElementById(options.scrollToId!)?.scrollIntoView?.({ behavior: 'smooth' });
      });
    }
  },

  setActiveGraphCategory: (cat) => set({ activeGraphCategory: cat }),

  clearError: () => set({ error: null }),
}));
