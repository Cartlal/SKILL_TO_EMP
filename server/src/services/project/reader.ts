/** Reading a repository and finding skills in it (BACKEND_PLAN 6.8 steps 1 to 3). */

export interface RepoFile { path: string; content: string }

const CODE_EXT = /\.(js|mjs|cjs|jsx|ts|tsx|html|css)$/i;
const SKIP = /(^|\/)(node_modules|dist|build|vendor|\.git)\//;
export const REPO_LIMITS = { files: 300, bytes: 5 * 1024 * 1024, perFile: 200 * 1024, fetchMs: 8000 };

/**
 * Reads a public GitHub repository through the REST API. Only github.com and its raw host are
 * ever contacted, the URL path is rebuilt from the validated owner and name, and size caps stop
 * a huge repository from tying up the server.
 */
export async function fetchGithubRepo(repoUrl: string, token?: string): Promise<RepoFile[]> {
  const m = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)\/?$/.exec(repoUrl);
  if (!m) throw new Error('Not a GitHub repository link');
  const [owner, name] = [m[1] as string, (m[2] as string).replace(/\.git$/, '')];
  const headers: Record<string, string> = { accept: 'application/vnd.github+json', 'user-agent': 'skill-to-emp-demo' };
  if (token) headers.authorization = `Bearer ${token}`;
  const get = async (url: string) => {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(REPO_LIMITS.fetchMs) });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    return res;
  };
  const repo = (await (await get(`https://api.github.com/repos/${owner}/${name}`)).json()) as { default_branch: string; private: boolean };
  if (repo.private) throw new Error('Only public repositories can be read');
  const tree = (await (await get(`https://api.github.com/repos/${owner}/${name}/git/trees/${encodeURIComponent(repo.default_branch)}?recursive=1`)).json()) as { tree: { path: string; type: string; size?: number }[] };
  const wanted = tree.tree.filter((t) => t.type === 'blob' && CODE_EXT.test(t.path) && !SKIP.test(t.path) && (t.size ?? 0) <= REPO_LIMITS.perFile).slice(0, 40);
  if (wanted.reduce((n, t) => n + (t.size ?? 0), 0) > REPO_LIMITS.bytes) throw new Error('Repository is too large to read');
  const files: RepoFile[] = [];
  for (const t of wanted) {
    const res = await get(`https://raw.githubusercontent.com/${owner}/${name}/${encodeURIComponent(repo.default_branch)}/${t.path.split('/').map(encodeURIComponent).join('/')}`);
    files.push({ path: t.path, content: await res.text() });
  }
  return files;
}

export function repoStats(files: RepoFile[]) {
  const lines = files.reduce((n, f) => n + f.content.split('\n').length, 0);
  const jsLines = files.filter((f) => /\.(m|c)?[jt]sx?$/i.test(f.path)).reduce((n, f) => n + f.content.split('\n').length, 0);
  return { files: files.length, lines, jsPercent: lines ? Math.round((100 * jsLines) / lines) : 0 };
}

