/** How far a distance is, in words: beside the planets we know, and past them. */
import { LIMITS } from './planetFactory';

const LIGHT_HOURS_PER_AU = 499.005 / 3600;

/** How long the star's light takes to get this far: "28 hours", "12 days", "1.6 years". */
export function lightTime(au: number): string {
  const hours = au * LIGHT_HOURS_PER_AU;
  if (hours < 48) return `${Math.round(hours)} hours`;
  const days = hours / 24;
  if (days < 60) return `${Math.round(days)} days`;
  if (days < 350) return `${Math.round(days / 30.44)} months`;
  const years = (days / 365.25).toFixed(1);
  return years === '1.0' ? 'a year' : `${years} years`;
}

/** The planets round our own Sun, and Pluto, by their distance from it in AU. */
const NEIGHBOURS = [
  ['Mercury', 0.39], ['Venus', 0.72], ['Earth', 1], ['Mars', 1.52], ['Jupiter', 5.2],
  ['Saturn', 9.58], ['Uranus', 19.2], ['Neptune', 30.1], ['Pluto', 39.5],
] as const;

/** Puts a distance in terms of the planets the player may know. */
export function distanceNote(au: number): string {
  const off = ([, at]: (typeof NEIGHBOURS)[number]) => Math.abs(Math.log(at / au));
  const nearest = NEIGHBOURS.reduce((a, b) => (off(b) < off(a) ? b : a));
  if (off(nearest) < 0.06) return `Where ${nearest[0]} is in our solar system.`;
  const beyond = NEIGHBOURS.findIndex(([, at]) => at > au);
  if (beyond > 0) return `Between ${NEIGHBOURS[beyond - 1]![0]} and ${NEIGHBOURS[beyond]![0]} in our solar system.`;
  if (au < 200) return au < 60 ? 'Further out than Pluto.' : `${Math.round(au / 39.5)} times as far out as Pluto.`;
  // Further than people tend to imagine.
  const light = `Starlight takes ${lightTime(au)} to get here.`;
  if (au >= LIMITS.distance[1]) return `The edge of the star’s pull. Any further and it would drift away. ${light}`;
  return `${au >= 2000 ? 'Out where comets sleep.' : 'Further than any spacecraft has been.'} ${light}`;
}
