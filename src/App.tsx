import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  Clock,
  HeartPulse,
  LayoutDashboard,
  Link2,
  LogOut,
  MailWarning,
  Menu,
  MessageSquare,
  PlusCircle,
  Shield,
  User,
  Users,
  X,
} from 'lucide-react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AssistantView } from './components/AssistantView';
import { AuthView } from './components/AuthView';
import { ContactsView } from './components/ContactsView';
import { DashboardView } from './components/DashboardView';
import { EmailAnalyzerView } from './components/EmailAnalyzerView';
import { IncidentsWorkspaceView } from './components/IncidentsWorkspaceView';
import { LandingView } from './components/LandingView';
import { ProfileView } from './components/ProfileView';
import { ReportIncidentView } from './components/ReportIncidentView';
import { SecurityHealthView } from './components/SecurityHealthView';
import { ShieldLogo } from './components/ShieldLogo';
import { TimelineView } from './components/TimelineView';
import { TrainingCentreView } from './components/TrainingCentreView';
import { UrlCheckerView } from './components/UrlCheckerView';
import { apiRequest, setAuthToken } from './lib/api';
import type { AppRoute, DashboardPayload, IncidentRecord, UserProfile } from './types/shieldly';

const NAV_ITEMS: Array<{ id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'report-incident', label: 'Report Incident', icon: PlusCircle },
  { id: 'incidents', label: 'Incidents & Plans', icon: Activity },
  { id: 'url-checker', label: 'URL Checker', icon: Link2 },
  { id: 'email-analyzer', label: 'Message Analyzer', icon: MailWarning },
  { id: 'assistant', label: 'AI Assistant', icon: MessageSquare },
  { id: 'security-health', label: 'Security Health', icon: HeartPulse },
  { id: 'timeline', label: 'Timeline & Audit', icon: Clock },
  { id: 'training', label: 'Awareness Centre', icon: Award },
  { id: 'contacts', label: 'Trusted Contacts', icon: Users },
  { id: 'admin', label: 'Admin Overview', icon: Shield },
  { id: 'profile', label: 'Profile Settings', icon: User },
];

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authScreen, setAuthScreen] = useState<'landing' | 'login' | 'register'>('landing');
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [assistantIncidentId, setAssistantIncidentId] = useState<string | null>(null);
  const [urlToInspect, setUrlToInspect] = useState<string>('');
  const [dashboardData, setDashboardData] = useState<DashboardPayload | null>(null);
  const [loadingDash, setLoadingDash] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [floatingChatOpen, setFloatingChatOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    setLoadingDash(true);
    try {
      const res = await apiRequest<DashboardPayload>('/api/dashboard');
      setDashboardData(res);
    } catch {
      // ignore transient error
    } finally {
      setLoadingDash(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      void loadDashboard();
    }
  }, [user, loadDashboard]);

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
    setDashboardData(null);
    setSelectedIncidentId(null);
    setFloatingChatOpen(false);
    setAuthScreen('landing');
  };

  const handleNavigate = (nextRoute: AppRoute, incidentId?: string) => {
    setRoute(nextRoute);
    if (incidentId) {
      setSelectedIncidentId(incidentId);
    }
    setMobileMenuOpen(false);
  };

  if (!user) {
    if (authScreen === 'landing') {
      return <LandingView onOpenAuth={(mode) => setAuthScreen(mode)} />;
    }
    return (
      <AuthView
        initialMode={authScreen}
        onBack={() => setAuthScreen('landing')}
        onAuthenticated={(authedUser) => {
          setUser(authedUser);
          setRoute('dashboard');
        }}
      />
    );
  }

  const currentNavLabel = NAV_ITEMS.find((n) => n.id === route)?.label || 'Workspace';

  const SidebarNav = (
    <div className="flex h-full flex-col justify-between bg-[#090E1B] border-r border-[#1E2D4A] p-4">
      <div>
        <div className="flex items-center gap-2.5 px-2 py-2 mb-4">
          <ShieldLogo size={26} />
          <span className="font-display text-lg font-bold tracking-tight text-white">SHIELDLY</span>
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-[#131E36] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#1E2D4A] pt-4 space-y-3">
        <div className="px-2">
          <p className="text-xs font-semibold text-white truncate">{user.preferredName}</p>
          <p className="text-[11px] text-slate-400 truncate">
            {user.isMinor ? 'Youth Safety Mode' : user.userCategory}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="flex w-full items-center gap-2 rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2 text-xs font-medium text-slate-300 hover:border-red-500/50 hover:text-red-300 transition-colors"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#060A13] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{SidebarNav}</aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 w-64 max-w-[80vw] h-full">{SidebarNav}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-[#1E2D4A] bg-[#060A13]/90 backdrop-blur-md px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-[#1E2D4A] p-2 text-slate-300 hover:text-white lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-400 truncate">
                SHIELDLY / <span className="text-white font-medium">{currentNavLabel}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate('report-incident')}
              className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap"
            >
              Report Incident
            </button>
          </div>
        </header>

        <main className="flex-1 px-5 py-6 sm:px-8 max-w-[1280px] w-full mx-auto">
          {route === 'dashboard' && (
            <DashboardView
              user={user}
              data={dashboardData}
              loading={loadingDash}
              onNavigate={handleNavigate}
              onRefresh={() => void loadDashboard()}
            />
          )}

          {route === 'report-incident' && (
            <ReportIncidentView
              user={user}
              onIncidentCreated={(inc: IncidentRecord) => {
                setSelectedIncidentId(inc.id);
                setRoute('incidents');
                void loadDashboard();
              }}
            />
          )}

          {route === 'incidents' && (
            <IncidentsWorkspaceView
              user={user}
              selectedIncidentId={selectedIncidentId}
              onSelectIncident={setSelectedIncidentId}
              onAskAssistant={(incId) => {
                setAssistantIncidentId(incId);
                setRoute('assistant');
              }}
              onNavigateReport={() => setRoute('report-incident')}
              onDataChanged={() => void loadDashboard()}
            />
          )}

          {route === 'url-checker' && <UrlCheckerView initialUrl={urlToInspect} />}

          {route === 'email-analyzer' && (
            <EmailAnalyzerView
              onInspectUrl={(url) => {
                setUrlToInspect(url);
                setRoute('url-checker');
              }}
            />
          )}

          {route === 'assistant' && <AssistantView user={user} linkedIncidentId={assistantIncidentId} />}

          {route === 'security-health' && <SecurityHealthView onDataChanged={() => void loadDashboard()} />}

          {route === 'timeline' && <TimelineView />}

          {route === 'training' && <TrainingCentreView />}

          {route === 'contacts' && <ContactsView user={user} />}

          {route === 'admin' && <AdminDashboardView user={user} onUserUpdated={setUser} />}

          {route === 'profile' && <ProfileView user={user} onUserUpdated={setUser} />}
        </main>
      </div>

      {/* Floating SHIELDLY AI Assistant Quick Button & Drawer */}
      {route !== 'assistant' && (
        <>
          {!floatingChatOpen && (
            <button
              type="button"
              onClick={() => setFloatingChatOpen(true)}
              aria-label="Open SHIELDLY AI Assistant"
              className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-3 text-xs font-semibold text-white shadow-lg shadow-blue-950/60 hover:bg-blue-500 transition-colors"
            >
              <MessageSquare className="h-4 w-4" />
              <span className="hidden sm:inline">AI Assistant</span>
            </button>
          )}

          {floatingChatOpen && (
            <div className="fixed bottom-5 right-5 z-40 flex h-[540px] w-[380px] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-xl border border-[#1E2D4A] bg-[#0D1526] shadow-2xl">
              <div className="flex items-center justify-between border-b border-[#1E2D4A] bg-[#090E1B] px-4 py-2.5">
                <span className="text-xs font-semibold text-white">Quick Cyber Assistant</span>
                <button
                  type="button"
                  aria-label="Close AI Assistant"
                  onClick={() => setFloatingChatOpen(false)}
                  className="rounded-md p-1 text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0">
                <AssistantView user={user} linkedIncidentId={selectedIncidentId} compact />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
