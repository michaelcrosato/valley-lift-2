# Progress log

Newest first. A few lines per working day: what changed, what was checked and how, what is still open. Details are in the
commits.

## 23 December 2026

- People have bodies in the simulation. They walk round tents and tails, push the hand cart, climb aboard, weigh
  something, and run from under a rotor. Checked with 7 tests and in pictures of the loading at the camp.
- Wrote `CLAUDE.md`, `design.md`, this log and the roadmap.
- Working on: the new first job, "A radio for Sorrel". It replaces a stand-in job (`src/features/supply`) that borrowed
  its idea from the first version of the game.

## 22 December 2026

- Chose the tools and wrote down why. Built the kernel, the valley, the renderer, the Heron, the flight model, controls
  for pad, keys and touch, the HUD and menus, saves, sound, the camp, the town of Sorrel, the broken viaduct, and GitHub
  checks.
- The whole stand-in job is played by an autopilot in Node on every test run, and in a real browser on GitHub.
- Frame times were measured only without a graphics card, so they say how much work a frame is and nothing about how fast
  the game runs for a player. At 1280×720 on high: camp 3.3 s, river 4.0 s, about 1.7 to 2.0 million triangles and 100 to
  180 draws, 4 to 10 ms of script.
- Never tried so far: a real graphics card, a real controller, a real phone. The sound was recorded and measured, but
  nobody has listened to it.
