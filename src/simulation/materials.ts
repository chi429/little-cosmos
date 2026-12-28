/**
 * What everything on the ground is made of, and how anybody knows. Every fact here was looked up where `source`
 * says before it was written down, in December 2026. If one turns out to be wrong, this is the only place to put it right.
 */
import type { Find } from './finds';

/** How sure anybody is. Shown on every card, in these words. */
export const STAMPS = {
  seen: { label: 'Seen up close', why: 'Somebody, or something with wheels or wings, has been there and looked.' },
  measured: { label: 'Measured from afar', why: 'Worked out from its light, without going there.' },
  tried: { label: 'Tried on Earth', why: 'It works here. Nobody has been able to try it out there yet.' },
  heard: { label: 'Heard from outside', why: 'Nobody has been in there. Its shaking, its ripples or its pull gave it away.' },
  think: { label: 'Scientists think so', why: 'There are good reasons for it, and nobody has made sure yet.' },
  unknown: { label: 'Nobody knows', why: 'Nobody has found a way to find out yet.' },
  'make-believe': { label: 'Make-believe', why: 'Made up for this game.' },
} as const;
export type Stamp = keyof typeof STAMPS;
export interface Source { name: string; link: string }

export const ELEMENTS = ['H', 'C', 'N', 'O', 'Na', 'Mg', 'Al', 'Si', 'S', 'Cl', 'Ca', 'Fe', 'Ni'] as const;
export type Element = (typeof ELEMENTS)[number];
export interface ElementCard {
  name: string;
  /** What it is like all by itself, which is how it is pictured. */
  alone: string;
  /** Where that was looked up, if it isn't the same place as the rest. */
  seen?: readonly Source[];
  /** Where else it is, close to home. */
  known: string;
  source: Source;
  /** Colours in the flash when a spark hits it, as wavelengths in nanometres: its strongest lines that an eye can see. */
  lines: readonly number[];
}
const rsc = (path: string): Source => ({ name: 'Royal Society of Chemistry', link: `https://periodic-table.rsc.org/element/${path}` });
const GLOW: Source = { name: 'Purdue University', link: 'https://chemed.chem.purdue.edu/genchem/demosheets/6.5.html' };
/** All the lines come from here. */
export const LINES_FROM: Source = { name: 'NIST Handbook of Basic Atomic Spectroscopic Data', link: 'https://physics.nist.gov/PhysRefData/Handbook/' };

