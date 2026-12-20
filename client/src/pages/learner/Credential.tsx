import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { LineChart } from '../../components/charts';
import { Async, ErrorBox, LevelBadge, PageHead, Panel, pickLang, shortDate, SourceLabel } from '../../components/ui';
import { post, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { isDesktop } from '../../lib/desktop';

interface CredentialSkillView {
  skillId: string;
  name: { en: string; kn?: string; hi?: string };
  level: number;
  source: string;
  tier?: 'standard' | 'secure';
}

interface MyCredential {
  credential: null | {
    id: string;
    status: 'active' | 'revoked';
    issuedAt: string;
    shareUrl: string;
    pdfUrl: string;
    qrUrl: string;
    tier?: 'standard' | 'secure';
    payload: {
      holder: { pseudonym: string };
      role: { title: string };
      tier?: 'standard' | 'secure';
      skills: CredentialSkillView[];
    };
  };
  proven: { count: number; required: number };
  growth: { week: number; levels: Record<string, number> }[];
  canIssue: { ok: boolean; reason: string | null };
}

function CredentialQr({ shareUrl, serverQrUrl }: { shareUrl: string; serverQrUrl: string }) {
  const { t: tr } = useTranslation();
  const [clientQr, setClientQr] = useState<string | null>(null);
  const [useFallback, setUseFallback] = useState(false);

  useEffect(() => {
    let active = true;
    setUseFallback(false);
    const fullUrl = new URL(shareUrl, window.location.origin).toString();
    void QRCode.toDataURL(fullUrl, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 200,
      color: { dark: '#14213D', light: '#ffffff' }
    }).then((dataUrl) => {
      if (active) setClientQr(dataUrl);
    });
    return () => {
      active = false;
    };
  }, [shareUrl]);

  const src = useFallback || !serverQrUrl ? clientQr : serverQrUrl;
  if (!src) return null;

  return (
    <figure className="qr-box">
      <img
        src={src}
        alt={tr('credential.qrAlt')}
        width={168}
        height={168}
        onError={() => {
          if (!useFallback) setUseFallback(true);
        }}
      />
      <figcaption className="mono muted" style={{ fontSize: 10 }}>
        {tr('credential.qrCaption')}
      </figcaption>
    </figure>
  );
}

