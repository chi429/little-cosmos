# Development plan, stage two: Somebody lives here

Written 24 December 2026. Chapters 5 and 6 are built. [The first plan](PLAN.md), Chapters 0 to 4, is finished and published.

## The idea

**In stage one you brought worlds to life. In stage two, somebody lives there, and you get to meet them.**

## Can creatures live on the planets?

Yes. It was tried on 24 December, in a throwaway copy of the game that isn't part of it. These pictures are from that test, on Maris:

![A herd with its little ones, and another world rising behind](creatures-test-herd.jpg)
![Whales leaping from the sea](creatures-test-whale.jpg)
![Birds gliding over the clouds](creatures-test-birds.jpg)
![A herd at night, with their lanterns lit](creatures-test-night.jpg)

And on Petal, where the herd takes on its world's colours:

![A pink and purple herd on Petal](creatures-test-petal.jpg)

The animals are drawn entirely in code, like everything else in the game. Their first [code is kept here](creature-drafts/README.md); what the game uses is in `src/creatures/`. What the test showed:

| | |
| --- | --- |
| **Works already** | The land looks good from just above it. The game knows where sea, land, ice and cloud are, so herds stay ashore and whales stay in the water. |
| **Speed** | 116 animals at once made no difference in a phone-sized window on a computer: 61 frames a second either way. In a large window it went from about 54 to 46, and with the camera right down among the herd, from 61 to about 30. Only the closest few wear full fur; that close view still needs to get faster. It hasn't been tried on a real phone. |
| **Needs fixing** | In a phone-sized window, the ground sometimes turned white when the camera was this low. It came and went, and the cause hasn't been found. Clouds also get in the way. The land itself looks blurry from this low, next to such detailed animals. |
| **Needs care** | The animals must be enormous to be seen at all. The ones in the picture would be about 300 km tall. They are toys on a globe, just as the worlds are drawn far too big for their orbits. |

## Where the game stands

Everything in it works: seven missions, thirteen kinds of world, eight kinds of star, up to thirty worlds, music, sculpting, visitors, an album and wallpapers. What it lacks:

- **Living worlds are empty.** The panel says "Thriving ecosystem", but all there is to see is green.
- **Every world lives the same way.** Hot or cool, large or small, under a red star or a blue one, life covers it in 38 seconds and then the lights come on.
- **Giants and crystals have no life.** That is six of the thirteen kinds.
- **Sculpting has no mission.** It is one of the best tools in the game, and nothing asks for it.
- **The story has ended.** After The Red Giant there is only Free Play.
- **Nothing happens while you're away.** Coming back tomorrow looks exactly like today.

## Keeping it from getting boring

A game gets boring when you can guess what happens next. So there should be something new at every length of time:

| After | Something new |
| --- | --- |
| Ten seconds | Touch a creature and it answers, never quite the same way twice |
| A few minutes | An egg hatches |
| One sitting | A creature nobody has seen before, because you changed its world |
| The next day | A small story about what they did while you were away |
| Weeks | Creatures of your own, on worlds of your own, crossing between them |

The most important is the third. The game already has size, water, air, temperature and star to play with. **If each one changes who lives there, every slider already in the game becomes a new toy.**

## The chapters

| | Chapter | Mission | The big moment | Size |
| --- | --- | --- | --- | --- |
| 5 | First footprints | First Footprints | The first egg hatches at sunrise | Large |
| 6 | Every world its own | The Deep Sky | A sky whale rises out of a giant's clouds | Medium |
| 7 | Make your own | The Egg Painter | It hatches, and runs to you | Medium |
| 8 | A day in their lives | The Long Walk | A whole herd crosses the land bridge you made | Medium |
| 9 | The great crossing | The Great Crossing | Whales swim through space, past every world | Large |

Each can be played and published by itself. Chapter 5 has to come first. After that, 6 and 7 can swap places.

## Chapter 5: First footprints (built)

**What the player sees**

