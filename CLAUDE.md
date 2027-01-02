# Valley Lift

An open-world helicopter game in the browser. You are an ex-pilot with one old helicopter, two tents and a blunt radio
operator, in a valley five factions are fighting over. Everything in it is original: names, story, models, sounds.

**Starting a session?** Read `docs/roadmap.md` for what is next and the top of `docs/log.md` for where the last session
stopped. Read `docs/design.md` before adding anything a player will notice, and `docs/architecture.md` before adding
anything structural.

## What the owner has asked for

- Work on it steadily. Get flying, the look, the sound and the core job good before adding breadth. The first version of
  the game went wide with many small features and stayed shallow.
- Judge everything from real browser pictures and from playing it, not from the code.
- Leave ideas from the first version of the game out until the owner says which to bring in. Only the premise carries
  over: Valley Lift, the Heron, Dagny Hale, Larkspur, and the five factions.
- Controller first and readable from 10 feet away. Keyboard with mouse, and touch, are full citizens too.
- Every word a player can read goes through the text tables, ready for translation.
- If the environment blocks something, say exactly which setting to change. Do not work around it.
- Keep the roadmap and the log up to date. Commit and push often.

## Running and checking

| Command                         | What it does                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------------- |
| `npm run dev`                   | The game at http://localhost:5173. Add `?debug` for `window.lift` and the autopilot   |
| `npm run check`                 | Types, lint, format, unit tests, build, side by side. `-- --quick` skips the build    |
| `npx vitest run src/features/x` | One feature's tests                                                                   |
| `node tests/support/play.ts`    | The autopilot plays the first job without a screen and prints what happens            |
| `node tests/support/listen.ts`  | It plays a week and prints every radio line as it is heard, to read along             |
| `node tests/support/figures.ts` | Measures how the helicopter flies, for `docs/flight-model.md`                         |
| `npm run browser:play`          | The same in a real browser, with pictures into `out/`. `--device pad\|keys\|touch`    |
| `npm run browser:shots -- camp` | Pictures from fixed viewpoints, for comparing before and after                        |
| `npm run browser:film`          | A strip of pictures of how something moves: a turn, a landing, a crash (`--break`)    |
| `npm run browser:models`        | Pictures of built models by themselves: `-- countryside barn wall`                    |
| `npm run browser:screens`       | Every menu and card in four window shapes and the test language; nothing overlaps     |
| `npm run browser:perf`          | Frame times, with the name of the graphics driver. `--parts`: which material costs it |
| `npm run browser:chips`         | What every material would cost on a laptop's graphics chip. Estimated, without one    |
| `npm run browser:sound`         | Records the game's sound to a file and measures it. `--fly`, `--break` as for `film`  |
| `npm run browser:agree`         | That shaders and simulation see the same fields, rain and fog. After such a change    |
| `npm run browser:speed`         | That speed blurs the ground close by and nothing else. Also for before and after      |
| `npm run browser:compare`       | `-- before after`: two folders of pictures side by side, and what differs             |
| `npm run assets -- larkspur`    | Rebuilds a model or map from its script in `assets/`. Only needed after changing one  |
| `npm run page`                  | The finished build in `out/page/`, for the page the owner plays (see the end)         |

Each file in `tools/browser` starts with its options. `shots` is the one to know: `--site larkspur --at=x,y,z,tx,ty,tz`
puts the camera in a place's own axes, and `player --job 20,45` lets the autopilot play and shows what the player sees
at those seconds. `--clear` leaves out the clouds and is twice as fast, but colder in the shade than the real thing.
`player --hover=x,z,height,heading,speed --condition 0.4 --wait 3,8` starts in the air, damaged, and takes a picture at
each time (write `=` before a value that begins with a minus). With height 0 it is parked with the engine off:
`--hover=1120,-930,0,200` is the pad in Sorrel. `--hour 6,18,22` takes each at those hours, and `film` and `chips` know
`--hour` too. Look at anything new by day, in low light and at night.

