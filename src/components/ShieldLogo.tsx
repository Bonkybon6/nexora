import React from 'react';

export function ShieldLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M18 3L5 8.5V17.2C5 25.1 10.55 31.85 18 33.8C25.45 31.85 31 25.1 31 17.2V8.5L18 3Z"
        fill="#0D1526"
        stroke="#3B82F6"
        strokeWidth="1.75"
      />
      <path
        d="M18 7.2L9.2 11V17.1C9.2 22.8 13.05 27.6 18 29.2C22.95 27.6 26.8 22.8 26.8 17.1V11L18 7.2Z"
        fill="url(#shieldGrad)"
        fillOpacity="0.22"
        stroke="#06B6D4"
        strokeWidth="1.2"
      />
      <path
        d="M14.2 18.2L16.8 20.8L22.2 15.2"
        stroke="#E2E8F0"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <defs>
        <linearGradient id="shieldGrad" x1="9" y1="7" x2="27" y2="29" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3B82F6" />
          <stop offset="1" stopColor="#06B6D4" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function severityTextClass(severity: string): string {
  switch (severity) {
    case 'Critical':
    case 'Malicious':
    case 'Likely Phishing / Scam':
      return 'text-red-400';
    case 'High':
    case 'Suspicious':
      return 'text-amber-400';
    case 'Moderate':
    case 'Inconclusive':
      return 'text-sky-400';
    case 'Low':
    case 'No Known Threat Found':
    case 'No Obvious Fraud Indicators':
    case 'Protected':
      return 'text-emerald-400';
    default:
      return 'text-slate-300';
  }
}

export function formatUtcTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Not recorded';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
