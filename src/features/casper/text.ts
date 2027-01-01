import { defineText, type TextOf } from '#text/messages.ts';

/**
 * A passenger nobody may see. Casper is nineteen, polite, thin, and funnier than he means to be. Ylva, on the bridge, is his
 * sister. Hedda, in Sorrel, is their mother: she never speaks on the radio, she shouts behind Tilda, who is eleven. Dagny
 * pretends that none of this is happening.
 *
 * All of these are heard while flying, so keep them short.
 */
const text = defineText({
  'casper.name': [
    'Casper Teske',
    'Nineteen. The son of Hedda Teske in Sorrel, and the brother of Ylva on the bridge.',
  ],
  'casper.role': [
    'Not here',
    'Small line under his name when he speaks. He is in hiding, so officially he is not here.',
  ],
  'casper.role.home': [
    'Home',
    'Small line under his name when he speaks, once he is. It used to say “Not here”.',
  ],
  'casper.role.door': ['In your door', 'The same, when he sits in the open door of the helicopter.'],
  'casper.role.camp': ['By the fire', 'The same, when he waits at the camp.'],

  'casper.home.title': ['A passenger, after dark'],
  'casper.home.brief': [
    'One passenger for Sorrel. He can’t be seen, and he can’t pay. Six Arch would ask who he is, so give them nothing to ask about: lights off until you’re past the bridge.',
    'Typed on a job slip by Dagny. Six Arch is a bridge with a guard on it.',
  ],
  'casper.home.rider': ['Nobody, with a basket', 'Who comes along on this job. Nobody may know who he is.'],
  'casper.home.risk': ['Six Arch. No lights, and not too close.', 'The bridge, and the guard on it.'],
  'casper.home.jar': [
    'From a jar with his name on it',
    'A line on the pay slip. His mother had been saving up for the day he comes home.',
  ],
  'casper.hint': ['{lamp} Lights off', 'A hint at night. {lamp} is the picture of a button.'],
  'casper.hint.on': ['{lamp} Lights on', 'A hint at night. {lamp} is the picture of a button.'],

  'casper.moths': [
    'Hedda’s window is the one that’s always lit. She says it’s for the moths. Over.',
    'Tilda, at night. The light is for her son, who has been gone for two years. Tilda believes the moths.',
  ],
  'casper.biscuits': [
    'Stay up tonight. I’ve got something that won’t wait for daylight. It’s eating my biscuits.',
    'Dagny. She is hiding somebody in a tent and does not want to say so on the radio.',
  ],
  'casper.call': [
    'Come home, your supper’s getting cold. …Yes, I know we don’t have supper. Come home.',
    'Dagny. She has a secret job and does not want to say so on the radio.',
  ],
  'casper.call.again': [
    'Supper’s cold again. It’s the same supper. Come home.',
    'Dagny. The secret job from last night is still waiting.',
  ],
  'casper.offer.1': [
    'There’s somebody in the second tent. He walked in this morning with his hands up and asked whose side we’re on.',
  ],
  'casper.offer.2': [
    'I said breakfast. He’s Hedda’s boy, in the wrong coat for this side of the valley. He has to get home without being seen.',
    'He wears the coat of a government soldier. The rebels hold this side of the valley.',
  ],
  'casper.offer.later': [
    'He’s still in the tent, it’s dark again, and the biscuits are gone. Get him home.',
    'The next night.',
  ],
  'casper.offer.again': [
    'He still wants to go home. I told him about last time. He says he’s had worse lifts.',
    'After you crashed, or gave up on the job.',
  ],
  'casper.withdrawn': [
    'It’s getting light. Never mind. He’ll stay another day, and so will his appetite.',
    'It is almost morning, and too late to fly him without being seen.',
  ],
  'casper.take': [
    'Not a word on the radio. Half the valley’s listening, and the other half’s Tilda. Lights off before the bridge.',
    'You took the job.',
  ],
  'casper.dropped': [
    'Fine. Then you tell him. He’s sitting right there, with a cat.',
    'You gave up on the job.',
  ],
  'casper.cat': [
    'The basket is Corporal. She’s a cat. She outranks me.',
    'Corporal is the name of the cat, and a rank in the army. He was a private.',
  ],
  'casper.nobody': [
    'Larkspur, closing down for the night. Nobody’s flying. Goodnight, nobody.',
    'Dagny, for anybody who listens in. She means you.',
  ],
  'casper.up': [
    'I’m not a deserter, you know. The Authority gave me a granary to guard. Then it forgot about the granary.',
    'The Basin Authority is the old government, and he was made to be a soldier for it.',
  ],
  'casper.crash.1': [
    'Larkspur to pilot. There was nobody in there with you, and I’d like him to answer me.',
    'After a crash with him aboard. Officially he is not there.',
  ],
  'casper.crash.2': ['I’m all right. Corporal isn’t speaking to either of us.', 'Corporal is his cat.'],

  'casper.gorge.1': [
    'That’s the river, so the bridge is next. Lights out, please, and give it plenty of room.',
  ],
  'casper.gorge.2': [
    'The one with the rifle is my sister. She thinks I’m dead, or worse. Worse is Authority.',
    'She is with the rebels. He was made to serve the government, the Basin Authority.',
  ],
  'casper.gorge.dark.1': [
    'The bridge is next. Your lights are off already. …You’ve done this before.',
    'You had switched the lights off before he asked.',
  ],
  'casper.gorge.dark.2': [
    'The one with the rifle is my sister. She thinks I’m dead, or worse. Worse is Authority.',
    'She is with the rebels. He was made to serve the government, the Basin Authority.',
  ],
  'casper.hail': [
    'Helicopter, this is Six Arch. You’re up late. What have you got in there?',
    'Ylva, on guard. She has seen the lights.',
  ],
  'casper.hail.truth': ['Your brother', 'What you can answer. All of the truth.'],
  'casper.hail.half': ['A passenger', 'What you can answer. Only half of the truth.'],
  'casper.answer.truth.1': ['Say again.', 'Ylva has just heard that her brother is in there.'],
  'casper.answer.truth.2': ['It’s me. Don’t shoot. Mother would be furious.'],
  'casper.answer.truth.3': ['…You owe me a bicycle. Go on. Go!', 'She is trying not to cry.'],
  'casper.answer.half.1': ['Passengers have names. Go on, then. I’ll find out. I always find out.'],
  'casper.answer.half.2': ['She does, you know. She found out about the bicycle.'],
  'casper.answer.silence.1': [
    'All right, I’ll guess. …No. I don’t want to guess. Go.',
    'You did not answer. She thinks of her brother, and that he may be dead.',
  ],
  'casper.answer.silence.2': ['That’s the nicest she’s been to me in years.'],
  'casper.heard': [
    'We heard! Everybody heard! Hedda is outside already and she hasn’t got any shoes on! Over!',
    'The whole town listens to the radio.',
  ],
  'casper.goose': [
    'She never could tell birds apart.',
    'His sister has just written the helicopter down as a goose, because it flew past without lights.',
  ],
  'casper.pressed': [
    'What did you press? Press it again.',
    'You switched the lights on while his sister could still see them.',
  ],
  'casper.secret': ['Yes. Tell her yes.', 'Tilda has just asked whether you are a secret.'],
  'casper.lights': ['She can’t see us from here. You can have your lights back.'],
  'casper.near': [
    'That’s our house. There’s a light on. …She never used to leave a light on.',
    'His mother has left it on every night since he was taken away.',
  ],
  'casper.near.awake': [
    'They’re all up. All of them. …I was going to come in by the back.',
    'The whole town is awake and has lit its lamps, because of him.',
  ],
  'casper.down': ['Two years. …What do you say, after two years?'],
  'casper.seen': ['That’s Casper. That’s Casper! Hedda! HEDDA! Over!', 'Tilda sees him get out.'],
  'casper.seen.cat': ['He’s got a cat! Nobody said there was a cat! Over!', 'Tilda sees him get out.'],
  'casper.paid': [
    'She paid you? From a jar with his name on it? …Take it. She’ll throw it at you otherwise.',
    'Dagny, about his mother.',
  ],

  'casper.told': [
    'Casper is home! Hedda hit him with a spoon, and then she hugged him for a really long time! Over!',
  ],
  'casper.told.round.1': ['Casper is what? Since when? Nothing’s come past here.'],
  'casper.told.round.2': ['He says there’s more than one way round a sister. Over.'],
  'casper.told.round.3': ['Tell him I’m coming on Sunday. He can try that on Sunday.'],
  'casper.told.goose.1': ['Casper is what? Since when? …How?'],
  'casper.told.goose.2': [
    'He says by goose. Over.',
    'His sister had written the helicopter down as a goose, because it flew past without lights.',
  ],
  'casper.told.goose.3': ['Right. …I’ll leave it at goose, then.', 'In her list of what passed the bridge.'],
  'casper.told.truth.1': ['I know. Tell him I’m coming on Sunday, and I want my bicycle.'],
  'casper.told.truth.2': ['He says it’s in the river. Over.', 'The bicycle.'],
  'casper.told.truth.3': ['Tell him I’m coming on Saturday.'],
  'casper.told.half.1': ['So that was the passenger. You could have said.', 'To the pilot.'],
  'casper.told.half.2': ['He says sorry about your bicycle. Over.'],
  'casper.told.half.3': ['…Tell him it was too small anyway.'],
  'casper.told.silence.1': ['So I did guess right.', 'She had asked who was in there, and nobody answered.'],
  'casper.told.silence.2': ['He says sorry about your bicycle. Over.'],
  'casper.told.silence.3': ['…Tell him it was too small anyway.'],
  'casper.back': [
    'The tent’s empty. He folded the blankets. Nobody’s ever folded the blankets.',
    'Dagny, when you are back at the camp.',
  ],
  'casper.morning': [
    'Hedda’s light was out last night. It’s never out. Oleg went to check. She was asleep. Over.',
    'The morning after her son came home.',
  ],
  'casper.sunday': ['I went home on Sunday. He’s too thin. The cat isn’t.', 'Ylva, about her brother.'],
  'casper.stores': ['Casper carried half of that. Corporal supervised. Over.', 'Corporal is his cat.'],

  'casper.deed.truth': ['Said who was aboard when we asked', 'What the rebels remember about you.'],
  'casper.deed.half': ['Said it was only a passenger', 'What the rebels remember about you.'],
  'casper.deed.silence': [
    'Flew past at night and wouldn’t say with whom',
    'What the rebels remember about you.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
