import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { profileApi } from '../lib/profileApi';

type Step = 'basics' | 'lifestyle' | 'schedule' | 'budget' | 'location';

export default function OnboardingPage() {
  const [step, setStep] = useState<Step>('basics');
  const navigate = useNavigate();

  // ── Step 1: Basics ──────────────────────────────────────────────────────
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [occupationType, setOccupationType] = useState('professional');

  // ── Step 2: Budget ──────────────────────────────────────────────────────
  const [minBudget, setMinBudget] = useState(5000);
  const [maxBudget, setMaxBudget] = useState(15000);

  // ── Step 3: Location ────────────────────────────────────────────────────
  const [cityId, setCityId] = useState('bengaluru');
  const [areaId, setAreaId] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleBasics() {
    setLoading(true);
    setError('');
    try {
      await profileApi.updateProfile({ displayName, bio, occupationType });
      setStep('lifestyle');
    } catch {
      setError('Failed to save. Please try again.');
    }
    setLoading(false);
  }

  async function handleBudget() {
    setLoading(true);
    setError('');
    try {
      await profileApi.updateBudget({ minBudget, maxBudget, currency: 'INR', period: 'monthly' });
      setStep('location');
    } catch {
      setError('Failed to save. Please try again.');
    }
    setLoading(false);
  }

  async function handleLocation() {
    setLoading(true);
    setError('');
    try {
      await profileApi.updateLocation([{ cityId, areaId, preferenceLevel: 1 }]);
      navigate('/discover');
    } catch {
      setError('Failed to save. Please try again.');
    }
    setLoading(false);
  }

  const steps: Step[] = ['basics', 'lifestyle', 'schedule', 'budget', 'location'];
  const stepIdx = steps.indexOf(step) + 1;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg bg-white rounded-lg border border-gray-200 p-8 shadow-sm">
        {/* Progress */}
        <div className="flex items-center gap-2 mb-6">
          {steps.map((s, i) => (
            <div
              key={s}
              className={`flex-1 h-1.5 rounded ${i < stepIdx ? 'bg-blue-500' : 'bg-gray-200'}`}
            />
          ))}
        </div>
        <p className="text-xs text-gray-400 mb-4">Step {stepIdx} of {steps.length}</p>

        {/* ── Step: basics ── */}
        {step === 'basics' && (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-1">Your profile</h2>
            <p className="text-sm text-gray-500 mb-6">Tell potential roommates a bit about yourself.</p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Display name</label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="How you'd like to appear"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Short bio</label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={3}
                  maxLength={500}
                  className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Working professional, early riser, love cooking…"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Occupation</label>
                <select
                  value={occupationType}
                  onChange={(e) => setOccupationType(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="student">Student</option>
                  <option value="intern">Intern / Trainee</option>
                  <option value="professional">Working professional</option>
                  <option value="freelancer">Freelancer / Remote</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>
            {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
            <button
              onClick={handleBasics}
              disabled={loading || !displayName.trim()}
              className="mt-6 w-full bg-blue-600 text-white rounded px-4 py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Saving…' : 'Continue'}
            </button>
          </div>
        )}

        {/* ── Step: lifestyle ── */}
        {step === 'lifestyle' && (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-1">Lifestyle preferences</h2>
            <p className="text-sm text-gray-500 mb-6">These power your compatibility score. Skip anything you're flexible about.</p>
            <p className="text-sm text-blue-600 mb-4">(Full lifestyle form coming — for now click Continue to proceed)</p>
            {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
            <button
              onClick={() => setStep('schedule')}
              className="mt-2 w-full bg-blue-600 text-white rounded px-4 py-2 text-sm font-medium hover:bg-blue-700"
            >
              Continue
            </button>
          </div>
        )}

        {/* ── Step: schedule ── */}
        {step === 'schedule' && (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-1">Your schedule</h2>
            <p className="text-sm text-gray-500 mb-6">Approximate sleep, work and quiet hours help match routines.</p>
            <p className="text-sm text-blue-600 mb-4">(Schedule builder coming — for now click Continue)</p>
            <button
              onClick={() => setStep('budget')}
              className="mt-2 w-full bg-blue-600 text-white rounded px-4 py-2 text-sm font-medium hover:bg-blue-700"
            >
              Continue
            </button>
          </div>
        )}

        {/* ── Step: budget ── */}
        {step === 'budget' && (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-1">Monthly budget</h2>
            <p className="text-sm text-gray-500 mb-6">Your rent budget range (₹/month).</p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Minimum ₹</label>
                <input
                  type="number"
                  min={0}
                  value={minBudget}
                  onChange={(e) => setMinBudget(Number(e.target.value))}
                  className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Maximum ₹</label>
                <input
                  type="number"
                  min={0}
                  value={maxBudget}
                  onChange={(e) => setMaxBudget(Number(e.target.value))}
                  className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
            <button
              onClick={handleBudget}
              disabled={loading || maxBudget < minBudget}
              className="mt-6 w-full bg-blue-600 text-white rounded px-4 py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Saving…' : 'Continue'}
            </button>
          </div>
        )}

        {/* ── Step: location ── */}
        {step === 'location' && (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-1">Target area</h2>
            <p className="text-sm text-gray-500 mb-6">Select the broad area(s) you'd like to live in. We never use GPS or home address.</p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
                <select
                  value={cityId}
                  onChange={(e) => setCityId(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="bengaluru">Bengaluru</option>
                  <option value="mumbai">Mumbai</option>
                  <option value="delhi">Delhi / NCR</option>
                  <option value="hyderabad">Hyderabad</option>
                  <option value="pune">Pune</option>
                  <option value="chennai">Chennai</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Preferred area</label>
                <input
                  value={areaId}
                  onChange={(e) => setAreaId(e.target.value)}
                  placeholder="e.g. koramangala, hsr-layout"
                  className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
            <button
              onClick={handleLocation}
              disabled={loading || !areaId.trim()}
              className="mt-6 w-full bg-blue-600 text-white rounded px-4 py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Saving…' : 'Find my matches'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
