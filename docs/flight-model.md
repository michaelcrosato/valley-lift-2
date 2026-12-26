# How the helicopter flies

The code is in `src/features/flight/sim`, the Heron's numbers are in `src/features/heron/numbers.ts`, and the tests that
hold the feel in place are in `tests/flight.test.ts`. `node tests/support/figures.ts` measures everything on this page.

The rule: **the help only ever moves the levers.** Everything else is weight, air and the ground. So a heavy load, wind,
a hot descent or a soft field matter in every mode, and a new helicopter is a new set of numbers, not new code.

## What pushes on it

| Part       | File       | What it does                                                                                                                                                                                                                                   |
| ---------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Main rotor | `rotor.ts` | Momentum theory for the air it moves, blade element theory for the push it gets, a disc that flaps and lags behind the stick. Ground cushion, translational lift, blade stall and sinking into its own downwash come out of this by themselves |
| Tail rotor | `sim.ts`   | Pushes sideways to hold the nose against the engine's torque, and costs power                                                                                                                                                                  |
| Body, fins | `sim.ts`   | Drag from three sides, a fin that steadies the nose, a stabiliser that lifts the tail at speed                                                                                                                                                 |
| Skids      | `skids.ts` | Six springs with grip, so weight settles onto them. A point is held where it touched until it is pushed harder than friction can resist                                                                                                        |
| Engine     | `sim.ts`   | Keeps the rotor at speed up to what the gearbox carries, burns fuel for what it gives                                                                                                                                                          |
| Loads      | `api.ts`   | `carry(craft, name, kg, z)`: weight, and where it sits. It moves the balance and the inertia                                                                                                                                                   |
| Hard parts | Rapier     | Whatever is not a skid: the hull, the tail, trees, walls, the bridge                                                                                                                                                                           |

Rapier moves the body 120 times a second. The rotor equations follow J. G. Leishman, _Principles of Helicopter
Aerodynamics_; the ground cushion is Cheeseman and Bennett's.

## The Heron

An invented 1971 machine that weighs and lifts what a real light utility helicopter of its day did.

|              |                                                                  |
| ------------ | ---------------------------------------------------------------- |
| Weight       | 2,350 kg empty, 90 kg of pilot, 620 kg of fuel, 4,200 kg at most |
| Rotor        | four blades, 13.8 m across, 300 turns a minute                   |
| Gearbox      | 820 kW, which reads as 100% on the dial                          |
| Engine start | 11 seconds                                                       |

Measured by the tests and the autopilot, full help, standard day, valley floor:

|                                        | light, 2,840 kg | first job, 3,500 kg | full, 4,200 kg  |
| -------------------------------------- | --------------- | ------------------- | --------------- |
| Power to hover                         | 64%             | 77%                 | 92%             |
| Power to hover with the skids at 0.8 m | 58%             | 69%                 | 81%             |
| Air blown down                         | 8.9 m/s         | 9.9 m/s             | 10.8 m/s        |
| Climb with the control right up        | 7.3 m/s at 77%  | 7.4 m/s at 93%      | 2.8 m/s at 101% |
| Top speed                              | 119 knots       | 102 to 112 knots    | 102 knots       |

That is why the difference between a light and a full Heron is felt first in the climb: there is no power left for it.

## The three kinds of help

- **Full** (the default). The stick sets how far it leans. Let go and it brakes, stops and hovers over the spot, in
  wind too. The climb control sets how fast it climbs; let go and it holds its height. Going down, it slows by itself
  before the ground and will not sink into its own downwash. It never leans further than the engine can hold up, so
  full forward is always safe. Trees, rock and water are not its business.
- **Light**. The same stick, and nothing stops it, holds its height or slows it before the ground.
- **Raw**. The stick tilts the rotor and the climb control moves the lever.

What the stick does at 3,500 kg with full help, in m/s after 3, 12 and 40 seconds. A light touch is a walking pace, for
lining up with a pad. More than a quarter of the way is flying somewhere.

| Stick | 3 s  | 12 s | 40 s |
| ----- | ---- | ---- | ---- |
| 0.1   | 0.9  | 1.1  | 1.1  |
| 0.2   | 2.0  | 3.4  | 3.5  |
| 0.25  | 2.5  | 7.1  | 17.5 |
| 0.3   | 3.1  | 12   | 34   |
| 0.5   | 5.2  | 22   | 56   |
| 1     | 10.8 | 40   | 58   |

Let go at 58 knots and it stands still after 14 seconds and 230 metres, 0.6 m higher than before.

## What a pilot feels through the help

A co-pilot who cancels everything at once leaves nothing to feel. So the help finds out about the air about a second late
(`FEELS` in `assist.ts`), and about the pull of the engine a fifth of a second late (`TURNS`). Nobody has to correct any
of this. It is there to be felt:

