// Audio inputs of the device (docs/SPEC.md section 7.1, point 2).

export interface AudioInput {
  id: string;
  /** Empty until the user has allowed the microphone once. */
  label: string;
}

export function audioInputSupported(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices && !!navigator.mediaDevices.getUserMedia;
}

/** Lists the audio inputs. Labels are only available after the microphone was allowed. */
export async function listAudioInputs(): Promise<AudioInput[]> {
  if (!audioInputSupported() || !navigator.mediaDevices.enumerateDevices) return [];
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput' && d.deviceId !== '')
      .map((d) => ({ id: d.deviceId, label: d.label }));
  } catch {
    return [];
  }
}
