# Architecture

What Valley Lift is built from, what else was considered, and why. Written December 2026. If you change one of these
choices, change this file in the same commit.

The game is an open-world helicopter game in the browser with three layers that feed each other: flying, a colony-sim
style outfit, and a valley of five factions. It has to look realistic, play from a sofa with a controller, and grow for
years, mostly through coding sessions that start with no memory of the last one.

The first version of the game taught us what to avoid. It became 566 scripts joined by a shell script, with over 200 of
them each wrapping the same per-frame function, and its tests ran against a fake graphics layer. So three rules sit
above everything else here:

1. **The simulation does not know the screen exists.** It runs in Node, and the compiler enforces that.
2. **A feature is a folder.** You add one without editing or wrapping anything that is already there.
3. **What we look at is what the player gets.** Every visual check happens in a real browser, on the same rendering path
   the player uses.

## The choices

| Question        | Choice                                                   | Runner-up                    |
| --------------- | -------------------------------------------------------- | ---------------------------- |
| Renderer        | three.js r187, `WebGLRenderer` (WebGL 2)                 | Babylon.js 9                 |
| Language        | TypeScript 6, strict                                     | Rust with Bevy               |
| Physics         | Rapier 0.21, with our own rotor and skid model on top    | Jolt                         |
| Simulation      | Our own small kernel: plain data, systems, typed events  | bitECS                       |
| Art             | Blender 5.2 LTS scripts, built files committed           | Bought or CC0 asset packs    |
| Terrain         | Our own erosion generator, one 16-bit height file        | Runtime noise                |
| Saves           | Versioned JSON per feature, in IndexedDB                 | localStorage                 |
| Screens and HUD | Preact 11 with signals, in the page                      | Drawing the UI inside WebGL  |
| Text            | ICU messages in typed tables, one per feature            | i18next                      |
| Sound           | Web Audio, synthesised                                   | Recorded samples with Howler |
| Tests           | Vitest for the simulation, Playwright for the real thing | Cypress                      |
| Build           | Vite 8                                                   | esbuild alone                |

### Renderer: three.js on WebGL 2

| Option                      | For                                                                                   | Against                                                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **three.js, WebGLRenderer** | Runs everywhere, lowest CPU cost, most examples, small                                | New effects now go to the WebGPU renderer only                                                                      |
| three.js, WebGPURenderer    | The project's future, compute shaders                                                 | About twice the CPU per draw today, no WebGPU on Linux or on older phones by default, and we cannot test it (below) |
| Babylon.js 9                | A full engine: physics plugin, inspector, frame graph, strong backwards compatibility | Bigger. We need custom terrain, sky, vegetation and rotor shaders either way, so much of what it adds goes unused   |
| PlayCanvas 2                | Fast, good WebGPU support                                                             | Built around its hosted editor                                                                                      |
| Godot 4 web export          | A real editor                                                                         | Web builds get only its simplest renderer, and start with a large WebAssembly download                              |
| Unity 6 web                 | Mature tools                                                                          | Closed, needs a licence and an editor that cloud sessions cannot run, large builds                                  |
| Bevy (Rust)                 | Excellent ECS, fast                                                                   | Slow to compile, few tools, API still changes every release                                                         |

The deciding point was rule 3. On the cloud machines this repo is developed on there is no graphics card. WebGL 2 runs
there in software and draws correctly. WebGPU's software adapter lost its device on a simple test scene, so a WebGPU
build would ship unseen.

Measured on 22 December 2026, 4 CPU cores, no graphics card, 1280×720, 8,000 trees, 600 boxes, one shadow map:

| Renderer                         | CPU time to submit | Whole frame |
| -------------------------------- | ------------------ | ----------- |
| `WebGLRenderer`                  | 4.9 ms             | 132 ms      |
| `WebGPURenderer`, WebGL fallback | 6.9 ms             | 140 ms      |
| `WebGPURenderer`, WebGPU         | device lost        | none        |

Because three.js is dropping its own WebGL effects, we own ours: sky, haze, shadows, bloom and tone mapping live in
`src/view`. That also means upgrades cannot take them away.

