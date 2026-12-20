export interface TranscriptText {
  /** Lines like "[2:15] words said around that time", about 20 seconds each. */
  text: string;
  /** The last second the text covers. */
  lastSecond: number;
  lang: string;
}

export type TranscriptFetcher = (videoId: string, knownSeconds: number) => Promise<TranscriptText | null>;

const MAX_CHARS = 40000;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const decode = (t: string) => t.replace(/&amp;#39;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

/** Joins caption pieces into ~20 second lines with a start time, and cuts at MAX_CHARS. */
export function buildTranscript(segments: { text: string; offset: number; duration?: number }[], knownSeconds: number, lang: string): TranscriptText | null {
  if (segments.length < 5) return null;
  // The library has returned both seconds and milliseconds; a start far past the video length means ms.
  // A caption piece lasts a few seconds: typical lengths of 100 or more mean the unit is milliseconds.
  const lengths = segments.map((s) => s.duration ?? 0).filter((d) => d > 0).sort((a, b) => a - b);
  const median = lengths[Math.floor(lengths.length / 2)] ?? 0;
  const last = Math.max(...segments.map((s) => s.offset));
  const unit = median >= 100 || (knownSeconds > 0 && last > knownSeconds * 1.5) ? 1000 : 1;
  const lines: string[] = [];
  let bucket = -1, buf: string[] = [], size = 0, lastSecond = 0;
  const flush = () => { if (buf.length) { const line = `[${clock(bucket)}] ${buf.join(' ')}`; lines.push(line); size += line.length; buf = []; } };
  for (const s of segments) {
    const sec = s.offset / unit;
    if (bucket < 0 || sec >= bucket + 20) { flush(); bucket = Math.floor(sec); }
    const piece = decode(s.text);
    if (piece) buf.push(piece);
    lastSecond = Math.ceil(sec);
    if (size > MAX_CHARS) break;
  }
  flush();
  const text = lines.join('\n');
  return text.length < 200 ? null : { text, lastSecond, lang };
}

/** Public captions via the `youtube-transcript` package. Any failure (no captions, blocked) gives null. */
export const fetchTranscript: TranscriptFetcher = async (videoId, knownSeconds) => {
  try {
    const { YoutubeTranscript } = await import('youtube-transcript');
    const segs = await Promise.race([
      YoutubeTranscript.fetchTranscript(videoId),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 20000))
    ]);
    return buildTranscript(segs.map((s) => ({ text: s.text, offset: s.offset, duration: s.duration })), knownSeconds, segs[0]?.lang ?? '');
  } catch {
    return null;
  }
};
