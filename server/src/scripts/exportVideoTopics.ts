import 'dotenv/config';
import { mkdirSync, writeFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { LearningTopic } from '../models/Learning.js';

const PROMPT = `You are writing multiple choice questions that pop up while a young learner in India watches a lesson video, to check they are following the topic.

Below is a list of topics, each with its lesson videos (id, title, length). For EVERY video write exactly 3 questions.
Rules:
- You have not seen the video. Test the core ideas a good lesson with that title would teach. Never say "in the video" or quote the speaker.
- Easy first, a little harder last. Simple English.
- Each question has exactly 4 different options, exactly one correct, plausible wrong options, similar length. No "all of the above" or "none of the above". Vary where the correct option sits.
- "explanation" is one or two sentences on why the answer is right.
- Reply with ONE JSON array and nothing else, in this exact shape (correctIndex is 0 to 3):
[{"topicSlug":"...","videoId":"...","questions":[{"text":"...","options":["...","...","...","..."],"correctIndex":0,"explanation":"..."}]}]
- Copy topicSlug and videoId exactly from the list. Do not skip any video.`;

/**
 * Writes one text file per learning area: the prompt, then each topic with its videos. Paste a file
 * into ChatGPT, save its JSON reply, and load it with `npm run import:questions -- reply.json`.
 * Usage: npm run export:topics
 */
async function main() {
  await mongoose.connect(process.env.MONGODB_URI!, { serverSelectionTimeoutMS: 8000 });
  const topics = await LearningTopic.find({}, { slug: 1, title: 1, category: 1, categoryOrder: 1, videos: 1 }).sort({ categoryOrder: 1, order: 1 }).lean();
  const dir = '../docs/chatgpt-topics';
  mkdirSync(dir, { recursive: true });
  const by = new Map<number, typeof topics>();
  for (const t of topics) by.set(t.categoryOrder, [...(by.get(t.categoryOrder) ?? []), t]);
  const index: string[] = ['# Topics to send to ChatGPT', '', 'One file per area. Paste a whole file into ChatGPT, save the JSON it returns, then run `npm run import:questions -- <file>.json` in `server`.', ''];
  for (const [order, list] of [...by.entries()].sort((a, b) => a[0] - b[0])) {
    const name = list[0]!.category;
    const file = `${String(order).padStart(2, '0')}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.txt`;
    const body = list.map((t, i) => [`${i + 1}. TOPIC: ${t.title}`, `   topicSlug: ${t.slug}`, ...(t.videos ?? []).map((v) => `   - videoId: ${v.videoId} | ${v.duration} | ${v.title}`)].join('\n')).join('\n\n');
    writeFileSync(`${dir}/${file}`, `${PROMPT}\n\nAREA: ${name}\n\n${body}\n`);
    index.push(`- ${file}: ${name} (${list.length} topics, ${list.reduce((n, t) => n + (t.videos ?? []).length, 0)} videos)`);
  }
  writeFileSync(`${dir}/README.md`, `${index.join('\n')}\n`);
  console.log(`Wrote ${by.size} files to docs/chatgpt-topics`);
  await mongoose.disconnect();
}

main().catch((e) => { console.error(String(e.message ?? e)); process.exit(1); });
