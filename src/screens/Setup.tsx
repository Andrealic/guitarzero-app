import { useCallback, useEffect, useState } from 'react';
import { useDevices, type Device } from '@/devices/useDevices';
import { Button, Card, Progress, Select, Switch } from '@/design/components';
import { useText } from '@/i18n';
import { useListener } from '@/listen/useListener';
import { actions, useStore } from '@/state/store';
import { Camera } from '@/ui/Camera';
import { LevelMeter } from '@/ui/LevelMeter';
import { Icon } from '@/ui/Icon';

function Picker({ label, devices, value, onChange }: { label: string; devices: Device[]; value: string | null; onChange: (id: string | null) => void }) {
  const { t } = useText();
  const known = value === null || devices.some((d) => d.id === value);
  const options = [
    { value: '', label: t.setup.systemDefault },
    ...(known ? [] : [{ value: 'gone', label: t.setup.gone, disabled: true }]),
    ...devices.map((d, i) => ({ value: d.id, label: d.label || t.setup.device(i + 1) })),
  ];
  return (
    <div className="stack tight">
      <span className="ui-caption" aria-hidden="true">{label}</span>
      <Select label={label} options={options} value={known ? value ?? '' : 'gone'} onChange={(id) => onChange(id || null)} />
    </div>
  );
}

/** Continuity Camera, which turns an iPhone into a camera and microphone, exists only on a Mac. */
const onMac = typeof navigator !== 'undefined' && /Macintosh|Mac OS X/.test(navigator.userAgent);

/** Pickers with a live picture and a microphone check. Used in onboarding and in its own page. */
export function DeviceSetup() {
  const { t } = useText();
  const { cameraId, micId, mirror, headphones } = useStore();
  const { cameras, mics, refresh } = useDevices();
  const [cameraOn, setCameraOn] = useState(false);
  const { mic, check, level, start, stop, runCheck } = useListener();
  const names = useCallback(() => void refresh(), [refresh]);

  useEffect(() => stop, [micId, stop]);
  const test = async () => {
    if (!(await start())) return;
    runCheck();
    names();
  };
  const phone = [...cameras, ...mics].find((d) => d.isPhone);
  const verdict = check?.result?.verdict;
  const message = t.micCheck[verdict ?? (check?.stage === 'room' ? 'room' : 'play')];

  return (
    <div className="stack" style={{ gap: 18 }}>
      <Card padding="lg">
        <h3>{t.setup.camera}</h3>
        {cameraOn ? <Camera onReady={names} style={{ height: 290 }} /> : (
          <div className="camera" style={{ height: 180 }}><div className="cover"><p className="ui-caption">{t.setup.cameraBody}</p><Button variant="secondary" icon="camera" onClick={() => setCameraOn(true)}>{t.setup.cameraOn}</Button></div></div>
        )}
        <Picker label={t.setup.useCamera} devices={cameras} value={cameraId} onChange={(id) => actions.set({ cameraId: id })} />
        <Switch checked={mirror} onChange={(v) => actions.set({ mirror: v })}>{t.setup.mirror}</Switch>
      </Card>

      <Card padding="lg">
        <h3>{t.setup.microphone}</h3>
        <Picker label={t.setup.useMicrophone} devices={mics} value={micId} onChange={(id) => actions.set({ micId: id })} />
        <p className="ui-caption">{t.setup.checkBody}</p>
        {mic === 'on' && <LevelMeter level={level} />}
        {check && (
          <div className="stack" role="status">
            <div>
              <h3 className={verdict === 'good' ? 'good' : 'accent'}>{message.title}</h3>
              <p>{message.body}</p>
            </div>
            {!verdict && <Progress value={check.progress} />}
          </div>
        )}
        {mic === 'denied' && <p>{t.setup.denied}</p>}
        {mic === 'failed' && <p>{t.setup.failed}</p>}
        <div><Button variant="secondary" icon="mic" disabled={mic === 'starting' || (!!check && !verdict)} onClick={() => void test()}>{verdict ? t.setup.checkAgain : t.setup.check}</Button></div>
        <Switch checked={headphones} onChange={(v) => actions.set({ headphones: v })}>{t.setup.headphones}</Switch>
      </Card>

      {(phone || onMac) && <Card padding="lg">
        <div className="row"><Icon name="phone" /><h3>{phone ? t.setup.phoneReady(phone.label) : t.setup.phone}</h3></div>
        {phone ? <p>{t.setup.phoneReadyBody}</p> : (
          <>
            <p>{t.setup.phoneBody}</p>
            <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--color-text)' }}>
              {t.setup.phoneNeeds.map((need) => <li key={need}>{need}</li>)}
            </ul>
          </>
        )}
        <p className="ui-caption">{t.setup.phoneMic}</p>
      </Card>}
    </div>
  );
}

export function Setup() {
  const { t } = useText();
  return <div className="content narrow"><div className="stack tight"><h1>{t.setup.title}</h1><p>{t.setup.body}</p></div><DeviceSetup /></div>;
}
