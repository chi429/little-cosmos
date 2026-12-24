# Creature drafts

The code behind the creature pictures in [stage two](../PLAN-2.md). It is not part of the game: nothing in `src` uses it, and it isn't built or published.

| File | What it does |
| --- | --- |
| `sculpt.ts` | Joins simple shapes into one smooth body, and adds layers of fur |
| `bodies.ts` | The three animals: grazer, whale, flyer |
| `coat.ts` | Their colours, light, fur, faces and movement |
| `on-the-planets.tsx` | A rough test that places herds, pods and flocks on a world, with shadows and splashes |
| `studio.*` | Takes close-up pictures of one animal at a time |

The first three became `src/creatures/` in Chapter 5, and have changed since. These are kept only as a record. `on-the-planets.tsx` is only a test and should be rewritten.