**Look again when** we need compute shaders (tens of thousands of moving things, or culling on the graphics card), or
when WebGPU can be tested in our cloud sessions. The move would touch `src/view` and each feature's `view.ts`, and
nothing else.

### Language: TypeScript

Plain JavaScript with JSDoc types saves a build step we need anyway. Rust or AssemblyScript would be faster in the inner
loops, but the loops that matter already run in Rapier's WebAssembly or on the graphics card. TypeScript is what
three.js, Rapier and Preact are typed for, and strict types are the cheapest way for a new session to learn what a
function expects.

We are on 6.0 and not 7, because `typescript-eslint` does not support 7 yet, and its type-aware rules are worth more to
us than a faster compiler. Files use only syntax that can be erased, so Node runs our tools directly with no build.

### Physics: Rapier, with our own helicopter

Rapier has what a valley needs: height fields, moving bodies, joints for sling loads, ray casts. It runs the same in
Node and the browser. Jolt is a fine engine with an awkward API from JavaScript. Havok is tied to Babylon in practice.
cannon-es has had no release since 2022.

No physics engine knows how a rotor works, so that part is ours: `src/features/flight`. It computes forces from rotor
theory and hands them to Rapier, which moves the body and resolves what it hits. The skids are springs, not rigid
shapes, because a landing needs to feel like weight settling. See [flight-model.md](flight-model.md).

### Simulation: a small kernel of our own

The outfit side of the game is a colony sim: people with moods, histories and grudges. That is nested, wordy data that
has to be saved, upgraded and inspected.

- **bitECS** is very fast, but wants numbers in arrays. Our data is mostly not numbers.
- **koota** has an attractive way to express relationships, but is before 1.0 and has no save format.
- **miniplex** is close to what we want, and has not been released since 2023.

What we need is small: about 600 lines in `src/kernel`, with tests. It gives:

- **Entities and components** as plain JSON, so everything saves without extra work.
- **State** owned by one feature, readable by others through the type it exports.
- **Systems** that run in named phases, 120 times a second, or at their own slower pace.
- **Events** for "this happened", with any number of listeners, and **commands** for "please do this", with exactly one
  handler. Screens and controllers can only send commands.
- **Registries**, so a feature can add a job type or a vehicle to a list that another feature reads.
- **Named random streams**, so adding a dice roll in one place does not change the weather in another.

The step is fixed at 1/120 s. The picture blends between the last two steps, so it is smooth at any frame rate.

### How a feature plugs in

A feature is a folder in `src/features`. It has only the files it needs, and they are found by name, so there is no list
to edit. The table in `CLAUDE.md` says what each file is for. What it can do without touching anybody else's code:

- **In the simulation**, `defineSim`: components and states, systems in a phase, handlers for events (`on`, or `any` to
  hear all of them), commands, services for others, entries in other features' registries, and `milestones`, the events
  after which the game is saved.
- **On screen**: `defineView` with an `order`, so clouds move before things cast shadows and the camera comes last.
  `defineUi` with parts for named slots (`job`, `radio`, `hints`, …), dialogs, and lines in the pause menu.
- **In your hands**: `defineControls` reads buttons and sends commands. It cannot change the world any other way, so a
  game played on a controller, on keys, by touch or by the autopilot runs through the same door.
- **In your ears**: `defineAudio`.

What other features may import is in `api.ts`. ESLint stops anything else, and stops `sim.ts` from importing anything
visual (`eslint.layers.js`, which has a test of its own). Another test switches each optional feature off in turn and
checks that the rest still runs.

When a feature needs something another one does not offer, that one gets a registry, an event or a condition. Nothing is
ever wrapped.

### Art: Blender scripts

All art has to be original, and cloud sessions cannot use a mouse in an editor. So models and textures are Python
scripts in `assets/`, run by Blender without a window. A script can be read, reviewed and changed in a pull request, and
Blender's renderer gives us real baked shading. Ground textures are made the same way as a photo scan, except that the
patch of ground is modelled first.

