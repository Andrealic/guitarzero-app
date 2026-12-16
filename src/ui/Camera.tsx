import { useCamera } from '@/devices/useCamera';
import { useStore } from '@/state/store';
import { Button } from './kit';

const PROBLEMS = {
  denied: 'The browser is not allowed to use the camera. Allow it from the icon next to the address, then try again.',
  failed: 'The camera did not start. Another app may be using it.',
  'no-picture': 'The camera is connected but sends no picture. For an iPhone: lock the screen, keep it still and close to the Mac, then try again.',
} as const;

/** Live picture from the chosen camera. Nothing is recorded or sent. */
export function Camera({ onReady, style }: { onReady?: () => void; style?: React.CSSProperties }) {
  const { cameraId, mirror } = useStore();
  const { video, state, retry } = useCamera(cameraId, onReady);
  return (
    <div className={mirror ? 'camera mirror' : 'camera'} style={style}>
      <video ref={video} muted playsInline aria-label="Camera picture" />
      {state !== 'on' && (
        <div className="cover">
          {state === 'starting' ? <p className="small">Starting the camera…</p> : <><p className="small">{PROBLEMS[state]}</p><Button kind="outline" onClick={retry}>Try again</Button></>}
        </div>
      )}
    </div>
  );
}
