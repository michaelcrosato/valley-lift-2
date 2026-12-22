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

| Option                      | For                                                                                | Against                                                                                                              |
| --------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **three.js, WebGLRenderer** | Runs everywhere, lowest CPU cost, most examples, small                             | New effects now go to the WebGPU renderer only                                                                       |
| three.js, WebGPURenderer    | The project's future, compute shaders                                              | About twice the CPU per draw today, no WebGPU on Linux or on older phones by default, and we cannot test it (below) |
| Babylon.js 9                | A full engine: physics plugin, inspector, frame graph, strong backwards compatibility | Bigger. We need custom terrain, sky, vegetation and rotor shaders either way, so much of what it adds goes unused |
| PlayCanvas 2                | Fast, good WebGPU support                                                          | Built around its hosted editor                                                                                       |
| Godot 4 web export          | A real editor                                                                      | Web builds get only its simplest renderer, and start with a large WebAssembly download                               |
| Unity 6 web                 | Mature tools                                                                       | Closed, needs a licence and an editor that cloud sessions cannot run, large builds                                   |
| Bevy (Rust)                 | Excellent ECS, fast                                                                | Slow to compile, few tools, API still changes every release                                                          |

The deciding point was rule 3. On the cloud machines this repo is developed on there is no graphics card. WebGL 2 runs
there in software and draws correctly. WebGPU's software adapter lost its device on a simple test scene, so a WebGPU
build would ship unseen.

Measured on 22 December 2026, 4 CPU cores, no graphics card, 1280×720, 8,000 trees, 600 boxes, one shadow map:

| Renderer                                | CPU time to submit | Whole frame |
| --------------------------------------- | ------------------ | ----------- |
| `WebGLRenderer`                         | 4.9 ms             | 132 ms      |
| `WebGPURenderer`, WebGL fallback        | 6.9 ms             | 140 ms      |
| `WebGPURenderer`, WebGPU                | device lost        | none        |

Because three.js is dropping its own WebGL effects, we own ours: sky, haze, shadows, bloom and tone mapping live in
`src/view`. That also means upgrades cannot take them away.

**Look again when** we need compute shaders (tens of thousands of moving things, or culling on the graphics card), or
when WebGPU can be tested in our cloud sessions. The move would touch `src/view` and each feature's `view.ts`, and nothing
else.

### Language: TypeScript

Plain JavaScript with JSDoc types saves a build step we need anyway. Rust or AssemblyScript would be faster in the inner
loops, but the loops that matter already run in Rapier's WebAssembly or on the graphics card. TypeScript is what three.js,
Rapier and Preact are typed for, and strict types are the cheapest way for a new session to learn what a function
expects.

We are on 6.0 and not 7, because `typescript-eslint` does not support 7 yet, and its type-aware rules are worth more to us
than a faster compiler. Files use only syntax that can be erased, so Node runs our tools directly with no build.

### Physics: Rapier, with our own helicopter

Rapier has what a valley needs: height fields, moving bodies, joints for sling loads, ray casts. It runs the same in Node
and the browser. Jolt is a fine engine with an awkward API from JavaScript. Havok is tied to Babylon in practice.
cannon-es has had no release since 2022.

No physics engine knows how a rotor works, so that part is ours: `src/features/flight`. It computes forces from rotor
theory and hands them to Rapier, which moves the body and resolves what it hits. The skids are springs, not rigid shapes,
because a landing needs to feel like weight settling. See [flight-model.md](flight-model.md).

### Simulation: a small kernel of our own

The outfit side of the game is a colony sim: people with moods, histories and grudges. That is nested, wordy data that has
to be saved, upgraded and inspected.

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

```
src/features/cargo/
  api.ts      what other features may import: component types, helpers, event names
  sim.ts      what happens. No browser. Default export: defineSim({ id, systems, on, commands, ... })
  view.ts     what it looks like. Default export: defineView({ id, create })
  ui.tsx      what it puts on screen, into named slots. Default export: defineUi({ id, slots })
  text.ts     its English text, with notes for translators
  *.test.ts
```

Only the files a feature needs. They are found by name, so there is no list to edit. ESLint stops a feature from reaching
into another one's insides, and stops `sim.ts` from importing anything visual. A test switches each optional feature off
in turn and checks that the rest still runs.

### Art: Blender scripts

All art has to be original, and cloud sessions cannot use a mouse in an editor. So models and textures are Python scripts
in `assets/`, run by Blender without a window. A script can be read, reviewed and changed in a pull request, and
Blender's renderer gives us real baked shading. Ground textures are made the same way as a photo scan, except that the
patch of ground is modelled first.

Built files are committed under `assets/built`, so nobody needs Blender to run the game. `npm run assets` rebuilds them,
and fetches the right Blender by itself.

Drawing everything with code at run time, as the first version did, limits the detail to what fits in the frame.
Asset packs would not be original.

### Terrain

One 2048×2048 height map covers 8 km at 4 m, made offline by simulating rivers cutting into rock. Noise alone looks like
noise. The same file feeds the collision and the picture, so the skids touch the ground you see. The graphics card draws
it from a texture with a quadtree of detail levels.

### Saves

A save is JSON. Every component and state is its own block with its own version number, so changing one feature cannot
break the rest. Data from a feature that is switched off is kept and written back. Saves go in IndexedDB, because
localStorage is small and blocks the frame while it writes.

### Screens and HUD

HTML gives us sharp text at any size, line breaking for every script, right-to-left layout and screen readers, for free.
Preact is 5 KB, and signals update a number on the HUD without redrawing anything around it. React does the same job with
ten times the weight. Drawing the UI in WebGL would mean rebuilding text layout for each language.

### Text

Every line a player can read is in a feature's `text.ts` with an id, the English, and a note for the translator. Messages
use the ICU format, which translators' tools understand and which handles plurals properly. Ids are types, so a missing
line does not compile. A made-up language with long accented words shows up any text that was hard-coded or does not fit.

### Sound

A helicopter's sound changes with rotor speed, blade loading, distance and angle. Synthesis follows those directly, needs
no recordings we would have to license, and costs nothing to download. Recorded voices can be added later as files.

### Tests

- **Vitest** runs the kernel, the flight model and whole jobs in Node, faster than real time.
- **Playwright** drives a real Chromium for a smoke test, a full job, screenshots from fixed viewpoints, and frame times.

A frame time is always reported with the name of the graphics driver. Cloud machines have no graphics card, so numbers
from them say how much work a frame is, not how the game will run for a player.
