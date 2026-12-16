import { useText } from '@/i18n';
import { COURSE, lessonKey, nextLesson, unitDone } from '@/music/course';
import { go } from '@/router';
import { useStore } from '@/state/store';
import { Icon } from '@/ui/Icon';

export function Course() {
  const { t, say } = useText();
  const { lessons } = useStore();
  const next = nextLesson(lessons);
  return (
    <div className="content narrow">
      <div className="stack tight"><h1>{t.course.title}</h1><p>{t.course.body}</p></div>
      {COURSE.map((unit, i) => {
        const done = unitDone(unit, lessons);
        return (
          <section key={unit.id} className="stack" style={{ gap: 10 }}>
            <div className="row"><span className={`mark ${done ? 'done' : next?.unit.id === unit.id ? 'next' : ''}`}>{done ? <Icon name="check" size={14} width={3} /> : i + 1}</span><h2>{say(unit.title)}</h2></div>
            <div className="card list">
              {unit.lessons.map((l) => {
                const finished = lessons[lessonKey(unit.id, l.id)];
                const isNext = next?.unit.id === unit.id && next.lesson.id === l.id;
                return (
                  <button key={l.id} type="button" onClick={() => go(`lesson/${unit.id}/${l.id}`)}>
                    <span className="grow"><h3 className={isNext ? 'accent' : undefined}>{say(l.title)}</h3><span className="small">{`${t.course.kinds[l.kind]} · ${t.minutes(l.minutes)}`}</span></span>
                    {finished ? <span className="small good">{t.course.done}</span> : isNext ? <span className="small accent">{t.course.next}</span> : null}
                    <Icon name="next" size={16} color="var(--text-4)" />
                  </button>
                );
              })}
            </div>
            {unit.leadsTo && <p className="small">{t.course.leadsTo(say(unit.leadsTo.label))}</p>}
          </section>
        );
      })}
    </div>
  );
}
