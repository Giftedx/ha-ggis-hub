// What day it is, and what the bothy says to somebody who has been before. It only decides:
// the page asks for the date and does the talking.

export type Occasion = 'andrew' | 'yule' | 'hogmanay' | 'burns';
export const OCCASIONS: readonly Occasion[] = ['andrew', 'yule', 'hogmanay', 'burns'];

/** `month` counts from 1. */
export function occasionOn(month: number, day: number): Occasion | null {
  const at = month * 100 + day;
  if (at === 1130) return 'andrew';
  if (at === 1231 || at <= 102) return 'hogmanay';
  if (at >= 1218 || at <= 105) return 'yule';
  if (at === 125) return 'burns';
  return null;
}

/** Yule and Hogmanay run on into January, and are still last year's. */
export const yearOf = (d: Date): number =>
  d.getFullYear() - (d.getMonth() === 0 && d.getDate() <= 5 ? 1 : 0);

const TODAY: Readonly<Record<Occasion, string>> = {
  andrew: 'It’s St Andrew’s Day. He’s asked for the day off.',
  yule: 'The lights are up. The coo says they were her idea.',
  hogmanay: 'A guid New Year to ane an’ a’.',
  burns: '“Fair fa’ your honest, sonsie face.” He knows it’s about him.',
};
const AGAIN: readonly string[] = [
  'You’re back. The fire’s still going.',
  'In you come. Mind the neeps.',
  'He’s been practising while you were away. You can’t tell.',
  'The coo asked after you.',
];

/** A word at the door, or null for a first visit: they need to know how to roll him first. */
export function greeting(visits: number, today: Occasion | null): string | null {
  if (visits < 2) return null;
  return today ? TODAY[today] : AGAIN[visits % AGAIN.length]!;
}
