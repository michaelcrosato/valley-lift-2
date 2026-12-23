import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Dagny Hale runs the radio at Camp Larkspur. Tough, blunt, dry, and on your side without ever saying so. She speaks in
 * short sentences, as people do on a radio.
 *
 * All of these are heard while flying, so keep them short.
 */
const text = defineText({
  'dagny.name': ['Dagny Hale'],
  'dagny.role': ['Larkspur Ops', 'Her call sign on the radio: the operations tent at Camp Larkspur.'],

  'dagny.take.1': ['Good. Loading now.', 'You took a job.'],
  'dagny.take.2': ['That’s what I told them you’d say.', 'You took a job.'],
  'dagny.take.3': ['Right. Get her turning, I’ll get the crates moving.', 'You took a job.'],
  'dagny.loaded.1': ['{kg, number} kilos. Doors shut. Go.'],
  'dagny.loaded.2': ['That’s all of it. {kg, number} kilos, so mind the trees.'],
  'dagny.dropped': ['Fine. I’ll tell them we’re unreliable. It saves time.', 'You gave up on a job.'],
  'dagny.hurt': ['Something back there just broke. I hope it was you.', 'The load took a knock.'],

  'dagny.down.soft.1': ['Softer than I expected. Don’t let it go to your head.', 'About a landing.'],
  'dagny.down.soft.2': ['Didn’t hear a thing. That’s the nicest thing I can say about a landing.'],
  'dagny.down.firm.1': ['That’ll do.', 'About a landing.'],
  'dagny.down.firm.2': ['Down is down.', 'About a landing.'],
  'dagny.down.hard.1': ['I heard that from here.', 'About a landing.'],
  'dagny.down.hard.2': ['Those skids cost more than you do.', 'About a landing.'],

  'dagny.home.1': ['She’s in one piece. I’m counting that as profit. {money, number} in the tin.'],
  'dagny.home.2': ['Fuel’s where it always is. Coffee’s gone.'],
  'dagny.home.3': ['Welcome back. Nobody’s shooting at us, so shut her down and rest your hands.'],

  'dagny.warn.vortex': [
    'You’re sinking in your own wash! Nose forward, get out of it!',
    'Shouted. Coming straight down too fast, the rotor stirs its own air and stops holding you up.',
  ],
  'dagny.warn.torque': ['Easy on the lever. That gearbox is older than the war.'],
  'dagny.warn.fuel': ['You’re low on fuel. Land before she decides to.', 'She is the helicopter.'],

  'dagny.crash': [
    'Larkspur to pilot. Larkspur to pilot. Say something rude so I know you’re alive.',
    'She is worried and will not admit it.',
  ],
  'dagny.crash.water': [
    'You’re in the river. Of all the places to park. Get out of there and wave at somebody.',
  ],
  'dagny.recovered.1': [
    'You walked away. I’ve had her dragged home and hammered straight. That’s {cost, number} we didn’t have.',
    'She/her is the helicopter.',
  ],
  'dagny.recovered.2': ['Another {cost, number} for the recovery crew. They’ve started to wave at me.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
