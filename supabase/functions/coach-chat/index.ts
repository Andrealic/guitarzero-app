// The coach chat (issue #89). The app sends the player's message, the last turns and a summary
// of their practice; the answer comes back whole, with no streaming.
//
// Two steps: a small model first says whether the message is about guitar or the app, reading
// everything the answer model will read. If it is not, the answer model is not called and the
// app shows its own fixed reply. Both calls go in the ledger and count toward the player's
// limits. Both together end before the function's wall clock (150 s): the guard gets 15 s, the
// answer what is left of TOTAL_MS, 100 s at most.
//
// Deployed with verify_jwt = false (supabase/config.toml): the caller is checked here.
import { aiAllowed, ask, refuse, reserve, settle, type Spent, spentOn, TIMEOUT_MS } from '../_shared/ai.ts';
import { tokensOf, worstMicros } from '../_shared/aiRules.ts';
import { chatInput, chatInstructions, type InputMessage, parseTopic, readChatRequest, TOPIC_INSTRUCTIONS, TOPIC_SCHEMA, topicInput } from '../_shared/coachChat.ts';
import { CHAT_MODEL, GUARD_MODEL } from '../_shared/models.ts';
import { admin, caller, cors, reply } from '../_shared/sharing.ts';

const textOf = (messages: InputMessage[]) => messages.map((m) => m.content).join('\n');

/** The guard's time to answer. */
const GUARD_MS = 15_000;
/** Time for both calls, under the wall clock of an Edge Function (150 s). */
const TOTAL_MS = 140_000;
/** Below this, the answer model is not worth calling. */
const MIN_ANSWER_MS = 10_000;

Deno.serve(async (req) => {
  const began = Date.now();
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return refuse('invalid');
  const db = admin();
  const user = await caller(db, req);
  if (!user) return refuse('signin');

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return refuse('invalid');
  }
  const blocked = await aiAllowed(db, user);
  if (blocked) return refuse(blocked);
  const request = readChatRequest(body);
  if (!request) return refuse('invalid');

  const instructions = chatInstructions(request.language);
  const guardInput = topicInput(request);
  const answerInput = chatInput(request);
  const guardWorst = worstMicros(GUARD_MODEL.price, tokensOf(TOPIC_INSTRUCTIONS + textOf(guardInput)), GUARD_MODEL.maxOutput);
  const answerWorst = worstMicros(CHAT_MODEL.price, tokensOf(instructions + textOf(answerInput)), CHAT_MODEL.maxOutput);
  const held = await reserve(db, user, 'chat', guardWorst + answerWorst);
  if (typeof held === 'string') return refuse(held);

  const spent: Spent[] = [];
  try {
    const guard = await ask(GUARD_MODEL, { instructions: TOPIC_INSTRUCTIONS, input: guardInput, schema: { name: 'topic', schema: TOPIC_SCHEMA }, timeoutMs: GUARD_MS });
    const guardSpent = spentOn(GUARD_MODEL, guard, guardWorst);
    if (guardSpent) spent.push(guardSpent);
    if ('error' in guard) return refuse(guard.error);
    if (parseTopic(guard.text) === 'off') return reply(200, { offTopic: true });
    // A verdict that does not read lets the message through: the answer model keeps to the same topics.

    const left = Math.min(TIMEOUT_MS, TOTAL_MS - (Date.now() - began));
    if (left < MIN_ANSWER_MS) return refuse('busy');
    const answer = await ask(CHAT_MODEL, { instructions, input: answerInput, timeoutMs: left });
    const answerSpent = spentOn(CHAT_MODEL, answer, answerWorst);
    if (answerSpent) spent.push(answerSpent);
    if ('error' in answer) return refuse(answer.error);
    const text = answer.text.trim();
    return text ? reply(200, { text }) : refuse('failed');
  } catch (e) {
    console.error('coach-chat', String(e));
    return refuse('failed');
  } finally {
    await settle(db, held.reservation, spent);
  }
});
