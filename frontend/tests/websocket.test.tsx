import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useSimulationWebSocket } from '../src/hooks/useSimulationWebSocket';
import { useSimulationStore } from '../src/store/useSimulationStore';

class MockWebSocket {
  static OPEN = 1;
  static instances: MockWebSocket[] = [];
  readyState = 0;
  url: string;
  onopen: (() => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  sent: string[] = [];

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.readyState = 3;
  }

  triggerOpen() {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.();
  }

  triggerClose(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code } as CloseEvent);
  }
}

describe('useSimulationWebSocket', () => {
  const originalWs = globalThis.WebSocket;

  beforeEach(() => {
    vi.useFakeTimers();
    MockWebSocket.instances = [];
    // @ts-expect-error test mock
    globalThis.WebSocket = MockWebSocket;
    useSimulationStore.setState({ wsState: 'disconnected' });
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.WebSocket = originalWs;
  });

  it('connects, transitions to reconnecting on unexpected drop, and reconnects', () => {
    const { unmount } = renderHook(() => useSimulationWebSocket('run_abc'));
    expect(MockWebSocket.instances).toHaveLength(1);
    expect(useSimulationStore.getState().wsState).toBe('connecting');

    act(() => {
      MockWebSocket.instances[0].triggerOpen();
    });
    expect(useSimulationStore.getState().wsState).toBe('connected');

    act(() => {
      MockWebSocket.instances[0].triggerClose(1006);
    });
    expect(useSimulationStore.getState().wsState).toBe('reconnecting');

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(MockWebSocket.instances).toHaveLength(2);

    act(() => {
      MockWebSocket.instances[1].triggerOpen();
    });
    expect(useSimulationStore.getState().wsState).toBe('connected');

    unmount();
  });
});
