import { useEffect } from 'react';

import { buildWebSocketUrl } from '../services/simulationApi';
import { useSimulationStore } from '../store/useSimulationStore';
import type { SimulationFrame } from '../types/simulation';

interface IncomingWsMessage {
  type?: string;
  detail?: string;
}

/**
 * Maintain a resilient WebSocket connection to `/api/v1/simulations/{runId}/stream`.
 * Automatically reconnects with bounded exponential backoff on transient disconnects.
 */
export function useSimulationWebSocket(runId: string | null): void {
  const applyWebSocketFrame = useSimulationStore((s) => s.applyWebSocketFrame);
  const setWsState = useSimulationStore((s) => s.setWsState);

  useEffect(() => {
    if (!runId || typeof WebSocket === 'undefined') {
      setWsState('disconnected');
      return;
    }

    let cancelled = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let attempt = 0;

    const clearTimers = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (pingTimer !== null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
    };

    const connect = () => {
      if (cancelled) return;
      setWsState(attempt === 0 ? 'connecting' : 'reconnecting');

      const wsUrl = buildWebSocketUrl(runId);
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        if (cancelled) {
          socket?.close(1000, 'Cancelled before open');
          return;
        }
        attempt = 0;
        setWsState('connected');
        pingTimer = window.setInterval(() => {
          if (socket?.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ action: 'ping' }));
          }
        }, 25000);
      };

      socket.onmessage = (event) => {
        if (cancelled || typeof event.data !== 'string') return;
        try {
          const parsed = JSON.parse(event.data) as IncomingWsMessage;
          if (parsed.type === 'frame') {
            applyWebSocketFrame(parsed as unknown as SimulationFrame);
          }
        } catch {
          // Ignore malformed keepalive frames
        }
      };

      socket.onclose = (event) => {
        clearTimers();
        if (cancelled) return;
        // 4404 indicates invalid run_id; do not retry indefinitely
        if (event.code === 4404 || attempt >= 5) {
          setWsState('disconnected');
          return;
        }
        attempt += 1;
        const delayMs = Math.min(500 * 2 ** (attempt - 1), 8000);
        setWsState('reconnecting');
        reconnectTimer = window.setTimeout(connect, delayMs);
      };

      socket.onerror = () => {
        // onclose handles state transition and backoff reconnect
      };
    };

    connect();

    return () => {
      cancelled = true;
      clearTimers();
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.close(1000, 'Session switched');
      }
      setWsState('disconnected');
    };
  }, [runId, applyWebSocketFrame, setWsState]);
}
