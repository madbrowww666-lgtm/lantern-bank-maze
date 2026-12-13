// audio-tones.js — every sound is a WebAudio oscillator tone made here:
// soft steps, a wall bump you can feel, mote chimes that rise with the
// multiplier, a bank chord, a wisp shriek, and a finish arpeggio.

let audioContext = null;
let muted = false;

export function unlockAudioOnFirstInput() {
  if (!audioContext) {
    const Factory = window.AudioContext || window.webkitAudioContext;
    if (Factory) audioContext = new Factory();
  }
  if (audioContext && audioContext.state === "suspended") audioContext.resume();
}

export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }

function playTone(frequency, seconds, type = "sine", volume = 0.12, slideTo = null, delay = 0) {
  if (!audioContext || muted) return;
  const start = audioContext.currentTime + delay;
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(gain).connect(audioContext.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.02);
}

export function playStepTick() { playTone(190 + Math.random() * 40, 0.05, "triangle", 0.035); }
export function playWallBumpThud() { playTone(95, 0.12, "sine", 0.16, 55); }
export function playMoteChime(multiplier) { playTone(620 + multiplier * 110, 0.22, "sine", 0.13); playTone(930 + multiplier * 110, 0.3, "sine", 0.07, null, 0.06); }
export function playBankChord() { [523, 659, 784, 1046].forEach((f, i) => playTone(f, 0.42, "triangle", 0.12, null, i * 0.07)); }
export function playWispStealShriek() { playTone(1400, 0.38, "sawtooth", 0.1, 320); }
export function playBreakWallCrash() { playTone(140, 0.25, "square", 0.12, 60); playTone(70, 0.35, "sine", 0.18, 40, 0.03); }
export function playChalkScratch() { playTone(2400, 0.07, "triangle", 0.05, 1700); }
export function playFlareWhoosh() { playTone(300, 0.5, "sine", 0.14, 1200); }
export function playKeyPickupJingle() { playTone(880, 0.14, "square", 0.06); playTone(1318, 0.24, "square", 0.06, null, 0.09); }
export function playGateUnlockClank() { playTone(220, 0.18, "square", 0.12, 160); playTone(110, 0.3, "sine", 0.16, 80, 0.1); }
export function playFinishArpeggio() { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => playTone(f, 0.55, "triangle", 0.13, null, i * 0.11)); }
export function playDeadEndHollowNote() { playTone(233, 0.3, "sine", 0.07, 196); }
