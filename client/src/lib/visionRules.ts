/**
 * Extra camera checks beyond "is there a face": where the eyes point, hands in frame, a phone or book held up, and a
 * covered lens. Pure logic with no camera or DOM, so it can be tested on its own. Only the counters ever leave the device;
 * no frame, landmark or image is stored or sent. Like the face rules, the limits are generous on purpose: a glance at the
 * keyboard, typing hands, or a blink must never count.
 */

export const VISION_RULES = {
  /** Eyes pointing clearly to one side, or upward, for this long. Looking down is left alone: people read and type. */
  gazeAwayAfterMs: 4000,
  gazeSideLimit: 0.55,
  gazeUpLimit: 0.65,
  /** More than two hands visible at once. */
  handsAfterMs: 1500,
  handsMax: 2,
  /** A hand over this share of the face, for this long (covering the mouth, holding something to the face). */
  handOnFaceAfterMs: 2500,
  handOnFaceShare: 0.35,
  /** A phone or a book held in view. */
  deviceAfterMs: 1500,
  deviceScore: 0.5,
  deviceNames: ['cell phone', 'book'],
  /** Lens covered or the room dark enough that nothing can be seen (mean brightness 0-255). */
  blockedAfterMs: 2000,
  darkLuma: 14
} as const;

export type VisionKind = 'gaze' | 'hands' | 'device' | 'blocked';
export type VisionStatus = 'ok' | VisionKind;

export interface VisionCounters {
  gazeAwayCount: number;
  handAnomalyCount: number;
  deviceSeenCount: number;
  cameraBlockedCount: number;
}

export const emptyVisionCounters = (): VisionCounters => ({
  gazeAwayCount: 0,
  handAnomalyCount: 0,
  deviceSeenCount: 0,
  cameraBlockedCount: 0
});

export interface VisionSample {
  gaze: boolean;
  hands: boolean;
  device: boolean;
  blocked: boolean;
}

const AFTER: Record<VisionKind, number> = {
  gaze: VISION_RULES.gazeAwayAfterMs,
  hands: Math.min(VISION_RULES.handsAfterMs, VISION_RULES.handOnFaceAfterMs),
  device: VISION_RULES.deviceAfterMs,
  blocked: VISION_RULES.blockedAfterMs
};

const FIELD: Record<VisionKind, keyof VisionCounters> = {
  gaze: 'gazeAwayCount',
  hands: 'handAnomalyCount',
  device: 'deviceSeenCount',
  blocked: 'cameraBlockedCount'
};

const KINDS = ['gaze', 'hands', 'device', 'blocked'] as const;

export class VisionMonitor {
  counters: VisionCounters;
  private since: Record<VisionKind, number | null> = { gaze: null, hands: null, device: null, blocked: null };
  private counted: Record<VisionKind, boolean> = { gaze: false, hands: false, device: false, blocked: false };
  /** Per-kind wait, so a hand over the face can use a longer wait than a third hand appearing. */
  private wait: Record<VisionKind, number> = { ...AFTER };

  constructor(start: VisionCounters = emptyVisionCounters()) {
    this.counters = { ...start };
  }

  /**
   * Feeds one sample. A kind counts once per episode, after it has lasted long enough, and the learner is told about it
   * for as long as it continues. Returns the status to show, or `ok`.
   */
  update(sample: VisionSample, now: number, waits: Partial<Record<VisionKind, number>> = {}): VisionStatus {
    let shown: VisionStatus = 'ok';
    for (const kind of KINDS) {
      if (!sample[kind]) {
        this.since[kind] = null;
        this.counted[kind] = false;
        continue;
      }
      if (this.since[kind] === null) this.since[kind] = now;
      const needed = waits[kind] ?? this.wait[kind];
      if (now - (this.since[kind] as number) < needed) continue;
      if (shown === 'ok') shown = kind;
      if (!this.counted[kind]) {
        this.counted[kind] = true;
        this.counters[FIELD[kind]] += 1;
      }
    }
    return shown;
  }

  /** The camera stopped: open episodes end without being counted again. */
  reset(): void {
    this.since = { gaze: null, hands: null, device: null, blocked: null };
    this.counted = { gaze: false, hands: false, device: false, blocked: false };
  }
}

export interface Category {
  categoryName: string;
  score: number;
}

const score = (cats: Category[], name: string): number => cats.find((c) => c.categoryName === name)?.score ?? 0;

/**
 * Eye direction from MediaPipe face blendshapes. `side` is how far both eyes point to the same side (0 to 1);
 * `up` is how far they point upward. Looking down is not measured on purpose.
 */
export function gazeFromBlendshapes(cats: Category[]): { side: number; up: number } {
  // For one eye, "in" is toward the nose and "out" is away from it; both eyes together point to one side when one eye
  // looks out while the other looks in.
  const towardLeft = (score(cats, 'eyeLookOutLeft') + score(cats, 'eyeLookInRight')) / 2;
  const towardRight = (score(cats, 'eyeLookInLeft') + score(cats, 'eyeLookOutRight')) / 2;
  const up = (score(cats, 'eyeLookUpLeft') + score(cats, 'eyeLookUpRight')) / 2;
  return { side: Math.max(towardLeft, towardRight), up };
}

export function isGazeAway(g: { side: number; up: number }): boolean {
  return g.side >= VISION_RULES.gazeSideLimit || g.up >= VISION_RULES.gazeUpLimit;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function boxOf(points: Array<{ x: number; y: number }>): Box | null {
  if (points.length === 0) return null;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** Share of the face box that the hand box covers (0 to 1). */
export function overlapOfFace(face: Box, hand: Box): number {
  const w = Math.min(face.x + face.w, hand.x + hand.w) - Math.max(face.x, hand.x);
  const h = Math.min(face.y + face.h, hand.y + hand.h) - Math.max(face.y, hand.y);
  if (w <= 0 || h <= 0 || face.w <= 0 || face.h <= 0) return 0;
  return (w * h) / (face.w * face.h);
}

/** What is odd about the hands in frame: more than two of them, or one covering the face. Typing hands are fine. */
export function handIssue(hands: Array<Array<{ x: number; y: number }>>, face: Box | null): 'many' | 'covering' | null {
  if (hands.length > VISION_RULES.handsMax) return 'many';
  if (!face) return null;
  for (const hand of hands) {
    const box = boxOf(hand);
    if (box && overlapOfFace(face, box) >= VISION_RULES.handOnFaceShare) return 'covering';
  }
  return null;
}

/** True when a phone or a book is in view with enough confidence. */
export function deviceInView(detections: Array<{ categories: Category[] }>): boolean {
  return detections.some((d) =>
    d.categories.some((c) => (VISION_RULES.deviceNames as readonly string[]).includes(c.categoryName) && c.score >= VISION_RULES.deviceScore)
  );
}

/** Mean brightness (0-255) of RGBA pixel data. */
export function meanLuma(rgba: ArrayLike<number>): number {
  const pixels = Math.floor(rgba.length / 4);
  if (pixels === 0) return 255;
  let sum = 0;
  for (let i = 0; i < pixels; i += 1) {
    sum += 0.299 * (rgba[i * 4] ?? 0) + 0.587 * (rgba[i * 4 + 1] ?? 0) + 0.114 * (rgba[i * 4 + 2] ?? 0);
  }
  return sum / pixels;
}

export const isBlocked = (luma: number): boolean => luma < VISION_RULES.darkLuma;
