import type { ReactNode } from 'react';
import type { ApiError } from '../lib/api';
import type { Lang } from '../lib/auth';

export const LEVELS = ['Not proven', 'Beginner', 'Working', 'Strong', 'Advanced'] as const;

/** Level chip as on Figma: Strong and Advanced filled, None greyed. */
export function LevelBadge({ level }: { level: number }) {
  const cls = level >= 3 ? 'badge fill' : level === 0 ? 'badge ghost' : 'badge';
  return <span className={cls}>{LEVELS[level] ?? 'Not proven'}</span>;
}

export function SourceLabel({ source }: { source: string | null | undefined }) {
  return <span className="mono muted">{source ?? '-'}</span>;
}

export function Bar({ value, max = 100 }: { value: number; max?: number }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return <div className="bar" role="img" aria-label={`${Math.round(pct)} percent`}><i style={{ width: `${pct}%` }} /></div>;
}

export function Panel({ title, aside, children, className = '' }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`}>
      {title !== undefined && (
        <div className="panel-head">
          <span className="mono">{title}</span>
          {aside !== undefined && <span className="mono muted">{aside}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub, inverse, children }: { label: string; value: ReactNode; sub?: ReactNode; inverse?: boolean; children?: ReactNode }) {
  return (
    <section className={`panel stat ${inverse ? 'inverse' : ''}`}>
      <span className="mono">{label}</span>
      <span className="big">{value}</span>
      {sub !== undefined && <span className="mono small">{sub}</span>}
      {children}
    </section>
  );
}

export function PageHead({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <div className="mono muted" style={{ marginBottom: 6 }}>{kicker}</div>
        <h1 className="display h1">{title}</h1>
      </div>
      {children && <div className="row">{children}</div>}
    </div>
  );
}

export function Loading({ what = 'Loading' }: { what?: string }) {
  return <div className="notice mono" role="status">{what}...</div>;
}

export function ErrorBox({ error, onRetry }: { error: ApiError | Error | null; onRetry?: () => void }) {
  if (!error) return null;
  return (
    <div className="error between" role="alert">
      <span>{error.message}</span>
      {onRetry && <button className="btn" onClick={onRetry}>Try again</button>}
    </div>
  );
}

/** Picks the learner's language from a localized field, falling back to English. */
export function t(text: { en: string; kn?: string; hi?: string } | null | undefined, lang: Lang): string {
  if (!text) return '';
  return text[lang] ?? text.en;
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Renders a page's loading and error states, then the content once data is there. */
export function Async<T>({ state, children }: { state: { data: T | null; error: ApiError | null; loading: boolean; reload: () => void }; children: (data: T) => ReactNode }) {
  if (state.error) return <ErrorBox error={state.error} onRetry={state.reload} />;
  if (state.loading || !state.data) return <Loading />;
  return <>{children(state.data)}</>;
}
