/**
 * What is known about the insides of worlds, and how. Nobody has ever been there, so how anybody knows is half of the story.
 * Every page named here was read before its card was written, in December 2026. If one turns out to be wrong, this is the
 * only place to put it right.
 */
import type { PlanetType } from '../types/planet';
import type { LayerId } from './insides';
import type { Source, Stamp } from './materials';
import type { Record_ } from './ride';

export interface InsideCard { name: string; says: string; stamp: Stamp; sources: readonly Source[] }

const geographic = (what: string, path: string): Source => ({ name: `National Geographic, ${what}`, link: `https://education.nationalgeographic.org/resource/${path}/` });
const nasa = (what: string, path: string): Source => ({ name: `NASA, ${what}`, link: `https://science.nasa.gov/${path}` });
const CORE = geographic('Core', 'core');
const EUROPA = nasa('Europa: facts', 'jupiter/jupiter-moons/europa/europa-facts/');
const PLUTO = nasa('Pluto: facts', 'dwarf-planets/pluto/facts/');
const JUPITER = nasa('Jupiter: facts', 'jupiter/jupiter-facts/');
const NEPTUNE = nasa('Neptune: facts', 'neptune/neptune-facts/');
const PEARLS: Source = { name: 'BBC Wildlife, Pearl facts', link: 'https://www.discoverwildlife.com/animal-facts/marine-animals/pearl-facts' };

