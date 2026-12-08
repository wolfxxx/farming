// Character- and item-aware gift reactions. {item} is the item's name.
// Lookup order: exact item line → category line for this mood → generic mood line.
export const GIFT_TALK = {
  hazel: {
    items: {
      strawberry: "Strawberries! Oh, these are perfect — I'm keeping every single one. Don't tell my customers.",
      sunflower: "A sunflower! It's going right on the counter. Business is always better with a sunflower around.",
      cauliflower: "Look at the size of this cauliflower! Grandma would have written a whole page about it.",
      melon: "A whole melon? For me? I'm going to eat it with a spoon, standing up, right now.",
      berrytart: "You made a berry tart?! I might cry. I'm not crying. It's the pollen.",
      egg: "Fresh eggs! I'll bake something. Maybe. If I don't just eat them fried.",
      wood: "Um. Wood. I… sell this, you know. For two gold.",
      stone: "A rock. Thank you. I'll… put it with my other rocks.",
    },
    cat: {
      love: { crop: "This {item} is beautiful — the kind of thing I'd put front and centre in the stall!" },
      like: { crop: "Ooh, {item}! Nicely grown, too — you're getting good at this.", fish: "A {item}? Not my usual, but Tobias says I need more fish in my diet.", food: "Mm, you cooked this {item}? That's lunch sorted!" },
      neutral: { resource: "Oh, {item}. Very… practical. Thanks!", gem: "Pretty! I'll put this {item} in the window to catch the light.", fish: "A {item}. I'll, um, find a use for it!", forage: "Some {item}! A little taste of the wild." },
    },
    love: ["{item}! You remembered! You're my favourite customer — and my favourite friend."],
    like: ["Aw, {item}! That's really thoughtful of you."],
    neutral: ["Oh, {item}! Thanks — that's sweet of you.", "{item}? I'll find a spot for it on the stall. Thank you!", "Aw, you thought of me! {item} it is."],
    dislike: ["Oh. {item}. That's… thank you. I think."],
  },
  tobias: {
    items: {
      catfish: "A mud catfish. Hmph. Caught in the rain, I'll bet. Not bad.",
      egg: "Fresh eggs. Marta kept hens, you know. …Means a lot, kid.",
      pumpkin: "A pumpkin. Marta carved one every fall. Guess I'll carve this one for her.",
      koi: "…A koi. Marta always wanted to see one. Thank you, kid.",
      trout: "Brook trout. Speckled like a hen's egg. Now that's a fish.",
      fishstew: "Fish stew? Smells like Marta's. Don't you dare tell me how you made it.",
      salad: "Salad. Hm. You trying to make me live forever? …Thanks.",
    },
    cat: {
      love: { fish: "{item}. Now you're speaking my language.", food: "Hot {item}. Haven't had a proper meal in weeks. Thanks." },
      like: { fish: "A {item}. Decent size. You're learning.", crop: "{item}, eh? Marta grew these. Good ones." },
      neutral: { crop: "Hm. {item}. It'll do.", gem: "Shiny. Not much use to a fisherman, but… thanks.", resource: "{item}. Hm. Could fix the jetty with this, I s'pose." },
    },
    love: ["…{item}. Huh. You've got good instincts, kid."],
    like: ["{item}. Hm. Appreciated."],
    neutral: ["Hm. {item}. Thanks, I s'pose.", "{item}. Marta would've known what to do with this. I'll manage.", "Hmph. {item}. …Appreciated, kid."],
    dislike: ["{item}? What am I supposed to do with that?"],
  },
  mira: {
    items: {
      copper: "Copper ore! Now THAT is a gift. I'm already thinking about what to forge.",
      quartz: "Quartz — clean, too. I'll set it into a handle. Watch this space.",
      amethyst: "An amethyst?! Do you know how hard these are to find? You're getting the next upgrade at cost.",
      ruby: "A RUBY. Okay. Okay. I need to sit down. This is going in something special.",
      wood: "Good timber. Straight grain. You know your stuff.",
      strawberry: "Ugh, too sweet. My teeth hurt just looking at it.",
    },
    cat: {
      love: { gem: "A {item}! The real deal. Nobody ever gives me the good stuff.", resource: "{item}? Perfect. I was running low." },
      like: { resource: "{item}! Always useful in a workshop.", food: "Fuel for the forge. And by forge, I mean me. Thanks for the {item}." },
      neutral: { crop: "{item}. I'll eat it at the anvil. Thanks.", fish: "A {item}. Smells like the pond. …Thanks?", forage: "{item}. Huh. Not my thing, but I appreciate it." },
      dislike: { crop: "{item}? Not a fan. Bring me ore next time." },
    },
    love: ["{item}! Now this I can use. You get me."],
    like: ["Nice, {item}. Good pick."],
    neutral: ["{item}. Cool. Thanks.", "{item}? Huh. I'll find a use for it. I always do.", "Not what I'd pick, but thanks. {item} goes on the shelf."],
    dislike: ["{item}? Yeah… no. Not for me."],
  },
  pip: {
    items: {
      quartz: "IS THIS A DIAMOND?! It's a diamond. I'm calling it a diamond.",
      amethyst: "PURPLE TREASURE!! I'm gonna be the richest kid in Hollowbrook!",
      ruby: "A real ruby?! Can I keep it forever? Like FOREVER forever?",
      strawberry: "STRAWBERRIES!! These are my favourite! Okay, everything's my favourite. But these MOST.",
      egg: "An egg! Do you think if I keep it warm it'll hatch into a dragon? …A chicken is fine too.",
      mushroom: "Ew, a mushroom. Wait, is it a magic one? …No? Okay, ew.",
      salad: "Salad?! You're as bad as my mum!",
    },
    cat: {
      love: { food: "You MADE this {item}?! You're the best cook in the whole world!" },
      like: { gem: "Treasure! A {item}! I'm putting it in my treasure box!", fish: "A {item}! It's so slimy! I love it!" },
      neutral: { resource: "{item}? Is it… a toy? Okay, I'll make it a toy.", crop: "{item}. Mum says vegetables make you tall. Thanks!" },
      dislike: { crop: "Bleh, {item}! Vegetables are the WORST!" },
    },
    love: ["WOW, {item}!! This is the BEST thing anyone's ever given me!"],
    like: ["Cool, {item}! Thanks!!"],
    neutral: ["Oh, {item}. Thanks, I guess!", "{item}! Is it for my collection? Everything is for my collection.", "Ooh, {item}. I'm gonna show Mum!"],
    dislike: ["Ewww, {item}! Gross!"],
  },
  june: {
    items: {
      pumpkin: "A pumpkin! Oh, the pies I'll make. You'll get the first slice, dear.",
      pumpkinsoup: "Pumpkin soup… Odell's favourite. You've made an old woman very happy.",
      berrytart: "A berry tart! Better than mine? Hush. Don't answer that.",
      cauliflower: "What a magnificent cauliflower! This would win a ribbon, you know.",
      wood: "Oh! Firewood. How… practical, dear. Thank you.",
    },
    cat: {
      love: { food: "Home-cooked {item}! The way to a mayor's heart, I'm afraid.", crop: "This {item} is prize-winning, dear. I'd know." },
      like: { crop: "Lovely {item}. Hollowbrook soil grows the best.", forage: "{item} from the wild! Odell used to bring me these." },
      neutral: { gem: "How pretty. I'll put this {item} on the mantel.", fish: "A {item}! I'll have it for supper. Thank you, dear." },
      dislike: { resource: "{item}? Oh, dear. Well, it's the thought that counts." },
    },
    love: ["Oh, {item}! You spoil me, dear."],
    like: ["How thoughtful — {item}! Thank you, dear."],
    neutral: ["{item}. That's very kind of you, dear.", "Why, {item}! I'll put it to good use, dear.", "How thoughtful. {item} — Odell would have liked you."],
    dislike: ["Oh… {item}. Well. Thank you anyway, dear."],
  },
  felix: {
    items: {
      apple: "An apple! The traveller's best friend. I'll write a song about it — 'Ode to a Crunchy Thing'.",
      blueberry: "Blueberries! These taste like a summer evening. Thank you, friend.",
      melon: "A whole melon! I'll share it with the whole square tonight.",
      mushroom: "A wild mushroom! Earthy. It's going in tonight's stew by the fire.",
      beet: "Beets? Oof. Nothing rhymes with beets that I want to sing about.",
      sunflower: "A sunflower! Every stage needs one. Thanks!",
    },
    cat: {
      love: { food: "You cooked {item} for me? I'm writing you a ballad. Brace yourself.", crop: "{item}! That's the taste of home — and I've never had one." },
      like: { fish: "A {item}! I'll grill it by the fire and play till midnight.", gem: "Ooh, a {item}. I could set this into my lute's headstock." },
      neutral: { resource: "{item}? Ha! I'll make it into a percussion instrument.", forage: "{item}. Rustic. I like it." },
    },
    love: ["{item}! You've got great taste, friend. This one's going in a song."],
    like: ["Hey, {item}! Thanks — that's really nice."],
    neutral: ["{item}, huh? Thanks, friend.", "{item}! I'll trade it for a song in the next town. Kidding. Mostly.", "Hey, a {item}. You're a good neighbour, you know that?"],
    dislike: ["Oof… {item}. Not my thing, but I appreciate the thought."],
  },
};

const pick = a => a[Math.floor(Math.random() * a.length)];
/** a reaction line for npc `id` receiving item `itemId` with the given mood */
export function giftLine(id, itemId, item, mood) {
  const g = GIFT_TALK[id];
  if (!g) return null;
  const name = item.name;
  const an = t => t.replace(/\b([Aa]) ([AEIOaeio])/g, (m, a, v) => `${a}n ${v}`);
  if (g.items && g.items[itemId]) return g.items[itemId];
  const catLine = g.cat && g.cat[mood] && g.cat[mood][item.type] && (mood !== 'neutral' || Math.random() < 0.5) ? g.cat[mood][item.type] : null;
  if (catLine) return an(catLine.replace(/\{item\}/g, name));
  return an(pick(g[mood] || g.neutral).replace(/\{item\}/g, name));
}
