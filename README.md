# SHIELDLY — AI-Powered Cyber Incident Response Companion

**Tagline:** Detect. Defend. Recover. Stay Shielded.

SHIELDLY is a full-stack cybersecurity incident response companion built with React, TypeScript, Tailwind CSS, Express, SQLite (`node:sqlite`), and the Google `@google/genai` SDK (`gemini-4-hydrogen`).

## Core Features

1. **Authentication & Age-Adaptive Safety Modes**
   - `scrypt` password hashing, server-verified Bearer sessions, and SQLite persistence.
   - Automatically adapts guidance and privacy safeguards for users under 18 vs. adults.
2. **AI Incident Reporting & Analysis Engine**
   - Individual triage producing structured category, threat mechanism, severity, explainable 0–100 risk score, information confidence, potential impact, unknown gaps, and incident-specific response checklists.
3. **Interactive Checklists, Notes, Evidence & Timelines**
   - Task completion with timestamps, investigator notes, validated evidence uploads (SHA-256 hashed), chronological timeline filtering, and downloadable PDF reports (`pdfkit`).
4. **SSRF-Safe Multi-Layer URL Link Checker**
   - Validates schemes and blocks private/loopback/metadata IP ranges, inspects Punycode/homograph patterns, checks DNS & TLS certificates, queries configured threat-intelligence feeds (Google Safe Browsing, VirusTotal, URLhaus), and clearly discloses unavailable checks.
5. **AI Email & Message Analyzer + Conversational Cyber Assistant**
   - Analyzes phishing emails/SMS/WhatsApp messages and provides persistent multi-turn assistant guidance linked to authorized incident context.
6. **Security Health Score, Phishing Training Centre, Trusted Contacts & Admin Overview**
   - Habit assessment (explicitly tracking unknown gaps), interactive phishing quizzes, privacy-consent contact management, and role-protected organization statistics.

## Environment Variables

Configure these in your server environment or `.env` (see `.env.example`):

- `GEMINI_API_KEY` — Required for AI incident analysis, email analysis, URL contextual reasoning, and the AI Assistant.
- `GOOGLE_SAFE_BROWSING_API_KEY` — Optional for live Google Safe Browsing v4 URL reputation checks.
- `VIRUSTOTAL_API_KEY` — Optional for live VirusTotal v3 URL reputation lookups.
- `SHIELDLY_ADMIN_PASSCODE` — Optional administrator passcode (if unset, the Admin Overview screen allows claiming first-run admin access).

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. To build for production:

```bash
npm run build
NODE_ENV=production npm start
```
