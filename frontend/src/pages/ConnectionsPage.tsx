import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { connectionsApi } from '../lib/connectionsApi';
import { Navbar } from '../components/Navbar';

interface Connection {
  id: string;
  status: string;
  createdAt: string;
  sender: { id: string; profile: { displayName: string } | null };
  recipient: { id: string; profile: { displayName: string } | null };
}

export default function ConnectionsPage() {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    connectionsApi.list().then(({ data }) => {
      setConnections(data.data);
      setLoading(false);
    });
  }, []);

  async function accept(id: string) {
    await connectionsApi.accept(id);
    setConnections((cs) => cs.map((c) => (c.id === id ? { ...c, status: 'ACCEPTED' } : c)));
  }

  async function decline(id: string) {
    await connectionsApi.decline(id);
    setConnections((cs) => cs.filter((c) => c.id !== id));
  }

  const pending = connections.filter((c) => c.status === 'PENDING');
  const accepted = connections.filter((c) => c.status === 'ACCEPTED');

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <Navbar active="Connections" />

      <div className="max-w-2xl mx-auto px-4 py-8">
        <h1 className="text-xl font-bold mb-6" style={{ color: 'var(--text)' }}>Connections</h1>

        {loading && (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="card p-4 animate-pulse h-16" />
            ))}
          </div>
        )}

        {/* Pending requests */}
        {pending.length > 0 && (
          <section className="mb-8">
            <div className="flex items-center gap-2 mb-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Requests</h2>
              <span className="badge-brand">{pending.length}</span>
            </div>
            <div className="space-y-3">
              {pending.map((c) => (
                <div key={c.id} className="card p-4 flex items-center gap-4">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center font-semibold shrink-0"
                    style={{ background: 'var(--brand-light)', color: 'var(--brand)' }}
                  >
                    {(c.sender.profile?.displayName ?? 'U').charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm" style={{ color: 'var(--text)' }}>
                      {c.sender.profile?.displayName ?? 'User'}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--text-faint)' }}>
                      {new Date(c.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => accept(c.id)}
                      className="btn-primary"
                      style={{ width: 'auto', padding: '8px 18px' }}
                    >
                      Accept
                    </button>
                    <button
                      onClick={() => decline(c.id)}
                      className="btn-ghost"
                      style={{ padding: '8px 18px' }}
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Active connections */}
        <section>
          <div className="flex items-center gap-2 mb-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Connected</h2>
            <span className="badge" style={{ background: 'var(--bg)', color: 'var(--text-faint)' }}>{accepted.length}</span>
          </div>
          {!loading && accepted.length === 0 && (
            <div className="card p-10 text-center">
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No connections yet.</p>
              <button
                onClick={() => navigate('/discover')}
                className="btn-primary mt-4"
                style={{ width: 'auto', padding: '10px 24px' }}
              >
                Start discovering
              </button>
            </div>
          )}
          <div className="space-y-3">
            {accepted.map((c) => {
              const name = c.recipient.profile?.displayName ?? c.sender.profile?.displayName ?? 'User';
              return (
                <div key={c.id} className="card card-hover p-4 flex items-center gap-4">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center font-semibold shrink-0"
                    style={{ background: 'var(--brand-light)', color: 'var(--brand)' }}
                  >
                    {name.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm" style={{ color: 'var(--text)' }}>{name}</p>
                    <p className="text-xs" style={{ color: 'var(--text-faint)' }}>Connected</p>
                  </div>
                  <button
                    onClick={() => navigate(`/messages/${c.id}`)}
                    className="btn-primary"
                    style={{ width: 'auto', padding: '8px 18px' }}
                  >
                    Message
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
