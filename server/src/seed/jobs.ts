import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Job } from '../models/Platform.js';
import { readJson, type KitRole } from './kit.js';

/**
 * Adds one open job per kit role under the demo employer, without touching anything else.
 * Safe to run again: a job with the same title for the same employer is left as it is.
 * Level 2 and above skills are must-haves; level 1 skills are nice to have.
 */
async function main() {
  await mongoose.connect(process.env.MONGODB_URI!);
  const recruiter = await User.findOne({ role: 'recruiter' }).lean();
  if (!recruiter) throw new Error('No recruiter account found. Run the seed first.');
  let added = 0;
  for (const r of readJson<KitRole[]>('jobs/roles.json')) {
    if (await Job.exists({ recruiterUserId: recruiter._id, title: r.title })) continue;
    await Job.create({
      recruiterUserId: recruiter._id, title: r.title, roleId: r.role_id, description: r.jd_text,
      skills: r.required_skills.map((s) => ({ skillId: s.skill_id, minLevel: s.min_level, must: s.min_level >= 2 })),
      workLanguages: [], openings: 2, status: 'open'
    });
    added += 1;
  }
  console.log(`Jobs added: ${added}`);
  await mongoose.disconnect();
}
void main();
