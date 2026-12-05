import { MotionConfig } from 'motion/react';
import { useEffect } from 'react';

import { HeroSection } from './components/hero/HeroSection';
import { Footer } from './components/layout/Footer';
import { Navbar } from './components/layout/Navbar';
import { ArchitectureSection } from './components/sections/ArchitectureSection';
import { ExperimentLabSection } from './components/sections/ExperimentLabSection';
import { MethodologySection } from './components/sections/MethodologySection';
import { PerformanceSection } from './components/sections/PerformanceSection';
import { SimulationWorkspace } from './components/simulator/SimulationWorkspace';
import { useSimulationWebSocket } from './hooks/useSimulationWebSocket';
import { useSimulationStore } from './store/useSimulationStore';

export function App() {
  const runId = useSimulationStore((s) => s.runId);
  const error = useSimulationStore((s) => s.error);
  const clearError = useSimulationStore((s) => s.clearError);
  const runNewSimulation = useSimulationStore((s) => s.runNewSimulation);

  useSimulationWebSocket(runId);

  useEffect(() => {
    const state = useSimulationStore.getState();
    if (!state.runId && !state.isLoading) {
      void runNewSimulation();
    }
  }, [runNewSimulation]);

  return (
    <MotionConfig reducedMotion="user">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Navbar />

      {error && (
        <div role="alert" className="container" style={{ paddingTop: '0.75rem' }}>
          <div
            className="panel"
            style={{
              padding: '0.75rem 1rem',
              borderColor: 'rgba(255, 107, 122, 0.55)',
              background: 'rgba(255, 107, 122, 0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
            }}
          >
            <span style={{ color: 'var(--signal-alert)', fontSize: '0.88rem' }}>{error}</span>
            <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void runNewSimulation()}
              >
                Retry
              </button>
              <button type="button" className="btn btn-ghost" onClick={clearError}>
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      <main id="main-content">
        <HeroSection />
        <SimulationWorkspace />
        <MethodologySection />
        <PerformanceSection />
        <ExperimentLabSection />
        <ArchitectureSection />
      </main>

      <Footer />
    </MotionConfig>
  );
}

export default App;
