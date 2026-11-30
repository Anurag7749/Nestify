import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { profileApi } from '../lib/profileApi';

type Step = 'basics' | 'lifestyle' | 'schedule' | 'budget' | 'location';

const STEPS: Step[] = ['basics', 'lifestyle', 'schedule', 'budget', 'location'];
const STEP_LABELS: Record<Step, string> = {
  basics: 'About you',
  lifestyle: 'Lifestyle',
  schedule: 'Schedule',
  budget: 'Budget',
  location: 'Location',
};

export default function OnboardingPage() {
  const [step, setStep] = useState<Step>('basics');
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [occupationType, setOccupationType] = useState('professional');
  const [minBudget, setMinBudget] = useState(5000);
  const [maxBudget, setMaxBudget] = useState(15000);
  const [cityId, setCityId] = useState('bengaluru');
  const [areaId, setAreaId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const stepIdx = STEPS.indexOf(step);

  async function handleBasics() {
    setLoading(true); setError('');
    try { await profileApi.updateProfile({ displayName, bio, occupationType }); setStep('lifestyle'); }
    catch { setError('Failed to save. Please try again.'); }
    setLoading(false);
  }

  async function handleBudget() {
    setLoading(true); setError('');
    try { await profileApi.updateBudget({ minBudget, maxBudget, currency: 'INR', period: 'monthly' }); setStep('location'); }
    catch { setError('Failed to save. Please try again.'); }
    setLoading(false);
  }

  async function handleLocation() {
    setLoading(true); setError('');
    try { await profileApi.updateLocation([{ cityId, areaId, preferenceLevel: 1 }]); navigate('/discover'); }
    catch { setError('Failed to save. Please try again.'); }
    setLoading(false);
  }

  return (
    <div className="min-h-screen flex" style={{ background: 'var(--bg)' }}>
      {/* Sidebar */}
      <div className="hidden lg:flex flex-col w-64 p-8 border-r" style={{ borderColor: 'var(--border)', background: '#fff' }}>
        <div className="flex items-center gap-2 mb-10">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'var(--brand)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <span className="font-bold text-base" style={{ color: 'var(--text)' }}>Nestify</span>
        </div>
        <p className="text-xs font-semibold uppercase tracking-wider mb-4" style={{ color: 'var(--text-faint)' }}>Setup</p>
        <div className="flex flex-col gap-1">
          {STEPS.map((s, i) => (
            <div
              key={s}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all"
              style={i <= stepIdx ? {} : { opacity: 0.4 }}
            >
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                style={i < stepIdx
                  ? { background: 'var(--brand)', color: '#fff' }
                  : i === stepIdx
                  ? { background: 'var(--brand-light)', color: 'var(--brand)', border: '2px solid var(--brand)' }
                  : { background: 'var(--bg)', color: 'var(--text-faint)', border: '2px solid var(--border)' }
                }
              >
                {i < stepIdx ? (
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                    <path d="M20 6L9 17l-5-5" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
                  </svg>
                ) : i + 1}
              </div>
              <span className="text-sm font-medium" style={{ color: i === stepIdx ? 'var(--brand)' : 'var(--text-muted)' }}>
                {STEP_LABELS[s]}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-md">
          {/* Mobile progress */}
          <div className="flex gap-1.5 mb-8 lg:hidden">
            {STEPS.map((_, i) => (
              <div
                key={i}
                className="flex-1 h-1 rounded-full transition-all duration-300"
                style={{ background: i <= stepIdx ? 'var(--brand)' : 'var(--border)' }}
              />
            ))}
          </div>

          {/* Step: basics */}
          {step === 'basics' && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--brand)' }}>Step 1 of 5</p>
              <h2 className="text-2xl font-bold mb-1" style={{ color: 'var(--text)' }}>Tell us about yourself</h2>
              <p className="text-sm mb-7" style={{ color: 'var(--text-muted)' }}>This is what potential roommates will see on your profile.</p>
              <div className="space-y-4">
                <div>
                  <label className="label">Display name</label>
                  <input value={displayName} onChange={(e) => setDisplayName(e.target.value)}
                    className="input" placeholder="e.g. Priya S." />
                </div>
                <div>
                  <label className="label">Short bio</label>
                  <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={3} maxLength={500}
                    className="input resize-none" placeholder="Early riser, working professional, love cooking on weekends…" />
                </div>
                <div>
                  <label className="label">I am a…</label>
                  <select value={occupationType} onChange={(e) => setOccupationType(e.target.value)} className="input">
                    <option value="student">Student</option>
                    <option value="intern">Intern / Trainee</option>
                    <option value="professional">Working professional</option>
                    <option value="freelancer">Freelancer / Remote worker</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
              <button onClick={handleBasics} disabled={loading || !displayName.trim()} className="btn-primary mt-6">
                {loading ? 'Saving…' : 'Continue →'}
              </button>
            </div>
          )}

          {/* Step: lifestyle */}
          {step === 'lifestyle' && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--brand)' }}>Step 2 of 5</p>
              <h2 className="text-2xl font-bold mb-1" style={{ color: 'var(--text)' }}>Your lifestyle</h2>
              <p className="text-sm mb-7" style={{ color: 'var(--text-muted)' }}>These preferences power your compatibility score. Be honest!</p>
              <div className="card p-5 mb-5" style={{ background: 'var(--brand-light)', borderColor: 'transparent' }}>
                <p className="text-sm font-medium" style={{ color: 'var(--brand)' }}>Full lifestyle preferences are set up after onboarding. Tap Continue to proceed.</p>
              </div>
              <button onClick={() => setStep('schedule')} className="btn-primary">Continue →</button>
            </div>
          )}

          {/* Step: schedule */}
          {step === 'schedule' && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--brand)' }}>Step 3 of 5</p>
              <h2 className="text-2xl font-bold mb-1" style={{ color: 'var(--text)' }}>Your daily schedule</h2>
              <p className="text-sm mb-7" style={{ color: 'var(--text-muted)' }}>Approximate sleep and work hours help us match routines.</p>
              <div className="card p-5 mb-5" style={{ background: 'var(--brand-light)', borderColor: 'transparent' }}>
                <p className="text-sm font-medium" style={{ color: 'var(--brand)' }}>Schedule blocks can be added from your profile after setup.</p>
              </div>
              <button onClick={() => setStep('budget')} className="btn-primary">Continue →</button>
            </div>
          )}

          {/* Step: budget */}
          {step === 'budget' && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--brand)' }}>Step 4 of 5</p>
              <h2 className="text-2xl font-bold mb-1" style={{ color: 'var(--text)' }}>Monthly rent budget</h2>
              <p className="text-sm mb-7" style={{ color: 'var(--text-muted)' }}>Set your comfortable range for monthly rent (₹).</p>
              <div className="space-y-4">
                <div>
                  <label className="label">Minimum ₹ / month</label>
                  <input type="number" min={0} value={minBudget}
                    onChange={(e) => setMinBudget(Number(e.target.value))} className="input" />
                </div>
                <div>
                  <label className="label">Maximum ₹ / month</label>
                  <input type="number" min={0} value={maxBudget}
                    onChange={(e) => setMaxBudget(Number(e.target.value))} className="input" />
                </div>
                {maxBudget < minBudget && (
                  <p className="text-sm text-red-500">Maximum must be ≥ minimum</p>
                )}
              </div>
              {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
              <button onClick={handleBudget} disabled={loading || maxBudget < minBudget} className="btn-primary mt-6">
                {loading ? 'Saving…' : 'Continue →'}
              </button>
            </div>
          )}

          {/* Step: location */}
          {step === 'location' && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--brand)' }}>Step 5 of 5</p>
              <h2 className="text-2xl font-bold mb-1" style={{ color: 'var(--text)' }}>Where do you want to live?</h2>
              <p className="text-sm mb-7" style={{ color: 'var(--text-muted)' }}>Broad area only — we never use GPS or home address.</p>
              <div className="space-y-4">
                <div>
                  <label className="label">City</label>
                  <select value={cityId} onChange={(e) => setCityId(e.target.value)} className="input">
                    <option value="bengaluru">Bengaluru</option>
                    <option value="mumbai">Mumbai</option>
                    <option value="delhi">Delhi / NCR</option>
                    <option value="hyderabad">Hyderabad</option>
                    <option value="pune">Pune</option>
                    <option value="chennai">Chennai</option>
                  </select>
                </div>
                <div>
                  <label className="label">Preferred neighbourhood</label>
                  <input value={areaId} onChange={(e) => setAreaId(e.target.value)}
                    placeholder="e.g. Koramangala, HSR Layout" className="input" />
                </div>
              </div>
              {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
              <button onClick={handleLocation} disabled={loading || !areaId.trim()} className="btn-primary mt-6">
                {loading ? 'Saving…' : '🎉 Find my matches'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