/** M5 Profile and credential with scannable QR proof, tier status, and optional PDF card. */
export default function Credential() {
  const { t: tr } = useTranslation();
  const state = useApi<MyCredential>('/credentials/me');
  const { lang } = useAuth();
  const [copied, setCopied] = useState(false);
  const [pdfAvailable, setPdfAvailable] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const runningInDesktop = isDesktop();

  const pdfUrl = state.data?.credential?.pdfUrl ?? null;
  useEffect(() => {
    let active = true;
    if (!pdfUrl) {
      setPdfAvailable(false);
      return () => { active = false; };
    }
    void fetch(pdfUrl, { method: 'HEAD', credentials: 'include' })
      .then((res) => {
        if (active) setPdfAvailable(res.ok);
      })
      .catch(() => {
        if (active) setPdfAvailable(false);
      });
    return () => { active = false; };
  }, [pdfUrl]);

  const issue = async () => {
    try {
      setError(null);
      await post('/credentials');
      await state.reload();
    } catch (err) {
      setError(err as Error);
    }
  };

  const share = async (url: string) => {
    await navigator.clipboard.writeText(new URL(url, window.location.origin).toString());
    setCopied(true);
  };

  return (
    <div className="page">
      <Async state={state}>{(d) => {
        const c = d.credential;
        const skillIds = [...new Set(d.growth.flatMap((g) => Object.keys(g.levels)))];
        const credTier = c?.tier ?? c?.payload.tier ?? (c?.payload.skills.some((s) => s.tier === 'secure') ? 'secure' : 'standard');
        const hasStandardSkill = !c || credTier !== 'secure' || c.payload.skills.some((s) => (s.tier ?? 'standard') === 'standard');
        return (
          <>
            <PageHead kicker={tr('credential.kicker')} title={c?.payload.holder.pseudonym ?? tr('credential.noCredential')}>
              {c && (
                <span className={`badge ${credTier === 'secure' ? 'fill' : ''}`.trim()}>
                  {credTier === 'secure' ? tr('integrity.tierSecure') : tr('integrity.tierStandard')}
                </span>
              )}
              {c && (
                <span className={`badge ${c.status === 'active' ? 'fill' : ''}`.trim()}>
                  {c.status === 'active' ? tr('credential.valid') : tr('credential.revoked')}
                </span>
              )}
              <button type="button" className="btn primary" onClick={() => void issue()} disabled={!d.canIssue.ok}>
                {c ? tr('credential.reissue') : tr('credential.issue')}
              </button>
            </PageHead>
            {!d.canIssue.ok && d.canIssue.reason && <div className="notice small">{d.canIssue.reason}</div>}
            {c && hasStandardSkill && !runningInDesktop && (
              <div className="notice between" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
                <span className="small">{tr('integrity.retakeDesktop')}</span>
                <span className="badge">{tr('integrity.tierStandard')}</span>
              </div>
            )}
            {c && (
              <div className="grid g2">
                <Panel title={tr('credential.showEmployer')} aside={c.id}>
                  <div className="panel-body credential-card-body">
                    <div className="stack" style={{ minWidth: 0 }}>
                      <div>
                        <b>{c.payload.role.title}</b>{' '}
                        <span className="mono muted">// {tr('credential.issuedOn', { date: shortDate(c.issuedAt) })}</span>
                      </div>
                      <p className="small muted">{tr('credential.opensWithoutLogin')}</p>
                      <div className="row">
                        <button type="button" className="btn primary" onClick={() => void share(c.shareUrl)}>
                          {copied ? tr('credential.linkCopied') : tr('credential.shareLink')}
                        </button>
                        <Link
                          className="btn"
                          to={`/verify/${c.id}${c.shareUrl.includes('#') ? c.shareUrl.slice(c.shareUrl.indexOf('#')) : ''}`}
                        >
                          {tr('credential.openVerify')}
                        </Link>
                        {pdfAvailable && (
                          <a className="btn" href={c.pdfUrl} target="_blank" rel="noreferrer">
                            {tr('credential.pdfCard')}
                          </a>
                        )}
                      </div>
                    </div>
                    <CredentialQr shareUrl={c.shareUrl} serverQrUrl={c.qrUrl} />
                  </div>
                </Panel>
                <Panel title={tr('credential.provenSkills')} aside={tr('credential.ofRequired', { proven: d.proven.count, required: d.proven.required })}>
                  {c.payload.skills.map((s) => {
                    const sTier = s.tier ?? credTier;
                    return (
                      <div key={s.skillId} className="list-row between" style={{ flexWrap: 'wrap' }}>
                        <span className="row">
                          <b>{pickLang(s.name, lang)}</b>
                          <LevelBadge level={s.level} />
                          <span className={`badge ${sTier === 'secure' ? 'fill' : 'ghost'}`.trim()}>
                            {sTier === 'secure' ? tr('integrity.tierSecure') : tr('integrity.tierStandard')}
                          </span>
                        </span>
                        <SourceLabel source={s.source} />
                      </div>
                    );
                  })}
                </Panel>
              </div>
            )}
            <Panel title={tr('credential.growthTitle')} aside={tr('credential.snapshotsCount', { count: d.growth.length })} className="mt-16">
              <div className="panel-body">
                <LineChart
                  labels={d.growth.map((g) => tr('charts.weekShort', { week: g.week }))}
                  series={skillIds.slice(0, 3).map((id, i) => ({ name: id, dashed: i > 0, values: d.growth.map((g) => g.levels[id] ?? 0) }))}
                />
                <div className="mono muted">{tr('credential.hashChainNote')}</div>
              </div>
            </Panel>
            <p className="small muted">{tr('credential.unproctoredDisclaimer')}</p>
            <ErrorBox error={error} />
          </>
        );
      }}</Async>
    </div>
  );
}
