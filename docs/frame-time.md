# What the picture costs

High quality at 1280×720 is meant to hold 60 frames a second on an ordinary laptop's graphics chip: 16.7 ms a picture.
Nobody has measured that on a real one yet. Until somebody does, this page holds estimates, how to make them, and what
was learned on the way.

## Estimates, 25 December 2026

From `npm run browser:chips`, which compiles our shaders with the open-source driver for each chip and multiplies by the
pixels and corners of the real game. Not measured. It takes every branch as taken, except that rain and fog are only
counted when there is some, so it is mostly too high, and it knows nothing about waiting for memory.

Milliseconds a picture at 1280×720, Iris Xe and after the stroke UHD 620:

|                         | Dry day    | Rain       | Fog        | Night      | Rain at night |
| ----------------------- | ---------- | ---------- | ---------- | ---------- | ------------- |
| High, camp              | 5.6 / 22.2 | 6.3 / 24.6 | 6.2 / 24.3 | 6.8 / 27.1 | 8.4 / 33.6    |
| High, cruising          | 4.8 / 18.8 | 5.3 / 21.0 | 5.1 / 20.1 | 5.8 / 22.9 | 6.7 / 26.6    |
| High, low over a river  | 5.4 / 21.0 | 5.9 / 22.9 | 5.7 / 22.0 | 8.6 / 33.6 | 9.1 / 35.5    |
| High, Sorrel            | 5.9 / 23.4 | 6.7 / 26.4 | 6.3 / 24.7 | 6.9 / 27.3 | 8.9 / 34.2    |
| High, low beside a wood | 6.4 / 24.9 | 7.1 / 27.7 | 6.8 / 26.4 | 6.4 / 24.9 | 7.1 / 27.5    |
| Medium, camp            | 5.1 / 20.2 | 5.7 / 22.5 | 5.6 / 22.0 | 6.2 / 24.5 |               |
| Medium, cruising        | 4.3 / 16.8 | 4.8 / 18.8 | 4.6 / 18.1 | 5.0 / 19.9 |               |
| Medium, low over river  | 4.4 / 17.0 | 4.8 / 18.6 | 4.6 / 17.9 | 6.9 / 27.1 |               |

The trees of 26 December have more leaves and know how much sun gets through a crown. On a dry day that adds 0.1 / 0.3 ms at
the camp and in Sorrel, 0.6 / 2.3 beside a wood and low over a river. The table does not have it yet.

Before trees, grass and ground were taken apart on 23 December, high came to 12 to 14 ms on the Iris Xe and 48 to 56 on the
UHD 620. The sky that can change took 0.2 to 0.4 ms of that back. On a dry day the weather costs nothing.

The figures for the night are the most it can be: every pixel is taken to be lit by all of the eight to ten lamps there
are. Counted in the same views, a pixel at the camp is in reach of 0.9 of them on average, and elsewhere of next to none.
The others are out after one question (`lampAt`), so the night should cost hardly more than the day.

With its street lamps lit Sorrel has eleven lamps in the picture (1 January 2027, high, a quarter past seven in the evening):
7.7 / 30.6 ms on a dry evening and 9.3 / 37.1 on wet ground after a shower. That too is the most it can be.

Windows with a room behind them (2 January 2027) add nothing one could tell from the estimate: Sorrel stays at 6.2 / 24.2 ms
by day and 9.2 / 36.9 on a wet evening, with seventy of them newly glazed. The camp gains 0.1 / 0.5 from what stands at the
tower's base.

While hours race by, as when somebody rests, clouds and hills are drawn anew all the time. That comes to about 5 ms more on
an Iris Xe, for a few seconds. Reckoned by hand from the same figures.

The UHD 620 is a common chip from 2017. The game picks medium for Intel chips by itself and draws fewer pixels when
pictures take too long.

Dearest at the camp, high, Iris Xe: ground 1.8 ms, film 1.1, distant trees 0.8, smoke and dust 0.3, grass 0.2. Close to a
wood: the nearest trees 2.3, middle ones 1.5.

Measured on a cloud machine, 4 cores and **no graphics card**: a picture of the camp took 5.7 s before and 2.8 s now. That
says how much less work it is, and nothing about a player's machine.

## How to find out more

1. A player can: Options, Show frame rate. One line with frames a second, the graphics card's own time and its name.
2. `npm run browser:chips -- --only camp --quality high` lists every material with its steps and reads. The shaders and
   what the driver said stay in `out/chips`. `--hour 22`, `--rain 0.9`, `--fog 40` and `--load` as for the pictures.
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
- **What may be switched off is switched off by one number for the whole picture**, such as `uVeils` for rain and fog. A
  branch on such a number costs next to nothing, and what is behind it nothing at all.
- **What lies in the air is worked out once for three by three pixels.** Rain and fog are a small picture (`veil.ts`), and
  everything reads it where it stands.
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
