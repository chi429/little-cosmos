/** The field guide: a page for each sort there is to meet, where to look for it, and the true reason why it is as it is. */
import type { Creature, PlanetType, Upbringing } from '../types/planet';
import { natureOf, sortOf, type Nature, type Sort } from './nature';

export interface Page {
  id: Sort;
  kind: Creature;
  name: string;
  /** More than one, as in "a herd of moonhoppers". */
  many: string;
  /** All there is on a page until they have been met. */
  hint: string;
  why: string;
  /** Somewhere they are at home, for their portrait. */
  type: PlanetType;
  raised: Upbringing;
}

const MILD: Upbringing = { size: 1, warm: 19, air: 0.45, water: 0.6, light: 0 };
const page = (id: Sort, kind: Creature, name: string, type: PlanetType, unusual: Partial<Upbringing>, hint: string, why: string, many = `${name.toLowerCase()}s`): Page =>
  ({ id, kind, name, many, hint, why, type, raised: { ...MILD, ...unusual } });

export const PAGES: readonly Page[] = [
  page('lanternhorn', 'grazer', 'Lanternhorn', 'ocean', {}, 'Somewhere green. Little lamps at dusk.', 'The lamps keep a herd together after dark. Fawns on Earth follow their mother’s white tail.'),
  page('moonhopper', 'grazer', 'Moonhopper', 'rocky', { size: 0.42 }, 'Somewhere small. It comes down slowly.', 'A small world pulls less. On the Moon you could jump six times as high.'),
  page('trundler', 'grazer', 'Trundler', 'ocean', { size: 1.8 }, 'Somewhere big. Count the legs.', 'Everything weighs more on a big world. Thick legs carry it best, like an elephant’s.'),
  page('humfluff', 'grazer', 'Humfluff', 'ice', { warm: 2 }, 'Somewhere cold. It hums.', 'Small ears lose less heat. Arctic foxes have tiny ones too.'),
  page('fan-ear', 'grazer', 'Fan-ear', 'rocky', { warm: 41 }, 'Somewhere hot. It hears everything.', 'Big ears let heat out. That’s how elephants and desert foxes keep cool.'),
  page('duskeye', 'grazer', 'Duskeye', 'ocean', { light: -1 }, 'By a dim red star. It sees you first.', 'Big eyes gather more light. Owls find their way in the dark with theirs.'),
  page('parasol-tail', 'grazer', 'Parasol-tail', 'ocean', { light: 1 }, 'By a hot blue star. It brings its own shade.', 'Ground squirrels in the Kalahari Desert hold up their tails as sunshades.'),
  page('starback', 'whale', 'Starback', 'ocean', {}, 'Somewhere with a sea. Look for a splash.', 'Water holds up whatever swims in it, so animals in the sea can grow the biggest of all.'),
  page('island-whale', 'whale', 'Island whale', 'ocean', { water: 0.97 }, 'Where there’s hardly any land at all.', 'The blue whale is the heaviest animal we know of, and it needs a whole ocean.'),
  page('reef-kite', 'ray', 'Reef-kite', 'reef', { warm: 26 }, 'Somewhere warm, shallow and full of colour.', 'Manta rays leap out of the sea on Earth. Nobody is quite sure why.'),
  page('underglow', 'ray', 'Underglow', 'ice', { warm: -30 }, 'Under the ice, where a moon is pulling.', 'There’s probably a sea under the ice of Jupiter’s moon Europa. Nobody knows who might be in it.'),
  page('ribbontail', 'flyer', 'Ribbontail', 'ocean', {}, 'Look up.', 'Birds that fly in a slanting line get a lift from the one in front.'),
  page('cloudsail', 'flyer', 'Cloudsail', 'ocean', { air: 0.95 }, 'Where the air is thick. It’s in no hurry.', 'Thick air holds more up. An albatross can glide for hours without a flap.'),
  page('petalwing', 'petal', 'Petalwing', 'bloom', {}, 'Among the blossoms. It could be one of them.', 'Some butterflies on Earth look just like a leaf when they fold their wings.'),
  page('lamplighter', 'firefly', 'Lamplighter', 'lantern', {}, 'Where there are lights all night.', 'Some fireflies on Earth flash all together too, thousands at a time.'),
  page('glass-beetle', 'beetle', 'Glass beetle', 'crystal', {}, 'Inside something that rings. Knock first.', 'There’s no paint on a jewel beetle. Its colours come from how light bounces off it.'),
  page('sky-whale', 'skywhale', 'Sky whale', 'gas', { size: 2, water: 0 }, 'Everyone says nothing could live there.', 'Astronomers have wondered if huge floating animals could live in Jupiter’s clouds. Nobody has seen one yet.'),
];
const BY_ID = Object.fromEntries(PAGES.map((p) => [p.id, p])) as Record<Sort, Page>;
export const pageOf = (kind: Creature, raised: Upbringing | undefined): Page => BY_ID[sortOf(kind, raised)];
export const likenessOf = (p: Page): Nature => natureOf(p.kind, p.raised);

/** One of them, in the middle of a sentence. */
export const oneOf = ({ name }: Page) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name.toLowerCase()}`;

/** How having met somebody is written down, among everything else the player has discovered. */
export const metId = (id: Sort) => `met-${id}`;
export const hasMet = (id: Sort, discoveries: readonly string[]) => discoveries.includes(metId(id));
/** Whether any sort of this kind has been met. */
export const knows = (kind: Creature, discoveries: readonly string[]) => PAGES.some((p) => p.kind === kind && hasMet(p.id, discoveries));
export const countMet = (discoveries: readonly string[]) => PAGES.filter((p) => hasMet(p.id, discoveries)).length;
