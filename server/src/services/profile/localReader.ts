import pdfParse from 'pdf-parse/lib/pdf-parse.js';

/** What the parser returns. The resume service clips and re-checks every field before it goes anywhere. */
export interface ParsedResume {
  readable: boolean;
  name: string;
  headline: string;
  summary: string;
  education: { institution: string; degree: string; year: string }[];
  projects: { title: string; description: string; link: string }[];
  links: { github: string; linkedin: string; portfolio: string };
  skills: string[];
}

type Section = 'summary' | 'education' | 'projects' | 'skills' | 'other';

const HEADINGS: [Section, RegExp][] = [
  ['summary', /^(professional\s+)?(summary|objective|profile|about(\s+me)?|career\s+objective)$/i],
  ['education', /^(education|academics?|academic\s+(background|qualifications?)|qualifications?)$/i],
  ['projects', /^((academic|personal|key|selected)\s+)?projects?(\s+(work|experience))?$/i],
  ['skills', /^((technical|key|core)\s+)?(skills|technologies|tech\s+stack|competenc(y|ies))(\s*&\s*tools)?$/i],
  ['other', /^(experience|work\s+experience|internships?|certifications?|achievements?|awards?|interests|hobbies|languages|references|declaration|positions?\s+of\s+responsibility|extra.?curricular.*)$/i]
];

const BULLET = /^\s*[-*\u2022\u25CF\u25AA\u2023>]+\s*/;
const URL_RE = /https?:\/\/[^\s)>,|]+|(?:www\.)?(?:github|linkedin)\.com\/[^\s)>,|]+/gi;
const INSTITUTION = /\b(college|university|institute|school|academy|polytechnic|iit|nit|engineering)\b/i;
const DEGREE = /\b(b\.?\s?e\.?|b\.?\s?tech|m\.?\s?tech|b\.?\s?sc|m\.?\s?sc|b\.?\s?c\.?\s?a|m\.?\s?c\.?\s?a|bachelor[^,;|]*|master[^,;|]*|diploma[^,;|]*|pu\s?c|12th|10th|sslc|hsc|ssc)\b[^,;|\n]*/i;

const headingOf = (line: string): Section | null => {
  const t = line.replace(/[:\u2013\u2014-]+$/, '').trim();
  if (t.length === 0 || t.length > 40) return null;
  for (const [name, re] of HEADINGS) if (re.test(t)) return name;
  return null;
};

const withScheme = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);

/** Plain text out of a PDF or an image, on this machine. Nothing is sent to any other service. */
export async function extractText(bytes: Buffer, mime: string): Promise<string> {
  if (mime === 'application/pdf') {
    const out = await pdfParse(bytes);
    return out.text ?? '';
  }
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng');
  try {
    const { data } = await worker.recognize(bytes);
    return data.text ?? '';
  } finally {
    await worker.terminate();
  }
}

