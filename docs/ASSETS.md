# Assets

There are no image, model or audio files in the game itself.

| What | Source |
| --- | --- |
| Planets, moons, rings, star, nebula, star field | GLSL in `src/shaders/`, generated on the player's device |
| Planet thumbnails and previews | Rendered live from the scene |
| World type emblems, logo, favicon | Original SVG in this repository |
| Ambience and sound effects | Synthesised with the Web Audio API in `src/audio/engine.ts` |

## Third party

| What | Licence |
| --- | --- |
| [Marcellus](https://fonts.google.com/specimen/Marcellus), via Fontsource | SIL Open Font License 1.1 |
| [Instrument Sans](https://fonts.google.com/specimen/Instrument+Sans), via Fontsource | SIL Open Font License 1.1 |
| [Lucide](https://lucide.dev) icons | ISC |
| Simplex noise GLSL by Ian McEwan, Ashima Arts, in `src/shaders/noise.ts` | MIT |

`docs/screenshots/` holds captures of the game made by the end-to-end tests.
