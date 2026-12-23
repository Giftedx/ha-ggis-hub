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

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export const SEASONS: readonly Season[] = ['winter', 'spring', 'summer', 'autumn'];

/** What the glen looks like. `month` counts from 1, and it is a Scottish glen wherever you are. */
export const seasonOn = (month: number): Season => SEASONS[Math.floor((month % 12) / 3)]!;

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
  'It’s all as you left it. Even the neeps.',
];
const OUTSIDE: Readonly<Record<Season, string>> = {
  winter: 'Snow on the hills. He’s been inching nearer the fire.',
  spring: 'The gorse is out. You can nearly smell the coconut.',
  summer: 'The heather’s out, and so are the midges.',
  autumn: 'The larches have turned. The coo matches them.',
};

/** A word at the door, or null for a first visit: they need to know how to roll him first. */
export function greeting(visits: number, today: Occasion | null, season: Season): string | null {
  if (visits < 2) return null;
  const lines = [OUTSIDE[season], ...AGAIN];
  return today ? TODAY[today] : lines[visits % lines.length]!;
}
