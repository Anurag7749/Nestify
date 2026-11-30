import { useState, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';

export default function GroupsPage() {
  const [name, setName] = useState('');
  const [areaId, setAreaId] = useState('');
  const [maxMembers, setMaxMembers] = useState(4);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  async function createGroup(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/groups', { name, areaId, maxMembers, currency: 'INR' });
      navigate(`/groups/${data.data.id}`);
    } catch {
      setError('Failed to create group. Please try again.');
    }
    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between">
        <span className="font-bold text-gray-900">Roommate Match</span>
        <button onClick={() => navigate('/discover')} className="text-sm text-blue-600 hover:underline">
          ← Discover
        </button>
      </nav>

      <div className="max-w-2xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Team up</h1>
        <p className="text-sm text-gray-500 mb-8">
          Create a group to find compatible roommates for a shared flat. Every member pair gets a compatibility score.
        </p>

        <div className="bg-white rounded-lg border border-gray-200 p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Create a new group</h2>
          <form onSubmit={createGroup} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Group name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="HSR Layout crew"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Target area</label>
              <input
                value={areaId}
                onChange={(e) => setAreaId(e.target.value)}
                className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="hsr-layout"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Max members (2–10)</label>
              <input
                type="number"
                min={2}
                max={10}
                value={maxMembers}
                onChange={(e) => setMaxMembers(Number(e.target.value))}
                className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={loading || !name.trim()}
              className="w-full bg-blue-600 text-white rounded px-4 py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Creating…' : 'Create group'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
