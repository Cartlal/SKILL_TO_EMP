import 'dotenv/config';
import mongoose from 'mongoose';
import { LearningTopic } from '../../models/Learning.js';
import { buildTopicRows } from './topics.js';

/**
 * Loads the learning map without touching anything else. Safe to run on a database that holds
 * real progress: topics are matched by slug and progress is never read or changed.
 * Usage: npm run seed:learning
 */
async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  const rows = buildTopicRows();
  const result = await LearningTopic.bulkWrite(rows.map((r) => ({ updateOne: { filter: { slug: r.slug }, update: { $set: r }, upsert: true } })));
  console.log(`Learning map: ${rows.length} topics (${result.upsertedCount} added, ${result.modifiedCount} updated)`);
  await mongoose.disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
