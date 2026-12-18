import { acceptCoachPolicy, askCoach, MAX_HISTORY, MAX_MESSAGE, type ChatAnswer, type ChatTurn } from '@/account/coach';
import { report } from '@/data/analyze';
import { listSessions, readSession } from '@/data/journal';
import type { SessionRecord } from '@/data/model';
import { TEXTS } from '@/i18n';
import type { Language } from '@/i18n/language';
import { policyAccepted } from '@/state/policy';
import { getState } from '@/state/store';
import { buildSummary } from './summary';
import type { CoachContext, CoachReply } from './types';

/** Records of the journal read for the summary: the newest ones say enough. */
const RECORDS = 20;

const songHref = (id: string) => `song/${id}`;

/**
 * The chat coach. The greeting and the suggested questions are local text, with
 * no call to the AI provider. Each message goes to the Edge Function `coach-chat`
 * with a short history and a summary of the player's progress.
 */
export const chatCoach = {
  greeting({ language, resume, suggested, minutesToday, goalMinutes }: CoachContext): CoachReply {
    const t = TEXTS[language].chat;
    if (!resume && !suggested) return { text: t.noSongs };
    if (!resume) return { text: t.first(suggested!.title[language]), action: { label: t.startHere, href: songHref(suggested!.id) } };
    const left = Math.max(0, Math.ceil(goalMinutes - minutesToday));
    const trouble = resume.troubles[0];
    return {
      text: trouble ? t.resume(left, resume.title[language], trouble.label[language]) : t.resumeSong(left, resume.title[language]),
      action: { label: t.keepGoing, href: songHref(resume.id) },
    };
  },

  suggestions: (language: Language): string[] => TEXTS[language].chat.suggestions,

  /** Never throws: a failure comes back as `{ error }`. */
  async reply(message: string, history: ChatTurn[], language: Language): Promise<ChatAnswer> {
    const request = {
      language,
      message: message.slice(0, MAX_MESSAGE),
      history: history.slice(-MAX_HISTORY).map((h) => ({ role: h.role, text: h.text.slice(0, MAX_MESSAGE) })),
      summary: await summary(language),
    };
    // Accepted in this browser: the account must know before the server is asked. Nothing to do once it is saved.
    if (policyAccepted(getState().policyAccepted)) await acceptCoachPolicy();
    return askCoach(request);
  },
};

/** The newest records of the journal. Empty when the browser cannot read it. */
async function newestRecords(): Promise<SessionRecord[]> {
  try {
    const newest = (await listSessions()).sort((a, b) => b.startedAt - a.startedAt).slice(0, RECORDS);
    const records = await Promise.all(newest.map((s) => readSession(s.id)));
    return records.filter((r) => r !== undefined).sort((a, b) => a.startedAt - b.startedAt);
  } catch (e) {
    console.warn('Could not read the journal for the coach', e);
    return [];
  }
}

async function summary(language: Language) {
  const { level, goalMinutes, sessions, steps } = getState();
  const records = await newestRecords();
  return buildSummary({ language, now: new Date(), level, goalMinutes, sessions, steps, cues: report(records).cues, last: records[records.length - 1] });
}