export const ELEMENT_CARDS: Record<Element, ElementCard> = {
  H: { name: 'Hydrogen', alone: 'A gas nobody can see. Electricity makes it glow.', seen: [GLOW], known: 'Jupiter is mostly made of it.', source: rsc('1/hydrogen'), lines: [410.2, 434, 486.1, 656.3] },
  C: { name: 'Carbon', alone: 'This is graphite, the black part of a pencil.', seen: [rsc('6/carbon')], known: 'Every living thing on Earth is built with it.', source: { name: 'NASA Astrobiology', link: 'https://science.nasa.gov/science-research/planetary-science/astrobiology/nasa-finds-new-way-earth-may-have-received-elements-needed-for-life/' }, lines: [426.7, 514.5, 657.8] },
  N: { name: 'Nitrogen', alone: 'A gas nobody can see. Electricity makes it glow.', seen: [rsc('7/nitrogen'), GLOW], known: 'Most of the air around you is this.', source: { name: 'NASA Astrobiology', link: 'https://astrobiology.nasa.gov/news/nitrogen-may-be-a-sign-of-habitability-2/' }, lines: [496.4, 575.2, 648.3] },
  O: { name: 'Oxygen', alone: 'A gas nobody can see. Electricity makes it glow.', seen: [GLOW], known: 'You breathe it in. Nearly half of the ground under you is made of it, too.', source: rsc('8/oxygen'), lines: [407.6, 441.5, 464.9] },
  Na: { name: 'Sodium', alone: 'A soft metal. In air it goes dull in seconds.', known: 'One of the two things in salt.', source: rsc('11/sodium'), lines: [589, 589.6] },
  Mg: { name: 'Magnesium', alone: 'A silvery metal that burns with a bright light.', known: 'Plants can’t catch sunlight without it.', source: rsc('12/magnesium'), lines: [448.1, 517.3, 518.4] },
  Al: { name: 'Aluminium', alone: 'A light, silvery metal.', known: 'Drinks cans and foil are made of it.', source: rsc('13/aluminium'), lines: [394.4, 396.2, 466.3, 624.3] },
  Si: { name: 'Silicon', alone: 'It’s shiny, and a bluish grey.', known: 'It’s in sand, in glass and in computer chips.', source: rsc('14/silicon'), lines: [390.6, 504.1, 505.6, 567, 634.7, 637.1] },
  S: { name: 'Sulphur', alone: 'It grows yellow crystals.', known: 'It’s behind a great many bad smells.', source: rsc('16/sulfur'), lines: [416.3, 543.3, 545.4, 564] },
  Cl: { name: 'Chlorine', alone: 'A yellow-green gas that would make you choke.', known: 'The other thing in salt.', source: rsc('17/chlorine'), lines: [479.5, 489.7, 521.8, 542.3] },
  Ca: { name: 'Calcium', alone: 'A soft, silvery metal. Air soon makes it dull.', known: 'Your bones and teeth need it to grow.', source: rsc('20/calcium'), lines: [393.4, 396.8, 422.7, 643.9, 646.3] },
  Fe: { name: 'Iron', alone: 'A shiny grey metal that rusts in damp air.', seen: [rsc('26/iron')], known: 'Your blood needs it to carry oxygen.', source: { name: 'Arizona State University, Ask a Biologist', link: 'https://askabiologist.asu.edu/content/atoms-life' }, lines: [438.4, 495.8, 516.7, 527] },
  Ni: { name: 'Nickel', alone: 'A silvery metal that hardly ever rusts.', known: 'Coins have been made of it for a long time, and a good deal of it came in stones from space.', source: rsc('28/nickel'), lines: [499.2] },
};
/** Everywhere the two sentences about it were looked up. */
export const sourcesOf = (e: Element): Source[] => [ELEMENT_CARDS[e].source, ...(ELEMENT_CARDS[e].seen ?? [])];

/** What it looks like under a lens. */
export type Weave = 'crystals' | 'bubbles' | 'glass' | 'sand' | 'bits' | 'crossed' | 'layers' | 'cubes' | 'ice' | 'rubble';
export interface Grain { name: string; color: string }

export interface Card {
  name: string;
  /** What a scientist would call it. */
  real: string;
  /** For the shelf, until one has been found. */
  hint: string;
  /** How it came to be here. */
  how: string;
  /** Where something like it is known from. */
  where: string;
  stamp: Stamp;
  source: Source;
  weave: Weave;
  grains: readonly Grain[];
  /** What there is to see under the lens. */
  close: string;
  /** What it is made of, the most first. */
  elements: readonly Element[];
  /** What the violet torch does to it, for the few that answer it. */
  glow?: { color: string; why: string; source: Source };
}

const jpl = (what: string, path: string): Source => ({ name: `NASA, ${what}`, link: `https://www.jpl.nasa.gov/${path}` });
const LAVA: readonly Grain[] = [{ name: 'Olivine', color: '#97a35c' }, { name: 'Feldspar', color: '#e9e5da' }, { name: 'Pyroxene', color: '#3f3a37' }];