People are made the way a tailor would. A body is sculpted as a distance field: shapes that melt into one another,
turned into one skin. Clothes are cut from flat pieces and fall onto it in Blender's cloth solver, and what is sewn on
comes last. Folds painted by hand always looked painted. A garment falls for a minute, so the result is kept in
`~/.cache/valley-lift/cloth` until its cut or the body under it changes.

Built files are committed under `assets/built`, so nobody needs Blender to run the game. `npm run assets` rebuilds them,
and fetches the right Blender by itself. It stops at a model whose neighbouring faces look different ways: one of the
two would not be drawn.

Drawing everything with code at run time, as the first version did, limits the detail to what fits in the frame. Asset
packs would not be original.

### Terrain

One 2048×2048 height map covers 8 km at 4 m, made offline by simulating rivers cutting into rock. Noise alone looks like
noise. The same file feeds the collision and the picture, so the skids touch the ground you see. The graphics card draws
it from a texture with a quadtree of detail levels.

### Saves

A save is JSON. Every component and state is its own block with its own version number, so changing one feature cannot
break the rest. Data from a feature that is switched off is kept and written back. So is a thing of a kind that nobody
knows any more, such as a load whose feature is gone: a component says with `needs` which definition it is nothing
without. A job about something that has left the game is forgotten (`knows` in its type). `tests/features.test.ts` takes
every feature out of a game that is under way, and puts it back. Saves go in IndexedDB, because localStorage is small
and blocks the frame while it writes.

### Screens and HUD

HTML gives us sharp text at any size, line breaking for every script, right-to-left layout and screen readers, for free.
Preact is 5 KB, and signals update a number on the HUD without redrawing anything around it. React does the same job
with ten times the weight. Drawing the UI in WebGL would mean rebuilding text layout for each language.

### Text

Every line a player can read is in a feature's `text.ts` with an id, the English, and a note for the translator.
Messages use the ICU format, which translators' tools understand and which handles plurals properly. Ids are types, so a
missing line does not compile. A made-up language with long accented words shows up any text that was hard-coded or does
not fit.

### Sound

A helicopter's sound changes with rotor speed, blade loading, distance and angle. Synthesis follows those directly,
needs no recordings we would have to license, and costs nothing to download. Recorded voices can be added later as
files.

### Tests

- **Vitest** runs the kernel, the flight model, every feature and whole jobs in Node, faster than real time.
- **Playwright** drives a real Chromium. We use it as a library and not as a test runner, because what we want from a
  browser is pictures and measurements more than passes and fails. `npm run browser:play` plays the first job with a
  pretend controller, keyboard or finger and fails if it is not paid. The others take pictures from fixed viewpoints and
  of every screen, record the sound, measure frames, and check that the shaders and the simulation agree about the
  fields.

A frame time is always reported with the name of the graphics driver. Cloud machines have no graphics card, so numbers
from them say how much work a frame is, not how the game will run for a player.

## How it is put together

What a new session cannot easily see from the file names. The details are in comments where the code is.

### The picture

Everything is lit by one sky. `src/view/sky.ts` works out how sunlight scatters through the air and keeps the answer in
small tables: the colour of the sky, the light from each side, and a block of air in front of the camera that holds haze
and mist, with the shade of hills and clouds in it. Every world shader is put together from the same pieces
(`src/view/glsl/common.ts`) and ends in `finish(colour, distance)`, which lays that air over it. So a new thing is in
the right light and the right distance without knowing how.

- **The hour** is in the simulation (`src/features/clock`), and where sun and moon stand follows from it
  (`src/world/heavens.ts`). The picture is told both, every time, and works out the rest a little at a time, so the
  light moves on without a jump (`daylight.ts`, `sky.ts`). Colours in the shaders keep the same range day and night,
  because eyes get used to the dark: `gain` in `daylight.ts` says by how much, and `lamps` how bright a lamp is beside
  that.
- **Hours that race by** (`stage.hurry`): then everything that is spread over many pictures otherwise is done in each
  one.
- **Clouds** are shapes in metres, cut from a block of noise (`clouds.ts`). They drift with the same wind the helicopter
  flies in and throw their shade on the land. Two pictures of the sky take turns: one is shown while the next is drawn a
  few rows at a time. Such a picture holds how much light a cloud catches from the sun, from above and from below.
  Colour comes in when it is shown, so clouds burn at sunset at the right moment, however old the picture is.
