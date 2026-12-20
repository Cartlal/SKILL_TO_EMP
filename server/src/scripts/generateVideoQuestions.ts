import 'dotenv/config';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { LearningTopic, VideoAnswer, VideoQuestion, VideoSwitch } from '../models/Learning.js';
import { createGeminiClient } from '../services/evaluator/gemini.js';
import { fetchTranscript } from '../services/videoQuestions/transcript.js';
import { createVideoQuestionService } from '../services/videoQuestions/videoQuestionService.js';

/**
 * Pre-generates 5 pop-up questions from each video's captions (title only when it has none) for each video that has none, so the library is ready before
 * students open it. Videos that already have questions are skipped, so it is safe to re-run.
 * Usage: npm run videos:generate -- [--limit N] [--per-topic N] [--workers N]
 *   --limit N      stop after N videos (use a small number first: each one is a model call)
 *   --per-topic N  only the first N videos of each topic (default 3, all)
 */
async function main() {
  
  if (!env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set');
  const arg = (name: string, d: number) => { const i = process.argv.indexOf(name); return i > 0 ? Number(process.argv[i + 1]) : d; };
  const limit = arg('--limit', Infinity);
  const perTopic = arg('--per-topic', 3);
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  const llm = createGeminiClient({ apiKey: env.GEMINI_API_KEY, model: env.LLM_MODEL, timeoutMs: env.LLM_TIMEOUT_MS });
  const svc = createVideoQuestionService({ topics: LearningTopic, questions: VideoQuestion, answers: VideoAnswer, switches: VideoSwitch, llm, transcripts: fetchTranscript });
  const topics = await LearningTopic.find({}, { slug: 1, videos: 1 }).sort({ categoryOrder: 1, order: 1 }).lean();
  let done = 0, skipped = 0, failed = 0;
  const jobs: { slug: string; videoId: string }[] = [];
  for (const t of topics) for (const v of (t.videos ?? []).slice(0, perTopic)) jobs.push({ slug: t.slug, videoId: v.videoId! });
  const queue = jobs.slice(0);
  // A small pool: fast enough to finish, gentle enough to stay under the model's rate limit.
  const worker = async () => {
    for (let job = queue.shift(); job && done < limit; job = queue.shift()) {
      try {
        await svc.generate({ topicSlug: job.slug, videoId: job.videoId });
        done += 1;
        if (done % 25 === 0) console.log(`  ${done} videos done`);
      } catch (e) {
        if ((e as { code?: string }).code === 'ALREADY_HAS_QUESTIONS') skipped += 1;
        else { failed += 1; console.log(`failed ${job.slug} ${job.videoId}: ${(e as Error).message.slice(0, 120)}`); }
      }
    }
  };
  await Promise.all(Array.from({ length: arg('--workers', 3) }, worker));
  console.log(`Generated for ${done} videos, skipped ${skipped} that already had questions, ${failed} failed.`);
  await mongoose.disconnect();
}

main().catch((e) => { console.error(String(e.message ?? e)); process.exit(1); });
