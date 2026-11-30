import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { connectionsApi } from '../lib/connectionsApi';

interface Connection {
  id: string;
  status: string;
  createdAt: string;
  expiresAt: string;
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
    setConnections((cs) =>
      cs.map((c) => (c.id === id ? { ...c, status: 'ACCEPTED' } : c)),
    );
  }

  async function decline(id: string) {
    await connectionsApi.decline(id);
    setConnections((cs) =>
      cs.map((c) => (c.id === id ? { ...c, status: 'DECLINED' } : c)),
    );
  }

  const pending = connections.filter((c) => c.status === 'PENDING');
  const accepted = connections.filter((c) => c.status === 'ACCEPTED');

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between">
        <span className="font-bold text-gray-900">Roommate Match</span>
        <button
          onClick={() => navigate('/discover')}
          className="text-sm text-blue-600 hover:underline"
        >
          ← Discover
        </button>
      </nav>

      <div className="max-w-2xl mx-auto px-4 py-8">
        {loading && <p className="text-sm text-gray-400">Loading…</p>}

        {/* Pending requests */}
        {pending.length > 0 && (
          <section className="mb-8">
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Requests ({pending.length})</h2>
            <div className="space-y-3">
              {pending.map((c) => (
                <div
                  key={c.id}
                  className="bg-white rounded-lg border border-gray-200 p-4 flex items-center justify-between"
                >
                  <span className="font-medium text-gray-900">
                    {c.sender.profile?.displayName ?? 'User'}
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => accept(c.id)}
                      className="bg-blue-600 text-white text-sm rounded px-3 py-1.5 hover:bg-blue-700"
                    >
                      Accept
                    </button>
                    <button
                      onClick={() => decline(c.id)}
                      className="border border-gray-300 text-sm rounded px-3 py-1.5 hover:bg-gray-50"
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
          <h2 className="text-lg font-semibold text-gray-900 mb-3">Connections ({accepted.length})</h2>
          {accepted.length === 0 && (
            <p className="text-sm text-gray-400">No connections yet. Discover and send requests!</p>
          )}
          <div className="space-y-3">
            {accepted.map((c) => (
              <div
                key={c.id}
                className="bg-white rounded-lg border border-gray-200 p-4 flex items-center justify-between"
              >
                <span className="font-medium text-gray-900">
                  {c.recipient.profile?.displayName ?? c.sender.profile?.displayName ?? 'User'}
                </span>
                <button
                  onClick={() => navigate(`/messages/${c.id}`)}
                  className="bg-blue-600 text-white text-sm rounded px-3 py-1.5 hover:bg-blue-700"
                >
                  Chat
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
