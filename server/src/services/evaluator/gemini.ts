import { GoogleGenAI } from '@google/genai';

/** The one thing the evaluator needs from a model. Swapping providers means one new class. */
export interface LlmClient {
  name: string;
  /** Returns the model's text, expected to be JSON. Throws on error or timeout. */
  completeJson(system: string, user: string): Promise<string>;
  /** Reads a document or photo (base64) with the given instructions and returns JSON text. Optional: only some providers read files. */
  readDocument?(system: string, mimeType: string, dataBase64: string): Promise<string>;
}

export function createGeminiClient(config: { apiKey: string; model: string; timeoutMs: number }): LlmClient {
  const ai = new GoogleGenAI({ apiKey: config.apiKey });
  return {
    name: config.model,
    async readDocument(system, mimeType, dataBase64) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.timeoutMs * 2);
      try {
        const res = await ai.models.generateContent({
          model: config.model,
          contents: [{ role: 'user', parts: [{ inlineData: { mimeType, data: dataBase64 } }, { text: 'Read this resume and return the JSON.' }] }],
          config: { systemInstruction: system, responseMimeType: 'application/json', temperature: 0, abortSignal: controller.signal }
        });
        return res.text ?? '';
      } finally {
        clearTimeout(timer);
      }
    },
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
