import tls from 'node:tls';
import type { ValidatedUrlResult } from './security.ts';

export interface ThreatProviderResult {
  provider: string;
  status: 'checked' | 'unavailable' | 'error';
  verdict: string;
  details: string;
  checkedAt: string;
}

export interface StructuralAnalysis {
  scheme: string;
  hostname: string;
  port: string;
  pathname: string;
  hasPunycode: boolean;
  hasUserinfoAtSign: boolean;
  isIpLiteral: boolean;
  subdomainCount: number;
  isShortener: boolean;
  isReservedDocumentationDomain: boolean;
  impersonationSignals: string[];
  structuralWarnings: string[];
  tlsCheck: {
    status: 'verified' | 'warning' | 'not_applicable' | 'unavailable';
    details: string;
  };
}

const RESERVED_DOC_DOMAINS = new Set(['example.com', 'example.org', 'example.net', 'www.example.com', 'www.example.org', 'www.example.net']);
const SHORTENER_DOMAINS = new Set(['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'buff.ly', 'rb.gy', 'cutt.ly', 'shorturl.at']);
const HIGH_RISK_TLDS = new Set(['tk', 'ml', 'ga', 'cf', 'gq', 'top', 'xyz', 'zip', 'mov', 'click', 'buzz', 'work', 'support']);
const PROTECTED_BRANDS = [
  'google', 'microsoft', 'apple', 'paypal', 'amazon', 'netflix', 'meta', 'facebook',
  'instagram', 'whatsapp', 'chase', 'bankofamerica', 'wellsfargo', 'citibank', 'hsbc',
  'coinbase', 'binance', 'github', 'dropbox', 'linkedin', 'dhl', 'fedex', 'ups', 'usps', 'irs'
];

function normalizeLeetspeak(label: string): string {
  return label
    .replace(/0/g, 'o')
    .replace(/1/g, 'l')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/rn/g, 'm');
}

function getRegistrableBase(hostname: string): string {
  const parts = hostname.split('.').filter(Boolean);
  if (parts.length <= 2) return hostname;
  return parts.slice(-2).join('.');
}

async function inspectTlsCertificate(hostname: string, port: number): Promise<{ status: 'verified' | 'warning' | 'unavailable'; details: string }> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (res: { status: 'verified' | 'warning' | 'unavailable'; details: string }) => {
      if (!settled) {
        settled = true;
        resolve(res);
      }
    };

    const socket = tls.connect(
      {
        host: hostname,
        port,
        servername: hostname,
        rejectUnauthorized: false,
        timeout: 3500,
      },
      () => {
        const authorized = socket.authorized;
        const authError = socket.authorizationError;
        const cert = socket.getPeerCertificate();
        socket.end();

        if (!cert || Object.keys(cert).length === 0) {
          finish({ status: 'warning', details: 'No TLS certificate was presented by the server.' });
          return;
        }

        if (!authorized) {
          finish({
            status: 'warning',
            details: `TLS certificate validation issue: ${String(authError || 'untrusted certificate')}.`,
          });
          return;
        }

        finish({
          status: 'verified',
          details: `Valid TLS certificate issued to ${cert.subject?.CN || hostname}${cert.valid_to ? ` (expires ${cert.valid_to})` : ''}. Note: valid HTTPS does not guarantee the site is benign.`,
        });
      }
    );

    socket.setTimeout(3500, () => {
      socket.destroy();
      finish({ status: 'unavailable', details: 'TLS handshake timed out before certificate details could be read.' });
    });

    socket.on('error', (err) => {
      finish({ status: 'unavailable', details: `Could not complete TLS handshake (${err.message}).` });
    });
  });
}