- **Lamps** (`lamps.ts`) light what is around them and show as a glow. A model script says where they hang (`m.lamp`),
  or a view hangs one on a part. The twelve that matter most to the eye are used, fewer at lower quality. None costs
  anything by day.
- **A window is a room** (`panes.ts`). The model says how wide and high an opening is, how late somebody is up behind
  it, and whether there is old glass in it, new glass or none. The shader works out for every pixel what one would see
  of a room of its own back there: the daylight that falls in, walls, a ceiling, curtains, lamplight, and in front of
  all that the sky and the hills in the pane. Only Tilda's window has a room that is modelled.
- **What comes off or goes on piece by piece**, such as the boards of eighty windows, is still one mesh. A piece in a
  model script says from which count to which it is there (`during`), and the view hands over the counts (`counts` in
  `solids.build`).
- **A pile of the same thing** is drawn once for all of it, glass included (`copies.ts`).
- **Shadows** come in three maps: the helicopter, the landing site, the neighbourhood. The first is drawn for every
  picture. The others take turns, because what is in them hardly moves. The shade of the hills is worked out once for
  the whole valley (`Land.shade`).
- **The film** (`post.ts`): glare, an eye that gets used to the dark, a film curve, a little grain.
- **Wind and rotor wash** are in the common pieces too, so grass, trees, canvas, water and dust all move in the same
  air.
- **Speed** (`motion.ts`): what rushes past close by is smeared, as film would, and what is far or travels along is not.
  The camera sets how long the film is exposed (`stage.shutter`), and the helicopter says that it travels along
  (`stage.riding`).
- **Nothing hides the machine.** `stage.subject` is what the player looks at, and `inTheWay(p)` in the common pieces
  says how much of something has to give way because it stands in front. Trees do. Anything else tall that is drawn
  should.
- **Rain and fog are one veil** (`veil.ts`): a small picture that says for every direction where the view begins to end,
  how fast, and in what light. Whatever ends in `finish` is laid under it, so nothing has to know about the weather. On
  a dry day it costs nothing.
- **Wet ground** (`wet.ts`) is a coarse map that `wetAt(xz)` reads: how wet, and how hard it rains there now. Roofs over
  open ground keep it dry (`roofOver`).
- **What hangs around the camera**, such as drops of rain and the fog, is placed in `stage.before`. A view's `frame()`
  still knows the camera of the picture before.
- **The lens** (`lens.ts`) gets wet only in the view that is bolted to the machine.
- **Trees** come out of a script (`assets/trees`). Branches are modelled leaf by leaf and photographed, and hung as bent
  cards on trunks and limbs. From every leaf the script then looks out through the crown and notes how open it is to the
  sky and how much of the sun gets there from any side, in four numbers a corner. So a crown is bright at its rim and
  dark inside wherever the sun stands, and no shadow map has to know about leaves. A tree throws its own shadow as a
  picture that faces the sun and stands in its middle, and its leaves ask for shade from in front of that (`before` in
  `forest/view/tree.glsl.ts`). There are three shapes: full, simple, and beyond some hundred metres one of 64 pictures.
  They have to look alike in the game's light, or a tree changes as one flies up to it: `DIMMED` in `grow.py` and `self`
  in the shader of the pictures come from comparing them.
- **Things in several shapes.** `solids.many(…, { range: shapeRange(from, to) })` lets one shape sink into the next with
  the distance, and lets only one of the two throw a shadow.
- **What lies on the grass presses it down** (`stage.land.press`), or blades stick through it.
- **What is drawn after what** is one table (`order.ts`): the nearest solid things first, then the land, then what lets
  light through.
- **Water** mirrors its banks through a small map of how high everything stands (`uTops` in `land.ts`).
- **Everything else that mirrors** (puddles, paint, glass) sees one small blurred picture of the sky (`uEnv`), and
  hills, woods and walls of fog in front of it. How high those reach, whichever way one looks, is measured around the
  eye while one flies (`skyline.ts`).
