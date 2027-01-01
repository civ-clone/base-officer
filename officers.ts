import Officer, {
  OfficerDefinition,
  OfficerRegistry,
  Post,
  officers as officersExtension,
} from './Officer';
import City from '@civ-clone/core-city/City';
import Game from '@civ-clone/core-game/Game';
import Player from '@civ-clone/core-player/Player';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import Yield from '@civ-clone/core-yield/Yield';
import { canGainCity } from '@civ-clone/core-city/lib/canGainCity';
import { handOver } from '@civ-clone/base-deal-term-city/handOver';

export type OfficerNumbers = {
  /** What each point of command adds to an army's attack and defence, as a share of it. */
  commandEach: number;
  /** What each point of governance adds to a city's output, as a share of it. */
  governanceEach: number;
  /** When their army is beaten or their city taken: the chance an officer is killed. */
  killed: number;
  /** And the chance they are captured. Otherwise they get away. */
  captured: number;
  /** What a turn with a post does to loyalty, until it is `content` above what they came with. */
  posted: number;
  content: number;
  /** What a turn with no post, and a turn as a captive, does to it. */
  idle: number;
  captive: number;
  /** What the fall of their lord's capital does to everyone's loyalty. */
  capitalFell: number;
  /** A rival's officer as loyal as this, or more, won't listen. */
  deaf: number;
  /** What being asked and refusing does to the loyalty of a rival's officer. */
  refused: number;
  /** How loyal someone who has changed sides is to their new lord: above `deaf`, or they'd be bought straight back. */
  turned: number;
  /** What being let go by a captor does to loyalty. */
  released: number;
  /** What asking costs, in gold: to begin with, for each point of loyalty, and for each unit and citizen who'd come. */
  hire: number;
  priceEach: number;
  priceEachUnit: number;
  priceEachCitizen: number;
  /**
   * The chance of being won over at no loyalty at all, and what each point more of guile and being a captive add to
   *  that. The more loyal, the smaller the share of it: nothing wins over the wholly loyal but luck.
   */
  disloyalty: number;
  guileEach: number;
  captivity: number;
  /** The least and the most that chance can be. */
  unlikeliest: number;
  likeliest: number;
  /** How many turns a computer player's commander waits for an army to set out with, before joining a garrison. */
  garrisonAfter: number;
};

/** First guesses, for a game to change. */
export const NUMBERS: OfficerNumbers = {
  commandEach: 0.03,
  governanceEach: 0.03,
  killed: 0.1,
  captured: 0.35,
  posted: 1,
  content: 10,
  idle: -1,
  captive: -4,
  capitalFell: -10,
  deaf: 70,
  refused: 3,
  turned: 75,
  released: 10,
  hire: 50,
  priceEach: 3,
  priceEachUnit: 40,
  priceEachCitizen: 40,
  disloyalty: 0.6,
  guileEach: 0.04,
  captivity: 0.25,
  unlikeliest: 0.02,
  likeliest: 0.95,
  garrisonAfter: 3,
};

export type OfficerOptions = {
  numbers?: Partial<OfficerNumbers>;
  /** The yields of a city that a governor raises: none, if not given. */
  governs?: readonly (typeof Yield)[];
  /** Which units are worth a commander, to a computer player and in what a person is shown: those that can attack, if not given. */
  leads?: (unit: Unit) => boolean;
  /** Whether a city is its player's capital. Without it, nobody has one. */
  isCapital?: (city: City) => boolean;
  /**
   * Takes `gold` from the player, answering whether they had it. Without it nobody can pay, so only captives can be
   *  persuaded.
   */
  pay?: (player: Player, gold: number) => boolean;
  /** How much gold a computer player would spend this turn on winning over a rival's officer: none, if not given. */
  spare?: (player: Player) => number;
  /** Whose officers see to themselves, as their turn starts: computer players'. Nobody's, if not given. */
  automatic?: (player: Player) => boolean;
};

