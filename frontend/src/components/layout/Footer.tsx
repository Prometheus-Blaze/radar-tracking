import { BookOpen, Radio } from 'lucide-react';

import { useSimulationStore } from '../../store/useSimulationStore';
import './Footer.css';

export function Footer() {
  const unlockSection = useSimulationStore((s) => s.unlockSection);

  return (
    <footer className="footer" role="contentinfo">
      <div className="container footer__inner">
        <div className="footer__identity">
          <div className="footer__brand">
            <Radio size={17} aria-hidden="true" />
            <span>RADAR LAB</span>
          </div>
          <p className="footer__desc">
            Radar Target Tracking and Trajectory Estimation Using Kalman Filtering.
            Academic scientific computing simulation in 2D Cartesian coordinates — not a physical
            radar hardware integration.
          </p>
        </div>

        <div className="footer__meta">
          <div className="footer__col">
            <h3 className="footer__heading mono">Core Stack</h3>
            <p className="footer__text">
              Python · NumPy · SciPy · Matplotlib · FastAPI · React · TypeScript · Three.js · Apache
              ECharts · Web Audio API
            </p>
          </div>
          <div className="footer__col">
            <h3 className="footer__heading mono">Jump &amp; Unlock Sections</h3>
            <div className="footer__links">
              <a
                href="#methodology"
                className="footer__link"
                onClick={() => unlockSection('methodology')}
              >
                <BookOpen size={14} aria-hidden="true" />
                Mathematical Formulation
              </a>
              <a
                href="#experiments"
                className="footer__link"
                onClick={() => unlockSection('experiments')}
              >
                Noise Benchmark Suite
              </a>
              <a
                href="#architecture"
                className="footer__link"
                onClick={() => unlockSection('architecture')}
              >
                System Architecture
              </a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