- **The ground cushion.** Straight down from 20 m with the control held down: 4.3 m/s, slower from 5 m on, a moment of
  floating over the last half metre, and the skids touch at about 0.4 m/s.
- **The surge as it leaves the hover.** Around 38 knots it rises by 0.7 m and comes back.
- **The nose** swings 1.0° when you pull up, 1.4° when you let it down, 2.4° as the skids leave the ground.
- **Weight.** The climb control moves it after 0.05 s. It takes 3.1 s to reach most of its climb, and 1.1 s to sink.
- **The wind.** Hands off, it drifts and leans as in this table, and comes back by itself.

| Hands off                | Strays, at most | Rolls between   |
| ------------------------ | --------------- | --------------- |
| Open field, wind 4 m/s   | 0.4 m           | −3.7° and −2.2° |
| In the gorge, wind 9 m/s | 0.6 m           | −6.4° and 0.3°  |
| Across the wind in there | 2.1 m           | −10.5° and 5.6° |
| Close to the rock        | 1.2 m           |                 |
| A shower passes overhead | 0.9 m           | −4.7° and 0.4°  |

`craft.read` tells the picture, the sound and the controller what is going on: `shake`, `bump` and `sway` (rough air, up
and down and to the side), `wash` and `blow` (how hard the rotor blows on the ground), `vortex`, `stall`.

## What can go wrong

- **Sinking into its own downwash.** Straight down at more than about 5 m/s with little forward speed. The craft shakes,
  drops faster and pulling up makes it worse. The way out is forward. Full help stays clear of it; light help reaches
  6.7 m/s and is deep in it.
- **Engine out.** Lower the lever and the falling air keeps the blades turning: about 13.5 m/s down at 42 knots. A flare
  at about 32 m gets every weight down in one piece. Much earlier or later does not.
- **A hard landing.** Below 3 m/s the ground forgives it. From there to 6.2 m/s it breaks something, and above that it
  breaks everything, as does landing at more than 14 m/s across the ground. Full help held right down is soft up to about
  4,350 kg. Heavier than that there is little power left to stop with, as the next chapter says.
- **Wires.** With the nose at 40 knots, about half of the helicopter; with the skids a third; with the blades four fifths.
  At a walking pace they only push back.
- **Wind.** It comes from `src/features/weather` and pushes on everything, less near the ground. Land steers it
  (`channel.ts`): between two walls it turns to run along them and blows about twice as hard. Beside rock it is rough. By
  day it goes up the valley, so the gorge pushes you on the way out and holds you back on the way home. About seven in the
  evening it stands still, and at night it runs back down.
- **Showers.** Air comes down in them and runs out over the ground. In an open field the wind goes from 3 to 9 m/s within
  half a minute and stays up for a minute, and in the rain itself the air sinks at about 1 m/s.
- **Fog.** The machine flies in it as it does anywhere. The pilot does not: one sees about 140 m, and the landing aid shows
  up 75 m from a pad, as it always does. Further out one goes by ear. A rotor that hangs just over the fog opens a hole in
  it in about a quarter of a minute.

## With more aboard than the book allows

At 4,200 kg the book ends. The machine does not, but it cannot do everything any more, and the help cannot either: it
never asks the gearbox for more than it carries. Four crates of flour (`src/features/heavy`) make 4,646 kg.

| Weight, full tanks                              | 4,200 kg | 4,486 kg    | 4,566 kg    | 4,646 kg  | 4,726 kg  |
| ----------------------------------------------- | -------- | ----------- | ----------- | --------- | --------- |
| Power to hover high up                          | 92%      | 99%         | too much    | too much  | too much  |
| Pulled straight up: height after 6, 12 and 20 s |          | 7, 14, 21 m | 6, 10, 13 m | 5, 7, 7 m | 4, 4, 4 m |

So it hangs on its cushion of air and goes no higher. Speed is the way out, because a rotor that moves forward needs less:
stay low over open ground, push, and climb once it runs. Measured at 4,646 kg from 3.5 m above the grass, holding that
height by hand:

| Stick                | 0.35 | 0.5  | 0.65 | 0.8 | 1   |
| -------------------- | ---- | ---- | ---- | --- | --- |
| Until it does 14 m/s | 16 s | 12 s | 9 s  | 7 s | 6 s |
| Until it does 18 m/s | 19 s | 14 s | 11 s | 9 s | 8 s |

That takes 70 to 170 metres of meadow. Somebody who knows nothing of all this and holds everything forward and up gets
away as well: 7 m high after 10 s, 23 m after 15, 49 m after 20. Straight at the trees it does not.

