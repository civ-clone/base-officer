import { Attack, Defence, Movement } from '@civ-clone/core-unit/Yields';
import { Land, Water } from '@civ-clone/core-terrain/Types';
import { Officer, OfficerDefinition, Officers, officerRules } from '../..';
import City from '@civ-clone/core-city/City';
import CityCreated from '@civ-clone/core-city/Rules/Created';
import CityYield from '@civ-clone/core-city/Rules/Yield';
import Civilization from '@civ-clone/core-civilization/Civilization';
import Criterion from '@civ-clone/core-rule/Criterion';
import Destroyed from '@civ-clone/core-unit/Rules/Destroyed';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import Generator from '@civ-clone/core-world-generator/Generator';
import { OfficerOptions } from '../../officers';
import MovementCost from '@civ-clone/core-unit/Rules/MovementCost';
import ValidateMove from '@civ-clone/core-unit/Rules/ValidateMove';
import Player from '@civ-clone/core-player/Player';
import Terrain from '@civ-clone/core-terrain/Terrain';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import UnitCreated from '@civ-clone/core-unit/Rules/Created';
import { Yield as UnitYield } from '@civ-clone/core-unit/Rules/Yield';
import World from '@civ-clone/core-world/World';
import Yield from '@civ-clone/core-yield/Yield';
import { hydrate } from '@civ-clone/core-save-game/hydrate';
import { registerClasses } from '@civ-clone/core-save-game/registerClasses';
import { save } from '@civ-clone/core-save-game/save';

export class Field extends Land {}
export class Sea extends Water {}
export class Wei extends Civilization {}
export class Shu extends Civilization {}
export class Foot extends Unit {}
export class Horse extends Unit {}
export class Settlers extends Unit {}
export class Food extends Yield {}
export class Silk extends Yield {}

/** A width and height of 9, with the sea down the east edge. */
class Fields extends Generator {
  async generate(): Promise<Terrain[]> {
    return Array.from({ length: 81 }, (_, index) =>
      index % 9 === 8 ? new Sea() : new Field()
    );
  }
}

const STATS = new Map<unknown, [number, number, number]>([
  [Foot, [2, 2, 1]],
  [Horse, [4, 2, 2]],
  [Settlers, [0, 1, 1]],
]);

/** The purse of each player, by id, and whose officers see to themselves: kept outside the game, as the tests' own. */
export const purses = new Map<string, number>(),
  automatic = new Set<string>();

const options: OfficerOptions = {
  governs: [Food],
  isCapital: (city: City): boolean => city.name().startsWith('Capital'),
  pay: (player: Player, gold: number): boolean => {
    const has = purses.get(player.id()) ?? 0;

    if (has < gold) {
      return false;
    }

    purses.set(player.id(), has - gold);

    return true;
  },
  spare: (player: Player): number => purses.get(player.id()) ?? 0,
  automatic: (player: Player): boolean => automatic.has(player.id()),
};

/** A game with the least a rule set does, and officers. */
export const newGame = (
  roll?: () => number
): { game: Game; officers: Officers } => {
  const game = new Game(
      roll === undefined ? {} : { rng: Object.assign(roll, RNG) as any }
    ),
    officers = new Officers(game, options);

  game.rules.register(
    new UnitCreated(
      new Effect((unit: Unit): void => game.units.register(unit))
    ),
    new UnitYield(
      new Effect((unit: Unit, unitYield: Yield): void => {
        const index = [Attack, Defence, Movement].findIndex(
          (Type) => unitYield instanceof Type
        );

        if (index !== -1) {
          unitYield.set(STATS.get(unit.constructor)![index], 'test');
        }
      })
    ),
    new MovementCost(new Effect((): number => 1)),
    new ValidateMove(new Effect((): boolean => true)),
    new Destroyed(
      new Effect((unit: Unit): void => {
        game.units.unregister(unit);
        unit.setDestroyed();
      })
    ),
    new CityCreated(
      new Effect((city: City): void => game.cities.register(city))
    ),
    new CityYield(
      new Criterion((): boolean => true),
      new Effect((): Yield[] => [new Food(10), new Silk(10)])
    ),
    ...(officerRules(game, officers, 'test') as any[])
  );
  game.engine.registerPlugins({ '@civ-clone/base-officer': 'test' });
  registerClasses(game);
  game.classes.register(
    ...([Field, Sea, Foot, Horse, Settlers, Officer, Wei, Shu] as any[])
  );

  return { game, officers };
};

// What a game saves of its dice, for one whose rolls a test chooses.
const RNG = { seed: () => 1, calls: () => 0, restore: () => {} };

export const person = (
  id: string,
  skills: Partial<OfficerDefinition> = {}
): OfficerDefinition => ({
  id,
  command: 5,
  governance: 5,
  guile: 5,
  loyalty: 50,
  ...skills,
});

export const setUp = async (roll?: () => number) => {
  const { game, officers } = newGame(roll),
    world = await new World(
      new Fields(9, 9, { wrapX: false, wrapY: false }),
      game.rules,
      game.landMasses
    ).build(),
    [cao, liu] = [new Player(game.rules), new Player(game.rules)],
    told: string[] = [];

  cao.setCivilization(new Wei());
  liu.setCivilization(new Shu());
  game.players.register(cao, liu);
  purses.clear();
  automatic.clear();

  [
    'posted',
    'relieved',
    'captured',
    'escaped',
    'killed',
    'released',
    'turned',
    'lordless',
  ].forEach((what) =>
    game.engine.on(`officer:${what}`, (officer: Officer) =>
      told.push(`${officer.officer()} ${what}`)
    )
  );

  const at = (x: number, y: number): Tile => world.get(x, y);

  return {
    game,
    officers,
    cao,
    liu,
    told,
    at,
    unit: (player: Player, UnitType: typeof Unit, x: number, y: number): Unit =>
      new UnitType(null, player, at(x, y), game.rules),
    city: (player: Player, name: string, x: number, y: number): City =>
      new City(player, at(x, y), name, game.rules),
  };
};

/** The game as it is once saved and loaded into another. */
export const reload = (game: Game): { game: Game; officers: Officers } => {
  const file = save(game, { name: 'test', createdAt: 0 }),
    loaded = newGame();

  hydrate(JSON.parse(JSON.stringify(file)), loaded.game);

  return loaded;
};

export default setUp;