/** Per-skill patterns. A skill's level is 1 for one kind of pattern and 2 for two or more, capped at Working until verified. */
const DETECTORS: { skillId: string; topic: string; files?: RegExp; patterns: RegExp[] }[] = [
  { skillId: 'S02', topic: 'Async and promises', patterns: [/\basync\s+(function|\()/, /\bawait\s+/, /\bPromise\.(all|race|allSettled)\(/, /\.then\(/] },
  { skillId: 'S08', topic: 'REST and JSON', patterns: [/\bres\.(json|status)\(/, /\bJSON\.(parse|stringify)\(/, /\bfetch\(/] },
  { skillId: 'S28', topic: 'Express routes and Mongoose', patterns: [/\b(router|app)\.(get|post|put|patch|delete)\(/, /\.(findById|find|save|updateOne)\(/, /mongoose\.(Schema|model)\b/] },
  { skillId: 'S29', topic: 'DOM and events', patterns: [/\baddEventListener\(/, /document\.(querySelector|getElementById|createElement)\(/] },
  { skillId: 'S03', topic: 'Layout and forms', files: /\.(html|css)$/i, patterns: [/<form\b/i, /<(ul|ol|table)\b/i, /[a-z-]+\s*:\s*[^;]+;/] },
  { skillId: 'S09', topic: 'Unit tests', patterns: [/\b(describe|it|test)\(\s*['"`]/, /\bexpect\(|\bassert\./] }
];

export function detectSkills(files: RepoFile[]) {
  return DETECTORS.flatMap((d) => {
    const hits: { file: string; line: number; p: number }[] = [];
    for (const f of files) {
      if (d.files ? !d.files.test(f.path) : !/\.(m|c)?[jt]sx?$/i.test(f.path)) continue;
      f.content.split('\n').forEach((text, i) => d.patterns.forEach((re, p) => { if (re.test(text)) hits.push({ file: f.path, line: i + 1, p }); }));
    }
    if (hits.length === 0) return [];
    const kinds = new Set(hits.map((h) => h.p)).size;
    const first = hits[0] as { file: string; line: number };
    return [{ skillId: d.skillId, topic: d.topic, level: Math.min(2, kinds >= 2 ? 2 : 1), file: first.file, line: first.line }];
  });
}

export interface FoundFunction { name: string; file: string; code: string; lines: number; isAsync: boolean; writes: boolean }

/** Named functions and arrow handlers, with their body found by brace counting. */
export function findFunctions(files: RepoFile[]): FoundFunction[] {
  const out: FoundFunction[] = [];
  const head = /(async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(|(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(async\s+)?\([^)]*\)\s*=>\s*\{|\b(?:router|app)\.(get|post|put|patch|delete)\(\s*'([^']+)'[^{]*\{/g;
  for (const f of files.filter((x) => /\.(m|c)?[jt]sx?$/i.test(x.path))) {
    for (const m of f.content.matchAll(head)) {
      const start = m.index ?? 0;
      let depth = 0; let end = f.content.indexOf('{', start);
      for (let i = end; i < f.content.length; i += 1) {
        if (f.content[i] === '{') depth += 1;
        else if (f.content[i] === '}') { depth -= 1; if (depth === 0) { end = i + 1; break; } }
      }
      const code = f.content.slice(start, end);
      const name = m[2] ?? m[3] ?? `${(m[5] ?? '').toUpperCase()} ${m[6] ?? ''} handler`;
      out.push({ name, file: f.path, code, lines: code.split('\n').length, isAsync: /\basync\b/.test(code.slice(0, 80)), writes: /\.(save|insert\w*|update\w*|create|push)\(/.test(code) });
    }
  }
  return out;
}

export const QUESTION_CRITERIA = [
  { key: 'flow', label: 'Explains what the code does' },
  { key: 'edge', label: 'Names a failure or edge case' },
  { key: 'why', label: 'Gives a reason for a choice' }
];

/** Three questions about the learner's own code: one async, one that writes data, and the longest. */
export function pickQuestions(fns: FoundFunction[]) {
  const used = new Set<FoundFunction>();
  const take = (pred: (f: FoundFunction) => boolean) => {
    const f = fns.filter((x) => !used.has(x) && pred(x)).sort((a, b) => b.lines - a.lines)[0];
    if (f) used.add(f);
    return f;
  };
  const picks = [
    { f: take((x) => x.isAsync && x.writes), prompt: 'What happens if this runs twice at the same time for the same record? How would you stop a problem?' },
    { f: take((x) => x.writes), prompt: 'What happens here when the input is missing or wrong? Walk through how your code responds.' },
    { f: take(() => true), prompt: 'Explain what this function does step by step, and why you wrote it this way.' }
  ];
  return picks.filter((p) => p.f).map((p, i) => ({
    n: i + 1, file: (p.f as FoundFunction).file, code: (p.f as FoundFunction).code.split('\n').slice(0, 14).join('\n'), prompt: p.prompt,
    criteria: QUESTION_CRITERIA.map((c) => ({ ...c, met: null })), state: 'open' as const
  }));
}
