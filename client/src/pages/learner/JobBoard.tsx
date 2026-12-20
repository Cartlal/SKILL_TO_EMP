import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Async, ErrorBox, PageHead, Panel, pickLang, shortDate } from '../../components/ui';
import { post, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

type Name = { en: string; kn?: string; hi?: string };
interface Item {
  id: string; title: string; company: string; roleTitle: string; description: string;
  skills: { skillId: string; name: Name | null; minLevel: number; must: boolean; yourLevel: number; state: 'met' | 'above' | 'gap' }[];
  workLanguages: string[]; openings: number; fit: number; meetsMust: number; mustTotal: number; applied: string | null; postedAt: string;
}

/** Open jobs from verified employers. Fit comes from proven skill levels only. Applying shares name and email for that job. */
export default function JobBoard() {
  const { t: tr } = useTranslation();
  const { lang } = useAuth();
  const board = useApi<{ total: number; items: Item[] }>('/jobs');
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const apply = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      await post(`/jobs/${id}/apply`, { note, shareContact: true });
      setNote('');
      setAgree(false);
      board.reload();
    } catch (err) {
      setError(err as Error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <PageHead kicker={tr('jobsBoard.kicker')} title={tr('jobsBoard.title')}>
        <Link className="btn" to="/learner/applications">{tr('jobsBoard.myApplications')}</Link>
      </PageHead>
      <p className="muted" style={{ maxWidth: 680 }}>{tr('jobsBoard.intro')}</p>
      <Async state={board}>{(d) => d.items.length === 0 ? (
        <Panel title={tr('jobsBoard.title')}><div className="panel-body small muted">{tr('jobsBoard.none')}</div></Panel>
      ) : (
        <div className="stack">
          {d.items.map((j) => (
            <Panel key={j.id} title={`${j.title} · ${j.company}`} aside={shortDate(j.postedAt)}>
              <div className="panel-body stack">
                <div className="row">
                  <span className={`badge ${j.fit >= 70 ? 'ok' : j.fit >= 40 ? 'soft' : 'ghost'}`}>{tr('jobsBoard.fit', { fit: j.fit })}</span>
                  <span className="badge ghost">{tr('jobsBoard.meets', { met: j.meetsMust, total: j.mustTotal })}</span>
                  <span className="small muted">{j.roleTitle} · {tr('jobsBoard.openings', { count: j.openings })}</span>
                  {j.applied && <span className="badge fill">{tr('jobsBoard.applied')}</span>}
                </div>
                <div className="bar" role="progressbar" aria-valuenow={j.fit} aria-valuemin={0} aria-valuemax={100} aria-label={tr('jobsBoard.fit', { fit: j.fit })}><i style={{ width: `${j.fit}%` }} /></div>
                <div className="row">
                  {j.skills.map((s) => (
                    <span key={s.skillId} className={`badge ${s.state === 'gap' ? 'warn' : 'ok'}`} title={tr('jobsBoard.yourLevel', { have: s.yourLevel, need: s.minLevel })}>
                      {s.name ? pickLang(s.name, lang) : s.skillId} {s.yourLevel}/{s.minLevel}{s.must ? '' : ` (${tr('jobsBoard.nice')})`}
                    </span>
                  ))}
                </div>
                <details open={open === j.id} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open ? j.id : open === j.id ? null : open)}>
                  <summary style={{ cursor: 'pointer', minHeight: 32, display: 'flex', alignItems: 'center' }}>{j.applied ? tr('jobsBoard.details') : tr('jobsBoard.detailsApply')}</summary>
                  <div className="stack" style={{ marginTop: 10 }}>
                    {j.description && <p style={{ margin: 0 }}>{j.description}</p>}
                    {j.workLanguages.length > 0 && <div className="small muted">{tr('jobsBoard.languages')}: {j.workLanguages.join(', ')}</div>}
                    {j.skills.some((s) => s.state === 'gap') && <div className="notice">{tr('jobsBoard.gapHelp')} <Link to="/learner/challenge">{tr('jobsBoard.prove')}</Link></div>}
                    {!j.applied && (
                      <>
                        <label className="field"><span className="field-label">{tr('jobsBoard.note')}</span>
                          <textarea className="input" rows={3} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} /></label>
                        <label className="check">
                          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                          <span className="small">{tr('jobsBoard.consent', { company: j.company })}</span>
                        </label>
                        <div><button type="button" className="btn primary" disabled={!agree || busy} onClick={() => void apply(j.id)}>{busy ? tr('jobsBoard.applying') : tr('jobsBoard.apply')}</button></div>
                      </>
                    )}
                  </div>
                </details>
              </div>
            </Panel>
          ))}
          <ErrorBox error={error} />
        </div>
      )}</Async>
    </div>
  );
}
