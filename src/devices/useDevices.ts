import { useCallback, useEffect, useState } from 'react';

export interface Device {
  id: string;
  label: string;
  /** Continuity Camera lists the phone under its own name, usually with "iPhone" in it. */
  isPhone: boolean;
}

const toDevices = (all: MediaDeviceInfo[], kind: MediaDeviceKind): Device[] =>
  // Chrome also lists a "default" copy of one device. Our own "System default" option covers it.
  all.filter((d) => d.kind === kind && d.deviceId && d.deviceId !== 'default').map((d) => ({ id: d.deviceId, label: d.label, isPhone: /iphone/i.test(d.label) }));

/** Cameras and microphones, kept up to date when an iPhone comes and goes. Names appear after permission. */
export function useDevices() {
  const [devices, setDevices] = useState<{ cameras: Device[]; mics: Device[] }>({ cameras: [], mics: [] });
  const refresh = useCallback(async () => {
    const all = (await navigator.mediaDevices?.enumerateDevices()) ?? [];
    setDevices({ cameras: toDevices(all, 'videoinput'), mics: toDevices(all, 'audioinput') });
  }, []);
  useEffect(() => {
    const update = () => void refresh();
    update();
    navigator.mediaDevices?.addEventListener('devicechange', update);
    return () => navigator.mediaDevices?.removeEventListener('devicechange', update);
  }, [refresh]);
  return { ...devices, refresh };
}