export const CARDS: Record<Find, Card> = {
  'bubble-stone': {
    name: 'Bubble stone', real: 'Basalt', hint: 'Somewhere rocky. It’s full of little holes.',
    how: 'This was lava, with gas fizzing in it. It set hard, and every bubble left a hole.',
    where: 'Astronauts brought one just like it back from the Moon in 1971.',
    stamp: 'seen', source: { name: 'NASA, Apollo 15 stone 15016', link: 'https://www.nasa.gov/wp-content/uploads/static/history/alsj/a15/SampComp15016r.pdf' },
    weave: 'bubbles', grains: LAVA, close: 'Green, white and dark crystals, packed together round the holes.', elements: ['O', 'Si', 'Fe', 'Mg', 'Ca', 'Al'],
  },
  'night-glass': {
    name: 'Night glass', real: 'Obsidian', hint: 'Somewhere hot. It’s black, and it shines.',
    how: 'Melted rock that cooled so fast, no crystals had time to grow.',
    where: 'Jupiter’s moon Io has more volcanoes at work than anywhere else we know. Parts of it look as smooth as glass.',
    stamp: 'think', source: jpl('Juno at Io, 2024', 'news/nasas-juno-gets-a-close-up-look-at-lava-lakes-on-jupiters-moon-io/'),
    weave: 'glass', grains: [], close: 'No grains at all, however close you look. That’s what makes it glass.', elements: ['O', 'Si', 'Al', 'Na'],
  },
  'blue-ice': {
    name: 'Blue ice', real: 'Water ice', hint: 'Somewhere freezing. Look right into it.',
    how: 'Ice pressed so hard that its bubbles are gone. It soaks up red light, so blue is what comes out.',
    where: 'Jupiter’s moon Europa is covered in ice. So is Saturn’s moon Enceladus.',
    stamp: 'seen', source: { name: 'US Geological Survey, and NASA, Galileo and Cassini', link: 'https://www.usgs.gov/faqs/why-glacier-ice-blue' },
    weave: 'ice', grains: [{ name: 'Ice crystals', color: '#bfe4f5' }], close: 'Clear crystals of frozen water, locked together.', elements: ['H', 'O'],
  },
  pebble: {
    name: 'Round pebble', real: 'Basalt, worn smooth', hint: 'Where water meets the land. It has no corners.',
    how: 'Water rolled it along until every corner was gone.',
    where: 'The Curiosity rover found round pebbles on Mars in 2012. A stream ran there once.',
    stamp: 'seen', source: jpl('Curiosity, 2012', 'news/nasa-rover-finds-old-streambed-on-martian-surface/'),
    weave: 'crystals', grains: LAVA, close: 'A pebble can be made of any stone. This one was lava to begin with.', elements: ['O', 'Si', 'Fe', 'Mg', 'Ca', 'Al'],
  },
  'singing-sand': {
    name: 'Singing sand', real: 'Dune sand', hint: 'Somewhere dry and windy. Listen to it.',
    how: 'When grains of the same size slide down together, they hum. How they keep time is still a puzzle.',
    where: 'Some dunes on Earth really do sing. There are dunes on Mars, on Saturn’s moon Titan and on Pluto, too.',
    stamp: 'tried', source: { name: 'American Geophysical Union, 2012', link: 'https://news.agu.org/press-release/why-singing-sand-dunes-hum-certain-notes' },
    weave: 'sand', grains: [{ name: 'Olivine', color: '#9aa468' }, { name: 'Pyroxene', color: '#5a4a40' }], close: 'Grains the wind has sorted, until they are all about the same size.', elements: ['O', 'Si', 'Mg', 'Fe'],
  },
  'sharp-stone': {
    name: 'Sharp stone', real: 'Breccia', hint: 'Where there’s no air. Mind the edges.',
    how: 'Something hit the ground, and the broken pieces were pressed into a new stone. No wind or water has ever worn its edges down.',
    where: 'Most of the stones that Apollo 16 brought back from the Moon are like this.',
    stamp: 'seen', source: { name: 'American Museum of Natural History', link: 'https://www.amnh.org/exhibitions/permanent/meteorites/meteorite-impacts/on-the-moon/anorthosite-breccia' },
    weave: 'bits', grains: [{ name: 'Feldspar', color: '#eceae2' }, { name: 'Broken bits', color: '#87898e' }], close: 'Pieces of older stones, all sizes, stuck together.', elements: ['O', 'Si', 'Al', 'Ca'],
    glow: { color: '#6fe0c4', why: 'Its pale grains glow blue and green. So do the ones from the Moon.', source: { name: 'NASA, Apollo 11 and 12 samples', link: 'https://ntrs.nasa.gov/api/citations/19710010303/downloads/19710010303.pdf' } },
  },
  'iron-stone': {
    name: 'Iron stone', real: 'Iron meteorite', hint: 'Where something has landed. It rings like a bell.',
    how: 'It was once deep in the middle of a small world. That world broke apart, and this piece fell out of the sky.',
    where: 'The Curiosity rover found one on Mars in 2016. Its name is Egg Rock.',
    stamp: 'seen', source: jpl('Curiosity, 2016', 'images/pia21133-iron-nickel-meteorite-zapped-by-mars-rovers-laser/'),
    weave: 'crossed', grains: [{ name: 'Metal with less nickel', color: '#b9bcc2' }, { name: 'Metal with more nickel', color: '#6e737c' }], close: 'A criss-cross pattern. It takes millions of years of slow cooling to grow.', elements: ['Fe', 'Ni'],
  },
  'glass-bead': {
    name: 'Glass bead', real: 'Impact glass', hint: 'Where something has landed. It’s tiny, and quite round.',
    how: 'Something hit so hard that the rock melted and splashed. Each drop set into a bead.',
    where: 'China’s Chang’e-5 brought some back from the Moon. There’s a little water in them.',
    stamp: 'seen', source: { name: 'Nature Geoscience, 2023', link: 'https://www.nature.com/articles/s41561-023-01159-6' },
    weave: 'glass', grains: [], close: 'Smooth all the way through. The water in it is far too little to see.', elements: ['O', 'Si', 'Al', 'Fe', 'H'],
  },
  sulphur: {
    name: 'Yellow crystals', real: 'Sulphur', hint: 'Round volcanoes. They’re as yellow as a lemon.',
    how: 'Hot gas comes up out of a volcano. Where it cools, these grow.',
    where: 'In 2024 the Curiosity rover drove over a stone on Mars and cracked it open. It was full of them.',
    stamp: 'seen', source: jpl('Curiosity, 2024', 'news/nasas-curiosity-rover-discovers-a-surprise-in-a-martian-rock/'),
    weave: 'crystals', grains: [{ name: 'Sulphur', color: '#f0d040' }], close: 'The same yellow crystals, only smaller.', elements: ['S'],
  },
  pumice: {
    name: 'Floating stone', real: 'Pumice', hint: 'Round volcanoes. It weighs next to nothing.',
    how: 'Froth from a volcano that set hard. There are so many bubbles in it that it floats.',
    where: 'On Earth, whole rafts of it drift across the sea for months.',
    stamp: 'seen', source: { name: 'NASA Earth Observatory', link: 'https://science.nasa.gov/earth/earth-observatory/a-raft-of-rock-145490/' },
    weave: 'bubbles', grains: [{ name: 'Glass, as thin as a bubble', color: '#d8d0c4' }], close: 'Hardly anything but bubbles, with glass in between.', elements: ['O', 'Si', 'Al', 'Na'],
  },
  'layer-stone': {
    name: 'Striped stone', real: 'Mudstone', hint: 'In canyons, or where you have dug. Count the stripes.',
    how: 'Mud settled here, layer upon layer. Each stripe was once the top, and the oldest is at the bottom.',
    where: 'The Curiosity rover is climbing a striped mountain on Mars. Lakes laid down its lowest layers more than three billion years ago.',
    stamp: 'seen', source: jpl('Curiosity, 2015', 'news/nasas-curiosity-rover-team-confirms-ancient-lakes-on-mars/'),
    weave: 'layers', grains: [{ name: 'Fine mud', color: '#a8745a' }, { name: 'Sand', color: '#d8b48c' }], close: 'Thin beds of mud and sand, one for each time the water came.', elements: ['O', 'Si', 'Al', 'Fe'],
  },
  salt: {
    name: 'Sea salt', real: 'Halite', hint: 'Where there used to be a sea. It crunches.',
    how: 'There was a sea here once. The water went, and this is what it left.',
    where: 'There are plains of salt on Mars, where ponds dried up more than two billion years ago.',
    stamp: 'measured', source: jpl('Mars Reconnaissance Orbiter, 2022', 'news/nasas-mro-finds-water-flowed-on-mars-longer-than-previously-thought/'),
    weave: 'cubes', grains: [{ name: 'Salt', color: '#f3eeea' }], close: 'Little cubes. Salt always grows this way. Look at some from your kitchen.', elements: ['Na', 'Cl'],
    glow: { color: '#ff6a3c', why: 'Some salt from dried-up lakes glows red. A pinch of manganese in it does that.', source: { name: 'American Mineralogist, 1946', link: 'https://msaweb.org/AmMin/AM31/AM31_527.pdf' } },
  },
  'nitrogen-frost': {
    name: 'Frozen air', real: 'Nitrogen ice', hint: 'On a dwarf world, a very long way from its star.',
    how: 'Most of the air you breathe is nitrogen. It’s so cold here that it lies on the ground.',
    where: 'Pluto’s pale heart is made of it. New Horizons flew past and saw it in 2015.',
    stamp: 'seen', source: { name: 'NASA, New Horizons, 2015', link: 'https://www.nasa.gov/image-article/plutos-heart/' },
    weave: 'ice', grains: [{ name: 'Nitrogen ice', color: '#f0e2d2' }], close: 'Soft, pale crystals. On Pluto it slowly churns, like porridge on a very low heat.', elements: ['N'],
  },
  'dark-rubble': {
    name: 'Old dark stone', real: 'Carbon-rich rubble', hint: 'On a tiny world with hardly any air. It’s as dark as coal.',
    how: 'Left over from when the worlds were made.',
    where: 'A spacecraft brought some home from the asteroid Bennu. It held many of the pieces that living things are built from, but nothing alive.',
    stamp: 'seen', source: { name: 'NASA, OSIRIS-REx, 2025', link: 'https://www.nasa.gov/news-release/nasas-asteroid-bennu-sample-reveals-mix-of-lifes-ingredients/' },
    weave: 'rubble', grains: [{ name: 'Dark clay', color: '#34343a' }, { name: 'Salts', color: '#d9d6cf' }], close: 'Crumbly and dark, with specks of salt.', elements: ['C', 'O', 'H', 'N', 'Na'],
  },
};

