import { useCamera } from '@/devices/useCamera';
import { useText } from '@/i18n';
import { useStore } from '@/state/store';
import { Button } from './kit';

/** Live picture from the chosen camera. Nothing is recorded or sent. */
export function Camera({ onReady, style }: { onReady?: () => void; style?: React.CSSProperties }) {
  const { t } = useText();
  const { cameraId, mirror } = useStore();
  const { video, state, retry } = useCamera(cameraId, onReady);
  return (
    <div className={mirror ? 'camera mirror' : 'camera'} style={style}>
      <video ref={video} muted playsInline aria-label={t.camera.label} />
      {state !== 'on' && (
        <div className="cover">
          {state === 'starting' ? <p className="small">{t.camera.starting}</p> : <><p className="small">{t.camera[state]}</p><Button kind="outline" onClick={retry}>{t.tryAgain}</Button></>}
        </div>
      )}
    </div>
  );
}
