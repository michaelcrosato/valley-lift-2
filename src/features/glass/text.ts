import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Window panes for a town whose windows have been boarded up for years. Dagny has had them standing among the nettles at the
 * camp: they were meant for a control tower that was never built. She is blunt and dry. Tilda is eleven, repeats what
 * grown-ups say, takes things literally, and ends with "over". Casper carries the panes, and Yara, the doctor of the town,
 * pulls the nails out of the boards and does the putty. Hedda is Casper's mother, and Oleg is the baker.
 */
const text = defineText({
  'cargo.glass': ['Window glass', 'In crates.'],
  'glass.panes': [
    '{n, plural, one {pane} other {panes}}',
    'Under a large number: how many panes of window glass in the cabin are still whole. Very little room.',
  ],

  'glass.first.title': ['Glass for Sorrel', 'The title of a job.'],
  'glass.first.brief': [
    'Eighty windows in Sorrel are nailed up with boards. I have glass that I was never going to need. They pay by the pane, and only for the ones that are still one pane.',
    'Typed on a job slip by Dagny.',
  ],
  'glass.second.title': ['More glass for Sorrel', 'The title of a job.'],
  'glass.second.brief': [
    'Four more crates out of the nettles. The first lot is in, and now they stand in front of it and look at things.',
    'Typed on a job slip by Dagny. The crates stood among nettles behind the camp.',
  ],
  'glass.last.title': ['The last of the glass', 'The title of a job.'],
  'glass.last.brief': [
    'The last four crates. When they’re gone I’ll have a lot of nettles, and they’ll have a view.',
    'Typed on a job slip by Dagny. The crates stood among nettles behind the camp.',
  ],
  'glass.risk': [
    'The shaking. It’s worst between hovering and flying, so don’t stay there.',
    'On the job paper, after “Mind”. The helicopter shudders at low speed.',
  ],
  'glass.terms': [
    'and {each, number} for every whole pane, {all, number} more if they all are',
    'On the job slip, right after the pay. Money.',
  ],
  'glass.slip.fee': ['For going', 'The first line on the pay slip.'],
  'glass.slip.panes': [
    '{n, plural, one {# whole pane} other {# whole panes}}',
    'A line on the pay slip: panes of window glass.',
  ],
  'glass.slip.all': ['Not one of them broken', 'A line on the pay slip, with money on top for it.'],

  'glass.call.1': ['I’ve counted our windows. Eighty of them are wood. Over.'],
  'glass.call.2': ['Wood.', 'Dagny repeats the word, after hearing that eighty windows are boarded up.'],
  'glass.call.3': ['You can’t see out. It’s always night in there. Over.'],
  'glass.call.4': [
    'I’ve got seventy-two panes standing in the nettles.',
    'Dagny. Panes of window glass, behind the camp.',
  ],
  'glass.call.5': ['That’s nearly eighty! Over!'],
  'glass.call.second.1': [
    'The end of the street’s still wood. They come to our window to look out. There’s a queue. Over.',
    'Tilda. Some houses have glass in their windows now, and the others still have boards.',
  ],
  'glass.call.second.2': ['Tell them to hold on. I’ve got four more crates.'],
  'glass.call.last.1': [
    'There are four crates left. After that it’s only nettles.',
    'Dagny. Crates of glass.',
  ],
  'glass.call.last.2': ['Do the nettles mind? Over.', 'Tilda. The crates have stood among them for years.'],
  'glass.call.last.3': ['They’ll get over it.', 'Dagny, about the nettles.'],
  'glass.call.still': [
    'The glass is still here. So are the nettles.',
    'Dagny. You did not want to fly it the last time she asked.',
  ],
  'glass.call.again.1': [
    'The glass. Again. I’ve stopped counting it, it only upsets me.',
    'Dagny. The last load of glass never got there.',
  ],
  'glass.call.again.2': [
    'Four crates of glass, second try. The same glass. Well. Other glass.',
    'Dagny. The last load of glass never got there.',
  ],

  'glass.take': [
    'They were going to build me a tower here. The windows came. The rest didn’t.',
    'Dagny tells where the glass is from: a control tower for her was never finished.',
  ],
  'glass.take.again.1': [
    'More of my tower. Mind it, I’ve been attached to it.',
    'The glass was meant for a control tower.',
  ],
  'glass.take.again.2': [
    'Good. Think of something quiet.',
    'You took the job: glass, which must not be shaken.',
  ],
  'glass.loaded': [
    'Twenty-four panes. Slow isn’t gentle: she shakes worst between hovering and flying. Get through that quickly, and then leave her alone.',
    'How to fly glass. She is the helicopter.',
  ],
  'glass.loaded.again.1': [
    'They’re in. Be quick where she shakes, and quiet where she doesn’t.',
    'Panes of glass. She is the helicopter.',
  ],
  'glass.loaded.again.2': ['Twenty-four. I’ve told them you’re good at this. Don’t make me a liar.'],

  'glass.up': [
    'Go on. I’ll keep quiet. I want to hear them.',
    'You take off with the panes of glass. She listens to them over the radio.',
  ],

  'glass.rattle': ['Hear that? That’s money.', 'The panes of glass rattle in the cabin.'],
  'glass.shudder.1': [
    'That’s the shudder. Get through it, don’t sit in it.',
    'The helicopter shakes at this speed, and the glass rattles.',
  ],
  'glass.shudder.2': ['Faster or slower. Just not that.', 'The helicopter shakes at this speed.'],
  'glass.shudder.3': ['You’re sitting right in the shakes. Push on.', 'The helicopter shakes at this speed.'],
  'glass.fast': [
    'Too fast is too fast. She shakes at that end as well.',
    'She is the helicopter. It shakes at very low speed, and at very high speed.',
  ],
  'glass.red': [
    'Less lever. You’re wringing her out, and they can feel it.',
    'She is the helicopter: the engine gives all it has. They are the panes of glass.',
  ],
  'glass.broken.first': ['…Was that one of them? That was one of them.', 'A pane of glass has broken.'],
  'glass.broken.1': ['That was somebody’s kitchen.', 'A pane of glass has broken. It was for a window.'],
  'glass.broken.2': ['One less to wash.', 'A pane of glass has broken.'],
  'glass.broken.3': ['There goes a view.', 'A pane of glass has broken.'],
  'glass.broken.4': ['That house keeps its boards, then.', 'A pane of glass has broken.'],
  'glass.broken.5': [
    'That was sixteen. Now it’s gravel.',
    'Money: that is what they pay for a whole pane of glass.',
  ],
  'glass.broken.6': ['Glass. …It was glass.', 'A pane of glass has broken.'],
  'glass.half': ['That’s half of them. You can stop practising.', 'Half of the panes of glass are broken.'],
  'glass.calm.1': ['Not a sound back there. That’s how you do it.', 'The glass in the cabin is quiet.'],
  'glass.calm.2': [
    'I can’t hear them at all. Are you sure you took them?',
    'The panes of glass in the cabin.',
  ],
  'glass.calm.3': ['Quiet as a church. Leave her exactly like that.', 'She is the helicopter.'],
  'glass.near.1': [
    'Start slowing now, and take your time. Only the last bit’s where she shakes. Be quick there.',
    'She is the helicopter.',
  ],
  'glass.near.2': ['Long and easy from here. Then straight through the shakes, and down.'],
  'glass.near.3': ['Nearly there. Don’t creep in, she’ll shake them to bits.', 'She is the helicopter.'],
  'glass.down': [
    'Down, and nobody said a word back there. …Me neither.',
    'A soft landing, and the glass is whole.',
  ],

  'glass.thanks.all.1': [
    'All of them! Every single one! Hedda says you may come in with your boots on. Over!',
    'All the panes of glass have arrived whole.',
  ],
  'glass.thanks.all.2': [
    'Twenty-four! I counted them without touching. Nobody believes me about the touching. Over.',
    'All the panes of glass have arrived whole.',
  ],
  'glass.thanks.most.1': [
    '{n, number}! Yara says the rest is very pretty gravel. Over.',
    'So many panes of glass have arrived whole.',
  ],
  'glass.thanks.most.2': [
    '{n, number} whole ones. I’m allowed to count them but not to breathe on them. Over.',
    'So many panes of glass have arrived whole.',
  ],
  'glass.thanks.most.3': [
    '{n, number}. The other ones are jigsaws. Oleg’s tried. Over.',
    'So many panes of glass have arrived whole.',
  ],
  'glass.thanks.some.1': [
    '{n, number}. We’ll put them where the people are. Over.',
    'Only so few panes of glass have arrived whole.',
  ],
  'glass.thanks.some.2': [
    '{n, number}. Hedda says that’s {n, number} more than yesterday. Over.',
    'Only so few panes of glass have arrived whole.',
  ],
  'glass.thanks.none.1': [
    'There’s a lot of it. It’s just very small. Over.',
    'Tilda. All the panes of glass arrived broken.',
  ],
  'glass.thanks.none.2': [
    'I’m not saying anything. I want you to notice that.',
    'Dagny, about the broken glass.',
  ],

  'glass.seen': [
    'I can see you! You’re much smaller than you sound. Over!',
    'The first pane is in a window, and Tilda looks out through it at the helicopter.',
  ],
  'glass.one': [
    'The first one’s in! You can see right through it. Hedda says that’s the idea. Over.',
    'The first pane of glass is in a window.',
  ],
  'glass.carries': [
    'Casper carries them one at a time. Nobody’s allowed to talk to him. Not even Corporal. Over.',
    'Panes of glass. Corporal is Casper’s cat.',
  ],
  'glass.nails': [
    'Yara pulls the nails out. She says it’s like teeth, only quieter. Over.',
    'Out of the boards on the windows. Yara is the doctor.',
  ],
  'glass.cut': [
    'One pane does one window. Yara cuts them. Nobody’s asked where she learned that. Over.',
    'Window panes. Yara is the doctor.',
  ],
  'glass.putty': [
    'Yara does the putty. She says it’s the first time today nobody’s screamed. Over.',
    'Round the new window panes. Yara is the doctor.',
  ],
  'glass.hedda': [
    'Hedda can see the whole street now. She’s already told two people off. Over.',
    'There is glass in her windows again.',
  ],
  'glass.oleg': [
    'Oleg’s waved at me out of every one of his windows. Over.',
    'There is glass in his windows again.',
  ],
  'glass.boards': [
    'Oleg bakes with the boards now. The bread tastes of window. Over.',
    'The boards that were nailed over the windows. Oleg is the baker.',
  ],
  'glass.yara': [
    'Yara says now she can see who’s coming, and how ill they are. Over.',
    'Yara is the doctor. There is glass in her windows again.',
  ],
  'glass.far': [
    'There are people in the end house I’d never seen before. They’ve always lived there. Over.',
    'There is glass in the windows there, after years of boards.',
  ],
  'glass.all': [
    'They’re all in! That’s {count, number} windows. Hedda’s washed hers twice, so everybody can see she’s got some. Over.',
    'The panes of glass are in the windows.',
  ],
  'glass.all.again': [
    '{count, number} now! You can see who’s at home. It’s everybody. Over.',
    'So many windows have glass in them.',
  ],
  'glass.done.1': [
    'That’s the last one. {count, number} windows! Oleg’s keeping his boards upstairs. He sleeps when it’s light. Over.',
    'So many windows have glass in them. Oleg is the baker, and works at night.',
  ],
  'glass.done.2': [
    'Well. That was my tower.',
    'Dagny. The glass was meant for a control tower that was never built.',
  ],
  'glass.done.3': ['It’s still a tower. It’s only lying down. Over.', 'Tilda, to comfort Dagny.'],

  'glass.sees.1': [
    'I can see you from my window. You’re a dot. …You’re a bigger dot. Over.',
    'Tilda looks out at the helicopter, which is coming closer.',
  ],
  'glass.sees.2': [
    'I saw you before I heard you! That’s never happened before. Over.',
    'Tilda has a window now.',
  ],
  'glass.sees.3': [
    'There’s a fly on my window. …No. That’s you. Over.',
    'Tilda watches the helicopter come.',
  ],
  'glass.sees.4': ['I’m waving. You can’t see it yet. You will. Over.', 'Tilda at her window.'],
  'glass.sees.5': [
    'You’re on the left side of my window. Now you’re in the middle. Don’t stop. Over.',
    'Tilda watches the helicopter come.',
  ],
  'glass.sees.6': [
    'I don’t have to run out any more. I only have to look up. It’s much warmer. Over.',
    'Tilda has a window now, and sees the helicopter from her desk.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