const isUnit = (post: Post): post is Unit => post instanceof Unit;

/**
 * A game's officers, and everything that can be done with them. Made once for a game, with its numbers, and given to
 *  `officerRules`. It keeps nothing itself: what there is to save is in the game's `OfficerRegistry`.
 *
 * What happens is told on the game's engine, for a UI: `officer:posted`, `officer:captured`, `officer:escaped`,
 *  `officer:killed`, `officer:relieved` (left with no post), `officer:released`, `officer:turned` and
 *  `officer:lordless`, each with the officer first. And `officer:army`, with a unit that has gained a commander or lost one,
 *  and `officer:city`, with a city and its governor.
 */
export class Officers {
  readonly numbers: OfficerNumbers;
  readonly options: OfficerOptions;
  private _game: Game;
  // The turn each player last called a commander back for an army that left without one.
  private _calledBack = new WeakMap<Player, number>();

  constructor(game: Game, options: OfficerOptions = {}) {
    this._game = game;
    this.options = options;
    this.numbers = { ...NUMBERS, ...options.numbers };
  }

  registry(): OfficerRegistry {
    return this._game.extension(officersExtension);
  }

  /** Brings someone into the game, serving `player`, or nobody. Refused if they are in it already. */
  add(definition: OfficerDefinition, player: Player | null): Officer {
    if (this.registry().named(definition.id) !== null) {
      throw new TypeError(`The officer '${definition.id}' is in the game.`);
    }

    const officer = new Officer(definition, player);

    this.registry().register(officer);

    return officer;
  }

  /** Where they are: with their army, or in their city. `null` for one with no post, who waits on their lord. */
  tileOf(officer: Officer): Tile | null {
    return officer.unit()?.tile() ?? officer.city()?.tile() ?? null;
  }

  /**
   * Whether `officer` may be put in charge of `post`, or of nothing with `null`. They take a post only where they are,
   *  so nobody crosses the country in a moment: one in the field can only be called back from a city, and one who has
   *  none can be sent to any of their lord's cities, or to a unit in one, from the turn after they were left without.
   */
  canPost(officer: Officer, post: Post | null): boolean {
    const player = officer.player(),
      at = this.tileOf(officer);

    if (!this._serves(officer) || player === null) {
      return false;
    }

    if (post === null) {
      return at !== null && this._ownCityAt(at, player);
    }

    if (post.player() !== player || post.destroyed()) {
      return false;
    }

    return at === null
      ? this._isFree(officer) && this._ownCityAt(post.tile(), player)
      : post.tile() === at;
  }

  /** Puts `officer` in charge of `post`, in place of whoever was, who is left with none. Whether it was allowed. */
  post(officer: Officer, post: Post | null): boolean {
    if (!this.canPost(officer, post)) {
      return false;
    }

    const before = post === null ? null : this.inCharge(post);

    if (post !== null && before === officer) {
      return true;
    }

    // In the field the two change places: neither can leave it but by a city.
    if (before !== null) {
      const theirs = this._ownCityAt(post!.tile(), before.player()!)
        ? null
        : officer.unit();

      if (theirs === null) {
        this._unpost(before);
        this._tell('relieved', before);
      } else {
        this._put(officer, null);
        this._put(before, theirs);
        this._tell('posted', before);
      }
    }

    if (post === null) {
      this._unpost(officer);
    } else {
      this._put(officer, post);
    }

    this._tell(post === null ? 'relieved' : 'posted', officer);

    return true;
  }

  /** Whether `unit` is one worth an officer: one that can attack, or what the game's `leads` says. */
  canLead(unit: Unit): boolean {
    return this.options.leads?.(unit) ?? unit.attack().value() > 0;
  }

  /** `player`'s cities, for a report. */
  citiesOf(player: Player): City[] {
    return this._game.cities
      .getByPlayer(player)
      .filter((city: City): boolean => !city.destroyed());
  }

  cityAt(tile: Tile): City | null {
    return this._game.cities.getByTile(tile);
  }

