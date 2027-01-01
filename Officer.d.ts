import City from '@civ-clone/core-city/City';
import DataObject from '@civ-clone/core-data-object/DataObject';
import EntityRegistry from '@civ-clone/core-registry/EntityRegistry';
import Player from '@civ-clone/core-player/Player';
import Unit from '@civ-clone/core-unit/Unit';
/** What an officer is good at, each from 1 to 10. */
export type Skills = {
  /** Leading an army. */
  command: number;
  /** Running a city. */
  governance: number;
  /** Persuading others, and not being persuaded. */
  guile: number;
};
/** An officer as a game describes one before play: who they are, which never changes. */
export type OfficerDefinition = Skills & {
  /** A name for code, which a UI looks the person's real name up by: `guan-yu`. */
  id: string;
  /** How loyal they are to begin with, from 0 to 100. */
  loyalty: number;
};
/** What an officer is in charge of: an army, by its unit, or a city. */
export type Post = Unit | City;
/**
 * Someone who serves a player, commanding an army or governing a city. Not a unit: an officer outlives the army they
 *  lose, can be held captive, and can change sides, and is the same person throughout.
 *
 * This only records it. What may be done, and what follows, is for `Officers`.
 */
export declare class Officer extends DataObject {
  private _officer;
  private _command;
  private _governance;
  private _guile;
  private _loyalty;
  private _settled;
  private _player;
  private _captor;
  private _unit;
  private _city;
  private _claimedBy;
  private _leftPost;
  private _asked;
  constructor(definition: OfficerDefinition, player: Player | null);
  /** Who they are: the definition's `id`. */
  officer(): string;
  command(): number;
  governance(): number;
  guile(): number;
  loyalty(): number;
  setLoyalty(loyalty: number): void;
  /** How loyal they are by nature to the lord they have: what they came to them with. */
  settled(): number;
  /** Starts them afresh with a lord: as loyal as this, and by nature too. */
  settle(loyalty: number): void;
  /** Whom they serve: `null` for one who serves nobody. A captive still serves their own lord. */
  player(): Player | null;
  /** Who holds them captive, if anyone does. */
  captor(): Player | null;
  /** The unit they command. */
  unit(): Unit | null;
  /** The city they govern. */
  city(): City | null;
  /** The turn they were last left with no post, or `null` for one who never has been. */
  leftPost(): number | null;
  setLeftPost(turn: number): void;
  /** Who took their lord's last city, and will have them if their lord is beaten by nobody in particular. */
  claimedBy(): Player | null;
  setClaimedBy(player: Player | null): void;
  askedBy(player: Player): number | null;
  setAskedBy(player: Player, turn: number): void;
  /** Puts them in charge of `post`, or of nothing. */
  setPost(post: Post | null): void;
  /** Whom they serve and who holds them, together: a captive has no post. */
  setSide(player: Player | null, captor?: Player | null): void;
}
export declare class OfficerRegistry extends EntityRegistry<Officer> {
  private _byCaptor;
  private _byCity;
  private _byPlayer;
  private _byUnit;
  constructor();
  /** Those held by `player`, whoever they serve. */
  getByCaptor(player: Player): Officer[];
  getByCity(city: City): Officer | null;
  /** Everyone who serves `player`, captives of others included. */
  getByPlayer(player: Player): Officer[];
  getByUnit(unit: Unit): Officer | null;
  /** The officer defined as `id`, if they are alive. */
  named(id: string): Officer | null;
}
/** Every living officer, saved with the game. */
export declare const officers: import('@civ-clone/core-game/Extension').Extension<OfficerRegistry>;
export default Officer;
