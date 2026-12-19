import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { LangSwitch } from '../../components/Shell';
import { BackButton, ErrorBox, LevelBadge, Loading, PageHead, Panel, pickLang, shortDate, SourceLabel } from '../../components/ui';
import { useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import {
  checkCredentialSignature,
  type IssuerDocument,
  type SignatureCheckResult,
  type VerifyRecord
} from '../../lib/verify';

function Lookup() {
  const { t: tr } = useTranslation();
  const [id, setId] = useState('');
  const navigate = useNavigate();
  const go = (e: FormEvent) => {
    e.preventDefault();
    if (id.trim()) navigate(`/verify/${encodeURIComponent(id.trim())}`);
  };
  return (
    <div className="page" style={{ maxWidth: 560, margin: '0 auto' }}>
      <div className="between" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
        <div className="row"><BackButton fallback="/login" /><span className="display h2">{tr('common.brand')}</span></div>
        <div className="row">
          <LangSwitch />
          <Link className="mono" to="/login">{tr('verify.signIn')}</Link>
        </div>
      </div>
      <PageHead kicker={tr('verify.lookupKicker')} title={tr('verify.lookupTitle')} />
      <form className="stack" onSubmit={go}>
        <label className="field">
          <span className="mono">{tr('verify.credentialId')}</span>
          <input
            className="input"
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder="cred_8f2a91"
            aria-label={tr('verify.credentialIdAria')}
          />
        </label>
        <button className="btn primary" type="submit">{tr('verify.check')}</button>
        <p className="small muted">{tr('verify.lookupHint')}</p>
      </form>
    </div>
  );
}

/** W6 Verify: public browser-side SHA-256 + Ed25519 verification showing Valid, Tampered or Revoked. */
export default function Verify() {
  const { t: tr } = useTranslation();
  const { id } = useParams();
  const { hash } = useLocation();
  const { lang } = useAuth();
  const recordState = useApi<VerifyRecord>(id ? `/verify/${encodeURIComponent(id)}` : null);
  const issuerState = useApi<IssuerDocument>(id ? '/.well-known/issuer.json' : null);
  const [check, setCheck] = useState<SignatureCheckResult | null>(null);

  useEffect(() => {
    let active = true;
    setCheck(null);
    if (!recordState.data || !issuerState.data) return () => { active = false; };
    void checkCredentialSignature(recordState.data, issuerState.data, hash).then((res) => {
      if (active) setCheck(res);
    });
    return () => { active = false; };
  }, [recordState.data, issuerState.data, hash]);

  if (!id) return <Lookup />;

  const loadError = recordState.error ?? issuerState.error;
  const retryAll = () => {
    void recordState.reload();
    void issuerState.reload();
  };

  return (
    <div className="page" style={{ maxWidth: 960, margin: '0 auto' }}>
      <div className="between" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
        <div className="row"><BackButton fallback="/verify" /><span className="display h2">{tr('common.brand')}</span></div>
        <div className="row">
          <LangSwitch />
          <Link className="mono" to="/verify">{tr('verify.checkAnother')}</Link>
        </div>
      </div>
      {loadError ? (
        <ErrorBox error={loadError} onRetry={retryAll} />
      ) : recordState.loading || issuerState.loading || !recordState.data || !issuerState.data || !check ? (
        <Loading what={tr('verify.verifying')} />
      ) : (
        <VerifyCard d={recordState.data} check={check} lang={lang} />
      )}
    </div>
  );
}

function VerifyCard({
  d,
  check,
  lang
}: {
  d: VerifyRecord;
  check: SignatureCheckResult;
  lang: 'en' | 'kn' | 'hi';
}) {
  const { t: tr } = useTranslation();
  const v = check.verdict;
  const borderStyle = v === 'revoked' ? 'dashed' : 'solid';
  const borderWidth = v === 'valid' ? 1 : v === 'revoked' ? 2 : 3;

  return (
    <div className="stack">
      <section
        className={`panel ${v === 'valid' ? 'inverse' : ''}`.trim()}
        style={{ padding: 24, borderStyle, borderWidth }}
        role="status"
        aria-live="polite"
      >
        <div className="between" style={{ flexWrap: 'wrap' }}>
          <span className="mono">{tr('verify.credentialChecked', { id: d.id, date: shortDate(d.checkedAt) })}</span>
          <span className={`badge ${v === 'tampered' ? 'fill' : ''}`.trim()}>{tr(`verify.verdicts.${v}.tag`)}</span>
        </div>
        <h1 className="display verify-verdict-title">{tr(`verify.verdicts.${v}.title`)}</h1>
        <div>{tr(`verify.verdicts.${v}.line`)}</div>
        {v === 'revoked' && d.revokedAt && (
          <div className="mono" style={{ marginTop: 8 }}>
            {tr('verify.revokedLine', { date: shortDate(d.revokedAt) })}
            {d.revokeReason ? ` // ${d.revokeReason}` : ''}
          </div>
        )}
      </section>

      <div className="grid g2">
        <Panel title={tr('verify.holderTitle')} aside={tr('verify.holderAside')}>
          <div className="panel-body stack">
            <b className="display h2">{d.payload.holder.pseudonym}</b>
            <span>{d.payload.role.title}</span>
            <span className="mono muted">
              {tr('verify.issuedLine', {
                date: shortDate(d.payload.issuedAt),
                conditions: tr(`verify.conditions.${d.payload.conditions}`, { defaultValue: d.payload.conditions })
              })}
            </span>
            <span className="small">{d.payload.evidenceSummary}</span>
          </div>
        </Panel>
        <Panel
          title={tr('verify.provenSkillsTitle')}
          aside={v === 'valid' ? `${d.payload.skills.length}` : `${d.payload.skills.length} // ${tr(`verify.verdicts.${v}.short`)}`}
        >
          {d.payload.skills.map((s) => (
            <div key={s.skillId} className="list-row between" style={{ opacity: v === 'valid' ? 1 : 0.55 }}>
              <span className="row">
                <b>{pickLang(s.name, lang)}</b>
                <LevelBadge level={s.level} />
              </span>
              <SourceLabel source={s.source} />
            </div>
          ))}
        </Panel>
      </div>

      <Panel title={tr('verify.proofTitle')} aside={tr('verify.proofAside')}>
        <div className="panel-body stack mono small" style={{ wordBreak: 'break-all' }}>
          <span>{tr('verify.issuerLine', { issuer: d.payload.issuer, kid: d.issuerKeyId })}</span>
          {check.keyFingerprint && <span>{tr('verify.fingerprintLine', { fingerprint: check.keyFingerprint })}</span>}
          <span>{tr('verify.computedHashLine', { hash: check.computedHash })}</span>
          <span>
            {tr('verify.issuerHashLine', {
              hash: d.payloadHash,
              state: check.hashMatches ? tr('verify.match') : tr('verify.mismatch')
            })}
          </span>
          <span>{check.signatureValid ? tr('verify.sigCheckOk') : tr('verify.sigCheckFail')}</span>
          {check.fragmentPresent && <span>{check.fragmentMatches ? tr('verify.fragOk') : tr('verify.fragFail')}</span>}
        </div>
      </Panel>
    </div>
  );
}
