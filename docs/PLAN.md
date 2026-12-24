# Development plan

Written 23 December 2026. Chapters 0 to 4 are built, and so are moon names, music for each world, much longer orbits, a warm zone that can be moved, land shaped by hand and wallpapers, added afterwards.

What comes next, starting with creatures, is in [stage two](PLAN-2.md).

## The idea

**Today you make a world and then it stops. From here, a world you bring to life keeps living, and in the end it needs you.**

Playing the game as it is now shows four gaps:

- **Worlds go quiet when they succeed.** Life covers a world in about 40 seconds. Then both buttons turn grey and the panel says "Life has settled everywhere it can."
- **The dark side is almost empty.** Half of every world is night, with only faint green patches on living shores. It is the largest unused canvas in the game.
- **Nothing happens by itself.** Every event starts with the player pressing something.
- **The story ends after three missions.** Discoveries already lists four more, marked "Later".

Four chapters fill those gaps, one for each mission already promised. Each one can be played and published by itself.

| | Chapter | Mission | The big moment | Size |
| --- | --- | --- | --- | --- |
| 0 | Tidy first | – | – | Small |
| 1 | Night lights | Ocean of Life | The first lights come on after dark | Medium |
| 2 | Visitors and postcards | A World with Two Moons | Two moon shadows cross one world | Medium |
| 3 | Music of the orbits | A Stable Solar System | Two worlds draw a heart | Medium |
| 4 | The Red Giant | The Red Giant | The star swells, and you carry your worlds to safety | Large |

The order matters. Lights make players care about their worlds, postcards let them keep every later moment, and the finale only works if there is something to save.

## Keeping it beautiful

These rules apply to every chapter.

1. **One spectacular thing at a time.** The panels fade away while it happens, as they do when a moon breaks.
2. **Everything is drawn in code.** No downloaded pictures, models or sounds, so new things match the old ones.
3. **Space stays dark.** Only light sources glow. Night lights are small and warm gold, never neon.
4. **Things grow, they never pop.** Lights spread along the coast the way plants already do.
5. **No new rows of sliders.** The world panel is long enough. New things are found by touching, waiting and looking.
6. **Phones get the same moment.** Phones run in Light mode, which has no glow effect, so every light needs its own soft edge.
7. **Compare pictures before publishing.** Take the same views before and after each chapter. If an old view looks worse, the chapter isn't finished.

## Chapter 0: Tidy first

- **Bring back the list of worlds on tablets.** With a world's panel open in a 1024-wide window, the list is 12 pixels wide, so you can't switch worlds. At 1440 it is fine.
- **Take the reference pictures** for rule 7: whole system, living world by day and by night, ringed giant, ice world, star close up, and phone.
- **Try a light glow on phones.** Keep it only if movement stays smooth. *Settled another way: the night lights carry their own soft halo, so phones need no extra glow.*

## Chapter 1: Night lights

**What the player sees**

- A world that has thrived for a while lights its first lantern on a dark coast. Lights follow the shore, then spread inland, then join into bright webs.
- The night sea glows blue-green wherever a finger or the pointer touches it, and fades a few seconds later.
- If the world gets too hot or cold, its lights go out one by one. Fix the climate and they return.

**The big moment.** The panels fade, the camera glides round to the dark side, and the first lights come on one at a time, each with a soft note.

**Mission: Ocean of Life.** Find a water world, raise its sea until only islands are left, seed life, wait for the first light, then draw on the glowing sea.

**Reward.** The Lantern world: deep blue by day, traced in light by night.

**How it is built**

- One new number on each world for how long it has thrived. It grows in `stepEnvironment` (`simulation/terraforming.ts`) and older saves start it at zero.
- Lights are a threshold over the baked terrain, beside the night glimmer already in `SOLID_FRAGMENT` (`shaders/planet.ts`).
- The last few touches are passed to the same shader. Dragging still turns the view, and the glow follows the finger.
- A night-side view in `CameraRig.tsx`, and a light note in `audio/engine.ts`.

## Chapter 2: Visitors and postcards

**What the player sees**

- Every few minutes something passes through: shooting stars over a night side, a comet with one blue tail and one pale one, a lost world with no star. A quiet chime and a glint at the edge of the screen say where to look. Tap it to follow.
- Missing one never matters. They all come back.
- A camera button clears the panels and frames the view. The picture saves to the device, and a small copy goes into an album in Discoveries, where empty frames hint at what is still out there.
- Moons cast shadows on their worlds.

**The big moment.** Two round shadows slide across the same world at once.

**Mission: A World with Two Moons.** Find a world with one moon, give it a second, drag both between the world and the star, and take the picture.

