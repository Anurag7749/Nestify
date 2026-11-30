import { useState, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { Navbar } from '../components/Navbar';

export default function GroupsPage() {
  const [name, setName] = useState('');
  const [areaId, setAreaId] = useState('');
  const [maxMembers, setMaxMembers] = useState(4);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  async function createGroup(e: FormEvent) {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      const { data } = await api.post('/groups', { name, areaId, maxMembers, currency: 'INR' });
      navigate(`/groups/${data.data.id}`);
    } catch {
      setError('Failed to create group. Please try again.');
    }
    setLoading(false);
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <Navbar active="Groups" />

      <div className="max-w-2xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-xl font-bold" style={{ color: 'var(--text)' }}>Team up</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            Form a group and see everyone's compatibility with each other — before you start flat-hunting together.
          </p>
        </div>

        {/* How it works */}
        <div className="grid grid-cols-3 gap-3 mb-8">
          {[
            { n: '1', label: 'Create a group' },
            { n: '2', label: 'Invite friends' },
            { n: '3', label: 'See pair scores' },
          ].map((s) => (
            <div key={s.n} className="card p-4 text-center">
              <div
                className="w-8 h-8 rounded-xl mx-auto mb-2 flex items-center justify-center font-bold text-sm"
                style={{ background: 'var(--brand-light)', color: 'var(--brand)' }}
              >
                {s.n}
              </div>
              <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>{s.label}</p>
            </div>
          ))}
        </div>

        {/* Create form */}
        <div className="card p-6">
          <h2 className="font-semibold mb-5" style={{ color: 'var(--text)' }}>Create a new group</h2>
          <form onSubmit={createGroup} className="space-y-4">
            <div>
              <label className="label">Group name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} required
                className="input" placeholder="e.g. HSR Layout crew" />
            </div>
            <div>
              <label className="label">Target area <span className="font-normal" style={{ color: 'var(--text-faint)' }}>— optional</span></label>
              <input value={areaId} onChange={(e) => setAreaId(e.target.value)}
                className="input" placeholder="e.g. hsr-layout" />
            </div>
            <div>
              <label className="label">Max members</label>
              <div className="flex gap-2">
                {[2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMaxMembers(n)}
                    className="flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all border"
                    style={maxMembers === n
                      ? { background: 'var(--brand)', color: '#fff', borderColor: 'var(--brand)' }
                      : { background: 'var(--bg)', color: 'var(--text-muted)', borderColor: 'var(--border)' }
                    }
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            {error && <p className="text-sm text-red-500">{error}</p>}
            <button type="submit" disabled={loading || !name.trim()} className="btn-primary">
              {loading ? 'Creating…' : 'Create group'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
