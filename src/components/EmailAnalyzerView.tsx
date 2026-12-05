import React, { useEffect, useState } from 'react';
import { AlertTriangle, Link2, MailWarning, Send } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { EmailAnalysisResult } from '../types/shieldly';
import { RiskGauge } from './RiskGauge';
import { formatUtcTimestamp, severityTextClass } from './ShieldLogo';

interface EmailAnalyzerViewProps {
  onInspectUrl: (url: string) => void;
}

export function EmailAnalyzerView({ onInspectUrl }: EmailAnalyzerViewProps) {
  const [channel, setChannel] = useState('Email');
  const [sender, setSender] = useState('');
  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<EmailAnalysisResult | null>(null);
  const [history, setHistory] = useState<EmailAnalysisResult[]>([]);

  const loadHistory = async () => {
    try {
      const res = await apiRequest<{ analyses: EmailAnalysisResult[] }>('/api/email-analyses');
      setHistory(res.analyses);
      if (!result && res.analyses.length > 0) {
        setResult(res.analyses[0]);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ analysis: EmailAnalysisResult }>('/api/email-check', {
        method: 'POST',
        body: JSON.stringify({ channel, sender, subject, content }),
      });
      setResult(res.analysis);
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Message analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-white">AI Email & Message Analyzer</h1>
            <p className="mt-1 text-sm text-slate-300">
              Paste suspicious emails, SMS alerts, WhatsApp texts, or delivery notifications to inspect social
              engineering tactics and embedded links.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setChannel('Email');
              setSender('security-alert@paypa1-support-notice.com');
              setSubject('URGENT: Account Suspended — Confirm Identity Within 12 Hours');
              setContent(
                'Dear Customer, We noticed an unauthorized login on your account. To prevent permanent closure and frozen funds, please verify your password and 6-digit SMS code immediately at https://paypa1-secure-verify.tk/confirm .'
              );
            }}
            className="rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-blue-500 hover:text-white"
          >
            Load Sample Phishing Email
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleAnalyze} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Channel</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="Email">Email</option>
                <option value="SMS">SMS</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Social Media DM">Social Media DM</option>
                <option value="Banking Alert">Banking Alert</option>
                <option value="Delivery Notification">Delivery Notification</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Sender (optional)</label>
              <input
                type="text"
                value={sender}
                onChange={(e) => setSender(e.target.value)}
                placeholder="sender@domain.com or phone number"
                className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Subject (optional)</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Email subject line"
                className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Message Content</label>
            <textarea
              required
              minLength={10}
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Paste the full message text here (remove any of your own personal passwords or OTPs before pasting)..."
              className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] p-3 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition-colors"
          >
            <Send className="h-4 w-4" />
            {loading ? 'Analyzing Message...' : 'Analyze Message'}
          </button>
        </form>
      </div>

      {result && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 lg:col-span-4 flex flex-col items-center justify-center">
            <RiskGauge
              score={result.riskScore}
              label={result.classification}
              sublabel={`Confidence: ${result.confidence}% · ${result.channel}`}
              size="lg"
            />
          </div>

          <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 lg:col-span-8 space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-white">Analysis Summary</h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-200">{result.summary}</p>
            </div>

            {result.suspiciousPhrases.length > 0 && (
              <div className="border-t border-[#1E2D4A] pt-4">
                <h3 className="text-xs font-semibold text-amber-400">Suspicious Phrases Flagged</h3>
                <ul className="mt-2 space-y-1 font-mono text-xs text-amber-200">
                  {result.suspiciousPhrases.map((p, i) => (
                    <li key={i}>"{p}"</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid gap-4 border-t border-[#1E2D4A] pt-4 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-300">Reasons for Concern</h3>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-300">
                  {result.reasons.map((r, i) => (
                    <li key={i}>• {r}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-300">Recommended Precautions</h3>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-300">
                  {result.precautions.map((p, i) => (
                    <li key={i}>• {p}</li>
                  ))}
                </ul>
              </div>
            </div>

            {result.extractedUrls.length > 0 && (
              <div className="border-t border-[#1E2D4A] pt-4">
                <h3 className="text-xs font-semibold text-slate-300 mb-2">Extracted Links (Do Not Open Directly)</h3>
                <div className="space-y-2">
                  {result.extractedUrls.map((u, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2"
                    >
                      <span className="font-mono text-xs text-slate-300 break-all">{u}</span>
                      <button
                        type="button"
                        onClick={() => onInspectUrl(u)}
                        className="inline-flex items-center gap-1 rounded-md bg-blue-600/20 px-2.5 py-1 text-xs font-medium text-blue-300 hover:bg-blue-600/30 whitespace-nowrap"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        Inspect in URL Checker
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {history.length > 0 && (
        <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
          <h2 className="font-display text-base font-semibold text-white mb-4">Recent Message Analyses</h2>
          <div className="divide-y divide-[#1E2D4A]">
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setResult(item)}
                className="flex w-full items-center justify-between gap-4 py-3 text-left hover:bg-[#131E36]/60 px-2 -mx-2 rounded-lg transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">
                    <MailWarning className="inline h-3.5 w-3.5 mr-1.5 text-amber-400" />
                    {item.subject || item.contentExcerpt}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                    {item.channel} · {formatUtcTimestamp(item.analyzedAt)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className={`text-xs font-semibold ${severityTextClass(item.classification)}`}>
                    {item.classification}
                  </p>
                  <p className="font-mono text-xs text-slate-400 tabular-nums">{item.riskScore}/100</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