const PERSEVERANCE: Source = { name: 'NASA, Perseverance’s instruments', link: 'https://science.nasa.gov/mission/mars-2020-perseverance/science-instruments/' };
/** What the two tools do, for whoever is using them. */
export const TOOLS = {
  spark: { says: 'Every ingredient flashes in colours of its own. On Mars, the Perseverance rover reads stones like this from seven metres away.', source: PERSEVERANCE },
  torch: { says: 'The Perseverance rover looks for minerals on Mars with a light like this.', source: PERSEVERANCE },
  quiet: { says: 'Nothing glows. Only a few kinds of stone answer violet light.', source: { name: 'Georgia Tech, Fluorescent minerals', link: 'https://hamblen.ece.gatech.edu/uvminerals' } as Source },
} as const;

/** How finding one is written down, among everything else the player has discovered. */
export const stoneId = (f: Find) => `stone-${f}`;
export const elementId = (e: Element) => `element-${e}`;
export const hasFound = (f: Find, discoveries: readonly string[]) => discoveries.includes(stoneId(f));
export const hasMetElement = (e: Element, discoveries: readonly string[]) => discoveries.includes(elementId(e));

/** What the light of one wavelength looks like, in nanometres, as red, green and blue from 0 to 1. Close enough for a rainbow on a screen. */
export function colorOf(nm: number): [number, number, number] {
  const [r, g, b] =
    nm < 440 ? [(440 - nm) / 60, 0, 1]
      : nm < 490 ? [0, (nm - 440) / 50, 1]
        : nm < 510 ? [0, 1, (510 - nm) / 20]
          : nm < 580 ? [(nm - 510) / 70, 1, 0]
            : nm < 645 ? [1, (645 - nm) / 65, 0]
              : [1, 0, 0];
  // Eyes hardly see the very ends of it.
  const dim = nm < 420 ? 0.35 + (0.65 * Math.max(0, nm - 380)) / 40 : nm > 680 ? 0.35 + (0.65 * Math.max(0, 740 - nm)) / 60 : 1;
  return [Math.min(1, r!) * dim, g! * dim, b! * dim];
}
/** The ends of the rainbow that is drawn, in nanometres. */
export const RAINBOW = [380, 700] as const;
/** What the flash looks like altogether, when a spark hits something made of these. */
export function flashOf(elements: readonly Element[]): string {
  const sum = [0, 0, 0];
  elements.forEach((e, i) => ELEMENT_CARDS[e].lines.forEach((nm) => colorOf(nm).forEach((c, k) => { sum[k]! += c / (i + 1); })));
  const most = Math.max(...sum, 1e-6);
  return `rgb(${sum.map((c) => Math.round(40 + 215 * (c / most))).join(' ')})`;
}
