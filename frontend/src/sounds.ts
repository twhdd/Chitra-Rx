// Reminder chimes. Call them from a tap the first time: browsers block sound before the user interacts.
// Each resolves to true if the notes were scheduled, false if sound is unavailable or a newer chime
// or stopChime() took over first. None of them throws.

type Note = { hz: number; start: number; seconds: number };

const PEAK = 0.3;
const FADE_IN = 0.02;

let context: AudioContext | null = null;

// Notes that are playing or still waiting to start.
const active = new Set<{ oscillator: OscillatorNode; gain: GainNode }>();
// Goes up with every new chime and every stop, so a call that was still waiting for audio knows to give up.
let latest = 0;

function release(note: { oscillator: OscillatorNode; gain: GainNode }): void {
  if (!active.delete(note)) return;
  try {
    note.oscillator.stop(); // also cancels a note that has not started yet
  } catch {
    // Some browsers throw on a second stop; disconnecting below silences it anyway.
  }
  note.oscillator.disconnect();
  note.gain.disconnect();
}

/** Silences the current chime at once, including a second note that has not started. Safe to call any time. */
export function stopChime(): void {
  latest += 1;
  active.forEach(release);
}

async function readyContext(): Promise<AudioContext | null> {
  if (!context || context.state === 'closed') {
    // Creating a context before any tap leaves it blocked. Older browsers cannot say, so let them try.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
    const Context =
      window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return null;
    context = new Context();
  }
  // Must run before the first await, while the tap still counts (iOS).
  if (context.state !== 'running') await context.resume();
  return context;
}

async function play(notes: Note[]): Promise<boolean> {
  stopChime(); // one chime at a time: the newest replaces the rest
  const mine = latest;
  try {
    const audio = await readyContext();
    if (!audio || mine !== latest) return false;
    const now = audio.currentTime;
    for (const { hz, start, seconds } of notes) {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const from = now + start;
      const to = from + seconds;

      oscillator.type = 'triangle';
      oscillator.frequency.value = hz;
      // Fade in and out so the note does not click.
      gain.gain.setValueAtTime(0.0001, from);
      gain.gain.linearRampToValueAtTime(PEAK, from + FADE_IN);
      gain.gain.setValueAtTime(PEAK, to - seconds / 3);
      gain.gain.exponentialRampToValueAtTime(0.0001, to);

      // Recorded before it can fail, so a half-built chime is still cleaned up.
      const note = { oscillator, gain };
      active.add(note);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.onended = () => release(note);
      oscillator.start(from);
      oscillator.stop(to);
    }
    return true;
  } catch (error) {
    console.warn('Chime could not play', error);
    if (mine === latest) stopChime(); // drop half a chime, but never a newer one
    return false;
  }
}

/** Two rising notes: C5 then G5. */
export const playMorning = () =>
  play([
    { hz: 523.25, start: 0, seconds: 0.3 },
    { hz: 783.99, start: 0.35, seconds: 0.45 },
  ]);

/** One sustained note: E5. */
export const playNoon = () => play([{ hz: 659.25, start: 0, seconds: 1.2 }]);

/** One level, midrange note for an unscheduled dose. */
export const playAsNeeded = () => play([{ hz: 392, start: 0, seconds: 1.2 }]);

/** Two falling notes, lower than the morning pair: A4 then E4. */
export const playNight = () =>
  play([
    { hz: 440, start: 0, seconds: 0.3 },
    { hz: 329.63, start: 0.35, seconds: 0.45 },
  ]);
