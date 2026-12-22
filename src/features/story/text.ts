import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Dagny Hale runs the radio. Tough, blunt, dry, and on your side without ever saying so. She speaks in short sentences,
 * as people do on a radio. Maren Oake runs the clinic in Fennick: warm, tired, quick.
 *
 * All of these are heard while flying, so keep them short.
 */
const text = defineText({
  'story.dagny.name': ['Dagny Hale'],
  'story.dagny.role': ['Larkspur Ops', 'Her call sign on the radio: the operations tent at Camp Larkspur.'],
  'story.maren.name': ['Maren Oake'],
  'story.maren.role': ['Open Hands, Fennick', 'The aid group she works for, and the town.'],

  'story.intro.radio': [
    'Larkspur Ops, radio check. You’re reading me, so the radio works. That’s one thing that does.',
    'The first words in the game.',
  ],
  'story.intro.tents': [
    'You’ve got a helicopter, two tents and me. You used to be somebody. The tents don’t care.',
  ],
  'story.intro.job': [
    'Open Hands wants three crates in Fennick. Medicine. They pay when it lands. Take it or don’t, but we eat if you fly.',
  ],

  'story.offer.1': [
    'Got another one for you. {count, plural, one {# crate} other {# crates}} for {place}, {pay, number} when it lands.',
    'pay is money.',
  ],
  'story.offer.2': [
    'Open Hands called again. {kg, number} kilos for {place}. They asked nicely, which is new.',
  ],
  'story.offer.3': ['Work’s in. {place}, {pay, number} if it gets there. You know the way.'],

  'story.take.first': ['Good. They’re loading you now. Start her up. She takes her time, like all of us.'],
  'story.take.1': ['Good. Loading now.'],
  'story.take.2': ['That’s what I told them you’d say.'],
  'story.take.3': ['Right. Get her turning, I’ll get the crates moving.'],

  'story.loaded.first': [
    '{kg, number} kilos aboard. You’ll feel it. Pull gently and give her room.',
    'She/her is the helicopter.',
  ],
  'story.loaded.1': ['{kg, number} kilos. Doors shut. Go.'],
  'story.loaded.2': ['That’s all of it. {kg, number} kilos, so mind the trees.'],
  'story.load.nag': ['You can start her while they load, you know. She takes ages.'],

  'story.engine': ['There she goes. I can hear that loose panel from here.'],
  'story.up.first': [
    'You’re up. Follow the river, it goes straight to Fennick. And stay low. High is where people get shot at.',
  ],
  'story.up.1': ['Off you go, then. River, gorge, Fennick.'],
  'story.up.2': ['I’ll be on this frequency. I’m always on this frequency.'],

  'story.narrows.bridge': [
    'That’s Harrow Bridge. The government blew it up. Or the rebels did. Depends who’s buying the drinks. Go through the gap.',
    'A broken stone viaduct across the gorge, with its middle missing.',
  ],
  'story.narrows.guns': [
    'The ridge has guns on both sides. Stay down in the valley and nobody wastes a shell on you.',
  ],

  'story.fly.near': ['Fennick’s ahead. Look for orange panels and smoke. The smoke shows your wind.'],
  'story.fly.near.again': ['Fennick’s ahead. Same pad, same smoke.'],
  'story.fly.slow': ['Start slowing now. You can’t brake a helicopter, you can only ask it.'],
  'story.fly.slow.again': ['Lose your speed early. You know this part.'],

  'story.maren.hello.first': [
    'You found us! Stay in your seat, we’ll carry. Careful with the middle one, it’s plasma!',
    'The last sentence is for the people unloading.',
  ],
  'story.maren.hello.1': ['Good to see you again. Hands are on the way.', 'Hands: people to help carry.'],
  'story.maren.hello.2': [
    'There’s our helicopter. The children have started drawing it. It always has a face.',
  ],
  'story.maren.hello.3': ['Stay in your seat, pilot. We have this.'],
  'story.maren.thanks.first': [
    'That’s all three. We ran out on Tuesday. Thank you, pilot. I’ve told your Ops the money is sent.',
  ],
  'story.maren.thanks.1': ['That’s everything. Thank you. Fly safely.'],
  'story.maren.thanks.2': ['You have no idea what this buys us. Thank you, pilot.'],
  'story.maren.thanks.3': ['All here, all counted. The money is on its way.'],

  'story.paid.first': [
    'They’ve paid. {total, number}. Actual money. Come home before somebody asks for it back.',
  ],
  'story.paid.1': ['{total, number} in. We eat tonight.'],
  'story.paid.2': ['Paid in full. I counted twice, out of habit.'],
  'story.paid.3': ['Money’s here. {total, number}. Now bring my helicopter home.'],
  'story.paid.poor': [
    'They’ve paid, less what you broke. {total, number}. Next time fly as if it were eggs.',
  ],

  'story.home.1': ['She’s in one piece. I’m counting that as profit. {money, number} in the tin.'],
  'story.home.2': ['Fuel’s where it always is. Coffee’s gone.'],
  'story.home.3': ['Welcome back. Nobody’s shooting at us, so shut her down and rest your hands.'],

  'story.down.soft.1': ['Softer than I expected. Don’t let it go to your head.'],
  'story.down.soft.2': ['Didn’t hear a thing. That’s the nicest thing I can say about a landing.'],
  'story.down.firm.1': ['That’ll do.'],
  'story.down.firm.2': ['Down is down.'],
  'story.down.hard.1': ['I heard that from here.'],
  'story.down.hard.2': ['Those skids cost more than you do.'],

  'story.cargo.hurt': ['Something back there just broke. I hope it was you.'],
  'story.dropped': ['Fine. I’ll tell them we’re unreliable. It saves time.', 'You gave up on a job.'],

  'story.warn.vortex': [
    'You’re sinking in your own wash! Nose forward, get out of it!',
    'Shouted. Coming straight down too fast, the rotor stirs its own air and stops holding you up.',
  ],
  'story.warn.torque': ['Easy on the lever. That gearbox is older than the war.'],
  'story.warn.fuel': ['You’re low on fuel. Land before she decides to.'],

  'story.crash.now': [
    'Larkspur to pilot. Larkspur to pilot. Say something rude so I know you’re alive.',
    'She is worried and will not admit it.',
  ],
  'story.crash.water': [
    'You’re in the river. Of all the places to park. Get out of there and wave at somebody.',
  ],
  'story.crash.home.1': [
    'You walked away. I’ve had her dragged home and hammered straight. That’s {cost, number} we didn’t have.',
  ],
  'story.crash.home.2': ['Another {cost, number} for the recovery crew. They’ve started to wave at me.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