- **What stands far away** stands on the ground as it is drawn there, in large triangles (`landDrawn` in the common
  pieces).
- **Smoke, dust, spray, sparks, flames and splashes** are one list of flat puffs that shade each other (`puffs.ts`),
  sorted once and drawn in one go. `speck` picks the shape.
- **A wreck is the same model, bent**: `solid.ts` dents the hull and folds the tail in the shader (`uKink`, `uFold`),
  the blades change places with stumps, and what flew off is in `assets/places/wreck.py`.
- **`stage.drawing = false`** lets the game run ahead without drawing. The tools use it to get to minute three quickly.
- **`quality.ts`** is the one table that trades looks for speed. `governor.ts` measures frames while you play and draws
  fewer pixels when they take too long. What costs how much, and how to find out, is in `frame-time.md`.
- **What is worth drawing** is chosen in `stage.choose`, just before the picture and with its own camera
  (`stage.sight`).
- **Grass and flowers** stand on a bed: a small picture around the eye that knows for every spot how high the ground is
  and what grows there (`src/features/grass/view/bed.ts`). Each tuft is worked out from it, and nothing is stored.

### The land

`assets/terrain/build.ts` makes four files: height, what covers the ground, its colour, and how far it is to a road.
`src/world` reads them, for the simulation and for the picture.

- **Fields, hedges and trees are not stored.** They follow from the position alone (`plots.ts`, `scatter.ts`), worked
  out the same way every time. Fields are worked out twice, in TypeScript and in the shader, and `npm run browser:agree`
  compares the two. So a border is sharp from any height, and what you see is what you land on. What is left to chance
  in them is drawn once, into three tiny pictures the shader reads (`plotMaps`).
- **Wild flowers** (`drifts.ts`) grow in swathes around a settlement. The same sum places the stalks close by and
  colours the meadow far off.
- **A place** is a folder with a `site.json`: where it is, what it flattens, its paths and roads, which flower grows
  there. The generator reads all of them, so a new place is a new folder and a rebuilt map.
- **What stands in a place** is in its `layout.json`, read by the Blender script that models it and by the simulation
  that makes it solid. A wall cannot be in one and not in the other.
- **What people have put on their land** follows from the fields in the same way: walls, fences, barns, hay, boulders
  (`farm.ts`), and a telegraph line along the road (`line.ts`). Near the front more of it is down (`front.ts`). A place
  adds its own under `farm` and `line` in its `site.json`. About 15,000 things, worked out in a fifth of a second.
- **Only what is near is solid.** Walls and barns become bodies in the physics when a helicopter comes close and go again
  when it leaves (`STANDING` in `ground/api.ts`). Hay is not a body: it slows you and is gone, and that is remembered.
  Wires are lines that a helicopter's parts are tested against, and broken ones are remembered too. So is what somebody has
  mended. A feature can hang up a wire of its own that is flown into like the rest (`STRANDS` in `telegraph/api.ts`), or a
  rope that moves, since it is asked at every tick.

### The weather

It follows from the hour and the game's seed, so little of it is saved, and tests can ask about the day after tomorrow.

- **Wind** (`weather`): up the valley by day, down it at night, and one of its own above the hills. Other features
  change it where they are: an entry in `AIR` moves the air at a spot, one in `HAZE` takes the view. `sightAt` says how
  far one sees there, `sightBetween` whether two see each other. That is what the guard on the bridge and Dagny go by.
- **Showers** (`showers`) are planned a day at a time. Each is born, moves with the wind, pushes the air outward before
  it and dies. A job can order its own with `letRain`, by a name, and have it wait until somebody sets off (`waits`).
  `staysDry` asks whether a place will do without rain for so many hours.
- **Fog** (`fog`) lies as deep over the river as the night was damp, and a rotor opens it.
- **How rain and fog lie** is in `src/world/weather.ts`, once in TypeScript and once in GLSL, like the fields. What you
  see is what the simulation flies through, and `npm run browser:agree` compares the two.
- **A place that cannot be seen can be heard** (`earshot`): an entry in `CALLERS` says who strikes what, and where.

### People, talk and jobs

