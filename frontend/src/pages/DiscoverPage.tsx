import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { useNavigate } from 'react-router-dom';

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

function ScoreBar({ label, value }: { label: string; value: number | null }) {
  const pct = value ?? 0;
  return (
    <div className="mb-1">
      <div className="flex justify-between text-xs text-gray-500 mb-0.5">
        <span>{label}</span>
        <span>{value != null ? `${pct}%` : 'unknown'}</span>
      </div>
      <div className="h-1.5 bg-gray-100 rounded overflow-hidden">
        <div
          className={`h-full rounded ${value != null ? 'bg-blue-400' : 'bg-gray-300'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function DiscoverPage() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [cityFilter, setCityFilter] = useState('');
  const { logout } = useAuthStore();
  const navigate = useNavigate();
  const pageSize = 20;

  useEffect(() => {
    loadMatches();
  }, [page, cityFilter]);

  async function loadMatches() {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (cityFilter) params.set('cityId', cityFilter);
      const { data } = await api.get(`/matches?${params}`);
      setMatches(data.data.items);
      setTotal(data.data.total);
    } catch {
      // If no profile yet, redirect to onboarding
      navigate('/onboarding');
    }
    setLoading(false);
  }

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Nav */}
      <nav className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between">
        <span className="font-bold text-gray-900">Roommate Match</span>
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/connections')} className="text-sm text-blue-600 hover:underline">
            Connections
          </button>
          <button onClick={() => navigate('/groups')} className="text-sm text-blue-600 hover:underline">
            Groups
          </button>
          <button onClick={() => navigate('/onboarding')} className="text-sm text-gray-500 hover:underline">
            Profile
          </button>
          <button onClick={handleLogout} className="text-sm text-gray-400 hover:underline">
            Sign out
          </button>
        </div>
      </nav>

      <div className="max-w-2xl mx-auto px-4 py-8">
        {/* Filter */}
        <div className="flex gap-2 mb-6">
          <select
            value={cityFilter}
            onChange={(e) => { setCityFilter(e.target.value); setPage(1); }}
            className="border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All cities</option>
            <option value="bengaluru">Bengaluru</option>
            <option value="mumbai">Mumbai</option>
            <option value="delhi">Delhi / NCR</option>
            <option value="hyderabad">Hyderabad</option>
            <option value="pune">Pune</option>
            <option value="chennai">Chennai</option>
          </select>
          <span className="text-sm text-gray-400 self-center">{total} potential matches</span>
        </div>

        {loading && <p className="text-sm text-gray-400">Finding matches…</p>}

        {!loading && matches.length === 0 && (
          <div className="text-center py-16">
            <p className="text-gray-500">No matches yet in this area.</p>
            <p className="text-sm text-gray-400 mt-1">
              Try a different city or complete more of your profile.
            </p>
          </div>
        )}

        {/* Match cards */}
        <div className="space-y-4">
          {matches.map((m) => (
            <div
              key={m.userId}
              className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm hover:shadow-md transition"
            >
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-gray-900">{m.displayName}</h3>
                  {m.occupationType && (
                    <p className="text-xs text-gray-400 capitalize">{m.occupationType}</p>
                  )}
                  {m.verification.length > 0 && (
                    <span className="mt-1 inline-block text-xs bg-green-50 text-green-700 border border-green-200 rounded px-1.5 py-0.5">
                      {m.verification.map((v) => v.type).join(' · ')} verified
                    </span>
                  )}
                </div>
                <div className="text-right">
                  <div className="text-2xl font-bold text-blue-600">{m.score}%</div>
                  <div className="text-xs text-gray-400">compatibility</div>
                  <div className="text-xs text-gray-300">{Math.round(m.coverage * 100)}% data</div>
                </div>
              </div>

              {/* Category breakdown */}
              <div className="border-t border-gray-100 pt-3">
                <ScoreBar label="Lifestyle" value={m.categoryScores['lifestyle'] ?? null} />
                <ScoreBar label="Schedule" value={m.categoryScores['schedule'] ?? null} />
                <ScoreBar label="Location" value={m.categoryScores['location'] ?? null} />
                <ScoreBar label="Budget" value={m.categoryScores['budget'] ?? null} />
                <ScoreBar label="Move timeline" value={m.categoryScores['moveTimeline'] ?? null} />
              </div>

              {/* Alignments + differences */}
              {(m.alignments.length > 0 || m.differences.length > 0) && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {m.alignments.map((a) => (
                    <span key={a} className="text-xs bg-blue-50 text-blue-700 rounded px-2 py-0.5">
                      ✓ {a}
                    </span>
                  ))}
                  {m.differences.map((d) => (
                    <span key={d} className="text-xs bg-orange-50 text-orange-700 rounded px-2 py-0.5">
                      ≠ {d}
                    </span>
                  ))}
                </div>
              )}

              {/* Unknown fields disclaimer */}
              {m.unknownFields.length > 0 && (
                <p className="mt-2 text-xs text-gray-400">
                  Unknown: {m.unknownFields.join(', ')}
                </p>
              )}

              {/* Actions */}
              <div className="mt-4 flex gap-2 flex-wrap">
                <button
                  onClick={() => navigate(`/connections/new?to=${m.userId}`)}
                  className="bg-blue-600 text-white text-sm rounded px-4 py-1.5 hover:bg-blue-700"
                >
                  Connect
                </button>
                <button className="text-sm text-gray-400 hover:text-gray-600 px-2">Dismiss</button>
                <button
                  onClick={() => navigate(`/report?targetType=USER&targetId=${m.userId}`)}
                  className="text-sm text-red-400 hover:text-red-600 px-2 ml-auto"
                >
                  Report
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Pagination */}
        {total > pageSize && (
          <div className="mt-6 flex justify-center gap-2">
            <button
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
              className="border border-gray-300 rounded px-3 py-1.5 text-sm disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-sm text-gray-500 self-center">Page {page}</span>
            <button
              disabled={page * pageSize >= total}
              onClick={() => setPage((p) => p + 1)}
              className="border border-gray-300 rounded px-3 py-1.5 text-sm disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