Two rules in `assist.ts` make this flyable. Too heavy to hover, the help still leans forward by 0.6 of what the hand asks
for (`GIVES`), instead of keeping every bit of push for the height and going nowhere. And when it has sunk for want of
power it does not climb back to where it was by itself, but stays at most 1.5 m above where it caught itself (`KEEPS`).

**Coming down** is where the weight shows once more. Held right down from 30 m, 3,960 kg touch at 0.4 m/s, 4,460 kg at 1.5
and 4,590 kg at 2.6. Held half down all of them touch at less than 0.8. With hands off it no longer hangs still high up at
4,590 kg: it sinks at 2.3 m/s until the ground holds it up, 3 m high.

## With something on a line

What hangs under it (`src/features/hook`) is a body of its own, held by a line that can only pull. It weighs as much as
the same thing in the cabin would, and it is where it is: it stays behind when you set off, comes past when you stop, and
pushes you about while it does. Full help knows it is there. It leans less, brakes more gently, moves with the load when
that swings and calms it down. Anybody can fly it. Whoever wants to do it well does less.

Measured with 320 kg on a line of 10 m, full help. It takes 70% of the power to hover, and climbs at 7.3 m/s with 85%.

| Stick, and for how long | Speed    | Hangs back | Let go: swings | Quiet after    | Height kept within |
| ----------------------- | -------- | ---------- | -------------- | -------------- | ------------------ |
| 0.25 for 6 s            | 3.2 m/s  | 7°         | 12°            | 7 s and 3 m    | 0.2 m              |
| 0.55 for 6 s            | 8.2 m/s  | 16°        | 17°            | 9 s and 31 m   | 0.4 m              |
| All the way for 12 s    | 30.9 m/s | 31°        | 17°            | 19 s and 263 m | 0.8 m              |

- **Lifting.** Straight up, wherever the machine stands. It goes over the load by itself and takes up the slack gently.
- **Setting down.** Straight down with the control held down. It slows for the load as it does for its skids, and stops with
  two metres of line hanging loose, so nobody sits down on it. Then the hook opens at a touch of the button; higher up
  only if the button is held.
- **Too much.** The line breaks at 24,000 N, long before it could pull the machine down. A load forgives 2.2 m/s.

## Bent, but flying

`craft.condition` is how much of it is in order, from 1 to 0, and `hurt` is the only thing that lowers it. Nothing stops
working at some number. It gets rougher all the way down, so a pilot feels how bad it is before reading the dial.

| In order                         | 100%  | 60%   | 40%   | 20%   | 5%    |
| -------------------------------- | ----- | ----- | ----- | ----- | ----- |
| Shake, on a scale to 1           | 0.05  | 0.2   | 0.3   | 0.4   | 0.5   |
| Rolls to and fro, let go, by     | 1.5°  | 1.7°  | 3.6°  | 6.2°  | 7.4°  |
| Moves about over its spot, up to | 0.4 m | 0.4 m | 0.5 m | 0.6 m | 0.6 m |

A panel rattles from about 95% on, oil smoke begins at about half, and a bent rotor pulls from 75% down. The third gauge is
there below 99%.

## When it comes down

A wreck is the same body without a rotor. In the moment of a crash the blades fly off, the engine dies, and the speed,
height and turn it had carry on. The hull and the tail hit whatever is there, and it slides, rolls or stands on its nose
until it lies still. Every blow of more than 1 m/s is an event, `flight:impact`, for the picture, the sound and the
camera. In water it floats for a few seconds, then goes under. Out of 24 directions each:

| Crashed at         | Down after | First blow, m/s: least, middle, most | Still after  | Slid       |
| ------------------ | ---------- | ------------------------------------ | ------------ | ---------- |
| 6 m up, 40 knots   | 1.1 s      | 2.4, 9.1, 13.4                       | 1.2 to 5.5 s | 6 to 20 m  |
| 14 m up, 75 knots  | 1.8 s      | 5.6, 11.5, 24                        | 2.1 to 4.9 s | 21 to 50 m |
| 30 m up, standing  | 2.4 s      | 9.5, 16.3, 23.5                      | 0.7 to 4.4 s | 0 to 3 m   |
| 80 m up, 100 knots | 4.2 s      | 19, 22.6, 52                         | 1.8 to 6.1 s | 14 to 43 m |

Everybody walks away from it. That is a decision about the game, not about physics.

## Changing the feel

1. `node tests/support/figures.ts` measures it, and `node tests/support/play.ts` flies the first job and prints speeds and
   heights. Run both before and after.
2. `npx vitest run tests/flight.test.ts` checks the ranges above. If a number has to change, change the test and this page
   in the same commit, and say why.
3. Then fly it: `npm run dev`, on a controller and on keys. The numbers only stop it from getting worse by accident.

Nobody but the autopilot has flown it so far. Whatever a real hand says wins over this page.