const CARDS: Record<LayerId, InsideCard> = {
  sea: {
    name: 'Sea', says: 'A thin skin of water. On Earth it’s less than 4 km deep, take it all together. Sunlight hardly ever gets past the first 200 metres.',
    stamp: 'seen', sources: [{ name: 'NOAA, How deep is the ocean?', link: 'https://oceanservice.noaa.gov/facts/oceandepth.html' }, { name: 'NOAA, How far does light travel in the ocean?', link: 'https://oceanservice.noaa.gov/facts/light_travel.html' }],
  },
  shell: {
    name: 'Shell of ice', says: 'Cold, hard ice, over everything. The Juno spacecraft flew past Jupiter’s moon Europa and measured its shell: about 29 km thick.',
    stamp: 'measured', sources: [{ name: 'NASA, Juno at Europa, 2026', link: 'https://www.jpl.nasa.gov/news/nasas-juno-measures-thickness-of-europas-ice-shell' }],
  },
  'dark-sea': {
    name: 'Dark sea', says: 'Salty water, shut in under the ice. Europa seems to have one, 60 to 150 km deep. The way Jupiter’s magnetism changes close to it gave it away.',
    stamp: 'heard', sources: [EUROPA],
  },
  'hot-ice': {
    name: 'Hot ice', says: 'So much water lies on top that the bottom of the sea is squeezed solid. It’s ice, and it can be hotter than a boiling kettle. People have grown crystals of it on Earth.',
    stamp: 'tried', sources: [{ name: 'Space.com, Ocean worlds, 2022', link: 'https://www.space.com/alien-ocean-worlds-exotic-ice-transfer-nutrients' }],
  },
  frost: {
    name: 'Frost', says: 'Frozen nitrogen. It’s what most of your air is made of. Pluto has a whole plain of it, and New Horizons flew past and saw it in 2015.',
    stamp: 'seen', sources: [PLUTO, { name: 'MIT News, Pluto', link: 'https://news.mit.edu/2016/new-horizons-water-ice-ocean-pluto-1116' }],
  },
  'hard-ice': {
    name: 'Hard ice', says: 'Frozen water, most of the way down. Pluto has mountains made of it, two or three kilometres high.',
    stamp: 'think', sources: [PLUTO],
  },
  crust: {
    name: 'Crust', says: 'Cold, hard rock: the skin that everybody walks on. Earth’s is 5 to 70 km thick. That is so thin, next to the rest, that here it’s hardly more than a line.',
    stamp: 'seen', sources: [geographic('Crust', 'crust')],
  },
  pockets: {
    name: 'Pockets of melted rock', says: 'Each volcano has a pocket of its own. Jupiter’s moon Io has about 400 volcanoes, and people used to think a sea of lava fed them all. Juno felt how Io bulges, and found no such sea.',
    stamp: 'heard', sources: [{ name: 'NASA, Juno at Io, 2024', link: 'https://www.jpl.nasa.gov/news/nasas-juno-mission-uncovers-heart-of-jovian-moons-volcanic-rage/' }],
  },
  rock: {
    name: 'Hot rock', says: 'It’s solid, and still it creeps along, over millions of years. Most of Earth is this.',
    stamp: 'heard', sources: [geographic('Mantle', 'mantle')],
  },
  iron: {
    name: 'Sea of melted iron', says: 'Some of the waves from an earthquake can’t cross a liquid. They stop here, and that’s how people found out that it’s melted. Knock on this world and watch.',
    stamp: 'heard', sources: [CORE],
  },
  heart: {
    name: 'Iron heart', says: 'A ball of solid iron and nickel, at about 5,000 °C. Earth’s grows by about a millimetre a year. Mars may have one too: people listened to its marsquakes, and said so in 2025.',
    stamp: 'heard', sources: [CORE, { name: 'Eos, Mars, 2025', link: 'https://eos.org/articles/scientists-may-have-finally-detected-a-solid-inner-core-on-mars' }],
  },
  'old-rock': {
    name: 'Rock', says: 'Under all that ice and water there is rock after all. Europa is thought to be like this too.',
    stamp: 'think', sources: [EUROPA],
  },
  'cold-iron': {
    name: 'Iron heart', says: 'Europa is thought to have a heart of iron, as Earth does. Nobody has heard it yet: nothing has ever landed there to listen.',
    stamp: 'think', sources: [EUROPA],
  },
  cloud: {
    name: 'Clouds', says: 'Three layers of them, and the top one is probably frozen ammonia. Jupiter’s are about 71 km from top to bottom. That’s hardly more than a line here.',
    stamp: 'measured', sources: [JUPITER],
  },
  gas: {
    name: 'Gas that turns to liquid', says: 'There’s no ground to land on. The further down, the harder it’s all squeezed, until the gas has become a liquid.',
    stamp: 'think', sources: [JUPITER],
  },
  helium: {
    name: 'Rain of helium', says: 'Drops of helium, falling through hydrogen. Nobody has seen it, but most of the best guesses at Jupiter’s inside have it.',
    stamp: 'think', sources: [nasa('Inside Jupiter', 'photojournal/jupiter-interior-graphic/')],
  },
  metal: {
    name: 'Hydrogen like metal', says: 'Hydrogen, squeezed so hard that electricity can run through it, as it does through a metal.',
    stamp: 'think', sources: [JUPITER],
  },
  blur: {
    name: 'A heart with no edge', says: 'Juno felt how Jupiter pulls on it. The heart in there isn’t a neat ball. It’s large and blurry, and melts into everything round it.',
    stamp: 'heard', sources: [JUPITER],
  },
  slush: {
    name: 'Hot, thick water', says: 'It’s called an ice giant, and yet this is hot. Most of Neptune is a thick soup of water and other melted ices.',
    stamp: 'think', sources: [NEPTUNE],
  },
  diamonds: {
    name: 'Rain of diamonds', says: 'People squeezed plastic with a huge laser, and tiny diamonds appeared in it. It may well be raining them down here.',
    stamp: 'tried', sources: [{ name: 'SLAC, Diamond rain, 2017', link: 'https://www6.slac.stanford.edu/news/2017-08-21-scientists-create-diamond-rain-forms-interior-icy-giant-planets' }],
  },
  'black-ice': {
    name: 'Black ice', says: 'It’s ice, but it’s hot, it’s black, and electricity runs through it. It was first made in a laboratory in 2018.',
    stamp: 'tried', sources: [{ name: 'SLAC, Strange ice, 2026', link: 'https://www6.slac.stanford.edu/news/2026-01-08-exotic-form-ice-just-got-weirder' }],
  },
  'stone-heart': {
    name: 'Heavy heart', says: 'Something solid. Neptune’s weighs about as much as the whole of Earth.',
    stamp: 'think', sources: [NEPTUNE],
  },
  shells: {
    name: 'Shell inside shell', says: 'This world is made up, but it has grown as a real pearl does: one thin layer of mother-of-pearl on top of another.',
    stamp: 'make-believe', sources: [PEARLS],
  },
  seed: {
    name: 'What began it', says: 'Nobody knows what this was. People say that a pearl begins with a grain of sand, but that’s hardly ever so. Most begin where a shell has been hurt.',
    stamp: 'make-believe', sources: [PEARLS],
  },
  gem: {
    name: 'One crystal', says: 'The same all the way through. The largest real ones are in a cave in Mexico. They’re up to 11 metres long, and they must have grown for hundreds of thousands of years.',
    stamp: 'make-believe', sources: [{ name: 'National Geographic, Cave of Crystals', link: 'https://www.nationalgeographic.com/science/article/giant-crystal-cave-mexico-mystery-solved' }],
  },
};