`--rain 0.9` puts a shower where the camera looks (`--rain=0.9,x,z` where you say, `--rain none` a dry day) and
`--fog 40` lays so many metres of fog over the river. `--story 2` begins after so many of the first jobs (4: Emil is
mending the line, 5, 6, …: one, two, … days later; `storySoFar` and `daysLater` in `src/app/debug/story.ts` do the same
for a test). `--until "jobs:accepted/hay.hats+70,hay:begun+3"` lets the autopilot play and takes a picture so many
seconds after each of these events, and `--who hedda` counts `--at` from that person. With `--still` nobody flies, so
`--until` waits for what others do: `--hover=1120,-930,0,200 --still --hour 7.7 --until "bakery:sold/tilda+0.3"`.
`--next heavy.flour` says which delivery is asked for next, and `--done bicycle,ferry-boat` which others are done, with
a `--story` of 5 or more. `--stock oil=712,flour=300` puts that into Sorrel's cellars. `--load game.json` goes on from
what `sim.save()` gave in a script or a test, in `chips` too. With `--hud` the screen is there as well, and
`--device pad` or `touch`, `--lang en-XA` and `--size 390x844` say which. `film` starts at such an event with
`--job wire:taken/far`, and `sound` with `--from`. The same recording once more with `--without wire` says what a feature
adds to it. A tool says at once why if the game does not start.

Cloud machines have no graphics card. The browser draws in software: correct, but seconds a frame. Always say so when
you quote a frame time, and call the figures of `browser:chips` estimates: they are for finding what is dear. What was
found so far is in `docs/frame-time.md`. GitHub runs `npm run check` and the whole first job in a browser on every pull
request.

## How the code is laid out

```
src/kernel     worlds, features, systems, events, saves, maths. Knows nothing about the game
src/world      pure data about the valley: terrain, river, roads, where things grow
src/features   the game. One folder per feature
src/view       renderer: stage, sky, shadows, materials, puffs, figures. Our own shaders on top of three.js
src/ui  src/input  src/audio  src/text     what you see, press, hear and read, without knowing any feature
src/app        puts it together. src/app/debug has the autopilot
assets         scripts that make every model, texture and map. assets/built holds the results
tests          whole-game tests, and tests/support for flying and playing without a screen
tools          the commands above
```

A feature is a folder in `src/features`. Its files are found by name, so there is no list to edit:

| File               | Holds                                                                            |
| ------------------ | -------------------------------------------------------------------------------- |
| `api.ts`           | What other features may import. Nothing else in the folder may be imported       |
| `sim.ts`, `sim/`   | What happens: `defineSim`. Runs in Node. No browser, no text, no `Math.random`   |
| `view.ts`, `view/` | What it looks like: `defineView`                                                 |
| `controls.ts`      | What buttons do: `defineControls`. May only send commands                        |
| `ui.tsx`, `ui.css` | What it puts on the screen, into named slots: `defineUi`                         |
| `audio.ts`         | What it sounds like: `defineAudio`                                               |
| `text.ts`          | Its English, with notes for translators: `defineText`                            |
| `site.json`        | For a place: where it is and what it does to the land, the paths and the trees   |
| `layout.json`      | For a place: what stands there. Read by the collisions and by the Blender script |

Never wrap or patch another feature to change it. If you cannot add what you want from your own folder, the other
feature is missing a registry, an event or a condition: add that to its `api.ts`. ESLint enforces the layers
(`eslint.layers.js`), and `tests/features.test.ts` switches every feature off in turn and checks the rest still runs.

### Things you will want to add

- **Something somebody says**: `remark(id, { on, who, when, … })` from `talk/api.ts`, and the line in `text.ts` under
  the same id. The remark with the most conditions wins. What is heard on every flight needs `ways`, five at least.
  `after` is a number of seconds, or a function that gives one. What changes the matter says `hush`, and whatever still
  waited to be said is dropped. A question has `ask`. Two that say the same in other words share a `topic`. A line about
  this very moment is `chat`: it is dropped if it comes too late, `next` waits. See `src/features/dagny`.
- **Somebody**: an entry in `PEOPLE` (where they live, how they stand, how high they talk) and, if they speak, in
  `SPEAKERS`. Their figure is a file in `assets/people/cast`: a face, a build, and what they wear. Clothes are cut there
  and draped by Blender's cloth solver, so change the cut, not the folds. Judge people only in the game's own light.
