export const BUILTIN_SFX = [
  { id: "sfx_boom", name: "💥 Vine Boom" },
  { id: "sfx_whoosh", name: "💨 Cinematic Whoosh" },
  { id: "sfx_suspense", name: "😱 Suspense Riser" },
  { id: "sfx_pop", name: "🫧 Text Pop" },
  { id: "sfx_ding", name: "💰 Success Ding" },
];

export const MUSIC_MOODS = [
  { id: "none", name: "No Auto Music" },
  { id: "energetic", name: "⚡ Energetic Beat" },
  { id: "lofi", name: "🎧 Chill Podcast Lo-Fi" },
  { id: "suspense", name: "🎬 Dramatic Suspense" },
  { id: "motivational", name: "🔥 Motivational Pulse" },
];

export function playBuiltinSfx(
  id: string,
  ac: AudioContext,
  dest: MediaStreamAudioDestinationNode | null
) {
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.connect(gain);
  gain.connect(ac.destination);
  if (dest) gain.connect(dest);

  if (id === "sfx_boom") {
    osc.type = "sine";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.65);
    gain.gain.setValueAtTime(0.95, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.start(now);
    osc.stop(now + 0.72);
  } else if (id === "sfx_whoosh") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.42);
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.55, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.start(now);
    osc.stop(now + 0.46);
  } else if (id === "sfx_suspense") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 1.4);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.linearRampToValueAtTime(0.45, now + 1.35);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
    osc.start(now);
    osc.stop(now + 1.52);
  } else if (id === "sfx_pop") {
    osc.type = "sine";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.start(now);
    osc.stop(now + 0.12);
  } else {
    osc.type = "sine";
    osc.frequency.setValueAtTime(1046.5, now);
    osc.frequency.setValueAtTime(1318.5, now + 0.12);
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc.start(now);
    osc.stop(now + 0.66);
  }
}

export function generateMoodMusicUrl(mood: string, durationSec = 30): string {
  if (!mood || mood === "none") return "";
  const sampleRate = 22050;
  const totalSamples = Math.min(sampleRate * 60, Math.floor(sampleRate * durationSec));
  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, totalSamples * 2, true);

  const chords: Record<string, number[]> = {
    energetic: [261.63, 329.63, 392.0, 523.25],
    lofi: [220.0, 261.63, 329.63, 392.0],
    suspense: [110.0, 116.54, 146.83, 155.56],
    motivational: [196.0, 246.94, 293.66, 392.0],
  };
  const notes = chords[mood] || chords.lofi;
  const beatLen = mood === "energetic" ? 0.25 : mood === "suspense" ? 0.75 : 0.5;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const step = Math.floor(t / beatLen);
    const localT = t % beatLen;
    const freq = notes[step % notes.length];
    const env = Math.exp(-localT * (mood === "energetic" ? 6 : 2.5));
    const wave =
      mood === "suspense"
        ? Math.sin(2 * Math.PI * freq * t) * 0.6 + Math.sin(2 * Math.PI * (freq * 0.5) * t) * 0.4
        : Math.sin(2 * Math.PI * freq * t) * 0.7 + Math.sin(2 * Math.PI * (freq * 1.5) * t) * 0.2;
    const sample = Math.max(-1, Math.min(1, wave * env * 0.28));
    view.setInt16(44 + i * 2, sample * 32767, true);
  }

  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}
export function playCustomSynthSfx(
  item: { wave: OscillatorType; freqStart: number; freqEnd: number; duration: number; noiseAmount: number },
  ac: AudioContext,
  dest?: MediaStreamAudioDestinationNode | null
) {
  const now = ac.currentTime;
  const dur = Math.max(0.08, Math.min(3.5, item.duration || 0.4));
  const master = ac.createGain();
  master.gain.setValueAtTime(0.85, now);
  master.gain.exponentialRampToValueAtTime(0.001, now + dur);
  master.connect(ac.destination);
  if (dest) master.connect(dest);

  const osc = ac.createOscillator();
  osc.type = item.wave || "sawtooth";
  osc.frequency.setValueAtTime(Math.max(20, item.freqStart || 400), now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, item.freqEnd || 80), now + dur);
  osc.connect(master);
  osc.start(now);
  osc.stop(now + dur + 0.02);

  if (item.noiseAmount > 0.05) {
    const buf = ac.createBuffer(1, Math.round(ac.sampleRate * dur), ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ac.sampleRate * dur * 0.25)) * item.noiseAmount;
    }
    const noise = ac.createBufferSource();
    noise.buffer = buf;
    noise.connect(master);
    noise.start(now);
  }
}

