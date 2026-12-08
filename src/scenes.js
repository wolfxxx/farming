import { SCENES_LATE } from './scenes2.js';
// Staged heart-event scenes: a few lines, then a choice. {name} is replaced with the farmer's name.
export const SCENES = {
  hazel: {
    1: { lines: ["Oh! {name}! Perfect timing — I was just about to close for lunch.", "I set these aside the moment they came in. First pick of the season, just for my favourite customer."],
      choice: { q: 'Hazel looks hopeful.', opts: [["You're the best, Hazel.", "Hehe. Don't tell the others I play favourites!", 40], ["Do I get a discount too?", "Ha! Don't push your luck, farmer.", 10]] }, gift: ['seed_strawberry', 3] },
    2: { lines: ["Can I tell you something silly? I keep a little notebook of every seed I've ever sold.", "My grandmother started it. Every page is a garden somewhere in this valley.", "Yours is getting a whole chapter."],
      choice: { q: 'She hands you a worn paper packet.', opts: [["I'll make her proud.", "…I think you already have.", 50], ["Can I read the notebook?", "Maybe one day. If you keep visiting.", 25]] }, gift: ['seed_cauliflower', 5] },
    4: { lines: ["I almost sold the market last winter, you know. Nobody was buying.", "Then you came along, and suddenly the whole valley started smiling again.", "So… thank you. Really."],
      choice: { q: 'Hazel squeezes your hand.', opts: [["We make a good team.", "We really do. Here — my secret fertilizer recipe.", 60], ["I just like vegetables.", "Ha! Liar. Here, take this anyway.", 30]] }, gift: ['fertilizer', 15] },
  },
  tobias: {
    1: { lines: ["Hm. You again.", "…Found a spare bobber in my tackle box. Red ones are luckier. Everyone knows that."],
      choice: { q: 'Tobias holds it out without looking at you.', opts: [["Thanks, Tobias.", "Hmph. Don't mention it. Really. Don't.", 40], ["Is that actually true?", "No idea. Worked for fifty years, didn't it?", 30]] }, xp: ['fishing', 50] },
    2: { lines: ["My Marta used to sit right here. She'd read while I fished.", "Never caught much. Didn't matter.", "Here. My lucky bait. Don't need luck at my age — got this view instead."],
      choice: { q: 'The pond is very quiet.', opts: [["Tell me about her.", "…She laughed at everything. Even my jokes. Especially my jokes.", 60], ["It's a beautiful view.", "Aye. Best in the valley.", 30]] }, xp: ['fishing', 100] },
    4: { lines: ["Forty years on this bench with Marta.", "Feels good to share it again.", "Here. Caught these this morning. Thought of you."],
      choice: { q: 'Tobias pats the spot beside him.', opts: [["(Sit with him a while.)", "…Thank you, kid.", 70], ["Same time tomorrow?", "Heh. Don't be late.", 40]] }, gift: ['catfish', 2] },
  },
  mira: {
    1: { lines: ["Hold still.", "Your axe has been bugging me for days. A few strokes with the file and… there. Now it won't embarrass me."],
      choice: { q: 'Mira admires her work.', opts: [["You're a genius.", "I know. But it's nice to hear.", 40], ["It was fine before!", "It was a crime before.", 20]] }, xp: ['foraging', 50] },
    2: { lines: ["Leftover offcuts from the new benches. Better on your farm than in my scrap pile.", "Build something nice. Then show me."],
      choice: { q: 'She drops a heavy bundle at your feet.', opts: [["I'll build you a bench.", "Ha! Now you're speaking my language.", 50], ["That's a lot of wood…", "That's the point, farmer.", 25]] }, gift: ['wood', 50] },
    4: { lines: ["I made you something. Don't laugh.", "It's a scarecrow. With your initials. Took me three nights.", "Keep those crows honest, alright?"],
      choice: { q: 'Mira is pretending not to watch your reaction.', opts: [["I love it, Mira.", "…Yeah? Good. Good.", 70], ["Is that my hat on it?", "It's a tribute. Shush.", 40]] }, gift: ['scarecrow', 1] },
  },
  pip: {
    1: { lines: ["{name}! {name}! I found a FROG and I named it after you!", "…It hopped away. But it's still yours!", "Also I found treasure. You can have it."],
      choice: { q: 'Pip presents a suspiciously shiny pebble.', opts: [["Wow, real treasure!", "I KNEW it! I'm gonna be a treasure hunter!", 40], ["That's quartz, I think.", "Quartz is the BEST treasure. Everyone knows.", 30]] }, gift: ['quartz', 1] },
    2: { lines: ["I picked these for you! Most of them made it!", "Some got a little squashed. I ate those. For safety."],
      choice: { q: 'Pip beams, juice on his chin.', opts: [["Very responsible of you.", "I KNOW. I'm basically a grown-up.", 50], ["You've got juice on you.", "That's… my face paint.", 30]] }, gift: ['strawberry', 4] },
    4: { lines: ["I made you a drawing!", "That's you, and that's a really big chicken, and that's the sun. He's wearing sunglasses.", "You can keep it forever."],
      choice: { q: 'You hang it in your heart.', opts: [["It's going on my wall.", "REALLY?! Best day EVER!", 70], ["Why sunglasses?", "Because it's SUNNY, obviously.", 40]] }, energy: 20 },
  },
  june: {
    1: { lines: ["There you are, dear. I've been baking.", "My famous berry tart. The secret is love. And far too much sugar."],
      choice: { q: 'June presses a warm bundle into your hands.', opts: [["It smells amazing!", "Odell used to say the same. Enjoy it, dear.", 40], ["Too much sugar?", "There's no such thing at my age.", 30]] }, gift: ['berrytart', 1] },
    2: { lines: ["I found this in the town hall archive.", "Odell's planting notes. Forty years of them.", "He'd want you to have them."],
      choice: { q: 'The pages are covered in tiny, careful handwriting.', opts: [["I'll treasure these.", "I know you will. That's why I gave them to you.", 50], ["He had messy handwriting.", "Ha! He did, didn't he. Terrible.", 30]] }, xp: ['farming', 150] },
    4: { lines: ["The town council has voted.", "Well — I voted. I am the council.", "{name}, you are Hollowbrook's Farmer of the Year!"],
      choice: { q: 'June pins a ribbon on you.', opts: [["I'm honoured, June.", "The honour is ours, dear.", 70], ["Was it a close vote?", "Unanimous, I'm told.", 40]] }, gold: 1000 },
  },
  felix: {
    1: { lines: ["Hey, {name}! I wrote a verse about your chickens.", "It's mostly clucking. They loved it.", "Here — I was saving these."],
      choice: { q: 'Felix tosses you two apples.', opts: [["Play it for me sometime?", "Ha! Front row seat, I promise.", 40], ["Chickens have taste.", "Discerning critics, every one of them.", 30]] }, gift: ['apple', 2] },
    2: { lines: ["Sit down a sec. Close your eyes.", "(Felix strums a soft, slow melody. The square goes quiet.)", "…That one's new. You're the first to hear it."],
      choice: { q: 'The last note hangs in the air.', opts: [["It was beautiful.", "…Thanks. Really.", 50], ["What's it called?", "Haven't decided. Maybe after you.", 40]] }, restore: 30 },
    4: { lines: ["I've played a hundred towns. Never stayed more than a season.", "But I think I'm staying in Hollowbrook.", "Here. Wild berries from the woods. A thank-you, I guess."],
      choice: { q: 'Felix grins, a little shy.', opts: [["I'm glad you're staying.", "Me too. Me too.", 70], ["The woods? Show me sometime.", "Deal. There's a secret spot by the stream.", 40]] }, gift: ['blueberry', 6] },
  },
};

for (const [id, ev] of Object.entries(SCENES_LATE)) Object.assign(SCENES[id], ev);
