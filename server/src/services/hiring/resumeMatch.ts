import { inflateRawSync } from 'node:zlib';
import { parseResumeText } from '../profile/localReader.js';

export interface JobFacts {
  title: string;
  skills: { skillId: string; name: string; aliases: string[]; minLevel: number; must: boolean }[];
  preferredText?: string;
  experienceMin?: number;
  experienceMax?: number;
  qualification?: string;
}

export interface ResumeAnalysis {
  readable: boolean;
  extracted: { name: string; email: string; phone: string; education: string[]; skills: string[]; experienceYears: number | null; certifications: string[]; projects: string[] };
  matchedSkills: string[];
  missingMust: string[];
  missingNice: string[];
  preferredMatched: string[];
  experience: { years: number | null; verdict: 'meets' | 'below' | 'above' | 'unknown' | 'not-asked' };
  education: { level: string | null; verdict: 'meets' | 'below' | 'unknown' | 'not-asked' };
  score: number;
  breakdown: { factor: string; points: number; outOf: number; note: string }[];
  strengths: string[];
  gaps: string[];
  disclaimer: string;
}

const DISCLAIMER = 'A recommendation from the text of the resume, compared with the job. It can miss things the resume does not say. It never rejects anyone and the recruiter decides.';
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasTerm = (text: string, term: string) => term.trim().length >= 2 && new RegExp(`(^|[^a-z0-9+#])${esc(term.trim().toLowerCase())}($|[^a-z0-9+#])`, 'i').test(text);

const LEVELS: [string, number, RegExp][] = [
  ['Doctorate', 5, /\b(ph\.?\s?d|doctorate)\b/i],
  ['Master', 4, /\b(m\.?\s?tech|m\.?\s?e\b|m\.?\s?sc|m\.?\s?c\.?\s?a|mba|master)/i],
  ['Bachelor', 3, /\b(b\.?\s?tech|b\.?\s?e\b|b\.?\s?sc|b\.?\s?c\.?\s?a|b\.?\s?com|b\.?\s?a\b|bachelor)/i],
  ['Diploma', 2, /\b(diploma|polytechnic)\b/i],
  ['School', 1, /\b(12th|hsc|higher secondary|10th|ssc)\b/i]
];
const levelOf = (text: string): { name: string; rank: number } | null => {
  for (const [name, rank, re] of LEVELS) if (re.test(text)) return { name, rank };
  return null;
};

