import { Badge, Card, StepNode } from '@/design/components';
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
          <section key={unit.id} className="stack" style={{ gap: 12 }}>
            <div className="row"><StepNode state={done ? 'done' : next?.unit.id === unit.id ? 'next' : 'todo'}>{i + 1}</StepNode><h2>{say(unit.title)}</h2></div>
            <Card padding="none" className="ui-list">
              {unit.lessons.map((l) => {
                const finished = lessons[lessonKey(unit.id, l.id)];
                const isNext = next?.unit.id === unit.id && next.lesson.id === l.id;
                return (
                  <button key={l.id} type="button" onClick={() => go(`lesson/${unit.id}/${l.id}`)}>
                    <span className="grow"><h3 className={isNext ? 'accent' : undefined}>{say(l.title)}</h3><span className="ui-caption">{`${t.course.kinds[l.kind]} · ${t.minutes(l.minutes)}`}</span></span>
                    {finished ? <Badge tone="success">{t.course.done}</Badge> : isNext ? <Badge tone="brand">{t.course.next}</Badge> : null}
                    <Icon name="next" size={18} color="var(--color-text-muted)" />
                  </button>
                );
              })}
            </Card>
            {unit.leadsTo && <p className="ui-caption">{t.course.leadsTo(say(unit.leadsTo.label))}</p>}
          </section>
        );
      })}
    </div>
  );
}
