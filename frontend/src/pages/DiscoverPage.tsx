import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { useNavigate, useLocation } from 'react-router-dom';

interface Match {
  userId: string;
  displayName: string;
  occupationType: string | null;
  score: number;
  categoryScores: Record<string, number | null>;
  coverage: number;
  alignments: string[];
  differences: string[];
  unknownFields: string[];
  verification: Array<{ type: string }>;
}

function ScoreRing({ score }: { score: number }) {
  const r = 22;
  const circ = 2 * Math.PI * r;
  const fill = (score / 100) * circ;
  const color = score >= 75 ? '#22c55e' : score >= 50 ? '#6C63FF' : '#f59e0b';
  return (
    <div className="relative w-16 h-16 shrink-0">
      <svg width="64" height="64" viewBox="0 0 64 64" className="-rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" stroke="#f0eeff" strokeWidth="5" />
        <circle
          cx="32" cy="32" r={r} fill="none"
          stroke={color} strokeWidth="5"
          strokeDasharray={`${fill} ${circ}`}
          strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 0.6s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-sm font-bold leading-none" style={{ color }}>{score}%</span>
      </div>
    </div>
  );
}

function ScoreBar({ label, value }: { label: string; value: number | null }) {
  const pct = value ?? 0;
  const color = pct >= 75 ? '#22c55e' : pct >= 50 ? '#6C63FF' : pct > 0 ? '#f59e0b' : '#d1cfe8';
  return (
    <div className="mb-2">
      <div className="flex justify-between text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
        <span>{label}</span>
        <span style={{ color: value != null ? color : 'var(--text-faint)', fontWeight: 500 }}>
          {value != null ? `${pct}%` : '—'}
        </span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: '#f0eeff' }}>
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, background: color }}
        />
      </div>
    </div>
  );
}

function Navbar({ active }: { active: string }) {
  const navigate = useNavigate();
  const { logout } = useAuthStore();

  const links = [
    { label: 'Discover', path: '/discover' },
    { label: 'Connections', path: '/connections' },
    { label: 'Groups', path: '/groups' },
    { label: 'Profile', path: '/onboarding' },
  ];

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
        <button onClick={handleLogout} className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors" style={{ color: 'var(--text-muted)' }}
          onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        >
          Sign out
        </button>
      </div>
    </nav>
  );
}

export { Navbar };

