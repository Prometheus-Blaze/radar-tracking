import { ArrowRight, Menu, Radio, Volume2, VolumeX, X } from 'lucide-react';
import { useState } from 'react';

import { type SubcategoryKey, useSimulationStore } from '../../store/useSimulationStore';
import './Navbar.css';

const NAV_LINKS: Array<{ href: string; label: string; unlock?: SubcategoryKey }> = [
  { href: '#overview', label: 'Overview' },
  { href: '#simulator', label: 'Live Radar' },
  { href: '#performance', label: 'Graphs & Metrics', unlock: 'graphs' },
  { href: '#methodology', label: 'How It Works', unlock: 'methodology' },
  { href: '#experiments', label: 'Noise Lab', unlock: 'experiments' },
  { href: '#architecture', label: 'Architecture', unlock: 'architecture' },
];

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const wsState = useSimulationStore((s) => s.wsState);
  const status = useSimulationStore((s) => s.status);
  const audioEnabled = useSimulationStore((s) => s.audioEnabled);
  const toggleAudio = useSimulationStore((s) => s.toggleAudio);
  const unlockSection = useSimulationStore((s) => s.unlockSection);

  const handleNavClick = (item: (typeof NAV_LINKS)[number]) => {
    if (item.unlock) {
      unlockSection(item.unlock, {
        ...(item.unlock === 'graphs' ? { graphCategory: 'all' } : {}),
      });
    }
    setMenuOpen(false);
  };

  return (
    <header className="navbar" role="banner">
      <div className="container navbar__inner">
        <a href="#overview" className="navbar__brand" aria-label="RADAR LAB home">
          <span className="navbar__mark" aria-hidden="true">
            <Radio size={18} />
          </span>
          <span className="navbar__brand-text">
            RADAR LAB
            <span className="navbar__brand-sub mono">2D KALMAN TRACKER</span>
          </span>
        </a>

        <nav className="navbar__links" aria-label="Primary navigation">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="navbar__link"
              onClick={() => handleNavClick(item)}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="navbar__actions">
          <button
            type="button"
            className={`btn navbar__audio ${audioEnabled ? 'navbar__audio--on' : 'btn-ghost'}`}
            onClick={toggleAudio}
            aria-pressed={audioEnabled}
            title="Toggle radar target detection sound effects"
          >
            {audioEnabled ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
            <span className="mono">{audioEnabled ? 'SFX ON' : 'SFX OFF'}</span>
          </button>

          <span
            className={`navbar__ws mono navbar__ws--${wsState}`}
            title={`WebSocket stream: ${wsState}, simulation: ${status}`}
          >
            <span className="navbar__ws-dot" aria-hidden="true" />
            {wsState === 'connected' ? 'SYNC' : wsState.toUpperCase()}
          </span>

          <a href="#simulator" className="btn btn-primary navbar__cta">
            Launch Simulator
            <ArrowRight size={16} className="btn-arrow" aria-hidden="true" />
          </a>

          <button
            type="button"
            className="btn btn-ghost navbar__menu-btn"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav className="navbar__drawer" aria-label="Mobile navigation">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="navbar__drawer-link"
              onClick={() => handleNavClick(item)}
            >
              {item.label}
            </a>
          ))}
          <a
            href="#simulator"
            className="btn btn-primary"
            onClick={() => setMenuOpen(false)}
          >
            Launch Simulator
            <ArrowRight size={16} aria-hidden="true" />
          </a>
        </nav>
      )}
    </header>
  );
}
