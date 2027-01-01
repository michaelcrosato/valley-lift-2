import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Ottilie is seventy-nine, and the mother of Hedda, who keeps the stall in Sorrel. She goes for mushrooms by herself, and now
 * and then it gets dark before she is home. She is never lost, only late, and she would rather walk than tell anybody where
 * she picks them. She speaks slowly, and is amused by most things. Tilda is eleven, speaks for the town on the radio, takes
 * what people say at its word, and ends with "over". Dagny is blunt and dry. Casper is Ottilie's grandson.
 */
const text = defineText({
  'mushrooms.her.name': ['Ottilie', 'A name: an old woman, the mother of Hedda.'],
  'mushrooms.her.role': ['Hedda’s mother', 'The small line under her name on the radio.'],
  'mushrooms.field': ['The meadow beside her', 'A place to land, near an old woman who waits under a tree.'],
  'cargo.mushrooms': ['Mushrooms', 'A basket full of them. They break easily.'],

  'mushrooms.title': ['Late for supper', 'The title of a job. Somebody has not come home from the woods.'],
  'mushrooms.brief': [
    'Hedda’s mother went up into the woods at noon with a basket and a white umbrella. She’s seventy-nine, and it gets dark at six. Nobody knows where she picks, because she won’t say. Find her and bring her home. The mushrooms too, if they’re still mushrooms by then.',
    'Typed on a job slip by Dagny.',
  ],
  'mushrooms.fact.her': ['Ottilie, 79, and her basket', 'Who you will have on board.'],
  'mushrooms.fact.from': ['Somewhere in the woods', 'Where the job begins. Nobody knows it any better.'],
  'mushrooms.fact.risk': [
    'The circle on the chart is a guess. With the engine off you may hear her: she knocks on trees.',
    'What to look out for, on a job slip. She knocks with a stick so that people find her.',
  ],

  'mushrooms.goal.go': [
    'Fly to where she may be',
    'She is an old woman who has not come home from the woods.',
  ],
  'mushrooms.goal.look': ['Look for a white umbrella', 'She holds it up to be seen from the air.'],
  'mushrooms.goal.lamp': ['Look for a lantern', 'It is dark, and she holds one up to be seen from the air.'],
  'mushrooms.goal.listen': [
    'Listen for three knocks',
    'The engine is off. She knocks on a tree with a stick.',
  ],
  'mushrooms.goal.land': ['Land on the meadow beside her'],

  'mushrooms.slip.her': ['Ottilie, home for supper', 'On a pay slip.'],
  'mushrooms.slip.whole': ['Mushrooms, whole', 'On a pay slip. None of them broke on the way.'],
  'mushrooms.slip.some': ['Mushrooms, mostly whole', 'On a pay slip. Some broke on the way.'],
  'mushrooms.slip.soup': ['Mushrooms, now soup', 'On a pay slip, a joke. All of them broke on the way.'],

  'mushrooms.gone.1': ['Hedda’s mother has gone for mushrooms. Hedda asked her where. She said up. Over.'],
  'mushrooms.gone.2': ['Ottilie’s in the woods again. She took the big basket, so it’ll be a while. Over.'],
  'mushrooms.gone.3': [
    'Ottilie went past with her basket. Three people were just going for a walk behind her. She lost all three. Over.',
    'They hoped to find out where she picks her mushrooms.',
  ],

  'mushrooms.call.1': [
    'Hedda’s mother went for mushrooms at noon, and she isn’t back. Her soup’s on the table. Over.',
  ],
  'mushrooms.call.2': ['How old is Hedda’s mother?'],
  'mushrooms.call.3': [
    'Seventy-nine. Hedda says it isn’t the age, it’s the soup. She’s gone to the window nine times. Over.',
  ],
  'mushrooms.call.4': [
    'She took the white umbrella. It isn’t even raining. She says it’s for being found. Over.',
  ],
  'mushrooms.call.again.1': [
    'Ottilie’s late again. Hedda says she isn’t worried. She’s saying it quite loudly. Over.',
  ],
  'mushrooms.call.again.2': [
    'It’s Ottilie. Soup’s on the table, umbrella’s gone, same as last time. Could you have a look? Over.',
  ],
  'mushrooms.call.again.3': ['Ottilie said she’d be back by four. It’s later than four. Over.'],
  'mushrooms.call.again.4': [
    'Could you fetch Ottilie? She’d say she doesn’t need it. She isn’t here to say it. Over.',
  ],

  'mushrooms.take.1': [
    'Thank you. I’ve drawn you a circle. She’s in it somewhere. Emil says that’s true of most circles. Over.',
  ],
  'mushrooms.take.2': ['Good. Look for white. There’s nothing else white up there except birches. Over.'],
  'mushrooms.take.3': ['Hedda’s writing down what she’ll say to her, so she doesn’t forget any. Over.'],
  'mushrooms.take.4': ['I’ll ask round who saw her. In Sorrel somebody always saw somebody. Over.'],

  'mushrooms.listen': [
    'Emil says land somewhere and switch off. When it’s quiet, she knocks on a tree. Three times. Over.',
  ],
  'mushrooms.listen.again.1': [
    'You could switch off and listen. She’ll be knocking, but not louder than you. Over.',
  ],
  'mushrooms.listen.again.2': [
    'Three knocks is Ottilie. More than three is a woodpecker. You’d have to switch off, though. Over.',
  ],

  'mushrooms.side.n': ['north', 'Goes into “she looked {way} when he asked” and the like.'],
  'mushrooms.side.ne': ['north-east', 'Goes into “she looked {way} when he asked” and the like.'],
  'mushrooms.side.e': ['east', 'Goes into “she looked {way} when he asked” and the like.'],
  'mushrooms.side.se': ['south-east', 'Goes into “she looked {way} when he asked” and the like.'],
  'mushrooms.side.s': ['south', 'Goes into “she looked {way} when he asked” and the like.'],
  'mushrooms.side.sw': ['south-west', 'Goes into “she looked {way} when he asked” and the like.'],
  'mushrooms.side.w': ['west', 'Goes into “she looked {way} when he asked” and the like.'],
  'mushrooms.side.nw': ['north-west', 'Goes into “she looked {way} when he asked” and the like.'],
  'mushrooms.hint.side.1': [
    'Emil met her at the gate, and she looked {way} when he asked. I’ve made the circle smaller. Over.',
    'She would not say where she was going, but she looked that way.',
  ],
  'mushrooms.hint.side.2': [
    'The queue at Oleg’s has had a vote. Most saw her turn {way}. New circle. Over.',
    'Oleg is the baker. People queue for bread.',
  ],
  'mushrooms.hint.side.3': [
    'Yara saw a white dot go {way} at two. It wasn’t a goat. Goats don’t stop to fold up. Over.',
    'The dot was her umbrella.',
  ],
  'mushrooms.hint.up.1': [
    'Hedda’s looked under the bed. The boots for the steep woods are gone, so she’s higher up than we are. Over.',
    'Her boots show what kind of ground she wanted to walk on.',
  ],
  'mushrooms.hint.up.2': [
    'Oleg sold her two rolls. She only takes two when it’s uphill. Smaller circle. Over.',
    'Oleg is the baker.',
  ],
  'mushrooms.hint.up.3': [
    'She told Hedda the view’s better than ours. Hedda’s just remembered. I’ve rubbed out most of the circle. Over.',
    'What she said gives away that she is higher up than the town.',
  ],
  'mushrooms.hint.down.1': [
    'Hedda’s looked under the bed. The steep boots are still here, so she’s lower down than we are. Over.',
    'Her boots show what kind of ground she wanted to walk on.',
  ],
  'mushrooms.hint.down.2': [
    'Oleg sold her two rolls. One for down, she said, and one for back up. Smaller circle. Over.',
    'Oleg is the baker. She went downhill from the town first.',
  ],
  'mushrooms.hint.down.3': [
    'She told Hedda she’d be able to hear the river. Hedda’s just remembered. I’ve rubbed out most of the circle. Over.',
    'What she said gives away that she is lower down than the town.',
  ],
  'mushrooms.hint.level.1': [
    'Hedda’s looked under the bed. Only the town shoes are gone, so she’s no higher up than we are. Over.',
    'Her shoes show what kind of ground she wanted to walk on.',
  ],
  'mushrooms.hint.level.2': [
    'Oleg sold her one roll. She takes two when it’s uphill. Smaller circle. Over.',
    'Oleg is the baker.',
  ],
  'mushrooms.hint.level.3': [
    'She told Hedda her knees wouldn’t notice. Hedda’s just remembered. I’ve rubbed out most of the circle. Over.',
    'What she said gives away that the way there is level.',
  ],
  'mushrooms.hint.spot.1': [
    'I’ve got Emil’s glass up in the tower. White dot, edge of a wood. I’ve put a pin in it. Over.',
  ],
  'mushrooms.hint.spot.2': [
    'I can see her from the tower! Well, I can see you, and something you keep missing. There’s a pin in it. Over.',
  ],

  'mushrooms.found.1': ['You’ve stopped going round in circles. Is it her? Over.'],
  'mushrooms.found.2': ['You’ve got slower. Hedda’s holding my arm. Is it her? Over.'],
  'mushrooms.found.3': ['Emil says that’s what a helicopter sounds like when it’s seen something. Over.'],
  'mushrooms.found.4': ['Hedda’s put the soup back on. She says she can hear it from your rotor. Over.'],
  'mushrooms.spied.left.1': [
    'There. Left. White. That’s Grandmother, and she’s waving as if we were the late ones.',
  ],
  'mushrooms.spied.left.2': ['On the left, edge of the wood. Nobody else stands like that.'],
  'mushrooms.spied.right.1': [
    'There. Right side. White. She’s seen us. She saw us ten minutes ago, I’ll bet.',
  ],
  'mushrooms.spied.right.2': ['On the right, under the big tree. She always did pick the big tree.'],
  'mushrooms.spied.front.1': ['Dead ahead. Don’t blow her hat off. She’ll want it back.'],
  'mushrooms.spied.front.2': ['Right in front of us. And we’ve been round twice. Don’t tell her.'],
  'mushrooms.spied.behind.1': ['Behind us! We’ve gone past her. She’s shaking the umbrella at us.'],
  'mushrooms.spied.behind.2': ['Back. Behind us. I saw white, and it wasn’t a birch.'],

  'mushrooms.aboard': ['I’m not lost. I’m late. Those are two different things.'],
  'mushrooms.aboard.again.1': ['You again. Sit still a moment, I’ve got chanterelles on my lap.'],
  'mushrooms.aboard.again.2': ['I’d have been home by eight. But go on, you’ve come all this way.'],
  'mushrooms.aboard.again.3': ['They’ve sent you, have they? Hedda’s soup must be very good or very cold.'],
  'mushrooms.aboard.again.4': [
    'Gently, please. They were alive this morning, and they’d like to look it.',
    'She means the mushrooms.',
  ],
  'mushrooms.secret': [
    'If anybody asks where I was, I was outdoors.',
    'She does not want people to know where she finds her mushrooms.',
  ],

  'mushrooms.chat.above': [
    'So that’s what it looks like from above. I’ve walked round that wood for sixty years. It’s smaller than I told people.',
  ],
  'mushrooms.chat.returns': [
    'Hedda says no returns. I’ve returned every time so far.',
    'Hedda sells things at a stall, and takes nothing back.',
  ],
  'mushrooms.chat.knock': [
    'Three knocks, and then you listen. A woodpecker never listens. That’s how you tell us apart.',
  ],
  'mushrooms.chat.soldiers': [
    'Both lots of soldiers were up here in spring, looking for each other. I told them both it was too early for mushrooms.',
  ],
  'mushrooms.chat.age': ['At my age you sit down once, and they send a helicopter.'],
  'mushrooms.chat.small': ['The big ones are for showing. The small ones are for eating. Don’t tell Oleg.'],
  'mushrooms.chat.umbrella': [
    'The umbrella’s from my wedding. It rained. It hasn’t had much to do with rain since.',
  ],
  'mushrooms.chat.boots': [
    'People follow me, you know. I take them through the bog first. They have nice boots, to begin with.',
  ],
  'mushrooms.chat.dark': ['I don’t mind the dark. One sees less, and hears who’s coming.'],
  'mushrooms.down.1': ['There they all stand. You’d think I’d been to sea.'],
  'mushrooms.down.2': ['Oh dear. Hedda’s got her arms folded.'],
  'mushrooms.down.3': ['Very nice. I’ll walk next time.'],

  'mushrooms.thanks.1': [
    'She’s home! Hedda said nothing at all for a whole minute. Now she’s saying it. Over.',
  ],
  'mushrooms.thanks.2': [
    'Ottilie says thank you, and that it wasn’t necessary. Hedda says thank you, and that it was. Over.',
  ],
  'mushrooms.thanks.3': ['They’re both talking, and nobody’s listening, so it’s all fine again. Over.'],
  'mushrooms.thanks.4': ['She’s eating the soup. She says it wants mushrooms. Over.'],
  'mushrooms.ask': [
    'The whole queue’s asking. Where was she? Over.',
    'People want to know where she finds her mushrooms. You can tell or keep it to yourself.',
  ],
  'mushrooms.ask.tell': ['I’ll mark it on a map.', 'An answer: you give her secret away.'],
  'mushrooms.ask.keep': [
    'Outdoors.',
    'An answer: you keep her secret, in the word that she asked you to use.',
  ],
  'mushrooms.ask.told': [
    'Really? I’ll get a pencil. Oh. Somebody’s already taken it. And the big baskets. Over.',
  ],
  'mushrooms.ask.kept': ['Outdoors. That’s what she said as well. Did you two practise? Over.'],
  'mushrooms.ask.silent': ['That was a long pause for a short question. I’ll write down outdoors. Over.'],
  'mushrooms.ask.again': ['I’m supposed to ask you again where she was. Over.'],
  'mushrooms.ask.again.tell': ['I’ll mark it on a map.', 'An answer: you give her secret away.'],
  'mushrooms.ask.again.keep': [
    'Outdoors.',
    'An answer: you keep her secret, in the word that she asked you to use.',
  ],
  'mushrooms.ask.again.told': ['They’re putting their boots on. In the dark. Over.'],
  'mushrooms.ask.again.kept': ['Outdoors again. It must be very big, outdoors. Over.'],
  'mushrooms.ask.again.silent': ['I’ll put a dash. I’ve got quite a few dashes by now. Over.'],
  'mushrooms.boot.1': ['Half of Sorrel went up there this morning. They found one. It was a boot. Over.'],
  'mushrooms.boot.2': [
    'Fourteen people with baskets, and not one mushroom. Ottilie waved to them from her step. Over.',
  ],
  'mushrooms.boot.3': [
    'They’re back from your map. Somebody trod on it. They don’t know yet what it was. Over.',
  ],
  'mushrooms.string': [
    'There’s a string of dried mushrooms on the stove tent. No note. Somebody thinks well of you, and isn’t saying why.',
  ],
  'mushrooms.string.again.1': [
    'Another string of mushrooms. Whatever it is you’re not telling people, go on not telling them.',
  ],
  'mushrooms.string.again.2': ['More mushrooms. I’ve stopped asking who. I’ve started asking for onions.'],
  'mushrooms.string.again.3': [
    'There’s a new string up. At this rate we’ll be eating your good manners till spring.',
  ],

  'mushrooms.walks.1': [
    'Oleg’s gone up with a lantern. He’s singing, so she’ll know it’s him and not be found too early. Over.',
  ],
  'mushrooms.walks.2': [
    'Never mind about Ottilie. Oleg’s walking up. He says he likes it. He doesn’t. Over.',
  ],
  'mushrooms.walks.3': [
    'It’s dark now, so Oleg’s going on foot. Hedda’s given him soup for her, and one spoon. Over.',
  ],
  'mushrooms.dropped.1': [
    'All right. Oleg will walk up. He’s lacing his boots and not saying anything. Over.',
  ],
  'mushrooms.dropped.2': ['Then Oleg will go. He knows the way as far as the bog. Over.'],
  'mushrooms.midnight.1': ['Oleg brought her down at midnight. She’d kept him a seat. Over.'],
  'mushrooms.midnight.2': [
    'She’s home. She met Oleg in the woods at midnight, and had to show him the way back. Over.',
  ],
});

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
export default text;
