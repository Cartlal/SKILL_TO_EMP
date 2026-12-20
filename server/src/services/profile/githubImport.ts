import { githubImportResultSchema, type GithubImportResult } from 'shared';
import { HttpError } from '../../lib/http.js';

/** One repository as the GitHub list endpoint returns it. Only the fields we keep are named. */
interface RepoRow { name?: unknown; description?: unknown; html_url?: unknown; language?: unknown; fork?: unknown; archived?: unknown; topics?: unknown }

const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

/**
 * Turns the list of a user's repositories into profile project entries holding only the key facts:
 * name, one-line description, main language and topics, and the link. Forks are left out, since they
 * are usually someone else's work. Pure, so it is unit tested.
 */
export function projectsFromRepos(rows: unknown, username: string): GithubImportResult['projects'] {
  if (!Array.isArray(rows)) return [];
  const out: GithubImportResult['projects'] = [];
  for (const row of rows as RepoRow[]) {
    if (out.length >= 30) break;
    const name = clip(row.name, 100);
    const url = clip(row.html_url, 200);
    if (!name || row.fork === true || !url.startsWith(`https://github.com/${username}/`)) continue;
    const topics = Array.isArray(row.topics) ? row.topics.map((t) => clip(t, 30)).filter(Boolean) : [];
    const languages = [clip(row.language, 30), ...topics].filter(Boolean).slice(0, 5);
    out.push({ title: name, description: clip(row.description, 400), link: url, source: 'github', languages });
  }
  return out;
}

/**
 * Lists a user's public repositories once and returns the key facts. Only api.github.com is contacted,
 * with the validated username, and nothing is downloaded from the repositories themselves.
 */
export async function importGithubProjects(username: string, token?: string): Promise<GithubImportResult> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=60&sort=pushed&type=owner`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'udyog-setu', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      signal: ctl.signal
    });
    if (res.status === 404) throw new HttpError(404, 'GITHUB_USER_NOT_FOUND', 'No GitHub user with that name');
    if (res.status === 403 || res.status === 429) throw new HttpError(429, 'GITHUB_BUSY', 'GitHub is limiting requests right now. Try again in a few minutes, or add the projects by hand.');
    if (!res.ok) throw new HttpError(502, 'GITHUB_FAILED', 'Could not read GitHub right now');
    return githubImportResultSchema.parse({ username, projects: projectsFromRepos(await res.json(), username) });
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(502, 'GITHUB_FAILED', 'Could not reach GitHub right now');
  } finally {
    clearTimeout(timer);
  }
}
