import { Types } from 'mongoose';
import type { LearningProgress, LearningTopic, VideoAnswer, VideoQuestion } from '../../models/Learning.js';
import { SKILL_TOPICS, topicWeight } from './skillTopics.js';

type Localized = { en: string; kn?: string; hi?: string };
interface SkillRow { skillId: string; name: Localized; level: number; requiredLevel: number }

export interface RecommendDeps {
  /** The learner's role skills with proven and required levels, as the dashboard shows them. */
  skillRows: (learnerId: string) => Promise<SkillRow[]>;
  topics: typeof LearningTopic;
  progress: typeof LearningProgress;
  questions: typeof VideoQuestion;
  answers: typeof VideoAnswer;
}

/** Each later video in a topic counts a little less, so a topic's best video comes first. */
const POSITION_STEP = 0.12;
/** A topic already completed still helps, but a fresh one helps more. */
const COMPLETED_FACTOR = 0.35;
/**
 * Re-ranking: each video already picked from the same topic, or for the same main skill, cuts the next
 * one's score by this factor. Without it one strong topic fills the top of the list and smaller gaps
 * never show; with it every missing skill gets a video near the top.
 */
const REPEAT_FACTOR = 0.6;
/** A video whose questions have all been answered has been watched; it sinks to the bottom. */
const WATCHED_FACTOR = 0.15;

/**
 * Library videos ranked for one learner by the skills their target role needs and they have not proven yet.
 *
 * score(video) = sum over the skills it teaches of  gap × topicWeight(rank of the topic for that skill)
 *                × position in its topic × (completed topic ? 0.35 : 1) × (watched ? 0.15 : 1)
 *
 * gap is required level minus proven level (1 to 3), so the biggest gaps lead. A topic that teaches two
 * missing skills adds both. Only proven levels count, as everywhere else: a skill the learner claims but
 * has not shown is still a gap. The list is then re-ranked so no single topic or skill fills it.
 */
export function createRecommendService(deps: RecommendDeps) {
  async function recommended(learnerId: string, limit = 20) {
    const lid = new Types.ObjectId(learnerId);
    const rows = await deps.skillRows(learnerId);
    const gaps = rows.filter((r) => r.requiredLevel > r.level).sort((a, b) => b.requiredLevel - b.level - (a.requiredLevel - a.level) || a.level - b.level);

    // topic slug -> the gap skills it teaches, with how strongly
    const teaches = new Map<string, { skill: SkillRow; weight: number }[]>();
    for (const g of gaps) {
      (SKILL_TOPICS[g.skillId] ?? []).forEach((slug, rank) => {
        const list = teaches.get(slug) ?? [];
        list.push({ skill: g, weight: (g.requiredLevel - g.level) * topicWeight(rank) });
        teaches.set(slug, list);
      });
    }
    const slugs = [...teaches.keys()];
    const [topics, progress, answered] = await Promise.all([
      deps.topics.find({ slug: { $in: slugs } }, { slug: 1, title: 1, category: 1, videos: 1 }).lean(),
      deps.progress.find({ learnerId: lid, topicSlug: { $in: slugs } }, { topicSlug: 1, status: 1 }).lean(),
      deps.answers.aggregate<{ _id: string; n: number }>([{ $match: { learnerId: lid, topicSlug: { $in: slugs } } }, { $group: { _id: '$videoId', n: { $sum: 1 } } }])
    ]);
    const videoIds = topics.flatMap((t) => (t.videos ?? []).map((v) => v.videoId as string));
    const visible = await deps.questions.aggregate<{ _id: string; n: number }>([
      { $match: { videoId: { $in: videoIds }, active: true, $or: [{ source: 'admin' }, { review: 'approved' }] } },
      { $group: { _id: '$videoId', n: { $sum: 1 } } }
    ]);
    const done = new Set(progress.filter((p) => p.status === 'completed').map((p) => p.topicSlug));
    const answeredBy = new Map(answered.map((a) => [a._id, a.n]));
    const questionsBy = new Map(visible.map((q) => [q._id, q.n]));

    const items = topics.flatMap((t) => {
      const why = teaches.get(t.slug) ?? [];
      const base = why.reduce((sum, w) => sum + w.weight, 0);
      return (t.videos ?? []).map((v, i) => {
        const questions = questionsBy.get(v.videoId as string) ?? 0;
        const answeredCount = answeredBy.get(v.videoId as string) ?? 0;
        const watched = questions > 0 && answeredCount >= questions;
        const score = base * Math.max(0.5, 1 - POSITION_STEP * i) * (done.has(t.slug) ? COMPLETED_FACTOR : 1) * (watched ? WATCHED_FACTOR : 1);
        return {
          videoId: v.videoId as string, title: v.title ?? '', channel: v.channel ?? '', duration: v.duration ?? '',
          thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
          topicSlug: t.slug, topicTitle: t.title, category: t.category,
          score: Math.round(score * 100) / 100,
          questions, answered: Math.min(answeredCount, questions), watched, topicCompleted: done.has(t.slug),
          forSkills: why.sort((a, b) => b.weight - a.weight).map((w) => ({ skillId: w.skill.skillId, name: w.skill.name, level: w.skill.level, requiredLevel: w.skill.requiredLevel }))
        };
      });
    });
    items.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));

    // Greedy pick: take the best video after the repeat penalty, then update the counts.
    const picked: typeof items = [];
    const perTopic = new Map<string, number>();
    const perSkill = new Map<string, number>();
    const rest = [...items];
    while (picked.length < limit && rest.length > 0) {
      let bestAt = 0;
      let bestScore = -1;
      rest.forEach((v, i) => {
        const main = v.forSkills[0]?.skillId ?? '';
        const adjusted = v.score * REPEAT_FACTOR ** ((perTopic.get(v.topicSlug) ?? 0) + (perSkill.get(main) ?? 0));
        if (adjusted > bestScore) { bestScore = adjusted; bestAt = i; }
      });
      const [v] = rest.splice(bestAt, 1);
      picked.push(v!);
      perTopic.set(v!.topicSlug, (perTopic.get(v!.topicSlug) ?? 0) + 1);
      const main = v!.forSkills[0]?.skillId ?? '';
      perSkill.set(main, (perSkill.get(main) ?? 0) + 1);
    }

    return {
      gaps: gaps.map((g) => ({ skillId: g.skillId, name: g.name, level: g.level, requiredLevel: g.requiredLevel, topics: (SKILL_TOPICS[g.skillId] ?? []).length })),
      items: picked
    };
  }

  return { recommended };
}

export type RecommendService = ReturnType<typeof createRecommendService>;
