import { GoogleGenAI } from '@google/genai';

/** The one thing the evaluator needs from a model. Swapping providers means one new class. */
export interface LlmClient {
  name: string;
  /** Returns the model's text, expected to be JSON. Throws on error or timeout. */
  completeJson(system: string, user: string): Promise<string>;
}

export function createGeminiClient(config: { apiKey: string; model: string; timeoutMs: number }): LlmClient {
  const ai = new GoogleGenAI({ apiKey: config.apiKey });
  return {
    name: config.model,
    async completeJson(system, user) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.timeoutMs);
      try {
        const res = await ai.models.generateContent({
          model: config.model,
          contents: user,
          config: {
            systemInstruction: system,
            responseMimeType: 'application/json',
            // Temperature 0: the same answer gets the same ticks, which the probe sets check.
            temperature: 0,
            abortSignal: controller.signal
          }
        });
        return res.text ?? '';
      } finally {
        clearTimeout(timer);
      }
    }
  };
}