- **People** (`people`) live somewhere, walk round what is in the way, climb aboard, weigh something and get out. Views
  draw them, and nothing else about them is visual. At night they go in by a real door and to bed (`doors` and `beds` in
  `layout.json`), their window goes dark, and a helicopter wakes them: they come out with a lantern.
- **Somebody in the door** (`crew`) sits on its sill instead of on a seat (`watch` in `aboard`), and looks down with the same
  eyes as the landing aid: `aimOf` in `places/api.ts` says what the helicopter, its load or one skid is over, and how high.
  What he calls out (`crew:call`) is no remark. It has to be short, at once, and gone.
- **What people say** is data: `remark(id, { on, who, when })`. When several fit, the one that knows the most about the
  moment is said. That is how the game gets wordy without a tree of dialogue. A remark can be a question.
- **What belongs together on the radio stays together.** An answer comes right after its question, whatever else waits.
  A feature can ask somebody, or everybody, to be silent for a while (`SILENCES` in `talk/api.ts`).
- **The net** (`net`) is who has a radio. Only places on it can call, and calls are where work comes from.
- **Damage** goes through one door: `hurt` in `flight/api.ts`, whatever did it. The machine then shakes, sways, rattles
  and smokes by how much of it is left. Where a place `mends`, that person comes over with a hammer while the engine is
  off, and an airframe says where its panels are and where to stand to reach them.
- **What there is to see** at a parked helicopter is a registry too (`SIGHTS` in `camera/api.ts`): loading, mending and
  climbing in each say where they happen, and the camera goes round to that side. If the entry says from where to look,
  it walks up, and looks up if that somebody is on a ladder (`up`). What happens only once goes first (`rare`), and what
  is always there comes last (`idle`). Trees give way around whatever it looks at, and the sharpest shadows go there
  (`stage.sharp`). Something more than 14 m off that does not say so is watched over the machine from its other side. A
  picture composed for a moment when nobody flies is an entry in `SHOTS`.
- **People work.** Whoever a feature has engaged (`engage`) goes where it sends them (`walkTo`), round walls, hay and
  the helicopter (`ROUND`, `hullOf`), with something in their arms or over a shoulder (`holds`), and does things there
  (`push`, `hammer`, `works`, `climbs`, `rests`). What their hands and feet do is drawn and heard without that feature
  doing anything for it. The rest live on by themselves: to bed, out of the rain, out to look at you, and between that
  whatever an errand asks of them (`ERRANDS`): to the oven at half past five, into the line at the hatch. Nobody is engaged
  for an errand, so everything else goes before it. What they do there is up to the feature that sent them: it looks who has
  arrived and gives them something to hold, to look at or to say (`lamps/round.ts`, `lamps/square.ts`). An errand that is only
  a habit is `idle` and gives way to any other, and whoever has glass in their arms `shields` it from a rotor with their back.
  What people say to one another is heard as a murmur, each at their own pitch (`chats`, `voice`).
- **Somebody on a deck** (`deck`, `people/deck.ts`) stands, walks and works in the axes of whatever carries them: they go up
  and down with it, lean with it, and are saved with it. `climbOn` and `climbOff` take them there from the ground and back.
- **Rooms** are few. Somebody who goes through a door is gone (`indoors`), unless the room has a hatch one can look in by
  (`seen` in `layout.json`). Then they are drawn in there, in the dark of the room, and a helicopter does not frighten them
  (`housed`).
- **What a town has** (`stock`) is kilos of this and that. What arrives goes in, what is used goes out, and what is left shows:
  Sorrel's bakery burns, smokes, sells and has a line before it as long as there is flour (`bakery`). With lamp oil its street
  lamps are lit one by one at dusk, people stand talking by the well, and most of the windows are bright (`lamps`). Without, the
  town sits in the one kitchen that has a light.
- **Somebody with a working day of their own** is a feature too. `src/features/lineside` is the one to read. The state says
  what he is at and since when, `work.ts` finds what comes next from what is still to be done, and `moves.ts` moves him in
  between. So a saved game goes on in the middle of a step, and hours that go by at once (`hours.ts`) are worked off by
  the same list, only without the walking.
