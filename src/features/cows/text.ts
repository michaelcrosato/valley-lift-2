import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Five cows come down from a mountain under a helicopter, one a day. Runa has been alone with them since May and talks to
 * the pilot as she talks to a cow: short, calm, and without ever being surprised. Over the pilot's radio she can hear the
 * bell of the one who hangs there, and a bell tells her everything. Dagny is blunt and dry. Tilda is eleven, takes what
 * people say at its word, and ends with "over".
 */
const text = defineText({
  'cows.duchess': ['Duchess', 'The name of a cow.'],
  'cows.feather': ['Feather', 'The name of a cow. She is by far the heaviest of them.'],
  'cows.tuesday': ['Tuesday', 'The name of a cow, after the day of the week.'],
  'cows.skylark': [
    'Skylark',
    'The name of a cow, after the bird that sings high up. She is afraid of heights.',
  ],
  'cows.pardon': ['Pardon', 'The name of a cow. She kicks, and is sorry afterwards.'],

  'cows.title': ['{cow} comes down', 'The title of a job. A cow is flown down from her mountain pasture.'],
  'cows.brief.duchess': [
    'Runa has five cows on a mountain, and no track. In three weeks it snows there. She wants them flown down, one at a time. I’ve read that twice, and it does say cows. Duchess goes first. She minds the least.',
    'Typed on a job slip by Dagny.',
  ],
  'cows.brief.feather': [
    'The next one. Feather is the heaviest of the five by a long way. Runa says she has large bones. You’ll lift her, but you won’t lift her quickly.',
    'Typed on a job slip by Dagny.',
  ],
  'cows.brief.tuesday': [
    'Tuesday. Runa says she can’t bear hanging about, and spins if she has to. I’d like to meet that cow.',
    'Typed on a job slip by Dagny.',
  ],
  'cows.brief.skylark': [
    'Skylark is afraid of heights. Keep her close to the grass, all the way down. There’s a step in that mountain, so have a look on the way up at how you’ll get her round it.',
    'Typed on a job slip by Dagny. The step is a cliff across the slope.',
  ],
  'cows.brief.pardon': [
    'The last one. Pardon kicks. Runa has a bruise for every month of the year. It isn’t you, and it passes. Hold still until it does.',
    'Typed on a job slip by Dagny.',
  ],
  'cows.terms': [
    '{litre, number} for each litre of milk that’s still in her, and {fence, number} for inside the fence',
    'What is paid on top. A frightened cow loses milk.',
  ],
  'cows.fact.load': ['{cow}, {kg, number} kilos, alive', 'What the job is about. She hangs in a sling.'],
  'cows.common': ['The common beside Sorrel', 'A fenced meadow next to the town.'],
  'cows.sling': ['Runa and the sling', 'Something to hover over: a cow in a sling, and a woman with a pole.'],
  'cows.risk.duchess': ['Swinging and turning sour the milk. {cow} takes it better than the others'],
  'cows.risk.feather': ['{cow} needs nearly all the lift there is. Nothing sudden'],
  'cows.risk.tuesday': ['Hover with {cow}, and she spins. Keep moving'],
  'cows.risk.skylark': ['More than forty metres of air under {cow} is too much for her'],
  'cows.risk.pardon': ['{cow} kicks when she leaves the ground, and whenever she swings'],

  'cows.goal.up': ['Fly up to Arnica. {cow} is standing in her sling', 'What to do next. Arnica is a place.'],
  'cows.goal.hover': [
    'Hover low over {who}. The ring gets hooked on from below',
    'What to do next. Somebody stands there with the ring of the sling on a pole.',
  ],
  'cows.goal.fly': ['Fly {cow} down to the common beside Sorrel', 'What to do next.'],
  'cows.goal.let': ['Let go of the line', 'What to do next, once the cow stands on the ground.'],
  'cows.goal.swings': ['{cow} is swinging. Let the line hang straight'],
  'cows.goal.turns': ['{cow} is turning. Fly ahead, and the air stops her'],
  'cows.goal.rushes': ['Too fast for {cow}. Slow down'],
  'cows.goal.high': ['Too high for {cow}. Stay close to the grass'],
  'cows.goal.hangs': ['{cow} can’t stand hovering. Fly on'],
  'cows.goal.kicks': ['{cow} is kicking. Hold still until it’s over'],
  'cows.goal.home': ['Fly home to {place}', 'What to do next.'],

  'cows.slip.down': ['{cow}, on her feet', 'A line on a pay slip: for bringing the cow down.'],
  'cows.slip.milk': [
    '{n, plural, one {# litre} other {# litres}} of milk, {litre, number} each',
    'A line on a pay slip.',
  ],
  'cows.slip.fence': ['Inside the fence', 'A line on a pay slip: for where the cow was set down.'],

  'cows.keeps.air': [
    'Nobody drops a cow. Set her down first',
    'The button for letting go was pressed while a cow hangs in the air under the helicopter.',
  ],
  'cows.keeps.here': [
    'She can’t stay here. Take her to the common beside Sorrel',
    'The button for letting go was pressed while the cow stands somewhere on the way.',
  ],

  'cows.call.1': [
    'Arnica to Larkspur. I’ve put Duchess in a sling. I’ve told her it’s only a rope, and somebody kind at the top of it.',
    'Duchess is a cow.',
  ],
  'cows.call.2': ['You want a cow flown. Under a helicopter.'],
  'cows.call.3': ['Five. But one a day. They don’t like to be rushed.'],
  'cows.call.4': ['… My mother wanted me to be a dentist.'],
  'cows.call.duchess': ['Duchess is standing in her sling again. She’s forgiven you. Cows do that by lunch.'],
  'cows.call.feather': [
    'Feather’s next. She was very small when I named her.',
    'Feather is a very heavy cow.',
  ],
  'cows.call.tuesday': [
    'Tuesday’s ready. She can’t stand waiting, and the air is nothing but waiting. So hook her on, and go.',
    'Tuesday is a cow.',
  ],
  'cows.call.skylark': [
    'It’s Skylark today. She’s afraid of heights. Yes, I know. She lives on a mountain, but it’s under her feet.',
    'Skylark is a cow.',
  ],
  'cows.call.pardon': [
    'There’s only Pardon left. She kicks. Then she’s sorry for an hour, and she means it, and then she kicks.',
    'Pardon is a cow.',
  ],
  'cows.call.again.1': ['She’s in her sling again. She doesn’t remember a thing. I do.'],
  'cows.call.again.2': [
    'We’re ready when you are. She’s chewing. I’ve told her it’ll be different this time.',
  ],
  'cows.take': [
    'Good. I’ll stand beside her with the ring on a pole. You come down right over me, and the rest is mine.',
    'The ring at the end of the sling goes into the hook of the helicopter.',
  ],
  'cows.take.again.1': ['Good. I’ll tell her.'],
  'cows.take.again.2': ['Good. She’s had her breakfast, and so have I. Hers was longer.'],
  'cows.take.again.3': ['Come up, then. I’ll comb her.'],
  'cows.nag': ['She keeps looking at the sky. I don’t know what to tell her.'],
  'cows.there.1': ['There you are. They heard you before I did. They always do.'],
  'cows.there.2': ['I see you. So does she. She’s stopped chewing, but only to be polite.'],
  'cows.there.3': ['That’s you. Come in slowly, from the front. Never come up behind a cow.'],

  'cows.lower.1': ['Down. Down a bit. Good. Good. Down.'],
  'cows.lower.2': ['Lower. She won’t bite you.'],
  'cows.lower.3': ['Come down to me. The pole’s as long as it is.'],
  'cows.higher.1': ['Up! I like my head where it is.'],
  'cows.higher.2': ['Higher. Up you go. Up.'],
  'cows.still.1': ['Stand. Stand still. … There.'],
  'cows.still.2': ['Easy, now. Stop shifting about.'],
  'cows.ahead.1': ['Walk on. A step. And another.'],
  'cows.ahead.2': ['Forward. Come on, girl. … Sorry. Habit.'],
  'cows.back.1': ['Back. Back up. Good.'],
  'cows.back.2': ['Back a step.'],
  'cows.left.1': ['Over to your left. Go on.'],
  'cows.left.2': ['Left. Come over.'],
  'cows.right.1': ['To your right a bit. There’s a good helicopter.'],
  'cows.right.2': ['Right. Over. Over.'],
  'cows.kneel.1': [
    'Or lie down next to her, if that’s easier. I can hook you on from the grass just as well.',
  ],
  'cows.kneel.2': [
    'My arms are getting shorter. Sit down in the grass beside us, and I’ll do it from there.',
    'She has held up the hook for a long time. The helicopter can land as well.',
  ],
  'cows.kneel.3': [
    'She’s lost interest. Put yourself down next to her. She likes company.',
    'The cow. The helicopter hovers for too long, and can land as well.',
  ],
  'cows.hooked.1': ['She’s on. Now go up like smoke. Straight, and no hurry.'],
  'cows.hooked.2': ['That’s her. Take up the line gently. It ends in somebody.'],
  'cows.hooked.3': ['On. Up you go, my love. … The cow, I mean.'],

  'cows.lifted.duchess': ['Look at that. She’s flying. She hasn’t even swallowed.', 'The cow was chewing.'],
  'cows.lifted.feather': ['You sank at the knees just now. So did I, when she stood on my foot.'],
  'cows.lifted.tuesday': ['Now go! Go on. Don’t stand about with her. She’s bored already.'],
  'cows.lifted.skylark': ['Keep her low. Follow the grass down, as if you were walking it.'],
  'cows.lifted.pardon': ['There she goes. Hold still. It passes. … Pardon! Say you’re sorry.'],
  'cows.kept': ['Did you just try to let go of a cow?'],

  'cows.mood.swings.1': [
    'I can hear her bell in your radio. She’s swinging. Let the line hang straight first.',
  ],
  'cows.mood.swings.2': ['That’s a swinging bell. Ease off. Wait for her.'],
  'cows.mood.turns.1': ['She’s going round, isn’t she? Fly on a little. The air holds her straight.'],
  'cows.mood.turns.2': ['Round and round. She’ll be sick. Fly ahead with her.'],
  'cows.mood.rushes.1': ['Too fast. I can’t hear the bell for the wind. Cows walk.'],
  'cows.mood.rushes.2': ['Slow down. Nobody’s behind you.'],
  'cows.mood.high.1': ['She’s looked down. Get lower. Closer to the grass.'],
  'cows.mood.high.2': ['That’s too high for her. Down, along the slope.'],
  'cows.mood.hangs.1': ['Don’t hang about with her! Go somewhere. She doesn’t mind where.'],
  'cows.mood.hangs.2': ['She’s waiting, and she hates it. Fly on.'],
  'cows.kicks.1': ['That’s kicking. Hold still. She stops when her legs are tired.'],
  'cows.kicks.2': ['Now she’s cross. Hold it. Hold it. That’s milk going sour.'],
  'cows.kicks.3': ['Let her kick. There’s nothing up there to hit. … Is there?'],
  'cows.calm.1': ['There. That’s a chewing bell.'],
  'cows.calm.2': ['Better. Good. Both of you.'],
  'cows.calm.3': ['She’s forgotten it already. I wish I were a cow.'],

  'cows.near': [
    'There’s a cow coming. I’ve told everybody. They asked which way, and I said from above. Over.',
    'Tilda in the town sees the helicopter with the cow under it.',
  ],
  'cows.near.again.1': ['Here comes the next cow. You can hear the bell before you hear you. Over.'],
  'cows.near.again.2': ['We’re all at the fence. Oleg’s brought a stool. Over.'],
  'cows.near.again.3': ['I can see her legs. All four. Over.'],
  'cows.near.again.4': ['The others have seen her. They look as if they’d never done it themselves. Over.'],

  'cows.down.duchess': [
    'She’s down. She’s looked at all of us, one after the other, and now she’s eating. Over.',
  ],
  'cows.down.feather': ['Feather’s down. I felt it in my shoes. Over.', 'Feather is a very heavy cow.'],
  'cows.down.tuesday': ['Now we’ve got Tuesday every day. Over.', 'Tuesday is a cow.'],
  'cows.down.skylark': [
    'Skylark’s down. She’s got her nose in the grass, and she won’t let go of it. Over.',
    'Skylark is a cow who is afraid of heights.',
  ],
  'cows.down.pardon': [
    'That’s Pardon. She’s leaning on the fence, and the fence is leaning too. Over.',
    'Pardon is a cow.',
  ],
  'cows.down.out.1': ['She’s outside the fence. She’s looking at it as if it were our mistake. Over.'],
  'cows.down.out.2': ['That’s next to the common. She says she’ll walk. Over.'],

  'cows.thanks.1': ['One down. There’s less to milk tonight. I didn’t think I’d mind.'],
  'cows.thanks.2': ['That was a cow. I’ve typed it on the slip, and it still looks wrong.'],
  'cows.thanks.again.1': ['It’s getting quiet up here. I hear the stove now.'],
  'cows.thanks.again.2': [
    'She’s settled in, Yara says. She’s eaten a glove.',
    'Yara is the doctor in the town below.',
  ],
  'cows.thanks.again.3': ['The others stood at the rim and watched her go. Then they had a drink of water.'],
  'cows.last.1': [
    'That was all of them. I’ve swept the hut, and the horn’s on its nail. I’m coming down too.',
  ],
  'cows.last.2': ['Shall I send the helicopter?'],
  'cows.last.3': ['No, thank you. I’ve seen how you do it. I’ll walk.'],
  'cows.lost.1': ['She’s on her feet. I can see her from here. She’s eating. Are you on yours?'],
  'cows.lost.2': ['Nothing’s broken that gives milk. I’ll fetch her. Look after yourself.'],

  'cows.butter': ['There’s butter. On a roll. I’ve eaten four of them, to be certain.'],
  'cows.valley.1': [
    'Good evening, they say down here. To each other! All day long. It takes some getting used to.',
  ],
  'cows.valley.2': ['They don’t look up any more when you come. I think they’re a bit proud.'],
  'cows.valley.3': ['Tilda wants to know which end is the front. I said that depends on the day.'],
  'cows.valley.4': ['My sister talks in her sleep. The cows never did.', 'Her sister is the doctor.'],
  'cows.valley.5': ['I still wake up at five. So does Pardon. We don’t discuss it.', 'Pardon is a cow.'],
});

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
export default text;
