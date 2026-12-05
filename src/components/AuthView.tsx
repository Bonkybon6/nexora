import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldAlert } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { UserProfile } from '../types/shieldly';
import { ShieldLogo } from './ShieldLogo';

interface AuthViewProps {
  initialMode: 'login' | 'register';
  onBack: () => void;
  onAuthenticated: (user: UserProfile) => void;
}

export function AuthView({ initialMode, onBack, onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [preferredName, setPreferredName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [ageGroup, setAgeGroup] = useState('18-24');
  const [userCategory, setUserCategory] = useState('Student');
  const [country, setCountry] = useState('United States');
  const [preferredLanguage, setPreferredLanguage] = useState('English');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            preferredName,
            email,
            password,
            ageGroup,
            userCategory,
            country,
            preferredLanguage,
          }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const isMinorSelected = ageGroup === 'Under 13' || ageGroup === '13-17';

  return (
    <div className="min-h-screen bg-[#060A13] px-4 py-10 flex flex-col items-center justify-center shieldly-grid-bg">
      <div className="w-full max-w-lg">
        <button
          type="button"
          onClick={onBack}
          className="mb-6 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to SHIELDLY overview
        </button>

        <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-7 sm:p-8">
          <div className="flex items-center gap-3">
            <ShieldLogo size={32} />
            <div>
              <h1 className="font-display text-xl font-bold text-white">
                {mode === 'login' ? 'Sign in to SHIELDLY' : 'Create your SHIELDLY account'}
              </h1>
              <p className="text-xs text-slate-400">Detect. Defend. Recover. Stay Shielded.</p>
            </div>
          </div>

          <div className="mt-6 flex rounded-lg border border-[#1E2D4A] bg-[#060A13] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 rounded-md py-2 text-sm font-medium transition-colors ${
                mode === 'login' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex-1 rounded-md py-2 text-sm font-medium transition-colors ${
                mode === 'register' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign Up
            </button>
          </div>

          {error && (
            <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Preferred Name</label>
                <input
                  type="text"
                  required
                  value={preferredName}
                  onChange={(e) => setPreferredName(e.target.value)}
                  placeholder="How should SHIELDLY address you?"
                  className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Password {mode === 'register' && <span className="text-slate-500">(minimum 8 characters)</span>}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3.5 py-2.5 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">Age Group</label>
                    <select
                      value={ageGroup}
                      onChange={(e) => setAgeGroup(e.target.value)}
                      className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                    >
                      <option value="Under 13">Under 13</option>
                      <option value="13-17">13–17</option>
                      <option value="18-24">18–24</option>
                      <option value="25-44">25–44</option>
                      <option value="45-64">45–64</option>
                      <option value="65+">65+</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">User Category</label>
                    <select
                      value={userCategory}
                      onChange={(e) => setUserCategory(e.target.value)}
                      className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                    >
                      <option value="Individual">Individual</option>
                      <option value="Student">Student</option>
                      <option value="Employee">Employee</option>
                      <option value="Educator">Educator / Coordinator</option>
                      <option value="Security Lead">IT / Security Team</option>
                    </select>
                  </div>
                </div>

                {isMinorSelected && (
                  <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-3 text-xs leading-relaxed text-cyan-200">
                    Youth Safety Mode will be enabled automatically: clear explanations, extra privacy safeguards, and
                    trusted-adult escalation support.
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">Country</label>
                    <input
                      type="text"
                      required
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">Preferred Language</label>
                    <select
                      value={preferredLanguage}
                      onChange={(e) => setPreferredLanguage(e.target.value)}
                      className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                    >
                      <option value="English">English</option>
                      <option value="Spanish">Spanish</option>
                      <option value="French">French</option>
                      <option value="German">German</option>
                      <option value="Hindi">Hindi</option>
                      <option value="Portuguese">Portuguese</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition-colors"
            >
              <Lock className="h-4 w-4" />
              {loading
                ? 'Authenticating...'
                : mode === 'login'
                  ? 'Sign In Securely'
                  : 'Create SHIELDLY Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
