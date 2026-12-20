/**
 * Turns a stream of "how many faces, which way is the head turned" samples into counted episodes.
 * Pure logic with no camera or DOM, so it can be tested on its own. Only these counters ever leave the device.
 */
export interface FaceSample {
  /** Faces found in the frame. */
  faces: number;
  /** Head turn of the single face: 0 is straight on, about +-0.5 is a clear side view. Null when it cannot be told. */
  yaw: number | null;
}

export interface FaceCounters {
  faceMissingCount: number;
  faceMissingMs: number;
  multiFaceCount: number;
  lookAwayCount: number;
}

export type FaceStatus = 'ok' | 'missing' | 'multiple' | 'away';

/** Generous on purpose: reading a question, glancing at a keyboard or a blink must not count. */
export const FACE_RULES = {
  missingAfterMs: 3000,
  multipleAfterMs: 1500,
  awayAfterMs: 3000,
  yawLimit: 0.5
} as const;

type Kind = 'missing' | 'multiple' | 'away';
const AFTER: Record<Kind, number> = {
  missing: FACE_RULES.missingAfterMs,
  multiple: FACE_RULES.multipleAfterMs,
  away: FACE_RULES.awayAfterMs
};

export const emptyFaceCounters = (): FaceCounters => ({ faceMissingCount: 0, faceMissingMs: 0, multiFaceCount: 0, lookAwayCount: 0 });

function kindOf(sample: FaceSample): Kind | null {
  if (sample.faces === 0) return 'missing';
  if (sample.faces > 1) return 'multiple';
  if (sample.yaw !== null && Math.abs(sample.yaw) > FACE_RULES.yawLimit) return 'away';
  return null;
}

export class FaceMonitor {
  counters: FaceCounters;
  private since: Record<Kind, number | null> = { missing: null, multiple: null, away: null };
  private counted: Record<Kind, boolean> = { missing: false, multiple: false, away: false };
  private lastAt: number | null = null;

  constructor(start: FaceCounters = emptyFaceCounters()) {
    this.counters = { ...start };
  }

  /** Feeds one sample. Returns what the learner should be told: a status only once it has lasted long enough to count. */
  update(sample: FaceSample, now: number): FaceStatus {
    const dt = this.lastAt === null ? 0 : Math.max(0, now - this.lastAt);
    this.lastAt = now;
    const active = kindOf(sample);
    let shown: FaceStatus = 'ok';

    (['missing', 'multiple', 'away'] as const).forEach((kind) => {
      if (kind !== active) {
        this.since[kind] = null;
        this.counted[kind] = false;
        return;
      }
      if (this.since[kind] === null) this.since[kind] = now;
      const lasted = now - (this.since[kind] as number);
      if (lasted < AFTER[kind]) return;
      shown = kind;
      if (!this.counted[kind]) {
        this.counted[kind] = true;
        if (kind === 'missing') {
          this.counters.faceMissingCount += 1;
          this.counters.faceMissingMs += Math.round(lasted);
        } else if (kind === 'multiple') this.counters.multiFaceCount += 1;
        else this.counters.lookAwayCount += 1;
      } else if (kind === 'missing') {
        this.counters.faceMissingMs += Math.round(dt);
      }
    });
    return shown;
  }

  /** The camera stopped or was blocked: from now on the learner counts as not visible. */
  reset(): void {
    this.since = { missing: null, multiple: null, away: null };
    this.counted = { missing: false, multiple: false, away: false };
    this.lastAt = null;
  }
}

/** Head turn from BlazeFace keypoints: nose offset from the eye midpoint, relative to the eye gap. */
export function yawFromKeypoints(points: Array<{ x: number; y: number }>): number | null {
  const [eyeA, eyeB, nose] = points;
  if (!eyeA || !eyeB || !nose) return null;
  const gap = Math.abs(eyeA.x - eyeB.x);
  if (gap < 0.01) return null;
  return (nose.x - (eyeA.x + eyeB.x) / 2) / gap;
}
