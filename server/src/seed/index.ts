import 'dotenv/config';
import mongoose from 'mongoose';
import { Skill } from '../models/Skill.js';
import { Role } from '../models/Role.js';
import { Learner } from '../models/Learner.js';
import { Challenge } from '../models/Challenge.js';
import { Resource } from '../models/Resource.js';
import { Attempt } from '../models/Attempt.js';
import { User } from '../models/User.js';
import { EvalAnswer, ProbeRow, RecruiterQuery } from '../models/KitReference.js';
import { calibrateItems } from '../services/adaptive/calibrate.js';
import { GENESIS_HASH, linkHash } from '../services/chain/hash.js';
import {
  KIT_COUNTS, readCsv, readJson, readText,
  type KitAnswerRow, type KitAttemptRow, type KitItemRow, type KitLearner, type KitProbeRow,
  type KitQuery, type KitResourceRow, type KitRole, type KitSkillRow
} from './kit.js';
import {
  assignPseudonyms, parseLevels, toEvalAnswer, toKitItem, toLearner, toProbeRow,
  toPromptItem, toResource, toRole, toSkill
} from './transform.js';
import { buildUsers } from './users.js';
import { OUR_CHALLENGES } from './challenges.js';

function expectCount(label: string, actual: number, expected: number): void {
  if (actual !== expected) throw new Error(`Kit ${label}: expected ${expected}, found ${actual}`);
}

/** Reads every kit file and checks its size against the kit README before anything is written. */
function readWholeKit() {
  const kit = {
    skills: readCsv<KitSkillRow>('skills/taxonomy.csv'),
    levels: parseLevels(readText('skills/levels.md')),
    roles: readJson<KitRole[]>('jobs/roles.json'),
    learners: readJson<KitLearner[]>('learners/learners.json'),
    pastAttempts: readCsv<KitAttemptRow>('learners/past_attempts.csv'),
    items: readCsv<KitItemRow>('items/item_bank.csv'),
    resources: readCsv<KitResourceRow>('resources/free_resources.csv'),
    prompts: readJson<Record<string, string>>('answers/prompts.json'),
    sampleAnswers: readCsv<KitAnswerRow>('answers/sample_answers.csv'),
    probeRows: readCsv<KitProbeRow>('fairness/probe_pairs.csv'),
    recruiterQueries: readJson<KitQuery[]>('employers/recruiter_queries.json')
  };
  for (const key of Object.keys(KIT_COUNTS) as (keyof typeof KIT_COUNTS)[]) {
    const value = kit[key];
    expectCount(key, Array.isArray(value) ? value.length : Object.keys(value).length, KIT_COUNTS[key]);
  }
  return kit;
}

/** Builds hash-chained attempt documents, in kit order, for every learner. */
function chainAttempts(rows: KitAttemptRow[], learnerIds: Map<string, mongoose.Types.ObjectId>) {
  const heads = new Map<string, { hash: string; seq: number }>();
  return rows.map((row) => {
    const learnerId = learnerIds.get(row.learner_id);
    if (!learnerId) throw new Error(`Attempt for unknown learner ${row.learner_id}`);
    const head = heads.get(row.learner_id) ?? { hash: GENESIS_HASH, seq: 0 };
    const fields = {
      learnerId: learnerId.toString(), challengeId: row.item_id, source: 'kit-history',
      correct: row.correct === '1', secondsTaken: Number(row.seconds_taken), seq: head.seq + 1
    };
    const hash = linkHash(head.hash, fields);
    heads.set(row.learner_id, { hash, seq: fields.seq });
    return { ...fields, learnerId, prevHash: head.hash, hash };
  });
}

async function seed(): Promise<void> {
  const kit = readWholeKit();
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set');
  const demoPassword = process.env.DEMO_PASSWORD;
  if (!demoPassword || demoPassword.length < 8) throw new Error('DEMO_PASSWORD (8+ characters) is not set');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });

  // `any` because the models have different document types; only deleteMany, countDocuments
  // and modelName are used on this list, and those behave the same for every model.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const models: mongoose.Model<any>[] = [
    User, Skill, Role, Learner, Challenge, Resource, Attempt, EvalAnswer, ProbeRow, RecruiterQuery
  ];
  await Promise.all(models.map((m) => m.deleteMany({})));

  await Skill.insertMany(kit.skills.map((s) => toSkill(s, kit.levels)));
  await Role.insertMany(kit.roles.map(toRole));

  const pseudonyms = assignPseudonyms(kit.learners.map((l) => l.learner_id));
  const learners = await Learner.insertMany(
    kit.learners.map((l, i) => toLearner(l, i, pseudonyms.get(l.learner_id) ?? l.learner_id))
  );
  const learnerIds = new Map(learners.map((l) => [l.kitId, l._id]));
  const users = await User.insertMany(await buildUsers(learners, demoPassword));
  await Learner.bulkWrite(
    users.filter((u) => u.learnerId).map((u) => ({
      updateOne: { filter: { _id: u.learnerId }, update: { $set: { userId: u._id } } }
    }))
  );

  const calibrated = calibrateItems(
    kit.pastAttempts.map((a) => ({ itemId: a.item_id, correct: a.correct === '1' }))
  );
  await Challenge.insertMany([
    ...kit.items.map((row) => toKitItem(row, calibrated)),
    ...Object.entries(kit.prompts).map(([id, text]) => toPromptItem(id, text)),
    ...OUR_CHALLENGES
  ]);

  await Resource.insertMany(kit.resources.map(toResource));
  await Attempt.insertMany(chainAttempts(kit.pastAttempts, learnerIds));
  await EvalAnswer.insertMany(kit.sampleAnswers.map((a) => toEvalAnswer(a, kit.prompts)));
  await ProbeRow.insertMany(kit.probeRows.map(toProbeRow));
  await RecruiterQuery.insertMany(kit.recruiterQueries.map((q) => ({ _id: q.query_id, need: q.need })));

  const counts = await Promise.all(models.map(async (m) => [m.modelName, await m.countDocuments()] as const));
  console.table(Object.fromEntries(counts));
  console.log(`Item difficulty: ${calibrated.size} calibrated from history, ${kit.items.length - calibrated.size} from the kit`);
  await mongoose.disconnect();
}

seed().catch(async (err: unknown) => {
  console.error('Seed failed:', err instanceof Error ? err.message : err);
  await mongoose.disconnect();
  process.exit(1);
});
