import City from '@civ-clone/core-city/City';
import DataObject from '@civ-clone/core-data-object/DataObject';
import EntityRegistry from '@civ-clone/core-registry/EntityRegistry';
import Player from '@civ-clone/core-player/Player';
import Unit from '@civ-clone/core-unit/Unit';
import { defineExtension } from '@civ-clone/core-game/Extension';
import { keysChanged } from '@civ-clone/core-registry/keysChanged';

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

const within = (value: number, least: number, most: number): number =>
  Math.min(most, Math.max(least, value));

/**
 * Someone who serves a player, commanding an army or governing a city. Not a unit: an officer outlives the army they
 *  lose, can be held captive, and can change sides, and is the same person throughout.
 *
 * This only records it. What may be done, and what follows, is for `Officers`.
 */
export class Officer extends DataObject {
  private _officer: string;
  private _command: number;
  private _governance: number;
  private _guile: number;
  private _loyalty: number;
  // The loyalty a good post brings them up to, and no further.
  private _settled: number;
  private _player: Player | null;
  private _captor: Player | null = null;
  private _unit: Unit | null = null;
  private _city: City | null = null;
  // Who took their lord's last city, while their lord fights on without one.
  private _claimedBy: Player | null = null;
  // The turn they were last left with no post, if they have been.
  private _leftPost: number | null = null;
  // The turn each player last tried to persuade them, by the player's id.
  private _asked: { [player: string]: number } = {};

  constructor(definition: OfficerDefinition, player: Player | null) {
    super();

    this._officer = definition.id;
    this._command = definition.command;
    this._governance = definition.governance;
    this._guile = definition.guile;
    this._loyalty = within(definition.loyalty, 0, 100);
    this._settled = this._loyalty;
    this._player = player;

    this.addKey(
      'officer',
      'command',
      'governance',
      'guile',
      'loyalty',
      'player',
      'captor',
      'unit',
      'city'
    );
  }

  /** Who they are: the definition's `id`. */
  officer(): string {
    return this._officer;
  }

  command(): number {
    return this._command;
  }

  governance(): number {
    return this._governance;
  }

  guile(): number {
    return this._guile;
  }

  loyalty(): number {
    return this._loyalty;
  }

  setLoyalty(loyalty: number): void {
    this._loyalty = within(loyalty, 0, 100);
  }

  /** How loyal they are by nature to the lord they have: what they came to them with. */
  settled(): number {
    return this._settled;
  }

  /** Starts them afresh with a lord: as loyal as this, and by nature too. */
  settle(loyalty: number): void {
    this.setLoyalty(loyalty);
    this._settled = this._loyalty;
  }

  /** Whom they serve: `null` for one who serves nobody. A captive still serves their own lord. */
  player(): Player | null {
    return this._player;
  }

  /** Who holds them captive, if anyone does. */
  captor(): Player | null {
    return this._captor;
  }

  /** The unit they command. */
  unit(): Unit | null {
    return this._unit;
  }

  /** The city they govern. */
  city(): City | null {
    return this._city;
  }

  /** The turn they were last left with no post, or `null` for one who never has been. */
  leftPost(): number | null {
    return this._leftPost;
  }

  setLeftPost(turn: number): void {
    this._leftPost = turn;
  }

  /** Who took their lord's last city, and will have them if their lord is beaten by nobody in particular. */
  claimedBy(): Player | null {
    return this._claimedBy;
  }

  setClaimedBy(player: Player | null): void {
    this._claimedBy = player;
  }

  askedBy(player: Player): number | null {
    return this._asked[player.id()] ?? null;
  }

  setAskedBy(player: Player, turn: number): void {
    this._asked[player.id()] = turn;
  }

  /** Puts them in charge of `post`, or of nothing. */
  setPost(post: Post | null): void {
    this._unit = post instanceof Unit ? post : null;
    this._city = post instanceof City ? post : null;

    keysChanged(this);
  }

  /** Whom they serve and who holds them, together: a captive has no post. */
  setSide(player: Player | null, captor: Player | null = null): void {
    if (player !== this._player) {
      this._claimedBy = null;
    }

    this._player = player;
    this._captor = captor;

    if (captor !== null) {
      this._unit = null;
      this._city = null;
    }

    keysChanged(this);
  }
}

export class OfficerRegistry extends EntityRegistry<Officer> {
  private _byCaptor = this.index((officer: Officer) => officer.captor());
  private _byCity = this.index((officer: Officer) => officer.city());
  private _byPlayer = this.index((officer: Officer) => officer.player());
  private _byUnit = this.index((officer: Officer) => officer.unit());

  constructor() {
    super(Officer);
  }

  /** Those held by `player`, whoever they serve. */
  getByCaptor(player: Player): Officer[] {
    return this._byCaptor.get(player);
  }

  getByCity(city: City): Officer | null {
    return this._byCity.get(city)[0] ?? null;
  }

  /** Everyone who serves `player`, captives of others included. */
  getByPlayer(player: Player): Officer[] {
    return this._byPlayer.get(player);
  }

  getByUnit(unit: Unit): Officer | null {
    return this._byUnit.get(unit)[0] ?? null;
  }

  /** The officer defined as `id`, if they are alive. */
  named(id: string): Officer | null {
    return (
      this.entries().find((officer: Officer) => officer.officer() === id) ??
      null
    );
  }
}

/** Every living officer, saved with the game. */
export const officers = defineExtension('base-officer:officers', {
  create: () => new OfficerRegistry(),
  disposition: 'state',
});

export default Officer;
