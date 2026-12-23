/** What it means to be a very long way from a star, in words. */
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

/** Something to say once a world is further out than people tend to imagine. Nothing closer in. */
export function farNote(au: number): string | null {
  if (au < 200) return null;
  const light = `Starlight takes ${lightTime(au)} to get here.`;
  if (au >= LIMITS.distance[1]) return `The edge of the star’s pull. Any further and it would drift away. ${light}`;
  return `${au >= 2000 ? 'Out where comets sleep.' : 'Further than any spacecraft has been.'} ${light}`;
}
