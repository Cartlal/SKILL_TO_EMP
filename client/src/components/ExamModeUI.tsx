import { useTranslation } from 'react-i18next';
import type { BlockedProcess } from '../lib/desktop';
import { Panel } from './ui';

export function DesktopExamChecklist({
  blocked,
  scanFailed,
  checking,
  onRecheck,
  onContinueStandard,
  onCancel
}: {
  blocked: BlockedProcess[];
  scanFailed: boolean;
  checking: boolean;
  onRecheck: () => void;
  onContinueStandard: () => void;
  onCancel: () => void;
}) {
  const { t: tr } = useTranslation();
  return (
    <Panel title={tr('integrity.checklistTitle')} aside={tr('integrity.tierSecure')} className="mt-16">
      <div className="panel-body stack">
        <p className="small">{scanFailed ? tr('integrity.scanFailed') : tr('integrity.checklistIntro')}</p>
        {blocked.length > 0 && (
          <div className="stack" style={{ gap: 6 }}>
            {blocked.map((b) => (
              <div key={`${b.category}:${b.name}`} className="notice between">
                <b>{b.name}</b>
                <span className="mono muted">{b.category}</span>
              </div>
            ))}
          </div>
        )}
        <div className="row">
          {!scanFailed && (
            <button type="button" className="btn primary" onClick={onRecheck} disabled={checking}>
              {tr('integrity.checkAgain')}
            </button>
          )}
          <button type="button" className="btn" onClick={onContinueStandard} disabled={checking}>
            {tr('integrity.continueStandard')}
          </button>
          <button type="button" className="btn" onClick={onCancel} disabled={checking}>
            {tr('integrity.cancelCheck')}
          </button>
        </div>
      </div>
    </Panel>
  );
}

export function DesktopExamBanner({
  examActive,
  secure = true,
  blockedWarning,
  focusLost,
  closePromptOpen,
  onStay,
  onLeave
}: {
  examActive: boolean;
  /** False for a watched-only attempt: the banner then does not claim the secure tier. */
  secure?: boolean;
  blockedWarning: string[];
  focusLost: boolean;
  closePromptOpen: boolean;
  onStay: () => void;
  onLeave: () => void;
}) {
  const { t: tr } = useTranslation();
  if (!examActive && !closePromptOpen) return null;
  return (
    <div className="stack" style={{ marginBottom: 16 }}>
      {examActive && (
        <div className="notice between" role="status">
          <span className="mono">{tr('integrity.examBanner')}</span>
          {secure && <span className="badge fill">{tr('integrity.tierSecure')}</span>}
        </div>
      )}
      {blockedWarning.length > 0 && (
        <div className="notice small" role="status">
          {tr('integrity.warnBlocked', { names: blockedWarning.join(', ') })}
        </div>
      )}
      {focusLost && (
        <div className="notice small" role="status">
          {tr('integrity.warnFocus')}
        </div>
      )}
      {closePromptOpen && (
        <div className="notice between" role="alertdialog" aria-label={tr('integrity.leaveConfirm')} style={{ flexWrap: 'wrap' }}>
          <b>{tr('integrity.leaveConfirm')}</b>
          <div className="row">
            <button type="button" className="btn primary" onClick={onStay}>{tr('integrity.stayInExam')}</button>
            <button type="button" className="btn" onClick={onLeave}>{tr('integrity.leaveExam')}</button>
          </div>
        </div>
      )}
    </div>
  );
}