- Once life has settled everywhere, eggs appear along the shore. Tap one and it rocks. Tap again and it hatches.
- Three homes: herds on land, whales in the sea, flocks in the sky.
- A new button, *Go down*, brings the camera almost to the ground. Drag to travel round the world, and watch the other worlds rise over the horizon.
- Tap a creature and it looks up, hops, and calls. It calls on its world's own instrument, so it always fits the music.

**The big moment.** The panels fade and the camera glides down to the beach before dawn. The sun comes up, and the egg opens.

**Mission: First Footprints.** Find Tansy, a green and silent world. Go down to it, warm its egg by moving it a little closer to the star, say hello, then follow the little one home to its herd.

**Reward.** The egg basket: put eggs on any living world you like.

**How it is built**

- Each body shape is one drawing repeated many times, as moons are. Older saves still open, as a world only gains an optional list of who lives there.
- Creatures find their way by asking `simulation/ground.ts`, which already places the lanterns.
- The low camera goes in `CameraRig.tsx`. Clouds part for it, as they do for sculpting.
- The white ground on phones has not come back since the clouds began to part for the camera, which makes them the likely cause, though that was never proved. It is worth watching for on a real phone. Snow on cool worlds also looked like fog from this low, so it now has an edge and some texture.
- Going down clears the panels away. On a phone they cover half the view.
- Bodies are one smooth skin with soft shadows underneath, or they seem to float.
- A little one's way home is worked out on a map of the land around it (`simulation/ways.ts`), so there is never a sea it can't cross in between.
- From this low, the ground needed as much detail as the animals: grass and flowers grow around the camera, and the shore has sand, foam and ripples.

## Chapter 6: Every world its own (built)

**What the player sees.** Who hatches depends on the world, for reasons that are true on Earth too:

| The world | Who lives there | Their name |
| --- | --- | --- |
| Small, with a weak pull | Tall and thin, with slow, high hops | Moonhopper |
| Large, with a strong pull | Low and wide, on six short legs | Trundler |
| Cold | Round and furry, with tiny ears | Humfluff |
| Hot | Slim, with enormous ears to cool down | Fan-ear |
| Nearly all sea | Swimmers, some of them huge | Island whale |
| Thick air | Big, lazy flyers | Cloudsail |
| Under a dim red star | Dark, with great round eyes | Duskeye |
| Under a hot blue star | Pale and shiny, each with its own sunshade | Parasol-tail |

- **Six kinds of world get life for the first time.** Sky whales drift through giants' clouds. Glass beetles live on crystals and ring as they walk.
- **Special worlds have special creatures:** glowing swimmers under the ice (underglows), petal-winged flyers on Bloom worlds (petalwings), fireflies on Lantern worlds (lamplighters), and rays on Reef worlds (reef-kites).
- **Change a world and the next eggs change too.** Cool it slowly and each family is a little furrier than the last.
- **A field guide in Discoveries** shows an outline and a hint for each one not yet met, like the empty frames in the album: "Somewhere cold. It hums."

**The big moment.** A shadow moves under a giant's clouds, and something the size of a country rises out of them.

**Mission: The Deep Sky.** Everyone says nothing can live on a giant. Follow a song down into the clouds of one and find out who is singing.

**Reward.** The Reef world: warm, bright shallows, full of colour.

**How it is built**

- What a world is like is written down with every egg (`simulation/nature.ts`). A family stays as it is however its world changes, and the next eggs come out differently. Families from before this chapter count as plain ones, so an unusual world lays a new egg soon after somebody visits it.
- The field guide has seventeen pages (`simulation/fieldGuide.ts`). Saying hello fills one in, with a true reason from Earth for why they look the way they do. Each outline is traced from the real animal.
- *Go down* works on giants too. There is nothing to stand on, so you float. The clouds are one sheet, drawn small and laid over the view, so a whole sky of them costs a phone very little (`CloudSea.tsx`).
- A song is a ring of light in the clouds as well as a sound: theirs is gold, yours is blue-green. The mission can be played with the sound off.
- Nobody lives on a giant until The Deep Sky is finished, or it would give the ending away. After that, every giant has a choir.
- The Reef's corals stand around the camera the way grass does. The rules for where they grow are written twice, for the graphics card and for the animals, so that whales and rays can steer round them (`shaders/reef.ts`). A test keeps the two the same.
- Two things are left for players to find by themselves: somebody inside a Crystal world comes out once five different faces have been rung, and an Ice world with a moon has a sea under its ice, with somebody in it.

