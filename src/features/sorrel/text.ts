import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Tilda is eleven and was told not to touch the radio. She repeats what the grown-ups say behind her, takes everything
 * literally, and ends every line with "over", because Dagny told her to.
 */
const text = defineText({
  'places.sorrel': ['Sorrel', 'A small town, named after the red flower. Keep the name.'],

  'sorrel.tilda.name': ['Tilda'],
  'sorrel.tilda.role': ['Sorrel', 'The town she speaks for on the radio.'],
  'sorrel.hedda.name': ['Hedda Teske'],
  'sorrel.oleg.name': ['Oleg'],
  'sorrel.yara.name': ['Yara'],

  'sorrel.flour.title': ['Flour for Sorrel'],
  'sorrel.flour.brief': [
    'Open Hands heard Sorrel on the air. They had crossed it off their list. Two crates of flour and a bale of blankets, by way of sorry.',
    'Typed on a job slip by Dagny. Open Hands is an aid group.',
  ],
  'sorrel.flour.call.1': [
    'Larkspur, this is Sorrel, over. The flour is all gone, over. Oleg says I shouldn’t worry you. Over.',
  ],
  'sorrel.flour.call.2': ['Consider us worried. Over.'],
  'sorrel.flour.thanks': ['There’s a queue at the bakery already. It isn’t even open. Over.'],

  'sorrel.pump.title': ['A pump for Sorrel'],
  'sorrel.pump.brief': [
    'Their well pump gave up. Here is another that has only given up once. The tools are for when it does it again.',
    'Typed on a job slip by Dagny.',
  ],
  'sorrel.pump.call.1': ['Sorrel here. The pump made a noise, and now it doesn’t make any noise. Over.'],
  'sorrel.pump.call.2': ['That’s the wrong order. I’ll find you one. Over.'],
  'sorrel.pump.thanks': ['It goes thump, thump, thump. Everybody came to listen. Over.'],

  'sorrel.clock': [
    'Emil borrowed the tools, and the big clock goes now. It’s been ten to eight since I was seven. Over.',
    'The clock on the tower stopped four years ago.',
  ],

  'sorrel.stores.title': ['Stores for Sorrel'],
  'sorrel.stores.brief': [
    'Flour, blankets and what the doctor asked for. Heavy, dull, and the reason a town is still a town.',
    'Typed on a job slip by Dagny.',
  ],
  'sorrel.stores.call.1': ['Sorrel to Larkspur. I have a list. It’s quite long. Are you sitting down? Over.'],
  'sorrel.stores.call.2': ['It’s Tilda. We’ve run out again. It’s because everybody keeps eating. Over.'],
  'sorrel.stores.call.3': ['Larkspur, Hedda says we need nothing. Oleg says we need everything. Over.'],
  'sorrel.stores.call.4': ['The list’s got two pages now. One of them only says flour. Over.'],
  'sorrel.stores.call.5': [
    'Oleg turned the flour sack inside out, and there was a bit more. He did it twice. Over.',
    'The baker has run out of flour.',
  ],
  'sorrel.stores.gone': [
    'Never mind Sorrel’s list. They’ll manage until the next one. They’ve had practice.',
    'Dagny. The pilot has not taken the job for so long that it is too late in the day for it.',
  ],
  'sorrel.stores.thanks.1': ['That’s all of it. Everybody says thank you, all at once. Over.'],
  'sorrel.stores.thanks.2': ['We counted it twice, because it was nice to count. Over.'],
  'sorrel.stores.thanks.3': ['Yara says you can come back any time. She doesn’t say that a lot. Over.'],
  'sorrel.stores.thanks.4': ['Oleg shook hands with the sacks. Over.', 'Oleg is the baker, and it is flour.'],

  'sorrel.shelves.title': [
    'Everything but flour',
    'A delivery to Sorrel. The baker there has more than enough flour for once.',
  ],
  'sorrel.shelves.brief': [
    'Sorrel has flour. It has asked me to write down that it has flour. What it hasn’t got is batteries, nails, and anything for a cough.',
    'Typed on a job slip by Dagny.',
  ],
  'sorrel.shelves.call.1': [
    'We don’t need any flour! Oleg said I’ve got to say that. We need everything else. Over.',
  ],
  'sorrel.shelves.call.2': [
    'The batteries are nearly flat. I only said goodnight to everybody once. Twice. Over.',
    'The town’s radio runs on batteries.',
  ],
  'sorrel.shelves.call.3': [
    'Hedda wants nails and Yara wants cough mixture. The cat wants fish, but I said I’d ask last. Over.',
  ],
  'sorrel.shelves.call.4': ['There’s no more soap. I don’t mind. Hedda minds. Over.'],
  'sorrel.shelves.call.5': [
    'Yara says the cough’s been all the way round, and now it’s starting again. Over.',
    'Yara is the doctor.',
  ],
  'sorrel.shelves.call.6': [
    'It’s a very short list today. It only says “please”. The rest’s on the back. Over.',
  ],
  'sorrel.shelves.thanks.1': [
    'Yara’s put the medicine on the top shelf, so I can’t reach it. I can reach it. Over.',
  ],
  'sorrel.shelves.thanks.2': ['It’s all in the cellar. Nothing’s allowed to stand next to the flour. Over.'],
  'sorrel.shelves.thanks.3': ['Somebody’s hammering already. They say thank you, in between. Over.'],
  'sorrel.shelves.thanks.4': ['Hedda’s found soap in there, and now she’s looking at me. Over.'],
  'sorrel.shelves.thanks.5': [
    'The nails are for the roof. Oleg says he’ll go up when it’s stopped being so high. Over.',
  ],

  'sorrel.near.1': ['I can see you! I can see you! Over!'],
  'sorrel.near.2': ['I heard you before I saw you. Everybody did. The hens did. Over.'],
  'sorrel.near.3': ['Oleg says a bit to the left. No. The other left. Over.'],
  'sorrel.near.4': ['Oleg’s waving. I told him you can’t wave back. …Can you wave back? Over.'],
  'sorrel.near.5': ['Everybody’s holding their hats. That’s how I know it’s you. Over.'],
  'sorrel.near.6': ['You’re this big! I’m showing you with my fingers. Now you’re this big! Over!'],
  'sorrel.near.7': ['I’ve told everybody you’re coming. They knew. I told them again. Over.'],

  'sorrel.near.dark': ['I can see your light! It’s like a star, but loud. Over.', 'At night.'],
  'sorrel.near.hidden': [
    'I can hear you but I can’t see you. Are you a secret? Over.',
    'At night. The helicopter comes with its lights off.',
  ],
  'sorrel.near.fog': [
    'I can hear you! I can’t see you! Oleg just said good morning to the well. Over.',
    'The town lies in thick fog. Oleg took the well for a person.',
  ],
  'sorrel.near.fog.again.1': [
    'It’s like being inside a pillow. Follow the noise. That’s us. Over.',
    'The town lies in thick fog. Somebody there makes a noise so that the pilot can find it.',
  ],
  'sorrel.near.fog.again.2': [
    'Hedda says nobody goes past the well until it lifts. I went to the well. Over.',
    'It is the fog that lifts.',
  ],
  'sorrel.fog.call.1': [
    'Sorrel, this is Larkspur. Can you see your tower?',
    'Dagny asks because of the fog.',
  ],
  'sorrel.fog.call.2': [
    'No. But I know where it is. Over.',
    'Tilda takes the question literally: there is thick fog, and she cannot see the tower.',
  ],
  'sorrel.near.rain': [
    'It’s raining here. I’ve got a yellow coat, so you can’t miss me. Over.',
    'She waits outside for the helicopter.',
  ],
  'sorrel.near.rain.again.1': [
    'Everybody’s gone in. I stayed out. Somebody has to wave. Over.',
    'It is raining in the town.',
  ],
  'sorrel.near.rain.again.2': [
    'Hedda says rain is good for tomatoes. I asked if it’s good for me. She’s thinking. Over.',
    'It is raining in the town.',
  ],
  'sorrel.rain.call.1': ['Sorrel, what’s the sky doing over there?', 'Dagny asks because of the rain.'],
  'sorrel.rain.call.2': [
    'It’s doing rain. It’s very good at it. Over.',
    'Tilda takes the question literally.',
  ],
  'sorrel.rain.down': [
    'You’re all shiny! You should always be wet. Over.',
    'The helicopter has landed in the rain.',
  ],
  'sorrel.pan': [
    'Hedda is hitting a pan. She isn’t angry. It’s so you can find us. Over.',
    'Hedda strikes a frying pan in the fog so that the pilot can find the town by ear.',
  ],
  'sorrel.bell': [
    'That’s the real bell! Emil is pulling the rope. He says fly to it, not into it. Over.',
    'The bell in the tower rings so that the pilot can find the town in the fog.',
  ],
  'sorrel.bell.again.1': [
    'The bell’s going, and Oleg took his hat off. I told him it’s only for you. Over.',
    'Oleg thought that it rang for something solemn. It rings so that the pilot can find the town in the fog.',
  ],
  'sorrel.bell.again.2': [
    'Emil says slow is far and fast is near. My arms would fall off. Over.',
    'Emil pulls the rope of the bell faster the closer the helicopter comes.',
  ],
  'sorrel.bell.oleg': [
    'Oleg is on the rope today. Hedda says he rings it like a man who wants his dinner. Over.',
    'Emil, who usually rings the bell in the fog, is away. The bell guides the pilot.',
  ],
  'sorrel.fog.seen': [
    'You made a hole! I can see the sky, and you’re in it! Over!',
    'The wind from the rotor has blown a hole into the fog over the town.',
  ],
  'sorrel.fog.down': [
    'You came out of nothing! First there was nothing, and then there was you! Over!',
    'The helicopter has landed in thick fog.',
  ],
  'sorrel.late.1': [
    'You woke everybody up. Now they’re all in the street in their socks. It’s the best night. Over.',
    'The helicopter landed beside the town in the middle of the night.',
  ],
  'sorrel.late.2': ['I’m not supposed to be up. So this isn’t me. Over.', 'In the middle of the night.'],
  'sorrel.late.3': [
    'Oleg asked if you know what time it is. I said you do. You’ve got a clock in there. Over.',
    'In the middle of the night. Oleg meant it as a complaint.',
  ],
  'sorrel.goodnight.1': ['Goodnight, everybody. I’ve counted you. You’re all there. Over.'],
  'sorrel.goodnight.2': [
    'Goodnight. Oleg says the batteries are for emergencies. This is one. Over.',
    'The town’s radio runs on batteries.',
  ],
  'sorrel.goodnight.3': ['Goodnight, Larkspur. Hedda says pilots need sleep too. She shouted it. Over.'],
  'sorrel.goodnight.4': ['Goodnight, valley. Over.'],
  'sorrel.goodnight.5': ['Goodnight to everybody who’s still up. You know who you are. Over.'],
  'sorrel.goodnight.6': ['Goodnight. I’m whispering, because I’m supposed to be in bed. Over.'],

  'sorrel.hay': [
    'Hedda said a word about your helicopter that I’m not allowed to say. It’s because of the hay. Over.',
    'The wind from the rotor scattered hay that was drying on poles beside the town.',
  ],
  'sorrel.scarecrow': [
    'You knocked over the scarecrow! It’s all right. I never liked how it looked at me. Over.',
    'The wind from the rotor tipped over the scarecrow in the town’s garden.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
