import { defineText, type TextOf } from '#text/messages.ts';

/**
 * What Dagny's other radio hears at night. Every programme is something somebody really might send, and none of them knows
 * that you listen. They are heard with the hands in the lap, so they may take their time, but each line is short enough to
 * be read while it is said.
 *
 * In stories, letters and on the ship the numbers are the evening and the line. In the news they are choices.
 */
const text = defineText({
  'dial.hint': [
    '{tune} Turn on Dagny’s other radio',
    'At the camp in the evening, with the engine off. It is an old receiver that only listens. {tune} becomes a picture of the button.',
  ],
  'dial.name': ['Dagny’s other radio', 'The name of the panel, for those who use a screen reader.'],
  'dial.somebody': ['Somebody', 'Instead of the name of a station that you have not found out yet.'],
  'dial.nobody': ['Nothing', 'Instead of the name of a station, when there is only noise.'],
  'dial.turn': [
    'Turn the knob',
    'After a picture of the button. Turns the needle on the scale of the receiver.',
  ],
  'dial.off': ['Switch it off', 'After a picture of the button.'],
  'dial.next': ['{what} at {time}', 'Written in pencil beside a station: what it sends next, and when.'],
  'dial.kilohertz': ['{at, number} kHz', 'Where the needle is on the scale.'],
  'dial.station.campion': ['Campion', 'A town: the seat of the government, and its station.'],
  'dial.station.front': ['Free Valley Front', 'The station of the rebels.'],
  'dial.station.hotel': [
    'Hotel Miramar',
    'A hotel by the sea, in another country, that sends its dance band.',
  ],
  'dial.station.ship': ['Lightship Constance'],
  'dial.station.chess': ['Two people and a board', 'A man and a woman who play chess over the radio.'],
  'dial.station.kitchen': ['Aunt Perpetua’s Kitchen'],
  'dial.on.orders': ['Orders of the day', 'A programme of the government’s station, early in the morning.'],
  'dial.on.prices': ['Market prices', 'A programme.'],
  'dial.on.news': ['The news', 'A programme of the government’s station.'],
  'dial.on.bear': ['Children’s hour', 'A programme: a story, told in parts.'],
  'dial.on.late': ['Late notices', 'A programme: things lost and found, read out at night.'],
  'dial.on.claims': ['The Front’s news', 'A programme of the rebels’ station.'],
  'dial.on.letters': ['Marta’s letters', 'A programme: letters that the post cannot bring are read out.'],
  'dial.on.log': ['The ship’s log', 'A programme.'],
  'dial.on.dance': ['Dance music', 'A programme.'],
  'dial.on.game': ['Their next move', 'A programme: the game of chess goes on.'],
  'dial.on.recipes': ['The recipe', 'A programme.'],

  'dial.orders.open.1': [
    'Good morning from Campion. It’s half past six. The orders of the day, for those who are up, and for those who ought to be.',
  ],
  'dial.orders.open.2': [
    'Campion, half past six. Stretch your arms out, and lower them again. That was the gymnastics.',
  ],
  'dial.orders.1': [
    'Drivers of the northern column will turn round today. They’ll be told which way when they have.',
  ],
  'dial.orders.2': ['Soap will be handed out at ten. Bring your own water.'],
  'dial.orders.3': ['The guard at the east gate is reminded that the goat needs a pass as well.'],
  'dial.orders.4': ['Lost: one mobile kitchen. It was last seen moving.'],
  'dial.orders.5': ['The order of yesterday is cancelled. Those who’ve carried it out should carry it back.'],
  'dial.orders.6': ['Saluting isn’t required in trees.'],
  'dial.orders.7': ['The buttons have come. There are no coats yet, but it’s a start.'],
  'dial.orders.8': ['Anybody who can cook is to report to the cook. He’ll be the first to admit it.'],
  'dial.orders.close': [
    'That’s all. Should the enemy ask, you know nothing. After these orders, that shouldn’t be difficult.',
  ],
  'dial.today.dry': [
    'Today: dry, in the whole valley. Washing may be hung out, at your own risk.',
    'The weather, on the government’s station.',
  ],
  'dial.today.rain': [
    'Today: rain in the valley from about {hour, number} hundred hours. Take a coat, or take cover.',
    'The weather, on the government’s station. Hours as soldiers say them: 14 hundred hours is two in the afternoon.',
  ],
  'dial.today.fog': [
    'There’s fog on the river this morning. Pilots will stay on the ground, both of them.',
    'The weather, on the government’s station.',
  ],

  'dial.prices.open': ['Campion, twelve o’clock. The prices on the market, as far as there’s a market.'],
  'dial.prices.1': ['Eggs are forty each. In the spring one got the hen for that.'],
  'dial.prices.2': ['Candles are up. So is everybody who can’t afford them, as long as there’s a moon.'],
  'dial.prices.3': ['Nails: none. Used nails: a few, bent, by the pound.'],
  'dial.prices.4': ['Coffee is steady. It hasn’t had any coffee in it since last year.'],
  'dial.prices.5': ['Firewood’s down, mostly by the river. Bring a cart, and don’t say who told you.'],
  'dial.prices.6': ['Potatoes hold their price. The farmers hold the potatoes.'],
  'dial.prices.7': ['Shoe leather’s dear. Take the old road, it’s softer.'],
  'dial.prices.8': ['Apples are cheap this week. Nobody trusts it.'],
  'dial.prices.close': ['Those were the prices. They were right when I began.'],

  'dial.news.open.1': [
    'This is Campion, the voice of the Basin Authority. It’s eighteen hundred hours. The situation is unchanged, and improving.',
    'The government’s news.',
  ],
  'dial.news.open.2': [
    'Campion, eighteen hundred hours. Here’s the news. It’s been read by everybody who had to read it.',
  ],
  'dial.news.open.3': [
    'The Basin Authority, from Campion. Good evening. All the clocks agree that it’s eighteen hundred hours.',
  ],
  'dial.news.deed.radio': [
    'The town of Sorrel has resumed contact with the Authority. It was never lost. It had been filed.',
    'You brought the town its first radio. The government does not want to say so.',
  ],
  'dial.news.deed.flour': [
    'Flour has reached Sorrel. It was sent by the Authority in principle, and by somebody else in a helicopter.',
    'You flew it there.',
  ],
  'dial.news.deed.pump': [
    'Water in Sorrel has been improved by a pump. The Authority approved one in the spring of last year.',
    'You flew it there.',
  ],
  'dial.news.deed.stores': [
    'Sorrel reports full shelves. The Authority’s regards are on their way by road, and should arrive by winter.',
    'You filled them.',
  ],
  'dial.news.deed.hats': [
    'The hay in Sorrel is dry. The Department of Agriculture would like to know whose idea the hats were, and have it.',
    'You brought cloths to put over the haycocks. Dagny calls them hats.',
  ],
  'dial.news.deed.wire': [
    'The telegraph across Six Arch has been repaired without a permit. The permit has now been repaired as well.',
    'You flew the wire across the gap in the broken bridge.',
  ],
  'dial.news.deed.supper': [
    'An aircraft has been seen beside the valley road with a pot of soup. The public is asked to stay calm. It was only soup.',
    'You brought it to a man who mends the telegraph line.',
  ],
  'dial.news.deed.heavy': [
    'Experts have worked out that a Heron can’t lift four crates of flour. Sorrel has thanked them, with its mouth full.',
    'The Heron is your helicopter. You did it all the same.',
  ],
  'dial.news.1': [
    'The Director has visited the front. It was a fine day, and he could see nearly all of it from the car.',
  ],
  'dial.news.2': ['The rationing of sugar has ended, as has the sugar.'],
  'dial.news.3': [
    'The bridge at Six Arch isn’t broken. It’s being renewed in stages, and this is the first.',
  ],
  'dial.news.4': ['The sale of onions without a stamp is forbidden. The stamps are expected in March.'],
  'dial.news.5': [
    'The Authority holds all the towns that it held yesterday, apart from those it has decided to visit less.',
  ],
  'dial.news.6': [
    'The night school in Campion begins again on Monday. The subject’s the same: seeing in the dark.',
  ],
  'dial.news.7': [
    'The new banknotes are ready. They’re smaller, so that one can carry more of them. One will have to.',
  ],
  'dial.news.8': ['Citizens who have found one of our trucks are asked to say where. We only want to know.'],
  'dial.news.9': [
    'The brass band of the Third Transport Company has beaten that of the Second. Nobody was badly hurt.',
  ],
  'dial.news.10': [
    'Listeners complain that the news is always good. We’ll look for the other kind, and report if there is any.',
  ],
  'dial.tomorrow.dry': [
    'Tomorrow: dry. The Authority claims no credit for that, but it’s been noted who was in office.',
    'The weather, on the government’s station.',
  ],
  'dial.tomorrow.rain': [
    'Tomorrow: rain in the valley from about {hour, number} hundred hours. It hasn’t been authorised.',
    'The weather, on the government’s station. Hours as soldiers say them: 14 hundred hours is two in the afternoon.',
  ],
  'dial.tomorrow.fog': [
    'Fog on the river in the morning. Traffic will go on as if it could see.',
    'The weather, on the government’s station.',
  ],
  'dial.news.close.1': [
    'That was the news from Campion. Children’s hour follows at nineteen hundred. Adults may stay, if they lie down.',
  ],
  'dial.news.close.2': [
    'That’s all that has happened. Should anything else occur to you, please report it. Good evening.',
  ],

  'dial.bear.1.1': [
    'Good evening, children. Are you lying down? Then I’ll begin. The bear who kept the post office. Part one.',
    'A story for children, read out in the evening on the government’s station.',
  ],
  'dial.bear.1.2': [
    'Once there was a village with a post office, and nobody to keep it. So they put up a notice: Wanted, somebody large.',
  ],
  'dial.bear.1.3': ['They only meant the parcels. But the one who read the notice was a bear.'],
  'dial.bear.1.4': [
    'He had a good coat and a quiet voice. The mayor asked him if he could read. The bear said: Slowly.',
  ],
  'dial.bear.1.5': ['The mayor said: That’s all right, the post is slow too. And he gave him the key.'],
  'dial.bear.1.6': [
    'The bear had no pockets, so he ate it. It was never lost again.',
    'The key of the post office.',
  ],
  'dial.bear.1.7': [
    'That night he sorted all the letters by their smell. Bread, over here. Rain, over there. And one that smelled of nobody at all.',
  ],
  'dial.bear.1.8': ['Where did that one come from? You’ll have to sleep first. Good night, children.'],
  'dial.bear.2.1': [
    'The bear who kept the post office. Part two. You’ll remember the letter that smelled of nobody.',
  ],
  'dial.bear.2.2': [
    'There was no name on it. The bear asked the baker. The baker said: That’s not mine, mine are all bills.',
  ],
  'dial.bear.2.3': ['He asked the teacher. She said: That’s not mine, there’s no mistake in it.'],
  'dial.bear.2.4': ['He asked the soldier at the bridge. The soldier said: Which side is it for?'],
  'dial.bear.2.5': ['The bear looked at both sides of the letter. He said: It’s the same on the back.'],
  'dial.bear.2.6': [
    'The soldier thought about that all night. And nobody was shot at, because he’d forgotten to ask who goes there.',
  ],
  'dial.bear.2.7': [
    'The bear put the letter in the window, where whoever missed it could see it. Good night, children.',
  ],
  'dial.bear.3.1': [
    'Part three. It began to snow, and that’s a difficult time for a bear in a position of trust.',
    'The story of the bear who kept the post office.',
  ],
  'dial.bear.3.2': ['He yawned at the counter. He yawned at the mayor, and the mayor’s hat came off.'],
  'dial.bear.3.3': [
    'The bear said: I’m usually asleep now, until April. The mayor said: And who’ll bring the post?',
  ],
  'dial.bear.3.4': [
    'So the village took turns to keep him awake. They sang to him, which helped. They told him their troubles, which didn’t.',
  ],
  'dial.bear.3.5': ['The baker’s girl only sat with him, and asked him what bears dream about.'],
  'dial.bear.3.6': ['He said: Mostly of somewhere warm, with everybody I know in it.'],
  'dial.bear.3.7': [
    'She said: That’s what it’s like in here. And the bear looked round the post office, and so it was. Good night, children.',
  ],
  'dial.bear.4.1': [
    'Part four. In the middle of the winter somebody took the bridge away.',
    'The story of the bear who kept the post office.',
  ],
  'dial.bear.4.2': [
    'The people over here said that it was the people over there. The people over there had heard it was the people over here.',
  ],
  'dial.bear.4.3': ['So there were forty letters for the other side, and a river, and a bear.'],
  'dial.bear.4.4': [
    'He said: I can swim. The mayor said: But the letters can’t. The bear said: I’ll hold them up.',
  ],
  'dial.bear.4.5': ['He went over with forty letters above his head, and he came back with fifty-one.'],
  'dial.bear.4.6': [
    'The mayor said: You’re wet. The bear said: Yes. And you’ve got a letter from your brother.',
  ],
  'dial.bear.4.7': [
    'The mayor went into the back room to read it. He was in there for a long time. Good night, children.',
  ],
  'dial.bear.5.1': [
    'Part five, and it’s the last. In April a small old woman came in and looked at the letter in the window.',
    'The story of the bear who kept the post office.',
  ],
  'dial.bear.5.2': [
    'She said: That’s mine. I wrote it in the autumn, and then I couldn’t think who to send it to.',
  ],
  'dial.bear.5.3': [
    'The bear asked her what was in it. She said: That the door’s open, and that there’s soup.',
  ],
  'dial.bear.5.4': ['The bear thought about that, slowly, the way he read.'],
  'dial.bear.5.5': ['Then he took his pen, and wrote on the front of it in large letters: To everybody.'],
  'dial.bear.5.6': ['It took him all summer to deliver, and he isn’t done. He still keeps the post office.'],
  'dial.bear.5.7': ['If you ever get a letter that’s a little damp, you’ll know who carried it.'],
  'dial.bear.5.8': [
    'That’s the end. Tomorrow I’ll start again from the beginning, because one of you fell asleep. Good night, children.',
  ],

  'dial.late.1.1': [
    'Campion, ten o’clock. The late notices. Most of you are asleep, so I’ll keep my voice down.',
  ],
  'dial.late.1.2': [
    'Found outside the Department of Roads: one road sign. It says Straight On. It was lying on its side.',
  ],
  'dial.late.1.3': [
    'Found in the tram, which hasn’t run since May: one left glove, brown, with a darn in the thumb. Good darning, if I may say so.',
  ],
  'dial.late.1.4': [
    'Lost: an umbrella. The gentleman doesn’t need it back. He’d only like to know how it’s getting on.',
  ],
  'dial.late.1.5': ['The clock on the town hall will stop from two until three, to let the others catch up.'],
  'dial.late.1.6': ['That’s all. The glove’s here on my desk, if it’s yours. Good night from Campion.'],
  'dial.late.2.1': [
    'Ten o’clock, Campion. The late notices. Nobody’s come for the glove. I’ve put it by the lamp, so that it stays warm.',
  ],
  'dial.late.2.2': [
    'Lost: one goat. It answers to the name of Director. The Director has asked me to say that this is a coincidence.',
  ],
  'dial.late.2.3': [
    'Found after the concert: a set of teeth. The owner needn’t be shy about it. We’ve all seen you not smiling.',
  ],
  'dial.late.2.4': [
    'Somebody on the second floor leaves a light on until I’m off the air. I’m told that it’s the statistics department.',
  ],
  'dial.late.2.5': ['Whoever you are, that’s kind of you. Good night from Campion.'],
  'dial.late.3.1': [
    'The late notices. The goat’s been found. It was in the Director’s chair. I’ve been asked to put that differently.',
  ],
  'dial.late.3.2': [
    'About the glove. A lady came down from the second floor tonight. She looked at it, and said no, hers was a right one.',
  ],
  'dial.late.3.3': ['It was the same brown. I didn’t like to say anything.'],
  'dial.late.3.4': [
    'Lost at the choir rehearsal: one voice, a baritone. If you find it, please don’t use it.',
  ],
  'dial.late.3.5': ['The library stays closed. So do the baths, and the question of who left the gate open.'],
  'dial.late.3.6': [
    'There’s no light on the second floor tonight. One notices such things. Good night from Campion.',
  ],
  'dial.late.4.1': [
    'Campion, ten o’clock. There’s only one notice tonight. The rest can wait, they’re umbrellas.',
  ],
  'dial.late.4.2': ['The lady from the second floor has explained to me that a person has two hands.'],
  'dial.late.4.3': [
    'So somebody who’d lost the left glove would still have the right one. I’d honestly not thought of that.',
  ],
  'dial.late.4.4': [
    'I’ve given it back to her. She thanked me for darning it. I said I hadn’t liked to see it lie there with a hole.',
  ],
  'dial.late.4.5': [
    'She’s sitting across from me now with a pot of tea, and says that I should get on with it.',
  ],
  'dial.late.4.6': ['That was it. Good night from Campion. From both of us.'],
  'dial.late.5.1': [
    'Campion, ten o’clock. The late notices. We’ll be quiet, because you’re asleep.',
    'He is not alone in the studio any more.',
  ],
  'dial.late.5.2': ['Found: one umbrella. It’s the one that wasn’t wanted back. It’s well.'],
  'dial.late.5.3': ['Lost today: nothing. We went round and asked.'],
  'dial.late.5.4': [
    'The light on the second floor may be turned off now. She says that she’s only statistics until six.',
  ],
  'dial.late.5.5': ['Good night from Campion. From both of us.'],

  'dial.claims.open.1': [
    'This is the voice of the Free Valley Front. We’re in the same cowshed as yesterday, but don’t tell anybody.',
  ],
  'dial.claims.open.2': [
    'Free Valley Front, on the air. If you can hear breathing, that’s the cow. She isn’t on the staff.',
  ],
  'dial.claims.open.3': [
    'The Front here. The stove’s lit, the aerial’s up, and we’ve found the paper with the news on it.',
  ],
  'dial.claims.deed.radio': [
    'Sorrel’s on the air again. The man who went to get the radio walked four days for it. That’s one of us, whatever he says.',
    'You brought him home with it. He is on nobody’s side.',
  ],
  'dial.claims.deed.flour': [
    'There’s flour in Sorrel. It went over our heads in a helicopter. Nobody shot at it, so you can thank us for that.',
    'You flew it there.',
  ],
  'dial.claims.deed.pump': [
    'Sorrel’s got a pump that works. We heard the thumping from the ridge, and dug ourselves in before somebody told us.',
    'You flew it there.',
  ],
  'dial.claims.deed.stores': [
    'More stores for Sorrel, by air. They’ve got blankets there now that we’d call luxury. We’re glad for them. We are.',
    'You flew them there.',
  ],
  'dial.claims.deed.hats': [
    'Fifty small tents have gone up in a field near Sorrel. Our scouts say there’s hay in every one of them.',
    'You brought cloths to put over the haycocks. The scouts took them for tents.',
  ],
  'dial.claims.deed.wire': [
    'There’s a wire across Six Arch again. It’s for private conversations. We asked, and that’s what we were told.',
    'You flew the wire across the gap in the broken bridge. The Front’s own guard there keeps it private.',
  ],
  'dial.claims.deed.supper': [
    'A helicopter came down by the road at dusk, to hand a man a pot of soup. That’s the sort of war we’d have liked.',
    'You did that.',
  ],
  'dial.claims.deed.heavy': [
    'That helicopter’s carried more to Sorrel than the book allows. We don’t know what book. We’re against it.',
    'You did that. The book is the manual of the helicopter. They are against the book.',
  ],
  'dial.claims.1': [
    'The Authority says that we’re beaten. We’ve looked into it. We’ve still got the cow.',
    'The Authority is the government.',
  ],
  'dial.claims.2': ['Our position hasn’t changed. It’s a ditch. We’ve asked for a better one.'],
  'dial.claims.3': ['The meeting about who’s in charge is put off again. Nobody was in charge of it.'],
  'dial.claims.4': [
    'Whoever took the long ladder from headquarters, please bring it back. Headquarters are still upstairs.',
  ],
  'dial.claims.5': [
    'Those of you with barley still standing can go home for three days. The rest are asked not to invent any.',
  ],
  'dial.claims.6': [
    'Corvane have offered us money again. We’ve said no again. We did count it first.',
    'Corvane is a mining company.',
  ],
  'dial.claims.7': [
    'The password’s been changed. Nobody could remember it. The new one’s the old one from before that.',
  ],
  'dial.claims.8': [
    'A correction. We said last week that the enemy ran away. They were only fetching something.',
  ],
  'dial.claims.9': ['We need boots. Any size. We’ll grow into them, or cut the ends off.'],
  'dial.claims.10': [
    'There’s a man at the crossroads who sells maps with us on them. They’re wrong. Buy one, so that he’ll stay.',
  ],
  'dial.claims.close.1': [
    'That’s the news. The cow wants to be milked, and she has a point. Keep your heads down.',
  ],
  'dial.claims.close.2': ['That’s all we know. If you know more, come by. Knock twice, and mind the step.'],
  'dial.claims.close.3': ['End of the news. For the weather, put your hand out.'],

  'dial.letters.1.1': [
    'This is Marta, for the Free Valley Front. The post doesn’t cross the lines, so I read the letters out instead. No names.',
  ],
  'dial.letters.1.2': [
    'The first one. To my husband, up at the quarry. The roof’s done. I did it. You’ll see that I did it.',
  ],
  'dial.letters.1.3': [
    'To the boy who borrowed my bicycle in the spring. Keep it. But oil it, for heaven’s sake.',
  ],
  'dial.letters.1.4': [
    'To my sister on the other side. You were right about him. Don’t write back to say so.',
  ],
  'dial.letters.1.5': [
    'To whoever’s living in our house now. The third stair is loose. And cut the plum tree after the fruit, not before.',
  ],
  'dial.letters.1.6': ['That one isn’t signed. It’s written very neatly.'],
  'dial.letters.1.7': [
    'If you’ve got a letter, give it to anybody who’s walking this way. It gets here. Good night.',
  ],
  'dial.letters.2.1': ['It’s Marta, with the letters. Eleven came today. One of them came by sheep.'],
  'dial.letters.2.2': [
    'To the woman who wrote about the stair. I’ve nailed it down. The plums were good. I’ve kept four jars for you.',
  ],
  'dial.letters.2.3': ['Excuse me. I’ve lost my place.'],
  'dial.letters.2.4': ['To my husband at the quarry. It leaks.'],
  'dial.letters.2.5': [
    'To the quarry, from me: if somebody up there wants to go home and look at a roof, let him.',
  ],
  'dial.letters.2.6': [
    'To my son. Wear the ugly socks. Nobody’s looking at your feet but me, and I’m not there.',
  ],
  'dial.letters.2.7': ['That’s all of them. Please write larger, the lamp’s not good. Good night.'],
  'dial.letters.3.1': [
    'This is Marta. Before I begin: the Authority says there are secret messages in these letters.',
    'The Authority is the government.',
  ],
  'dial.letters.3.2': ['So, for the Authority: the socks are socks. The plums are plums. The roof leaks.'],
  'dial.letters.3.3': [
    'To my daughter, who’s a clerk in Campion. I don’t mind. I did mind. I’ve stopped. Come when you can.',
    'Campion is the seat of the government, on the other side of the war.',
  ],
  'dial.letters.3.4': [
    'To the man with the accordion on the far bank. It’s the second finger that’s wrong. We like it otherwise.',
  ],
  'dial.letters.3.5': ['To my wife. I’m coming home about the roof. The whole valley’s told me.'],
  'dial.letters.3.6': [
    'This one’s from a child. To the war. Please stop now. And then there’s a drawing of a horse.',
  ],
  'dial.letters.3.7': ['It’s a good horse. I’ll leave it at that tonight.'],
  'dial.letters.4.1': [
    'Marta, with the letters. I’ve got a better lamp. It came with no name on it, from the Campion side.',
  ],
  'dial.letters.4.2': [
    'There was only a note with it. My mother’s stopped minding. I thought you could use this. A clerk.',
  ],
  'dial.letters.4.3': [
    'To the woman with the plum tree. That stair’s come loose again. Perhaps you’d better come and show me.',
  ],
  'dial.letters.4.4': ['To the whole valley. Thank you for asking about the roof. He’s up on it now.'],
  'dial.letters.4.5': ['To the accordion. Much better.'],
  'dial.letters.4.6': [
    'And one from me, since I read everybody else’s. To my brother, wherever you’ve got to. I’m on every night at half past eight.',
  ],
  'dial.letters.4.7': ['That’s all it says. Good night.'],
  'dial.letters.5.1': ['This is Marta, for the Free Valley Front, with the letters. A thin bag tonight.'],
  'dial.letters.5.2': ['To everybody who’s asked. He’s down off the roof. It holds.'],
  'dial.letters.5.3': [
    'To my sister on the other side. I know. You’ve said. Come to supper anyway, once there’s a bridge.',
  ],
  'dial.letters.5.4': [
    'To the lady with the bicycle. It’s been seen. It was going downhill, and it was shining.',
  ],
  'dial.letters.5.5': ['The rest are bills. I shan’t read those out. Everybody’s had one. Good night.'],

  'dial.log.1.1': [
    'This is the lightship Constance, to anyone. Position: the same. We’re chained to the bottom. That’s the idea of a lightship.',
    'A ship at anchor with a lamp on its mast, like a lighthouse. Its keeper sends every evening.',
  ],
  'dial.log.1.2': ['Wind west, sea moderate, lamp burning. Crew: one man and one hen.'],
  'dial.log.1.3': [
    'The hen’s called Commodore, and outranks me. She came with the stores. She was meant to be lunch.',
  ],
  'dial.log.1.4': ['She took one look at me and laid an egg on the chart. So lunch was an egg.'],
  'dial.log.1.5': [
    'The relief boat’s nineteen days late. I’m not worried. I’ve written that down, so that I can look at it.',
    'The boat that brings another man, so that he can go home.',
  ],
  'dial.log.1.6': ['Lightship Constance, out.'],
  'dial.log.2.1': [
    'Lightship Constance, to anyone. Twentieth day without a relief. Wind south-west, sea rough, lamp burning.',
  ],
  'dial.log.2.2': [
    'Commodore doesn’t hold with a rough sea. She’s got into my left boot, and it’s the only left one I have.',
    'Commodore is his hen.',
  ],
  'dial.log.2.3': [
    'A steamer went by at four with all her lights on. I could see them dancing. I gave them one long flash.',
  ],
  'dial.log.2.4': ['They’ll have taken it for the usual one. It was a bit longer.'],
  'dial.log.2.5': [
    'That’s the trouble with being a lighthouse. All you can say is: here. And here. And here.',
  ],
  'dial.log.2.6': ['Constance, out.'],
  'dial.log.3.1': ['Constance here. Fog. I can’t see the front of the ship, and it’s not a long ship.'],
  'dial.log.3.2': [
    'In fog I ring the bell, one minute in five, day and night. Commodore’s learned to sleep in between.',
    'Commodore is his hen.',
  ],
  'dial.log.3.3': ['This morning something rang back. There’s no other bell out here.'],
  'dial.log.3.4': [
    'I rang once. It rang once. I rang twice. It rang twice. We kept that up until breakfast.',
  ],
  'dial.log.3.5': [
    'It’ll have been a buoy, that’s come loose somewhere. I was a bit sorry when I thought of that.',
  ],
  'dial.log.3.6': ['Lightship Constance. Still here. Out.'],
  'dial.log.4.1': [
    'Lightship Constance, and this is for the relief boat in particular. Twenty-four days. The biscuits have gone soft. So have I.',
  ],
  'dial.log.4.2': [
    'Commodore walks the watch with me now. Eleven steps, turn, eleven steps. She takes rather more.',
    'Commodore is his hen.',
  ],
  'dial.log.4.3': [
    'If anybody’s listening: I can’t hear you. This set only sends. So don’t feel bad about it.',
  ],
  'dial.log.4.4': [
    'But if somebody up there on the land were to put a lamp outside tonight, I’d call that an answer.',
  ],
  'dial.log.4.5': ['I know I couldn’t see it. I’d still call it one.'],
  'dial.log.4.6': ['Constance, out.'],
  'dial.log.5.1': [
    'Constance here. The relief boat’s come. Twenty-five days. They’d had the date wrong, and they brought a cake.',
  ],
  'dial.log.5.2': ['There’s a young man to take over. He’s very clean. He asked me what to do with the hen.'],
  'dial.log.5.3': [
    'I said that’s the Commodore, and she does what she likes. She was standing on his hat by then.',
  ],
  'dial.log.5.4': [
    'So I looked at my leave, and I looked at him, and I told the boat to come back in the spring.',
  ],
  'dial.log.5.5': [
    'He can have the evenings. He cheats at cards, which is a change. Crew: two men and one hen.',
  ],
  'dial.log.5.6': ['Wind west, sea slight, lamp burning. Constance, out.'],
  'dial.log.6.1': [
    'Lightship Constance, to anyone. Wind as you’d expect, sea likewise, lamp burning. Crew: two men and one hen.',
  ],
  'dial.log.6.2': ['We’ve nothing to report. We’re taking turns to report it.'],
  'dial.log.6.3': [
    'The young man says good evening. The Commodore’s asleep in his hat.',
    'The Commodore is a hen.',
  ],
  'dial.log.6.4': ['Constance, out.'],

  'dial.dance.1.1': [
    'This is the ballroom of the Hotel Miramar, by the sea. It’s still warm enough to leave the doors open.',
    'Between two dances, in another country where there is no war.',
  ],
  'dial.dance.1.2': [
    'The next one’s slow. It’s for the lady at table six, who’s waiting for somebody to ask.',
  ],
  'dial.dance.2.1': [
    'You’re listening to the Miramar orchestra. We used to be nine. We’re seven now, and play a little louder.',
  ],
  'dial.dance.2.2': ['The second violin’s gone home to get married. This is for her.'],
  'dial.dance.3.1': ['The Hotel Miramar regrets that the lift is resting.'],
  'dial.dance.3.2': ['Guests on the fourth floor may dance up there. We’ll open the windows.'],
  'dial.dance.4.1': ['The gentleman at the bar has asked us for something cheerful.'],
  'dial.dance.4.2': ['We know one. We’ll play it slowly, so that it lasts.'],
  'dial.dance.5.1': [
    'A word to those far away. We’re told that they can hear us in the mountains, once it’s dark.',
  ],
  'dial.dance.5.2': [
    'We can’t hear you. But the drummer likes to think of it, and it’s good for his timing.',
  ],
  'dial.dance.6.1': ['The fleet’s in, or somebody’s fleet is. The floor’s full of sailors who can’t waltz.'],
  'dial.dance.6.2': ['So we’ll walk this one. Nobody can go wrong in it who’s ever crossed a room.'],
  'dial.dance.7.1': ['This is the Miramar. It’s raining on the sea. The sea hasn’t noticed.'],
  'dial.dance.7.2': ['The ladies choose the next one. Gentlemen, look as if you hadn’t heard.'],
  'dial.dance.8.1': [
    'We’re asked when we stop. We stop when the last two sit down. That’s how we’ve always done it.',
  ],
  'dial.dance.8.2': ['They’re very young, and have only just found out how it goes. It may get late.'],

  'dial.game.1.1': [
    'Are you there? It’s me. I’ve got the board on the stove, so let’s be quick. Pawn to e4.',
    'A man and a woman on two sides of a war play chess over the radio. e4 is a square on the board. He has White.',
  ],
  'dial.game.1.2': ['I’m here. You always start like that. Pawn to e5.'],
  'dial.game.1.3': ['It’s a good start. They haven’t forbidden it yet. Knight to f3.'],
  'dial.game.1.4': [
    'They’ve forbidden talking across the lines. Nobody’s said a word about chess. Pawn to d6.',
  ],
  'dial.game.1.5': ['I asked, by the way. There’s no form for it. Pawn to d4.'],
  'dial.game.1.6': ['Then don’t ask twice. Bishop to g4. He’s looking at your knight.'],
  'dial.game.1.7': ['Everybody’s looking at somebody. Pawn takes e5.'],
  'dial.game.1.8': ['Bishop takes f3. I’m sorry about the horse.', 'The knight, which looks like a horse.'],
  'dial.game.1.9': ['You were always sorry afterwards. Same time tomorrow? My lamp’s going out.'],
  'dial.game.1.10': ['Same time. Leave them as they are, and tell the cat.', 'The pieces on the board.'],
  'dial.game.2.1': ['The board’s still standing. The guns were at it all day, and only two pawns fell over.'],
  'dial.game.2.2': ['Were those yours or ours? Never mind. Queen takes f3.', 'He means the guns.'],
  'dial.game.2.3': ['I didn’t look. Pawn takes e5.'],
  'dial.game.2.4': ['Bishop to c4. He can see right down to your king from there.'],
  'dial.game.2.5': ['So can I. Knight to f6.'],
  'dial.game.2.6': ['Queen to b3. How’s your knee?'],
  'dial.game.2.7': ['You remember that? It tells me when it’s going to rain. Queen to e7.'],
  'dial.game.2.8': ['Knight to c3. I remember all of it. I was holding the ladder.'],
  'dial.game.2.9': ['You weren’t holding it. That’s how I got the knee. Pawn to c6. Good night.'],
  'dial.game.3.1': ['Good evening. I’ve been thinking about it all day. Bishop to g5.'],
  'dial.game.3.2': ['You’ve too much time over there. Pawn to b5. Off you go, bishop.'],
  'dial.game.3.3': ['No. Knight takes b5.'],
  'dial.game.3.4': ['That’s a knight for a pawn. Are you ill? Pawn takes b5.'],
  'dial.game.3.5': ['I’m very well. Bishop takes b5, and that’s check.'],
  'dial.game.3.6': ['The other knight, to d7. I don’t like it when you’re this cheerful.'],
  'dial.game.3.7': ['I’m castling, the long way. Do you know what I like about castling?'],
  'dial.game.3.8': ['That the king gets to go home. You say it every time. Rook to d8.'],
  'dial.game.3.9': ['It’s true every time. Good night, Ilse.'],
  'dial.game.3.10': ['No names on the air. Good night, Bram.'],
  'dial.game.4.1': ['Have you got a chair? Rook takes d7.'],
  'dial.game.4.2': ['I’m sitting on it. Rook takes d7.'],
  'dial.game.4.3': ['The other rook, to d1. He’s been asleep in the corner all this time.'],
  'dial.game.4.4': ['Queen to e6. I’d like to swap queens, and talk about the weather.'],
  'dial.game.4.5': ['Bishop takes d7. Check.'],
  'dial.game.4.6': ['Knight takes d7. You’ve hardly anything left now. What are you up to?'],
  'dial.game.4.7': ['Queen to b8. Check.'],
  'dial.game.4.8': [
    'That’s your queen. You’re giving me your queen. Knight takes b8. Bram, are you all right?',
  ],
  'dial.game.4.9': ['Rook to d8. That’s mate.'],
  'dial.game.4.10': ['Wait.'],
  'dial.game.4.11': [
    'Well, I never. With the last two you had. Say it again slowly, I want to write it down.',
  ],
  'dial.game.4.12': ['I can’t. I’ve shouted, and now they’re all awake here. Tomorrow.'],
  'dial.game.5.1': [
    'I’ve played it through nine times. It’s the first evening. I should never have taken that horse.',
    'The knight, in the game that he has won.',
  ],
  'dial.game.5.2': ['I’ve won one game in thirty years, and I’d nobody to tell but you.'],
  'dial.game.5.3': [
    'I’ve told everybody. There’s a whole dugout here that knows what you did with that queen.',
  ],
  'dial.game.5.4': ['Do they want to play me?'],
  'dial.game.5.5': [
    'They’ll have to wait. It’s my turn first. Set them up again, and play the same. I want to see where I could’ve got out of it.',
  ],
  'dial.game.5.6': ['Every move?'],
  'dial.game.5.7': ['Every move. And say the same things, or I’ll lose my place. Tomorrow at nine.'],

  'dial.recipes.1.1': [
    'Aunt Perpetua’s Kitchen, dears. Pencils ready? Tonight it’s goose pie for eleven people. Exactly eleven.',
    'These recipes are messages for smugglers, and anybody who listens can tell.',
  ],
  'dial.recipes.1.2': ['Take two geese. They mustn’t be seen. I mean that they mustn’t be seen to be dry.'],
  'dial.recipes.1.3': [
    'Put a cloth over them, and leave them behind the old lime kiln. That’s where it’s coolest.',
  ],
  'dial.recipes.1.4': [
    'At a quarter past two somebody will come and turn them. Don’t speak to him. He’s concentrating.',
  ],
  'dial.recipes.1.5': [
    'If there’s a lamp in the window, the pie isn’t ready. Go home, and make an omelette.',
  ],
  'dial.recipes.1.6': [
    'A listener writes that she did all that, and got no pie. Dear, how did you come by this recipe?',
  ],
  'dial.recipes.1.7': [
    'Serve it cold, and tell nobody. That’s what gives it the flavour. Good night, dears.',
  ],
  'dial.recipes.2.1': [
    'Aunt Perpetua’s Kitchen. Tonight a light fish soup, dears. You’ll want forty barrels.',
    'These recipes are messages for smugglers.',
  ],
  'dial.recipes.2.2': ['Forty spoons, I should say. I can’t read my own writing.'],
  'dial.recipes.2.3': ['The fish comes up the river without lights. It’s a shy fish.'],
  'dial.recipes.2.4': ['Keep stirring to the left as far as the second willow. Then straight on, and duck.'],
  'dial.recipes.2.5': ['If a man in a grey coat asks what’s cooking, it’s turnips. Look sad about it.'],
  'dial.recipes.2.6': ['Salt: as much as you can carry.'],
  'dial.recipes.2.7': ['And wash your boots afterwards. A good cook always does. Good night, dears.'],
  'dial.recipes.3.1': [
    'Good evening, dears. So many of you have asked about the last cake. It’s been eaten. By the customs.',
    'These recipes are messages for smugglers.',
  ],
  'dial.recipes.3.2': [
    'It happens in the best kitchens. We say nothing, we bake another, and we take a different road.',
  ],
  'dial.recipes.3.3': [
    'You’ll need eggs. When I say eggs tonight, I do mean eggs. Anton, that’s for you in particular.',
  ],
  'dial.recipes.3.4': ['Beat them. The eggs, Anton.'],
  'dial.recipes.3.5': ['An hour in the oven. If you haven’t got an oven, an hour near somebody who has.'],
  'dial.recipes.3.6': ['And if it doesn’t rise, don’t fret. Nor do I, before noon. Good night, dears.'],
  'dial.recipes.4.1': [
    'Aunt Perpetua’s Kitchen. I’ve had a letter, dears, from a girl who’s cooked everything I’ve ever said.',
    'These recipes are messages for smugglers, but this girl did not know.',
  ],
  'dial.recipes.4.2': [
    'The goose pie. The shy fish. She stirred to the left as far as the second willow. She took a spoon.',
  ],
  'dial.recipes.4.3': [
    'She writes that it was the nicest evening they’ve had since the war began, and what’s for Sunday?',
  ],
  'dial.recipes.4.4': [
    'So the rest of you can put your pencils down and go home. There’s nothing for you tonight.',
  ],
  'dial.recipes.4.5': [
    'Onions, dear. Butter, and more time than you think. Bread in the bottom of the bowl, and cheese on it, if there’s cheese.',
  ],
  'dial.recipes.4.6': ['That’s onion soup. It doesn’t mean anything. My mother made it.'],
  'dial.recipes.4.7': ['Good night, dear. And the others: tomorrow as usual. You know where.'],

  'dial.first': [
    'That’s my other set. It only listens. It gets on better with people than I do.',
    'Dagny, when you first hear a station on her old receiver.',
  ],
  'dial.found.campion': [
    'Campion. Believe them about the weather. For the rest, ask somebody who was there.',
    'Dagny, about the government’s station.',
  ],
  'dial.found.front': [
    'That’s the Front, in their cowshed. They’re always loudest about the things they’re not sure of.',
    'Dagny, about the rebels’ station.',
  ],
  'dial.found.hotel': [
    'That’s a hotel by the sea, two countries off. They’re still dancing. I’ve never made up my mind if I hold it against them.',
    'Dagny, about a station that sends dance music.',
  ],
  'dial.found.ship': [
    'The lightship. He can’t hear a word anybody says back. I’ve told him a few things all the same.',
  ],
  'dial.found.chess': [
    'Those two. One on each side of the war. If anybody asks us, it’s a technical test.',
    'Dagny, about a man and a woman who play chess over the radio.',
  ],
  'dial.found.kitchen': [
    'Don’t cook anything she says. I did once. A man came for it at a quarter past two.',
    'Dagny, about a cooking programme that is really a smugglers’ code.',
  ],
  'dial.found.all': [
    'That’s all six. There used to be thirty. I still turn past where they were.',
    'Dagny. The war has silenced the other stations.',
  ],
  'dial.end.bear.1': [
    'Did you hear the end, Dagny? It’s for everybody! Over.',
    'A child, about the last part of a story on the radio: a letter that is addressed to everybody.',
  ],
  'dial.end.bear.2': [
    'I was only waiting for the weather.',
    'Dagny does not want to admit that she listened to a children’s story.',
  ],
  'dial.end.bear.3': ['The weather’s at six, over.', 'The child has noticed. It is after seven.'],
  'dial.end.game.1': [
    'He’s giving away his pieces. Either he’s lost his mind, or she’s lost the game.',
    'Dagny, about a game of chess on the radio.',
  ],
  'dial.end.game.2': [
    'With the last two he had. I’d have stood up, but I was standing already.',
    'Dagny, about a game of chess on the radio that has just been won.',
  ],
  'dial.end.late': [
    'He darned it himself. No, I’m not. It’s the stove, it smokes.',
    'Dagny has tears in her eyes. An announcer has mended a glove that somebody had lost.',
  ],
  'dial.end.log': [
    'Two men and a hen. Good. Then I can stop counting his days for him.',
    'Dagny, about the keeper of a lightship who had waited for weeks to be relieved.',
  ],
  'dial.end.letters': [
    'That horse. She never said which side the child’s on.',
    'Dagny, about a letter from a child that was read out on the radio, with a drawing of a horse.',
  ],
  'dial.end.recipes': [
    'Onion soup. I’ve written it down. It’s the first thing of hers I’d dare to.',
    'Dagny, about a cooking programme that is usually a smugglers’ code.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
