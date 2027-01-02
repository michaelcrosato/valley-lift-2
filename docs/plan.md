# Plan: improve and extend

Written on 30 December 2026, on the branch `claude/valley-lift-rounds`, from the code, the design, the log and the
roadmap. It was not written from fresh pictures or from playing: no browser could be opened that day. The first round
that has one starts with looking at the whole game, and what bothers most then goes to the top.

`roadmap.md` stays the list of what the game is to become. This page says in which order this branch takes it, and how one
can tell that an item is done. Sizes: S is one round, M a few, L a day or more.

## How a round goes

1. Take the first open item below that is not held.
2. Build it to the bar in `CLAUDE.md`, with a test for what could quietly break.
3. Look at it in pictures from a real browser, and play it, where that is possible. Where it is not, the log says so, and
   the item gets a line under _To look at_.
4. Run every check. What does not pass is mended or taken out.
5. Log, commit, push. Then look at the whole game again, and add what is missing here.

Quality of what is there comes before more of it: flying, look, sound, the core job.

## Held by the other branch

`claude/peaceful-tesla-welszs` has unfinished work on these, so nobody here touches them: light for Sorrel (oil, lamps,
the lit pad), glass, poles, the sick child and the patient who must not be shaken, more than one job on the table, bread
for Ylva.

## 1. What is there, better

Done: 1, what was said on the radio, to read again in the pause menu. 2, skids that sound of what they stand on. 3,
buttons of one’s own. 4, sheets of the pad that come loose after a hard landing. 5, sheep that run from the noise. 6, doors and canvas that one hears, and
water that runs off the roofs of Sorrel. 7, three saved games side by side. 12, a stray dog at the camp,
and a second radio there that one turns by hand. 14, a map that the pilot draws, and that
loses its way in fog when you do. 10, a bicycle for Ylva, handed over with one skid on the wall of her bridge. 16, the first
thing that money buys: a round table for Dagny, on a line. 17, the second: paint for the Heron out of Luka’s vats. 18, the
first crew: Casper looks down for you from the open door, for a wage. 13, a second silent place, and a ferry towed up the
river, so that one can cross without you. 19, five cows that come down off a mountain on the line, each with a temper of her
own, and the woman who blew a horn because nobody knew that she was there. 20, somebody who is late, and whom one looks for in a
circle on the chart, by eye and by ear.

|     | Item                        | What the player gets                                                   | Done when                      | Size |
| --- | --------------------------- | ---------------------------------------------------------------------- | ------------------------------ | ---- |
| 8   | Small faults of the picture | The list under _Small and still open_ in the roadmap, a few at a time. | Before and after, in pictures. | M    |

## 2. More to do in the same valley

|     | Item                 | What the player gets                                                                     | Done when                                                                                                                      | Size |
| --- | -------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---- |
| 9   | What the wire is for | Sorrel’s half is mended, the bell at Six Arch rings, and a mother talks to her daughter. | It can be heard from the ground at the bridge, and it comes of the player’s own work. Waits for the poles of the other branch. | L    |
| 11  | Emil’s walk          | Before the job he comes to the camp on foot, and one meets him on the road.              | He walks it in real time, whether or not anybody looks.                                                                        | M    |

## 3. Further out

|     | Item             | What the player gets                                | Done when                                                     | Size |
| --- | ---------------- | --------------------------------------------------- | ------------------------------------------------------------- | ---- |
| 15  | Trade on the net | Places ask each other for things, and one hears it. | Two places live better when one carries between them unasked. | L    |

Of item 15 there is a market day, on which four places bring what they have (see the log). Next: what somebody asked for there,
and who takes it to them.

After that the roadmap’s _Later_ line, and the ideas of the first Valley Lift that the owner picks. None of those are built
before that.

## To look at

Built and tested, but nobody has seen it in a real browser yet:

- The market: the tables, what is on them and how it gets less, the flags in the wind and under a rotor, tins in the grass after
  a hover over them, and a crate of each ware in the cabin. Dagny in the seat with her cash box, and how she ties the wool on.
  `--next market --hour 8.8`. And by hand: whether one looks at the wool at all, and whether it is big enough to be of use.
- To listen to: coins, tins on a table, and tins on their way down from it, with the engine running and without.
- The trough in the cabin and on the green at Teasel, with its lid on and off, and what is in it: cream, whipped, butter. Nela at
  her window, on the step and at the pegs. Tilda asleep in the seat: her lids, and how her head hangs. `--next butter --hour 9`.
  And by hand: whether one finds the speed without being told a number, and whether she sleeps through a good landing.
- To listen to: slosh, then nothing, then thumps, over the engine; and how a voice shakes at that speed.
- Ottilie in the woods: her white umbrella from 400, 200 and 50 metres, whether one takes it for a birch, how she turns and waves,
  the lantern from the air at night, and how she stands at her tree and knocks. Basket, stick and umbrella beside her. The
  pencil circle on the chart. `--story 7 --done casper.home --next mushrooms --hour 15.5,16.6`. And by hand: how long one looks.
- The strings of mushrooms on the stove tent, from the ground before it.
- To listen to: three knocks on a tree from 100 metres and from a kilometre, with the engine off.
- Arnica: the shelf under the cliff from below and from the air, the hut, its path, the horn and how she holds it, and the pad.
  `--story 7 --done bicycle --next arnica.basket --hour 8`.
