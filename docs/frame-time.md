# What the picture costs

High quality at 1280×720 is meant to hold 60 frames a second on an ordinary laptop's graphics chip: 16.7 ms a picture.
Nobody has measured that on a real one yet. Until somebody does, this page holds estimates, how to make them, and what
was learned on the way.

## Estimates, 23 December 2026

From `npm run browser:chips`, which compiles our shaders with the open-source driver for each chip and multiplies by the
pixels and corners of the real game. Not measured. It takes every branch as taken, so it is mostly too high, and it knows
nothing about waiting for memory.

| 1280×720                | Iris Xe, before | now    | UHD 620, before | now     |
| ----------------------- | --------------- | ------ | --------------- | ------- |
| High, camp              | 13.7 ms         | 5.4 ms | 52.8 ms         | 21.4 ms |
| High, cruising          | 12.3 ms         | 4.4 ms | 47.6 ms         | 17.5 ms |
| High, low over a river  | 14.4 ms         | 5.1 ms | 55.6 ms         | 19.6 ms |
| High, Sorrel            | 12.4 ms         | 5.6 ms | 47.9 ms         | 22.3 ms |
| High, low beside a wood | 14.2 ms         | 6.1 ms | 54.7 ms         | 23.9 ms |
| Medium, camp            |                 | 4.9 ms |                 | 19.3 ms |
| Medium, cruising        |                 | 3.9 ms |                 | 15.5 ms |

The UHD 620 is a common chip from 2017. The game picks medium for Intel chips by itself and draws fewer pixels when
pictures take too long.

Dearest at the camp, high, Iris Xe: ground 1.9 ms, film 1.1, distant trees 0.7, smoke and dust 0.3, grass 0.2. Close to a
wood: the nearest trees 2.0, middle ones 1.1.

Measured on a cloud machine, 4 cores and **no graphics card**: a picture of the camp took 5.7 s before and 2.8 s now. That
says how much less work it is, and nothing about a player's machine.

## How to find out more

1. A player can: Options, Show frame rate. One line with frames a second, the graphics card's own time and its name.
2. `npm run browser:chips -- --only camp --quality high` lists every material with its steps and reads. The shaders and
   what the driver said stay in `out/chips`.
3. `npm run browser:perf -- --parts` measures how long every material takes here. For comparing before and after.
4. `npm run browser:shots` before and after, then `npm run browser:compare -- before after` puts the pictures next to each
   other with what differs. Something got cheaper only if it still looks the same.

## What was learned

- **Pixels cost, not triangles.** A laptop chip draws a million triangles easily. Our shaders per pixel are long.
- **One look at a texture weighs about as much as 24 steps of sums.** The two go on at the same time, so only the larger
  counts. The ground had 90 looks and now has 59.
- **What a corner can work out, a pixel need not.** Trees beyond 28 m and all grass get their light at their corners.
- **Work things out once.** Grass asks the ground what grows where from a small picture that is only drawn again when the
  eye moves on (`grass/view/bed.ts`). The chance in the layout of the fields is drawn into three tiny pictures at the
  start (`plotMaps`). The average colour of each ground is known, not looked up.
- **Draw the nearest first.** `stage.ts` sorts by shader and then by distance, and the forest sorts its trees. What is
  hidden behind them costs nothing then.
- **Fit the outline.** Most of a square picture of a tree is empty, and every empty pixel still costs. The far trees have
  outlines with eight corners (`assets/trees/outline.ts`).
- **Choose with this picture's camera.** Whatever picks what is in sight belongs in `stage.choose`, not in `frame()`. There
  it would still know the camera of the picture before.
- **A hitch is worse than a slow picture.** The shadows of the clouds were drawn all at once every two or three minutes. Now
  it takes 64 pictures. Anything large that is drawn now and then should be spread like that.
- **On Intel chips**, picking from a list by a number that was worked out costs a look into memory each time, and a shader
  with too many numbers in the air runs 8 pixels at a time instead of 16. A loop that the driver does not unroll is
  counted once by the estimate. Those are marked, and the clouds are the ones that matter: about 44 rounds a pixel, so
  about half a millisecond a picture on an Iris Xe.

## What could still be saved

The film (its smear costs only while something is smeared, the estimate has it everywhere) · the sky could first look
roughly where there are clouds at all · the ground at medium looks as closely as at high · memory: the ground takes about
112 MB and the distant trees about 140 MB at high, and could stay compressed on the card.
