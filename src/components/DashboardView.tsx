import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Link2,
  MailWarning,
  MessageSquare,
  PlusCircle,
  Shield,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AppRoute, DashboardPayload, UserProfile } from '../types/shieldly';
import { RiskGauge } from './RiskGauge';
import { formatUtcTimestamp, severityTextClass } from './ShieldLogo';

interface DashboardViewProps {
  user: UserProfile;
  data: DashboardPayload | null;
  loading: boolean;
  onNavigate: (route: AppRoute, incidentId?: string) => void;
  onRefresh: () => void;
}

export function DashboardView({ user, data, loading, onNavigate, onRefresh }: DashboardViewProps) {
  const handleMarkNotificationRead = async (id: string) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' });
      onRefresh();
    } catch {
      // ignore transient error
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-24 animate-pulse rounded-xl border border-[#1E2D4A] bg-[#0D1526]" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-[#1E2D4A] bg-[#0D1526]" />
          ))}
        </div>
      </div>
    );
  }

  const summary = data?.summary ?? {
    activeIncidents: 0,
    resolvedIncidents: 0,
    totalIncidents: 0,
    tasksTotal: 0,
    tasksCompleted: 0,
    securityHealthScore: 0,
    hasHealthAssessment: false,
  };

  const taskPct = summary.tasksTotal > 0 ? Math.round((summary.tasksCompleted / summary.tasksTotal) * 100) : 0;
  const maxCategoryCount = Math.max(1, ...(data?.charts.categories.map((c) => c.count) ?? [1]));

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-col gap-5 rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Welcome back, {user.preferredName}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            {user.isMinor
              ? 'Youth Safety Mode is active. Plain-language guidance and trusted-adult contacts are prioritized.'
              : `${user.userCategory} workspace · ${user.country} · All metrics reflect your recorded incidents and checks.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('report-incident')}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap"
          >
            <PlusCircle className="h-4 w-4" />
            Report Incident
          </button>
          <button
            type="button"
            onClick={() => onNavigate('url-checker')}
            className="inline-flex items-center gap-2 rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3.5 py-2 text-sm font-medium text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap"
          >
            <Link2 className="h-4 w-4 text-cyan-400" />
            Check URL
          </button>
          <button
            type="button"
            onClick={() => onNavigate('email-analyzer')}
            className="inline-flex items-center gap-2 rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3.5 py-2 text-sm font-medium text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap"
          >
            <MailWarning className="h-4 w-4 text-amber-400" />
            Analyze Message
          </button>
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="inline-flex items-center gap-2 rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3.5 py-2 text-sm font-medium text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap"
          >
            <MessageSquare className="h-4 w-4 text-blue-400" />
            Ask Assistant
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-5">
          <p className="text-xs font-medium text-slate-400">Active Incidents</p>
          <p className="mt-2 font-display text-3xl font-bold text-white tabular-nums">{summary.activeIncidents}</p>
          <p className="mt-1 text-xs text-slate-400 tabular-nums">
            {summary.totalIncidents} total logged
          </p>
        </div>

        <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-5">
          <p className="text-xs font-medium text-slate-400">Resolved Incidents</p>
          <p className="mt-2 font-display text-3xl font-bold text-emerald-400 tabular-nums">
            {summary.resolvedIncidents}
          </p>
          <p className="mt-1 text-xs text-slate-400">Closed or fully recovered</p>
        </div>

        <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-5">
          <p className="text-xs font-medium text-slate-400">Safety Checklist Progress</p>
          <p className="mt-2 font-display text-3xl font-bold text-white tabular-nums">{taskPct}%</p>
          <p className="mt-1 text-xs text-slate-400 tabular-nums">
            {summary.tasksCompleted} of {summary.tasksTotal} actions completed
          </p>
        </div>

        <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-5">
          <p className="text-xs font-medium text-slate-400">Security Health Score</p>
          <p className="mt-2 font-display text-3xl font-bold text-cyan-400 tabular-nums">
            {summary.hasHealthAssessment ? `${summary.securityHealthScore}/100` : 'Unassessed'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('security-health')}
            className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
          >
            {summary.hasHealthAssessment ? 'Review posture breakdown' : 'Take 1-minute assessment'}
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Main Analytics & Security Health Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Risk Trends & Category Distribution */}
        <div className="space-y-6 lg:col-span-8">
          <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-white">Incident Risk Trend & Breakdown</h2>
                <p className="text-xs text-slate-400">Calculated directly from your submitted incidents</p>
              </div>
              {summary.totalIncidents > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('incidents')}
                  className="text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
                >
                  View all incidents
                </button>
              )}
            </div>

            {summary.totalIncidents === 0 ? (
              <div className="mt-6 rounded-lg border border-dashed border-[#1E2D4A] bg-[#060A13] p-8 text-center">
                <Shield className="mx-auto h-8 w-8 text-slate-500" />
                <p className="mt-3 text-sm font-medium text-slate-200">No cyber incidents logged yet</p>
                <p className="mt-1 text-xs text-slate-400">
                  When you report an incident, risk scores, category distribution, and response progress will appear here.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('report-incident')}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Log First Incident
                </button>
              </div>
            ) : (
              <div className="mt-6 grid gap-6 md:grid-cols-2">
                {/* Category Horizontal Bars */}
                <div>
                  <h3 className="text-xs font-medium text-slate-400 mb-3">Incidents by Category</h3>
                  <div className="space-y-3">
                    {data?.charts.categories.map((cat) => (
                      <div key={cat.name}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-slate-200 truncate pr-2">{cat.name}</span>
                          <span className="font-mono text-slate-400 tabular-nums">{cat.count}</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#060A13] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-blue-500"
                            style={{ width: `${Math.round((cat.count / maxCategoryCount) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Risk Score Trend Sparkbars */}
                <div>
                  <h3 className="text-xs font-medium text-slate-400 mb-3">Recent Incident Risk Scores</h3>
                  <div className="flex h-36 items-end gap-2 border-b border-[#1E2D4A] pb-2">
                    {data?.charts.riskTrend.map((point, idx) => {
                      const barColor =
                        point.score >= 75
                          ? 'bg-red-500'
                          : point.score >= 50
                            ? 'bg-amber-500'
                            : point.score >= 25
                              ? 'bg-sky-400'
                              : 'bg-emerald-500';
                      return (
                        <div key={idx} className="flex flex-1 flex-col items-center gap-1 min-w-0">
                          <span className="font-mono text-[11px] text-slate-300 tabular-nums">{point.score}</span>
                          <div className="w-full max-w-[32px] rounded-t bg-[#060A13] h-24 flex items-end overflow-hidden">
                            <div className={`w-full ${barColor} rounded-t`} style={{ height: `${point.score}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                    <span>Oldest logged</span>
                    <span>Most recent</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Recent Incidents Table */}
          <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h2 className="font-display text-base font-semibold text-white">Recent Incidents</h2>
              <button
                type="button"
                onClick={() => onNavigate('incidents')}
                className="text-xs font-medium text-blue-400 hover:text-blue-300"
              >
                Open Incident Workspace
              </button>
            </div>

            {data && data.recentIncidents.length > 0 ? (
              <div className="divide-y divide-[#1E2D4A]">
                {data.recentIncidents.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => onNavigate('incidents', inc.id)}
                    className="flex w-full items-center justify-between gap-4 py-3.5 text-left hover:bg-[#131E36]/60 px-2 -mx-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{inc.title}</p>
                      <p className="mt-0.5 text-xs text-slate-400 truncate">
                        <span>{inc.category}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{inc.status}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="tabular-nums">{formatUtcTimestamp(inc.createdAt)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <p className={`text-xs font-semibold ${severityTextClass(inc.severity)}`}>{inc.severity}</p>
                        <p className="font-mono text-xs text-slate-400 tabular-nums">{inc.riskScore}/100</p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-500" />
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-400">No recent incidents recorded.</p>
            )}
          </div>
        </div>

        {/* Right Column: Security Health Gauge, Alerts & Recent Timeline */}
        <div className="space-y-6 lg:col-span-4">
          <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
            <h2 className="font-display text-base font-semibold text-white mb-4">Personal Security Health</h2>
            <RiskGauge
              score={summary.securityHealthScore}
              mode="health"
              label={summary.hasHealthAssessment ? undefined : 'Not Yet Assessed'}
              sublabel={
                summary.hasHealthAssessment
                  ? 'Based on your habits & checklist progress'
                  : 'Complete your assessment to avoid unknown gaps'
              }
            />
            <button
              type="button"
              onClick={() => onNavigate('security-health')}
              className="mt-5 w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] py-2 text-xs font-semibold text-slate-200 hover:border-blue-500 transition-colors"
            >
              {summary.hasHealthAssessment ? 'Update Security Health' : 'Assess Security Habits'}
            </button>
          </div>

          <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
            <div className="flex items-center gap-2 mb-3">
              <Bell className="h-4 w-4 text-amber-400" />
              <h2 className="font-display text-base font-semibold text-white">Security Alerts</h2>
            </div>
            <div className="space-y-3">
              {data && data.notifications.length > 0 ? (
                data.notifications.slice(0, 4).map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-lg border border-[#1E2D4A] p-3 ${
                      n.isRead ? 'bg-[#060A13]/50 opacity-75' : 'bg-[#060A13]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {n.severity === 'Critical' || n.severity === 'Warning' ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                        )}
                        <p className="text-xs font-semibold text-white">{n.title}</p>
                      </div>
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => handleMarkNotificationRead(n.id)}
                          className="text-[11px] text-blue-400 hover:text-blue-300 shrink-0"
                        >
                          Dismiss
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-300 leading-relaxed">{n.message}</p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400">No active alerts.</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-cyan-400" />
                <h2 className="font-display text-base font-semibold text-white">Recent Activity</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('timeline')}
                className="text-xs font-medium text-blue-400 hover:text-blue-300"
              >
                Timeline
              </button>
            </div>
            <div className="space-y-3">
              {data && data.recentTimeline.length > 0 ? (
                data.recentTimeline.slice(0, 5).map((ev) => (
                  <div key={ev.id} className="border-b border-[#1E2D4A] pb-2.5 last:border-0 last:pb-0">
                    <p className="text-xs font-medium text-slate-200">{ev.description}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                      {ev.category} · {formatUtcTimestamp(ev.createdAt)}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400">No timeline events recorded yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
