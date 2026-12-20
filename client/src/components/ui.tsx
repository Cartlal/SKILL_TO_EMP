import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import i18n from '../i18n';
import type { ApiError } from '../lib/api';
import type { Lang } from '../lib/auth';

export const LEVEL_INDICES = [0, 1, 2, 3, 4] as const;

/** Level chip for levels 0 (None) through 4 (Advanced): Strong and Advanced filled, None muted. */
export function LevelBadge({ level }: { level: number }) {
  const { t: tr } = useTranslation();
  const clamped = Math.max(0, Math.min(4, Math.round(level)));
  const cls = clamped >= 3 ? 'badge fill' : clamped === 0 ? 'badge ghost' : 'badge';
  return <span className={cls}>{tr(`common.levels.${clamped}`)}</span>;
}

export function SourceLabel({ source }: { source: string | null | undefined }) {
  const { t: tr } = useTranslation();
  if (!source) return <span className="mono muted">{tr('common.sources.none')}</span>;
  const label = tr(`common.sources.${source}`, { defaultValue: source });
  return <span className="mono muted">{label}</span>;
}

export function Bar({ value, max = 100 }: { value: number; max?: number }) {
  const { t: tr } = useTranslation();
  const pct = max <= 0 ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="bar" role="img" aria-label={tr('common.percentAria', { pct: Math.round(pct) })}>
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Panel({ title, aside, children, className = '' }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`.trim()}>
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
    <section className={`panel stat ${inverse ? 'inverse' : ''}`.trim()}>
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
      <div style={{ minWidth: 0 }}>
        <div className="mono muted" style={{ marginBottom: 6 }}>{kicker}</div>
        <h1 className="display h1">{title}</h1>
      </div>
      {children && <div className="row">{children}</div>}
    </div>
  );
}

export function Loading({ what }: { what?: string }) {
  const { t: tr } = useTranslation();
  return <div className="notice mono" role="status">{what ?? tr('common.loading')}...</div>;
}

export function ErrorBox({ error, onRetry }: { error: ApiError | Error | null; onRetry?: () => void }) {
  const { t: tr } = useTranslation();
  if (!error) return null;
  return (
    <div className="error between" role="alert">
      <span>{error.message}</span>
      {onRetry && <button type="button" className="btn" onClick={onRetry}>{tr('common.tryAgain')}</button>}
    </div>
  );
}

/** Picks the active language from an API localized field (`{ en, kn?, hi? }`), falling back to English. */
export function pickLang(text: { en: string; kn?: string; hi?: string } | null | undefined, lang: Lang): string {
  if (!text) return '';
  const candidate = text[lang];
  return candidate && candidate.trim().length > 0 ? candidate : text.en;
}

export const t = pickLang;

export function dateLocale(lang?: string): string {
  const active = lang ?? i18n.language;
  if (active === 'kn') return 'kn-IN';
  if (active === 'hi') return 'hi-IN';
  return 'en-GB';
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(dateLocale(), { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Renders a page's loading and error states, then the content once data is there. */
export function Async<T>({ state, children }: { state: { data: T | null; error: ApiError | null; loading: boolean; reload: () => void }; children: (data: T) => ReactNode }) {
  if (state.error) return <ErrorBox error={state.error} onRetry={state.reload} />;
  if (state.loading || !state.data) return <Loading />;
  return <>{children(state.data)}</>;
}

/**
 * Goes back one page. The desktop exam window has no browser back button, so every page needs its own.
 * When the page was opened directly (no history), it goes to `fallback` instead of doing nothing.
 */
export function BackButton({ fallback = '/' }: { fallback?: string }) {
  const { t: tr } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const canGoBack = location.key !== 'default';
  return (
    <button type="button" className="btn back-btn" onClick={() => { if (canGoBack) navigate(-1); else navigate(fallback); }} aria-label={tr('common.back')}>
      <span aria-hidden="true">&larr;</span> {tr('common.back')}
    </button>
  );
}

/** Udyog Setu mark: an arch bridge over a baseline with a saffron keystone. Decorative; the name is shown beside it. */
export function BrandMark({ className = 'brand-mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="14" fill="#1D3A8A" />
      <path d="M10 44h44" stroke="#F4F6FC" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path d="M14 44c0-14 8-22 18-22s18 8 18 22" stroke="#F4F6FC" strokeWidth="4" strokeLinecap="round" fill="none" />
      <rect x="28" y="16" width="8" height="9" rx="2" fill="#F2A20C" />
    </svg>
  );
}