- **Landing without a pad** is an entry in `LANDINGS` (`places/api.ts`): a spot in the axes of a place nearby, or wherever
  the entry says it is by now, when it counts, what marks it, who shows the way with a light, and what the rotor must not
  blow on. The landing aid shows all of that, and every wire nearby that somebody has put into `OVERHEAD`.
- **A load can be hooked on without landing** (`rig`). Somebody stands under the helicopter with the ring of the load on a
  pole, follows the hook for a step or two, says what they want (`rig:wants`), and runs once it is on. The entry in `LANDINGS`
  says how high to be (`hover`). Who would rather not lands beside it, and they crawl under.
- **When hours go by at once** (`clock:pass`, as when somebody rests), `clock:passed` says how many. Whoever would have done
  something meanwhile does it then: mending is finished and paid for, fuel is pumped, people are where they would be.
- **A job** is an entry in `JOB_TYPES`. Haulage (`haul`) is one of them and is itself data: crates, passengers, from where
  to where, what is said when. The first job is one such entry, in `src/features/emil/sim.ts`. An
  `urgent` one comes before whatever is open and puts it aside. If it is the hour until which it can wait, only what can wait
  longer is put aside, and `presses` says the same for any other kind of job. `ends` lets a job go on after the unloading, as when
  somebody still has to knock on a door. `goal` says in the job's own words what to do next, and where to if that is not the
  place it goes to: `heavy` sends an overladen machine out over the meadow first. `terms` and `extras` say what is paid
  beside the fee.
- **What is open slops** (`cargo/slop.ts`). An entry in `OPEN` says how wide and deep it is and how much of it there is. It
  swings like a pendulum as long as it is wide, driven by the pull one would feel in the cabin, and what stands above the
  rim goes over it. A helicopter leans into its turns, so what is flown clean stays in: quick rolls, sliding and hard
  landings cost. Paid by the piece (`pieces` in `HAULS`), that is a job.
- **What is brittle breaks piece by piece** (`cargo/brittle.ts`). An entry in `BRITTLE` says how many a crate holds and
  where each stands. What the floor does beyond what they bear counts squared, over time, and every piece has its own
  luck. A helicopter shakes most between hovering and flying, so whoever creeps along breaks more than whoever gets
  through it. Broken ones stay in the crate, and people take out the others one by one (`takeOne`).
- **What hangs on the line** is an entry in `LOADS` (`hook/api.ts`): how heavy, where the ring is, what it stands on, and which
  parts of its model move or come and go (`look`). With a `hull` it is a boat (`hook/hull.ts`): water bears it, pushes it,
  comes in over the rim and runs to its low end. `slung` and `Afloat` say how it is doing.
  What is `alive` is not broken by a knock, and `keeps` says where the hook may not be opened, and why: nobody drops a cow.
  How she takes it that she hangs there is in `cows/temper.ts`.
- **A job with work of its own** is a feature that adds such an entry and runs its people itself. `src/features/hay` is the
  one to read: a landing in a field, four people who share fifty hats among fifty-one haycocks, and rain that sets out
  when you do.
- **What you brought can be somebody's work for days.** In `src/features/glass` two people take the boards off, window
  by window, carry one pane at a time across the square and put it in. They do it as errands, so bread, rain, a
  helicopter overhead and the night still come first, and one can leave at any time. Where they were put down, the
  crates stay until the last pane is out (`kept`).
- **Somewhere in there.** A target with `about` is a circle, so many metres wide, and no place. The chart draws it in pencil, the
  compass drops its mark inside it, and the autopilot flies rings in it. `src/features/mushrooms` is the one to read.

### The sound

Loops for the rotor, the engine and the wind are computed when the game loads (`src/audio`), then sped up, filtered and
mixed from what the flight model says: rotor speed, load on the blades, how close it is to its own wake, distance,
direction. Voices are not recorded. A murmur with the right length and rhythm stands in for them, in any language.

The land is in the sound too. Rock and walls throw the blades' beat back from the side they are on (`mix.walls`), the
ground does it as you come down (`mix.bounce`), and trees, poles and pillars rush past the ear (`Rush`).