  unitsAt(tile: Tile, player: Player): Unit[] {
    return this._game.units
      .getByTile(tile)
      .filter((unit: Unit): boolean => unit.player() === player);
  }

  /** Who is in charge of `post`. */
  inCharge(post: Post): Officer | null {
    return isUnit(post)
      ? this.registry().getByUnit(post)
      : this.registry().getByCity(post);
  }

  /**
   * What an officer adds to `unit`'s attack and defence, as a share of them: that of the best with their army on its
   *  tile or beside it, and never the sum of several. One aboard a ship is no help ashore.
   */
  commandOver(unit: Unit): number {
    return (this.leaderOf(unit)?.command() ?? 0) * this.numbers.commandEach;
  }

  /** Whose command that is: the best of its side's officers with their army on its tile or beside it. */
  leaderOf(unit: Unit): Officer | null {
    return this.registry()
      .getByPlayer(unit.player())
      .reduce((best: Officer | null, officer: Officer): Officer | null => {
        const tile = officer.unit()?.tile();

        return tile !== undefined &&
          (tile === unit.tile() ||
            (tile.isLand() === unit.tile().isLand() &&
              tile.isNeighbourOf(unit.tile()))) &&
          officer.command() > (best?.command() ?? 0)
          ? officer
          : best;
      }, null);
  }

  /** What `city`'s governor adds to its output, as a share of it. */
  governanceOver(city: City): number {
    return (
      (this.registry().getByCity(city)?.governance() ?? 0) *
      this.numbers.governanceEach
    );
  }

  /**
   * What becomes of an officer whose army is beaten, or whose city falls: killed, captured by `by`, or away, with no
   *  post. Nobody to capture them, and they always get away.
   */
  fall(officer: Officer, by: Player | null): void {
    if (by === null || by === officer.player()) {
      this.escape(officer);

      return;
    }

    const roll = this._game.rng();

    if (roll < this.numbers.killed) {
      this.kill(officer, by);
    } else if (roll < this.numbers.killed + this.numbers.captured) {
      this.capture(officer, by);
    } else {
      this.escape(officer);
    }
  }

  /** Their lord is beaten: they serve nobody, and are held by whoever beat them, if anyone did. */
  loseLord(officer: Officer, by: Player | null): void {
    const before = officer.captor();

    this._put(officer, null);
    this._side(officer, null, before ?? by);
    officer.settle(0);
    this._tell('lordless', officer, officer.captor(), before);
  }

  capture(officer: Officer, by: Player): void {
    this._side(officer, officer.player(), by);
    this._tell('captured', officer, by);
  }

  escape(officer: Officer): void {
    this._unpost(officer);
    this._tell('escaped', officer);
  }

  kill(officer: Officer, by: Player | null = null): void {
    this._put(officer, null);
    this.registry().unregister(officer);
    this._tell('killed', officer, by);
  }

  /** Lets a captive go back to their lord, who finds them the more loyal for it. One with no lord is simply free. */
  release(officer: Officer): void {
    const captor = officer.captor();

    if (captor === null) {
      return;
    }

    this._side(officer, officer.player());
    officer.setLeftPost(this._game.turn.value());
    officer.setLoyalty(officer.loyalty() + this.numbers.released);
    this._tell('released', officer, captor);
  }

  /** What it costs `by` to ask `officer` to join them: nothing for a captive, and more for one who'd not come alone. */
  priceFor(officer: Officer, by: Player): number {
    const { hire, priceEach, priceEachCitizen, priceEachUnit } = this.numbers;

    if (officer.captor() === by) {
      return 0;
    }

    const city = officer.city(),
      goes = city !== null && this._cityGoes(city, by);

    return (
      hire +
      officer.loyalty() * priceEach +
      (this._armyOf(officer).length +
        (goes
          ? this._game.units
              .getByTile(city.tile())
              .filter((unit) => unit.player() === city.player()).length
          : 0)) *
        priceEachUnit +
      (goes ? this._sizeOf(city) * priceEachCitizen : 0)
    );
  }

