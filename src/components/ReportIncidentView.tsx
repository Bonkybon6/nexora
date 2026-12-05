import React, { useState } from 'react';
import { AlertCircle, Lock, Send, Shield } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { IncidentRecord, UserProfile } from '../types/shieldly';

interface ReportIncidentViewProps {
  user: UserProfile;
  onIncidentCreated: (incident: IncidentRecord) => void;
}

const SAMPLE_PROMPTS = [
  {
    label: 'Bank Phishing SMS',
    channel: 'SMS / Text Message',
    title: 'Suspicious banking alert requesting urgent verification',
    url: 'https://secure-verify-account-alert.xyz/login',
    sender: '+1-800-555-0194',
    description:
      'I received a text message claiming my bank account was temporarily locked due to unusual activity and asking me to verify my card details at a link within 2 hours. I clicked the link and saw a login page, though I did not submit my password yet.',
  },
  {
    label: 'Account Compromise',
    channel: 'Social Media',
    title: 'Unknown login alert on social account',
    url: '',
    sender: 'security-notice@instagram-support-team.info',
    description:
      'Someone logged into my social media account from another country last night, changed my profile bio, and started messaging my friends asking them for gift cards. I still have access on my phone app right now.',
  },
  {
    label: 'Suspicious Attachment',
    channel: 'Email',
    title: 'Unexpected invoice PDF from unknown vendor',
    url: '',
    sender: 'billing@invoice-settlement-portal.com',
    description:
      'I received an email with an urgent overdue invoice attachment called Invoice_9921.zip. I downloaded it to my Windows laptop Downloads folder but have not extracted or run anything inside it yet.',
  },
];

export function ReportIncidentView({ user, onIncidentCreated }: ReportIncidentViewProps) {
  const [title, setTitle] = useState('');
  const [channel, setChannel] = useState('Email');
  const [suspiciousUrl, setSuspiciousUrl] = useState('');
  const [suspiciousSender, setSuspiciousSender] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleApplySample = (sample: (typeof SAMPLE_PROMPTS)[number]) => {
    setTitle(sample.title);
    setChannel(sample.channel);
    setSuspiciousUrl(sample.url);
    setSuspiciousSender(sample.sender);
    setDescription(sample.description);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ incident: IncidentRecord }>('/api/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title,
          channel,
          suspiciousUrl,
          suspiciousSender,
          description,
        }),
      });
      onIncidentCreated(res.incident);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit incident.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-white">Report a Cyber Incident</h1>
            <p className="mt-1 text-sm text-slate-300">
              {user.isMinor
                ? 'Tell us what happened in your own words. SHIELDLY will explain what it means simply and build safe next steps.'
                : 'Describe the incident in plain language. SHIELDLY analyzes your report individually to estimate risk, identify gaps, and build a tailored response checklist.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PROMPTS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => handleApplySample(s)}
                className="rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-blue-500 hover:text-white transition-colors"
              >
                Load: {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p>
            Privacy protection: Never enter your real passwords, one-time passcodes (OTPs), banking PINs, or recovery
            codes in this form.
          </p>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Incident Summary Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Clicked suspicious delivery link or unknown login"
                className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Where did this happen?</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="Email">Email</option>
                <option value="SMS / Text Message">SMS / Text Message</option>
                <option value="WhatsApp / Messaging App">WhatsApp / Messaging App</option>
                <option value="Social Media">Social Media</option>
                <option value="Website / Browser">Website / Browser</option>
                <option value="Banking / Payment">Banking / Payment</option>
                <option value="Device / Malware Symptom">Device / Malware Symptom</option>
                <option value="Online Harassment / Bullying">Online Harassment / Bullying</option>
                <option value="General">Other</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Suspicious URL (optional — do not click it)
              </label>
              <input
                type="text"
                value={suspiciousUrl}
                onChange={(e) => setSuspiciousUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Sender Email, Handle, or Phone (optional)
              </label>
              <input
                type="text"
                value={suspiciousSender}
                onChange={(e) => setSuspiciousSender(e.target.value)}
                placeholder="sender@domain.com or @username"
                className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              What happened? Include whether you clicked anything, entered info, or downloaded a file.
            </label>
            <textarea
              required
              minLength={15}
              rows={6}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened, when it started, what device or account was involved, and any actions you already took..."
              className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3.5 py-3 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Shield className="h-4 w-4 text-blue-400" />
              <span>Analyzed individually via server-side AI and logged to your private timeline.</span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition-colors"
            >
              <Send className="h-4 w-4" />
              {submitting ? 'Analyzing Incident & Building Plan...' : 'Analyze & Generate Response Plan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