/** Where the same thing has another story to tell. */
const ALSO: Partial<Record<PlanetType, Partial<Record<LayerId, InsideCard>>>> = {
  ocean: {
    sea: {
      name: 'Deep sea', says: 'Far deeper than any on Earth. Below 1,000 metres no sunlight gets through at all, so nearly all of it is dark.',
      stamp: 'think', sources: [{ name: 'NOAA, How far does light travel in the ocean?', link: 'https://oceanservice.noaa.gov/facts/light_travel.html' }, CARDS['hot-ice'].sources[0]!],
    },
  },
  ice: {
    'hot-ice': {
      name: 'Squeezed ice', says: 'So much water lies on top that the bottom of the sea is squeezed solid. This ice wasn’t made by the cold. It was made by the weight.',
      stamp: 'think', sources: [CARDS['hot-ice'].sources[0]!],
    },
  },
  aurora: {
    iron: {
      name: 'Sea of melted iron', says: 'It never stops stirring, and stirred metal makes a magnetic shield round the whole world. That shield is what leads the lights in the sky to the poles.',
      stamp: 'heard', sources: [CORE, nasa('Auroras', 'sun/auroras/')],
    },
  },
  dwarf: {
    crust: { name: 'Dust', says: 'It’s too warm here for frozen air. What is left on top is dust and dirt, with ice underneath.', stamp: 'make-believe', sources: [PLUTO] },
    'dark-sea': {
      name: 'A hidden sea, perhaps', says: 'Some scientists think that there is one inside Pluto. It may be more like slush than like water.',
      stamp: 'think', sources: [{ name: 'MIT News, Pluto', link: 'https://news.mit.edu/2016/new-horizons-water-ice-ocean-pluto-1116' }, PLUTO],
    },
    'old-rock': { name: 'Heart of rock', says: 'Pluto probably has one too, with ice wrapped all the way round it.', stamp: 'think', sources: [PLUTO] },
  },
  'super-saturn': {
    blur: {
      name: 'A heart with no edge', says: 'Saturn trembles, and its rings ripple with it. The ripples say that its heart is a blurry soup of ice, rock and metal, more than halfway out to the clouds. Not everybody gets the same size.',
      stamp: 'heard', sources: [{ name: 'Caltech, Saturn’s rings, 2021', link: 'https://www.astro.caltech.edu/news/saturn-makes-waves-in-its-own-rings' }, { name: 'The fuzzy cores of Jupiter and Saturn, 2024', link: 'https://arxiv.org/abs/2403.11657' }],
    },
  },
  'hot-jupiter': {
    gas: {
      name: 'Puffed-up gas', says: 'Many giants that live close to their star are larger than anybody expected. Nobody is quite sure why.',
      stamp: 'measured', sources: [{ name: 'Wikipedia, Hot Jupiter', link: 'https://en.wikipedia.org/wiki/Hot_Jupiter' }, nasa('Webb at WASP-107 b, 2024', 'missions/webb/webb-cracks-case-of-inflated-exoplanet')],
    },
    cloud: { name: 'Clouds', says: 'Close to a star, clouds like these get so hot that they shine by themselves. They’re hardly more than a line here, and there is no ground under them.', stamp: 'think', sources: [JUPITER] },
  },
  'ice-giant': {
    cloud: { name: 'Blue sky', says: 'Hydrogen, helium and methane. It has no ground under it: further down, it slowly turns into hot, thick water.', stamp: 'measured', sources: [NEPTUNE] },
  },
};
export const insideCard = (id: LayerId, type: PlanetType): InsideCard => ALSO[type]?.[id] ?? CARDS[id];

/** The things that only somebody on the way down comes across. */
export const RIDE_CARDS: Record<'ship' | 'middle' | Record_, InsideCard> = {
  ship: {
    name: 'The ship', says: 'Nothing that anybody can build would last down here, so this ship is made up. What is outside its window is as true as we could make it.',
    stamp: 'make-believe', sources: [],
  },
  middle: {
    name: 'The middle', says: 'The world pulls on you from every side at once, and just as hard each way. So it’s as if nothing pulls at all, and everything floats. That is true in the middle of every round world.',
    stamp: 'think', sources: [{ name: 'Wikipedia, Shell theorem', link: 'https://en.wikipedia.org/wiki/Shell_theorem' }],
  },
  dug: {
    name: 'Nobody has ever reached deeper than this', says: 'The deepest hole on Earth is in Russia. It goes about 12 km down, and it’s only as wide as a dinner plate. Not far from the bottom it was as hot as an oven. All that is known about anything deeper was worked out from outside.',
    stamp: 'seen', sources: [{ name: 'Wikipedia, Kola Superdeep Borehole', link: 'https://en.wikipedia.org/wiki/Kola_Superdeep_Borehole' }],
  },
  fallen: {
    name: 'Nothing has ever sent word from deeper than this', says: 'The Galileo probe fell into Jupiter in 1995. It got about 180 km down, and sent word for about an hour. Then it was probably squeezed too hard. All that is known about anything deeper was worked out from outside.',
    stamp: 'seen', sources: [nasa('Galileo probe', 'mission/galileo-jupiter-atmospheric-probe')],
  },
};
