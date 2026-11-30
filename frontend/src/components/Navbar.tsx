/**
 * Shared Navbar component used across authenticated pages.
 * Extracted from DiscoverPage so it can be imported without
 * creating cross-page dependencies.
 */

import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

interface NavbarProps {
  active: string;
}

const links = [
  { label: 'Discover', path: '/discover' },
  { label: 'Connections', path: '/connections' },
  { label: 'Groups', path: '/groups' },
  { label: 'Profile', path: '/onboarding' },
];

export function Navbar({ active }: NavbarProps) {
  const navigate = useNavigate();
  const { logout } = useAuthStore();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <nav className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b" style={{ borderColor: 'var(--border)' }}>
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'var(--brand)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <span className="font-bold text-base tracking-tight" style={{ color: 'var(--text)' }}>Nestify</span>
        </div>
        <div className="hidden sm:flex items-center gap-1">
          {links.map((l) => (
            <button
              key={l.path}
              onClick={() => navigate(l.path)}
              className={`nav-link ${active === l.label ? 'nav-link-active' : ''}`}
            >
              {l.label}
            </button>
          ))}
        </div>
        <button
          onClick={handleLogout}
          className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
          style={{ color: 'var(--text-muted)' }}
          onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        >
          Sign out
        </button>
      </div>
    </nav>
  );
}