- **A delivery or a passenger**: an entry in `HAULS`, paid by the piece with `pieces`. Something open that slops: an
  entry in `OPEN` (`cargo/api.ts`), and something that breaks piece by piece when the floor shakes: one in `BRITTLE`.
  The gauge, the noise and the loss come by themselves. Somebody takes pieces out with `takeOne`, and a crate that stays
  where it is until they are done is `kept`. **Another kind of job**: an entry in `JOB_TYPES`. A delivery whose people
  do something with it, against the clock and in a field: read `src/features/hay`.
- **A landing without a pad**: an entry in `LANDINGS` (`places/api.ts`), with what marks it and what the rotor must
  spare. `load` makes it a place for what hangs on the line, `ring` shows how far off it may be, and `light` who shows
  the way. Wires nearby are drawn by themselves (`OVERHEAD`).
- **Work for people**: `engage` somebody, `walkTo`, put something in their hands (`holds`), `letGo` (`people/api.ts`).
  Both hands at work on what is before them, a pole held up, a drum that is rolled: `works`. Pointing: `hand` above
  their head, and `looks` is who they look at. Talking to whoever is there, which is heard too: `chats`. Up a ladder:
  `climbs`. On a stool or in a blanket: `rests`. Showing a helicopter the way with a lantern: `beacon`. At the door of
  one that stands close by: `doorIn`. Hands, feet, rungs and wheels sound by themselves (`people/audio.ts`). What they
  have to walk round goes into `ROUND`, and with `drop` it is an edge. Whether there is room to stand somewhere:
  `footing` (`ground/api.ts`). Every solid thing in a `layout.json` is a wall for them already.
- **Somebody with a working day of their own**: read `src/features/lineside`. `work.ts` finds the next step from what is
  still to be done, `steps.ts` says how long each takes, `hours.ts` catches up when hours go by at once.
- **A crate**: a model in `assets/places/freight.py` and its name as `cargo.<kind>`. A bigger pile of the same: `look`.
  If a hard landing should fill the cabin with it, as flour does: `FINE` (`cargo/view/dust.ts`).
- **A delivery whose way matters**: a `goal` in `HAULS` may give a `target` of its own for any stage.
  `src/features/heavy` is too heavy to go straight up and is sent off over the meadow.
- **A place**: a folder with `site.json`, `layout.json`, `sim.ts` (an entry in `PLACES`), `view.ts`, and a script in
  `assets/places`. See `src/features/larkspur`.
- **A spot worth a remark on the way**: an entry in `LANDMARKS`.
- **Something solid that is not part of a place**: an entry in `STANDING`. It exists only while a helicopter is near.
- **Something to look at beside a parked helicopter**: an entry in `SIGHTS`. With `from`, the camera walks up to it, and
  `up` is how high above the ground it is. `rare` goes before everything else, `idle` after. Begin it some five seconds
  before what one should see, and keep `from` where it is. For a composed picture while nobody flies: `SHOTS`.
- **Something that depends on the hour**: `between(from, to)`, `isDark` and `strikes(hour)` from `clock/api.ts`.
  Whatever goes on by itself must also listen to `clock:passed`, which says that hours went by at once because somebody
  rested.
- **Something that depends on the weather**: `rainAt`, `rainy(place, least)`, `staysDry(places, hours)` from
  `showers/api.ts`, `foggy` and `blind(world, place)` from `fog/api.ts`, `sightAt` and `windAt` from `weather/api.ts`. A
  shower for a story: `letRain`, with a `name` and `waits` if it should not set off before the player does.
- **Something that moves the air or takes the view**: entries in `AIR` and `HAZE` (`weather/api.ts`).
- **A roof over open ground**: `roofs` in `layout.json`. It keeps the ground dry, drips, sounds, and people shelter
  there (`dry` in `lives`). What somebody wears in rain: `rain` in `PEOPLE`.
- **A voice for a place in fog**: an entry in `CALLERS` (`earshot/api.ts`). **A reason to lie down**: one in `REASONS`
  (`rest/api.ts`).
- **Something that hangs on a line**: an entry in `LOADS` (`hook/api.ts`) and a shape of that name in
  `assets/places/slung.py`. What turns on it, or what it looks like once it has been dropped: `look`. `--sling reel`
  hangs it under the helicopter in `shots`, `film` and `sound`. Somebody who walks up and hangs it into the hook:
  `rigOn` (`rig/api.ts`), once they are engaged. With a `pole` they reach it up to one who hovers, and the landing says
  how high to be (`hover`). See `src/features/oil`.
