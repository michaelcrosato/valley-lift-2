# Roadmap

What comes next, in order. Take the top open item unless the owner has asked for something else. When you finish one,
move it to `log.md` in a line or two. Keep this list short: things for later belong in one line each at the bottom.

## Done: the first playable slice

One small area, the Heron, the camp with Dagny on the radio, and one complete job: "A radio for Sorrel". Since then the
land has filled with what people put on it, wires bite, damage is felt and gets mended, the air can be felt through the
help, and a crash looks and sounds like one. What was built and how it was checked is in `log.md`. Nobody has played it
with a real controller, on a phone or on a graphics card yet, so whatever the owner says about it goes to the top of the
list below.

## Next: make it good before making it big

1. **Frame time.** Measure on a real graphics chip as soon as anyone can. Until then: a cheaper ground shader (two layers
   instead of three far away, averages instead of reads), fewer triangles in the forest, and less memory for the distant
   trees (about 140 MB at high).
2. **Time of day.** A sun that moves, and jobs at dawn and dusk. The low light is the game's best look. `sky.setSun` is
   cheap except for the clouds and the shade on the land, which can be spread over many frames.
3. **Weather as a flying problem.** A wall of fog, rain on the glass, a crosswind on the pad.
4. **More kinds of flying in the same small area.** A sling load; a patient who must not be shaken; one skid on the
   bridge; a drum of cable for the telegraph.
5. **Camp life.** Somebody besides Dagny. Things to do between flights, on foot or from the seat.
6. **The second silent place**, found from the air before it is heard.

Small and still open: it is very dark inside dense woods · mist over the camp a little thick · wheels of the cart and
footsteps make no sound · nobody shoves the crates, they glide off the cart · sheets on the pad should tear loose if you
land too hard · sheep that run from the noise · a tool that puts two pictures side by side · wheel ruts that begin
abruptly beside the road near (−1560, 600) · the beacon is a flat blob up close · barns and walls can still stand between
the eye and the helicopter, only trees give way · skids sound the same on gravel, steel matting and grass · canvas makes no
sound under the rotor · broadleaved trees look like stacks of plates from close by.

## Later, one line each

Crew with traits and moods · stores and prices per town · factions that hold ground and move · trade heard on the net ·
night flying · more craft · weapons, planes, vehicles · recorded voices · a map drawn by hand as you find things