**Reward.** Comets of your own, to flick across the system whenever you like.

**How it is built**

- `simulation/visitors.ts` decides what comes and when. A comet is always first, and every kind comes once before any comes twice. `scene/effects/Visitors.tsx` draws them.
- `simulation/eclipse.ts` works out where moon shadows fall and when two of them share a face. A moon that is dragged now stays round its orbit where it was put.
- One hand can't hold two moons, so time slows while they are lined up, a sunbeam shows where they go, and one dropped nearly right finds its own way in. "Show me how" places one without dragging.
- Pictures are captured in the same frame they are drawn, or they come out blank (`scene/exposure.ts`). Album copies are kept in the browser's roomier storage (`persistence/album.ts`), on that device only, and are not part of a save file.
- Wallpapers use the same camera. For one frame the scene is drawn again at the wallpaper's size (`scene/print.ts`), with lines and stars as fine as its own screen would show them (`scene/lens.ts`). Automatic is lifted out of Light while one is being framed, once the shaders for that are ready, so choosing Wallpaper never freezes the view. A wallpaper always gets full-detail shapes, and an old star's cloud is worked out afresh for each of its pixels, because the map that the scene uses looks beaded at 4K.
- iPhones and iPads don't let a page save a picture by itself, so there the album copy is made at once and a button offers "Save to Photos".
- A mission can give a gift as well as a kind of world.

## Chapter 3: Music of the orbits

**What the player sees**

- Turn the music on and every world plays as it travels. Close worlds are quick and high, distant ones slow and deep. Oceans ring like bells, ice like glass, giants like horns, and moons add small chimes. A ripple of light runs along the orbit with each note.
- All notes share one scale, so nothing a child builds can sound wrong.
- When two worlds' laps fit together, light strung between them draws a pattern.

![Patterns drawn by two worlds whose laps fit together](orbit-patterns.jpg)

These come from the game's own orbit sizes, using round orbits. Venus and Earth really do draw the five petals.

**The big moment.** The view rises above the system, the panels fade, and the last thread closes the heart.

**Mission: A Stable Solar System.** Three worlds are out of tune. Move them until each laps twice for every lap of the next one out, as three of Jupiter's moons do. Every neighbouring pair then draws a heart.

**Reward.** The Crystal world, which rings when touched.

**How it is built**

- Eight notes a lap gives a note every 2.5 seconds at 0.4 AU and every 10 seconds at 1 AU. Past about 5 AU the wait is over a minute and a half, so those worlds hum a long low note instead (`simulation/music.ts`, with the instruments in `audio/voices.ts`).
- Two laps to one means a distance 1.59 times greater, if both orbit speeds match. `simulation/harmony.ts` knows which laps fit and what each draws, and strings the light between them. The slider catches gently when a dragged world is close, and never holds on to one moved by keyboard.
- During the mission the slider for Lyra and Bo zooms in on the part it needs. On its usual scale, Lyra had only 10 pixels to go on a phone.
- A heart takes about two minutes at normal speed with the inner world at 0.8 AU, and 14 seconds at 8×. In the mission the worlds are carried round in 13 seconds, so nobody has to wait for it (`simulation/hearts.ts`).
- At most four patterns show at once. Any more and none can be made out.
- Each face of a Crystal world has its own note, on the same scale (`simulation/crystal.ts`).
- Music has its own switch, starts switched off, and follows the existing volume.
- **Added later: music for each world.** A player can choose a world's instrument and draw its eight notes (`components/game/MusicControls.tsx`). The tune is kept as steps from the world's home note, so distance still decides how high it sits, and everything stays on the shared scale. A distant world with music of its own plays that instead of humming, one note every 11 seconds, because a whole lap could take hours.

## Added later: the edge of the star's pull

A child asked for endless distance, because a limit felt wrong, and for a warm zone that could be moved to match.

- **Orbits go out to 100,000 AU, not for ever.** Real stars do have a limit: about that far out, the pull of other stars wins. So the slider ends where a world would drift away, and says so (`simulation/farAway.ts`). At first, orbits past 4.6 AU were squeezed together so that everything fitted on screen. That has since gone: see the next section.
- **Moving the warm zone changes the star's heat.** A zone that moved by itself would break the one rule the climate follows. A star now carries an optional `warmth` (`simulation/stars.ts`), and everything that asked how warm the star was gets the answer from there. The star's panel says how bright a real one would have to be.
- The handle is part of the page rather than the scene, so holding it never turns the view (`scene/orbits/ZoneGrip.tsx`). The camera stays still until it is let go, then makes room.
- The furthest the zone goes is set by The Frozen Frontier: its goal, just past the warm zone, still has to fit inside the edge.
- That far out, a mission's goal would be under two pixels wide on a phone's distance slider. The slider zooms in on the mission's part of space, as it does in A Stable Solar System.

