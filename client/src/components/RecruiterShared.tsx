import type { TFunction } from 'i18next';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../lib/api';
import { dateLocale } from './ui';

export const PIPELINE_STAGES = [
  'applied',
  'review',
  'shortlisted',
  'invited',
  'interviewing',
  'interview_done',
  'selected',
  'offered',
  'hired',
  'rejected'
] as const;

export type PipelineStage = (typeof PIPELINE_STAGES)[number];

const STAGE_TONE: Record<string, string> = {
  hired: 'ok',
  offered: 'ok',
  selected: 'soft',
  interview_done: 'soft',
  interviewing: 'soft',
  invited: 'soft',
  shortlisted: 'ghost',
  review: 'ghost',
  applied: 'ghost',
  rejected: 'bad'
};

export function StageBadge({ stage }: { stage: string }) {
  const { t: tr } = useTranslation();
  const cls = STAGE_TONE[stage] ?? 'ghost';
  return (
    <span className={`badge ${cls}`}>
      {tr(`hiring.stages.${stage}`, { defaultValue: stage })}
    </span>
  );
}

/** Rule 1: Never show or guess a name when contact is null. */
export function candidateDisplayName(
  pseudonym: string,
  contact: { name: string; email: string } | null | undefined
): string {
  if (contact && contact.name.trim().length > 0) {
    return `${contact.name} (${pseudonym})`;
  }
  return pseudonym;
}

/** Formats UTC ISO timestamps in local time with short timezone name (Appendix A). */
export function localDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(dateLocale(), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short'
  });
}

export function explainError(err: unknown, tr: TFunction): string {
  if (err instanceof ApiError) {
    const mapped = tr(`hiring.errors.${err.code}`, { defaultValue: '' });
    if (mapped) return mapped;
    return err.message;
  }
  if (err instanceof Error) return err.message;
  return String(err);
}

export function ActionNotice({
  notice,
  onClear
}: {
  notice: { kind: 'ok' | 'err'; text: string } | null;
  onClear: () => void;
}) {
  if (!notice) return null;
  return (
    <div
      className={notice.kind === 'err' ? 'error between' : 'notice between'}
      role={notice.kind === 'err' ? 'alert' : 'status'}
      style={{ marginBottom: 14, flexWrap: 'wrap' }}
    >
      <span>{notice.text}</span>
      <button type="button" className="btn" style={{ minHeight: 34, padding: '4px 10px' }} onClick={onClear}>
        Dismiss
      </button>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  body,
  confirmLabel,
  requireReason = false,
  reasonLabel,
  initialReason = '',
  busy = false,
  onConfirm,
  onCancel
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel?: string;
  requireReason?: boolean;
  reasonLabel?: string;
  initialReason?: string;
  busy?: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}) {
  const { t: tr } = useTranslation();
  const [reason, setReason] = useState(initialReason);

  useEffect(() => {
    if (open) setReason(initialReason);
  }, [initialReason, open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onCancel, open]);

  if (!open) return null;
  const valid = !requireReason || reason.trim().length >= 3;

  return (
    <div className="modal-backdrop" role="alertdialog" aria-modal="true" aria-label={title}>
      <div className="modal-card">
        <h2 className="display h2">{title}</h2>
        <div className="small">{body}</div>
        {requireReason && (
          <label className="field">
            <span className="field-label">{reasonLabel ?? tr('hiring.rejectReasonLabel')}</span>
            <textarea
              className="input"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Minimum 3 characters"
            />
          </label>
        )}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" disabled={busy} onClick={onCancel}>
            {tr('hiring.confirmCancel')}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={busy || !valid}
            onClick={() => onConfirm(reason.trim())}
          >
            {confirmLabel ?? tr('hiring.confirmProceed')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Inline SVG horizontal distribution bars (used in Overview and Analytics). */
export function HorizontalBars({
  rows,
  emptyLabel = 'No data yet'
}: {
  rows: { label: string; value: number; sub?: string }[];
  emptyLabel?: string;
}) {
  if (rows.length === 0) return <div className="small muted">{emptyLabel}</div>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="stack" style={{ gap: 10 }}>
      {rows.map((r) => {
        const pct = Math.max(0, Math.min(100, (r.value / max) * 100));
        return (
          <div key={r.label} className="stack" style={{ gap: 4 }}>
            <div className="between small">
              <span><b>{r.label}</b>{r.sub ? <span className="muted"> ({r.sub})</span> : null}</span>
              <span className="code-text">{r.value}</span>
            </div>
            <svg viewBox="0 0 200 8" width="100%" height="8" role="img" aria-label={`${r.label}: ${r.value}`}>
              <rect x="0" y="0" width="200" height="8" rx="4" fill="#ececec" />
              <rect x="0" y="0" width={(pct / 100) * 200} height="8" rx="4" fill="#ff9a1f" />
            </svg>
          </div>
        );
      })}
    </div>
  );
}

/** Inline SVG timeline area/bar chart for applications over time. */
export function TimelineSvg({
  points,
  emptyLabel = 'No data yet'
}: {
  points: { label: string; value: number }[];
  emptyLabel?: string;
}) {
  if (points.length === 0) return <div className="small muted">{emptyLabel}</div>;
  const max = Math.max(1, ...points.map((p) => p.value));
  const w = Math.max(320, points.length * 36);
  const h = 130;
  const colW = w / Math.max(1, points.length);
  return (
    <div style={{ overflowX: 'auto' }}>
      <svg viewBox={`0 0 ${w} ${h + 26}`} width="100%" role="img" aria-label="Applications over time">
        {points.map((pt, i) => {
          const barH = (pt.value / max) * (h - 22);
          const x = i * colW + Math.max(4, colW * 0.2);
          const bw = Math.max(8, colW * 0.6);
          const showLabel = points.length <= 12 || i % Math.ceil(points.length / 8) === 0 || i === points.length - 1;
          return (
            <g key={`${pt.label}:${i}`}>
              <rect x={x} y={h - barH} width={bw} height={Math.max(2, barH)} rx="4" fill={pt.value > 0 ? '#111111' : '#e0e0e0'} />
              {pt.value > 0 && (
                <text x={x + bw / 2} y={h - barH - 5} textAnchor="middle" fontSize="10" fill="#111111">{pt.value}</text>
              )}
              {showLabel && (
                <text x={x + bw / 2} y={h + 16} textAnchor="middle" fontSize="10" fill="#6b6b6b">{pt.label.slice(-5)}</text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Inline SVG circular score dial (0 to 100) for recommendation scores; never styled as error. */
export function ScoreDial({ score, label }: { score: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const r = 44;
  const c = 2 * Math.PI * r;
  const dash = (clamped / 100) * c;
  return (
    <div className="row" style={{ gap: 16 }}>
      <svg width="112" height="112" viewBox="0 0 112 112" role="img" aria-label={`${label}: ${clamped} of 100`}>
        <circle cx="56" cy="56" r={r} fill="none" stroke="#ececec" strokeWidth="10" />
        <circle
          cx="56"
          cy="56"
          r={r}
          fill="none"
          stroke="#ff9a1f"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c}`}
          transform="rotate(-90 56 56)"
        />
        <text x="56" y="54" textAnchor="middle" dominantBaseline="middle" fontWeight="800" fontSize="22" fill="#111111">
          {clamped}
        </text>
        <text x="56" y="74" textAnchor="middle" fontSize="10" fill="#6b6b6b">/ 100</text>
      </svg>
      <div>
        <div className="mono">{label}</div>
        <div className="small muted">Recommendation only - the recruiter decides.</div>
      </div>
    </div>
  );
}
