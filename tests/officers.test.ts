import Captured from '@civ-clone/core-city/Rules/Captured';
import UnitDefeated from '@civ-clone/core-unit/Rules/Defeated';
import Moved from '@civ-clone/core-unit/Rules/Moved';
import { Attack, Defence } from '@civ-clone/core-unit/Yields';
import {
  LoyaltyChange,
  Officer,
  Officers,
  officerReport,
  postsFor,
  reportedPostsFor,
} from '..';
import PlayerActionRule from '@civ-clone/core-player/Rules/Action';
import setUp, {
  Food,
  Foot,
  Horse,
  Settlers,
  Silk,
  automatic,
  person,
  purses,
  reload,
} from './lib/setUp';
import City from '@civ-clone/core-city/City';
import Defeated from '@civ-clone/core-player/Rules/Defeated';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import Move from '@civ-clone/base-unit-action-move/Move';
import Player from '@civ-clone/core-player/Player';
import Strength from '@civ-clone/core-unit/Rules/Strength';
import TurnStart from '@civ-clone/core-player/Rules/TurnStart';
import Unit from '@civ-clone/core-unit/Unit';
import Yield from '@civ-clone/core-yield/Yield';
import { expect as chaiExpect } from 'chai';

// Anything in the game as its id, and lists of them: a failure that printed a player would print the whole game.
const plain = (value: any): any =>
    Array.isArray(value)
      ? value.map(plain)
      : typeof value?.id === 'function'
      ? value.id()
      : value,
  expect = (value: any, message?: string): Chai.Assertion =>
    chaiExpect(plain(value), message);

const total = (city: City, Type: typeof Yield): number =>
    city
      .yields()
      .filter((made) => made instanceof Type)
      .reduce((sum, made) => sum + made.value(), 0),
  strengths = (game: Game, attacker: Unit, defender: Unit): number[] => {
    const attack = new Attack(4),
      defence = new Defence(2);

    game.rules.process(Strength, attacker, defender, attack, defence);

    return [attack.value(), defence.value()].map(
      (value) => Math.round(value * 1000) / 1000
    );
  },
  startTurn = (game: Game, player: Player): void =>
    void game.rules.process(TurnStart, player),
  side = (officer: Officer): unknown[] => [
    officer.player(),
    officer.captor(),
    officer.unit() ?? officer.city(),
  ];

// The last defender of `city` beaten by `by`, which destroys it, as Civilization has it of one of a single citizen.
const beatLast = (game: Game, city: City, by: Player): void => {
  const [attacker, defender] = [by, city.player()].map((player) => ({
      player: () => player,
      tile: () => city.tile(),
    })),
    razed = new UnitDefeated(new Effect((): void => city.destroy()));

  game.rules.register(razed as any);
  game.rules.process(UnitDefeated as any, defender, attacker, {
    unit: () => attacker,
  });
  game.rules.unregister(razed as any);
};

