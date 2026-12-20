import 'dotenv/config';
import mongoose from 'mongoose';
import { LearningTopic } from '../models/Learning.js';

/**
 * Copies the lesson videos of each topic from the portal's topic database (read only) into this
 * app's learning topics, matched by slug. Nothing is written to the source.
 * Usage: npm run import:videos
 */
async function main() {
  const source = process.env.SKILLBRIDGE_MONGO_URI;
  const target = process.env.MONGODB_URI;
  if (!source || !target) throw new Error('SKILLBRIDGE_MONGO_URI and MONGODB_URI must be set');
  const from = await mongoose.createConnection(source, { serverSelectionTimeoutMS: 8000 }).asPromise();
  await mongoose.connect(target, { serverSelectionTimeoutMS: 8000 });
  const rows = await from.db!.collection('learningtopics').find({}, { projection: { slug: 1, videos: 1 } }).toArray();
  let matched = 0;
  let videos = 0;
  const missing: string[] = [];
  for (const r of rows) {
    const list = ((r.videos ?? []) as Record<string, string>[])
      .filter((v) => v.videoId && v.embedUrl)
      .map((v) => ({ videoId: v.videoId, title: v.title ?? '', channel: v.channel ?? '', duration: v.duration ?? '', views: v.views ?? '', thumbnail: v.thumbnail ?? '', embedUrl: v.embedUrl }));
    // The portal's slug is "<category>--<topic>"; this app's slug is the topic part alone.
    const slug = String(r.slug).includes('--') ? String(r.slug).split('--').slice(1).join('--') : String(r.slug);
    const res = await LearningTopic.updateOne({ slug }, { $set: { videos: list } });
    if (res.matchedCount) { matched += 1; videos += list.length; } else missing.push(String(r.slug));
  }
  console.log(`Topics in source: ${rows.length}. Matched here: ${matched}. Videos copied: ${videos}.`);
  if (missing.length) console.log(`Not in this app (${missing.length}), first few: ${missing.slice(0, 3).join(', ')}`);
  await from.close();
  await mongoose.disconnect();
}

main().catch((e) => { console.error(String(e.message ?? e)); process.exit(1); });
