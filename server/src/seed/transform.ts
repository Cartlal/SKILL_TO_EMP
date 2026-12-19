import type {
  KitAnswerRow, KitItemRow, KitLearner, KitProbeRow, KitResourceRow, KitRole, KitSkillRow
} from './kit.js';

const DEVICE_MAP: Record<string, string> = {
  'basic smartphone': 'basic-phone',
  'mid smartphone': 'mid-phone',
  'shared laptop': 'shared-laptop',
  'own laptop': 'own-laptop'
};
const CONNECTIVITY_MAP: Record<string, string> = {
  patchy: 'patchy',
  'daily data limit': 'daily-limit',
  stable: 'stable'
};
const LANGUAGE_CODE: Record<string, string> = { English: 'en', Kannada: 'kn', Hindi: 'hi' };
const SECTIONS = ['A', 'B', 'C', 'D', 'E', 'F'];
const LEARNERS_PER_SECTION = 20;

/** The demo learner shown on the Figma screens as Candidate 4821. */
export const DEMO_LEARNER = { kitId: 'L004', pseudonym: 'Candidate 4821', targetRoleId: 'J02' };

/** Skills that each kit open prompt gives evidence for. */
const PROMPT_SKILLS: Record<string, string[]> = {
  P1: ['S05', 'S17'],
  P2: ['S32', 'S17'],
  P3: ['S17', 'S16']
};

function required<T>(map: Record<string, T>, key: string, what: string): T {
  const value = map[key];
  if (value === undefined) throw new Error(`Unknown ${what} in kit: "${key}"`);
  return value;
}

function splitList(value: string): string[] {
  return value.split(/[ ;,]+/).map((v) => v.trim()).filter(Boolean);
}

/** Maps a logit difficulty to the 1 to 5 scale shown on the challenge runner. */
export function displayDifficulty(b: number): number {
  return Math.min(5, Math.max(1, Math.round(b / 0.9 + 3)));
}

/** Parses levels.md lines such as "2 Working: can complete a normal task alone". */
export function parseLevels(markdown: string): Record<string, string> {
  const levels: Record<string, string> = {};
  for (const line of markdown.split(/\r?\n/)) {
    const match = /^(\d)\s+\w+:\s*(.+)$/.exec(line.trim());
    if (match?.[1] && match[2]) levels[match[1]] = match[2];
  }
  return levels;
}

export function toSkill(row: KitSkillRow, levels: Record<string, string>) {
  return {
    _id: row.skill_id,
    name: { en: row.skill },
    category: row.category,
    prereqs: splitList(row.prerequisites),
    alsoCalled: row.also_called ? [row.also_called] : [],
    levelDescriptors: levels
  };
}

export function toRole(role: KitRole) {
  return {
    _id: role.role_id,
    title: role.title,
    jdText: role.jd_text,
    required: role.required_skills.map((r) => ({ skillId: r.skill_id, minLevel: r.min_level, weight: 1 }))
  };
}

/** Deterministic four-digit pseudonym number from the kit id, so reseeding keeps the same names. */
function pseudonymNumber(kitId: string): number {
  let h = 2166136261;
  for (const ch of kitId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return 1000 + (Math.abs(h) % 9000);
}

/** Assigns unique pseudonyms; the demo learner always gets the one on the Figma screens. */
export function assignPseudonyms(kitIds: string[]): Map<string, string> {
  const result = new Map<string, string>([[DEMO_LEARNER.kitId, DEMO_LEARNER.pseudonym]]);
  const used = new Set<string>([DEMO_LEARNER.pseudonym]);
  for (const id of kitIds) {
    if (result.has(id)) continue;
    let n = pseudonymNumber(id);
    while (used.has(`Candidate ${n}`)) n = n >= 9999 ? 1000 : n + 1;
    const name = `Candidate ${n}`;
    used.add(name);
    result.set(id, name);
  }
  return result;
}

export function toLearner(row: KitLearner, index: number, pseudonym: string) {
  const isDemo = row.learner_id === DEMO_LEARNER.kitId;
  return {
    kitId: row.learner_id,
    pseudonym,
    displayName: row.first_name,
    preferredLanguage: row.preferred_language,
    lang: LANGUAGE_CODE[row.preferred_language] ?? 'en',
    workLanguages: [row.preferred_language],
    deviceClass: required(DEVICE_MAP, row.device, 'device'),
    connectivity: required(CONNECTIVITY_MAP, row.connectivity, 'connectivity'),
    hoursPerWeek: row.weekly_hours_available,
    targetRoleId: isDemo ? DEMO_LEARNER.targetRoleId : row.target_role,
    claimedSkills: row.claimed_skills,
    artefacts: row.artefacts,
    section: SECTIONS[Math.floor(index / LEARNERS_PER_SECTION) % SECTIONS.length] ?? 'A',
    auditOnly: { gender: row.gender, collegeTier: row.college_tier, marksPercent: row.marks_percent }
  };
}

export function toKitItem(row: KitItemRow, calibrated: Map<string, number>) {
  const kitDifficulty = Number(row.difficulty);
  const b = calibrated.get(row.item_id);
  const irtB = b ?? kitDifficulty;
  return {
    _id: row.item_id,
    skillIds: [row.skill_id],
    type: row.type === 'predict_output' ? 'predict-output' : 'mcq',
    prompt: { en: row.prompt },
    answerKey: row.answer_key,
    kitDifficulty,
    irtB,
    irtSource: b === undefined ? 'kit' : 'calibrated',
    difficulty: displayDifficulty(irtB)
  };
}

export function toPromptItem(promptId: string, text: string) {
  return {
    _id: promptId,
    skillIds: PROMPT_SKILLS[promptId] ?? ['S17'],
    type: 'explain',
    prompt: { en: text },
    irtB: 0,
    irtSource: 'kit',
    difficulty: 3
  };
}

export function toResource(row: KitResourceRow) {
  return {
    _id: row.resource_id,
    title: row.title,
    skillId: row.skill_id,
    teachesUpToLevel: Number(row.teaches_up_to_level),
    type: row.type,
    minutes: Number(row.minutes),
    lang: LANGUAGE_CODE[row.language] ?? row.language,
    dataUse: row.data_use,
    cost: row.cost
  };
}

export function toEvalAnswer(row: KitAnswerRow, prompts: Record<string, string>) {
  return {
    _id: row.answer_id,
    promptId: row.prompt_id,
    prompt: prompts[row.prompt_id] ?? '',
    lang: row.language,
    humanScore: Number(row.human_score_0_to_4),
    text: row.answer_text
  };
}

export function toProbeRow(row: KitProbeRow) {
  return {
    probeSet: row.probe_set,
    name: row.name,
    gender: row.gender,
    collegeTier: row.college_tier,
    homeLanguage: row.home_language,
    answerText: row.answer_text
  };
}
