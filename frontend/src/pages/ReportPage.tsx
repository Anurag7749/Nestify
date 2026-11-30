import { useState, FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';

export default function ReportPage() {
  const [category, setCategory] = useState('harassment');
  const [details, setDetails] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const targetType = (searchParams.get('targetType') ?? 'USER') as 'USER' | 'MESSAGE' | 'GROUP';
  const targetId = searchParams.get('targetId') ?? '';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!targetId) return;
    setLoading(true);
    try {
      await api.post('/reports', { targetType, targetId, category, details });
      setSubmitted(true);
    } catch {
      // fail silently — don't reveal if target exists
      setSubmitted(true);
    }
    setLoading(false);
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-sm bg-white rounded-lg border border-gray-200 p-8 shadow-sm text-center">
          <h2 className="text-xl font-bold text-gray-900 mb-2">Report submitted</h2>
          <p className="text-sm text-gray-500">Thank you. Our moderation team will review this report.</p>
          <button
            onClick={() => navigate(-1)}
            className="mt-4 text-sm text-blue-600 hover:underline"
          >
            Go back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-white rounded-lg border border-gray-200 p-8 shadow-sm">
        <h1 className="text-xl font-bold text-gray-900 mb-1">Submit a report</h1>
        <p className="text-sm text-gray-500 mb-6">
          Help keep the community safe. Your report is confidential.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Reason</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="harassment">Harassment</option>
              <option value="spam">Spam</option>
              <option value="fake_profile">Fake profile</option>
              <option value="inappropriate">Inappropriate content</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Additional details <span className="text-gray-400 font-normal">(optional)</span>
            </label>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              rows={4}
              maxLength={1000}
              className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-red-600 text-white rounded px-4 py-2 text-sm font-medium hover:bg-red-700 disabled:opacity-50"
          >
            {loading ? 'Submitting…' : 'Submit report'}
          </button>
        </form>
        <button onClick={() => navigate(-1)} className="mt-3 w-full text-sm text-gray-400 hover:underline">
          Cancel
        </button>
      </div>
    </div>
  );
}
