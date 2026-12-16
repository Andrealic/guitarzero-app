import { go } from '@/router';
import { Button } from '@/ui/kit';

export function Missing({ what, back, label }: { what: string; back: string; label: string }) {
  return <div className="content narrow"><h1>This {what} does not exist</h1><div><Button onClick={() => go(back)}>{label}</Button></div></div>;
}
