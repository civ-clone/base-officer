import Officer, { Post } from './Officer';
import Officers from './officers';
import Player from '@civ-clone/core-player/Player';
/** A post, as a player is told of it: plain data, for a page to word. */
export type ReportedPost = {
  /** The city's or the unit's id: what an order says it is for. */
  id: string;
  kind: 'city' | 'unit';
  x: number;
  y: number;
  /** The city it is, or that the unit is in, by name. */
  city: string | null;
  /** The unit's class, by name, and how many of its player's units are on its tile. */
  unit: string | null;
  units: number;
};
/** Somewhere an officer could be sent, and who is in charge there now, by their `id`. */
export type ReportedChoice = ReportedPost & {
  inCharge: string | null;
};
export type ReportedOfficer = {
  /** Who they are, for a page to look the name up by. */
  officer: string;
  command: number;
  governance: number;
  guile: number;
  loyalty: number;
  /** Whom they serve, and who holds them, each by civilization. */
  lord: string | null;
  captor: string | null;
  /** What they are in charge of: told of a player's own officers alone. */
  post: ReportedPost | null;
};
/** Someone a player could win over: what asking costs, the chance they'd come, and whether they can be asked this turn. */
export type ReportedProspect = ReportedOfficer & {
  price: number;
  chance: number;
  canAsk: boolean;
};
export type OfficerReport = {
  own: ReportedOfficer[];
  captives: ReportedProspect[];
  /** Those of others' who'd listen, and those who serve nobody. */
  others: ReportedProspect[];
};
/**
 * What `player` is told of officers: their own, those they hold, and who else would listen to them. `knows` says whose
 *  officers they can have heard of: everyone's, if not given.
 */
export declare const officerReport: (
  officers: Officers,
  player: Player,
  knows?: (other: Player) => boolean
) => OfficerReport;
/** Everywhere `officer` could be sent just now, cities first: none for one who can't be sent anywhere. */
export declare const postsFor: (officers: Officers, officer: Officer) => Post[];
export declare const reportedPostsFor: (
  officers: Officers,
  officer: Officer
) => ReportedChoice[];
export default officerReport;
