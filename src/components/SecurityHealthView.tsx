import React, { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { SecurityHealthReport } from '../types/shieldly';
import { RiskGauge } from './RiskGauge';
import { formatUtcTimestamp, severityTextClass } from './ShieldLogo';

const QUESTIONS: Array<{ key: string; label: string; help: string }> = [
  {
    key: 'mfaEnabled',
    label: 'Do you use Multifactor Authentication (MFA / 2FA) on primary email and financial accounts?',
    help: 'App-based authenticators or hardware keys offer stronger protection than SMS alone.',
  },
  {
    key: 'uniquePasswords',
    label: 'Do you use unique passwords or a password manager across important accounts?',
    help: 'Reusing passwords lets a single data breach compromise multiple accounts.',
  },
  {
    key: 'softwareUpdates',
    label: 'Are automatic OS and browser security updates enabled on your devices?',
    help: 'Updates patch known vulnerabilities before attackers can exploit them.',
  },
  {
    key: 'recoveryConfigured',
    label: 'Are your account recovery emails, phone numbers, and backup codes up to date?',
    help: 'Verified recovery options help you regain access quickly after an incident.',
  },
  {
    key: 'phishingVerification',
    label: 'Do you independently verify urgent payment or login requests before clicking links?',
    help: 'Checking via official apps or known phone numbers stops most social engineering.',
  },
  {
    key: 'privacySettings',
    label: 'Have you reviewed social media privacy settings and third-party app permissions recently?',
    help: 'Limiting public contact info and unused OAuth apps reduces impersonation risk.',
  },
];

export function SecurityHealthView({ onDataChanged }: { onDataChanged: () => void }) {
  const [current, setCurrent] = useState<SecurityHealthReport | null>(null);
  const [history, setHistory] = useState<SecurityHealthReport[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({
    mfaEnabled: 'unknown',
    uniquePasswords: 'unknown',
    softwareUpdates: 'unknown',
    recoveryConfigured: 'unknown',
    phishingVerification: 'unknown',
    privacySettings: 'unknown',
  });
  const [saving, setSaving] = useState(false);

  const loadHealth = async () => {
    try {
      const res = await apiRequest<{ current: SecurityHealthReport; history: SecurityHealthReport[] }>(
        '/api/security-health'
      );
      setCurrent(res.current);
      setHistory(res.history);
      if (res.current?.answers) {
        setAnswers((prev) => ({ ...prev, ...res.current.answers }));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadHealth();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ assessment: SecurityHealthReport }>('/api/security-health', {
        method: 'POST',
        body: JSON.stringify({ answers }),
      });
      setCurrent(res.assessment);
      await loadHealth();
      onDataChanged();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 lg:col-span-4 flex flex-col items-center justify-center">
          <h1 className="font-display text-lg font-bold text-white mb-4">Security Health Score</h1>
          <RiskGauge
            score={current?.overallScore ?? 0}
            mode="health"
            sublabel="Measures your protective habits — separate from incident risk"
            size="lg"
          />
          {current?.createdAt && (
            <p className="mt-4 text-xs text-slate-400 tabular-nums">
              Last assessed {formatUtcTimestamp(current.createdAt)}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 lg:col-span-8 space-y-5">
          <h2 className="font-display text-base font-semibold text-white">Category Posture Breakdown</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {current?.categoryScores.map((cat) => (
              <div key={cat.category} className="rounded-lg border border-[#1E2D4A] bg-[#060A13] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-white">{cat.category}</span>
                  <span className={`font-mono text-xs font-semibold tabular-nums ${severityTextClass(cat.status)}`}>
                    {cat.score !== null ? `${cat.score}%` : cat.status}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">Status: {cat.status}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 border-t border-[#1E2D4A] pt-4 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold text-emerald-400">Verified Strengths</h3>
              <ul className="mt-2 space-y-1 text-xs text-slate-300">
                {current && current.strengths.length > 0 ? (
                  current.strengths.map((s, i) => <li key={i}>• {s}</li>)
                ) : (
                  <li className="text-slate-500">Complete the assessment below to identify strengths.</li>
                )}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-amber-400">Weaknesses & Unknown Gaps</h3>
              <ul className="mt-2 space-y-1 text-xs text-slate-300">
                {current?.weaknesses.map((w, i) => (
                  <li key={i}>• {w}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Assessment Form */}
      <form onSubmit={handleSave} className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Security Habits Self-Assessment</h2>
            <p className="text-xs text-slate-400">
              Leave items as "Unknown" if you are unsure — SHIELDLY never assumes you are protected without evidence.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4" />
            {saving ? 'Recalculating...' : 'Save & Recalculate Score'}
          </button>
        </div>

        <div className="divide-y divide-[#1E2D4A]">
          {QUESTIONS.map((q) => (
            <div key={q.key} className="py-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="max-w-xl">
                <p className="text-sm font-medium text-white">{q.label}</p>
                <p className="mt-0.5 text-xs text-slate-400">{q.help}</p>
              </div>
              <div className="flex gap-1.5 shrink-0">
                {[
                  { value: 'yes', label: 'Yes' },
                  { value: 'partial', label: 'Partial' },
                  { value: 'no', label: 'No' },
                  { value: 'unknown', label: 'Unknown' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.key]: opt.value }))}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      answers[q.key] === opt.value
                        ? 'border-blue-500 bg-blue-600 text-white'
                        : 'border-[#1E2D4A] bg-[#060A13] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </form>

      {current && current.recommendations.length > 0 && (
        <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
          <h2 className="font-display text-base font-semibold text-white mb-3">
            Personalized Improvement Recommendations
          </h2>
          <ul className="space-y-2 text-xs text-slate-300">
            {current.recommendations.map((rec, i) => (
              <li key={i} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-cyan-400 shrink-0" />
                <span>{rec}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {history.length > 1 && (
        <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
          <h2 className="font-display text-base font-semibold text-white mb-3">Assessment History</h2>
          <div className="divide-y divide-[#1E2D4A]">
            {history.map((h) => (
              <div key={h.id} className="flex items-center justify-between py-2.5 text-xs">
                <span className="text-slate-300 tabular-nums">{formatUtcTimestamp(h.createdAt)}</span>
                <span className="font-mono font-semibold text-cyan-400 tabular-nums">{h.overallScore}/100</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