  /**
   * Whether `by` may ask `officer` to join them this turn: a captive of theirs, someone who serves nobody, or a rival's
   *  officer who isn't too loyal to listen. Once a turn each, and not someone else's captive.
   */
  canPersuade(officer: Officer, by: Player): boolean {
    return (
      this.registry().includes(officer) &&
      officer.player() !== by &&
      (officer.captor() === null
        ? this.listens(officer)
        : officer.captor() === by) &&
      officer.askedBy(by) !== this._game.turn.value()
    );
  }

  /** Whether someone nobody holds would hear a rival of their lord's out: they serve nobody, or aren't too loyal to. */
  listens(officer: Officer): boolean {
    return officer.player() === null || officer.loyalty() < this.numbers.deaf;
  }

  /**
   * The chance that `officer` would join `by`: the less loyal the likelier, a captive likelier still, and the more so
   *  the more guile the best of `by`'s officers has than they do.
   */
  chanceWith(officer: Officer, by: Player): number {
    const { captivity, disloyalty, guileEach, likeliest, unlikeliest } =
      this.numbers;
    const guile = this.registry()
      .getByPlayer(by)
      .filter((own: Officer): boolean => own.captor() === null)
      .reduce((most, own): number => Math.max(most, own.guile()), 0);

    if (officer.player() === null) {
      return likeliest;
    }

    return Math.min(
      likeliest,
      Math.max(
        unlikeliest,
        (1 - officer.loyalty() / 100) *
          (disloyalty +
            (guile - officer.guile()) * guileEach +
            (officer.captor() === by ? captivity : 0))
      )
    );
  }

  /**
   * Asks `officer` to join `by`, for its price, and answers whether they did: `null` if it couldn't be asked, or paid
   *  for, and nothing has happened.
   */
  persuade(officer: Officer, by: Player): boolean | null {
    if (!this.canPersuade(officer, by)) {
      return null;
    }

    const price = this.priceFor(officer, by);

    if (price > 0 && this.options.pay?.(by, price) !== true) {
      return null;
    }

    officer.setAskedBy(by, this._game.turn.value());

    if (this._game.rng() < this.chanceWith(officer, by)) {
      this.turn(officer, by);

      return true;
    }

    // A captive hasn't the heart for it: their loyalty only ever wears away.
    if (officer.captor() === null) {
      officer.setLoyalty(officer.loyalty() + this.numbers.refused);
    }

    return false;
  }

  /**
   * `officer` goes over to `to`, with what they are in charge of if it can go:
   *
   * - **An army** in the field takes with it every unit of their old lord's on its tile, so that two sides never stand
   *   on one. Other officers there get away. One in a city, or at sea, goes alone.
   * - **A city** goes with its governor as a treaty would give it (`handOver`), unless it is the capital, or the last
   *   their lord has, or `to` may not have it. Other officers there get away.
   */
  turn(officer: Officer, to: Player): void {
    const from = officer.player();

    if (!this.registry().includes(officer) || from === to) {
      return;
    }

    const unit = officer.unit(),
      city = officer.city(),
      army = this._armyOf(officer);

    // Theirs first, and with no post, so nothing that follows takes them for someone who has lost it.
    this._unpost(officer);
    this._side(officer, to);
    officer.settle(this.numbers.turned);

    if (unit !== null && army.length > 0) {
      army.forEach((other: Unit): void => other.transfer(to));
      this._keepPost(officer, unit);
    } else if (from !== null && city !== null && this._cityGoes(city, to)) {
      handOver(this._game, city, to);
      this._keepPost(officer, city);
    }

    this._tell('turned', officer, from);
  }

  /** What changes an officer's loyalty this turn, for the rules to answer. */
  stateOf(officer: Officer): 'captive' | 'idle' | 'posted' {
    return officer.captor() !== null
      ? 'captive'
      : officer.unit() === null && officer.city() === null
      ? 'idle'
      : 'posted';
  }