describe('officers', (): void => {
  it('should be one of each, known by their id', async (): Promise<void> => {
    const { officers, cao } = await setUp(),
      guan = officers.add(person('guan-yu', { loyalty: 140 }), cao);

    expect(officers.registry().named('guan-yu')).to.equal(plain(guan));
    expect(guan.loyalty()).to.equal(100);
    expect(() => officers.add(person('guan-yu'), cao)).to.throw(TypeError);
  });

  describe('posts', (): void => {
    it('should be taken only where the officer is', async (): Promise<void> => {
      const { game, officers, cao, liu, city, unit } = await setUp(),
        guan = officers.add(person('guan-yu'), cao),
        home = city(cao, 'Capital', 1, 1),
        far = city(cao, 'Far', 5, 5),
        inside = unit(cao, Foot, 1, 1),
        outside = unit(cao, Foot, 3, 3);

      // Waiting on his lord: to any city of his, or an army in one.
      expect(officers.post(guan, outside)).to.equal(false);
      expect(officers.post(guan, city(liu, 'Theirs', 6, 1))).to.equal(false);
      expect(officers.post(guan, far)).to.equal(true);
      // And once at one, no longer free to be at another.
      expect(officers.post(guan, home)).to.equal(false);
      expect(officers.post(guan, null)).to.equal(true);
      expect(officers.post(guan, inside), 'the same turn').to.equal(false);
      game.turn.increment();
      expect(officers.post(guan, inside)).to.equal(true);
      inside.setTile(outside.tile());
      expect(officers.post(guan, null), 'not from the field').to.equal(false);
      expect(officers.post(guan, outside), 'on his tile').to.equal(true);
      expect(side(guan)).to.deep.equal(plain([cao, null, outside]));
    });

    it('should be held by one at a time', async (): Promise<void> => {
      const { officers, cao, city } = await setUp(),
        [guan, zhang] = ['guan-yu', 'zhang-fei'].map((id) =>
          officers.add(person(id), cao)
        ),
        home = city(cao, 'Capital', 1, 1);

      officers.post(guan, home);
      officers.post(zhang, home);

      expect(officers.inCharge(home)).to.equal(plain(zhang));
      expect(officers.stateOf(guan)).to.equal('idle');
    });

    it('should change places in the field, which nobody leaves but by a city', async (): Promise<void> => {
      const { officers, cao, unit } = await setUp(),
        [guan, zhang] = ['guan-yu', 'zhang-fei'].map((id) =>
          officers.add(person(id), cao)
        ),
        [one, two] = [unit(cao, Foot, 3, 3), unit(cao, Foot, 3, 3)];

      guan.setPost(one);
      zhang.setPost(two);
      expect(officers.post(zhang, one)).to.equal(true);
      expect([guan.unit(), zhang.unit()]).to.deep.equal(plain([two, one]));
    });
  });

  it('should strengthen their army and those beside it, by the best one there', async (): Promise<void> => {
    const { game, officers, cao, liu, unit } = await setUp(),
      leads = unit(cao, Foot, 3, 3),
      beside = unit(cao, Foot, 4, 4),
      away = unit(cao, Foot, 6, 6),
      also = unit(cao, Foot, 3, 4),
      enemy = unit(liu, Foot, 5, 4);

    officers.add(person('guan-yu', { command: 10 }), cao).setPost(leads);
    officers.add(person('liao-hua', { command: 2 }), cao).setPost(also);

    expect(strengths(game, leads, enemy)).to.deep.equal(plain([5.2, 2]));
    expect(strengths(game, enemy, beside)).to.deep.equal(plain([4, 2.6]));
    expect(strengths(game, away, enemy)).to.deep.equal(plain([4, 2]));
  });

  it('should be no help to the shore from a ship', async (): Promise<void> => {
    const { officers, cao, unit } = await setUp(),
      ashore = unit(cao, Foot, 7, 3);

    officers.add(person('gan-ning'), cao).setPost(unit(cao, Foot, 8, 3));

    expect(officers.commandOver(ashore)).to.equal(0);
  });

  it('should raise what their city makes, of the yields a game says', async (): Promise<void> => {
    const { officers, cao, city } = await setUp(),
      home = city(cao, 'Capital', 1, 1);

    officers.post(
      officers.add(person('xun-yu', { governance: 10 }), cao),
      home
    );

    expect(total(home, Food)).to.equal(13);
    expect(total(home, Silk)).to.equal(10);
  });

  describe('what they are in charge of being lost', (): void => {
    const lose = async (roll: number) => {
      const made = await setUp(() => roll),
        { officers, cao, liu, unit } = made,
        guan = officers.add(person('guan-yu'), cao),
        army = unit(cao, Foot, 3, 3);

      guan.setPost(army);

      return { ...made, guan, army, lost: () => army.destroy(liu) };
    };

    it('should see them killed, captured or away', async (): Promise<void> => {
      const killed = await lose(0.05);

      killed.lost();
      expect(killed.officers.registry().entries()).to.deep.equal(plain([]));
      expect(killed.told).to.deep.equal(plain(['guan-yu killed']));

      const captured = await lose(0.3);

      captured.lost();
      expect(side(captured.guan)).to.deep.equal(
        plain([captured.cao, captured.liu, null])
      );
      expect(
        captured.officers.registry().getByCaptor(captured.liu)
      ).to.deep.equal(plain([captured.guan]));

      const away = await lose(0.9);

      away.lost();
      expect(side(away.guan)).to.deep.equal(plain([away.cao, null, null]));
    });

    it('should see them away when nobody beat it', async (): Promise<void> => {
      const { guan, army, told } = await lose(0);

      army.destroy();

      expect(guan.captor()).to.equal(null);
      expect(told).to.deep.equal(plain(['guan-yu escaped']));
    });

    it('should take a governor with a city that falls, and shake everyone when it is the capital', async (): Promise<void> => {
      const { officers, cao, liu, city } = await setUp(() => 0.3),
        xun = officers.add(person('xun-yu'), cao),
        guan = officers.add(person('guan-yu', { loyalty: 90 }), cao),
        home = city(cao, 'Capital', 1, 1);

      officers.post(xun, home);
      home.capture(liu);

      expect(side(xun)).to.deep.equal(plain([cao, liu, null]));
      expect([xun.loyalty(), guan.loyalty()]).to.deep.equal(plain([40, 80]));
    });

    it('should leave them out of it when it is bribed or given away', async (): Promise<void> => {
      const { officers, cao, liu, city, unit } = await setUp(() => 0),
        xun = officers.add(person('xun-yu'), cao),
        guan = officers.add(person('guan-yu'), cao),
        home = city(cao, 'Xuchang', 1, 1),
        army = unit(cao, Foot, 3, 3);

      officers.post(xun, home);
      guan.setPost(army);
      home.transfer(liu);
      army.transfer(liu);

      expect(side(xun)).to.deep.equal(plain([cao, null, null]));
      expect(side(guan)).to.deep.equal(plain([cao, null, null]));
    });

    it('should leave those of a beaten lord to whoever beat him, and send his captives home', async (): Promise<void> => {
      const { game, officers, cao, liu } = await setUp(),
        zhang = officers.add(person('zhang-liao'), liu),
        guan = officers.add(person('guan-yu'), cao);

      officers.capture(guan, liu);
      game.rules.process(Defeated, liu, cao);

      expect(side(zhang)).to.deep.equal(plain([null, cao, null]));
      expect(side(guan)).to.deep.equal(plain([cao, null, null]));
      expect(officers.persuade(zhang, cao)).to.be.a('boolean');
    });

    it('should say who holds a beaten lord’s people, and who held them before', async (): Promise<void> => {
      const { game, officers, cao, liu } = await setUp(),
        yuan = new Player(game.rules),
        told: [string, Player | null, Player | null][] = [],
        held = officers.add(person('guan-yu'), liu);

      game.players.register(yuan);
      officers.add(person('zhang-fei'), liu);
      officers.capture(held, yuan);
      game.engine.on('officer:lordless', (officer, captor, before) =>
        told.push([officer.officer(), captor, before])
      );
      game.rules.process(Defeated, liu, cao);
      expect(
        told.map(([who, captor, before]) => [
          who,
          captor === cao ? 'cao' : captor === yuan ? 'yuan' : null,
          before === yuan ? 'yuan' : before,
        ])
      ).to.have.deep.members([
        ['guan-yu', 'yuan', 'yuan'],
        ['zhang-fei', 'cao', null],
      ]);
    });

    it('should leave them to whoever took his last city, when nobody is said to have beaten him', async (): Promise<void> => {
      const { game, officers, cao, liu, city } = await setUp(() => 0.99),
        zhang = officers.add(person('zhang-liao'), liu),
        last = city(liu, 'Xiapi', 3, 3);

      last.capture(cao);
      game.rules.process(Defeated, liu, null);
      expect(side(zhang)).to.deep.equal(plain([null, cao, null]));
    });
  });

  describe('a city destroyed as it falls', (): void => {
    const last = async () => {
      const made = await setUp(() => 0.2),
        { officers, cao, city } = made,
        xu = city(cao, 'Capital', 1, 1),
        xun = officers.add(person('xun-yu'), cao),
        guan = officers.add(person('guan-yu'), cao);

      officers.post(xun, xu);

      return { ...made, xu, xun, guan };
    };

    it('should leave its governor, and a beaten lord’s others, to whoever beat its last defender', async (): Promise<void> => {
      const { game, liu, cao, xu, xun, guan } = await last();

      beatLast(game, xu, liu);
      expect(xun.captor() === liu).to.equal(true);
      game.rules.process(Defeated, cao, null);
      expect([xun, guan].map((one) => one.captor()?.id())).to.deep.equal([
        liu.id(),
        liu.id(),
      ]);
    });

    it('should be seen to once when capturing it destroys it', async (): Promise<void> => {
      const { game, officers, liu, xu, guan, told } = await last();

      officers.add(person('zhang-fei'), liu);
      game.rules.register(
        new Captured(new Effect((taken: City): void => taken.destroy())) as any
      );
      xu.capture(liu);
      expect(guan.loyalty(), 'the capital').to.equal(40);
      expect(officers.registry().named('zhang-fei')!.loyalty()).to.equal(50);
      expect(told.filter((one) => one.endsWith('captured'))).to.have.length(1);
    });

    it('should be remembered, saved and all, until whoever took it is out of the game', async (): Promise<void> => {
      const { game, liu, cao, xu, guan } = await last();

      xu.capture(liu);

      const loaded = reload(game),
        [cao2, liu2] = loaded.game.players.entries(),
        guan2 = loaded.officers.registry().named('guan-yu')!;

      loaded.game.rules.process(Defeated, cao2, null);
      expect(guan2.captor() === liu2).to.equal(true);

      game.rules.process(Defeated, liu, null);
      game.rules.process(Defeated, cao, null);
      expect(guan.captor()).to.equal(null);
    });
  });

  it('should not join an army that is told of again at its journey’s end, nor strip every garrison for one', async (): Promise<void> => {
    const { game, officers, cao, city, unit, at } = await setUp(),
      guan = officers.add(person('guan-yu', { command: 9 }), cao),
      others = [3, 5, 7].map((y) => {
        const officer = officers.add(person(`at-${y}`), cao);

        city(cao, `City ${y}`, 1, y);
        officer.setPost(unit(cao, Foot, 1, y));

        return officer;
      }),
      garrison = unit(cao, Foot, 1, 1),
      horse = unit(cao, Horse, 4, 1);

    city(cao, 'Xuchang', 1, 1);
    guan.setPost(garrison);
    automatic.add(cao.id());
    game.rules.process(Moved, horse, { from: () => at(1, 1) } as any);
    expect(guan.unit()?.id()).to.equal(garrison.id());

    guan.setSide(null);
    [unit(cao, Horse, 2, 1), unit(cao, Horse, 2, 2)].forEach((army) =>
      game.rules.process(Moved, army, { from: () => at(1, 1) } as any)
    );
    expect(others.filter((one) => one.unit() === null)).to.have.length(1);
  });

  it('should grow more loyal with a post, and less without one or in captivity', async (): Promise<void> => {
    const { game, officers, cao, liu, unit } = await setUp(),
      [posted, idle, captive] = ['a', 'b', 'c'].map((id) =>
        officers.add(person(id), cao)
      );

    posted.setPost(unit(cao, Foot, 3, 3));
    officers.capture(captive, liu);
    startTurn(game, cao);

    expect([posted, idle, captive].map((one) => one.loyalty())).to.deep.equal(
      plain([51, 49, 46])
    );

    game.rules.register(new LoyaltyChange(new Effect((): number => 5)) as any);
    startTurn(game, cao);

    expect(idle.loyalty(), 'and as a game says besides').to.equal(53);
    game.rules.unregister(
      ...(game.rules.get(LoyaltyChange as any).slice(-1) as any[])
    );

    for (let turn = 0; turn < 20; turn++) {
      startTurn(game, cao);
    }

    expect(posted.loyalty(), 'but no more than content').to.equal(60);
  });

  describe('persuading', (): void => {
    it('should cost gold for a rival’s, and be asked once a turn', async (): Promise<void> => {
      const { officers, cao, liu } = await setUp(() => 0.99),
        guan = officers.add(person('guan-yu', { loyalty: 20 }), cao);

      expect(officers.persuade(guan, liu), 'with no gold').to.equal(null);
      purses.set(liu.id(), 200);
      expect(officers.persuade(guan, liu)).to.equal(false);
      expect(purses.get(liu.id())).to.equal(90);
      expect(guan.loyalty(), 'the prouder for it').to.equal(23);
      expect(officers.persuade(guan, liu), 'again').to.equal(null);
      expect(officers.canPersuade(guan, cao), 'his own').to.equal(false);
    });

    it('should not be listened to by the loyal, nor of another’s captive', async (): Promise<void> => {
      const { game, officers, cao, liu } = await setUp(),
        sun = new Player(game.rules),
        guan = officers.add(person('guan-yu', { loyalty: 70 }), cao);

      expect(officers.canPersuade(guan, liu)).to.equal(false);
      officers.capture(guan, liu);
      expect(officers.canPersuade(guan, liu)).to.equal(true);
      expect(officers.canPersuade(guan, sun)).to.equal(false);
    });

    it('should be likelier of the disloyal, of captives, and by those with guile', async (): Promise<void> => {
      const { officers, cao, liu } = await setUp(),
        loyal = officers.add(person('a', { loyalty: 60 }), cao),
        wavering = officers.add(person('b', { loyalty: 20 }), cao),
        before = officers.chanceWith(wavering, liu);

      expect(before).to.be.above(officers.chanceWith(loyal, liu));
      officers.add(person('zhuge-liang', { guile: 10 }), liu);

      const asked = officers.chanceWith(wavering, liu);

      expect(asked).to.be.above(before);
      officers.capture(wavering, liu);
      expect(officers.chanceWith(wavering, liu)).to.be.above(asked);
    });
  });

  describe('changing sides', (): void => {
    it('should bring an army in the field, and nobody else’s officers', async (): Promise<void> => {
      const { officers, cao, liu, unit } = await setUp(),
        [guan, zhang] = ['guan-yu', 'zhang-liao'].map((id) =>
          officers.add(person(id, { loyalty: 5 }), cao)
        ),
        army = unit(cao, Foot, 3, 3),
        others = unit(cao, Horse, 3, 3),
        beside = unit(cao, Foot, 3, 4);

      guan.setPost(army);
      zhang.setPost(others);
      officers.turn(guan, liu);

      expect([army, others, beside].map((one) => one.player())).to.deep.equal(
        plain([liu, liu, cao])
      );
      expect(side(guan)).to.deep.equal(plain([liu, null, army]));
      expect(side(zhang)).to.deep.equal(plain([cao, null, null]));
      expect(guan.loyalty()).to.equal(75);
    });

    it('should go alone from an army in a city, or at sea', async (): Promise<void> => {
      const { officers, cao, liu, city, unit } = await setUp(),
        guan = officers.add(person('guan-yu'), cao),
        gan = officers.add(person('gan-ning'), cao),
        home = city(cao, 'Xuchang', 1, 1),
        garrison = unit(cao, Foot, 1, 1),
        aboard = unit(cao, Foot, 8, 3);

      guan.setPost(garrison);
      gan.setPost(aboard);
      officers.turn(guan, liu);
      officers.turn(gan, liu);

      expect([home, garrison, aboard].map((one) => one.player())).to.deep.equal(
        plain([cao, cao, cao])
      );
      expect(side(guan)).to.deep.equal(plain([liu, null, null]));
      expect(side(gan)).to.deep.equal(plain([liu, null, null]));
    });

    it('should bring the city they govern, with those in it, but never the capital or the last', async (): Promise<void> => {
      const { officers, cao, liu, city, unit } = await setUp(),
        [xun, man, last] = ['a', 'b', 'c'].map((id) =>
          officers.add(person(id), cao)
        ),
        home = city(cao, 'Capital', 1, 1),
        wan = city(cao, 'Wan', 5, 5),
        garrison = unit(cao, Foot, 5, 5);

      officers.post(xun, home);
      officers.post(man, wan);
      officers.turn(xun, liu);

      expect(home.player()).to.equal(plain(cao));
      officers.turn(man, liu);
      expect([wan.player(), garrison.player()]).to.deep.equal(
        plain([liu, liu])
      );
      expect(side(man)).to.deep.equal(plain([liu, null, wan]));

      const only = city(liu, 'Only', 3, 6);

      // Cao's last, whatever it is called.
      home.setName('Xuchang');
      officers.post(last, home);
      officers.turn(last, liu);
      expect(home.player()).to.equal(plain(cao));
      expect(only.player()).to.equal(plain(liu));
    });
  });

  it('should see to themselves, for a player who leaves it to them', async (): Promise<void> => {
    const { game, officers, cao, liu, city, unit } = await setUp(() => 0),
      leader = officers.add(person('guan-yu', { command: 9 }), cao),
      governor = officers.add(person('xun-yu', { governance: 9 }), cao),
      spare = officers.add(person('spare', { governance: 1, command: 2 }), cao),
      captive = officers.add(person('zhang-liao', { loyalty: 30 }), liu),
      home = city(cao, 'Capital', 1, 1);

    unit(cao, Settlers, 1, 1);
    unit(cao, Foot, 1, 1);

    const strongest = unit(cao, Horse, 1, 1);

    officers.capture(captive, cao);
    startTurn(game, cao);
    expect(officers.stateOf(leader), 'not until asked to').to.equal('idle');

    automatic.add(cao.id());
    startTurn(game, cao);

    expect(captive.player()).to.equal(plain(cao));
    expect(leader.unit()).to.equal(plain(strongest));
    expect(governor.city()).to.equal(plain(home));
    expect(
      [captive, spare].filter((one) => one.unit() !== null)
    ).to.have.length(1);
  });

  it('should set out with an army that attacks, for a player who leaves it to them', async (): Promise<void> => {
    const { game, officers, cao, city, unit, at } = await setUp(),
      guan = officers.add(person('guan-yu', { command: 9 }), cao),
      xu = officers.add(person('xu-huang', { command: 7 }), cao),
      go = (army: Unit, x: number, y: number): void =>
        army.action(new Move(army.tile(), at(x, y), army, game.rules));

    city(cao, 'Capital', 1, 1);
    city(cao, 'Xuchang', 5, 5);

    const garrison = unit(cao, Foot, 1, 1),
      horse = unit(cao, Horse, 1, 1),
      foot = unit(cao, Foot, 1, 1),
      others = unit(cao, Horse, 5, 5);

    officers.post(guan, garrison);
    officers.post(xu, foot);
    go(horse, 2, 2);
    expect(guan.unit(), 'not for a person').to.equal(plain(garrison));

    horse.setTile(at(1, 1));
    automatic.add(cao.id());
    go(foot, 1, 2);
    expect(guan.unit(), 'nor with one that defends').to.equal(plain(garrison));
    foot.setTile(at(1, 1));
    go(horse, 2, 2);
    expect(guan.unit()).to.equal(plain(horse));

    // Nobody is at the other city: someone is called back, and is ready from the next turn.
    go(others, 5, 6);
    expect(officers.stateOf(xu)).to.equal('idle');
    others.setTile(at(5, 5));
    go(others, 6, 6);
    expect(officers.stateOf(xu)).to.equal('idle');
    others.setTile(at(5, 5));
    game.turn.increment();
    go(others, 6, 6);
    expect(xu.unit()).to.equal(plain(others));
  });

  it('should court a rival’s with gold to spare, for more when they’d not come alone', async (): Promise<void> => {
    const { game, officers, cao, liu, unit } = await setUp(() => 0),
      xu = officers.add(person('xu-you', { loyalty: 20 }), liu),
      alone = officers.priceFor(xu, cao);

    automatic.add(cao.id());
    xu.setPost(unit(liu, Foot, 3, 3));
    unit(liu, Foot, 3, 3);
    expect(officers.priceFor(xu, cao)).to.equal(plain(alone + 80));

    startTurn(game, cao);
    expect(xu.player(), 'with no gold').to.equal(plain(liu));
    purses.set(cao.id(), alone + 80);
    startTurn(game, cao);
    expect(xu.player()).to.equal(plain(cao));
    expect(officers.canPersuade(xu, liu), 'nor bought back').to.equal(false);
  });

  it('should be the more loyal for being let go', async (): Promise<void> => {
    const { officers, cao, liu } = await setUp(),
      guan = officers.add(person('guan-yu'), liu);

    officers.capture(guan, cao);
    officers.release(guan);
    expect(side(guan)).to.deep.equal(plain([liu, null, null]));
    expect(guan.loyalty()).to.equal(60);
  });

  it('should be saved with the game, and go on as they were', async (): Promise<void> => {
    const { game, officers, cao, liu, city, unit } = await setUp(() => 0.99),
      [guan, xun, captive] = ['guan-yu', 'xun-yu', 'zhang-liao'].map((id) =>
        officers.add(person(id, { loyalty: 40 }), cao)
      );

    guan.setPost(unit(cao, Foot, 3, 3));
    officers.post(xun, city(cao, 'Capital', 1, 1));
    officers.capture(captive, liu);
    officers.persuade(captive, liu);

    const loaded = reload(game),
      registry = loaded.officers.registry(),
      [cao2, liu2] = loaded.game.players.entries(),
      [guan2, xun2, captive2] = ['guan-yu', 'xun-yu', 'zhang-liao'].map(
        (id) => registry.named(id)!
      );

    expect(loaded.officers).to.be.instanceOf(Officers);
    expect(registry.entries()).to.have.length(3);
    expect(guan2.unit()).to.equal(plain(loaded.game.units.entries()[0]));
    expect(registry.getByUnit(loaded.game.units.entries()[0])).to.equal(
      plain(guan2)
    );
    expect(loaded.officers.commandOver(guan2.unit()!)).to.be.above(0);
    expect(xun2.city()!.name()).to.equal('Capital');
    expect(side(captive2)).to.deep.equal(plain([cao2, liu2, null]));
    expect(
      loaded.officers.canPersuade(captive2, liu2),
      'asked already this turn'
    ).to.equal(false);
  });
});