/** Reads resume text with plain rules: headings split it into sections, and each section is read on its own. */
export function parseResumeText(text: string): ParsedResume {
  const lines = text.replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const empty: ParsedResume = { readable: false, name: '', headline: '', summary: '', education: [], projects: [], links: { github: '', linkedin: '', portfolio: '' }, skills: [] };
  if (lines.join(' ').length < 40) return empty;

  const sections: Record<Section, string[]> = { summary: [], education: [], projects: [], skills: [], other: [] };
  const head: string[] = [];
  let current: Section | null = null;
  for (const line of lines) {
    const h = headingOf(line);
    if (h) { current = h; continue; }
    (current ? sections[current] : head).push(line);
  }

  // Links
  const links = { github: '', linkedin: '', portfolio: '' };
  for (const raw of text.match(URL_RE) ?? []) {
    const url = withScheme(raw.replace(/[.;]+$/, ''));
    if (/github\.com\/[^/\s]+\/?$/i.test(url) && !links.github) links.github = url;
    else if (/linkedin\.com\/in\//i.test(url) && !links.linkedin) links.linkedin = url;
    else if (!/github\.com|linkedin\.com/i.test(url) && !links.portfolio) links.portfolio = url;
  }

  // Name and headline come from the top of the page, before the first heading
  const isContact = (l: string) => /@|\+?\d[\d\s-]{7,}|https?:|www\.|github\.com|linkedin\.com/i.test(l);
  const top = head.length ? head : lines.slice(0, 6);
  const name = top.slice(0, 5).find((l) => !isContact(l) && /^[\p{L}][\p{L}.' -]{2,60}$/u.test(l) && l.split(' ').length <= 4) ?? '';
  const headline = top.filter((l) => l !== name && !isContact(l) && l.length >= 6 && l.length <= 120)[0] ?? '';

  // Summary: its own section, else the first long paragraph at the top
  const summary = (sections.summary.length ? sections.summary : head.filter((l) => l !== name && l !== headline && !isContact(l) && l.length > 60)).join(' ').slice(0, 600);

  // Education
  const education: ParsedResume['education'] = [];
  const edu = sections.education.map((l) => l.replace(BULLET, ''));
  for (let i = 0; i < edu.length; i += 1) {
    const l = edu[i]!;
    if (!INSTITUTION.test(l) && !DEGREE.test(l)) continue;
    const near = [l, edu[i + 1] ?? ''].join(' ');
    const year = (near.match(/(?:19|20)\d{2}/g) ?? []).slice(-1)[0] ?? '';
    const degree = (DEGREE.exec(near)?.[0] ?? '').split(/(?:19|20)\d{2}|\s{2,}/)[0]!.replace(new RegExp(INSTITUTION.source + '.*$', 'i'), '').trim();
    const institution = INSTITUTION.test(l)
      ? l.split(/[|,\u2013\u2014]|\s-\s/).find((p) => INSTITUTION.test(p))?.trim() ?? l
      : (INSTITUTION.test(edu[i + 1] ?? '') ? edu[i + 1]!.split(/[|,\u2013\u2014]|\s-\s/).find((p) => INSTITUTION.test(p))?.trim() ?? '' : '');
    if (education.some((e) => e.institution === institution && e.degree === degree)) continue;
    education.push({ institution, degree: degree.slice(0, 120), year });
    if (INSTITUTION.test(l) === false || (edu[i + 1] && INSTITUTION.test(edu[i + 1]!))) i += 1;
  }

  // Projects: a short line that is not a bullet starts a project; bullets and the lines after it describe it
  const projects: ParsedResume['projects'] = [];
  for (const line of sections.projects) {
    const isBullet = BULLET.test(line);
    const body = line.replace(BULLET, '');
    const startsNew = !isBullet && line.length <= 90 && !/[.]$/.test(line);
    if (startsNew || projects.length === 0) {
      const link = (body.match(URL_RE) ?? [])[0];
      const title = body.replace(URL_RE, '').split(/\s[|\u2013\u2014-]\s|\s\(/)[0]!.replace(/[:|\-\u2013\u2014\s]+$/, '').trim();
      if (title) projects.push({ title: title.slice(0, 100), description: '', link: link ? withScheme(link) : '' });
    } else {
      const p = projects[projects.length - 1]!;
      const link = (body.match(URL_RE) ?? [])[0];
      if (link && !p.link) p.link = withScheme(link);
      p.description = `${p.description} ${body.replace(URL_RE, '').trim()}`.trim().slice(0, 400);
    }
  }

  // Skills: split on separators; drop labels such as "Languages:"
  const skills: string[] = [];
  for (const line of sections.skills) {
    const list = line.replace(BULLET, '').replace(/^[^:,;|]{2,30}:\s*/, '');
    for (const tok of list.split(/[,;|\u2022\u00B7/]/)) {
      const s = tok.trim();
      if (s.length >= 1 && s.length <= 30 && !skills.some((k) => k.toLowerCase() === s.toLowerCase())) skills.push(s);
    }
  }

  return { readable: true, name, headline, summary, education: education.slice(0, 5), projects: projects.slice(0, 6), links, skills: skills.slice(0, 30) };
}