  /**
   * Sees to `player`'s officers: captives are asked to join, and a rival's officer if there is gold to `spare`, and
   *  those with no post are given the one they'd do best.
   *  Each goes to the largest city with no governor, or to the strongest army that is in a city and has nobody, by which
   *  of their skills is the better; then to the other, if there's none of those. A commander who has just lost a post
   *  waits a while first, for an army to set out with (`setOut`).
   */
  manage(player: Player): void {
    const registry = this.registry();

    registry
      .getByCaptor(player)
      .forEach((captive: Officer): boolean | null =>
        this.persuade(captive, player)
      );

    this._court(player);

    const idle = registry
      .getByPlayer(player)
      .filter((officer): boolean => {
        const left = officer.leftPost();

        return (
          this.stateOf(officer) === 'idle' &&
          (left === null ||
            this._game.turn.value() - left >=
              (officer.command() >= officer.governance()
                ? this.numbers.garrisonAfter
                : 1))
        );
      })
      .sort(
        (a, b): number =>
          Math.max(b.command(), b.governance()) -
          Math.max(a.command(), a.governance())
      );

    if (idle.length === 0) {
      return;
    }

    const cities = this._game.cities
        .getByPlayer(player)
        .filter((city) => !city.destroyed() && this.inCharge(city) === null)
        .sort((a, b): number => this._sizeOf(b) - this._sizeOf(a)),
      armies = this._game.cities
        .getByPlayer(player)
        .flatMap((city: City): Unit[] =>
          this._game.units.getByTile(city.tile())
        )
        .filter(
          (unit: Unit): boolean =>
            unit.player() === player &&
            this.canLead(unit) &&
            this.inCharge(unit) === null
        )
        .map((unit): [Unit, number] => [
          unit,
          unit.attack().value() + unit.defence().value(),
        ])
        .sort(([, a], [, b]): number => b - a)
        .map(([unit]) => unit);

    idle.forEach((officer: Officer): void => {
      const [first, second]: Post[][] =
          officer.command() >= officer.governance()
            ? [armies, cities]
            : [cities, armies],
        post = first.shift() ?? second.shift();

      if (post !== undefined) {
        this.post(officer, post);
      }
    });
  }

  /**
   * `unit` has left the city at `from`: for a computer player, if it is one that attacks and nobody leads those with it,
   *  the best commander goes too. They come from the garrison it leaves, or from those with no post. With none of
   *  those, the best in another garrison is called back, for the next army to set out: one a turn.
   */
  setOut(unit: Unit, from: Tile): void {
    const player = unit.player();

    if (
      unit.destroyed() ||
      !this._ownCityAt(from, player) ||
      !unit.tile().isLand() ||
      this._game.cities.getByTile(unit.tile()) !== null ||
      !this.canLead(unit) ||
      unit.attack().value() <= unit.defence().value() ||
      // One who stays in the city it has left is no leader of it.
      this.registry()
        .getByPlayer(player)
        .some((officer: Officer): boolean => {
          const tile = officer.unit()?.tile();

          return (
            tile !== undefined &&
            (tile === unit.tile() || tile.isNeighbourOf(unit.tile())) &&
            this._game.cities.getByTile(tile) === null
          );
        })
    ) {
      return;
    }

    const commanders = this.registry()
        .getByPlayer(player)
        .filter(
          (officer: Officer): boolean =>
            officer.captor() === null &&
            officer.city() === null &&
            officer.command() >= officer.governance()
        )
        .sort((a, b): number => b.command() - a.command()),
      ready = commanders.find((officer: Officer): boolean => {
        const at = this.tileOf(officer);

        return at === null ? this._isFree(officer) : at === from;
      });

    if (ready !== undefined) {
      this._put(ready, unit);
      this._tell('posted', ready);

      return;
    }

    // One a turn: a dozen units leaving together are one army, and would strip every garrison.
    if (this._calledBack.get(player) === this._game.turn.value()) {
      return;
    }

    const elsewhere = commanders.find((officer: Officer): boolean =>
      this.canPost(officer, null)
    );

    if (elsewhere !== undefined) {
      this._calledBack.set(player, this._game.turn.value());
      this.post(elsewhere, null);
    }
  }

