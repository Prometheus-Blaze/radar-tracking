import type {
  HealthResponse,
  NoiseComparisonResponse,
  SimulationCreateRequest,
  SimulationFrame,
  SimulationMetadataResponse,
  SimulationResultsResponse,
} from '../types/simulation';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
const V1 = `${API_BASE}/api/v1`;

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { detail?: unknown };
      if (typeof errBody.detail === 'string') {
        detail = errBody.detail;
      } else if (Array.isArray(errBody.detail) && errBody.detail.length > 0) {
        detail = errBody.detail
          .map((item) =>
            typeof item === 'object' && item !== null && 'msg' in item
              ? String((item as { msg: unknown }).msg)
              : JSON.stringify(item),
          )
          .join('; ');
      }
    } catch {
      // Fallback to status message if body is not JSON
    }
    throw new Error(detail);
  }

  return (await response.json()) as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>(`${V1}/health`);
}

export function createSimulation(
  config: SimulationCreateRequest,
): Promise<SimulationMetadataResponse> {
  return requestJson<SimulationMetadataResponse>(`${V1}/simulations`, {
    method: 'POST',
    body: JSON.stringify(config),
  });
}

export function getSimulationResults(runId: string): Promise<SimulationResultsResponse> {
  return requestJson<SimulationResultsResponse>(`${V1}/simulations/${runId}/results`);
}

export function startSimulation(
  runId: string,
  playbackSpeed?: number,
): Promise<SimulationMetadataResponse> {
  return requestJson<SimulationMetadataResponse>(`${V1}/simulations/${runId}/start`, {
    method: 'POST',
    body: JSON.stringify(
      playbackSpeed === undefined ? {} : { playback_speed: playbackSpeed },
    ),
  });
}

export function pauseSimulation(runId: string): Promise<SimulationMetadataResponse> {
  return requestJson<SimulationMetadataResponse>(`${V1}/simulations/${runId}/pause`, {
    method: 'POST',
  });
}

export function resetSimulation(runId: string): Promise<SimulationMetadataResponse> {
  return requestJson<SimulationMetadataResponse>(`${V1}/simulations/${runId}/reset`, {
    method: 'POST',
  });
}

export function stepSimulation(runId: string): Promise<SimulationFrame> {
  return requestJson<SimulationFrame>(`${V1}/simulations/${runId}/step`, {
    method: 'POST',
  });
}

export function setSimulationPlaybackSpeed(
  runId: string,
  playbackSpeed: number,
): Promise<SimulationMetadataResponse> {
  return requestJson<SimulationMetadataResponse>(`${V1}/simulations/${runId}/playback`, {
    method: 'PATCH',
    body: JSON.stringify({ playback_speed: playbackSpeed }),
  });
}

export function compareNoiseScenarios(
  baseConfig: SimulationCreateRequest,
): Promise<NoiseComparisonResponse> {
  return requestJson<NoiseComparisonResponse>(`${V1}/simulations/compare-noise`, {
    method: 'POST',
    body: JSON.stringify(baseConfig),
  });
}

export function getExportCsvUrl(runId: string): string {
  return `${V1}/simulations/${runId}/export/csv`;
}

export function getExportJsonUrl(runId: string): string {
  return `${V1}/simulations/${runId}/export/json`;
}

export function buildWebSocketUrl(runId: string): string {
  if (API_BASE.startsWith('http://') || API_BASE.startsWith('https://')) {
    const wsOrigin = API_BASE.replace(/^http/, 'ws');
    return `${wsOrigin}/api/v1/simulations/${runId}/stream`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/api/v1/simulations/${runId}/stream`;
}
