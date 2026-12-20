import type { DeviceReport, IntegritySignals } from 'shared';

/** Thresholds are deliberately generous: a flag is context for a person, not a verdict. */
export const LIMITS = {
  /** Faster than this on a code item is not plausible reading plus typing. */
  minCodeSeconds: 20,
  minOtherSeconds: 4,
  pasteCount: 3,
  largestPaste: 300,
  tabSwitches: 5,
  blurMs: 30_000,
  focusLostCount: 3,
  typedKeystrokes: 80,
  pausesInBursts: 4,
  fullscreenExits: 2,
  faceMissingCount: 2,
  faceMissingMs: 20_000,
  multiFaceCount: 1,
  lookAwayCount: 4,
  gazeAwayCount: 5,
  handAnomalyCount: 2,
  deviceSeenCount: 1,
  cameraBlockedCount: 1
} as const;

export interface FlagInput {
  type: string;
  secondsTaken: number;
  signals?: IntegritySignals;
  /** A verified desktop report, when one was accepted. */
  report?: DeviceReport;
  /** How many other learners handed in the same code shape for this item. */
  similarLearners?: number;
  /** False when the explanation names nothing from the code. Undefined when it was not checked. */
  explanationMentionsCode?: boolean;
}

/** Plain-language reasons, in a stable order. An empty list means nothing stood out. */
export function computeFlags(input: FlagInput): string[] {
  const flags: string[] = [];
  const s = input.signals ?? {};
  const minSeconds = input.type === 'code' ? LIMITS.minCodeSeconds : LIMITS.minOtherSeconds;
  if (input.secondsTaken < minSeconds) flags.push('Answered faster than reading the question would normally allow');
  if ((s.pasteCount ?? 0) >= LIMITS.pasteCount || (s.largestPaste ?? 0) >= LIMITS.largestPaste) flags.push('Large or repeated paste into the answer');
  if ((s.tabSwitches ?? 0) >= LIMITS.tabSwitches || (s.blurMs ?? 0) >= LIMITS.blurMs) flags.push('Left the challenge screen several times');
  const typedInOneRun = (s.keystrokes ?? 0) >= LIMITS.typedKeystrokes && ((s.corrections ?? 0) === 0 || ((s.corrections ?? 0) <= 1 && (s.pauseCount ?? 0) >= LIMITS.pausesInBursts));
  if (typedInOneRun) flags.push('Long answer typed in one run with almost no corrections');
  if ((s.fullscreenExits ?? 0) >= LIMITS.fullscreenExits) flags.push('Left full-screen mode several times');
  if (s.cameraOn === false) flags.push('The camera was not running during the attempt');
  if ((s.faceMissingCount ?? 0) >= LIMITS.faceMissingCount || (s.faceMissingMs ?? 0) >= LIMITS.faceMissingMs) flags.push('Face was not visible to the camera several times');
  if ((s.multiFaceCount ?? 0) >= LIMITS.multiFaceCount) flags.push('More than one person was seen by the camera');
  if ((s.lookAwayCount ?? 0) >= LIMITS.lookAwayCount) flags.push('Looked away from the screen repeatedly');
  if ((s.gazeAwayCount ?? 0) >= LIMITS.gazeAwayCount) flags.push('Eyes pointed away from the screen for long stretches');
  if ((s.handAnomalyCount ?? 0) >= LIMITS.handAnomalyCount) flags.push('Unusual hands in view: more than two, or a hand over the face');
  if ((s.deviceSeenCount ?? 0) >= LIMITS.deviceSeenCount) flags.push('A phone or book was held in view of the camera');
  if ((s.cameraBlockedCount ?? 0) >= LIMITS.cameraBlockedCount) flags.push('The camera view was blocked or dark');
  if ((input.similarLearners ?? 0) > 0) flags.push(`Code has the same shape as ${input.similarLearners} other learner${input.similarLearners === 1 ? '' : 's'}' answer${input.similarLearners === 1 ? '' : 's'}`);
  if (input.explanationMentionsCode === false) flags.push('The explanation does not mention anything from the code');
  if (input.report) {
    if (input.report.blockedScans > 0) flags.push(`Blocked programs were running: ${input.report.blockedCategories.join(', ')}`);
    if (input.report.focusLostCount >= LIMITS.focusLostCount) flags.push('The exam window lost focus several times');
  }
  return flags;
}
