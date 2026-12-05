import React, { useEffect, useState } from 'react';
import { Clock, History } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { IncidentRecord, TimelineEvent } from '../types/shieldly';
import { formatUtcTimestamp } from './ShieldLogo';

interface AuditLogEntry {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export function TimelineView() {
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [incidentFilter, setIncidentFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const loadData = async (incId = incidentFilter, cat = categoryFilter) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (incId) params.set('incidentId', incId);
      if (cat) params.set('category', cat);
      const [tlRes, incRes] = await Promise.all([
        apiRequest<{ events: TimelineEvent[]; auditLogs: AuditLogEntry[] }>(`/api/timeline?${params.toString()}`),
        apiRequest<{ incidents: IncidentRecord[] }>('/api/incidents'),
      ]);
      setEvents(tlRes.events);
      setAuditLogs(tlRes.auditLogs);
      setIncidents(incRes.incidents);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData('', '');
  }, []);

  const categories = [
    'Incident Created',
    'AI Analysis & Risk',
    'Checklist Created',
    'Checklist Update',
    'Note Added',
    'Evidence Uploaded',
    'Status Change',
    'Incident Closure',
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold text-white">Incident Timeline & Audit History</h1>
            <p className="mt-1 text-sm text-slate-300">
              Immutable chronological record of every report, AI assessment, completed checklist action, and evidence
              upload.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter by incident"
              value={incidentFilter}
              onChange={(e) => {
                setIncidentFilter(e.target.value);
                void loadData(e.target.value, categoryFilter);
              }}
              className="rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Incidents</option>
              {incidents.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.title}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by event category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                void loadData(incidentFilter, e.target.value);
              }}
              className="rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Event Types</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 lg:col-span-7">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="h-4 w-4 text-cyan-400" />
            <h2 className="font-display text-base font-semibold text-white">Timeline Events</h2>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-lg bg-[#060A13]" />
              ))}
            </div>
          ) : events.length === 0 ? (
            <p className="text-sm text-slate-400">No timeline events match the current filter.</p>
          ) : (
            <div className="divide-y divide-[#1E2D4A]">
              {events.map((ev) => (
                <div key={ev.id} className="py-3.5 first:pt-0 last:pb-0">
                  <p className="text-sm font-medium text-white">{ev.description}</p>
                  <p className="mt-1 text-xs text-slate-400 tabular-nums">
                    {ev.incidentTitle} · {ev.category} · {ev.actorName} · {formatUtcTimestamp(ev.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 lg:col-span-5">
          <div className="flex items-center gap-2 mb-4">
            <History className="h-4 w-4 text-blue-400" />
            <h2 className="font-display text-base font-semibold text-white">Account Audit Log</h2>
          </div>
          <div className="divide-y divide-[#1E2D4A] max-h-[520px] overflow-y-auto pr-1">
            {auditLogs.map((a) => (
              <div key={a.id} className="py-3 first:pt-0 last:pb-0">
                <p className="font-mono text-xs font-semibold text-slate-200">{a.action}</p>
                <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                  {a.entityType} · {formatUtcTimestamp(a.createdAt)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
