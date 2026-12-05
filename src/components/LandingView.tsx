import React from 'react';
import {
  Activity,
  ArrowRight,
  CheckSquare,
  FileText,
  Link2,
  MailWarning,
  MessageSquare,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ShieldLogo } from './ShieldLogo';

interface LandingViewProps {
  onOpenAuth: (mode: 'login' | 'register') => void;
}

export function LandingView({ onOpenAuth }: LandingViewProps) {
  return (
    <div className="min-h-screen bg-[#060A13] text-slate-100">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#1E2D4A] bg-[#060A13]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-4">
          <a href="#top" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <ShieldLogo size={28} />
            <span className="font-display text-lg font-bold tracking-tight text-white">SHIELDLY</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <a href="#capabilities" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#workflow" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#safety-modes" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Safety Modes
            </a>
            <a href="#tools" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Tools
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hidden sm:inline-flex px-3.5 py-2 text-sm font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main id="top">
        <section className="shieldly-grid-bg border-b border-[#1E2D4A]">
          <div className="mx-auto grid max-w-[1280px] gap-10 px-6 py-16 lg:grid-cols-12 lg:items-stretch lg:py-20">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-sm font-medium text-cyan-400">Detect. Defend. Recover. Stay Shielded.</p>
              <h1
                className="mt-3 font-display font-bold tracking-tight text-white"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', lineHeight: 1.08, textWrap: 'balance' }}
              >
                Clear cyber incident response when every minute counts.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300">
                SHIELDLY helps individuals, students, employees, and organizations understand what happened, estimate
                incident risk transparently, verify suspicious links or messages, and execute a personalized recovery
                checklist.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap"
                >
                  Create Free Account
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#1E2D4A] bg-[#0D1526] px-5 py-3 text-sm font-semibold text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap"
                >
                  Log In to Workspace
                </button>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
                <span>AI-assisted incident triage</span>
                <span aria-hidden="true">·</span>
                <span>SSRF-safe URL reputation checks</span>
                <span aria-hidden="true">·</span>
                <span>Age-adaptive safety guidance</span>
                <span aria-hidden="true">·</span>
                <span>Downloadable PDF audit reports</span>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="relative w-full overflow-hidden rounded-xl border border-[#1E2D4A] bg-[#0D1526] min-h-[280px]">
                <img
                  src="/src/assets/images/shieldly_command_hero_1796461040530.jpg"
                  alt="SHIELDLY architectural security shield centerpiece"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#060A13]/85 via-transparent to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-cyan-400">Structured Incident Triage</p>
                    <p className="mt-1 text-sm font-medium text-slate-100">
                      Explainable risk scoring, custom recovery checklists, and verified evidence timelines.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Bento */}
        <section id="capabilities" className="mx-auto max-w-[1280px] px-6 py-16">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              From confusion to a documented recovery plan
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Every module is built to clarify confirmed facts, highlight what is still unknown, and guide safe action
              without exposing secrets or fabricating scan results.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6 lg:col-span-2">
              <div className="flex items-center gap-3 text-blue-400">
                <Activity className="h-5 w-5" />
                <h3 className="font-display text-lg font-semibold text-white">
                  01. Dynamic Incident Analysis & Risk Engine
                </h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Describe a phishing attempt, compromised account, suspicious payment alert, or malware symptom in plain
                language. SHIELDLY evaluates potential impact, affected assets, missing facts, and an explainable
                0–100 risk estimate paired with an incident-specific action checklist.
              </p>
            </div>

            <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
              <div className="flex items-center gap-3 text-cyan-400">
                <Link2 className="h-5 w-5" />
                <h3 className="font-display text-lg font-semibold text-white">02. Multi-Layer URL Checker</h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Inspects URL structure, punycode lookalikes, TLS certificates, DNS resolution, and configured
                threat-intelligence feeds while disclosing unavailable checks transparently.
              </p>
            </div>

            <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
              <div className="flex items-center gap-3 text-blue-400">
                <MailWarning className="h-5 w-5" />
                <h3 className="font-display text-lg font-semibold text-white">03. Email & Message Analyzer</h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Paste suspicious emails, SMS, or WhatsApp messages to uncover coercive urgency, OTP harvesting, sender
                impersonation, and embedded links.
              </p>
            </div>

            <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
              <div className="flex items-center gap-3 text-cyan-400">
                <MessageSquare className="h-5 w-5" />
                <h3 className="font-display text-lg font-semibold text-white">04. SHIELDLY AI Assistant</h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Conversational guidance connected to your active incident context. Never requests passwords or OTPs and
                keeps conversation history saved securely.
              </p>
            </div>

            <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-6">
              <div className="flex items-center gap-3 text-emerald-400">
                <FileText className="h-5 w-5" />
                <h3 className="font-display text-lg font-semibold text-white">05. Evidence Timeline & PDF Reports</h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Every action, note, status update, and uploaded screenshot is timestamped automatically and compiled
                into a clean downloadable PDF incident report.
              </p>
            </div>
          </div>
        </section>

        {/* Response Journey */}
        <section id="workflow" className="border-y border-[#1E2D4A] bg-[#090E1B]">
          <div className="mx-auto max-w-[1280px] px-6 py-16">
            <h2 className="font-display text-2xl font-bold tracking-tight text-white">
              Eight-step incident response workflow
            </h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { step: '01', title: 'Report Incident', desc: 'Submit plain-language details, links, or messages.' },
                { step: '02', title: 'AI Classification', desc: 'Identify threat category, severity, and unknown gaps.' },
                { step: '03', title: 'Risk Assessment', desc: 'Review explainable factors driving the 0–100 score.' },
                { step: '04', title: 'Tailored Checklist', desc: 'Receive immediate, short-term, and long-term tasks.' },
                { step: '05', title: 'Track Actions', desc: 'Check off steps with timestamps and investigator notes.' },
                { step: '06', title: 'Audit Timeline', desc: 'Preserve chronological records and evidence files.' },
                { step: '07', title: 'Assistant Guidance', desc: 'Ask follow-up questions in context-aware chat.' },
                { step: '08', title: 'Export PDF Report', desc: 'Download a formal report for IT, banks, or guardians.' },
              ].map((item) => (
                <div key={item.step} className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-5">
                  <span className="font-mono text-xs font-semibold text-blue-400 tabular-nums">{item.step}</span>
                  <h3 className="mt-2 font-display text-base font-semibold text-white">{item.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-300">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Age-Adaptive Safety */}
        <section id="safety-modes" className="mx-auto max-w-[1280px] px-6 py-16">
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-7">
              <div className="flex items-center gap-3 text-cyan-400">
                <Users className="h-5 w-5" />
                <h3 className="font-display text-xl font-semibold text-white">Youth & Student Safety Mode (Under 18)</h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                When a user registers under age 18, SHIELDLY automatically switches to plain, calm explanations without
                intimidating jargon, highlights privacy protection, and surfaces trusted adult, guardian, or school
                coordinator contacts before taking external steps.
              </p>
            </div>

            <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-7">
              <div className="flex items-center gap-3 text-blue-400">
                <ShieldCheck className="h-5 w-5" />
                <h3 className="font-display text-xl font-semibold text-white">Adult & Organizational Response Mode</h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Adults, employees, and security leads receive full technical detail, session-revocation guidance,
                evidence hashing, IT team escalation records, and role-protected aggregated organization dashboards.
              </p>
            </div>
          </div>
        </section>

        {/* Additional Tools Strip */}
        <section id="tools" className="border-t border-[#1E2D4A] bg-[#090E1B]">
          <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-6 px-6 py-12 md:flex-row md:items-center">
            <div className="flex items-start gap-4">
              <CheckSquare className="mt-1 h-6 w-6 text-emerald-400 shrink-0" />
              <div>
                <h3 className="font-display text-lg font-semibold text-white">
                  Security Health Score & Phishing Training Centre included
                </h3>
                <p className="mt-1 text-sm text-slate-300">
                  Benchmark MFA, password hygiene, and recovery readiness, then test your detection skills in interactive
                  phishing simulations.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              Launch SHIELDLY
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#1E2D4A] bg-[#060A13]">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-slate-400">
          <span>SHIELDLY — AI Cyber Incident Response Companion</span>
          <span>Detect. Defend. Recover. Stay Shielded.</span>
        </div>
      </footer>
    </div>
  );
}
