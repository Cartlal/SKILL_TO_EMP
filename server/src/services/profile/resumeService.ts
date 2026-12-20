import { profileSchema, RESUME_MAX_BYTES, type ResumeScanBody, type ResumeScanResult } from 'shared';
import { z } from 'zod';
import { HttpError } from '../../lib/http.js';
import type { Skill } from '../../models/Skill.js';
import { extractText, parseResumeText } from './localReader.js';
import { importGithubProjects } from './githubImport.js';

export interface ResumeDeps {
  githubToken?: string;
  skills: typeof Skill;
}

const clip = (s: string, n: number) => s.trim().slice(0, n);
const safeLink = (s: string) => (/^https?:\/\/\S+$/i.test(s.trim()) ? clip(s, 200) : '');
const STOP = new Set(['and', 'the', 'for', 'web', 'use', 'data']);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').trim();

/** Reads a resume on this machine with PDF text extraction, OCR and plain rules and returns suggestions for the learner to review. Nothing is stored. */
export function createResumeService(deps: ResumeDeps) {
  const githubImport = (username: string) => importGithubProjects(username, deps.githubToken);

  async function scan(body: ResumeScanBody): Promise<ResumeScanResult> {
    let text: string;
    if (body.text !== undefined) {
      text = body.text;
    } else {
      const bytes = Buffer.from(body.dataBase64 ?? '', 'base64');
      if (bytes.length === 0 || bytes.length > RESUME_MAX_BYTES) throw new HttpError(413, 'FILE_TOO_LARGE', 'The file must be under 4 MB');
      if (!matchesType(bytes, body.mimeType ?? '')) throw new HttpError(400, 'BAD_FILE', 'The file does not look like a PDF or an image');
      try {
        text = await extractText(bytes, body.mimeType!);
      } catch {
        throw new HttpError(502, 'SCAN_FAILED', 'Could not read this file. Try a clearer photo or a text PDF, or fill the profile in by hand.');
      }
    }
    const parsed = parseResumeText(text);
    if (!parsed.readable) return { profile: profileSchema.parse({}), skillIds: [], otherSkills: [], displayName: null, readable: false };

    // Everything is clipped and checked again here, so the model cannot send oversize or unsafe values onward.
    const profile = profileSchema.parse({
      headline: clip(parsed.headline, 120),
      summary: clip(parsed.summary, 600),
      education: parsed.education.slice(0, 5).map((e) => ({ institution: clip(e.institution, 120), degree: clip(e.degree, 120), year: clip(e.year, 9) })),
      projects: parsed.projects.filter((p) => p.title.trim()).slice(0, 6).map((p) => ({ title: clip(p.title, 100), description: clip(p.description, 400), link: safeLink(p.link), source: 'resume' as const, languages: [] })),
      links: { github: safeLink(parsed.links.github), linkedin: safeLink(parsed.links.linkedin), portfolio: safeLink(parsed.links.portfolio) }
    });

    const catalogue = await deps.skills.find({}, { name: 1, alsoCalled: 1 }).lean();
    const found = new Set<string>();
    const other: string[] = [];
    for (const raw of parsed.skills.slice(0, 30)) {
      const term = norm(raw);
      if (!term) continue;
      const hit = catalogue.find((s) => [s.name?.en ?? '', ...(s.alsoCalled ?? [])].some((n) => {
        const name = norm(n);
        return name === term || (term.length >= 3 && !STOP.has(term) && name.split(' ').includes(term)) || (term.length >= 4 && (name.includes(term) || term.includes(name)));
      }));
      if (hit) found.add(String(hit._id));
      else other.push(clip(raw, 40));
    }
    return { profile, skillIds: [...found], otherSkills: other.slice(0, 30), displayName: parsed.name.trim() ? clip(parsed.name, 80) : null, readable: true };
  }

  return { scan, githubImport };
}

/** Checks the file's first bytes against the type the client claimed. */
function matchesType(bytes: Buffer, mime: string): boolean {
  if (mime === 'application/pdf') return bytes.subarray(0, 5).toString('latin1') === '%PDF-';
  if (mime === 'image/png') return bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  if (mime === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8;
  if (mime === 'image/webp') return bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP';
  return false;
}

export type ResumeService = ReturnType<typeof createResumeService>;
export { matchesType };
