import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  HelpCircle,
  MessageSquare,
  Paperclip,
  RefreshCw,
  Search,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { apiRequest, downloadAuthorizedFile } from '../lib/api';
import type {
  AttachmentItem,
  ChecklistTask,
  IncidentNote,
  IncidentRecord,
  TimelineEvent,
  UserProfile,
} from '../types/shieldly';
import { RiskGauge } from './RiskGauge';
import { formatUtcTimestamp, severityTextClass } from './ShieldLogo';

interface IncidentsWorkspaceViewProps {
  user: UserProfile;
  selectedIncidentId: string | null;
  onSelectIncident: (id: string | null) => void;
  onAskAssistant: (incidentId: string) => void;
  onNavigateReport: () => void;
  onDataChanged: () => void;
}

export function IncidentsWorkspaceView({
  user,
  selectedIncidentId,
  onSelectIncident,
  onAskAssistant,
  onNavigateReport,
  onDataChanged,
}: IncidentsWorkspaceViewProps) {
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [loadingList, setLoadingList] = useState(true);

  const [detail, setDetail] = useState<{
    incident: IncidentRecord;
    tasks: ChecklistTask[];
    timeline: TimelineEvent[];
    notes: IncidentNote[];
    attachments: AttachmentItem[];
  } | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'checklist' | 'evidence' | 'timeline'>('overview');
  const [noteInput, setNoteInput] = useState('');
  const [taskNoteDrafts, setTaskNoteDrafts] = useState<Record<string, string>>({});
  const [busyAction, setBusyAction] = useState('');
  const [feedbackError, setFeedbackError] = useState('');

  const loadIncidents = async () => {
    setLoadingList(true);
    try {
      const res = await apiRequest<{ incidents: IncidentRecord[] }>('/api/incidents');
      setIncidents(res.incidents);
      if (!selectedIncidentId && res.incidents.length > 0) {
        onSelectIncident(res.incidents[0].id);
      }
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Failed to load incidents.');
    } finally {
      setLoadingList(false);
    }
  };

  const loadDetail = async (id: string) => {
    setLoadingDetail(true);
    setFeedbackError('');
    try {
      const res = await apiRequest<{
        incident: IncidentRecord;
        tasks: ChecklistTask[];
        timeline: TimelineEvent[];
        notes: IncidentNote[];
        attachments: AttachmentItem[];
      }>(`/api/incidents/${id}`);
      setDetail(res);
      const drafts: Record<string, string> = {};
      res.tasks.forEach((t) => {
        drafts[t.id] = t.notes || '';
      });
      setTaskNoteDrafts(drafts);
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Failed to load incident details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    void loadIncidents();
  }, []);

  useEffect(() => {
    if (selectedIncidentId) {
      void loadDetail(selectedIncidentId);
    } else {
      setDetail(null);
    }
  }, [selectedIncidentId]);

  const handleStatusChange = async (newStatus: string) => {
    if (!detail) return;
    setBusyAction('status');
    setFeedbackError('');
    try {
      await apiRequest(`/api/incidents/${detail.incident.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
      await Promise.all([loadDetail(detail.incident.id), loadIncidents()]);
      onDataChanged();
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setBusyAction('');
    }
  };

  const handleReanalyze = async () => {
    if (!detail) return;
    setBusyAction('reanalyze');
    setFeedbackError('');
    try {
      await apiRequest(`/api/incidents/${detail.incident.id}/reanalyze`, { method: 'POST' });
      await Promise.all([loadDetail(detail.incident.id), loadIncidents()]);
      onDataChanged();
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'AI re-analysis failed.');
    } finally {
      setBusyAction('');
    }
  };

  const handleToggleTask = async (task: ChecklistTask) => {
    if (!detail) return;
    setBusyAction(task.id);
    try {
      await apiRequest(`/api/checklist/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isCompleted: !task.isCompleted }),
      });
      await Promise.all([loadDetail(detail.incident.id), loadIncidents()]);
      onDataChanged();
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Could not update task.');
    } finally {
      setBusyAction('');
    }
  };

  const handleSaveTaskNote = async (task: ChecklistTask) => {
    if (!detail) return;
    setBusyAction(`note-${task.id}`);
    try {
      await apiRequest(`/api/checklist/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ notes: taskNoteDrafts[task.id] ?? '' }),
      });
      await loadDetail(detail.incident.id);
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Could not save task note.');
    } finally {
      setBusyAction('');
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !noteInput.trim()) return;
    setBusyAction('add-note');
    try {
      await apiRequest(`/api/incidents/${detail.incident.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ content: noteInput }),
      });
      setNoteInput('');
      await loadDetail(detail.incident.id);
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Failed to save note.');
    } finally {
      setBusyAction('');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!detail || !e.target.files?.[0]) return;
    const file = e.target.files[0];
    setBusyAction('upload');
    setFeedbackError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      await apiRequest(`/api/incidents/${detail.incident.id}/attachments`, {
        method: 'POST',
        body: formData,
      });
      await loadDetail(detail.incident.id);
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setBusyAction('');
      e.target.value = '';
    }
  };

  const handleDownloadPdf = async () => {
    if (!detail) return;
    setBusyAction('pdf');
    try {
      await downloadAuthorizedFile(
        `/api/incidents/${detail.incident.id}/report.pdf`,
        `shieldly-incident-${detail.incident.id.slice(0, 8)}.pdf`
      );
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setBusyAction('');
    }
  };

  const filteredIncidents = incidents.filter((inc) => {
    const matchesSearch =
      !search.trim() ||
      inc.title.toLowerCase().includes(search.toLowerCase()) ||
      inc.category.toLowerCase().includes(search.toLowerCase());
    const matchesStatus =
      statusFilter === 'All' ||
      (statusFilter === 'Open' ? inc.status !== 'Resolved' && inc.status !== 'Closed' : inc.status === statusFilter);
    return matchesSearch && matchesStatus;
  });

  const tasksCompleted = detail?.tasks.filter((t) => t.isCompleted).length ?? 0;
  const tasksTotal = detail?.tasks.length ?? 0;
  const checklistPct = tasksTotal > 0 ? Math.round((tasksCompleted / tasksTotal) * 100) : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left Sidebar: Incident List */}
      <div className="lg:col-span-4 space-y-4">
        <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h1 className="font-display text-lg font-bold text-white">Incidents</h1>
            <button
              type="button"
              onClick={onNavigateReport}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap"
            >
              New Report
            </button>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter incidents..."
              className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="mt-3 flex gap-1 rounded-lg bg-[#060A13] p-1 border border-[#1E2D4A]">
            {['All', 'Open', 'Resolved'].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                className={`flex-1 rounded-md py-1 text-xs font-medium transition-colors ${
                  statusFilter === f ? 'bg-[#131E36] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="mt-4 space-y-2 max-h-[540px] overflow-y-auto pr-1">
            {loadingList ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 animate-pulse rounded-lg bg-[#060A13]" />
                ))}
              </div>
            ) : filteredIncidents.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No matching incidents found.
              </div>
            ) : (
              filteredIncidents.map((inc) => {
                const isSelected = detail?.incident.id === inc.id;
                return (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => onSelectIncident(inc.id)}
                    className={`w-full rounded-lg border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-blue-500 bg-[#131E36]'
                        : 'border-[#1E2D4A] bg-[#060A13] hover:border-slate-600'
                    }`}
                  >
                    <p className="text-sm font-medium text-white truncate">{inc.title}</p>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-400 truncate">
                        {inc.category} · {inc.status}
                      </span>
                      <span className={`font-mono font-semibold tabular-nums shrink-0 ${severityTextClass(inc.severity)}`}>
                        {inc.severity} ({inc.riskScore})
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Right Main Area: Selected Incident Workspace */}
      <div className="lg:col-span-8">
        {feedbackError && (
          <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
            {feedbackError}
          </div>
        )}

        {loadingDetail && !detail ? (
          <div className="h-96 animate-pulse rounded-xl border border-[#1E2D4A] bg-[#0D1526]" />
        ) : !detail ? (
          <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-12 text-center">
            <ShieldAlert className="mx-auto h-10 w-10 text-slate-500" />
            <h2 className="mt-4 font-display text-lg font-semibold text-white">Select or report an incident</h2>
            <p className="mt-2 text-sm text-slate-400">
              Choose an incident from the left list to inspect its risk breakdown, tailored checklist, evidence, and PDF report.
            </p>
            <button
              type="button"
              onClick={onNavigateReport}
              className="mt-5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
            >
              Report New Incident
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Header Card */}
            <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0">
                  <p className="text-xs text-slate-400 tabular-nums">
                    {detail.incident.category} · {detail.incident.channel} · Logged{' '}
                    {formatUtcTimestamp(detail.incident.createdAt)}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-white">{detail.incident.title}</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Threat Mechanism: <span className="text-slate-200">{detail.incident.threatType}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label="Incident status"
                    value={detail.incident.status}
                    disabled={busyAction === 'status'}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2 text-xs font-medium text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="Active">Active</option>
                    <option value="Contained">Contained</option>
                    <option value="Recovering">Recovering</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed">Closed</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => onAskAssistant(detail.incident.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2 text-xs font-medium text-slate-200 hover:border-blue-500 transition-colors whitespace-nowrap"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-cyan-400" />
                    Ask Assistant
                  </button>

                  <button
                    type="button"
                    disabled={busyAction === 'pdf'}
                    onClick={handleDownloadPdf}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {busyAction === 'pdf' ? 'Generating...' : 'Download PDF'}
                  </button>
                </div>
              </div>

              {detail.incident.aiStatus !== 'completed' && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <span>
                    AI analysis status: {detail.incident.aiStatus}. {detail.incident.aiError}
                  </span>
                  <button
                    type="button"
                    disabled={busyAction === 'reanalyze'}
                    onClick={handleReanalyze}
                    className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/20 px-3 py-1 font-semibold text-amber-200 hover:bg-amber-500/30"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {busyAction === 'reanalyze' ? 'Analyzing...' : 'Retry AI Analysis'}
                  </button>
                </div>
              )}

              {/* Sub-navigation Tabs */}
              <div className="mt-6 flex flex-wrap gap-1 border-b border-[#1E2D4A] pb-3">
                {[
                  { id: 'overview', label: 'Analysis & Risk' },
                  { id: 'checklist', label: `Action Checklist (${tasksCompleted}/${tasksTotal})` },
                  { id: 'evidence', label: `Notes & Evidence (${detail.notes.length + detail.attachments.length})` },
                  { id: 'timeline', label: `Timeline (${detail.timeline.length})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as typeof activeTab)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:bg-[#131E36] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tab 1: Overview & Explainable Risk */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="grid gap-6 md:grid-cols-12">
                  <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 md:col-span-5 flex flex-col items-center justify-center">
                    <RiskGauge
                      score={detail.incident.riskScore}
                      label={detail.incident.severity}
                      sublabel={`AI-Assisted Estimate · Information Confidence: ${detail.incident.confidence}%`}
                      size="lg"
                    />
                    <p className="mt-4 text-center text-xs leading-relaxed text-slate-400">
                      Confidence measures how complete your submitted details are, separate from how severe the incident
                      may be.
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 md:col-span-7 space-y-4">
                    <div>
                      <h3 className="text-xs font-semibold text-slate-400">Potential Impact</h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-200">
                        {detail.incident.potentialImpact || 'No AI impact summary available.'}
                      </p>
                    </div>

                    <div className="border-t border-[#1E2D4A] pt-4">
                      <h3 className="text-xs font-semibold text-slate-400">Submitted Description</h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-300">{detail.incident.description}</p>
                      {(detail.incident.suspiciousUrl || detail.incident.suspiciousSender) && (
                        <div className="mt-2 space-y-1 font-mono text-xs text-slate-400">
                          {detail.incident.suspiciousUrl && <p>URL: {detail.incident.suspiciousUrl}</p>}
                          {detail.incident.suspiciousSender && <p>Sender: {detail.incident.suspiciousSender}</p>}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Risk Explainability */}
                <div className="grid gap-6 md:grid-cols-3">
                  <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-5">
                    <h3 className="text-sm font-semibold text-red-400">Factors Increasing Risk</h3>
                    <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
                      {detail.incident.riskFactorsIncreasing.length > 0 ? (
                        detail.incident.riskFactorsIncreasing.map((item, idx) => <li key={idx}>• {item}</li>)
                      ) : (
                        <li className="text-slate-500">None specified.</li>
                      )}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-5">
                    <h3 className="text-sm font-semibold text-emerald-400">Factors Reducing Risk</h3>
                    <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
                      {detail.incident.riskFactorsReducing.length > 0 ? (
                        detail.incident.riskFactorsReducing.map((item, idx) => <li key={idx}>• {item}</li>)
                      ) : (
                        <li className="text-slate-500">None identified yet.</li>
                      )}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-5">
                    <div className="flex items-center gap-1.5 text-amber-400">
                      <HelpCircle className="h-4 w-4" />
                      <h3 className="text-sm font-semibold">Still Unknown</h3>
                    </div>
                    <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
                      {detail.incident.unknownFactors.length > 0 ? (
                        detail.incident.unknownFactors.map((item, idx) => <li key={idx}>• {item}</li>)
                      ) : (
                        <li className="text-slate-500">No major gaps flagged.</li>
                      )}
                    </ul>
                  </div>
                </div>

                {/* Guidance Plan */}
                <div className="grid gap-6 md:grid-cols-2">
                  <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-5 space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-white">Immediate Precautions</h3>
                      <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
                        {detail.incident.immediatePrecautions.map((p, i) => (
                          <li key={i}>• {p}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="border-t border-[#1E2D4A] pt-4">
                      <h3 className="text-sm font-semibold text-white">Recommended Response</h3>
                      <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
                        {detail.incident.recommendedResponse.map((p, i) => (
                          <li key={i}>• {p}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-5 space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-white">Recovery Recommendations</h3>
                      <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
                        {detail.incident.recoveryRecommendations.map((p, i) => (
                          <li key={i}>• {p}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="border-t border-[#1E2D4A] pt-4">
                      <h3 className="text-sm font-semibold text-white">Long-Term Prevention</h3>
                      <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
                        {detail.incident.preventionMeasures.map((p, i) => (
                          <li key={i}>• {p}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                {user.isMinor && (
                  <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-5 text-sm text-cyan-100">
                    <p className="font-semibold">Trusted Adult Support</p>
                    <p className="mt-1 text-xs leading-relaxed text-cyan-200">
                      Before replying to suspicious messages or resetting shared family/school accounts, consider
                      showing this report to a parent, guardian, or school coordinator in your Trusted Contacts page.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Incident-Specific Action Checklist */}
            {activeTab === 'checklist' && (
              <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-white">Tailored Response Checklist</h3>
                    <p className="text-xs text-slate-400 tabular-nums">
                      {tasksCompleted} of {tasksTotal} completed ({checklistPct}%)
                    </p>
                  </div>
                  <div className="h-2 w-48 rounded-full bg-[#060A13] overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${checklistPct}%` }}
                    />
                  </div>
                </div>

                {detail.tasks.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    No checklist tasks generated yet. If AI analysis was unavailable, retry AI analysis above.
                  </p>
                ) : (
                  <div className="divide-y divide-[#1E2D4A]">
                    {detail.tasks.map((task) => (
                      <div key={task.id} className="py-5 first:pt-2 last:pb-0">
                        <div className="flex items-start gap-3.5">
                          <button
                            type="button"
                            disabled={busyAction === task.id}
                            onClick={() => handleToggleTask(task)}
                            aria-label={task.isCompleted ? 'Mark task incomplete' : 'Mark task complete'}
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                              task.isCompleted
                                ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                                : 'border-[#2D436B] bg-[#060A13] text-transparent hover:border-blue-400'
                            }`}
                          >
                            <Check className="h-4 w-4" />
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p
                                className={`text-sm font-semibold ${
                                  task.isCompleted ? 'line-through text-slate-400' : 'text-white'
                                }`}
                              >
                                {task.title}
                              </p>
                              <span className={`text-xs font-medium ${severityTextClass(task.priority)}`}>
                                {task.priority} · {task.phase}
                              </span>
                            </div>

                            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{task.explanation}</p>
                            <p className="mt-1.5 text-xs text-slate-400">
                              <strong className="text-slate-300">Why it matters:</strong> {task.whyItMatters}
                            </p>
                            <p className="mt-1.5 text-xs text-cyan-200/90">
                              <strong className="text-cyan-300">Safe instructions:</strong> {task.safeInstructions}
                            </p>

                            {task.completedAt && (
                              <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-emerald-400 tabular-nums">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Completed {formatUtcTimestamp(task.completedAt)}
                              </p>
                            )}

                            <div className="mt-3 flex gap-2">
                              <input
                                type="text"
                                value={taskNoteDrafts[task.id] ?? ''}
                                onChange={(e) =>
                                  setTaskNoteDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))
                                }
                                placeholder="Add optional action note..."
                                className="flex-1 rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={busyAction === `note-${task.id}`}
                                onClick={() => handleSaveTaskNote(task)}
                                className="rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-blue-500 transition-colors"
                              >
                                Save Note
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: Notes & Evidence */}
            {activeTab === 'evidence' && (
              <div className="grid gap-6 md:grid-cols-2">
                <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 space-y-4">
                  <h3 className="font-display text-base font-semibold text-white">Incident Notes</h3>
                  <form onSubmit={handleAddNote} className="space-y-3">
                    <textarea
                      rows={3}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Record observations, support ticket numbers, or calls made..."
                      className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] p-3 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busyAction === 'add-note' || !noteInput.trim()}
                      className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
                    >
                      Save Note
                    </button>
                  </form>

                  <div className="divide-y divide-[#1E2D4A]">
                    {detail.notes.length === 0 ? (
                      <p className="pt-3 text-xs text-slate-400">No notes added yet.</p>
                    ) : (
                      detail.notes.map((n) => (
                        <div key={n.id} className="py-3">
                          <p className="text-xs text-slate-200 whitespace-pre-wrap">{n.content}</p>
                          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                            {formatUtcTimestamp(n.createdAt)}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 space-y-4">
                  <h3 className="font-display text-base font-semibold text-white">Evidence Attachments</h3>
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <AlertTriangle className="inline h-3.5 w-3.5 mr-1 text-amber-400" />
                    Do not upload screenshots containing passwords, OTP codes, recovery keys, or unredacted payment card numbers.
                  </div>

                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#2D436B] bg-[#060A13] p-5 text-xs font-medium text-slate-300 hover:border-blue-500 hover:text-white transition-colors">
                    <Upload className="h-4 w-4 text-blue-400" />
                    <span>{busyAction === 'upload' ? 'Uploading...' : 'Upload Screenshot or Document (PNG, JPG, PDF, TXT up to 5MB)'}</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.csv"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>

                  <div className="divide-y divide-[#1E2D4A]">
                    {detail.attachments.length === 0 ? (
                      <p className="pt-2 text-xs text-slate-400">No evidence files uploaded.</p>
                    ) : (
                      detail.attachments.map((att) => (
                        <div key={att.id} className="flex items-center justify-between gap-3 py-3">
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 text-xs font-medium text-white truncate">
                              <Paperclip className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                              <span className="truncate">{att.originalName}</span>
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums truncate">
                              {(att.sizeBytes / 1024).toFixed(1)} KB · SHA-256: {att.sha256Hash.slice(0, 12)}...
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void downloadAuthorizedFile(`/api/attachments/${att.id}/download`, att.originalName)
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-[#1E2D4A] bg-[#060A13] px-2.5 py-1.5 text-xs text-slate-200 hover:border-blue-500 shrink-0"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Download
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 4: Incident Timeline */}
            {activeTab === 'timeline' && (
              <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
                <h3 className="font-display text-base font-semibold text-white mb-4">
                  Chronological Incident Timeline
                </h3>
                <div className="space-y-4">
                  {detail.timeline.map((ev) => (
                    <div key={ev.id} className="flex gap-3 border-b border-[#1E2D4A] pb-3.5 last:border-0 last:pb-0">
                      <Clock className="mt-0.5 h-4 w-4 text-cyan-400 shrink-0" />
                      <div>
                        <p className="text-xs font-medium text-white">{ev.description}</p>
                        <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                          {ev.category} · {ev.actorName} · {formatUtcTimestamp(ev.createdAt)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
