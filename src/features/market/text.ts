import { defineText, type TextOf } from '#text/messages.ts';

/**
 * A market in Sorrel, the first since the war. Dagny runs the camp and the radio, and is blunt and dry. She has sent the
 * player out every day and has never sat in the helicopter herself. Tilda is eleven, speaks for Sorrel on the radio, takes
 * what people say at its word, and ends with "over". Ylva keeps watch on a broken bridge, alone, and carves spoons of an
 * evening. Casper is her brother. Runa makes cheese up on the mountain. Nobody says anything about whether the player is a
 * man or a woman.
 */
const text = defineText({
  'cargo.peaches': ['Tinned peaches', 'Army stock, and older than the war.'],
  'cargo.carved': ['Wooden spoons', 'Carved by hand, a small box of them.'],
  'cargo.cheese': ['Cheese', 'Whole wheels of it, on a pallet.'],
  'cargo.wares': ['Something for the market', 'A box in somebody’s arms.'],

  'market.title': ['Market day', 'The title of a job.'],
  'market.brief': [
    'There’s a market in Sorrel at ten, the first since before the war. Pick up what’s on the list, in any order, and have it there before the bell. I’m on the list too, between the peaches and the spoons. I’ve never sat in that thing, so no tricks.',
    'Typed on a job slip by Dagny. The bell rings at ten in the morning. The thing is the helicopter.',
  ],
  'market.again.title': ['Market day again', 'The title of a job.'],
  'market.again.brief': [
    'Same list, same bell at ten. I’m coming along, because somebody in that town still owes me for three tins.',
    'Typed on a job slip by Dagny. She sells tinned peaches there.',
  ],
  'market.terms': [
    'and {each, number} for every other table that’s full when the bell rings',
    'Follows the pay on a job slip. Money without a currency.',
  ],
  'market.fact.fetch': ['{what}: {place}', 'What to pick up and where, on a job slip.'],
  'market.fact.her': ['Dagny, with her own cash box', 'Who comes along, on a job slip.'],
  'market.fact.risk': [
    'The tables stand beside the pad. Don’t hover near them.',
    'What to look out for, on a job slip. The wind of the rotor would clear them.',
  ],

  'market.goal.fetch': [
    '{what} from {place}. {minutes, number} minutes to the bell',
    'The bell opens the market. What is a kind of goods.',
  ],
  'market.goal.late': ['{what} from {place}. The market has begun'],
  'market.goal.town': ['That’s everything. To {place}, {minutes, number} minutes to the bell'],
  'market.goal.begun': ['To the market in {place}. It has begun'],
  'market.goal.stalls': ['They’re setting up the tables'],
  'market.goal.on': ['It’s market day. Stay a while', 'There is nothing to do but to watch.'],
  'market.goal.back': ['The market is over. Fetch Dagny from {place}'],
  'market.goal.wool': ['Dagny is tying the wool on', 'A piece of wool, to the windscreen.'],

  'market.slip.peaches': ['Your share of the peaches', 'On a pay slip. Dagny has sold tins of them.'],
  'market.slip.peaches.late': ['Your share of the peaches, after the rush', 'On a pay slip. She came late.'],
  'market.slip.none': [
    'Eighty-six kilos of peaches, flown there and back',
    'On a pay slip, without any pay.',
  ],
  'market.slip.stalls': [
    '{n, plural, one {# full table} other {# full tables}} at the bell, at {each, number}',
    'On a pay slip.',
  ],
  'market.slip.late': [
    '{n, plural, one {# table that filled up late} other {# tables that filled up late}}, at {each, number}',
    'On a pay slip.',
  ],
  'market.slip.blown': [
    '{n, plural, one {# table, cleared by your rotor} other {# tables, cleared by your rotor}}',
    'On a pay slip: what was on them has blown away.',
  ],
  'market.ledger': ['Two spans of blue wool', 'In the account book.'],

  'market.call.1': ['Sorrel is having a market. At ten, with a bell. And you’ve got a list.'],
  'market.call.2': ['Like before the war! There are four tables. I counted them twice. Over.'],
  'market.call.3': ['I’m on the list as well. Don’t say anything. Just keep the seat free.'],
  'market.call.still.1': ['The market won’t wait for us. It’s ten o’clock there as well.'],
  'market.call.still.2': ['I’ve got my good jacket on. So whenever you’re ready.'],
  'market.call.again.1': ['Market day. Same bell, same list, and I still have peaches.'],
  'market.call.again.2': ['They’ve put the tables out in Sorrel again. Ten o’clock. I’m coming along.'],
  'market.call.again.3': ['It’s market day, and this time I’m bringing change.'],
  'market.call.again.4': ['Sorrel wants us at ten. All of us, with everything on the list.'],
  'market.missed.1': ['We put the tables back in. They’ll keep. Over.'],
  'market.missed.2': ['No market today, then. Oleg has gone home with his coins. Over.'],
  'market.take': ['Peaches first. They were meant for a war. It’s over, so now they’re for sale.'],
  'market.take.again.1': ['Peaches first, then me. In that order, please.'],
  'market.take.again.2': ['Good. I’ll load, and then you’ve got company.'],
  'market.take.again.3': ['Good. And no corners today, the tins remember everything.'],

  'market.sits': ['I send this thing out every day. I’ve never sat in it. Where do I put my hands?'],
  'market.up': ['Oh. That’s my camp? I thought it was bigger.'],
  'market.up.again.1': ['I still hold on. It’s not fear any more, it’s manners.'],
  'market.up.again.2': ['There it goes again, my camp. Like a stamp on a letter.'],
  'market.up.again.3': ['Go on, then. I’ve told the dog who’s in charge.'],
  'market.up.again.4': ['You’ve cleaned the windscreen. Don’t think I haven’t noticed.'],
  'market.minds': [
    'Nobody answers at Camp Larkspur, so I’m Larkspur now. Hello, Sorrel. Hello, Larkspur. Over.',
  ],
  'market.seat': ['So it’s this seat that squeaks. All this time I thought it was you.'],
  'market.voice': ['It’s odd. I keep wanting to call you and ask where we are.'],
  'market.heights': ['I’m fine. I’m only holding on to this because it’s here.'],
  'market.tins': ['Best before three years ago, it says on the tins. That was advice, not an order.'],
  'market.hill': ['From up here you’d think that somebody had planned all this.'],
  'market.half.1': ['Less than half an hour to the bell. I don’t want to be the one they’re waiting for.'],
  'market.half.2': [
    'Look at the time. If we’re late, we’re fashionable, and I haven’t got the shoes for it.',
  ],
  'market.half.3': ['That bell won’t wait. Skip something, if you have to.'],
  'market.ten.1': ['That was ten. Never mind. People who’ve waited four years can wait for a tin.'],
  'market.ten.2': ['Ten o’clock. They’ve started without my peaches. Brave of them.'],

  'market.ylva': [
    'I’ve got a box for the market. Land on the road, behind the barrier. Nose to the gap, tail to the trees.',
  ],
  'market.ylva.again.1': ['More spoons. Same spot, on the road behind the barrier.'],
  'market.ylva.again.2': ['I’ve been busy. Come down on the road and I’ll put the box in.'],
  'market.ylva.again.3': ['The box is packed. You know where, and mind the walls.'],
  'market.spoons': ['Forty-one spoons. One for every evening that nobody came over this bridge.'],
  'market.given.1': ['These are good. I’d have carved a few too, with that many evenings.'],
  'market.given.2': ['You’re smaller than your voice. Now go, before I ask you in for soup.'],
  'market.given.again.1': ['That’s all of them. If one has a bird on it, that’s not for Casper.'],
  'market.given.again.2': ['There. And if somebody asks, they’re walnut. They nearly are.'],
  'market.given.again.3': ['That’s the lot. Tell them I want to hear who bought the big one.'],
  'market.runa': ['Six wheels. The one with the dent is the best, so don’t let anybody have it cheap.'],
  'market.runa.again.1': ['Cheese for the market. It’s heavy and it’s quiet, the best kind of load.'],
  'market.runa.again.2': ['Six more wheels. Tell them it’s older than last week’s, and so is the price.'],
  'market.smudge': ['So people do live here. On my map it’s a coffee stain.'],

  'market.people': ['All right. It’s only people. I talk to them every day.'],
  'market.first': ['There’s something on a table! That makes it a market. Over.'],
  'market.opens': ['That was ten! The market is open! Everybody act as if we did this all the time! Over.'],
  'market.opens.early': [
    'Everybody’s here, so Oleg rang the bell already. It’s ten o’clock when he says so. Over.',
  ],
  'market.opens.again.1': ['The market is open! Over.'],
  'market.opens.again.2': ['That was the bell. You can buy things now. Before, it was only looking. Over.'],
  'market.opens.again.3': ['Open! Yara was first in the queue. She’s also last. Over.'],
  'market.opens.again.4': [
    'It’s market time. If you want cheese, hurry, I’ve seen how Oleg looks at it. Over.',
  ],
  'market.empty': [
    'There’s a table with nothing on it. I’ve put a stone there, so it doesn’t look sad. Over.',
  ],
  'market.name': ['Somebody just shook my hand and said my name. Here I’ve only ever been a voice.'],
  'market.taller': ['Dagny is taller than on the radio. Over.'],
  'market.bird': [
    'Sold one to Oleg. He asked what the bird on it costs extra. I said it came with the silence.',
  ],
  'market.cheese': ['Yara has tasted the cheese four times. She says she still isn’t sure. Over.'],
  'market.trade': ['I’ve just been paid in eggs. I said yes before I knew what to do with them.'],
  'market.talk.1': ['Somebody paid for peaches with a button. It was a very good button. Over.'],
  'market.talk.2': ['Oleg says he only came to look. He’s carrying three things. Over.'],
  'market.talk.3': ['Two people are arguing about a price, and both are smiling. Is that allowed? Over.'],
  'market.talk.4': ['Everybody’s talking at once, and nobody uses a radio. Over.'],
  'market.blown.1': ['That was a table. Now it’s weather. Keep away from the stalls!'],
  'market.blown.2': ['You’ve just done my spring cleaning. Get that rotor away from here!'],
  'market.wool': [
    'There’s a bit of blue wool left, two spans of it. Nobody wants it, and your windscreen needs it. Fifteen.',
  ],
  'market.wool.buy': ['Buy it'],
  'market.wool.no': ['No, thanks'],
  'market.wool.pity': ['Your loss. It would have told you which way you’re really flying.'],
  'market.wool.bought': ['Good. I’ll tie it on before we go. You’ll see.'],
  'market.over': [
    'All gone! Even the tin with the dent! We’ll do it again when there are more things. Over.',
  ],
  'market.over.again.1': ['Sold out. The tables are going back in. Over.'],
  'market.over.again.2': ['That’s the end of the market. Nobody’s going home, though. Over.'],
  'market.over.again.3': ['Everything’s gone. Somebody has even asked for the stone. Over.'],
  'market.over.none.1': ['They’ve taken the tables in. Let’s go home, and we don’t talk about it.'],
  'market.over.none.2': ['Too late. Well, the peaches have seen the world now.'],

  'market.tied': [
    'See the wool? It should point straight back at you. If it leans, you’re flying sideways. You often are.',
  ],
  'market.home.1': ['Take me home. My face hurts. I think that was smiling.'],
  'market.home.2': ['Home. And slowly, I’m carrying eggs.'],
  'market.home.3': ['Back to the camp. Somebody’s got to be there when nobody calls.'],
  'market.home.4': ['Off we go. Wave. They’re all looking, so wave.'],
  'market.nine': ['An old woman bought nine tins. She doesn’t like peaches, she says. It’s for the tins.'],
  'market.yes': ['They want to do it again. I said I’d have to think about it. I have. Yes.'],
  'market.back': ['There. Same camp as this morning. And now I know who I’m talking to all day.'],
  'market.walk': ['Then I’ll walk home. It’s a valley, not an ocean.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