describe('what a person is offered', (): void => {
  const actions = (game: Game, player: Player): string[] =>
    game.rules
      .process(PlayerActionRule, player)
      .flat()
      .map((action) => action.constructor.name);

  it('should offer a person what there is to do, and a computer player nothing', async (): Promise<void> => {
    const { game, officers, cao, liu, city } = await setUp();

    city(cao, 'Capital', 1, 1);
    expect(actions(game, cao)).to.deep.equal([]);

    const guan = officers.add(person('guan', { loyalty: 90 }), liu);

    officers.add(person('xun'), cao);
    expect(actions(game, cao)).to.deep.equal(['PostOfficer']);

    officers.capture(guan, cao);
    expect(actions(game, cao)).to.deep.equal([
      'PostOfficer',
      'PersuadeOfficer',
      'ReleaseOfficer',
    ]);

    automatic.add(cao.id());
    expect(actions(game, cao)).to.deep.equal([]);
  });

  it('should report a player’s own officers with their posts, and others’ without', async (): Promise<void> => {
    const { officers, cao, liu, city, unit } = await setUp(),
      xu = city(cao, 'Xu', 1, 1),
      horse = unit(cao, Horse, 4, 4),
      cheng = city(liu, 'Cheng', 6, 6);

    unit(cao, Foot, 4, 4);

    const xun = officers.add(person('xun'), cao),
      liao = officers.add(person('liao'), cao),
      fei = officers.add(person('fei', { loyalty: 40 }), liu);

    officers.add(person('guan', { loyalty: 100 }), liu);
    officers.post(xun, xu);
    liao.setPost(horse);
    officers.post(fei, cheng);

    const { own, captives, others } = officerReport(officers, cao);

    expect(own.map(({ officer, post }) => [officer, post])).to.deep.equal([
      [
        'xun',
        {
          id: xu.id(),
          kind: 'city',
          x: 1,
          y: 1,
          city: 'Xu',
          unit: null,
          units: 0,
        },
      ],
      [
        'liao',
        {
          id: horse.id(),
          kind: 'unit',
          x: 4,
          y: 4,
          city: null,
          unit: 'Horse',
          units: 2,
        },
      ],
    ]);
    expect(captives).to.deep.equal([]);
    expect(
      others.map(({ officer, lord, post, canAsk }) => [
        officer,
        lord,
        post,
        canAsk,
      ])
    ).to.deep.equal([['fei', 'Shu', null, true]]);
    expect(officerReport(officers, cao, () => false).others).to.deep.equal([]);
  });

  it('should say everywhere an officer could be sent, and who is there', async (): Promise<void> => {
    const { game, officers, cao, city, unit } = await setUp(),
      xu = city(cao, 'Xu', 1, 1),
      ye = city(cao, 'Ye', 5, 5),
      foot = unit(cao, Foot, 1, 1),
      horse = unit(cao, Horse, 3, 3);

    unit(cao, Settlers, 1, 1);

    const xun = officers.add(person('xun'), cao),
      liao = officers.add(person('liao'), cao);

    officers.post(xun, xu);

    expect(
      reportedPostsFor(officers, liao).map(({ id, inCharge }) => [id, inCharge])
    ).to.deep.equal([
      [xu.id(), 'xun'],
      [ye.id(), null],
      [foot.id(), null],
    ]);

    // In the field, only those with them.
    liao.setPost(horse);
    expect(reportedPostsFor(officers, liao)).to.deep.equal([]);
    expect(postsFor(officers, officers.registry().named('xun')!)).to.deep.equal(
      [foot.id()]
    );

    officers.capture(liao, new Player(game.rules));
    expect(reportedPostsFor(officers, liao)).to.deep.equal([]);
  });

  it('should tell of a unit that has gained a commander, or lost one', async (): Promise<void> => {
    const { game, officers, cao, liu, city, unit } = await setUp(),
      armies: string[] = [],
      cities: string[] = [];

    game.engine.on('officer:army', (army: Unit) => armies.push(army.id()));
    game.engine.on('officer:city', (of: City) => cities.push(of.id()));

    const xu = city(cao, 'Xu', 1, 1);

    const foot = unit(cao, Foot, 1, 1),
      horse = unit(cao, Horse, 1, 1),
      liao = officers.add(person('liao'), cao);

    officers.post(liao, foot);
    expect(armies.splice(0)).to.deep.equal([foot.id()]);
    expect(officers.leaderOf(horse)).to.equal(liao.id());

    officers.post(liao, horse);
    expect(armies.splice(0)).to.deep.equal([foot.id(), horse.id()]);

    officers.post(liao, xu);
    expect(armies.splice(0)).to.deep.equal([horse.id()]);
    expect(officers.leaderOf(horse)).to.equal(null);
    expect(cities.splice(0)).to.deep.equal([xu.id()]);

    officers.capture(liao, liu);
    expect(armies).to.deep.equal([]);
    expect(cities).to.deep.equal([xu.id()]);
  });
});
