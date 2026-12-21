import { Button, Card } from '@/design/components';
import { useText } from '@/i18n';
import { findPiece } from '@/music/catalog';
import { COURSE, lessonKey } from '@/music/course';
import { go } from '@/router';
import { actions } from '@/state/store';
import { ChordDiagram } from '@/ui/ChordDiagram';
import { ChordTry } from '@/ui/ChordTry';
import { Missing } from './Missing';

export function Lesson({ unitId, lessonId }: { unitId: string; lessonId: string }) {
  const { t, say } = useText();
  const unit = COURSE.find((u) => u.id === unitId);
  const lesson = unit?.lessons.find((l) => l.id === lessonId);
  if (!unit || !lesson) return <Missing what="lesson" back="course" />;
  const piece = lesson.kind === 'drill' ? findPiece(lesson.pieceId) : undefined;
  const chords = piece?.view === 'chords' ? [...new Set(piece.sections.flatMap((s) => s.bars.main.flatMap((b) => b.chords.map((c) => c.chord))))] : [];
  const start = () => {
    if (lesson.kind === 'drill') return go(`practice/${lesson.pieceId}/main`);
    actions.completeLesson(lessonKey(unit.id, lesson.id));
    go(lesson.kind === 'tuner' ? 'tuner' : 'course');
  };
  return (
    <div className="content narrow">
      <div className="stack tight"><span className="ui-eyebrow accent">{say(unit.title)}</span><h1>{say(lesson.title)}</h1>{lesson.kind !== 'read' && <p>{say(lesson.body)}</p>}</div>
      {lesson.kind === 'read' && lesson.cards.map((c) => <Card key={c.title.en}><h3>{say(c.title)}</h3><p>{say(c.body)}</p></Card>)}
      {chords.length > 0 && <div className="row wrap" style={{ alignItems: 'stretch' }}>{chords.map((c) => <Card key={c} className="grow" style={{ alignItems: 'center' }}><h2>{c}</h2><ChordDiagram name={c} width={150} /><ChordTry chord={c} capo={piece?.capo} /></Card>)}</div>}
      <div className="row wrap"><Button size="lg" onClick={start}>{t.course.start[lesson.kind]}</Button><Button variant="ghost" onClick={() => go('course')}>{t.missing.back.course}</Button></div>
    </div>
  );
}
