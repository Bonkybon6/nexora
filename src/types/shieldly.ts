export interface UserProfile {
  id: string;
  preferredName: string;
  email: string;
  role: 'user' | 'admin';
  ageGroup: string;
  isMinor: boolean;
  userCategory: string;
  country: string;
  preferredLanguage: string;
  createdAt: string;
}

export interface IncidentRecord {
  id: string;
  userId: string;
  title: string;
  description: string;
  channel: string;
  suspiciousUrl: string;
  suspiciousSender: string;
  category: string;
  threatType: string;
  severity: 'Low' | 'Moderate' | 'High' | 'Critical' | string;
  riskScore: number;
  confidence: number;
  status: 'Active' | 'Contained' | 'Recovering' | 'Resolved' | 'Closed' | string;
  potentialImpact: string;
  affectedAssets: string[];
  unknownFactors: string[];
  immediatePrecautions: string[];
  recommendedResponse: string[];
  recoveryRecommendations: string[];
  preventionMeasures: string[];
  riskFactorsIncreasing: string[];
  riskFactorsReducing: string[];
  aiStatus: string;
  aiError: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  tasksTotal?: number;
  tasksCompleted?: number;
}

export interface ChecklistTask {
  id: string;
  incidentId: string;
  title: string;
  priority: 'Critical' | 'High' | 'Medium' | 'Low' | string;
  phase: 'Immediate' | 'Short-term' | 'Long-term' | string;
  explanation: string;
  whyItMatters: string;
  safeInstructions: string;
  isCompleted: boolean;
  completedAt: string | null;
  notes: string;
  dueDate: string | null;
  createdAt: string;
}

export interface TimelineEvent {
  id: string;
  incidentId: string;
  incidentTitle?: string;
  category: string;
  description: string;
  actorName: string;
  createdAt: string;
}

export interface IncidentNote {
  id: string;
  content: string;
  createdAt: string;
}

export interface AttachmentItem {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256Hash: string;
  createdAt: string;
}

export interface ThreatProviderResult {
  provider: string;
  status: 'checked' | 'unavailable' | 'error';
  verdict: string;
  details: string;
  checkedAt: string;
}

export interface UrlScanResult {
  id: string;
  submittedUrl: string;
  normalizedUrl: string;
  domain: string;
  classification: string;
  riskScore: number;
  confidence: number;
  reputationSummary: string;
  warningSigns: string[];
  checksPerformed: {
    structural?: {
      scheme: string;
      hostname: string;
      port: string;
      hasPunycode: boolean;
      hasUserinfoAtSign: boolean;
      isIpLiteral: boolean;
      subdomainCount: number;
      isShortener: boolean;
      isReservedDocumentationDomain: boolean;
      structuralWarnings: string[];
      tlsCheck: { status: string; details: string };
    };
    providers?: ThreatProviderResult[];
  };
  sourcesUsed: string[];
  precautions: string[];
  analysisDetails: string;
  aiAvailable?: boolean;
  aiUnavailableReason?: string;
  scannedAt: string;
}

export interface EmailAnalysisResult {
  id: string;
  channel: string;
  sender: string;
  subject: string;
  contentExcerpt: string;
  classification: string;
  riskScore: number;
  confidence: number;
  suspiciousPhrases: string[];
  reasons: string[];
  extractedUrls: string[];
  precautions: string[];
  summary: string;
  analyzedAt: string;
}

export interface SecurityHealthReport {
  id: string | null;
  overallScore: number;
  answers: Record<string, string>;
  categoryScores: Array<{ category: string; score: number | null; status: string }>;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  createdAt: string | null;
}

export interface TrustedContact {
  id: string;
  name: string;
  relationship: string;
  organization: string;
  email: string;
  phone: string;
  isTrustedAdult: boolean;
  notifyConsent: boolean;
  notes: string;
  createdAt: string;
}

export interface ChatConversation {
  id: string;
  incidentId: string | null;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface QuizProgressEntry {
  id: string;
  moduleId: string;
  difficulty: string;
  score: number;
  totalQuestions: number;
  badges: string[];
  completedAt: string;
}

export interface DashboardPayload {
  summary: {
    activeIncidents: number;
    resolvedIncidents: number;
    totalIncidents: number;
    tasksTotal: number;
    tasksCompleted: number;
    securityHealthScore: number;
    hasHealthAssessment: boolean;
  };
  charts: {
    categories: Array<{ name: string; count: number }>;
    severities: Array<{ name: string; count: number }>;
    riskTrend: Array<{ label: string; score: number; date: string }>;
  };
  recentIncidents: IncidentRecord[];
  recentTimeline: TimelineEvent[];
  notifications: Array<{
    id: string;
    title: string;
    message: string;
    severity: string;
    isRead: boolean;
    createdAt: string;
  }>;
}

export type AppRoute =
  | 'dashboard'
  | 'report-incident'
  | 'incidents'
  | 'url-checker'
  | 'email-analyzer'
  | 'assistant'
  | 'security-health'
  | 'timeline'
  | 'training'
  | 'contacts'
  | 'admin'
  | 'profile';
