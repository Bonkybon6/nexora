import React, { useEffect, useState } from 'react';
import { Lock, Shield } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { UserProfile } from '../types/shieldly';

interface AdminStatsPayload {
  stats: {
    totalUsers: number;
    totalIncidents: number;
    activeIncidents: number;
    resolvedIncidents: number;
    criticalIncidents: number;
    pendingTasks: number;
    totalTasks: number;
    avgResolutionHours: number | null;
    totalUrlScans: number;
    totalEmailScans: number;
  };
  categories: Array<{ category: string; count: number }>;
  severities: Array<{ severity: string; count: number }>;
}

export function AdminDashboardView({
  user,
  onUserUpdated,
}: {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
}) {
  const [bootstrapStatus, setBootstrapStatus] = useState<{
    isAdmin: boolean;
    envConfigured: boolean;
    claimed: boolean;
  } | null>(null);
  const [passcode, setPasscode] = useState('');
  const [claimError, setClaimError] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [stats, setStats] = useState<AdminStatsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAdminState = async () => {
    setLoading(true);
    try {
      const status = await apiRequest<{ isAdmin: boolean; envConfigured: boolean; claimed: boolean }>(
        '/api/admin/bootstrap-status'
      );
      setBootstrapStatus(status);
      if (status.isAdmin || user.role === 'admin') {
        const res = await apiRequest<AdminStatsPayload>('/api/admin/stats');
        setStats(res);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAdminState();
  }, [user.role]);

  const handleClaimOrVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError('');
    setClaiming(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/admin/claim', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setPasscode('');
      onUserUpdated(res.user);
      await loadAdminState();
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setClaiming(false);
    }
  };

  if (loading && !bootstrapStatus) {
    return <div className="h-64 animate-pulse rounded-xl border border-[#1E2D4A] bg-[#0D1526]" />;
  }

  if (user.role !== 'admin') {
    const needsFirstClaim = bootstrapStatus && !bootstrapStatus.envConfigured && !bootstrapStatus.claimed;
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-7">
        <div className="flex items-center gap-3">
          <Lock className="h-6 w-6 text-blue-400" />
          <div>
            <h1 className="font-display text-xl font-bold text-white">
              {needsFirstClaim ? 'Claim First-Run Administrator Access' : 'Administrator Verification'}
            </h1>
            <p className="text-xs text-slate-400">
              {needsFirstClaim
                ? 'Set an administrator passcode (minimum 8 characters) to activate organization-level analytics.'
                : 'Enter the administrator passcode to access aggregated organization telemetry.'}
            </p>
          </div>
        </div>

        {claimError && <p className="mt-4 text-xs text-red-400">{claimError}</p>}

        <form onSubmit={handleClaimOrVerify} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {needsFirstClaim ? 'Create Admin Passcode' : 'Admin Passcode'}
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={claiming}
            className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
          >
            {claiming ? 'Verifying...' : needsFirstClaim ? 'Claim Admin Access' : 'Verify Admin Passcode'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
        <div className="flex items-center gap-2.5">
          <Shield className="h-5 w-5 text-cyan-400" />
          <h1 className="font-display text-2xl font-bold text-white">Organization Security Overview</h1>
        </div>
        <p className="mt-1 text-sm text-slate-300">
          Aggregated incident metrics only. Individual users&apos; private incident descriptions and evidence files remain
          strictly isolated.
        </p>
      </div>

      {stats && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-5">
              <p className="text-xs text-slate-400">Total Incidents</p>
              <p className="mt-2 font-display text-2xl font-bold text-white tabular-nums">
                {stats.stats.totalIncidents}
              </p>
            </div>
            <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-5">
              <p className="text-xs text-slate-400">Active Incidents</p>
              <p className="mt-2 font-display text-2xl font-bold text-amber-400 tabular-nums">
                {stats.stats.activeIncidents}
              </p>
            </div>
            <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-5">
              <p className="text-xs text-slate-400">Resolved Incidents</p>
              <p className="mt-2 font-display text-2xl font-bold text-emerald-400 tabular-nums">
                {stats.stats.resolvedIncidents}
              </p>
            </div>
            <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-5">
              <p className="text-xs text-slate-400">Critical Incidents</p>
              <p className="mt-2 font-display text-2xl font-bold text-red-400 tabular-nums">
                {stats.stats.criticalIncidents}
              </p>
            </div>
            <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-5">
              <p className="text-xs text-slate-400">Pending Tasks</p>
              <p className="mt-2 font-display text-2xl font-bold text-white tabular-nums">
                {stats.stats.pendingTasks}
              </p>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
              <h2 className="font-display text-base font-semibold text-white mb-4">Incident Categories</h2>
              {stats.categories.length === 0 ? (
                <p className="text-xs text-slate-400">No incidents logged across the organization yet.</p>
              ) : (
                <div className="space-y-3">
                  {stats.categories.map((c) => (
                    <div key={c.category} className="flex items-center justify-between text-xs">
                      <span className="text-slate-200">{c.category}</span>
                      <span className="font-mono text-slate-400 tabular-nums">{c.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 space-y-3">
              <h2 className="font-display text-base font-semibold text-white">Operational Metrics</h2>
              <div className="flex justify-between text-xs border-b border-[#1E2D4A] pb-2">
                <span className="text-slate-400">Registered Accounts</span>
                <span className="font-mono text-white tabular-nums">{stats.stats.totalUsers}</span>
              </div>
              <div className="flex justify-between text-xs border-b border-[#1E2D4A] pb-2">
                <span className="text-slate-400">Average Time to Resolution</span>
                <span className="font-mono text-white tabular-nums">
                  {stats.stats.avgResolutionHours !== null ? `${stats.stats.avgResolutionHours} hrs` : 'No resolved cases yet'}
                </span>
              </div>
              <div className="flex justify-between text-xs border-b border-[#1E2D4A] pb-2">
                <span className="text-slate-400">URL Reputation Scans Run</span>
                <span className="font-mono text-white tabular-nums">{stats.stats.totalUrlScans}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Email / Message Scans Run</span>
                <span className="font-mono text-white tabular-nums">{stats.stats.totalEmailScans}</span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
