/**
 * Links from our roles and skills to the matching public roadmap on roadmap.sh.
 * Only the address and a title are kept; none of the roadmap's content is copied or shown inside the app,
 * so the learner always opens the live page on roadmap.sh.
 */

export interface ReferenceLink { title: string; url: string }

const BASE = 'https://roadmap.sh';

/** Slug on roadmap.sh and the title shown to the learner. Only roadmaps that exist are listed. */
const ROADMAPS = {
  python: 'Python',
  javascript: 'JavaScript',
  html: 'HTML',
  frontend: 'Frontend',
  backend: 'Backend',
  sql: 'SQL',
  'git-github': 'Git and GitHub',
  'datastructures-and-algorithms': 'Data Structures and Algorithms',
  'api-design': 'API Design',
  qa: 'QA',
  'data-analyst': 'Data Analyst',
  'ai-data-scientist': 'AI and Data Scientist',
  linux: 'Linux',
  'cloud-computing': 'Cloud Computing'
} as const;

export type RoadmapSlug = keyof typeof ROADMAPS;

/** Whole-role guides, by role id. Roles with no good match (support, business analysis) are left out on purpose. */
export const ROLE_ROADMAPS: Record<string, RoadmapSlug> = {
  J01: 'python',
  J02: 'frontend',
  J03: 'data-analyst',
  J04: 'qa',
  J05: 'linux',
  J08: 'backend'
};

/** Per-skill guides, by skill id. */
export const SKILL_ROADMAPS: Record<string, RoadmapSlug> = {
  S01: 'python',
  S02: 'javascript',
  S03: 'html',
  S04: 'git-github',
  S05: 'sql',
  S06: 'datastructures-and-algorithms',
  S08: 'api-design',
  S09: 'qa',
  S11: 'data-analyst',
  S12: 'data-analyst',
  S13: 'data-analyst',
  S15: 'ai-data-scientist',
  S21: 'linux',
  S22: 'cloud-computing',
  S28: 'backend',
  S29: 'frontend',
  S30: 'qa'
};

export const roadmapUrl = (slug: RoadmapSlug): string => `${BASE}/${slug}`;

const link = (slug: RoadmapSlug | undefined): ReferenceLink | null =>
  slug ? { title: `${ROADMAPS[slug]} roadmap`, url: roadmapUrl(slug) } : null;

const own = (map: Record<string, RoadmapSlug>, id: string): RoadmapSlug | undefined => (Object.hasOwn(map, id) ? map[id] : undefined);

export const roleReference = (roleId: string): ReferenceLink | null => link(own(ROLE_ROADMAPS, roleId));
export const skillReference = (skillId: string): ReferenceLink | null => link(own(SKILL_ROADMAPS, skillId));
