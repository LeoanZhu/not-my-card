// M4: the flip sound, made in the browser with the Web Audio API, so there's
// no sound file to download or license. A short "fwip" (filtered noise that
// sweeps down) plus a soft "tap" as the card lands.
//
// Mute is remembered in localStorage, so it stays off after a refresh.
const MUTE_KEY = "card-guess-muted";

let ctx: AudioContext | null = null;

export function isMuted(): boolean {
  return localStorage.getItem(MUTE_KEY) === "1";
}

export function setMuted(muted: boolean) {
  localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
}

export function playFlip() {
  if (isMuted()) return;
  // Browsers only allow sound after the person has clicked something.
  // A flip always follows a click, so creating it here is fine.
  ctx ??= new AudioContext();
  const now = ctx.currentTime;

  // the "fwip": 0.12 s of white noise through a band-pass filter sweeping down
  const length = Math.floor(ctx.sampleRate * 0.12);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(3200, now);
  filter.frequency.exponentialRampToValueAtTime(700, now + 0.12);
  const noiseGain = ctx.createGain();
  noiseGain.gain.value = 0.35;
  noise.connect(filter).connect(noiseGain).connect(ctx.destination);
  noise.start(now);

  // the "tap": a quick low sine blip as the card lands
  const tap = ctx.createOscillator();
  tap.frequency.setValueAtTime(220, now + 0.13);
  tap.frequency.exponentialRampToValueAtTime(110, now + 0.22);
  const tapGain = ctx.createGain();
  tapGain.gain.setValueAtTime(0.0001, now);
  tapGain.gain.setValueAtTime(0.3, now + 0.13);
  tapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
  tap.connect(tapGain).connect(ctx.destination);
  tap.start(now + 0.12);
  tap.stop(now + 0.26);
}