  // Asks the rival's officer likeliest to come, if there is one worth the gold.
  private _court(player: Player): void {
    const spare = this.options.spare?.(player) ?? 0;

    if (spare <= 0) {
      return;
    }

    const [best] = this.registry()
      .entries()
      .filter(
        (officer: Officer): boolean =>
          officer.captor() === null &&
          this.canPersuade(officer, player) &&
          this.priceFor(officer, player) <= spare
      )
      .map((officer): [Officer, number] => [
        officer,
        this.chanceWith(officer, player),
      ])
      .filter(([, chance]): boolean => chance >= 0.25)
      .sort(([, a], [, b]): number => b - a);

    if (best !== undefined) {
      this.persuade(best[0], player);
    }
  }

  // Whether one with no post has had the time to be anywhere.
  private _isFree(officer: Officer): boolean {
    return officer.leftPost() !== this._game.turn.value();
  }

  // Every change of post goes by here, so that whoever shows an army or a city hears who has come to it, or gone.
  private _put(officer: Officer, post: Post | null): void {
    const before = officer.unit() ?? officer.city();

    officer.setPost(post);
    this._tellPosts(before, officer.unit() ?? officer.city());
  }

  private _side(
    officer: Officer,
    player: Player | null,
    captor: Player | null = null
  ): void {
    const before = officer.unit() ?? officer.city();

    officer.setSide(player, captor);
    this._tellPosts(before, officer.unit() ?? officer.city());
  }

  private _tellPosts(before: Post | null, now: Post | null): void {
    if (before !== now) {
      [before, now].forEach((post): void => {
        if (post !== null) {
          this._game.engine.emit(
            `officer:${isUnit(post) ? 'army' : 'city'}`,
            post
          );
        }
      });
    }
  }

  private _unpost(officer: Officer): void {
    this._put(officer, null);
    officer.setLeftPost(this._game.turn.value());
  }

  // A game need not have cities grow.
  private _sizeOf(city: City): number {
    return this._game.cityGrowth.getBy('city', city)[0]?.size() ?? 0;
  }

  private _serves(officer: Officer): boolean {
    return this.registry().includes(officer) && officer.captor() === null;
  }

  private _ownCityAt(tile: Tile, player: Player): boolean {
    const city = this._game.cities.getByTile(tile);

    return city !== null && !city.destroyed() && city.player() === player;
  }

  // Everyone who'd change sides with the commander of an army: nobody, from a city or at sea.
  private _armyOf(officer: Officer): Unit[] {
    const unit = officer.unit();

    return unit === null ||
      unit.destroyed() ||
      !unit.tile().isLand() ||
      this._game.cities.getByTile(unit.tile()) !== null
      ? []
      : this._game.units
          .getByTile(unit.tile())
          .filter((other: Unit): boolean => other.player() === unit.player());
  }

  private _cityGoes(city: City, to: Player): boolean {
    return (
      !city.destroyed() &&
      this.options.isCapital?.(city) !== true &&
      this._game.cities
        .getByPlayer(city.player())
        .filter((other) => !other.destroyed()).length > 1 &&
      canGainCity(city, to)
    );
  }

  // Back in charge of what came with them, if it did.
  private _keepPost(officer: Officer, post: Post): void {
    if (post.player() === officer.player() && !post.destroyed()) {
      this._put(officer, post);
    }
  }

  private _tell(
    what: string,
    officer: Officer,
    other: Player | null = null,
    ...more: (Player | null)[]
  ): void {
    this._game.engine.emit(`officer:${what}`, officer, other, ...more);
  }
}

export default Officers;