- **What a town lives on**: `inStock`, `putBy` and `useUp` (`stock/api.ts`). Whatever is unloaded goes into its cellars
  by itself. How that shows from the air, and in who stands in line: `src/features/bakery`. Windows that are dark
  because there is nothing to burn: an entry in `WINDOWS` by the name of the place. Streets so bright that nobody takes
  a lantern: `STREETS`.
- **What somebody does of their own accord**: an entry in `ERRANDS` (`people/api.ts`). It gives way to a job, to a
  helicopter unless it says `stays`, to the rain unless it says `soaks` or they have a coat, to sleep unless it says
  `wakes`, and to any other errand if it is `idle`. With `shields` they turn their back on a rotor. To work at it, or to
  be somewhere in a story without being engaged: `isAt` and `goRound` in `src/features/lamps`. A room one can look into
  from outside: `seen` at the `door` of a spot in `layout.json`, and `via` for corners on the way in.
- **A job with steps of its own**: read `src/features/wire`. `job.ts` says what comes next, `work.ts` is what each
  person is at, `sim.ts` what they say about it.
- **A wire**: `WireMesh` (`src/view/wires.ts`), and what the wind does to it `Hum` (`src/audio/wire.ts`). One that can
  be flown into: an entry in `STRANDS` (`telegraph/api.ts`). The telegraph itself: `join` a wire, `raise` a pole,
  `seeTo` it, and `legs` for the way from pole to pole.
- **Somewhere in the air to land and stand on**: entries in `FLOORS` (`ground/api.ts`), something solid under them, and
  its edges in `ROUND`. Whoever asks the ground for a height near one says from how high: `top(x, z, from)`. See
  `src/features/narrows/bridge.ts`. A road over a bridge has the height of the deck as a third number on its points.
- **A window**: `window(…, state=)` in `assets/blender/parts.py`. Nobody models the room behind it
  (`src/view/panes.ts`). Glass one really looks through is the flag `glass`, and its `metal` says how clear it is.
- **A piece of a model that is only there for a while**: `during=(which, first, last)` in its script, and `counts` in
  the view. See the windows in `sorrel.py` and `sorrel/view.ts`. What Sorrel has on its windows: `GLAZING`
  (`sorrel/api.ts`).
- **A surface for models**: a function in `assets/surfaces/surfaces.py`, and its name at the end of three lists: `ALL`
  there, the constants in `assets/blender/solid.py`, `SURFACES` in `src/view/solid.ts`.
- **A lamp**: `m.lamp(…)` in the script of a place, or `stage.lamps.hang(part, …)` in a view. A window that lights up:
  `WINDOWS` in `places/api.ts`. Somebody's bed and front door: `beds` and `door` in `layout.json`.
- **A fire**: `Plume` with `flame` and `smoke` (`src/view/puffs.ts`), and `crackle` (`src/audio/fire.ts`).
- **Silence on the radio** while something else matters: an entry in `SILENCES`. To hear what is really said, in which
  order and what is cut off, use `Ear` in `tests/support/heard.ts`.
- **Harm to a helicopter**: `hurt(world, craft, amount, cause)`. Never set its condition yourself.
- **Something tall to draw**: let it give way by `inTheWay(p)`, as trees do, so that it never hides the helicopter.
- **Weight in a helicopter or an open door**: `carry(craft, 'your feature', kg, z)` and `craft.doors['your feature']`.

### The land

Nothing that grows is stored. Fields, crops, hedges, bushes and trees follow from where they are, by the same sums for
the picture, the collisions and the tests, so no two can disagree:

- `src/world/plots.ts`: fields and what is sown. Also written as GLSL, because the ground shader draws them.
- `src/world/drifts.ts`: where the wild flower of a place grows. Also written as GLSL.
- `src/world/scatter.ts`: every tree and bush. The kinds are numbered like `KINDS` in `assets/trees/leaves.py`, where
  their branches are modelled. `grow.py` beside it grows them, `light.py` works out how much sun gets to every leaf.
