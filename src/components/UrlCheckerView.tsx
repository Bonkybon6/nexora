import React, { useEffect, useState } from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2, HelpCircle, Link2, Search } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { UrlScanResult } from '../types/shieldly';
import { RiskGauge } from './RiskGauge';
import { formatUtcTimestamp, severityTextClass } from './ShieldLogo';

interface UrlCheckerViewProps {
  initialUrl?: string;
}

export function UrlCheckerView({ initialUrl = '' }: UrlCheckerViewProps) {
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [currentScan, setCurrentScan] = useState<UrlScanResult | null>(null);
  const [history, setHistory] = useState<UrlScanResult[]>([]);

  const loadHistory = async () => {
    try {
      const res = await apiRequest<{ scans: UrlScanResult[] }>('/api/url-scans');
      setHistory(res.scans);
      if (!currentScan && res.scans.length > 0 && !initialUrl) {
        setCurrentScan(res.scans[0]);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  useEffect(() => {
    if (initialUrl) {
      setUrlInput(initialUrl);
    }
  }, [initialUrl]);

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ scan: UrlScanResult }>('/api/url-check', {
        method: 'POST',
        body: JSON.stringify({ url: urlInput }),
      });
      setCurrentScan(res.scan);
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'URL analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const renderProviderIcon = (status: string) => {
    if (status === 'checked') return <CheckCircle2 className="h-4 w-4 text-cyan-400 shrink-0" />;
    if (status === 'error') return <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />;
    return <HelpCircle className="h-4 w-4 text-slate-500 shrink-0" />;
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
        <h1 className="font-display text-2xl font-bold text-white">Advanced URL Link Checker</h1>
        <p className="mt-1 text-sm text-slate-300">
          Inspect suspicious links safely without visiting them. Combines structural & homograph inspection, DNS/TLS
          verification, threat-intelligence lookups, and AI contextual reasoning.
        </p>

        <form onSubmit={handleScan} className="mt-5 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Link2 className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              required
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste URL to inspect (e.g., https://example.com or suspicious link)"
              className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] pl-10 pr-4 py-2.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Search className="h-4 w-4" />
            {loading ? 'Inspecting URL...' : 'Analyze URL'}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span>Quick test URLs:</span>
          {[
            'https://example.com',
            'https://www.google.com',
            'http://paypa1-secure-verify.tk/account/login',
          ].map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => setUrlInput(u)}
              className="rounded-md border border-[#1E2D4A] bg-[#060A13] px-2.5 py-1 font-mono text-[11px] text-slate-300 hover:border-blue-500 hover:text-white"
            >
              {u}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-300">
            <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {currentScan && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 lg:col-span-4 flex flex-col items-center justify-center">
            <RiskGauge
              score={currentScan.riskScore}
              label={currentScan.classification}
              sublabel={`Confidence: ${currentScan.confidence}% · Scanned ${formatUtcTimestamp(currentScan.scannedAt)}`}
              size="lg"
            />
            <p className="mt-4 font-mono text-xs text-slate-300 break-all text-center">
              {currentScan.normalizedUrl}
            </p>
            <p className="mt-1 text-xs text-slate-400">Domain: {currentScan.domain}</p>
          </div>

          <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 lg:col-span-8 space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-white">Reputation & Contextual Assessment</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-200">{currentScan.reputationSummary}</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">{currentScan.analysisDetails}</p>
            </div>

            {currentScan.warningSigns.length > 0 && (
              <div className="border-t border-[#1E2D4A] pt-4">
                <h3 className="text-xs font-semibold text-amber-400">Detected Warning Signs</h3>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-300">
                  {currentScan.warningSigns.map((w, idx) => (
                    <li key={idx}>• {w}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Verification Sources */}
            <div className="border-t border-[#1E2D4A] pt-4">
              <h3 className="text-xs font-semibold text-slate-400 mb-2.5">Checks & Threat-Intelligence Sources</h3>
              <div className="space-y-2">
                {currentScan.checksPerformed.structural && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-[#1E2D4A] bg-[#060A13] p-3 text-xs">
                    <CheckCircle2 className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-white">
                        TLS & Structural Inspection ({currentScan.checksPerformed.structural.tlsCheck.status})
                      </p>
                      <p className="text-slate-400 mt-0.5">{currentScan.checksPerformed.structural.tlsCheck.details}</p>
                    </div>
                  </div>
                )}

                {currentScan.checksPerformed.providers?.map((p) => (
                  <div
                    key={p.provider}
                    className="flex items-start gap-2.5 rounded-lg border border-[#1E2D4A] bg-[#060A13] p-3 text-xs"
                  >
                    {renderProviderIcon(p.status)}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-white">{p.provider}</span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {p.status} · {p.verdict}
                        </span>
                      </div>
                      <p className="text-slate-400 mt-0.5">{p.details}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {currentScan.precautions.length > 0 && (
              <div className="border-t border-[#1E2D4A] pt-4">
                <h3 className="text-xs font-semibold text-slate-300">Recommended Precautions</h3>
                <ul className="mt-2 space-y-1 text-xs text-slate-300">
                  {currentScan.precautions.map((p, i) => (
                    <li key={i}>• {p}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Scan History */}
      {history.length > 0 && (
        <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
          <h2 className="font-display text-base font-semibold text-white mb-4">Recent URL Scans</h2>
          <div className="divide-y divide-[#1E2D4A]">
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setCurrentScan(item)}
                className="flex w-full items-center justify-between gap-4 py-3 text-left hover:bg-[#131E36]/60 px-2 -mx-2 rounded-lg transition-colors"
              >
                <div className="min-w-0">
                  <p className="font-mono text-xs text-white truncate">{item.normalizedUrl}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                    {formatUtcTimestamp(item.scannedAt)} · Confidence {item.confidence}%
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