export default function DiscoverPage() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [cityFilter, setCityFilter] = useState('');
  const navigate = useNavigate();
  const pageSize = 20;

  useEffect(() => { loadMatches(); }, [page, cityFilter]);

  async function loadMatches() {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (cityFilter) params.set('cityId', cityFilter);
      const { data } = await api.get(`/matches?${params}`);
      setMatches(data.data.items);
      setTotal(data.data.total);
    } catch {
      navigate('/onboarding');
    }
    setLoading(false);
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <Navbar active="Discover" />

      <div className="max-w-2xl mx-auto px-4 py-8">
        {/* Header row */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Discover</h1>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{total} potential matches</p>
          </div>
          <select
            value={cityFilter}
            onChange={(e) => { setCityFilter(e.target.value); setPage(1); }}
            className="input"
            style={{ width: 'auto', paddingTop: '8px', paddingBottom: '8px' }}
          >
            <option value="">All cities</option>
            <option value="bengaluru">Bengaluru</option>
            <option value="mumbai">Mumbai</option>
            <option value="delhi">Delhi / NCR</option>
            <option value="hyderabad">Hyderabad</option>
            <option value="pune">Pune</option>
            <option value="chennai">Chennai</option>
          </select>
        </div>

        {/* Loading skeleton */}
        {loading && (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card p-5 animate-pulse">
                <div className="flex items-start gap-4">
                  <div className="w-16 h-16 rounded-full bg-gray-100 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-gray-100 rounded w-1/3" />
                    <div className="h-3 bg-gray-100 rounded w-1/4" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty state */}
        {!loading && matches.length === 0 && (
          <div className="card p-12 text-center">
            <div className="w-14 h-14 rounded-2xl mx-auto mb-4 flex items-center justify-center" style={{ background: 'var(--brand-light)' }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <circle cx="11" cy="11" r="8" stroke="#6C63FF" strokeWidth="2"/>
                <path d="M21 21l-4.35-4.35" stroke="#6C63FF" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            </div>
            <h3 className="font-semibold mb-1" style={{ color: 'var(--text)' }}>No matches yet</h3>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Try a different city or complete more of your profile.</p>
            <button onClick={() => navigate('/onboarding')} className="btn-primary mt-5" style={{ width: 'auto', padding: '10px 24px' }}>
              Complete profile
            </button>
          </div>
        )}

        {/* Match cards */}
        <div className="space-y-4">
          {matches.map((m) => (
            <div key={m.userId} className="card card-hover p-5 cursor-default">
              {/* Top row */}
              <div className="flex items-start gap-4 mb-4">
                {/* Avatar initials */}
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 font-bold text-lg"
                  style={{ background: 'var(--brand-light)', color: 'var(--brand)' }}
                >
                  {m.displayName.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-base leading-tight" style={{ color: 'var(--text)' }}>{m.displayName}</h3>
                  {m.occupationType && (
                    <p className="text-xs mt-0.5 capitalize" style={{ color: 'var(--text-muted)' }}>{m.occupationType}</p>
                  )}
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {m.verification.length > 0 && (
                      <span className="badge-success">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                          <path d="M20 6L9 17l-5-5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
                        </svg>
                        {m.verification.map((v) => v.type).join(' · ')} verified
                      </span>
                    )}
                    <span className="badge" style={{ background: 'var(--bg)', color: 'var(--text-muted)' }}>
                      {Math.round(m.coverage * 100)}% data
                    </span>
                  </div>
                </div>
                <ScoreRing score={m.score} />
              </div>

              {/* Score breakdown */}
              <div className="border-t pt-4" style={{ borderColor: 'var(--border)' }}>
                <ScoreBar label="Lifestyle" value={m.categoryScores['lifestyle'] ?? null} />
                <ScoreBar label="Schedule" value={m.categoryScores['schedule'] ?? null} />
                <ScoreBar label="Location" value={m.categoryScores['location'] ?? null} />
                <ScoreBar label="Budget" value={m.categoryScores['budget'] ?? null} />
                <ScoreBar label="Move timeline" value={m.categoryScores['moveTimeline'] ?? null} />
              </div>

              {/* Tags */}
              {(m.alignments.length > 0 || m.differences.length > 0) && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {m.alignments.map((a) => (
                    <span key={a} className="badge" style={{ background: '#f0fdf4', color: '#16a34a' }}>✓ {a}</span>
                  ))}
                  {m.differences.map((d) => (
                    <span key={d} className="badge" style={{ background: '#fff7ed', color: '#c2410c' }}>≠ {d}</span>
                  ))}
                </div>
              )}
              {m.unknownFields.length > 0 && (
                <p className="text-xs mt-2" style={{ color: 'var(--text-faint)' }}>
                  Incomplete data: {m.unknownFields.join(', ')}
                </p>
              )}

              {/* Actions */}
              <div className="flex items-center gap-2 mt-4 pt-4 border-t" style={{ borderColor: 'var(--border)' }}>
                <button
                  onClick={() => navigate(`/connections/new?to=${m.userId}`)}
                  className="btn-primary"
                  style={{ width: 'auto', padding: '9px 20px' }}
                >
                  Connect
                </button>
                <button className="btn-ghost" style={{ padding: '9px 16px' }}>Pass</button>
                <button
                  onClick={() => navigate(`/report?targetType=USER&targetId=${m.userId}`)}
                  className="ml-auto text-xs"
                  style={{ color: 'var(--text-faint)' }}
                >
                  Report
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Pagination */}
        {total > pageSize && (
          <div className="flex items-center justify-center gap-3 mt-8">
            <button
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
              className="btn-ghost"
              style={{ padding: '9px 20px' }}
            >
              ← Previous
            </button>
            <span className="text-sm font-medium px-3" style={{ color: 'var(--text-muted)' }}>Page {page}</span>
            <button
              disabled={page * pageSize >= total}
              onClick={() => setPage((p) => p + 1)}
              className="btn-ghost"
              style={{ padding: '9px 20px' }}
            >
              Next →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
