// The coach chat (issue #89). The app sends the player's message, the last turns and a summary
// of their practice; the answer comes back whole, with no streaming.
//
// Two steps: a small model first says whether the message is about guitar or the app. If it is
// not, the answer model is not called and the app shows its own fixed reply. Both calls go in
// the ledger and count toward the player's limits.
//
// Deployed with verify_jwt = false (supabase/config.toml): the caller is checked here.
import { aiAllowed, ask, refuse, reserve, settle, type Spent } from '../_shared/ai.ts';
import { tokensOf, worstMicros } from '../_shared/aiRules.ts';
import { chatInput, chatInstructions, type InputMessage, parseTopic, readChatRequest, TOPIC_INSTRUCTIONS, TOPIC_SCHEMA, topicInput } from '../_shared/coachChat.ts';
import { CHAT_MODEL, GUARD_MODEL } from '../_shared/models.ts';
import { admin, caller, cors, reply } from '../_shared/sharing.ts';

const textOf = (messages: InputMessage[]) => messages.map((m) => m.content).join('\n');

Deno.serve(async (req) => {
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

  const instructions = chatInstructions(request.language, request.summary);
  const guardInput = topicInput(request);
  const answerInput = chatInput(request);
  const worst =
    worstMicros(GUARD_MODEL.price, tokensOf(TOPIC_INSTRUCTIONS + textOf(guardInput)), GUARD_MODEL.maxOutput) +
    worstMicros(CHAT_MODEL.price, tokensOf(instructions + textOf(answerInput)), CHAT_MODEL.maxOutput);
  const held = await reserve(db, user, 'chat', worst);
  if (typeof held === 'string') return refuse(held);

  const spent: Spent[] = [];
  try {
    const guard = await ask(GUARD_MODEL, { instructions: TOPIC_INSTRUCTIONS, input: guardInput, schema: { name: 'topic', schema: TOPIC_SCHEMA } });
    if (guard.usage) spent.push({ model: GUARD_MODEL, usage: guard.usage });
    if ('error' in guard) return refuse(guard.error);
    if (parseTopic(guard.text) === 'off') return reply(200, { offTopic: true });
    // A verdict that does not read lets the message through: the answer model keeps to the same topics.

    const answer = await ask(CHAT_MODEL, { instructions, input: answerInput });
    if (answer.usage) spent.push({ model: CHAT_MODEL, usage: answer.usage });
    if ('error' in answer) return refuse(answer.error);
    const text = answer.text.trim();
    return text ? reply(200, { text }) : refuse('failed');
  } catch (e) {
    console.error('coach-chat', String(e));
    return refuse('failed');
  } finally {
    await settle(db, user, 'chat', held.reservation, spent);
  }
});
