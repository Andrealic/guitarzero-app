import { Button } from '@/design/components';
import { useCamera } from '@/devices/useCamera';
import { useText } from '@/i18n';
import { useStore } from '@/state/store';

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
          {state === 'starting' ? <p className="ui-caption">{t.camera.starting}</p> : <><p className="ui-caption">{t.camera[state]}</p><Button variant="secondary" onClick={retry}>{t.tryAgain}</Button></>}
        </div>
      )}
    </div>
  );
}