## Added later: distances to scale, and thirty worlds

The same child noticed that far orbits didn't make sense. They didn't: past 4.6 AU they were squeezed together, so Neptune sat barely past Saturn.

- **Twice as far away is now drawn twice as far away, all the way out** (`auToScene` in `simulation/orbitalPhysics.ts`). Only orbits closer than about 1 AU are nudged outwards, as the star is drawn far larger than it should be.
- **A line under the distance slider compares it with the planets we know**, such as "Where Jupiter is in our solar system" (`simulation/farAway.ts`).
- **Two views of a wide system.** To scale, one far-off world makes the rest too small to see. When that happens, a switch offers *Inner worlds* or *Whole system* (`simulation/reach.ts`). Moving a world frames its own orbit. Small systems look and behave as they did.
- **Everything about a world is measured from its own centre, and every orbit line from the camera.** At 100,000 AU a graphics chip can't tell apart places as close as two sides of a world, so shading worked out from the star would fall apart (`shaders/planet.ts`, `shaders/space.ts`).
- Giants and dwarfs start about as far out as the real ones they are like. Worlds in the missions and the first system stay where they were.
- **Up to thirty worlds.** With more than twelve, only the one being visited has the finest map, to save a phone's memory. Where names would overlap, the larger world keeps its own, and so does the chosen one.

## Added later: land shaped by hand

The same child asked to sculpt the ground.

- **What is made by hand lies on top of the land, in a map of its own** (`shaders/sculpt.ts`, `scene/planets/handmade.ts`). Changing the kind of land, its height or its shuffle never moves or wipes it, and a world nobody has shaped costs nothing extra.
- **Saves keep the strokes, not the picture:** which tool, how wide, and where it went (`Landscape.shaped`). A full world is 12 to 35 KB, and it is drawn again when opened. Undo takes the last stroke away, even one from another day.
- Strokes that have finished rising are settled into the map, so only the newest is drawn each frame.
- **Five tools and three sizes, no sliders.** They take the place of the panels while they are out, as the camera does. Time all but stops, clouds part, and a lamp follows the player round so there is no dark side to work on.
- One finger on the world draws. On the sky, or with two fingers, it turns the view.
- The sea level does not move to make up for digging or building: dig below it and water flows in.

## Chapter 4: The Red Giant

**What the player sees**

- The star turns amber, then red, and swells. The warm zone sweeps outwards, and living worlds have to be carried ahead of it.
- The star breathes out its outer layers. A glowing cloud rolls through the system, with every world dark against it and its lights still on.
- A tiny white star is left. Bring the worlds in close and life carries on around it. The cloud stays in the sky for good.

**The big moment.** The cloud reaching your worlds. It is the largest scene in the game.

**Mission: The Red Giant.** Move your living worlds outwards twice, watch the cloud pass, then bring them home.

**Reward.** Choose the colours of your own night sky.

**How it is built**

- The star rules already support it. The warm zone runs from about 0.9 to 1.5 AU around the yellow star, 3.7 to 5.9 around a small red giant, 9 to 15 around a typical one, and 0.4 to 0.6 around a white dwarf.
- It starts only when the player asks. The system as it was is kept as the previous universe.
- No world is ever destroyed. One left behind dries out and can be revived.
- The sky is baked once at the start, so the cloud needs a second sky to fade into.

**How it turned out**

- The second swelling goes further than a typical red giant, to 90 times the Sun's width, so that the star is visibly bigger again. Its warm zone is at about 20 to 33 AU.
- Each part starts with a button, so the player sets the pace. While worlds are waiting to be carried, time slows and the climate stands still.
- Worlds are dragged by a ring round each one, sent with a tap on the ring, or sent with the button in the mission panel.
- The star lets go of its worlds a little when it loses its outer layers, and every orbit becomes 1.6 times as wide.
- The system as it was is kept once, just before the first change. Bringing it back keeps everything earned since.
- The cloud is six shells rolling outwards, one inside another, or four in Light mode. With reduced motion it stops short of the camera and fades into the sky.

## What stays out

Scores, coins, countdowns, enemies and worlds that can be lost for good. The game promises "all the time you need", and each of these breaks that.

## When a chapter is finished

- The mission can be played from start to end on a computer, a tablet and a phone.
- The big moment works in Light mode and with reduced motion switched on.
- Older saves still open, and all tests pass.
- The reference pictures look as good or better.
- A child has played it for ten minutes without help. Wherever they stop or ask a question gets fixed first.
