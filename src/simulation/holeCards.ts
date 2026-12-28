/**
 * What is known about black holes, and how. Nobody has been to one, and no light comes out of one, so how anybody
 * knows is most of the story. Every page named here was read before its card was written, on 28 December 2026.
 * If one turns out to be wrong, this is the only place to put it right.
 */
import type { Source, Stamp } from './materials';

export interface HoleCard {
  id: string;
  name: string;
  says: string;
  stamp: Stamp;
  sources: readonly Source[];
  /** When it was found out, for something that has only just been. */
  news?: string;
}

const NASA: Source = { name: 'NASA, Black holes', link: 'https://science.nasa.gov/universe/black-holes/' };
const ANATOMY: Source = { name: 'NASA, Black hole anatomy', link: 'https://science.nasa.gov/universe/black-holes/anatomy/' };

/** In the order they are shown: what a black hole does first, then how one is made and found, then what nobody knows. */
export const HOLE_CARDS: readonly HoleCard[] = [
  {
    id: 'pull', name: 'It doesn’t suck things in',
    says: 'A black hole pulls no harder than a star of the same weight. Swap our Sun for one just as heavy and every planet would carry on round it, only colder. One star like our Sun is doing just that, 1,560 light-years away: it goes round a black hole every 185 days.',
    stamp: 'heard',
    sources: [NASA, { name: 'Max Planck Society, Gaia BH1, 2022', link: 'https://www.mpg.de/19443006/new-method-finds-black-hole-closest-to-earth' }],
  },
  {
    id: 'went-out', name: 'The star that went out',
    says: 'In the galaxy next door, a giant star glowed a little warmer in 2014, faded from 2016, and by 2023 was gone. Nobody saw it explode. It may have fallen in on itself and left a black hole about 5 times as heavy as our Sun. Others think two stars ran together there and are hidden in their own dust.',
    stamp: 'think',
    sources: [
      { name: 'Caltech, The quiet formation of a black hole, 2026', link: 'https://www.pma.caltech.edu/news/the-quiet-formation-of-a-black-hole' },
      { name: 'Scientific American, 2026', link: 'https://www.scientificamerican.com/article/did-astronomers-just-see-a-star-blink-out-to-become-a-black-hole/' },
    ],
  },
  {
    id: 'partner', name: 'Found by its partner',
    says: 'A black hole can’t be seen, but a star that goes round one can. The Gaia telescope watched stars circling something that wasn’t there, and found 26 black holes that way, 23 of them never known before. The nearest is about 650 light-years away.',
    stamp: 'heard',
    sources: [
      { name: 'Gaia Collaboration, 2026', link: 'https://arxiv.org/abs/2612.04279' },
      { name: 'DLR, Gaia’s fourth data release, 2026', link: 'https://www.dlr.de/en/latest/news/2026/gaia-space-telescope-produces-largest-star-catalogue-to-date/dormant-black-holes-found-thanks-to-gaias-fourth-data-release' },
    ],
    news: 'Told to the world in December 2026.',
  },
  {
    id: 'bent', name: 'Found by bent light',
    says: 'One black hole, all by itself, drifted in front of a far-off star. Its pull bent the star’s light, so the star looked brighter and a little out of place. The Hubble telescope watched for six years to weigh it: about 7 Suns, some 5,000 light-years away. A longer look in 2025 made sure.',
    stamp: 'measured',
    sources: [
      { name: 'NASA, Hubble and a lone black hole, 2022', link: 'https://science.nasa.gov/missions/hubble/hubble-determines-mass-of-isolated-black-hole-roaming-our-milky-way-galaxy/' },
      { name: 'Sahu and others, 2025', link: 'https://arxiv.org/abs/2503.07820' },
    ],
  },
  {
    id: 'shines', name: 'What falls in shines',
    says: 'Gas on its way into a black hole goes round and round it first, and gets so hot that it shines in X-rays. In 1964 a rocket with X-ray detectors found a bright spot in the sky, Cygnus X-1. It was the first black hole anybody knew of, taking gas from the blue giant star beside it.',
    stamp: 'measured',
    sources: [{ name: 'NASA, Cygnus X-1', link: 'https://imagine.gsfc.nasa.gov/features/yba/CygX1_mass/cygX1_more.html' }, ANATOMY],
  },
  {
    id: 'ring', name: 'A ring made of a world',
    says: 'Nobody has found a world going round a black hole for sure. One may have been glimpsed in another galaxy in 2021, and it won’t pass the same way again for about 70 years. But a dead star has been seen pulling a small world to pieces, and wearing the dust as a ring. A black hole would do the same.',
    stamp: 'think',
    sources: [
      { name: 'NASA, A dead star and a mini planet, 2015', link: 'https://www.jpl.nasa.gov/news/nasas-k2-finds-dead-star-vaporizing-a-mini-planet' },
      { name: 'Chandra, A possible planet in another galaxy, 2021', link: 'https://chandra.harvard.edu/photo/2021/m51/' },
    ],
  },
  {
    id: 'small', name: 'How small it is',
    says: 'Squeeze our Sun into a ball 6 km across and it would be a black hole. One ten times as heavy is ten times as wide: about 60 km, the width of a city. Nobody has measured one this small. A giant one has had its picture taken, in a galaxy called M87, and it was the size the sums said.',
    stamp: 'think',
    sources: [
      { name: 'NASA, Black holes', link: 'https://imagine.gsfc.nasa.gov/science/objects/black_holes1.html' },
      { name: 'ESO, The first picture of a black hole, 2019', link: 'https://www.eso.org/public/news/eso1907/' },
    ],
  },
  {
    id: 'inside', name: 'What is inside',
    says: 'Nothing that goes in can send word back out, not even light. So nobody knows what it’s like in there, and no telescope can look.',
    stamp: 'unknown',
    sources: [NASA],
  },
];
