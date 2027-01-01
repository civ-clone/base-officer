# base-officer

Officers for [civ-clone](https://github.com/civ-clone): named people who serve a player, commanding an army or governing
a city. They can be captured, persuaded to change sides, and lost. For scenarios first (civ-clone/web-renderer#2545), but
nothing here is about one period. Importing it registers nothing.

An officer **isn't a unit**. It is a saved record with a _post_ (a unit, a city or none), so the same person outlives the
army they lose, sits in a rival's prison, and may come back at the head of that rival's army.

## Using it

```ts
const officers = new Officers(game, {
  governs: [Production, Gold, Research],
  isCapital: (city) => hasPalace(city),
  pay: (player, gold) => takeGold(player, gold),
  automatic: (player) => isComputer(player),
  spare: (player) => goldOf(player) / 4,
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
- **Governance, 1 to 10:** their city makes 3% more, for each point, of each of the yields in `governs`, to the nearest
  whole one. Civilization shares a city's trade out before this is added, so there name what it becomes, and not `Trade`.
- **Guile, 1 to 10:** persuading others, and not being persuaded.

**Posts are taken where the officer is** (`canPost`), so nobody crosses the country in a moment. One left with no post
waits on their lord, and from the next turn can be sent to any of his cities, or to a unit in one. One in the field can
only move to another unit on their tile, changing places with its commander, until they are back in a city.

**When their army is beaten or their city falls** they are killed (10%), captured (35%) or get away. An army lost to
nobody, as one disbanded is, costs them only their post. In a revolt a governor takes their chances as in any other fall,
and the commanders of units that go over get away.

## Loyalty

From 0 to 100, changed as their lord's turn starts by every `LoyaltyChange` rule: 1 up with a post, until it is 10 above
what they came to their lord with; 1 down without; 4 down in captivity. The fall of the capital takes 10 from everyone,
and a captor who lets someone go sends them home with 10 more. A game adds rules of its own.

**`persuade(officer, by)`** asks once a turn: a captive, for nothing; or for gold, a rival's officer less loyal than 70 or
someone who serves nobody. It costs more by their loyalty, and by the units and citizens who would come with them. The
less loyal the likelier, a captive likelier still, and by the guile of each side: each is a share of what loyalty leaves,
so nothing but luck wins over the wholly loyal.

**An officer who changes sides** brings what they can (`turn`):

- an army in the field comes with everyone of their old lord's on its tile. From a city, or at sea, they come alone;
- a city comes with those in it, as by a treaty, unless it is the capital or their lord's last, or `CanGainCity` says no.

When a player is beaten their officers serve nobody, and are held by whoever beat them.

## Computer players

`manage(player)` asks their captives to join, and a rival's officer if there is gold to `spare`, and gives each officer
with no post the one they'd do best. When an army that attacks sets out from a city with nobody to lead it, the best
commander to hand goes too (`setOut`), or one is called back from another garrison, one a turn. `automatic` says whose turn starts with the first, and whose armies do the second.

## For a UI

- **What a person may do** is three player actions, `PostOfficer`, `PersuadeOfficer` and `ReleaseOfficer`, offered while
  there is anyone to do it to. Each is one action for all of them: whom it is about is for whoever takes it, with
  `post`, `persuade` and `release`. Nor do `post` and `release` ask who is giving the order: whoever takes it checks that
  the officer is that player's, or held by them.
- **What they are told** is `officerReport(officers, player)`: their own officers, those they hold, and who else would
  listen, with the price and the chance. `reportedPostsFor` says every city and army worth one
  (`leads`) that one could be sent to. Both are plain data.
- **Who leads a unit** is `leaderOf(unit)`, and `commandOver(unit)` what it has from them.

The engine emits `officer:posted`, `relieved`, `captured`, `escaped`, `killed`, `released`, `turned` and `lordless`, each
with the officer and who else it concerns. `lordless` has who holds them now, and then who did before. `officer:army` is a unit that has gained a commander or lost one, and
`officer:city` a city whose governor has changed, each sent alone. Either may come twice for one change, so go by how things
stand then. Neither is sent as a commander moves, though those beside them are led from wherever they are.
`officers` is the game's extension that holds them; `officer()` gives the id to look a name up by.

## Building and testing

```bash
pnpm install --ignore-scripts
npm run build
npm test
```

The compiled `.js`, `.d.ts` and `.js.map` files are committed beside each `.ts`.
