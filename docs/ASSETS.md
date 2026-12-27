# Assets

There are no image, model or audio files in the game itself.

| What | Source |
| --- | --- |
| Planets, moons, rings, star, nebula, star field | GLSL in `src/shaders/`, generated on the player's device |
| Animals and their eggs | Shapes, coats and colours written as code in `src/creatures/`, modelled on the player's device |
| Grass, coral and the clouds inside giants | Code in `src/scene/creatures/`, `src/scene/planets/` and `src/shaders/`, generated on the player's device |
| Land like that of a real world | Written as code in `src/simulation/likeness.ts`, by latitude and longitude, and painted by `src/shaders/bake.ts`. The Earth's coasts are drawn by hand in `src/scene/planets/chart.ts` |
| Stones, their grains and the elements they are made of | Shapes and surfaces written as code in `src/scene/stones/` and `src/simulation/slide.ts`, made on the player's device. The facts on their cards, and where each comes from, are in `src/simulation/materials.ts` |
| The insides of worlds | Painted by code in `src/shaders/inside.ts`. What is in each, and how deep, is worked out in `src/simulation/insides.ts`. The facts on the cards, and where each comes from, are in `src/simulation/insideCards.ts` |
| The ride down through a world, and the ship | Painted by code in `src/shaders/ride.ts` and modelled in `src/scene/ride/cabin.ts`, on the player's device. How long it takes and how hard each depth pulls is worked out in `src/simulation/ride.ts` |
| Planet thumbnails and previews, portraits in the field guide | Rendered live from the scene |
| Outlines in the field guide | Traced from the animals themselves, in `src/creatures/outlines.ts` |
| World type emblems, logo, favicon | Original SVG in this repository |
| Ambience and sound effects | Synthesised with the Web Audio API in `src/audio/` |

## Third party

| What | Licence |
| --- | --- |
| [Marcellus](https://fonts.google.com/specimen/Marcellus), via Fontsource | SIL Open Font License 1.1 |
| [Instrument Sans](https://fonts.google.com/specimen/Instrument+Sans), via Fontsource | SIL Open Font License 1.1 |
| [Lucide](https://lucide.dev) icons | ISC |
| Simplex noise GLSL by Ian McEwan, Ashima Arts, in `src/shaders/noise.ts` | MIT |

`docs/screenshots/` holds captures of the game made by the end-to-end tests.
