import { readFileSync } from 'node:fs';
import { z } from 'zod';

/**
 * The learning map: 25 categories and their topics. Plain text only, validated on load so a bad
 * edit to topics.json fails the seed instead of reaching the database.
 */
const fileSchema = z.array(
  z.object({
    order: z.number().int().min(1),
    category: z.string().min(1).max(120),
    note: z.string().max(400).default(''),
    topics: z.array(z.string().min(2).max(200)).min(1)
  })
);

export const slugify = (text: string) =>
  text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);

export interface TopicRow {
  slug: string;
  title: string;
  category: string;
  categorySlug: string;
  categoryOrder: number;
  categoryNote: string;
  order: number;
  searchQuery: string;
}

/** Topic rows with unique slugs. A repeated title gets a numeric suffix. */
export function buildTopicRows(): TopicRow[] {
  const raw = JSON.parse(readFileSync(new URL('./topics.json', import.meta.url), 'utf-8')) as unknown;
  const categories = fileSchema.parse(raw);
  const used = new Set<string>();
  const rows: TopicRow[] = [];
  for (const c of categories) {
    c.topics.forEach((title, i) => {
      const base = slugify(title) || `topic-${c.order}-${i + 1}`;
      let slug = base;
      for (let n = 2; used.has(slug); n += 1) slug = `${base.slice(0, 110)}-${n}`;
      used.add(slug);
      rows.push({
        slug, title, category: c.category, categorySlug: slugify(c.category), categoryOrder: c.order,
        categoryNote: c.note, order: i + 1, searchQuery: `${title} tutorial for beginners`
      });
    });
  }
  return rows;
}
