import 'dotenv/config';
import { readFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { LearningTopic, VideoQuestion } from '../models/Learning.js';
import { durationSeconds, parseGenerated, spacedTimes } from '../services/videoQuestions/videoQuestionService.js';

/**
 * Loads the questions ChatGPT wrote (the JSON array the exported prompt asks for). Each video gets
 * its questions at evenly spaced times; the admin can move them later. A video that already has
 * questions is skipped unless --replace is given. Bad entries are reported and skipped.
 * Usage: npm run import:questions -- reply.json [--replace]
 */
async function main() {
  const file = process.argv[2];
  if (!file) throw new Error('Usage: npm run import:questions -- reply.json [--replace]');
  const replace = process.argv.includes('--replace');
  let text = readFileSync(file, 'utf8').trim();
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const entries = JSON.parse(text) as { topicSlug: string; videoId: string; questions: unknown[] }[];
  if (!Array.isArray(entries)) throw new Error('The file must hold a JSON array');
  await mongoose.connect(process.env.MONGODB_URI!, { serverSelectionTimeoutMS: 8000 });
  let added = 0, videos = 0, skipped = 0;
  const bad: string[] = [];
  for (const e of entries) {
    const topic = await LearningTopic.findOne({ slug: e.topicSlug }, { videos: 1 }).lean();
    const video = topic?.videos?.find((v) => v.videoId === e.videoId);
    if (!topic || !video) { bad.push(`${e.topicSlug} / ${e.videoId}: not in the library`); continue; }
    const qs = Array.isArray(e.questions) ? parseGenerated(JSON.stringify({ questions: e.questions }), e.questions.length) : null;
    if (!qs || qs.length === 0) { bad.push(`${e.topicSlug} / ${e.videoId}: a question broke the rules`); continue; }
    const have = await VideoQuestion.countDocuments({ topicSlug: e.topicSlug, videoId: e.videoId });
    if (have > 0 && !replace) { skipped += 1; continue; }
    if (have > 0) await VideoQuestion.deleteMany({ topicSlug: e.topicSlug, videoId: e.videoId });
    const times = spacedTimes(durationSeconds(video.duration ?? ''), qs.length);
    await VideoQuestion.insertMany(qs.map((q, i) => ({ ...q, topicSlug: e.topicSlug, videoId: e.videoId, atSeconds: times[i]!, active: true, source: 'admin' })));
    added += qs.length;
    videos += 1;
  }
  console.log(`Added ${added} questions to ${videos} videos. Skipped ${skipped} that already had questions. Problems: ${bad.length}.`);
  for (const b of bad.slice(0, 20)) console.log(`  ${b}`);
  await mongoose.disconnect();
}

main().catch((e) => { console.error(String(e.message ?? e)); process.exit(1); });
