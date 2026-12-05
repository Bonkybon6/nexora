import React from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

interface RiskGaugeProps {
  score: number;
  label?: string;
  sublabel?: string;
  size?: 'sm' | 'md' | 'lg';
  mode?: 'risk' | 'health';
}

export function RiskGauge({
  score,
  label,
  sublabel = 'AI-Assisted Estimate',
  size = 'md',
  mode = 'risk',
}: RiskGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = size === 'lg' ? 68 : size === 'sm' ? 42 : 56;
  const strokeWidth = size === 'lg' ? 10 : size === 'sm' ? 7 : 8;
  const circumference = Math.PI * radius; // semicircle
  const offset = circumference - (clamped / 100) * circumference;

  let strokeColor = '#3B82F6';
  let statusText = label || '';
  let StatusIcon = Info;
  let textColor = 'text-sky-400';

  if (mode === 'risk') {
    if (clamped >= 75) {
      strokeColor = '#EF4444';
      statusText = label || 'Critical';
      StatusIcon = AlertOctagon;
      textColor = 'text-red-400';
    } else if (clamped >= 50) {
      strokeColor = '#F59E0B';
      statusText = label || 'High';
      StatusIcon = AlertTriangle;
      textColor = 'text-amber-400';
    } else if (clamped >= 25) {
      strokeColor = '#38BDF8';
      statusText = label || 'Moderate';
      StatusIcon = Info;
      textColor = 'text-sky-400';
    } else {
      strokeColor = '#10B981';
      statusText = label || 'Low';
      StatusIcon = CheckCircle2;
      textColor = 'text-emerald-400';
    }
  } else {
    if (clamped >= 75) {
      strokeColor = '#10B981';
      statusText = label || 'Strong Posture';
      StatusIcon = CheckCircle2;
      textColor = 'text-emerald-400';
    } else if (clamped >= 45) {
      strokeColor = '#F59E0B';
      statusText = label || 'Moderate Posture';
      StatusIcon = AlertTriangle;
      textColor = 'text-amber-400';
    } else {
      strokeColor = '#EF4444';
      statusText = label || 'Needs Attention';
      StatusIcon = AlertOctagon;
      textColor = 'text-red-400';
    }
  }

  const svgWidth = radius * 2 + strokeWidth * 2;
  const svgHeight = radius + strokeWidth * 2;

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative" style={{ width: svgWidth, height: svgHeight + 8 }}>
        <svg width={svgWidth} height={svgHeight} viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="overflow-visible">
          <path
            d={`M ${strokeWidth} ${radius + strokeWidth} A ${radius} ${radius} 0 0 1 ${radius * 2 + strokeWidth} ${radius + strokeWidth}`}
            fill="none"
            stroke="#1E2D4A"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <path
            d={`M ${strokeWidth} ${radius + strokeWidth} A ${radius} ${radius} 0 0 1 ${radius * 2 + strokeWidth} ${radius + strokeWidth}`}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
          <span className="font-display text-3xl font-bold tracking-tight text-slate-100 tabular-nums leading-none">
            {clamped}
          </span>
          <span className="mt-1 text-xs text-slate-400 tabular-nums">out of 100</span>
        </div>
      </div>

      <div className={`mt-2.5 flex items-center gap-1.5 text-sm font-semibold ${textColor}`}>
        <StatusIcon className="h-4 w-4 shrink-0" />
        <span>{statusText}</span>
      </div>
      <p className="mt-0.5 text-xs text-slate-400">{sublabel}</p>
    </div>
  );
}
