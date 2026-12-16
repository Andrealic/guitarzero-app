import { useCallback, useEffect, useState } from 'react';
import { useDevices, type Device } from '@/devices/useDevices';
import type { MicVerdict } from '@/listen/micCheck';
import { useListener } from '@/listen/useListener';
import { actions, useStore } from '@/state/store';
import { Camera } from '@/ui/Camera';
import { Icon } from '@/ui/Icon';
import { Bar, Button, Switch } from '@/ui/kit';

export const VERDICTS: Record<MicVerdict, [string, string]> = {
  good: ['All clear', 'I can hear your guitar well.'],
  noisy: ['The room is noisy', 'Background noise is close to the level of your guitar. Move to a quieter spot, or bring the microphone nearer.'],
  quiet: ['The guitar is too quiet', 'Bring the microphone closer, about half a metre away, with nothing covering it.'],
  loud: ['The sound is too loud', 'It is distorting. Move the microphone a little further away, or lower its input level in the Mac sound settings.'],
  silent: ['No sound at all', 'This microphone sends nothing. Pick another one, or check the Mac sound settings.'],
};

function Picker({ label, devices, value, onChange }: { label: string; devices: Device[]; value: string | null; onChange: (id: string | null) => void }) {
  const known = value === null || devices.some((d) => d.id === value);
  return (
    <label className="stack tight">
      <span className="small">{label}</span>
      <select className="field" value={known ? value ?? '' : 'gone'} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">Mac default</option>
        {!known && <option value="gone" disabled>Not connected right now</option>}
        {devices.map((d, i) => <option key={d.id} value={d.id}>{d.label || `Device ${i + 1}`}</option>)}
      </select>
    </label>
  );
}

/** Pickers with a live picture and a microphone check. Used in onboarding and in its own page. */
export function DeviceSetup() {
  const { cameraId, micId, mirror, headphones } = useStore();
  const { cameras, mics, refresh } = useDevices();
  const [cameraOn, setCameraOn] = useState(false);
  const { mic, check, start, stop, runCheck } = useListener();
  const names = useCallback(() => void refresh(), [refresh]);

  useEffect(() => stop, [micId, stop]);
  const test = async () => {
    if (!(await start())) return;
    runCheck();
    names();
  };
  const phone = [...cameras, ...mics].find((d) => d.isPhone);
  const verdict = check?.result?.verdict;

  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="card">
        <h3>Camera</h3>
        {cameraOn ? <Camera onReady={names} style={{ height: 290 }} /> : (
          <div className="camera" style={{ height: 180 }}><div className="cover"><p className="small">A mirror for your hands while you play. The picture stays on this Mac.</p><Button kind="outline" onClick={() => setCameraOn(true)}>Turn on camera</Button></div></div>
        )}
        <Picker label="Use this camera" devices={cameras} value={cameraId} onChange={(id) => actions.set({ cameraId: id })} />
        <Switch checked={mirror} onChange={(v) => actions.set({ mirror: v })}>Flip the picture like a mirror</Switch>
      </div>

      <div className="card">
        <h3>Microphone</h3>
        <Picker label="Use this microphone" devices={mics} value={micId} onChange={(id) => actions.set({ micId: id })} />
        {check && (
          <div className="stack" role="status">
            <div>
              <h3 className={verdict === 'good' ? 'good' : 'accent'}>{verdict ? VERDICTS[verdict][0] : check.stage === 'room' ? 'Keep quiet for a moment' : 'Now strum a few times'}</h3>
              <p>{verdict ? VERDICTS[verdict][1] : check.stage === 'room' ? 'Listening to the room.' : 'Any chord or open strings, as loud as you usually play.'}</p>
            </div>
            {!verdict && <><Bar value={check.progress} /><Bar mint value={check.level * 8} /></>}
          </div>
        )}
        {mic === 'denied' && <p>The browser is not allowed to use the microphone. Allow it from the icon next to the address, then try again.</p>}
        {mic === 'failed' && <p>The microphone did not start. Pick another one or try again.</p>}
        <div><Button kind="outline" icon="mic" disabled={mic === 'starting' || (!!check && !verdict)} onClick={() => void test()}>{verdict ? 'Check again' : 'Check microphone'}</Button></div>
        <Switch checked={headphones} onChange={(v) => actions.set({ headphones: v })}>I play with headphones. The guide guitar can stay on while the app listens.</Switch>
      </div>

      <div className="card">
        <div className="row"><Icon name="phone" /><h3>{phone ? `${phone.label} is available` : 'Use your iPhone'}</h3></div>
        {phone ? <p>Pick it from the lists above. Place it on a stand with the back camera facing your hands.</p> : (
          <>
            <p>macOS can use an iPhone as camera and microphone, with no extra app. It shows up in the lists above when:</p>
            <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--text-2)' }}>
              <li>the Mac has macOS 13 or later and the iPhone has iOS 16 or later;</li>
              <li>both use the same Apple Account, with Wi-Fi and Bluetooth on;</li>
              <li>Continuity Camera is on, in Settings, General, AirPlay & Handoff on the iPhone;</li>
              <li>the iPhone is close, locked and still, or connected with a cable.</li>
            </ul>
          </>
        )}
        <p className="small">With an iPhone microphone, open the microphone menu in the Mac menu bar and choose Standard. Voice Isolation removes the guitar.</p>
      </div>
    </div>
  );
}

export function Setup() {
  return <div className="content narrow"><div className="stack tight"><h1>Camera & mic</h1><p>Choose what Plectrum uses to see and hear you.</p></div><DeviceSetup /></div>;
}
