import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import {
  AiServiceError,
  analyzeEmailOrMessageWithAi,
  analyzeIncidentWithAi,
  analyzeUrlContextWithAi,
  generateChatReplyWithAi,
  type UserAiContext,
} from './backend/ai.ts';
import { createNotification, db, parseJsonArray, parseJsonObject, recordAudit } from './backend/database.ts';
import { streamIncidentPdfReport } from './backend/pdfReport.ts';
import {
  createRateLimiter,
  generateSessionToken,
  hashPassword,
  hashToken,
  resolveSafeUploadPath,
  safeCompareStrings,
  sanitizeMultiline,
  sanitizeSingleLine,
  validateAndResolveExternalUrl,
  verifyPassword,
} from './backend/security.ts';
import { analyzeUrlStructureAndReputation } from './backend/urlAnalyzer.ts';

interface AuthUser {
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

interface AuthedRequest extends Request {
  user?: AuthUser;
  tokenHash?: string;
}

const PORT = Number(process.env.PORT) || 3000;
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('Unsupported file type. Allowed: PNG, JPG, WEBP, PDF, TXT, CSV.'));
      return;
    }
    cb(null, true);
  },
});

function rowToAuthUser(row: Record<string, unknown>): AuthUser {
  return {
    id: String(row.id),
    preferredName: String(row.preferred_name),
    email: String(row.email),
    role: row.role === 'admin' ? 'admin' : 'user',
    ageGroup: String(row.age_group),
    isMinor: Number(row.is_minor) === 1,
    userCategory: String(row.user_category),
    country: String(row.country),
    preferredLanguage: String(row.preferred_language),
    createdAt: String(row.created_at),
  };
}

function toAiContext(user: AuthUser): UserAiContext {
  return {
    preferredName: user.preferredName,
    isMinor: user.isMinor,
    ageGroup: user.ageGroup,
    userCategory: user.userCategory,
    country: user.country,
    preferredLanguage: user.preferredLanguage,
  };
}

function formatIncidentRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title),
    description: String(row.description),
    channel: String(row.channel),
    suspiciousUrl: String(row.suspicious_url || ''),
    suspiciousSender: String(row.suspicious_sender || ''),
    category: String(row.category),
    threatType: String(row.threat_type),
    severity: String(row.severity),
    riskScore: Number(row.risk_score),
    confidence: Number(row.confidence),
    status: String(row.status),
    potentialImpact: String(row.potential_impact || ''),
    affectedAssets: parseJsonArray(row.affected_assets_json),
    unknownFactors: parseJsonArray(row.unknown_factors_json),
    immediatePrecautions: parseJsonArray(row.immediate_precautions_json),
    recommendedResponse: parseJsonArray(row.recommended_response_json),
    recoveryRecommendations: parseJsonArray(row.recovery_recommendations_json),
    preventionMeasures: parseJsonArray(row.prevention_measures_json),
    riskFactorsIncreasing: parseJsonArray(row.risk_factors_increasing_json),
    riskFactorsReducing: parseJsonArray(row.risk_factors_reducing_json),
    aiStatus: String(row.ai_status),
    aiError: String(row.ai_error || ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    closedAt: row.closed_at ? String(row.closed_at) : null,
  };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) {
    res.status(401).json({ error: 'Authentication token is missing.' });
    return;
  }
  const tokenHash = hashToken(rawToken);
  const session = db
    .prepare(
      `SELECT s.token_hash, s.expires_at, u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash);

  if (!session) {
    res.status(401).json({ error: 'Session is invalid or has expired.' });
    return;
  }
  if (new Date(String(session.expires_at)).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  req.user = rowToAuthUser(session);
  req.tokenHash = tokenHash;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges are required to access organization statistics.' });
    return;
  }
  next();
}

function isMinorAgeGroup(ageGroup: string): boolean {
  return ageGroup === 'Under 13' || ageGroup === '13-17';
}

function computeSecurityHealthScore(
  userId: string,
  answers: Record<string, string>
): {
  overallScore: number;
  categoryScores: Array<{ category: string; score: number | null; status: string }>;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
} {
  const weights: Array<{ key: string; label: string; category: string; advice: string }> = [
    {
      key: 'mfaEnabled',
      label: 'Multifactor Authentication (MFA)',
      category: 'Account Protection',
      advice: 'Enable app-based MFA or hardware security keys on email, banking, and social accounts.',
    },
    {
      key: 'uniquePasswords',
      label: 'Password Hygiene & Manager',
      category: 'Password Hygiene',
      advice: 'Use unique passphrases stored in a reputable password manager instead of reusing passwords.',
    },
    {
      key: 'softwareUpdates',
      label: 'Automatic OS & App Updates',
      category: 'Device Security',
      advice: 'Turn on automatic security updates for your phone, computer, and browser.',
    },
    {
      key: 'recoveryConfigured',
      label: 'Verified Account Recovery Options',
      category: 'Recovery Readiness',
      advice: 'Verify backup email and offline recovery codes so you cannot be locked out during an incident.',
    },
    {
      key: 'phishingVerification',
      label: 'Link & Sender Verification Habit',
      category: 'Phishing Awareness',
      advice: 'Verify urgent requests through an official website or trusted phone number before clicking links.',
    },
    {
      key: 'privacySettings',
      label: 'Social & Account Privacy Controls',
      category: 'Privacy Protection',
      advice: 'Review connected third-party apps and restrict public visibility of personal contact information.',
    },
  ];

  let knownCount = 0;
  let totalEarned = 0;
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const recommendations: string[] = [];
  const categoryScores: Array<{ category: string; score: number | null; status: string }> = [];

  for (const w of weights) {
    const val = answers[w.key] || 'unknown';
    if (val === 'yes') {
      knownCount += 1;
      totalEarned += 100;
      strengths.push(`${w.label} is active.`);
      categoryScores.push({ category: w.category, score: 100, status: 'Protected' });
    } else if (val === 'partial') {
      knownCount += 1;
      totalEarned += 55;
      weaknesses.push(`${w.label} is only partially configured.`);
      recommendations.push(w.advice);
      categoryScores.push({ category: w.category, score: 55, status: 'Partial' });
    } else if (val === 'no') {
      knownCount += 1;
      totalEarned += 10;
      weaknesses.push(`${w.label} is not currently enabled.`);
      recommendations.push(w.advice);
      categoryScores.push({ category: w.category, score: 10, status: 'Needs Attention' });
    } else {
      weaknesses.push(`${w.label} status is currently unknown.`);
      recommendations.push(`Assess and configure: ${w.advice}`);
      categoryScores.push({ category: w.category, score: null, status: 'Unknown' });
    }
  }

  // Factor in actual completed checklist tasks and quiz progress without faking protection
  const taskStats = db
    .prepare(
      `SELECT COUNT(*) as total, COALESCE(SUM(is_completed), 0) as completed
       FROM checklist_tasks WHERE user_id = ?`
    )
    .get(userId) as { total: number; completed: number };

  const quizStats = db
    .prepare(`SELECT COUNT(*) as attempts, COALESCE(AVG(CAST(score AS REAL) / NULLIF(total_questions, 0)), 0) as avg_ratio FROM quiz_progress WHERE user_id = ?`)
    .get(userId) as { attempts: number; avg_ratio: number };

  if (taskStats.total > 0) {
    const pct = Math.round((taskStats.completed / taskStats.total) * 100);
    categoryScores.push({
      category: 'Incident Checklist Completion',
      score: pct,
      status: pct >= 75 ? 'Protected' : pct >= 40 ? 'Partial' : 'Needs Attention',
    });
    knownCount += 1;
    totalEarned += pct;
    if (pct >= 75) strengths.push(`Completed ${taskStats.completed} of ${taskStats.total} response checklist tasks.`);
    else weaknesses.push(`${taskStats.total - taskStats.completed} incident response tasks remain pending.`);
  } else {
    categoryScores.push({ category: 'Incident Checklist Completion', score: null, status: 'No Incidents Logged' });
  }

  if (quizStats.attempts > 0) {
    const qPct = Math.round(quizStats.avg_ratio * 100);
    categoryScores.push({
      category: 'Phishing Training',
      score: qPct,
      status: qPct >= 75 ? 'Protected' : 'Partial',
    });
    knownCount += 1;
    totalEarned += qPct;
  } else {
    categoryScores.push({ category: 'Phishing Training', score: null, status: 'Unknown' });
    recommendations.push('Complete a phishing awareness module in the Security Centre to benchmark detection skills.');
  }

  const overallScore = knownCount > 0 ? Math.round(totalEarned / knownCount) : 0;

  return {
    overallScore,
    categoryScores,
    strengths,
    weaknesses,
    recommendations,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '2mb' }));

  const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 40, keyPrefix: 'auth' });
  const aiLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 20, keyPrefix: 'ai' });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      safeBrowsingConfigured: Boolean(process.env.GOOGLE_SAFE_BROWSING_API_KEY),
      virusTotalConfigured: Boolean(process.env.VIRUSTOTAL_API_KEY),
    });
  });

  // ---------------- AUTHENTICATION & PROFILE ----------------

  app.post('/api/auth/register', authLimiter, (req: Request, res: Response) => {
    const preferredName = sanitizeSingleLine(req.body?.preferredName, 80);
    const email = sanitizeSingleLine(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const ageGroup = sanitizeSingleLine(req.body?.ageGroup || '25-44', 32);
    const userCategory = sanitizeSingleLine(req.body?.userCategory || 'Individual', 48);
    const country = sanitizeSingleLine(req.body?.country || 'United States', 64);
    const preferredLanguage = sanitizeSingleLine(req.body?.preferredLanguage || 'English', 40);

    if (!preferredName || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Please provide a valid preferred name and email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please log in instead.' });
      return;
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);
    const isMinor = isMinorAgeGroup(ageGroup) ? 1 : 0;

    db.prepare(
      `INSERT INTO users (id, preferred_name, email, password_hash, role, age_group, is_minor, user_category, country, preferred_language, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'user', ?, ?, ?, ?, ?, ?, ?)`
    ).run(userId, preferredName, email, passwordHash, ageGroup, isMinor, userCategory, country, preferredLanguage, now, now);

    const { rawToken, tokenHash } = generateSessionToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
      tokenHash,
      userId,
      expiresAt,
      now
    );

    recordAudit(crypto.randomUUID(), userId, 'user', userId, 'USER_REGISTERED', { isMinor: Boolean(isMinor) });
    createNotification(
      crypto.randomUUID(),
      userId,
      'Welcome to SHIELDLY',
      isMinor
        ? 'Youth Safety Mode is active. Technical terms are simplified and trusted-adult guidance is highlighted.'
        : 'Your incident response workspace is ready. Complete your Security Health assessment to benchmark protections.',
      'Info'
    );

    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)!;
    res.status(201).json({ token: rawToken, user: rowToAuthUser(row) });
  });

  app.post('/api/auth/login', authLimiter, (req: Request, res: Response) => {
    const email = sanitizeSingleLine(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!userRow || !verifyPassword(password, String(userRow.password_hash))) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const now = new Date().toISOString();
    const { rawToken, tokenHash } = generateSessionToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
      tokenHash,
      String(userRow.id),
      expiresAt,
      now
    );

    recordAudit(crypto.randomUUID(), String(userRow.id), 'session', String(userRow.id), 'USER_LOGIN', {});
    res.json({ token: rawToken, user: rowToAuthUser(userRow) });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.tokenHash) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.tokenHash);
    }
    res.json({ ok: true });
  });

  app.get('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: req.user });
  });

  app.patch('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.user!.id;
    const preferredName = sanitizeSingleLine(req.body?.preferredName ?? req.user!.preferredName, 80);
    const ageGroup = sanitizeSingleLine(req.body?.ageGroup ?? req.user!.ageGroup, 32);
    const userCategory = sanitizeSingleLine(req.body?.userCategory ?? req.user!.userCategory, 48);
    const country = sanitizeSingleLine(req.body?.country ?? req.user!.country, 64);
    const preferredLanguage = sanitizeSingleLine(req.body?.preferredLanguage ?? req.user!.preferredLanguage, 40);
    const isMinor = isMinorAgeGroup(ageGroup) ? 1 : 0;
    const now = new Date().toISOString();

    db.prepare(
      `UPDATE users
       SET preferred_name = ?, age_group = ?, is_minor = ?, user_category = ?, country = ?, preferred_language = ?, updated_at = ?
       WHERE id = ?`
    ).run(preferredName, ageGroup, isMinor, userCategory, country, preferredLanguage, now, userId);

    recordAudit(crypto.randomUUID(), userId, 'user', userId, 'PROFILE_UPDATED', { ageGroup, userCategory, country });
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)!;
    res.json({ user: rowToAuthUser(row) });
  });

  // ---------------- DASHBOARD & NOTIFICATIONS ----------------

  app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.user!.id;
    const incidents = db
      .prepare('SELECT * FROM incidents WHERE user_id = ? ORDER BY created_at DESC')
      .all(userId)
      .map(formatIncidentRow);

    const activeIncidents = incidents.filter((i) => i.status !== 'Resolved' && i.status !== 'Closed').length;
    const resolvedIncidents = incidents.filter((i) => i.status === 'Resolved' || i.status === 'Closed').length;
    const totalIncidents = incidents.length;

    const taskAgg = db
      .prepare(
        `SELECT COUNT(*) as total, COALESCE(SUM(is_completed), 0) as completed
         FROM checklist_tasks WHERE user_id = ?`
      )
      .get(userId) as { total: number; completed: number };

    const latestHealth = db
      .prepare('SELECT * FROM security_health_assessments WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(userId);

    const computedBaseline = computeSecurityHealthScore(
      userId,
      latestHealth ? parseJsonObject<Record<string, string>>(latestHealth.answers_json, {}) : {}
    );

    const recentTimeline = db
      .prepare(
        `SELECT t.*, i.title as incident_title
         FROM timeline_events t
         JOIN incidents i ON i.id = t.incident_id
         WHERE t.user_id = ?
         ORDER BY t.created_at DESC
         LIMIT 12`
      )
      .all(userId)
      .map((r) => ({
        id: String(r.id),
        incidentId: String(r.incident_id),
        incidentTitle: String(r.incident_title),
        category: String(r.category),
        description: String(r.description),
        actorName: String(r.actor_name),
        createdAt: String(r.created_at),
      }));

    const notifications = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 10')
      .all(userId)
      .map((n) => ({
        id: String(n.id),
        title: String(n.title),
        message: String(n.message),
        severity: String(n.severity),
        isRead: Number(n.is_read) === 1,
        createdAt: String(n.created_at),
      }));

    // Real category and severity distribution
    const categoryMap = new Map<string, number>();
    const severityMap: Record<string, number> = { Low: 0, Moderate: 0, High: 0, Critical: 0 };
    for (const inc of incidents) {
      categoryMap.set(inc.category, (categoryMap.get(inc.category) ?? 0) + 1);
      if (inc.severity in severityMap) {
        severityMap[inc.severity] += 1;
      }
    }

    const riskTrend = incidents
      .slice(0, 8)
      .reverse()
      .map((inc) => ({
        label: inc.title.slice(0, 18),
        score: inc.riskScore,
        date: inc.createdAt.slice(0, 10),
      }));

    res.json({
      summary: {
        activeIncidents,
        resolvedIncidents,
        totalIncidents,
        tasksTotal: taskAgg.total,
        tasksCompleted: taskAgg.completed,
        securityHealthScore: latestHealth ? Number(latestHealth.overall_score) : computedBaseline.overallScore,
        hasHealthAssessment: Boolean(latestHealth),
      },
      charts: {
        categories: Array.from(categoryMap.entries()).map(([name, count]) => ({ name, count })),
        severities: Object.entries(severityMap).map(([name, count]) => ({ name, count })),
        riskTrend,
      },
      recentIncidents: incidents.slice(0, 5),
      recentTimeline,
      notifications,
    });
  });

  app.post('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res: Response) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    res.json({ ok: true });
  });

  // ---------------- INCIDENTS, AI TRIAGE, CHECKLIST, TIMELINE, NOTES, ATTACHMENTS ----------------

  app.get('/api/incidents', requireAuth, (req: AuthedRequest, res: Response) => {
    const rows = db
      .prepare('SELECT * FROM incidents WHERE user_id = ? ORDER BY created_at DESC')
      .all(req.user!.id);
    const incidents = rows.map((row) => {
      const formatted = formatIncidentRow(row);
      const taskCounts = db
        .prepare('SELECT COUNT(*) as total, COALESCE(SUM(is_completed), 0) as completed FROM checklist_tasks WHERE incident_id = ?')
        .get(formatted.id) as { total: number; completed: number };
      return {
        ...formatted,
        tasksTotal: taskCounts.total,
        tasksCompleted: taskCounts.completed,
      };
    });
    res.json({ incidents });
  });

  app.post('/api/incidents', aiLimiter, requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const title = sanitizeSingleLine(req.body?.title, 160);
    const description = sanitizeMultiline(req.body?.description, 6000);
    const channel = sanitizeSingleLine(req.body?.channel || 'General', 64);
    const suspiciousUrl = sanitizeSingleLine(req.body?.suspiciousUrl || '', 1024);
    const suspiciousSender = sanitizeSingleLine(req.body?.suspiciousSender || '', 256);

    if (!description || description.length < 15) {
      res.status(400).json({ error: 'Please provide an incident description of at least 15 characters.' });
      return;
    }

    const incidentId = crypto.randomUUID();
    const now = new Date().toISOString();

    let aiResult = null;
    let aiStatus = 'completed';
    let aiError = '';

    try {
      aiResult = await analyzeIncidentWithAi(
        { title, description, channel, suspiciousUrl, suspiciousSender },
        toAiContext(user)
      );
    } catch (err) {
      aiStatus = 'unavailable';
      aiError = err instanceof Error ? err.message : 'AI analysis service was unavailable.';
    }

    const finalTitle = aiResult?.title || title || 'Reported Security Incident';
    const category = aiResult?.category || 'Pending AI Review';
    const threatType = aiResult?.threatType || (aiStatus === 'unavailable' ? 'Analysis Unavailable' : 'Unclassified');
    const severity = aiResult?.severity || 'Moderate';
    const riskScore = aiResult?.riskScore ?? 0;
    const confidence = aiResult?.confidence ?? 0;

    db.prepare(
      `INSERT INTO incidents (
        id, user_id, title, description, channel, suspicious_url, suspicious_sender,
        category, threat_type, severity, risk_score, confidence, status,
        potential_impact, affected_assets_json, unknown_factors_json,
        immediate_precautions_json, recommended_response_json, recovery_recommendations_json,
        prevention_measures_json, risk_factors_increasing_json, risk_factors_reducing_json,
        ai_status, ai_error, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      incidentId,
      user.id,
      finalTitle,
      description,
      channel,
      suspiciousUrl,
      suspiciousSender,
      category,
      threatType,
      severity,
      riskScore,
      confidence,
      aiResult?.potentialImpact || '',
      JSON.stringify(aiResult?.affectedAssets || []),
      JSON.stringify(aiResult?.unknownFactors || []),
      JSON.stringify(aiResult?.immediatePrecautions || []),
      JSON.stringify(aiResult?.recommendedResponse || []),
      JSON.stringify(aiResult?.recoveryRecommendations || []),
      JSON.stringify(aiResult?.preventionMeasures || []),
      JSON.stringify(aiResult?.riskFactorsIncreasing || []),
      JSON.stringify(aiResult?.riskFactorsReducing || []),
      aiStatus,
      aiError,
      now,
      now
    );

    // Record timeline events
    db.prepare(
      `INSERT INTO timeline_events (id, incident_id, user_id, category, description, actor_name, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      incidentId,
      user.id,
      'Incident Created',
      `Incident reported via ${channel}: "${finalTitle}".`,
      user.preferredName,
      JSON.stringify({ channel }),
      now
    );

    if (aiResult) {
      const t2 = new Date(Date.now() + 10).toISOString();
      db.prepare(
        `INSERT INTO timeline_events (id, incident_id, user_id, category, description, actor_name, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        incidentId,
        user.id,
        'AI Analysis & Risk',
        `AI classified incident as ${category} (${severity}, estimated risk ${riskScore}/100, confidence ${confidence}%).`,
        'SHIELDLY AI',
        JSON.stringify({ category, severity, riskScore, confidence }),
        t2
      );

      // Insert incident-specific checklist tasks
      const t3 = new Date(Date.now() + 20).toISOString();
      aiResult.checklist.forEach((task, index) => {
        db.prepare(
          `INSERT INTO checklist_tasks (
            id, incident_id, user_id, title, priority, phase, explanation, why_it_matters, safe_instructions,
            is_completed, sort_order, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
        ).run(
          crypto.randomUUID(),
          incidentId,
          user.id,
          task.title,
          task.priority,
          task.phase,
          task.explanation,
          task.whyItMatters,
          task.safeInstructions,
          index,
          t3
        );
      });

      db.prepare(
        `INSERT INTO timeline_events (id, incident_id, user_id, category, description, actor_name, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        incidentId,
        user.id,
        'Checklist Created',
        `Generated ${aiResult.checklist.length} incident-specific response checklist actions.`,
        'SHIELDLY AI',
        JSON.stringify({ taskCount: aiResult.checklist.length }),
        t3
      );

      if (severity === 'High' || severity === 'Critical') {
        createNotification(
          crypto.randomUUID(),
          user.id,
          `${severity} Risk Incident Logged`,
          `"${finalTitle}" has an AI-assisted risk score of ${riskScore}/100. Review immediate precautions.`,
          severity === 'Critical' ? 'Critical' : 'Warning'
        );
      }
    } else {
      db.prepare(
        `INSERT INTO timeline_events (id, incident_id, user_id, category, description, actor_name, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        incidentId,
        user.id,
        'AI Unavailable',
        `AI analysis could not be completed: ${aiError}`,
        'System',
        JSON.stringify({ aiError }),
        new Date(Date.now() + 10).toISOString()
      );
    }

    recordAudit(crypto.randomUUID(), user.id, 'incident', incidentId, 'INCIDENT_CREATED', { aiStatus, severity });

    const createdRow = db.prepare('SELECT * FROM incidents WHERE id = ?').get(incidentId)!;
    res.status(201).json({ incident: formatIncidentRow(createdRow) });
  });

  app.post('/api/incidents/:id/reanalyze', aiLimiter, requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const row = db.prepare('SELECT * FROM incidents WHERE id = ? AND user_id = ?').get(req.params.id, user.id);
    if (!row) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }

    try {
      const aiResult = await analyzeIncidentWithAi(
        {
          title: String(row.title),
          description: String(row.description),
          channel: String(row.channel),
          suspiciousUrl: String(row.suspicious_url || ''),
          suspiciousSender: String(row.suspicious_sender || ''),
        },
        toAiContext(user)
      );

      const now = new Date().toISOString();
      db.prepare(
        `UPDATE incidents SET
          category = ?, threat_type = ?, severity = ?, risk_score = ?, confidence = ?,
          potential_impact = ?, affected_assets_json = ?, unknown_factors_json = ?,
          immediate_precautions_json = ?, recommended_response_json = ?, recovery_recommendations_json = ?,
          prevention_measures_json = ?, risk_factors_increasing_json = ?, risk_factors_reducing_json = ?,
          ai_status = 'completed', ai_error = '', updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        aiResult.category,
        aiResult.threatType,
        aiResult.severity,
        aiResult.riskScore,
        aiResult.confidence,
        aiResult.potentialImpact,
        JSON.stringify(aiResult.affectedAssets),
        JSON.stringify(aiResult.unknownFactors),
        JSON.stringify(aiResult.immediatePrecautions),
        JSON.stringify(aiResult.recommendedResponse),
        JSON.stringify(aiResult.recoveryRecommendations),
        JSON.stringify(aiResult.preventionMeasures),
        JSON.stringify(aiResult.riskFactorsIncreasing),
        JSON.stringify(aiResult.riskFactorsReducing),
        now,
        req.params.id,
        user.id
      );

      const existingTasks = db.prepare('SELECT COUNT(*) as c FROM checklist_tasks WHERE incident_id = ?').get(req.params.id) as {
        c: number;
      };
      if (existingTasks.c === 0) {
        aiResult.checklist.forEach((task, index) => {
          db.prepare(
            `INSERT INTO checklist_tasks (
              id, incident_id, user_id, title, priority, phase, explanation, why_it_matters, safe_instructions,
              is_completed, sort_order, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
          ).run(
            crypto.randomUUID(),
            req.params.id,
            user.id,
            task.title,
            task.priority,
            task.phase,
            task.explanation,
            task.whyItMatters,
            task.safeInstructions,
            index,
            now
          );
        });
      }

      db.prepare(
        `INSERT INTO timeline_events (id, incident_id, user_id, category, description, actor_name, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        req.params.id,
        user.id,
        'AI Analysis & Risk',
        `AI re-analysis completed: ${aiResult.category} (${aiResult.severity}, risk ${aiResult.riskScore}/100).`,
        'SHIELDLY AI',
        JSON.stringify({ riskScore: aiResult.riskScore }),
        now
      );

      const updated = db.prepare('SELECT * FROM incidents WHERE id = ?').get(req.params.id)!;
      res.json({ incident: formatIncidentRow(updated) });
    } catch (err) {
      const status = err instanceof AiServiceError ? err.statusCode : 502;
      res.status(status).json({ error: err instanceof Error ? err.message : 'AI re-analysis failed.' });
    }
  });

  app.get('/api/incidents/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.user!.id;
    const row = db.prepare('SELECT * FROM incidents WHERE id = ? AND user_id = ?').get(req.params.id, userId);
    if (!row) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }

    const tasks = db
      .prepare('SELECT * FROM checklist_tasks WHERE incident_id = ? AND user_id = ? ORDER BY sort_order ASC, created_at ASC')
      .all(req.params.id, userId)
      .map((t) => ({
        id: String(t.id),
        incidentId: String(t.incident_id),
        title: String(t.title),
        priority: String(t.priority),
        phase: String(t.phase),
        explanation: String(t.explanation),
        whyItMatters: String(t.why_it_matters),
        safeInstructions: String(t.safe_instructions),
        isCompleted: Number(t.is_completed) === 1,
        completedAt: t.completed_at ? String(t.completed_at) : null,
        notes: String(t.notes || ''),
        dueDate: t.due_date ? String(t.due_date) : null,
        createdAt: String(t.created_at),
      }));

    const timeline = db
      .prepare('SELECT * FROM timeline_events WHERE incident_id = ? AND user_id = ? ORDER BY created_at DESC')
      .all(req.params.id, userId)
      .map((ev) => ({
        id: String(ev.id),
        incidentId: String(ev.incident_id),
        category: String(ev.category),
        description: String(ev.description),
        actorName: String(ev.actor_name),
        createdAt: String(ev.created_at),
      }));

    const notes = db
      .prepare('SELECT * FROM incident_notes WHERE incident_id = ? AND user_id = ? ORDER BY created_at DESC')
      .all(req.params.id, userId)
      .map((n) => ({
        id: String(n.id),
        content: String(n.content),
        createdAt: String(n.created_at),
      }));

    const attachments = db
      .prepare('SELECT * FROM attachments WHERE incident_id = ? AND user_id = ? ORDER BY created_at DESC')
      .all(req.params.id, userId)
      .map((a) => ({
        id: String(a.id),
        originalName: String(a.original_name),
        mimeType: String(a.mime_type),
        sizeBytes: Number(a.size_bytes),
        sha256Hash: String(a.sha256_hash),
        createdAt: String(a.created_at),
      }));

    res.json({
      incident: formatIncidentRow(row),
      tasks,
      timeline,
      notes,
      attachments,
    });
  });

  app.patch('/api/incidents/:id/status', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const status = sanitizeSingleLine(req.body?.status, 32);
    if (!['Active', 'Contained', 'Recovering', 'Resolved', 'Closed'].includes(status)) {
      res.status(400).json({ error: 'Invalid status value.' });
      return;
    }

    const row = db.prepare('SELECT * FROM incidents WHERE id = ? AND user_id = ?').get(req.params.id, user.id);
    if (!row) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }

    const now = new Date().toISOString();
    const closedAt = status === 'Resolved' || status === 'Closed' ? now : null;
    db.prepare('UPDATE incidents SET status = ?, updated_at = ?, closed_at = ? WHERE id = ? AND user_id = ?').run(
      status,
      now,
      closedAt,
      req.params.id,
      user.id
    );

    db.prepare(
      `INSERT INTO timeline_events (id, incident_id, user_id, category, description, actor_name, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      req.params.id,
      user.id,
      status === 'Resolved' || status === 'Closed' ? 'Incident Closure' : 'Status Change',
      `Incident status changed from "${String(row.status)}" to "${status}".`,
      user.preferredName,
      JSON.stringify({ previousStatus: row.status, newStatus: status }),
      now
    );

    recordAudit(crypto.randomUUID(), user.id, 'incident', String(req.params.id), 'STATUS_CHANGED', {
      from: row.status,
      to: status,
    });

    const updated = db.prepare('SELECT * FROM incidents WHERE id = ?').get(req.params.id)!;
    res.json({ incident: formatIncidentRow(updated) });
  });

  app.patch('/api/checklist/:taskId', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const task = db.prepare('SELECT * FROM checklist_tasks WHERE id = ? AND user_id = ?').get(req.params.taskId, user.id);
    if (!task) {
      res.status(404).json({ error: 'Checklist task not found.' });
      return;
    }

    const isCompleted = typeof req.body?.isCompleted === 'boolean' ? req.body.isCompleted : Number(task.is_completed) === 1;
    const notes = req.body?.notes !== undefined ? sanitizeMultiline(req.body.notes, 1000) : String(task.notes || '');
    const dueDate = req.body?.dueDate !== undefined ? sanitizeSingleLine(req.body.dueDate, 32) || null : task.due_date;
    const now = new Date().toISOString();
    const completedAt = isCompleted ? String(task.completed_at || now) : null;

    db.prepare('UPDATE checklist_tasks SET is_completed = ?, completed_at = ?, notes = ?, due_date = ? WHERE id = ? AND user_id = ?').run(
      isCompleted ? 1 : 0,
      completedAt,
      notes,
      dueDate,
      req.params.taskId,
      user.id
    );

    if (typeof req.body?.isCompleted === 'boolean' && req.body.isCompleted !== (Number(task.is_completed) === 1)) {
      db.prepare(
        `INSERT INTO timeline_events (id, incident_id, user_id, category, description, actor_name, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        String(task.incident_id),
        user.id,
        'Checklist Update',
        isCompleted ? `Completed action: "${String(task.title)}".` : `Reopened action: "${String(task.title)}".`,
        user.preferredName,
        JSON.stringify({ taskId: task.id, isCompleted }),
        now
      );
    }

    res.json({
      task: {
        id: String(task.id),
        incidentId: String(task.incident_id),
        title: String(task.title),
        priority: String(task.priority),
        phase: String(task.phase),
        explanation: String(task.explanation),
        whyItMatters: String(task.why_it_matters),
        safeInstructions: String(task.safe_instructions),
        isCompleted,
        completedAt,
        notes,
        dueDate: dueDate ? String(dueDate) : null,
        createdAt: String(task.created_at),
      },
    });
  });

  app.post('/api/incidents/:id/notes', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const incident = db.prepare('SELECT id FROM incidents WHERE id = ? AND user_id = ?').get(req.params.id, user.id);
    if (!incident) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }

    const content = sanitizeMultiline(req.body?.content, 3000);
    if (!content) {
      res.status(400).json({ error: 'Note content cannot be empty.' });
      return;
    }

    const noteId = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare('INSERT INTO incident_notes (id, incident_id, user_id, content, created_at) VALUES (?, ?, ?, ?, ?)').run(
      noteId,
      req.params.id,
      user.id,
      content,
      now
    );

    db.prepare(
      `INSERT INTO timeline_events (id, incident_id, user_id, category, description, actor_name, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      req.params.id,
      user.id,
      'Note Added',
      `Added incident note (${content.slice(0, 80)}${content.length > 80 ? '...' : ''}).`,
      user.preferredName,
      JSON.stringify({ noteId }),
      now
    );

    res.status(201).json({ note: { id: noteId, content, createdAt: now } });
  });

  app.post('/api/incidents/:id/attachments', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const incident = db.prepare('SELECT id FROM incidents WHERE id = ? AND user_id = ?').get(req.params.id, user.id);
    if (!incident) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }

    upload.single('file')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'File upload failed.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No file provided.' });
        return;
      }

      const fileBuffer = fs.readFileSync(req.file.path);
      const sha256Hash = crypto.createHash('sha256').update(fileBuffer).digest('hex');
      const attId = crypto.randomUUID();
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO attachments (id, incident_id, user_id, original_name, stored_name, mime_type, size_bytes, sha256_hash, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        attId,
        req.params.id,
        user.id,
        sanitizeSingleLine(req.file.originalname, 200),
        req.file.filename,
        req.file.mimetype,
        req.file.size,
        sha256Hash,
        now
      );

      db.prepare(
        `INSERT INTO timeline_events (id, incident_id, user_id, category, description, actor_name, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        req.params.id,
        user.id,
        'Evidence Uploaded',
        `Attached evidence file "${sanitizeSingleLine(req.file.originalname, 120)}" (${req.file.size} bytes).`,
        user.preferredName,
        JSON.stringify({ attachmentId: attId, sha256Hash }),
        now
      );

      res.status(201).json({
        attachment: {
          id: attId,
          originalName: sanitizeSingleLine(req.file.originalname, 200),
          mimeType: req.file.mimetype,
          sizeBytes: req.file.size,
          sha256Hash,
          createdAt: now,
        },
      });
    });
  });

  app.get('/api/attachments/:id/download', requireAuth, (req: AuthedRequest, res: Response) => {
    const att = db
      .prepare('SELECT * FROM attachments WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user!.id);
    if (!att) {
      res.status(404).json({ error: 'Attachment not found.' });
      return;
    }

    try {
      const safePath = resolveSafeUploadPath(UPLOAD_DIR, String(att.stored_name));
      if (!fs.existsSync(safePath)) {
        res.status(404).json({ error: 'Stored file not found.' });
        return;
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.download(safePath, String(att.original_name));
    } catch {
      res.status(400).json({ error: 'Invalid file reference.' });
    }
  });

  app.get('/api/incidents/:id/report.pdf', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const row = db.prepare('SELECT * FROM incidents WHERE id = ? AND user_id = ?').get(req.params.id, user.id);
    if (!row) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }

    const inc = formatIncidentRow(row);
    const tasks = db
      .prepare('SELECT * FROM checklist_tasks WHERE incident_id = ? AND user_id = ? ORDER BY sort_order ASC')
      .all(req.params.id, user.id)
      .map((t) => ({
        title: String(t.title),
        priority: String(t.priority),
        phase: String(t.phase),
        isCompleted: Number(t.is_completed) === 1,
        completedAt: t.completed_at ? String(t.completed_at) : null,
        notes: String(t.notes || ''),
      }));

    const timeline = db
      .prepare('SELECT * FROM timeline_events WHERE incident_id = ? AND user_id = ? ORDER BY created_at ASC')
      .all(req.params.id, user.id)
      .map((e) => ({
        createdAt: String(e.created_at),
        category: String(e.category),
        description: String(e.description),
        actorName: String(e.actor_name),
      }));

    const notes = db
      .prepare('SELECT * FROM incident_notes WHERE incident_id = ? AND user_id = ? ORDER BY created_at ASC')
      .all(req.params.id, user.id)
      .map((n) => ({
        createdAt: String(n.created_at),
        content: String(n.content),
      }));

    recordAudit(crypto.randomUUID(), user.id, 'incident', inc.id, 'PDF_REPORT_GENERATED', {});

    streamIncidentPdfReport(res, {
      incident: inc,
      user: {
        preferredName: user.preferredName,
        email: user.email,
        userCategory: user.userCategory,
        country: user.country,
        isMinor: user.isMinor,
      },
      tasks,
      timeline,
      notes,
    });
  });

  app.get('/api/timeline', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.user!.id;
    const incidentId = sanitizeSingleLine(req.query.incidentId, 64);
    const category = sanitizeSingleLine(req.query.category, 64);

    let sql = `
      SELECT t.*, i.title as incident_title
      FROM timeline_events t
      JOIN incidents i ON i.id = t.incident_id
      WHERE t.user_id = ?
    `;
    const params: unknown[] = [userId];

    if (incidentId) {
      sql += ' AND t.incident_id = ?';
      params.push(incidentId);
    }
    if (category) {
      sql += ' AND t.category = ?';
      params.push(category);
    }
    sql += ' ORDER BY t.created_at DESC LIMIT 200';

    const events = db.prepare(sql).all(...params).map((r) => ({
      id: String(r.id),
      incidentId: String(r.incident_id),
      incidentTitle: String(r.incident_title),
      category: String(r.category),
      description: String(r.description),
      actorName: String(r.actor_name),
      createdAt: String(r.created_at),
    }));

    const auditLogs = db
      .prepare('SELECT * FROM audit_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(userId)
      .map((a) => ({
        id: String(a.id),
        entityType: String(a.entity_type),
        entityId: String(a.entity_id),
        action: String(a.action),
        details: parseJsonObject<Record<string, unknown>>(a.details_json, {}),
        createdAt: String(a.created_at),
      }));

    res.json({ events, auditLogs });
  });

  // ---------------- URL CHECKER ----------------

  app.get('/api/url-scans', requireAuth, (req: AuthedRequest, res: Response) => {
    const rows = db
      .prepare('SELECT * FROM url_scans WHERE user_id = ? ORDER BY scanned_at DESC LIMIT 25')
      .all(req.user!.id)
      .map((r) => ({
        id: String(r.id),
        submittedUrl: String(r.submitted_url),
        normalizedUrl: String(r.normalized_url),
        domain: String(r.domain),
        classification: String(r.classification),
        riskScore: Number(r.risk_score),
        confidence: Number(r.confidence),
        reputationSummary: String(r.reputation_summary),
        warningSigns: parseJsonArray(r.warning_signs_json),
        checksPerformed: parseJsonObject<unknown[]>(r.checks_performed_json, []),
        sourcesUsed: parseJsonArray(r.sources_used_json),
        precautions: parseJsonArray(r.precautions_json),
        analysisDetails: String(r.analysis_details),
        scannedAt: String(r.scanned_at),
      }));
    res.json({ scans: rows });
  });

  app.post('/api/url-check', aiLimiter, requireAuth, async (req: AuthedRequest, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const validated = await validateAndResolveExternalUrl(rawUrl);

    if (!validated.valid || !validated.parsed || !validated.normalizedUrl || !validated.hostname) {
      res.status(400).json({ error: validated.error || 'Invalid URL provided.' });
      return;
    }

    const { structural, providers } = await analyzeUrlStructureAndReputation(validated);

    let aiAssessment = null;
    let aiUnavailableReason = '';
    try {
      aiAssessment = await analyzeUrlContextWithAi(
        {
          submittedUrl: rawUrl.trim(),
          normalizedUrl: validated.normalizedUrl,
          dnsStatus: validated.dnsStatus || 'unresolved',
          resolvedIps: validated.resolvedIps || [],
          structural,
          providers,
        },
        toAiContext(req.user!)
      );
    } catch (err) {
      aiUnavailableReason = err instanceof Error ? err.message : 'AI contextual analysis unavailable.';
    }

    const providerThreatHit = providers.some(
      (p) => p.status === 'checked' && (p.verdict.includes('Threat Match') || p.verdict.includes('Malware') || p.verdict.includes('Flagged malicious'))
    );
    const activeExternalChecks = providers.filter((p) => p.status === 'checked').map((p) => p.provider);

    // Fallback conservative summary ONLY if Gemini AI failed, strictly labeling AI as unavailable
    const classification =
      aiAssessment?.classification ||
      (providerThreatHit
        ? 'Malicious'
        : structural.structuralWarnings.length > 0
          ? 'Suspicious'
          : structural.isReservedDocumentationDomain
            ? 'No Known Threat Found'
            : 'Inconclusive');

    const riskScore =
      aiAssessment?.riskScore ??
      (providerThreatHit ? 92 : Math.min(85, structural.structuralWarnings.length * 22 + (structural.isReservedDocumentationDomain ? 5 : 20)));
    const confidence = aiAssessment?.confidence ?? (activeExternalChecks.length > 0 ? 50 : 30);

    const reputationSummary =
      aiAssessment?.reputationSummary ||
      `Structural & TLS inspection completed. AI contextual assessment unavailable (${aiUnavailableReason}). ${
        activeExternalChecks.length > 0
          ? `Checked feeds: ${activeExternalChecks.join(', ')}.`
          : 'No external threat-intelligence API feeds were available.'
      }`;

    const analysisDetails =
      aiAssessment?.analysisDetails ||
      `Verified checks: URL parsing, DNS (${validated.dnsStatus}), TLS (${structural.tlsCheck.status}). ${
        aiUnavailableReason ? `AI limitation: ${aiUnavailableReason}` : ''
      }`;

    const warningSigns = aiAssessment?.warningSigns || structural.structuralWarnings;
    const precautions =
      aiAssessment?.precautions && aiAssessment.precautions.length > 0
        ? aiAssessment.precautions
        : [
            'Do not enter credentials, payment details, or OTP codes unless you independently verified the official domain.',
            'Navigate directly by typing the official website address or using a saved bookmark.',
          ];

    const sourcesUsed = [
      'SHIELDLY Structural & Homograph Inspector',
      `DNS Resolution (${validated.dnsStatus})`,
      `TLS Handshake (${structural.tlsCheck.status})`,
      ...providers.map((p) => `${p.provider} (${p.status})`),
      aiAssessment ? 'Gemini AI Contextual Analyzer' : 'Gemini AI Contextual Analyzer (unavailable)',
    ];

    const scanId = crypto.randomUUID();
    const scannedAt = new Date().toISOString();

    db.prepare(
      `INSERT INTO url_scans (
        id, user_id, submitted_url, normalized_url, domain, classification, risk_score, confidence,
        reputation_summary, warning_signs_json, checks_performed_json, sources_used_json, precautions_json,
        analysis_details, scanned_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      scanId,
      req.user!.id,
      rawUrl.trim(),
      validated.normalizedUrl,
      validated.hostname,
      classification,
      riskScore,
      confidence,
      reputationSummary,
      JSON.stringify(warningSigns),
      JSON.stringify({ structural, providers }),
      JSON.stringify(sourcesUsed),
      JSON.stringify(precautions),
      analysisDetails,
      scannedAt
    );

    res.json({
      scan: {
        id: scanId,
        submittedUrl: rawUrl.trim(),
        normalizedUrl: validated.normalizedUrl,
        domain: validated.hostname,
        classification,
        riskScore,
        confidence,
        reputationSummary,
        warningSigns,
        checksPerformed: { structural, providers },
        sourcesUsed,
        precautions,
        analysisDetails,
        aiAvailable: Boolean(aiAssessment),
        aiUnavailableReason,
        scannedAt,
      },
    });
  });

  // ---------------- EMAIL & MESSAGE ANALYZER ----------------

  app.get('/api/email-analyses', requireAuth, (req: AuthedRequest, res: Response) => {
    const rows = db
      .prepare('SELECT * FROM email_analyses WHERE user_id = ? ORDER BY analyzed_at DESC LIMIT 20')
      .all(req.user!.id)
      .map((r) => ({
        id: String(r.id),
        channel: String(r.channel),
        sender: String(r.sender || ''),
        subject: String(r.subject || ''),
        contentExcerpt: String(r.content_excerpt),
        classification: String(r.classification),
        riskScore: Number(r.risk_score),
        confidence: Number(r.confidence),
        suspiciousPhrases: parseJsonArray(r.suspicious_phrases_json),
        reasons: parseJsonArray(r.reasons_json),
        extractedUrls: parseJsonArray(r.extracted_urls_json),
        precautions: parseJsonArray(r.precautions_json),
        summary: String(r.summary),
        analyzedAt: String(r.analyzed_at),
      }));
    res.json({ analyses: rows });
  });

  app.post('/api/email-check', aiLimiter, requireAuth, async (req: AuthedRequest, res: Response) => {
    const channel = sanitizeSingleLine(req.body?.channel || 'Email', 48);
    const sender = sanitizeSingleLine(req.body?.sender || '', 256);
    const subject = sanitizeSingleLine(req.body?.subject || '', 256);
    const content = sanitizeMultiline(req.body?.content, 8000);

    if (!content || content.length < 10) {
      res.status(400).json({ error: 'Please paste at least 10 characters of the suspicious message or email.' });
      return;
    }

    try {
      const result = await analyzeEmailOrMessageWithAi({ channel, sender, subject, content }, toAiContext(req.user!));
      const id = crypto.randomUUID();
      const analyzedAt = new Date().toISOString();

      db.prepare(
        `INSERT INTO email_analyses (
          id, user_id, channel, sender, subject, content_excerpt, classification, risk_score, confidence,
          suspicious_phrases_json, reasons_json, extracted_urls_json, precautions_json, summary, analyzed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        req.user!.id,
        channel,
        sender,
        subject,
        content.slice(0, 320),
        result.classification,
        result.riskScore,
        result.confidence,
        JSON.stringify(result.suspiciousPhrases),
        JSON.stringify(result.reasons),
        JSON.stringify(result.extractedUrls),
        JSON.stringify(result.precautions),
        result.summary,
        analyzedAt
      );

      res.json({
        analysis: {
          id,
          channel,
          sender,
          subject,
          contentExcerpt: content.slice(0, 320),
          ...result,
          analyzedAt,
        },
      });
    } catch (err) {
      const status = err instanceof AiServiceError ? err.statusCode : 502;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Email analysis failed.' });
    }
  });

  // ---------------- AI CHAT ASSISTANT ----------------

  app.get('/api/chat/conversations', requireAuth, (req: AuthedRequest, res: Response) => {
    const convs = db
      .prepare('SELECT * FROM chat_conversations WHERE user_id = ? ORDER BY updated_at DESC')
      .all(req.user!.id)
      .map((c) => ({
        id: String(c.id),
        incidentId: c.incident_id ? String(c.incident_id) : null,
        title: String(c.title),
        createdAt: String(c.created_at),
        updatedAt: String(c.updated_at),
      }));
    res.json({ conversations: convs });
  });

  app.get('/api/chat/conversations/:id/messages', requireAuth, (req: AuthedRequest, res: Response) => {
    const conv = db
      .prepare('SELECT * FROM chat_conversations WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user!.id);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const messages = db
      .prepare('SELECT * FROM chat_messages WHERE conversation_id = ? AND user_id = ? ORDER BY created_at ASC')
      .all(req.params.id, req.user!.id)
      .map((m) => ({
        id: String(m.id),
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content),
        createdAt: String(m.created_at),
      }));
    res.json({ messages });
  });

  app.post('/api/chat', aiLimiter, requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const message = sanitizeMultiline(req.body?.message, 3000);
    const requestedConvId = sanitizeSingleLine(req.body?.conversationId || '', 64);
    const incidentId = sanitizeSingleLine(req.body?.incidentId || '', 64) || null;

    if (!message) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    let conversationId = requestedConvId;
    const now = new Date().toISOString();

    if (conversationId) {
      const existingConv = db
        .prepare('SELECT * FROM chat_conversations WHERE id = ? AND user_id = ?')
        .get(conversationId, user.id);
      if (!existingConv) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
    } else {
      conversationId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO chat_conversations (id, user_id, incident_id, title, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(conversationId, user.id, incidentId, message.slice(0, 60), now, now);
    }

    let incidentContext = null;
    const activeIncidentId =
      incidentId ||
      (db.prepare('SELECT incident_id FROM chat_conversations WHERE id = ?').get(conversationId)?.incident_id as string | null);

    if (activeIncidentId) {
      const incRow = db.prepare('SELECT * FROM incidents WHERE id = ? AND user_id = ?').get(activeIncidentId, user.id);
      if (incRow) {
        incidentContext = {
          id: String(incRow.id),
          title: String(incRow.title),
          category: String(incRow.category),
          severity: String(incRow.severity),
          riskScore: Number(incRow.risk_score),
          status: String(incRow.status),
          description: String(incRow.description),
        };
      }
    }

    const pastMessages = db
      .prepare('SELECT role, content FROM chat_messages WHERE conversation_id = ? AND user_id = ? ORDER BY created_at ASC')
      .all(conversationId, user.id)
      .map((m) => ({
        role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
        content: String(m.content),
      }));

    try {
      const reply = await generateChatReplyWithAi(pastMessages, message, toAiContext(user), incidentContext);
      const userMsgId = crypto.randomUUID();
      const assistantMsgId = crypto.randomUUID();
      const replyAt = new Date(Date.now() + 5).toISOString();

      db.prepare(
        'INSERT INTO chat_messages (id, conversation_id, user_id, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(userMsgId, conversationId, user.id, 'user', message, now);

      db.prepare(
        'INSERT INTO chat_messages (id, conversation_id, user_id, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(assistantMsgId, conversationId, user.id, 'assistant', reply, replyAt);

      db.prepare('UPDATE chat_conversations SET updated_at = ? WHERE id = ?').run(replyAt, conversationId);

      res.json({
        conversationId,
        userMessage: { id: userMsgId, role: 'user', content: message, createdAt: now },
        assistantMessage: { id: assistantMsgId, role: 'assistant', content: reply, createdAt: replyAt },
      });
    } catch (err) {
      const status = err instanceof AiServiceError ? err.statusCode : 502;
      res.status(status).json({ error: err instanceof Error ? err.message : 'AI assistant failed to respond.' });
    }
  });

  // ---------------- SECURITY HEALTH SCORE ----------------

  app.get('/api/security-health', requireAuth, (req: AuthedRequest, res: Response) => {
    const history = db
      .prepare('SELECT * FROM security_health_assessments WHERE user_id = ? ORDER BY created_at DESC LIMIT 10')
      .all(req.user!.id)
      .map((h) => ({
        id: String(h.id),
        overallScore: Number(h.overall_score),
        answers: parseJsonObject<Record<string, string>>(h.answers_json, {}),
        categoryScores: parseJsonObject<unknown[]>(h.category_scores_json, []),
        strengths: parseJsonArray(h.strengths_json),
        weaknesses: parseJsonArray(h.weaknesses_json),
        recommendations: parseJsonArray(h.recommendations_json),
        createdAt: String(h.created_at),
      }));

    const baseline =
      history.length > 0
        ? history[0]
        : {
            id: null,
            answers: {
              mfaEnabled: 'unknown',
              uniquePasswords: 'unknown',
              softwareUpdates: 'unknown',
              recoveryConfigured: 'unknown',
              phishingVerification: 'unknown',
              privacySettings: 'unknown',
            },
            ...computeSecurityHealthScore(req.user!.id, {}),
            createdAt: null,
          };

    res.json({ current: baseline, history });
  });

  app.post('/api/security-health', requireAuth, (req: AuthedRequest, res: Response) => {
    const answersRaw = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
    const allowedKeys = [
      'mfaEnabled',
      'uniquePasswords',
      'softwareUpdates',
      'recoveryConfigured',
      'phishingVerification',
      'privacySettings',
    ];
    const cleanAnswers: Record<string, string> = {};
    for (const k of allowedKeys) {
      const v = String((answersRaw as Record<string, unknown>)[k] || 'unknown');
      cleanAnswers[k] = ['yes', 'partial', 'no', 'unknown'].includes(v) ? v : 'unknown';
    }

    const result = computeSecurityHealthScore(req.user!.id, cleanAnswers);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO security_health_assessments (
        id, user_id, overall_score, answers_json, category_scores_json, strengths_json, weaknesses_json, recommendations_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      result.overallScore,
      JSON.stringify(cleanAnswers),
      JSON.stringify(result.categoryScores),
      JSON.stringify(result.strengths),
      JSON.stringify(result.weaknesses),
      JSON.stringify(result.recommendations),
      now
    );

    recordAudit(crypto.randomUUID(), req.user!.id, 'security_health', id, 'HEALTH_ASSESSED', {
      overallScore: result.overallScore,
    });

    res.status(201).json({
      assessment: {
        id,
        answers: cleanAnswers,
        ...result,
        createdAt: now,
      },
    });
  });

  // ---------------- TRUSTED CONTACTS & ORGANISATION CIRCLE ----------------

  app.get('/api/contacts', requireAuth, (req: AuthedRequest, res: Response) => {
    const contacts = db
      .prepare('SELECT * FROM contacts WHERE user_id = ? ORDER BY is_trusted_adult DESC, created_at DESC')
      .all(req.user!.id)
      .map((c) => ({
        id: String(c.id),
        name: String(c.name),
        relationship: String(c.relationship),
        organization: String(c.organization || ''),
        email: String(c.email || ''),
        phone: String(c.phone || ''),
        isTrustedAdult: Number(c.is_trusted_adult) === 1,
        notifyConsent: Number(c.notify_consent) === 1,
        notes: String(c.notes || ''),
        createdAt: String(c.created_at),
      }));
    res.json({ contacts });
  });

  app.post('/api/contacts', requireAuth, (req: AuthedRequest, res: Response) => {
    const name = sanitizeSingleLine(req.body?.name, 100);
    const relationship = sanitizeSingleLine(req.body?.relationship, 80);
    const organization = sanitizeSingleLine(req.body?.organization || '', 120);
    const email = sanitizeSingleLine(req.body?.email || '', 160);
    const phone = sanitizeSingleLine(req.body?.phone || '', 40);
    const isTrustedAdult = Boolean(req.body?.isTrustedAdult);
    const notifyConsent = Boolean(req.body?.notifyConsent);
    const notes = sanitizeMultiline(req.body?.notes || '', 500);

    if (!name || !relationship) {
      res.status(400).json({ error: 'Contact name and relationship are required.' });
      return;
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO contacts (id, user_id, name, relationship, organization, email, phone, is_trusted_adult, notify_consent, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, req.user!.id, name, relationship, organization, email, phone, isTrustedAdult ? 1 : 0, notifyConsent ? 1 : 0, notes, now);

    res.status(201).json({
      contact: { id, name, relationship, organization, email, phone, isTrustedAdult, notifyConsent, notes, createdAt: now },
    });
  });

  app.delete('/api/contacts/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    db.prepare('DELETE FROM contacts WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    res.json({ ok: true });
  });

  // ---------------- QUIZ PROGRESS ----------------

  app.get('/api/quiz-progress', requireAuth, (req: AuthedRequest, res: Response) => {
    const rows = db
      .prepare('SELECT * FROM quiz_progress WHERE user_id = ? ORDER BY completed_at DESC')
      .all(req.user!.id)
      .map((r) => ({
        id: String(r.id),
        moduleId: String(r.module_id),
        difficulty: String(r.difficulty),
        score: Number(r.score),
        totalQuestions: Number(r.total_questions),
        badges: parseJsonArray(r.badges_json),
        completedAt: String(r.completed_at),
      }));
    res.json({ progress: rows });
  });

  app.post('/api/quiz-progress', requireAuth, (req: AuthedRequest, res: Response) => {
    const moduleId = sanitizeSingleLine(req.body?.moduleId, 64);
    const difficulty = sanitizeSingleLine(req.body?.difficulty || 'Beginner', 32);
    const score = Math.max(0, Number(req.body?.score || 0));
    const totalQuestions = Math.max(1, Number(req.body?.totalQuestions || 1));

    if (!moduleId) {
      res.status(400).json({ error: 'moduleId is required.' });
      return;
    }

    const ratio = score / totalQuestions;
    const badges: string[] = [];
    if (ratio === 1) badges.push('Perfect Detection');
    else if (ratio >= 0.75) badges.push('Phishing Defender');
    if (difficulty === 'Advanced' && ratio >= 0.75) badges.push('Threat Analyst');

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO quiz_progress (id, user_id, module_id, difficulty, score, total_questions, badges_json, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, req.user!.id, moduleId, difficulty, score, totalQuestions, JSON.stringify(badges), now);

    res.status(201).json({
      entry: { id, moduleId, difficulty, score, totalQuestions, badges, completedAt: now },
    });
  });

  // ---------------- ADMIN ACCESS & AGGREGATED STATISTICS ----------------

  app.get('/api/admin/bootstrap-status', requireAuth, (req: AuthedRequest, res: Response) => {
    const envPasscode = process.env.SHIELDLY_ADMIN_PASSCODE?.trim();
    const dbSetting = db.prepare("SELECT value FROM system_settings WHERE key = 'admin_passcode_hash'").get();
    res.json({
      isAdmin: req.user!.role === 'admin',
      envConfigured: Boolean(envPasscode),
      claimed: Boolean(dbSetting),
    });
  });

  app.post('/api/admin/claim', requireAuth, (req: AuthedRequest, res: Response) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 8) {
      res.status(400).json({ error: 'Admin passcode must be at least 8 characters.' });
      return;
    }

    const envPasscode = process.env.SHIELDLY_ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      if (!safeCompareStrings(passcode, envPasscode)) {
        res.status(403).json({ error: 'Invalid administrator passcode.' });
        return;
      }
      db.prepare('UPDATE users SET role = ? WHERE id = ?').run('admin', req.user!.id);
      recordAudit(crypto.randomUUID(), req.user!.id, 'admin', req.user!.id, 'ADMIN_ROLE_VERIFIED', {});
      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id)!;
      res.json({ user: rowToAuthUser(updated) });
      return;
    }

    const existingHashRow = db.prepare("SELECT value FROM system_settings WHERE key = 'admin_passcode_hash'").get();
    if (!existingHashRow) {
      // First-run atomic claim
      const hash = hashPassword(passcode);
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO system_settings (key, value, updated_at) VALUES ('admin_passcode_hash', ?, ?)`
      ).run(hash, now);
      db.prepare('UPDATE users SET role = ? WHERE id = ?').run('admin', req.user!.id);
      recordAudit(crypto.randomUUID(), req.user!.id, 'admin', req.user!.id, 'ADMIN_CLAIMED_FIRST_RUN', {});
      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id)!;
      res.json({ user: rowToAuthUser(updated) });
      return;
    }

    if (!verifyPassword(passcode, String(existingHashRow.value))) {
      res.status(403).json({ error: 'Invalid administrator passcode.' });
      return;
    }

    db.prepare('UPDATE users SET role = ? WHERE id = ?').run('admin', req.user!.id);
    recordAudit(crypto.randomUUID(), req.user!.id, 'admin', req.user!.id, 'ADMIN_ELEVATED', {});
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id)!;
    res.json({ user: rowToAuthUser(updated) });
  });

  app.get('/api/admin/stats', requireAuth, requireAdmin, (_req: AuthedRequest, res: Response) => {
    // Strictly aggregated organization statistics — NEVER returns private incident descriptions, emails, or attachments
    const totalUsers = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
    const totalIncidents = (db.prepare('SELECT COUNT(*) as c FROM incidents').get() as { c: number }).c;
    const activeIncidents = (
      db.prepare("SELECT COUNT(*) as c FROM incidents WHERE status NOT IN ('Resolved', 'Closed')").get() as { c: number }
    ).c;
    const resolvedIncidents = (
      db.prepare("SELECT COUNT(*) as c FROM incidents WHERE status IN ('Resolved', 'Closed')").get() as { c: number }
    ).c;
    const criticalIncidents = (
      db.prepare("SELECT COUNT(*) as c FROM incidents WHERE severity = 'Critical'").get() as { c: number }
    ).c;
    const pendingTasks = (
      db.prepare('SELECT COUNT(*) as c FROM checklist_tasks WHERE is_completed = 0').get() as { c: number }
    ).c;
    const totalTasks = (db.prepare('SELECT COUNT(*) as c FROM checklist_tasks').get() as { c: number }).c;

    const categoryRows = db
      .prepare('SELECT category, COUNT(*) as count FROM incidents GROUP BY category ORDER BY count DESC')
      .all()
      .map((r) => ({ category: String(r.category), count: Number(r.count) }));

    const severityRows = db
      .prepare('SELECT severity, COUNT(*) as count FROM incidents GROUP BY severity')
      .all()
      .map((r) => ({ severity: String(r.severity), count: Number(r.count) }));

    const resolvedTimes = db
      .prepare("SELECT created_at, closed_at FROM incidents WHERE closed_at IS NOT NULL")
      .all() as Array<{ created_at: string; closed_at: string }>;

    let avgResolutionHours: number | null = null;
    if (resolvedTimes.length > 0) {
      const totalHrs = resolvedTimes.reduce((acc, r) => {
        const diff = new Date(r.closed_at).getTime() - new Date(r.created_at).getTime();
        return acc + Math.max(0, diff / (1000 * 60 * 60));
      }, 0);
      avgResolutionHours = Math.round((totalHrs / resolvedTimes.length) * 10) / 10;
    }

    const totalUrlScans = (db.prepare('SELECT COUNT(*) as c FROM url_scans').get() as { c: number }).c;
    const totalEmailScans = (db.prepare('SELECT COUNT(*) as c FROM email_analyses').get() as { c: number }).c;

    res.json({
      stats: {
        totalUsers,
        totalIncidents,
        activeIncidents,
        resolvedIncidents,
        criticalIncidents,
        pendingTasks,
        totalTasks,
        avgResolutionHours,
        totalUrlScans,
        totalEmailScans,
      },
      categories: categoryRows,
      severities: severityRows,
    });
  });

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SHIELDLY server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SHIELDLY server:', err);
  process.exit(1);
});
