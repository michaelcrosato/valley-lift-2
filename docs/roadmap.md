# Roadmap

What comes next, in order. Take the top open item unless the owner has asked for something else. When you finish one,
move it to `log.md` in a line or two. Keep this list short: things for later belong in one line each at the bottom.

## Now: the first playable slice

One small area, the Heron, the camp with Dagny on the radio, and one complete job.

- [x] Architecture, written down in `architecture.md`
- [x] Kernel, terrain, renderer, helicopter, controls on pad, keys and touch, HUD, menus, saves, sound
- [x] People with bodies: they walk, push the cart, climb aboard
- [ ] The first job, "A radio for Sorrel": hauls with passengers, the net, Emil, the hail at Six Arch, Tilda on the air
- [ ] A visual pass: camp and valley from above are flat and low in contrast; mist too thick; conifers in the middle
      distance; frayed clouds; poles and fences; bed sheets that blow away; look closely at gorge, bridge, town, cabin
- [ ] `flight-model.md`, and the rest of `architecture.md`
- [ ] Final checks, pull request text, a build the owner can click and play

## Next: make it good before making it big

1. **Flying feel.** Play every device again. Ground effect, translational lift and settling should be felt in the seat
   through sound, shake and camera before they are read on a dial.
2. **Time of day.** A sun that moves, and jobs at dawn and dusk. The low light is the game's best look. `sky.setSun` is
   cheap except for the clouds and the shade on the land, which can be spread over many frames.
3. **Weather as a flying problem.** Wind through the gorge, a wall of fog, rain on the glass.
4. **More kinds of flying in the same small area.** A sling load; a patient who must not be shaken; one skid on the
   bridge.
5. **Camp life.** Somebody besides Dagny. Things to do between flights, on foot or from the seat.
6. **The second silent place**, found from the air before it is heard.

## Later, one line each

Crew with traits and moods · stores and prices per town · factions that hold ground and move · trade heard on the net ·
night flying · more craft · weapons, planes, vehicles · recorded voices · a map drawn by hand as you find things
