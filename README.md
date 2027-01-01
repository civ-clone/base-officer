# base-officer

Officers for [civ-clone](https://github.com/civ-clone): named people who serve a player, commanding an army or governing
a city. They can be captured, persuaded to change sides, and lost. For scenarios first (civ-clone/web-renderer#2545), but
nothing here is about one period. Importing it registers nothing.

An officer **isn't a unit**. It is a saved record with a _post_ (a unit, a city or none), so the same person outlives the
army they lose, sits in a rival's prison, and may come back at the head of that rival's army.

## Using it

```ts
const officers = new Officers(game, {
  governs: [Food, Production, Trade],
  isCapital: (city) => hasPalace(city),
  pay: (player, gold) => takeGold(player, gold),
  automatic: (player) => isComputer(player),
});

game.classes.register(Officer);
game.rules.register(...officerRules(game, officers, 'three-kingdoms'));

const guanYu = officers.add(
  { id: 'guan-yu', command: 9, governance: 4, guile: 5, loyalty: 95 },
  liuBei
);

officers.post(guanYu, unit);
```

Every number is in `NUMBERS`, and `numbers` changes any of them. They are first guesses. Each rule has an id
(`officerRuleIds`), to disable or replace it by.

## What they do

- **Command, 1 to 10:** their army, and the units of their side on its tile and beside it, attack and defend 3% better
  for each point. Only the best officer near counts.
- **Governance, 1 to 10:** their city makes 3% more, for each point, of each of the yields in `governs`.
- **Guile, 1 to 10:** persuading others, and not being persuaded.

**Posts are taken where the officer is** (`canPost`), so nobody crosses the country in a moment. One with no post waits on
their lord and can be sent to any of his cities, or to a unit in one. One in the field can only move to another unit on
their tile, until they are back in a city.

**When their army is beaten or their city falls** they are killed (10%), captured (35%) or get away. An army lost to
nobody, as one disbanded or upgraded is, costs them only their post.

## Loyalty

From 0 to 100, changed as their lord's turn starts by every `LoyaltyChange` rule: 1 up with a post, 1 down without, 4
down in captivity. The fall of the capital takes 10 from everyone. A game adds rules of its own.

**`persuade(officer, by)`** asks once a turn: a captive, for nothing; a rival's officer less loyal than 70, for gold; or
someone who serves nobody. The less loyal the likelier, and a captive likelier still, and by the guile of each side.

**An officer who changes sides** brings what they can (`turn`):

- an army in the field comes with everyone of their old lord's on its tile. From a city, or at sea, they come alone;
- a city comes with those in it, as by a treaty, unless it is the capital or their lord's last, or `CanGainCity` says no.

When a player is beaten their officers serve nobody, and are held by whoever beat them.

## Computer players

`manage(player)` asks their captives to join, and gives each officer with no post the one they'd do best. `automatic` says
whose turn starts with it. A person's officers could be left to it too.

## For a UI

The engine emits `officer:posted`, `captured`, `escaped`, `killed`, `released` and `turned`, each with the officer and who
else it concerns. `officers` is the game's extension that holds them; `officer()` gives the id to look a name up by.

## Building and testing

```bash
pnpm install --ignore-scripts
npm run build
npm test
```

The compiled `.js`, `.d.ts` and `.js.map` files are committed beside each `.ts`.