/** Longest stated experience in years: "3 years", "2+ yrs". Date ranges are not guessed. */
export function experienceYears(text: string): number | null {
  let best: number | null = null;
  for (const m of text.matchAll(/(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\b(?:\s+of)?\s*(?:work\s+|professional\s+|industry\s+)?(?:experience)?/gi)) {
    const n = Number(m[1]);
    if (n > 0 && n <= 45 && (best === null || n > best)) best = n;
  }
  return best;
}

function certifications(text: string): string[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const i = lines.findIndex((l) => /^certifications?(\s*&\s*courses)?:?$/i.test(l));
  if (i < 0) return [];
  const out: string[] = [];
  for (const l of lines.slice(i + 1, i + 9)) {
    if (!l) break;
    if (/^[A-Z][A-Za-z &]{2,30}:?$/.test(l) && l === l.toUpperCase()) break;
    out.push(l.replace(/^[-*\u2022\s]+/, '').slice(0, 120));
  }
  return out.slice(0, 6);
}

/**
 * Compares resume text with one job. The score uses only job-relevant facts: skills, experience and
 * education level. Gender, age, religion, caste, photo and anything like them are never read.
 */
export function analyzeResume(text: string, job: JobFacts): ResumeAnalysis {
  const parsed = parseResumeText(text);
  const lower = text.toLowerCase();
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? '';
  const phone = text.match(/(?:\+?\d{1,3}[\s-]?)?(?:\d[\s-]?){10,12}\d/)?.[0]?.replace(/\s+/g, ' ').trim() ?? '';
  const years = experienceYears(text);
  const edu = parsed.education.map((e) => [e.degree, e.institution, e.year].filter(Boolean).join(', ')).filter(Boolean);
  const eduLevel = levelOf(`${edu.join(' ')} ${text}`);

  const present = (s: JobFacts['skills'][number]) => [s.name, ...s.aliases].some((t) => hasTerm(lower, t));
  const must = job.skills.filter((s) => s.must);
  const nice = job.skills.filter((s) => !s.must);
  const mustHit = must.filter(present);
  const niceHit = nice.filter(present);
  const prefTerms = (job.preferredText ?? '').split(/[,;\n]+/).map((t) => t.trim()).filter((t) => t.length >= 2);
  const prefHit = prefTerms.filter((t) => hasTerm(lower, t));

  const parts: ResumeAnalysis['breakdown'] = [];
  if (must.length) parts.push({ factor: 'Required skills', points: 0, outOf: 50, note: `${mustHit.length} of ${must.length} found` });
  if (nice.length || prefTerms.length) {
    const total = nice.length + prefTerms.length;
    parts.push({ factor: 'Preferred skills', points: 0, outOf: 15, note: `${niceHit.length + prefHit.length} of ${total} found` });
  }

  let expVerdict: ResumeAnalysis['experience']['verdict'] = 'not-asked';
  const askedExp = job.experienceMin !== undefined || job.experienceMax !== undefined;
  if (askedExp) {
    if (years === null) expVerdict = 'unknown';
    else if (job.experienceMin !== undefined && years < job.experienceMin) expVerdict = 'below';
    else if (job.experienceMax !== undefined && years > job.experienceMax) expVerdict = 'above';
    else expVerdict = 'meets';
    parts.push({ factor: 'Experience', points: 0, outOf: 20, note: years === null ? 'Years of experience are not stated' : `${years} years stated` });
  }

  let eduVerdict: ResumeAnalysis['education']['verdict'] = 'not-asked';
  const wanted = job.qualification ? levelOf(job.qualification) : null;
  if (wanted) {
    eduVerdict = !eduLevel ? 'unknown' : eduLevel.rank >= wanted.rank ? 'meets' : 'below';
    parts.push({ factor: 'Education', points: 0, outOf: 15, note: eduLevel ? `${eduLevel.name} level found, ${wanted.name} asked` : 'No qualification found' });
  }

  const max = parts.reduce((a, p) => a + p.outOf, 0);
  const scale = max === 0 ? 0 : 100 / max;
  for (const p of parts) {
    let share = 0;
    if (p.factor === 'Required skills') share = must.length ? mustHit.length / must.length : 0;
    else if (p.factor === 'Preferred skills') share = (niceHit.length + prefHit.length) / Math.max(nice.length + prefTerms.length, 1);
    else if (p.factor === 'Experience') share = expVerdict === 'meets' || expVerdict === 'above' ? 1 : expVerdict === 'below' && years !== null && job.experienceMin ? Math.max(years / job.experienceMin, 0) : 0;
    else if (p.factor === 'Education') share = eduVerdict === 'meets' ? 1 : eduVerdict === 'below' && eduLevel && wanted ? eduLevel.rank / wanted.rank / 1.5 : 0;
    p.points = Math.round(p.outOf * scale * share * 10) / 10;
    p.outOf = Math.round(p.outOf * scale * 10) / 10;
  }
  const score = Math.max(0, Math.min(100, Math.round(parts.reduce((a, p) => a + p.points, 0))));

  const strengths: string[] = [];
  if (mustHit.length) strengths.push(`Mentions required skills: ${mustHit.map((s) => s.name).join(', ')}`);
  if (niceHit.length) strengths.push(`Also mentions: ${niceHit.map((s) => s.name).join(', ')}`);
  if (expVerdict === 'meets') strengths.push(`States ${years} years of experience, within the range asked`);
  if (eduVerdict === 'meets') strengths.push('Qualification level meets the minimum');
  if (parsed.projects.length) strengths.push(`Lists ${parsed.projects.length} project${parsed.projects.length === 1 ? '' : 's'}`);
  const gaps: string[] = [];
  const missMust = must.filter((s) => !mustHit.includes(s)).map((s) => s.name);
  if (missMust.length) gaps.push(`Does not mention: ${missMust.join(', ')}`);
  if (expVerdict === 'below') gaps.push(`States ${years} years, ${job.experienceMin} asked`);
  if (expVerdict === 'unknown') gaps.push('Years of experience are not stated');
  if (eduVerdict === 'below') gaps.push('Qualification level is below the minimum');
  if (eduVerdict === 'unknown') gaps.push('No qualification found in the text');

  return {
    readable: parsed.readable || text.trim().length > 80,
    extracted: {
      name: parsed.name, email, phone, education: edu.slice(0, 4), skills: parsed.skills.slice(0, 25), experienceYears: years,
      certifications: certifications(text), projects: parsed.projects.map((p) => p.title).filter(Boolean).slice(0, 6)
    },
    matchedSkills: [...mustHit, ...niceHit].map((s) => s.name),
    missingMust: missMust,
    missingNice: nice.filter((s) => !niceHit.includes(s)).map((s) => s.name),
    preferredMatched: prefHit,
    experience: { years, verdict: expVerdict },
    education: { level: eduLevel?.name ?? null, verdict: eduVerdict },
    score, breakdown: parts, strengths, gaps, disclaimer: DISCLAIMER
  };
}

// ----- file reading -----

const MAX_UNZIPPED = 8 * 1024 * 1024;

/** Reads one named file out of a zip in memory. Entries over a size cap are refused. */
export function readZipEntry(zip: Buffer, wanted: string): Buffer | null {
  let eocd = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65557); i--) if (zip.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return null;
  const count = zip.readUInt16LE(eocd + 10);
  let p = zip.readUInt32LE(eocd + 16);
  for (let n = 0; n < count && p + 46 <= zip.length; n++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) return null;
    const method = zip.readUInt16LE(p + 10);
    const csize = zip.readUInt32LE(p + 20);
    const usize = zip.readUInt32LE(p + 24);
    const nlen = zip.readUInt16LE(p + 28);
    const elen = zip.readUInt16LE(p + 30);
    const clen = zip.readUInt16LE(p + 32);
    const local = zip.readUInt32LE(p + 42);
    const name = zip.toString('utf8', p + 46, p + 46 + nlen);
    if (name === wanted) {
      if (usize > MAX_UNZIPPED) return null;
      const dataStart = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const raw = zip.subarray(dataStart, dataStart + csize);
      if (method === 0) return raw;
      if (method === 8) return inflateRawSync(raw, { maxOutputLength: MAX_UNZIPPED });
      return null;
    }
    p += 46 + nlen + elen + clen;
  }
  return null;
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Plain text of a .docx. Macros and embedded objects are never opened. */
export function docxText(bytes: Buffer): string {
  const xml = readZipEntry(bytes, 'word/document.xml');
  if (!xml) return '';
  return xml.toString('utf8')
    .replace(/<w:tab\s*\/>/g, ' ').replace(/<\/w:p>/g, '\n').replace(/<w:br\s*\/>/g, '\n')
    .replace(/<[^>]+>/g, '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') return String.fromCodePoint(e[1]?.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return entities[e.toLowerCase()] ?? m;
    });
}

export type ResumeKind = 'pdf' | 'docx' | 'png' | 'jpeg';

/** What the bytes really are, ignoring the file name and the declared type. */
export function sniff(bytes: Buffer): ResumeKind | null {
  if (bytes.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'png';
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpeg';
  if (bytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) && readZipEntry(bytes, 'word/document.xml')) return 'docx';
  return null;
}
