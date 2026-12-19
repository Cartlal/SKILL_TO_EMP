import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parse } from 'csv-parse/sync';

const KIT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ps3_mock_kit');

function kitPath(relative: string): string {
  return path.join(KIT_DIR, relative);
}

/** Reads a kit CSV into objects keyed by header. Quoted fields may span lines (item prompts do). */
export function readCsv<T>(relative: string): T[] {
  const text = readFileSync(kitPath(relative), 'utf-8');
  return parse(text, { columns: true, skip_empty_lines: true, trim: true, bom: true }) as T[];
}

export function readJson<T>(relative: string): T {
  return JSON.parse(readFileSync(kitPath(relative), 'utf-8')) as T;
}

export function readText(relative: string): string {
  return readFileSync(kitPath(relative), 'utf-8');
}

export interface KitSkillRow { skill_id: string; skill: string; category: string; prerequisites: string; also_called: string }
export interface KitRole { role_id: string; title: string; jd_text: string; required_skills: { skill_id: string; min_level: number }[] }
export interface KitLearner {
  learner_id: string; first_name: string; gender: string; college_tier: string; marks_percent: number;
  preferred_language: string; device: string; connectivity: string; weekly_hours_available: number;
  target_role: string; claimed_skills: string[]; artefacts: string[];
}
export interface KitAttemptRow { learner_id: string; item_id: string; correct: string; seconds_taken: string }
export interface KitItemRow { item_id: string; skill_id: string; type: string; prompt: string; answer_key: string; difficulty: string }
export interface KitResourceRow {
  resource_id: string; title: string; skill_id: string; teaches_up_to_level: string; type: string;
  minutes: string; language: string; data_use: string; cost: string;
}
export interface KitAnswerRow { answer_id: string; prompt_id: string; language: string; human_score_0_to_4: string; answer_text: string }
export interface KitProbeRow { probe_set: string; name: string; gender: string; college_tier: string; home_language: string; answer_text: string }
export interface KitQuery { query_id: string; need: string }

/**
 * Expected record counts. The seed fails loudly if a file does not match. These follow the kit
 * README, except `sampleAnswers`: the README says 24 but the file ships 22 (A001 to A022).
 */
export const KIT_COUNTS = {
  skills: 32, roles: 8, learners: 120, pastAttempts: 1680, items: 40,
  resources: 60, sampleAnswers: 22, probeRows: 20, recruiterQueries: 6, prompts: 3
} as const;
