/** How far a distance is, in words: beside the planets we know, and past them. */
import { AU_PER_LIGHT_YEAR, FOREVER, bigNumber } from '../utils/math';
import { HOME } from './orbitalPhysics';
import { EDGE } from './planetFactory';

const LIGHT_HOURS_PER_AU = 499.005 / 3600;

/** How long the star's light takes to get this far: "28 hours", "12 days", "1.6 years". */
export function lightTime(au: number): string {
  const hours = au * LIGHT_HOURS_PER_AU;
  if (hours < 48) return `${Math.round(hours)} hours`;
  const days = hours / 24;
  if (days < 60) return `${Math.round(days)} days`;
  if (days < 350) return `${Math.round(days / 30.44)} months`;
  const years = days / 365.25;
  if (years >= 10) return `${bigNumber(years)} years`;
  return years.toFixed(1) === '1.0' ? 'a year' : `${years.toFixed(1)} years`;
}

/** How long a year would be this close to our Sun: "4 days", "9 hours". */
export function yearLength(au: number): string {
  const days = 365.25 * au ** 1.5;
  return days < 1.5 ? `${Math.round(days * 24)} hours` : `${Math.round(days)} days`;
}

/** The planets round our own Sun, and Pluto, by their distance from it in AU. */
const NEIGHBOURS = [
  ['Mercury', 0.39], ['Venus', 0.72], ['Earth', 1], ['Mars', 1.52], ['Jupiter', 5.2],
  ['Saturn', 9.58], ['Uranus', 19.2], ['Neptune', 30.1], ['Pluto', 39.5],
] as const;

/** Places to send a world to with one tap. */
export const FAMILIAR_DISTANCES = [
  { name: 'Too close', label: 'So close that the star pulls it apart', au: 0.02 },
  { name: 'Mercury', label: 'As far as Mercury', au: 0.39 }, { name: 'Earth', label: 'As far as Earth', au: 1 },
  { name: 'Jupiter', label: 'As far as Jupiter', au: 5.2 }, { name: 'Pluto', label: 'As far as Pluto', au: 39.5 },
  { name: 'Next star', label: 'As far as the next star', au: 268_000 }, { name: 'Andromeda', label: 'As far as Andromeda', au: 1.58e11 },
  { name: '∞', label: 'Infinitely far', au: FOREVER },
] as const;

/** How far out, in light-years, each of these begins, for worlds sent past the edge of the star's pull. */
const OUT_THERE = [
  [EDGE * 1.3 / AU_PER_LIGHT_YEAR, 'Past the edge of the star’s pull. A real world would drift away from here, but this one stays yours.'],
  [3.8, 'About as far as the next star.'],
  [4.7, 'Out among the other stars.'],
  [1000, 'Far across the Milky Way.'],
  [90_000, 'Outside the Milky Way, looking back at all of it.'],
  [2.3e6, 'As far as the next great galaxy, Andromeda.'],
  [2.8e6, 'Out among the other galaxies.'],
] as const;
/** The age of everything, in years. Light can't have been on its way for longer. */
const BEGINNING = 13.8e9;

/** Puts a distance in terms of the planets the player may know. */
export function distanceNote(au: number): string {
  if (au >= FOREVER) return 'No end to it. This world has no star at all. Real ones like it are out there, drifting in the dark.';
  const lightYears = au / AU_PER_LIGHT_YEAR;
  if (lightYears > BEGINNING) return 'Further than anybody could ever see. Since everything began, light has not had time to come this far.';
  const off = ([, at]: (typeof NEIGHBOURS)[number]) => Math.abs(Math.log(at / au));
  const nearest = NEIGHBOURS.reduce((a, b) => (off(b) < off(a) ? b : a));
  if (off(nearest) < 0.06) return `Where ${nearest[0]} is in our solar system.`;
  const beyond = NEIGHBOURS.findIndex(([, at]) => at > au);
  if (beyond > 0) return `Between ${NEIGHBOURS[beyond - 1]![0]} and ${NEIGHBOURS[beyond]![0]} in our solar system.`;
  if (beyond === 0) return `${au < HOME / 4 ? 'Far closer in' : 'Closer in'} than Mercury. A year here would last ${yearLength(au)}.`;
  if (au < 200) return au < 60 ? 'Further out than Pluto.' : `${Math.round(au / 39.5)} times as far out as Pluto.`;
  // Further than people tend to imagine.
  const light = `Starlight takes ${lightTime(au)} to get here.`;
  const out = OUT_THERE.findLast(([from]) => lightYears >= from);
  if (out) return `${out[1]} ${light}`;
  if (au >= EDGE) return `The edge of the star’s pull. ${light}`;
  return `${au >= 2000 ? 'Out where comets sleep.' : 'Further than any spacecraft has been.'} ${light}`;
}
