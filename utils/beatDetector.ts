export async function detectBeatTimestamps(audioSource: File | string, maxDuration = 60): Promise<Array<number>> {
  try {
    const arrayBuf =
      typeof audioSource === "string"
        ? await (await fetch(audioSource)).arrayBuffer()
        : await audioSource.arrayBuffer();

    const ac = new AudioContext();
    const decoded = await ac.decodeAudioData(arrayBuf);
    await ac.close();

    const dur = Math.min(maxDuration, decoded.duration);
    const sampleRate = decoded.sampleRate;
    const raw = decoded.getChannelData(0);
    const totalSamples = Math.min(raw.length, Math.floor(dur * sampleRate));

    // Analyze energy in 50ms windows
    const winSize = Math.floor(sampleRate * 0.05);
    const energies: Array<number> = [];
    for (let i = 0; i < totalSamples; i += winSize) {
      let sum = 0;
      const end = Math.min(i + winSize, totalSamples);
      for (let j = i; j < end; j++) {
        sum += raw[j] * raw[j];
      }
      energies.push(Math.sqrt(sum / Math.max(1, end - i)));
    }

    const beats: Array<number> = [];
    const historyWindow = 16; // ~0.8s rolling average
    let lastBeatTime = -1;

    for (let i = 2; i < energies.length; i++) {
      const startIdx = Math.max(0, i - historyWindow);
      let avg = 0;
      for (let k = startIdx; k < i; k++) avg += energies[k];
      avg /= Math.max(1, i - startIdx);

      const t = i * 0.05;
      // Trigger beat when energy spikes 1.38x above local average and at least 0.45s apart
      if (energies[i] > Math.max(0.02, avg * 1.38) && energies[i] > energies[i - 1] && t - lastBeatTime >= 0.45) {
        beats.push(Number(t.toFixed(2)));
        lastBeatTime = t;
      }
    }

    return beats;
  } catch {
    return [];
  }
}
