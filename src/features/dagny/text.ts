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
  'dagny.take.4': ['I’d have sent you anyway. It’s nicer like this.', 'You took a job.'],
  'dagny.take.5': ['Good. Door’s open. Keep your elbows in, I’m loading.', 'You took a job.'],
  'dagny.take.6': ['Good. I’d already started lifting.', 'You took a job. She loads the crates.'],
  'dagny.take.7': [
    'You’re down for it. In ink, this time.',
    'You took a job, and she writes it in her book.',
  ],
  'dagny.take.8': [
    'I’ve said yes as well, in case yours got lost on the way.',
    'You took a job over the radio.',
  ],
  'dagny.take.early.1': [
    'Before breakfast? Good. I’ll load, and you yawn.',
    'You took a job early in the morning.',
  ],
  'dagny.take.early.2': [
    'It’s barely light and you’ve said yes to something. Fine. So have I.',
    'You took a job early in the morning.',
  ],
  'dagny.take.late.1': [
    'You’ll come home in the dark, then. The switch for the lights is where it always was.',
    'You took a job late in the afternoon.',
  ],
  'dagny.take.late.2': [
    'One more, then. The sun’s already got its boots off.',
    'You took a job late in the afternoon.',
  ],
  'dagny.nag': ['You can start her while we load, you know. She takes ages.', 'She is the helicopter.'],
  'dagny.engine': ['There she goes. I can hear that loose panel from here.', 'She is the helicopter.'],
  'dagny.loaded.1': ['{kg, number} kilos, and the door’s closed. She’s all yours.', 'She is the helicopter.'],
  'dagny.loaded.2': ['That’s all of it. {kg, number} kilos, so mind the trees.'],
  'dagny.loaded.3': ['{kg, number} kilos. I’ve lifted all of it once, so don’t bring any of it back.'],
  'dagny.loaded.4': [
    'She’s full. {kg, number} kilos. Pull slowly, and listen to her.',
    'She is the helicopter.',
  ],
  'dagny.loaded.5': ['{kg, number} kilos, strapped down. If anything rattles now, it’s you.'],
  'dagny.loaded.6': [
    'Loaded. {kg, number} kilos. I know where every one of them hurts.',
    'She has carried the crates herself.',
  ],
  'dagny.loaded.7': ['That’s {kg, number} kilos, and I’ve kicked the door twice. It’s shut.'],
  'dagny.up.1': ['Off you go, then. You know the way.'],
  'dagny.up.2': ['I’ll be on this frequency. I’m always on this frequency.'],
  'dagny.up.3': ['I’ll be here. Somebody has to be.'],
  'dagny.up.4': ['Off you go. Bring back the same number of blades.', 'The blades of the rotor.'],
  'dagny.up.5': ['That’s you gone. Now it’s nice and quiet here. I can’t stand it.'],
  'dagny.up.6': ['Go on. I’ll pretend I’m not listening.', 'She listens to the engine from the camp.'],
  'dagny.up.7': ['Up you go. I’ll put the kettle on when I hear you coming back.'],
  'dagny.up.8': ['She sounds all right from down here. Tell me if she stops.', 'She is the helicopter.'],
  'dagny.slow': ['Start slowing now. You can’t brake a helicopter, you can only ask it.'],
  'dagny.slow.again.1': ['Lose your speed early. You know this part.'],
  'dagny.slow.again.2': ['You’re coming in as if you’re late. You’re not late. Slow down.'],
  'dagny.slow.again.3': ['That’s fast, for somebody who’s nearly there.'],
  'dagny.slow.again.4': [
    'It isn’t going anywhere. You are. Slow down.',
    'The place where the pilot wants to land.',
  ],
  'dagny.slow.again.5': [
    'Nose up, and give it time. She doesn’t stop for people who ask late.',
    'She is the helicopter.',
  ],
  'dagny.paid.1': ['{total, number} in. We eat tonight.', 'Money.'],
  'dagny.paid.2': ['Paid in full. I counted twice, out of habit.'],
  'dagny.paid.3': ['Money’s here. {total, number}. I’d forgotten what it looks like.'],
  'dagny.paid.4': ['{total, number}. I’ve already spent it. On fuel, before you ask.', 'Money.'],
  'dagny.paid.5': ['They paid, and they said thank you. I’ve only written down the first part.'],
  'dagny.paid.6': ['{total, number}, in very small money. Somebody’s been saving for you.'],
  'dagny.paid.7': ['They’ve paid. I bit one of the coins. I’d like the tooth back.'],
  'dagny.paid.8': [
    '{total, number}. It goes in the tin, and the tin goes where I’m not telling you.',
    'Money.',
  ],
  'dagny.paid.9': ['That’s {total, number}. I’d frame it, but we need it by Friday.', 'Money.'],
  'dagny.paid.well.1': [
    '{total, number}! I had to sit down. I was sitting down. I sat down again.',
    'A lot of money for one flight.',
  ],
  'dagny.paid.well.2': [
    '{total, number}, for one trip. Don’t tell the truck.',
    'A lot of money for one flight. Their truck is old, and carries far less.',
  ],
  'dagny.paid.poor': [
    'They’ve paid, less what you broke. {total, number}. Next time, fly as if it were eggs.',
  ],
  'dagny.dropped': ['Fine. I’ll tell them we’re unreliable. It saves time.', 'You gave up on a job.'],
  'dagny.hurt': ['Something back there just broke. I hope it was you.', 'The load took a knock.'],

  'dagny.down.first': ['Softer than I expected. Don’t let it go to your head.', 'About a landing.'],
  'dagny.down.soft.1': ['Didn’t hear a thing. That’s the nicest thing I can say about a landing.'],
  'dagny.down.soft.2': ['Are you down? You might say so. I was waiting for the noise.', 'About a landing.'],
  'dagny.down.soft.3': ['Nicely done. I’ll deny I said it.', 'About a landing.'],
  'dagny.down.soft.4': ['That was almost polite.', 'About a landing.'],
  'dagny.down.soft.5': ['Was that it? I’d braced for nothing.', 'About a landing.'],
  'dagny.down.soft.6': [
    'You put her down like somebody else’s hat.',
    'About a landing. She/her is the helicopter.',
  ],
  'dagny.down.soft.7': [
    'The coffee didn’t even move. Mine, I mean. I’m nowhere near you.',
    'About a landing. She is at the camp, far away.',
  ],
  'dagny.down.firm.1': ['That’ll do.', 'About a landing.'],
  'dagny.down.firm.2': ['Down is down.', 'About a landing.'],
  'dagny.down.firm.3': ['She’s had worse. So have you.', 'About a landing. She is the helicopter.'],
  'dagny.down.hard.1': ['I heard that from here.', 'About a landing.'],
  'dagny.down.hard.2': ['Those skids cost more than you do.', 'About a landing.'],
  'dagny.down.hard.3': ['The ground won. It usually does.', 'About a landing.'],

  'dagny.home.1': [
    'You brought her back with all her blades on. {money, number} in the tin.',
    'She/her is the helicopter. The number is how much money they have.',
  ],
  'dagny.home.2': ['Fuel’s where it always is. Coffee’s gone.'],
  'dagny.home.3': ['Welcome back. Nobody’s shooting at us, so shut her down and rest your hands.'],
  'dagny.home.4': ['There you are. I’d started on your half of the soup.'],
  'dagny.home.5': ['Down, and in one piece. I’d only worried about one of those.'],
  'dagny.home.6': ['Welcome home. The tent leaks, the stove smokes and the radio hums. Nothing’s changed.'],
  'dagny.home.7': ['That’s you home. I can stop pretending to read.'],
  'dagny.home.8': ['You’re back. Your chair’s where you left it. So’s the hole in it.'],
  'dagny.home.9': ['Home. Wipe your feet. I know it’s a tent.'],
  'dagny.home.rain.1': [
    'You’re wet, she’s wet and the fire’s out. Welcome home.',
    'It rains. She is the helicopter.',
  ],
  'dagny.home.rain.2': ['It’s raining in the tent as well. Less, though. Come in.'],
  'dagny.home.dark.1': [
    'I’d left the lamp on. Not for you. For whoever it was.',
    'The helicopter has landed at the camp after dark.',
  ],
  'dagny.home.dark.2': [
    'Home, and it’s pitch dark. I’ll look at how you’ve parked in the morning.',
    'The helicopter has landed at the camp after dark.',
  ],
  'dagny.home.dark.3': [
    'There you are. I’ve been counting owls. Two. Might have been the same one.',
    'The helicopter has landed at the camp after dark.',
  ],
  'dagny.home.fog.1': [
    'You found us. I’m in it, and I’m not sure I could.',
    'The helicopter has landed at the camp in thick fog.',
  ],
  'dagny.home.fog.2': [
    'Is that you? Say something. …No, that’s the truck. There you are.',
    'The helicopter has landed at the camp in thick fog.',
  ],
  'dagny.free.1': [
    'Nobody needs anything. I’ve written down the time.',
    'There is no work at the moment. She is amazed, and would never say so.',
  ],
  'dagny.free.2': ['Nothing on the net for you. Enjoy it. I’m trying to.', 'There is no work at the moment.'],
  'dagny.free.3': [
    'Quiet. Either everybody’s fine or the batteries are flat.',
    'There is no work at the moment. The batteries of the radios in the valley.',
  ],
  'dagny.free.4': [
    'That’s all there is for now. Go and look at a hill, or lie down. I’ll shout.',
    'There is no work at the moment.',
  ],
  'dagny.free.5': [
    'No work. I could tell you to sweep the tent, but we’d both be embarrassed.',
    'There is no work at the moment.',
  ],
  'dagny.free.6': ['It’s quiet. I’ve read the back of every tin we own.', 'There is no work at the moment.'],
  'dagny.free.7': ['Nobody’s calling. I’ve tapped the radio, to be sure.', 'There is no work at the moment.'],
  'dagny.free.8': [
    'Nothing. If you’re bored, the truck wants a push. The truck always wants a push.',
    'There is no work at the moment.',
  ],
  'dagny.free.rain.1': [
    'No work, and it’s raining. For once those go well together.',
    'There is no work at the moment.',
  ],
  'dagny.free.rain.2': [
    'Nobody wants anything flown in this. Very sensible. Sit down and drip.',
    'It rains, and there is no work at the moment.',
  ],
  'dagny.free.evening.1': [
    'That’s the day done. Everybody’s in, and nobody’s shouting.',
    'In the evening. There is no more work today.',
  ],
  'dagny.free.evening.2': [
    'Nothing more tonight. Listen. That’s what it’s supposed to sound like.',
    'In the evening. There is no more work today, and it is quiet.',
  ],
  'dagny.free.evening.3': [
    'They’ve all gone to supper. I’d do the same, if I’d thought of supper.',
    'In the evening. Nobody calls on the radio any more.',
  ],

  'dagny.warn.vortex': [
    'That’s your own wind pushing you down! Nose forward, fly out of it!',
    'Shouted. Coming straight down too fast, the rotor stirs its own air and stops holding you up.',
  ],
  'dagny.warn.torque': ['Easy on the lever. That gearbox is older than the war.'],
  'dagny.warn.high.1': ['You’re high. There are guns on both ridges, and they’re bored. Come down a bit.'],
  'dagny.warn.high.2': ['That’s a long way up. Anybody with a rifle and a grudge can see you. Come down.'],
  'dagny.warn.high.3': ['If I can see you from here, so can they. Lower.'],
  'dagny.warn.high.4': [
    'You can see the whole valley from up there. It works the other way round, too. Lower.',
  ],
  'dagny.warn.high.5': ['You’re the only thing in that sky. I’d rather you weren’t. Come down a bit.'],
  'dagny.warn.fuel': ['You’re low on fuel. Land before she decides to.', 'She is the helicopter.'],

  'dagny.hay': [
    'I can hear hay. That’s somebody’s whole summer on a stick, and you’re blowing on it. Go round.',
    'The wind from the rotor scatters a haycock: hay hung on a pole to dry. She hears it rustle over the radio.',
  ],
  'dagny.hay.again': [
    'That’s {count, number} now. Farmers can count, you know. It’s most of what they do in winter.',
    'The number of haycocks and sheaves the pilot has ruined, 9 or more.',
  ],
  'dagny.hay.many': [
    'I’ve had a letter about the hay. It’s not a nice letter. There’s a drawing.',
    'About the many haycocks the pilot has ruined.',
  ],
  'dagny.sheep': [
    'I can hear sheep. They had nowhere to be all day, and now they do. Go round them.',
    'The noise of the helicopter has frightened a flock. She hears them bleat over the radio.',
  ],
  'dagny.sheep.again.1': [
    'Sheep again. They get one thought a day, and you’ve just used it up.',
    'The helicopter has frightened another flock.',
  ],
  'dagny.sheep.again.2': [
    'Somewhere behind you there’s a shepherd learning new words.',
    'The words are swear words. The helicopter has frightened a flock.',
  ],
  'dagny.sheep.again.3': [
    'Those are people’s socks you’re chasing. A bit higher, and they won’t even look up.',
    'Socks are knitted from the wool of the sheep. Sheep don’t mind a helicopter that flies high.',
  ],
  'dagny.sheep.again.4': [
    'I can hear bleating. I hope that’s sheep.',
    'The helicopter has frightened another flock. She hears them over the radio.',
  ],
  'dagny.sheep.again.5': [
    'They’ll run uphill until somebody tells them to stop, and nobody’s there. Keep off them.',
    'The helicopter has frightened a flock of sheep.',
  ],
  'dagny.sheep.again.6': [
    'You’re not a dog. Leave the sheep to somebody who is.',
    'The helicopter has frightened a flock. A sheepdog would be allowed to chase them.',
  ],
  'dagny.scarecrow': [
    'Was that a scarecrow? It had one job, and it was better at it than you.',
    'The wind from the rotor tipped over a scarecrow.',
  ],

  'dagny.dusk.1': [
    'You’re losing the light. The wires are staying where they are.',
    'The sun is about to set. A telegraph runs beside the road, and its wires are hard to see.',
  ],
  'dagny.dusk.2': ['Sun’s going. Look at it once, then look at your fuel.'],
  'dagny.dusk.3': [
    'That’s the last of the sun. From now on, it’s you and the lamp.',
    'The lamp of the helicopter.',
  ],
  'dagny.dusk.4': [
    'It’s getting dark down here. Is it getting dark up there? Come down before you’ve answered.',
  ],
  'dagny.dawn': [
    'That’s the sun. Somebody must have paid the bill.',
    'The sun comes up as if by electricity.',
  ],
  'dagny.light': [
    'Lights on. Good. Now I can see what I’m worried about.',
    'The pilot has switched on the light of the helicopter, at night, near the camp.',
  ],
  'dagny.late.1': ['Go to bed. The valley will still be broken in the morning.', 'It is late at night.'],
  'dagny.late.2': ['It’s the middle of the night. Even the owls have knocked off.'],
  'dagny.paid.night': [
    'A fifth more, because it was dark. I’ve been sitting in the dark for free.',
    'Whoever pays gives a fifth more for a delivery at night.',
  ],

  'dagny.rain.ahead': [
    'See that grey curtain? That’s rain. Go round it, or go through and get the windows washed.',
    'A shower between the helicopter and where it is going.',
  ],
  'dagny.rain.push': [
    'Feel that shove? A shower breathes out before it spits.',
    'The air that comes down with the rain runs out in front of it, and has just hit the helicopter.',
  ],
  'dagny.rain.on': [
    'That rattle’s only water on the roof. Slow down if you can’t see what you’re about to meet.',
    'The helicopter flies through heavy rain for the first time.',
  ],
  'dagny.rain.home': [
    'It’s raining here now. You’ll find me under the one dry bit.',
    'To the pilot on the way home. She stands under an awning.',
  ],
  'dagny.rain.camp.1': ['There goes the fire. I was very nearly warm.', 'Rain has put out the camp fire.'],
  'dagny.rain.camp.2': ['It’s raining. That’s the truck washed for the year.', 'Their truck is very old.'],
  'dagny.rain.camp.3': [
    'Listen to that. It’s the best thing about a tent. It’s also the only thing.',
    'The sound of rain on canvas.',
  ],

  'dagny.wires': [
    'Mind the poles. Where there’s a pole there’s a wire, and you won’t see the wire. Cross above a pole.',
    'A dead telegraph line runs beside the road. Pilots who fly low run into the wires. Above a pole you are sure to clear them.',
  ],
  'dagny.wires.cut': [
    'That was the telegraph. It hasn’t said a word in four years, and you still managed to interrupt it.',
    'The helicopter has cut a wire of a telegraph that has been dead for four years.',
  ],
  'dagny.wires.cut.again': [
    'That’s {count, number} wires. If anybody ever mends that line, I’m sending them to you.',
    'The number of telegraph wires the pilot has cut so far, 5 or more.',
  ],
  'dagny.wires.live': [
    'Four years those wires were dead. You found the one that isn’t.',
    'The pilot has cut a telegraph wire that somebody had just mended.',
  ],
  'dagny.wires.live.again': [
    'Another live one. I’m told you can see them from above. That’s where I’d be.',
    'The pilot has cut a mended telegraph wire again. To see them from above, fly higher.',
  ],

  'dagny.rattle': [
    'Something’s rattling that wasn’t. Bring her home, shut her down, and I’ll look at it with a hammer.',
    'The helicopter is damaged. Dagny mends it at the camp while the engine is off.',
  ],
  'dagny.rattle.bad.1': [
    'That’s smoke, and it’s yours. Come home. Gently. No, more gently than that.',
    'The helicopter is badly damaged and trails smoke.',
  ],
  'dagny.rattle.bad.2': [
    'I can hear parts of her arguing. Bring her in before one of them wins.',
    'The helicopter is badly damaged. She/her is the helicopter.',
  ],
  'dagny.mend.1': [
    'Leave her off. I’m coming over with the hammer.',
    'The engine is off, and Dagny comes to mend it.',
  ],
  'dagny.mend.2': [
    'What did you hit this time? No, don’t tell me. I’ll see it when I get there.',
    'Dagny comes over to mend the helicopter.',
  ],
  'dagny.mend.bad.1': [
    'That’s not a dent. That’s a confession. Sit still, this takes longer.',
    'The helicopter is badly damaged. Dagny comes to mend it.',
  ],
  'dagny.mend.bad.2': [
    'You flew that? Here? On purpose? Leave her off. I’m fetching the big hammer.',
    'The helicopter is badly damaged. Dagny comes to mend it.',
  ],
  'dagny.mended.1': [
    'There. Everything that fell off is back on, and some of it fits. {cost, number} for parts.',
    'The helicopter is mended. The number is money.',
  ],
  'dagny.mended.2': [
    'Done. {cost, number} for rivets and tin. The swearing was free.',
    'The helicopter is mended. The number is money.',
  ],
  'dagny.mended.3': [
    'She’ll fly. {cost, number}, and you owe me a hammer handle.',
    'The helicopter is mended. The number is money.',
  ],
  'dagny.mend.cut.1': [
    'My head was in there! Fine. She’s half mended, and I’m half deaf.',
    'The pilot started the engine while Dagny was still mending it.',
  ],
  'dagny.mend.cut.2': [
    'Warn me before you do that! Whatever’s still loose stays loose, then.',
    'The pilot started the engine while Dagny was still mending it.',
  ],

  'dagny.crash': [
    'Larkspur to pilot. Larkspur to pilot. Say something rude so I know you’re alive.',
    'She is worried and will not admit it.',
  ],
  'dagny.crash.water': [
    'You’re in the river. Of all the places to park. Get out of there and wave at somebody.',
  ],
  'dagny.crash.wire': [
    'It was the wires, wasn’t it. It’s always the wires. Sit still. Somebody’s coming.',
    'The helicopter flew into telegraph wires and crashed.',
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
