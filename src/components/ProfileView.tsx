import React, { useState } from 'react';
import { CheckCircle2, Save, UserCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { UserProfile } from '../types/shieldly';

export function ProfileView({
  user,
  onUserUpdated,
}: {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
}) {
  const [preferredName, setPreferredName] = useState(user.preferredName);
  const [ageGroup, setAgeGroup] = useState(user.ageGroup);
  const [userCategory, setUserCategory] = useState(user.userCategory);
  const [country, setCountry] = useState(user.country);
  const [preferredLanguage, setPreferredLanguage] = useState(user.preferredLanguage);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          preferredName,
          ageGroup,
          userCategory,
          country,
          preferredLanguage,
        }),
      });
      onUserUpdated(res.user);
      setSavedMsg('Profile preferences updated.');
    } finally {
      setSaving(false);
    }
  };

  const isMinorPreview = ageGroup === 'Under 13' || ageGroup === '13-17';

  return (
    <div className="mx-auto max-w-2xl rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <UserCheck className="h-6 w-6 text-cyan-400" />
        <div>
          <h1 className="font-display text-xl font-bold text-white">Account & Safety Preferences</h1>
          <p className="text-xs text-slate-400">
            Account email: {user.email} · Role: {user.role}
          </p>
        </div>
      </div>

      {savedMsg && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="mt-6 space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Preferred Name</label>
          <input
            type="text"
            required
            value={preferredName}
            onChange={(e) => setPreferredName(e.target.value)}
            className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
          />
        </div>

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

        <div className="rounded-lg border border-[#1E2D4A] bg-[#060A13] p-3 text-xs text-slate-300">
          Safety Mode:{' '}
          <strong className="text-cyan-400">
            {isMinorPreview ? 'Youth & Student Mode (Under 18)' : 'Adult & Professional Mode'}
          </strong>
        </div>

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

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </form>
    </div>
  );
}
