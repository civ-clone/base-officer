import Officer, { OfficerDefinition, OfficerRegistry, Post } from './Officer';
import City from '@civ-clone/core-city/City';
import Game from '@civ-clone/core-game/Game';
import Player from '@civ-clone/core-player/Player';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import Yield from '@civ-clone/core-yield/Yield';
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
export declare const NUMBERS: OfficerNumbers;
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
/**
 * A game's officers, and everything that can be done with them. Made once for a game, with its numbers, and given to
 *  `officerRules`. It keeps nothing itself: what there is to save is in the game's `OfficerRegistry`.
 *
 * What happens is told on the game's engine, for a UI: `officer:posted`, `officer:captured`, `officer:escaped`,
 *  `officer:killed`, `officer:relieved` (left with no post), `officer:released`, `officer:turned` and
 *  `officer:lordless`, each with the officer first. And `officer:army`, with a unit that has gained a commander or lost one,
 *  and `officer:city`, with a city and its governor.
 */
export declare class Officers {
  readonly numbers: OfficerNumbers;
  readonly options: OfficerOptions;
  private _game;
  private _calledBack;
  constructor(game: Game, options?: OfficerOptions);
  registry(): OfficerRegistry;
  /** Brings someone into the game, serving `player`, or nobody. Refused if they are in it already. */
  add(definition: OfficerDefinition, player: Player | null): Officer;
  /** Where they are: with their army, or in their city. `null` for one with no post, who waits on their lord. */
  tileOf(officer: Officer): Tile | null;
  /**
   * Whether `officer` may be put in charge of `post`, or of nothing with `null`. They take a post only where they are,
   *  so nobody crosses the country in a moment: one in the field can only be called back from a city, and one who has
   *  none can be sent to any of their lord's cities, or to a unit in one, from the turn after they were left without.
   */
  canPost(officer: Officer, post: Post | null): boolean;
  /** Puts `officer` in charge of `post`, in place of whoever was, who is left with none. Whether it was allowed. */
  post(officer: Officer, post: Post | null): boolean;
  /** Whether `unit` is one worth an officer: one that can attack, or what the game's `leads` says. */
  canLead(unit: Unit): boolean;
  /** `player`'s cities, for a report. */
  citiesOf(player: Player): City[];
  cityAt(tile: Tile): City | null;
  unitsAt(tile: Tile, player: Player): Unit[];
  /** Who is in charge of `post`. */
  inCharge(post: Post): Officer | null;
  /**
   * What an officer adds to `unit`'s attack and defence, as a share of them: that of the best with their army on its
   *  tile or beside it, and never the sum of several. One aboard a ship is no help ashore.
   */
  commandOver(unit: Unit): number;
  /** Whose command that is: the best of its side's officers with their army on its tile or beside it. */
  leaderOf(unit: Unit): Officer | null;
  /** What `city`'s governor adds to its output, as a share of it. */
  governanceOver(city: City): number;
  /**
   * What becomes of an officer whose army is beaten, or whose city falls: killed, captured by `by`, or away, with no
   *  post. Nobody to capture them, and they always get away.
   */
  fall(officer: Officer, by: Player | null): void;
  /** Their lord is beaten: they serve nobody, and are held by whoever beat them, if anyone did. */
  loseLord(officer: Officer, by: Player | null): void;
  capture(officer: Officer, by: Player): void;
  escape(officer: Officer): void;
  kill(officer: Officer, by?: Player | null): void;
  /** Lets a captive go back to their lord, who finds them the more loyal for it. One with no lord is simply free. */
  release(officer: Officer): void;
  /** What it costs `by` to ask `officer` to join them: nothing for a captive, and more for one who'd not come alone. */
  priceFor(officer: Officer, by: Player): number;
  /**
   * Whether `by` may ask `officer` to join them this turn: a captive of theirs, someone who serves nobody, or a rival's
   *  officer who isn't too loyal to listen. Once a turn each, and not someone else's captive.
   */
  canPersuade(officer: Officer, by: Player): boolean;
  /** Whether someone nobody holds would hear a rival of their lord's out: they serve nobody, or aren't too loyal to. */
  listens(officer: Officer): boolean;
  /**
   * The chance that `officer` would join `by`: the less loyal the likelier, a captive likelier still, and the more so
   *  the more guile the best of `by`'s officers has than they do.
   */
  chanceWith(officer: Officer, by: Player): number;
  /**
   * Asks `officer` to join `by`, for its price, and answers whether they did: `null` if it couldn't be asked, or paid
   *  for, and nothing has happened.
   */
  persuade(officer: Officer, by: Player): boolean | null;
  /**
   * `officer` goes over to `to`, with what they are in charge of if it can go:
   *
   * - **An army** in the field takes with it every unit of their old lord's on its tile, so that two sides never stand
   *   on one. Other officers there get away. One in a city, or at sea, goes alone.
   * - **A city** goes with its governor as a treaty would give it (`handOver`), unless it is the capital, or the last
   *   their lord has, or `to` may not have it. Other officers there get away.
   */
  turn(officer: Officer, to: Player): void;
  /** What changes an officer's loyalty this turn, for the rules to answer. */
  stateOf(officer: Officer): 'captive' | 'idle' | 'posted';
  /**
   * Sees to `player`'s officers: captives are asked to join, and a rival's officer if there is gold to `spare`, and
   *  those with no post are given the one they'd do best.
   *  Each goes to the largest city with no governor, or to the strongest army that is in a city and has nobody, by which
   *  of their skills is the better; then to the other, if there's none of those. A commander who has just lost a post
   *  waits a while first, for an army to set out with (`setOut`).
   */
  manage(player: Player): void;
  /**
   * `unit` has left the city at `from`: for a computer player, if it is one that attacks and nobody leads those with it,
   *  the best commander goes too. They come from the garrison it leaves, or from those with no post. With none of
   *  those, the best in another garrison is called back, for the next army to set out: one a turn.
   */
  setOut(unit: Unit, from: Tile): void;
  private _court;
  private _isFree;
  private _put;
  private _side;
  private _tellPosts;
  private _unpost;
  private _sizeOf;
  private _serves;
  private _ownCityAt;
  private _armyOf;
  private _cityGoes;
  private _keepPost;
  private _tell;
}
export default Officers;
