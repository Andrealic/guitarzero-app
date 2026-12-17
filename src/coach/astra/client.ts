import { ASTRA_MODEL, REVIEW_SCHEMA } from './review';

/**
 * Calls the OpenAI Responses API from the browser with the player's own key.
 * The key and the sound go straight to OpenAI: Plectrum never sees them.
 */

const ENDPOINT = 'https://api.openai.com/v1/responses';

export type AstraFailure = 'key' | 'quota' | 'busy' | 'refused' | 'network' | 'failed';

export class AstraError extends Error {
  constructor(readonly reason: AstraFailure, message: string) {
    super(message);
  }
}

function base64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

/** The text of the answer, from the output items of a response. */
export function outputText(body: unknown): string | null {
  const output = (body as { output?: { type?: string; content?: { type?: string; text?: string; refusal?: string }[] }[] })?.output;
  for (const item of output ?? []) {
    if (item.type !== 'message') continue;
    for (const part of item.content ?? []) {
      if (part.type === 'refusal') throw new AstraError('refused', part.refusal ?? 'refused');
      if (part.type === 'output_text' && part.text) return part.text;
    }
  }
  return null;
}

export async function askAstra({ key, prompt, wav, fetcher = fetch, signal }: { key: string; prompt: string; wav: Uint8Array; fetcher?: typeof fetch; signal?: AbortSignal }): Promise<unknown> {
  let res: Response;
  try {
    res = await fetcher(ENDPOINT, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: ASTRA_MODEL,
        reasoning: { effort: 'low' },
        input: [{ role: 'user', content: [{ type: 'input_text', text: prompt }, { type: 'input_audio', audio_url: `data:audio/wav;base64,${base64(wav)}` }] }],
        text: { format: { type: 'json_schema', name: 'lap_review', strict: true, schema: REVIEW_SCHEMA } },
        store: false,
      }),
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    // A wrong key looks the same: OpenAI's error answers carry no CORS header, so the browser hides them.
    throw new AstraError('network', String(e));
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const error = (body as { error?: { code?: string; message?: string } })?.error;
    const message = error?.message ?? `HTTP ${res.status}`;
    if (res.status === 401 || res.status === 403) throw new AstraError('key', message);
    if (error?.code === 'insufficient_quota') throw new AstraError('quota', message);
    if (res.status === 429 || res.status >= 500) throw new AstraError('busy', message);
    throw new AstraError('failed', message);
  }
  const text = outputText(body);
  if (!text) throw new AstraError('failed', 'empty answer');
  try {
    return JSON.parse(text);
  } catch {
    throw new AstraError('failed', 'the answer is not JSON');
  }
}
