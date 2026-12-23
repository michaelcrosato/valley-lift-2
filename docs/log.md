# Progress log

Newest first. A few lines per working day: what changed, what was checked and how, what is still open. Details are in the
commits.

## 23 December 2026

- **The first slice is complete.** "A radio for Sorrel": Emil Wick walked four days to ask for a radio for a silent town.
  Load it, fly him there through the gorge, answer the Front at Six Arch or do not, land on the town's bed sheets, and
  hear the next voice on the net. It replaces a stand-in job that had borrowed its idea from the first version of the
  game.
- People have bodies in the simulation. They walk round tents and tails, push the hand cart, climb aboard, weigh
  something, wave, and run from under a rotor. What they say comes from remarks any feature can add (`talk`).
- A pass over how everything looks, judged from pictures before and after. Clouds with shapes that drift and throw
  shadows. Rough pasture, and fields with their own crops, borders and tracks. Eight kinds of trees and bushes, hedges,
  poplars along the road. The gorge, the river and the town again up close. Shade that is not violet.
- The camera keeps the whole helicopter in view and clear of the captions. The picture steps aside for a job's paper. The
  buttons on that paper could not be reached on a phone: found by the pictures of the screens, fixed.
- Options has "Show frame rate": frames a second, the graphics card's own time, how sharp the picture is and the name of
  the driver, in one line. Nobody has measured this on a real graphics card yet, and now a player can.
- Small phones (down to 568×320): the radio lies low between the thumbs instead of over the dials, menus are a little
  smaller, and Back stays in view while a long one scrolls. Upright phones and narrow windows, such as a page beside a
  chat, have a layout of their own. Before, words were squeezed into a column a few letters wide.
- `browser:screens` fails if a button is off the screen or under something. It found two that nobody could press.
- `npm run page` makes the build the owner plays on a private page. It was tried in a sandboxed frame with a strict
  content policy, which is how such pages run.
- Checked: the unit tests, the whole job in a browser with a pretend controller, keyboard and touch in the production
  build, every screen in nine sizes and in the test language.
- Not checked: a real graphics card, controller or phone. Nobody has listened to the sound.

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
