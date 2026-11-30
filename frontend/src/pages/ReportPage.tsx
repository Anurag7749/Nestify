import { useState, FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';

const CATEGORIES = [
  { value: 'harassment', label: 'Harassment or bullying', icon: '⚠️' },
  { value: 'spam', label: 'Spam or fake account', icon: '🚫' },
  { value: 'fake_profile', label: 'Fake or misleading profile', icon: '🎭' },
  { value: 'inappropriate', label: 'Inappropriate content', icon: '🔞' },
  { value: 'other', label: 'Other', icon: '📋' },
];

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
    await api.post('/reports', { targetType, targetId, category, details }).catch(() => {});
    setLoading(false);
    setSubmitted(true);
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={{ background: 'var(--bg)' }}>
        <div className="w-full max-w-sm text-center">
          <div className="w-16 h-16 rounded-2xl mx-auto mb-6 flex items-center justify-center bg-emerald-50">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
              <path d="M20 6L9 17l-5-5" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <h2 className="text-2xl font-bold mb-2" style={{ color: 'var(--text)' }}>Report submitted</h2>
          <p className="text-sm mb-8 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Thank you. Our moderation team will review this report and take appropriate action.
          </p>
          <button onClick={() => navigate(-1)} className="btn-primary">Go back</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-10" style={{ background: 'var(--bg)' }}>
      <div className="w-full max-w-sm">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-sm mb-8 transition-colors"
          style={{ color: 'var(--text-muted)' }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path d="M19 12H5M5 12l7 7M5 12l7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Back
        </button>

        <h1 className="text-2xl font-bold mb-1" style={{ color: 'var(--text)' }}>Submit a report</h1>
        <p className="text-sm mb-7" style={{ color: 'var(--text-muted)' }}>
          Help keep Nestify safe. All reports are confidential.
        </p>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="label">What's the issue?</label>
            <div className="space-y-2">
              {CATEGORIES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCategory(c.value)}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-left transition-all border"
                  style={category === c.value
                    ? { background: 'var(--brand-light)', borderColor: 'var(--brand)', color: 'var(--brand)' }
                    : { background: '#fff', borderColor: 'var(--border)', color: 'var(--text)' }
                  }
                >
                  <span>{c.icon}</span>
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label">
              Additional details <span className="font-normal" style={{ color: 'var(--text-faint)' }}>— optional</span>
            </label>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              rows={4}
              maxLength={1000}
              placeholder="Describe what happened…"
              className="input resize-none"
            />
          </div>

          <button type="submit" disabled={loading} className="btn-primary" style={{ background: '#ef4444' }}
            onMouseEnter={e => !loading && (e.currentTarget.style.background = '#dc2626')}
            onMouseLeave={e => !loading && (e.currentTarget.style.background = '#ef4444')}
          >
            {loading ? 'Submitting…' : 'Submit report'}
          </button>
        </form>
      </div>
    </div>
  );
}
