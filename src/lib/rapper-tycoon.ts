export const takes = {
  basement: { name: 'Basement take', cost: 20, strength: 0, notes: [49, 49, 58, 49, 65, 49, 58, 43] },
  layered: { name: 'Layered take', cost: 45, strength: 1, notes: [49, 58, 65, 73, 65, 58, 49, 43] },
} as const;
export const campaigns = {
  radio: { name: 'Pitch community radio', cost: 18, reach: [110, 220], earnings: [42, 84] },
  show: { name: 'Book a launch set', cost: 65, reach: [240, 370], earnings: [75, 126] },
} as const;
export type Take = keyof typeof takes;
export type Campaign = keyof typeof campaigns;
export interface Career {
  week: number;
  cash: number;
  listeners: number;
  take: Take | null;
  released: boolean;
  last: { take: Take; net: number; reached: number } | null;
}

export const startCareer: Career = { week: 1, cash: 120, listeners: 0, take: null, released: false, last: null };
export const careerKey = 'composer:rapper-tycoon:v1';
const isTake = (value: unknown): value is Take => value === 'basement' || value === 'layered';
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
export function readCareer(raw: string | null): Career | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Career | null;
    if (!saved || !isCount(saved.week) || saved.week < 1 || !isCount(saved.cash) ||
        !isCount(saved.listeners) || (saved.take !== null && !isTake(saved.take)) ||
        typeof saved.released !== 'boolean') return null;
    if (saved.last !== null && (!saved.last || !isTake(saved.last.take) ||
        !isCount(saved.last.reached) || !Number.isSafeInteger(saved.last.net))) return null;
    if (saved.released && (!saved.take || saved.last?.take !== saved.take)) return null;
    return saved;
  } catch {
    return null;
  }
}

export function record(career: Career, take: Take): Career | null {
  const cost = takes[take].cost;
  if (career.take || career.cash < cost) return null;
  return { ...career, take, cash: career.cash - cost };
}

export function release(career: Career, campaign: Campaign): Career | null {
  const { take, cash } = career;
  const plan = campaigns[campaign];
  if (!take || career.released || cash < plan.cost) return null;
  const strength = takes[take].strength;
  const reached = plan.reach[strength];
  const earnings = plan.earnings[strength];
  return {
    ...career, released: true, cash: cash - plan.cost + earnings,
    listeners: career.listeners + reached,
    last: { take, net: earnings - plan.cost - takes[take].cost, reached },
  };
}

export function playTake(context: AudioContext, take: Take, finished: () => void) {
  const voices = new Set<OscillatorNode>();
  const start = context.currentTime + .03;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    for (const voice of voices) voice.stop();
  };
  try {
    for (const [index, note] of takes[take].notes.entries()) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const at = start + index * .17;
      oscillator.type = take === 'layered' ? 'triangle' : 'sine';
      oscillator.frequency.value = 440 * 2 ** ((note - 69) / 12);
      gain.gain.setValueAtTime(.001, at);
      gain.gain.exponentialRampToValueAtTime(.12, at + .025);
      gain.gain.exponentialRampToValueAtTime(.001, at + .16);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(at);
      voices.add(oscillator);
      oscillator.addEventListener('ended', () => {
        voices.delete(oscillator);
        oscillator.disconnect();
        gain.disconnect();
        if (!stopped && !voices.size) finished();
      });
      oscillator.stop(at + .17);
    }
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}