- The cows, up there and on the common: how they stand, walk, lie, chew and look up, their five coats from close by and from 300
  metres. In the sling: on the ground with it slack, in the air with her legs hanging, as she kicks, and as she is set down.
  `--next cow-down --hour 9`. And by hand: whether one sees in time that she has had enough, and whether Pardon is hard or unfair.
- To listen to: a call and its echo, the bells on the common with the engine off, and the one on the line with it on.
- The glow of lamps from close by, by day and at night, above all the two that flash on the Heron. Ruts that fade out between
  the last furrow and the road, near (−1560, 600) and elsewhere. Puddles in ruts from 100 metres on. The Curlew in a shower and
  an hour after it.
- The ferry: on the stones and in tow, from the chase camera and from beside her, in sun, in low light and in rain. Whether the
  river ends where she begins, the water in her and how it leaves the bucket, both ropes as they fly, hang and run through her
  forks, the ramps, and who stands where (`--story 5 --next ferry-boat --hour 9`). An evening on which Luka goes over:
  `--story 6 --done bicycle,ferry-boat --hour 17`. And the tow by hand: whether one can tell in time that one is too fast.
- To listen to: the same, beside her with the engine off.
- Casper in the door: from the chase camera, from beside the pad and from the seat; how he climbs in and sits down, how he leans
  and turns his head, and the big letters over the landing aid, on a screen and on a phone (`--story 5 --hour 10 --crew`).
  How much of it is help and how much is chatter can only be said by somebody who flies with him for an evening.
- To listen to: the same landing with him and without him, and whether one learns to tell his three from his two.
- Paint for the Heron: its four colours, where they end and how they wear (`--paint madder,0.6` with
  `browser:shots`), the tub and its puddles on the floor of the cabin, and Dagny with the brush (`--tub woad --wait 60`).
- The table for Dagny: beside the stall in Sorrel, on its rim beside Casper, under the ropes, on the line below and above 70
  km/h, and the leg as it goes. In the camp: the crates as they fall over, the bench, the seven tins, and Dagny at her supper.
  `browser:shots` gets there with `--story 5 --next table --hour 10`.
- The bicycle: beside the stall in Sorrel, wheeled across the square, on the step in flight, over the wall in Ylva’s hands, and
  on her bridge. And the skid on the wall by hand, with a pad, on a phone and in wind. `browser:shots` gets there with
  `--story 5 --next bicycle --hour 9`.
- Teasel, all of it: from across the river by its smoke, its cloth from the air, the mirror in the sun from one and from three
  kilometres, the green from the ground, windows behind curtains at night. Luka in his own colours. The washing line with the
  wire in it, the crate with the ear, bales of cloth on the cart.
- What is blue afterwards: the windsock at the camp, and in Sorrel the awning, the lengths over the table, and a scarf.
- Crates from close by, on all four sides, at the camp, at Six Arch and in Sorrel. One could look through some of them.
- What was said, in the pause menu: `said` among the pictures of `browser:screens`.
- Three saved games: `title-games`, `games` and `new` among the same pictures.
- Your own keys and buttons: `own` among the same pictures.
- Sheep: a flock from the ground beside it, from low over it as it runs, and from 300 metres, in sun and in rain.
- The dog: at every step on its way to you, at the door, asleep by the fire, running from the rotor, wet and shaking itself.
  From beside it and from the air, in sun and in shade.
- Water off the roofs of Sorrel in a shower: from the street, from the air beside the tower, under the rotor, and as it
  stops.
- The other radio at the camp: `dial-offer` and `dial` among the pictures of `browser:screens`, on every screen there.
- The eye behind a house: a landing in Sorrel close to a wall, under the awning at the camp, and past the tower.
- Steam after a shower: the road and the fields by the camp in low sun, from the ground, from the air, and under the rotor.
- Crates: a load on and off at the camp and in Sorrel, from close by, in the first and the last corner of the row.
- The pad after a hard landing: sheets that spring up, rattle under the rotor and lie flat under a boot, and Dagny on her
  heels with the hammer. `torn`, `hammer` and `flat` at the end of `browser:play`.
- The map: `map-whole`, `map`, `question-map` and `map-lost` among the pictures of `browser:screens`, and `map` in
  `browser:play`. In the hand: how it reads with a stick in the other one, and whether it finds the way home in fog.
- To listen to: paint that slops in an open tub and over its rim, and a brush that is dipped, wiped and drawn over steel.
- To listen to: a table that is rolled over gravel and set on its legs, one that beats the air below you while its bolt creaks,
  and a crate that falls over and is shoved away.
- To listen to: the map as it is unfolded and put away.
- To listen to: steel sheets torn up, rattling, and hammered down.
- To listen to: Teasel, with water in a wooden channel, a vat on the boil, and two voices that are brothers.
- To listen to: that radio from one end of the glass to the other, by day and at ten at night. The waltz from the hotel, the
  whistle beside a station, and whether the words fall silent when Dagny speaks.
- To listen to: the dog barking at somebody who comes in, and whining at the door.
- To listen to: the same flock with the engine off, and right after a fright.
- To listen to: a landing on the planks of the camp, on their edge, on the earth of Sorrel, and one that slides.
- To listen to: the camp and the stall in Sorrel as you come in over them, people at their doors, and the walls of Sorrel in
  a shower.
