import { Attack, Defence } from '@civ-clone/core-unit/Yields';
import { LoyaltyChange, Officer, Officers } from '..';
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
import Player from '@civ-clone/core-player/Player';
import Strength from '@civ-clone/core-unit/Rules/Strength';
import TurnStart from '@civ-clone/core-player/Rules/TurnStart';
import Unit from '@civ-clone/core-unit/Unit';
import Yield from '@civ-clone/core-yield/Yield';
import { expect } from 'chai';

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

describe('officers', (): void => {
  it('should be one of each, known by their id', async (): Promise<void> => {
    const { officers, cao } = await setUp(),
      guan = officers.add(person('guan-yu', { loyalty: 140 }), cao);

    expect(officers.registry().named('guan-yu')).to.equal(guan);
    expect(guan.loyalty()).to.equal(100);
    expect(() => officers.add(person('guan-yu'), cao)).to.throw(TypeError);
  });

  describe('posts', (): void => {
    it('should be taken only where the officer is', async (): Promise<void> => {
      const { officers, cao, liu, city, unit } = await setUp(),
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
      expect(officers.post(guan, inside)).to.equal(true);
      inside.setTile(outside.tile());
      expect(officers.post(guan, null), 'not from the field').to.equal(false);
      expect(officers.post(guan, outside), 'on his tile').to.equal(true);
      expect(side(guan)).to.deep.equal([cao, null, outside]);
    });

    it('should be held by one at a time', async (): Promise<void> => {
      const { officers, cao, city } = await setUp(),
        [guan, zhang] = ['guan-yu', 'zhang-fei'].map((id) =>
          officers.add(person(id), cao)
        ),
        home = city(cao, 'Capital', 1, 1);

      officers.post(guan, home);
      officers.post(zhang, home);

      expect(officers.inCharge(home)).to.equal(zhang);
      expect(officers.stateOf(guan)).to.equal('idle');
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

    expect(strengths(game, leads, enemy)).to.deep.equal([5.2, 2]);
    expect(strengths(game, enemy, beside)).to.deep.equal([4, 2.6]);
    expect(strengths(game, away, enemy)).to.deep.equal([4, 2]);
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
      expect(killed.officers.registry().entries()).to.deep.equal([]);
      expect(killed.told).to.deep.equal(['guan-yu killed']);

      const captured = await lose(0.3);

      captured.lost();
      expect(side(captured.guan)).to.deep.equal([
        captured.cao,
        captured.liu,
        null,
      ]);
      expect(
        captured.officers.registry().getByCaptor(captured.liu)
      ).to.deep.equal([captured.guan]);

      const away = await lose(0.9);

      away.lost();
      expect(side(away.guan)).to.deep.equal([away.cao, null, null]);
    });

    it('should see them away when nobody beat it', async (): Promise<void> => {
      const { guan, army, told } = await lose(0);

      army.destroy();

      expect(guan.captor()).to.equal(null);
      expect(told).to.deep.equal(['guan-yu escaped']);
    });

    it('should take a governor with a city that falls, and shake everyone when it is the capital', async (): Promise<void> => {
      const { officers, cao, liu, city } = await setUp(() => 0.3),
        xun = officers.add(person('xun-yu'), cao),
        guan = officers.add(person('guan-yu', { loyalty: 90 }), cao),
        home = city(cao, 'Capital', 1, 1);

      officers.post(xun, home);
      home.capture(liu);

      expect(side(xun)).to.deep.equal([cao, liu, null]);
      expect([xun.loyalty(), guan.loyalty()]).to.deep.equal([40, 80]);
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

      expect(side(xun)).to.deep.equal([cao, null, null]);
      expect(side(guan)).to.deep.equal([cao, null, null]);
    });

    it('should leave those of a beaten lord to whoever beat him, and send his captives home', async (): Promise<void> => {
      const { game, officers, cao, liu } = await setUp(),
        zhang = officers.add(person('zhang-liao'), liu),
        guan = officers.add(person('guan-yu'), cao);

      officers.capture(guan, liu);
      game.rules.process(Defeated, liu, cao);

      expect(side(zhang)).to.deep.equal([null, cao, null]);
      expect(side(guan)).to.deep.equal([cao, null, null]);
      expect(officers.persuade(zhang, cao)).to.be.a('boolean');
    });
  });

  it('should grow more loyal with a post, and less without one or in captivity', async (): Promise<void> => {
    const { game, officers, cao, liu, unit } = await setUp(),
      [posted, idle, captive] = ['a', 'b', 'c'].map((id) =>
        officers.add(person(id), cao)
      );

    posted.setPost(unit(cao, Foot, 3, 3));
    officers.capture(captive, liu);
    startTurn(game, cao);

    expect([posted, idle, captive].map((one) => one.loyalty())).to.deep.equal([
      51, 49, 46,
    ]);

    game.rules.register(new LoyaltyChange(new Effect((): number => 5)) as any);
    startTurn(game, cao);

    expect(idle.loyalty(), 'and as a game says besides').to.equal(53);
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

      expect([army, others, beside].map((one) => one.player())).to.deep.equal([
        liu,
        liu,
        cao,
      ]);
      expect(side(guan)).to.deep.equal([liu, null, army]);
      expect(side(zhang)).to.deep.equal([cao, null, null]);
      expect(guan.loyalty()).to.equal(60);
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
        [cao, cao, cao]
      );
      expect(side(guan)).to.deep.equal([liu, null, null]);
      expect(side(gan)).to.deep.equal([liu, null, null]);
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

      expect(home.player()).to.equal(cao);
      officers.turn(man, liu);
      expect([wan.player(), garrison.player()]).to.deep.equal([liu, liu]);
      expect(side(man)).to.deep.equal([liu, null, wan]);

      const only = city(liu, 'Only', 3, 6);

      // Cao's last, whatever it is called.
      home.setName('Xuchang');
      officers.post(last, home);
      officers.turn(last, liu);
      expect(home.player()).to.equal(cao);
      expect(only.player()).to.equal(liu);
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

    expect(captive.player()).to.equal(cao);
    expect(leader.unit()).to.equal(strongest);
    expect(governor.city()).to.equal(home);
    expect(
      [captive, spare].filter((one) => one.unit() !== null)
    ).to.have.length(1);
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
    expect(guan2.unit()).to.equal(loaded.game.units.entries()[0]);
    expect(registry.getByUnit(loaded.game.units.entries()[0])).to.equal(guan2);
    expect(loaded.officers.commandOver(guan2.unit()!)).to.be.above(0);
    expect(xun2.city()!.name()).to.equal('Capital');
    expect(side(captive2)).to.deep.equal([cao2, liu2, null]);
    expect(
      loaded.officers.canPersuade(captive2, liu2),
      'asked already this turn'
    ).to.equal(false);
  });
});