## Chapter 7: Make your own

**What the player sees**

- An egg workshop. Tap a body, legs, a neck, a tail, ears and wings, and the creature changes at once and tries them out. No sliders.
- Paint its side with a finger, the way tunes and land are already drawn.
- Give it a voice and a name. *Surprise me* mixes a new one.
- Its egg can go on any living world, and **the world still has its say**: the same creature is furry on a cold world and leggy on a small one. One idea becomes many.

**The big moment.** The egg wobbles, opens, and the creature you drew runs straight to you.

**Mission: The Egg Painter.** Three eggs have no pattern yet. Give each one what its world needs.

**Reward.** A page of the field guide for every creature you make.

Children who play this game ask to make things their own: names, tunes, land, the warm zone. This chapter may turn out to be the favourite.

## Chapter 8: A day in their lives

**What the player sees**

- They sleep at night, close to the lights, and wake at sunrise.
- They notice things. They look up at comets, chase shooting stars, and lie down when a moon's shadow passes because they think it's bedtime.
- **They answer what you do.** Raise an island and somebody swims over to live on it. Dig a lake and they come to drink. Play the music and they sing along.
- **While you were away:** the first time you open the game on a new day, there is one small story and a picture. "The Fennel herd found the north beach." It is always good news, and it is the same whether you were gone a day or a year.
- New frames in the album: a newborn, a leap, a herd at sunset, someone fast asleep.

**The big moment.** Dusk. The first one steps onto your bridge, then the whole herd follows, a long line of lights over the sea.

**Mission: The Long Walk.** The herd wants to reach the far shore. Use sculpting to raise a path through the sea, any way you like.

**Reward.** Footprints: herds leave glowing trails at night, and you can draw a path for them with a finger.

## Chapter 9: The great crossing

**What the player sees**

- Throw a comet past a living world and it picks up an egg. Land it near another world, and a family starts there.
- The lost world, which drifts past with no star, turns out not to be empty. It leaves an egg nobody recognises.
- When worlds are in step, sky whales swim along the light between them.

**The big moment.** Every sky whale leaves its giant and swims through space. As they pass each world, its lights blink and its creatures call, one world after another.

**Mission: The Great Crossing.** Wake each world's song in turn, then watch who comes.

**Reward.** A whale of your own that visits every system you make.

This is the finale. It uses comets, visitors, music, patterns of light and night lights all at once, so it has to come last.

## Rules for creatures

The rules in [the first plan](PLAN.md#keeping-it-beautiful) still apply. These are added:

1. **Nobody dies.** If a world turns too hot or cold, its creatures curl up in their eggs and sleep until it's mild. If a world is deleted, its eggs go back to the basket.
2. **Nobody hunts, starves or falls ill.** Feeding is a treat and never a chore.
3. **No reasons to feel guilty.** No daily streaks, and nothing that is only there for a week.
4. **Beautiful before clever.** A few creatures that move well are better than fifty that don't.
5. **They never get in the way.** Tapping, turning and sculpting all work as before, and they can be hidden for a wallpaper.

## Before starting

- **Try the published game on a real iPhone or iPad.** Wallpapers, The Red Giant and the new distances haven't been tried on one yet. Creatures will ask more of a phone than any of them.
- **Let the child who plays it draw the first creature on paper.** Chapter 5 can be built around that drawing.

## When a chapter is finished

The same checks as [the first plan](PLAN.md#when-a-chapter-is-finished), and one more: a child who already knows the game finds something they didn't expect, without being told where to look.
