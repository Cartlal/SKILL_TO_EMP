import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Async, LevelBadge, PageHead, Panel, shortDate } from '../../components/ui';
import { useApi } from '../../lib/api';

interface VerifyData {
  id: string; status: 'active' | 'revoked'; payloadHash: string; issuerKeyId: string;
  revokedAt: string | null; revokeReason: string | null; checkedAt: string;
  payload: { issuer: string; issuedAt: string; holder: { pseudonym: string }; role: { title: string }; skills: { skillId: string; name: { en: string }; level: number; source: string }[]; evidenceSummary: string };
}
type Verdict = 'valid' | 'tampered' | 'revoked';

/** Key order must not matter when comparing two copies of the same payload. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

/** The share link carries the holder's copy as base64url JSON in `#p=`. A copy that differs from the issuer's is Tampered. */
function linkCopy(hash: string): unknown | null {
  const p = new URLSearchParams(hash.replace(/^#/, '')).get('p');
  if (!p || p === 'stub') return null;
  try {
    return JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/'))) as unknown;
  } catch {
    return 'unreadable';
  }
}

function verdictOf(d: VerifyData, hash: string): Verdict {
  if (d.status === 'revoked') return 'revoked';
  const copy = linkCopy(hash);
  if (copy !== null && stable(copy) !== stable(d.payload)) return 'tampered';
  return 'valid';
}

const HEAD: Record<Verdict, { title: string; line: string }> = {
  valid: { title: 'Valid', line: 'Issued by Skill//Emp and not changed since.' },
  tampered: { title: 'Tampered', line: 'This copy does not match what was issued. Do not trust the skills shown in it.' },
  revoked: { title: 'Revoked', line: 'The issuer withdrew this credential.' }
};

function Lookup() {
  const [id, setId] = useState('');
  const navigate = useNavigate();
  const go = (e: FormEvent) => { e.preventDefault(); if (id.trim()) navigate(`/verify/${id.trim()}`); };
  return (
    <div className="page" style={{ maxWidth: 560 }}>
      <PageHead kicker="Public // No login" title="Verify a credential" />
      <form className="stack" onSubmit={go}>
        <input className="input" value={id} onChange={(e) => setId(e.target.value)} placeholder="cred_8f2a91" aria-label="Credential id" />
        <button className="btn primary">Check</button>
        <p className="small muted">Try cred_8f2a91 (valid) or cred_00000d (revoked).</p>
      </form>
    </div>
  );
}

/** W6 Verify: Valid, Tampered or Revoked, public. */
export default function Verify() {
  const { id } = useParams();
  const { hash } = useLocation();
  const state = useApi<VerifyData>(id ? `/verify/${encodeURIComponent(id)}` : null);
  if (!id) return <Lookup />;
  return (
    <div className="page" style={{ maxWidth: 960, margin: '0 auto' }}>
      <div className="between" style={{ marginBottom: 16 }}><span className="display h2">SKILL//EMP</span><Link className="mono" to="/verify">Check another</Link></div>
      <Async state={state}>{(d) => {
        const v = verdictOf(d, hash);
        return (
          <div className="stack">
            <section className={`panel ${v === 'valid' ? 'inverse' : ''}`} style={{ padding: 24, borderStyle: v === 'tampered' ? 'dashed' : 'solid', borderWidth: v === 'valid' ? 1 : 3 }}>
              <span className="mono">Credential {d.id} // checked {shortDate(d.checkedAt)}</span>
              <h1 className="display" style={{ fontSize: 72, margin: '6px 0' }}>{HEAD[v].title}</h1>
              <div>{HEAD[v].line}</div>
              {v === 'revoked' && d.revokedAt && <div className="mono" style={{ marginTop: 8 }}>Revoked {shortDate(d.revokedAt)} // {d.revokeReason}</div>}
            </section>
            <div className="grid g2">
              <Panel title="Holder" aside="Pseudonym only">
                <div className="panel-body stack">
                  <b className="display h2">{d.payload.holder.pseudonym}</b>
                  <span>{d.payload.role.title}</span>
                  <span className="mono muted">Issued {shortDate(d.payload.issuedAt)} // unproctored</span>
                  <span className="small">{d.payload.evidenceSummary}</span>
                </div>
              </Panel>
              <Panel title="Proven skills" aside={`${d.payload.skills.length}`}>
                {d.payload.skills.map((s) => (
                  <div key={s.skillId} className="list-row between" style={{ opacity: v === 'valid' ? 1 : 0.5 }}>
                    <span className="row"><b>{s.name.en}</b><LevelBadge level={s.level} /></span><span className="mono muted">{s.source}</span>
                  </div>
                ))}
              </Panel>
            </div>
            <Panel title="Proof" aside="Ed25519">
              <div className="panel-body stack mono small" style={{ wordBreak: 'break-all' }}>
                <span>Issuer: {d.payload.issuer} // key {d.issuerKeyId}</span>
                <span>Payload hash: {d.payloadHash}</span>
                <span className="muted">Signature check against the published issuer key arrives with B6.</span>
              </div>
            </Panel>
          </div>
        );
      }}</Async>
    </div>
  );
}