export async function analyzeUrlStructureAndReputation(validated: ValidatedUrlResult): Promise<{
  structural: StructuralAnalysis;
  providers: ThreatProviderResult[];
}> {
  const parsed = validated.parsed!;
  const hostname = validated.hostname!;
  const scheme = parsed.protocol.replace(':', '');
  const port = parsed.port || (scheme === 'https' ? '443' : '80');
  const labels = hostname.split('.').filter(Boolean);
  const tld = labels[labels.length - 1] || '';
  const subdomainCount = Math.max(0, labels.length - 2);
  const hasPunycode = labels.some((l) => l.startsWith('xn--'));
  const hasUserinfoAtSign = Boolean(parsed.username || parsed.password || parsed.href.includes('@'));
  const isIpLiteral = /^\d+\.\d+\.\d+\.\d+$/.test(hostname) || hostname.startsWith('[');
  const baseDomain = getRegistrableBase(hostname);
  const isShortener = SHORTENER_DOMAINS.has(baseDomain) || SHORTENER_DOMAINS.has(hostname);
  const isReservedDocumentationDomain = RESERVED_DOC_DOMAINS.has(hostname);

  const structuralWarnings: string[] = [];
  const impersonationSignals: string[] = [];

  if (scheme === 'http') {
    structuralWarnings.push('Uses unencrypted HTTP rather than HTTPS.');
  }
  if (hasPunycode) {
    structuralWarnings.push('Contains Punycode (xn--) internationalized domain labels, which can be used in homograph lookalike attacks.');
  }
  if (hasUserinfoAtSign) {
    structuralWarnings.push('Contains an "@" credential/userinfo separator in the URL, a classic obfuscation technique to disguise the real destination host.');
  }
  if (isIpLiteral) {
    structuralWarnings.push('Uses a raw IP address instead of a registered domain name.');
  }
  if (subdomainCount >= 3) {
    structuralWarnings.push(`Contains ${subdomainCount} subdomain levels, which is sometimes used to hide the true registrable domain.`);
  }
  if (isShortener) {
    structuralWarnings.push(`Uses a URL shortener (${baseDomain}), masking the final destination.`);
  }
  if (HIGH_RISK_TLDS.has(tld)) {
    structuralWarnings.push(`Uses a .${tld} top-level domain frequently abused in disposable phishing campaigns.`);
  }
  if (validated.dnsStatus === 'unresolved') {
    structuralWarnings.push('Domain did not resolve via DNS during this check (it may be inactive, taken down, or mistyped).');
  }

  // Brand impersonation heuristic check (only flags when brand appears in subdomain/lookalike, NOT on the official domain itself)
  const officialSecondLevel = labels.length >= 2 ? labels[labels.length - 2] : '';
  const normalizedDomain = normalizeLeetspeak(hostname);
  for (const brand of PROTECTED_BRANDS) {
    const isOfficial = officialSecondLevel === brand;
    if (!isOfficial) {
      if (hostname.includes(brand) || normalizedDomain.includes(brand)) {
        impersonationSignals.push(`References or mimics "${brand}" outside the official ${brand} domain.`);
      }
    }
  }
  if (impersonationSignals.length > 0) {
    structuralWarnings.push(...impersonationSignals);
  }

  // Suspicious path/query patterns
  const pathAndQuery = `${parsed.pathname}${parsed.search}`.toLowerCase();
  if (/(\.exe|\.scr|\.bat|\.ps1|\.apk|\.msi|\.zip)(\?|$)/.test(pathAndQuery)) {
    structuralWarnings.push('URL path points directly to an executable or archive download.');
  }
  if (/(login|signin|verify|update-account|webscr|secure-auth|reset-password)/.test(pathAndQuery) && impersonationSignals.length > 0) {
    structuralWarnings.push('Combines account-verification path keywords with a non-official domain.');
  }

  let tlsCheck: StructuralAnalysis['tlsCheck'] = {
    status: 'not_applicable',
    details: 'URL uses HTTP; TLS certificate check is not applicable.',
  };

  if (scheme === 'https' && validated.dnsStatus === 'resolved') {
    tlsCheck = await inspectTlsCertificate(hostname, Number(port) || 443);
    if (tlsCheck.status === 'warning') {
      structuralWarnings.push(tlsCheck.details);
    }
  } else if (scheme === 'https' && validated.dnsStatus === 'unresolved') {
    tlsCheck = {
      status: 'unavailable',
      details: 'Domain did not resolve via DNS, so TLS certificate inspection could not run.',
    };
  }

  const providers: ThreatProviderResult[] = [];
  const now = new Date().toISOString();

  // 1. Google Safe Browsing v4 (when configured)
  const gsbKey = process.env.GOOGLE_SAFE_BROWSING_API_KEY?.trim();
  if (gsbKey) {
    try {
      const resp = await fetch(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(gsbKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client: { clientId: 'shieldly-app', clientVersion: '1.0.0' },
          threatInfo: {
            threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
            platformTypes: ['ANY_PLATFORM'],
            threatEntryTypes: ['URL'],
            threatEntries: [{ url: validated.normalizedUrl }],
          },
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) {
        providers.push({
          provider: 'Google Safe Browsing',
          status: 'error',
          verdict: 'Lookup failed',
          details: `Google Safe Browsing returned HTTP ${resp.status}.`,
          checkedAt: now,
        });
      } else {
        const data = (await resp.json()) as { matches?: Array<{ threatType: string }> };
        if (data.matches && data.matches.length > 0) {
          const types = [...new Set(data.matches.map((m) => m.threatType))].join(', ');
          providers.push({
            provider: 'Google Safe Browsing',
            status: 'checked',
            verdict: `Threat Match (${types})`,
            details: `Flagged by Google Safe Browsing for: ${types}.`,
            checkedAt: now,
          });
        } else {
          providers.push({
            provider: 'Google Safe Browsing',
            status: 'checked',
            verdict: 'No match found',
            details: 'No active threat match found in Google Safe Browsing at check time (absence of match is not a guarantee of safety).',
            checkedAt: now,
          });
        }
      }
    } catch (err) {
      providers.push({
        provider: 'Google Safe Browsing',
        status: 'error',
        verdict: 'Request error',
        details: err instanceof Error ? err.message : 'Network error contacting Google Safe Browsing.',
        checkedAt: now,
      });
    }
  } else {
    providers.push({
      provider: 'Google Safe Browsing',
      status: 'unavailable',
      verdict: 'Not configured',
      details: 'GOOGLE_SAFE_BROWSING_API_KEY is not configured on the server.',
      checkedAt: now,
    });
  }

  // 2. VirusTotal v3 URL lookup (when configured)
  const vtKey = process.env.VIRUSTOTAL_API_KEY?.trim();
  if (vtKey) {
    try {
      const urlId = Buffer.from(validated.normalizedUrl!).toString('base64url');
      const resp = await fetch(`https://www.virustotal.com/api/v3/urls/${urlId}`, {
        headers: { 'x-apikey': vtKey },
        signal: AbortSignal.timeout(5000),
      });
      if (resp.status === 404) {
        providers.push({
          provider: 'VirusTotal',
          status: 'checked',
          verdict: 'Not previously indexed',
          details: 'URL has no prior VirusTotal report.',
          checkedAt: now,
        });
      } else if (!resp.ok) {
        providers.push({
          provider: 'VirusTotal',
          status: 'error',
          verdict: 'Lookup failed',
          details: `VirusTotal returned HTTP ${resp.status}.`,
          checkedAt: now,
        });
      } else {
        const vtData = (await resp.json()) as {
          data?: { attributes?: { last_analysis_stats?: { malicious?: number; suspicious?: number; harmless?: number } } };
        };
        const stats = vtData.data?.attributes?.last_analysis_stats;
        const malicious = stats?.malicious ?? 0;
        const suspicious = stats?.suspicious ?? 0;
        const harmless = stats?.harmless ?? 0;
        providers.push({
          provider: 'VirusTotal',
          status: 'checked',
          verdict: malicious > 0 ? `Flagged malicious (${malicious} engines)` : suspicious > 0 ? `Flagged suspicious (${suspicious} engines)` : `No engine detections (${harmless} clean)`,
          details: `Last VirusTotal vendor summary: ${malicious} malicious, ${suspicious} suspicious, ${harmless} harmless.`,
          checkedAt: now,
        });
      }
    } catch (err) {
      providers.push({
        provider: 'VirusTotal',
        status: 'error',
        verdict: 'Request error',
        details: err instanceof Error ? err.message : 'Network error contacting VirusTotal.',
        checkedAt: now,
      });
    }
  } else {
    providers.push({
      provider: 'VirusTotal',
      status: 'unavailable',
      verdict: 'Not configured',
      details: 'VIRUSTOTAL_API_KEY is not configured on the server.',
      checkedAt: now,
    });
  }

  // 3. URLhaus (abuse.ch public lookup)
  try {
    const form = new URLSearchParams();
    form.set('url', validated.normalizedUrl!);
    const uhResp = await fetch('https://urlhaus-api.abuse.ch/v1/url/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(4000),
    });
    if (uhResp.ok) {
      const uhData = (await uhResp.json()) as { query_status?: string; threat?: string; url_status?: string };
      if (uhData.query_status === 'ok') {
        providers.push({
          provider: 'URLhaus (abuse.ch)',
          status: 'checked',
          verdict: `Malware URL match (${uhData.threat || 'malware_download'})`,
          details: `Listed in URLhaus database (status: ${uhData.url_status || 'reported'}).`,
          checkedAt: now,
        });
      } else {
        providers.push({
          provider: 'URLhaus (abuse.ch)',
          status: 'checked',
          verdict: 'No match found',
          details: 'Not listed in URLhaus malware URL feed at check time.',
          checkedAt: now,
        });
      }
    } else {
      providers.push({
        provider: 'URLhaus (abuse.ch)',
        status: 'unavailable',
        verdict: 'Service unavailable',
        details: `URLhaus API responded with HTTP ${uhResp.status}.`,
        checkedAt: now,
      });
    }
  } catch {
    providers.push({
      provider: 'URLhaus (abuse.ch)',
      status: 'unavailable',
      verdict: 'Unreachable',
      details: 'Could not reach URLhaus external feed from this server environment.',
      checkedAt: now,
    });
  }

  return {
    structural: {
      scheme,
      hostname,
      port,
      pathname: parsed.pathname,
      hasPunycode,
      hasUserinfoAtSign,
      isIpLiteral,
      subdomainCount,
      isShortener,
      isReservedDocumentationDomain,
      impersonationSignals,
      structuralWarnings,
      tlsCheck,
    },
    providers,
  };
}