- `src/world/farm.ts`: walls, fences, barns, hay, boulders. The kinds are numbered like the models in
  `assets/places/countryside.py`. A place adds its own under `farm` in its `site.json`, and needs no rebuilt map for it.
- `src/world/line.ts`: the telegraph along the road. `line` in a `site.json` brings a branch to a place.
- `src/world/ways.ts`: roads, tracks and paths. `site.json` of a place flattens the land and keeps the trees away.

Ground is ten scanned layers from `assets/ground/ground.py`, chosen in `src/view/glsl/ground.ts`.

### Conventions

- Metres, seconds, kilograms, radians. +x is east, +y up, +z south. Headings run clockwise from north. In a craft and in
  a place's own axes, −z is ahead.
- The simulation steps 120 times a second and must give the same answer every time: use `world.rng(name)` and
  `world.time`. State is plain JSON, because it is saved. Change the shape of a saved state only with a new `version`
  and a `migrate`. A component that names a definition of some other feature says so with `needs`, so that a saved game
  outlives that feature.
- Views never change the world. `ctx.sim` changes when a game is loaded, so read it each time and never keep it.
- Imports use `#kernel/`, `#world/`, `#features/`, `#view/`, `#ui/`, `#input/`, `#audio/`, `#text/`, with the file
  ending.
- World shaders end in `finish(colour, distance)`, and get light, shadow, wind and rotor wash from
  `src/view/glsl/common.ts`.
- Choose what to draw in `stage.choose` with `stage.sight`, not in `frame()`: there the camera has not moved yet. For
  the same reason, whatever hangs around the camera is placed in `stage.before`.
- What is drawn after what is in `src/view/order.ts`. Never write a `renderOrder` of your own.
- A value that a corner hands to its pixels can overshoot on anything thinner than a pixel. Clamp it to what is
  possible, or hand it over with `centroid`.
- What lies flat on the grass needs `stage.land.press`, or blades stick through it.
- A test that lets hours go by starts only what it needs: `only(all, 'showers')` in `tests/support/headless.ts`.
- Text uses curly quotes, no contractions of names, no straight quotes. Radio lines stay under 150 characters: the
  listener is flying.
- The screen has two layouts. Where dials and words do not fit beside each other, as on an upright phone, the page has
  `data-room='narrow'` (`src/ui/room.ts`) and things go one below the other.
- Comments say why, in plain words. No comment that repeats the code.

## The bar

Something is done when all of this is true:

1. You have looked at it in real browser pictures, up close and from where a player sees it, and fixed what looked weak.
   Compare with the last picture, not with your memory of it.
2. `npm run check` passes, and there is a test for whatever could quietly break. Tests check what a player would notice:
   that a job can be finished, that a landing feels right in numbers, that a save loads.
3. It works with a controller, with keyboard and mouse, and on a phone, and fits in the test language `en-XA`.
4. It costs what it is worth. High quality at 1280×720 is meant to hold 60 frames a second on an ordinary laptop's
   graphics chip. Nobody has measured that yet.
5. A fresh session could find it: the roadmap, the log and any doc it touches are up to date.

Never skip or loosen a test to get it green. Say plainly what was not checked.

## Working here

- Work on a branch and keep its pull request up to date. Do not push to `main` unless the owner has said so in your
  session.
- The repository is public. Nothing private goes into code, commits or pull requests.
- Cloud sessions start ready: `.claude/hooks/session-start.sh` picks Node 24 and installs the packages. Chromium is
  already there, so never run `playwright install`.
- The owner plays a private claude.ai page called “Valley Lift 2”. When there is something new worth playing: commit,
  `npm run page`, and publish over that page with the artifacts tools (`list_artifacts` finds it). Files keep their
  names, so it is enough to send `index.html`, the scripts and styles, and what changed in `assets/built` since the
  commit in the corner of its title screen. Do not share it, and do not put its link in the repository. The page called
  “Valley Lift” is the first version of the game: leave it alone.
- Rebuilding art fetches Blender once (370 MB, into `~/.cache/valley-lift`). One place takes under two minutes, somebody
  (`npm run assets -- hedda`) half a minute, or two to three when their clothes have to fall anew. Everything: half an
  hour.
