import Officer, { Post } from './Officer';
import Officers from './officers';
import Player from '@civ-clone/core-player/Player';
import Unit from '@civ-clone/core-unit/Unit';
import { typeNameOf } from '@civ-clone/core-data-object/DataObject';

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
export type ReportedChoice = ReportedPost & { inCharge: string | null };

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

const civilizationOf = (player: Player | null): string | null =>
  player === null ? null : typeNameOf(player.civilization().sourceClass());

const reportedPost = (officers: Officers, post: Post): ReportedPost => {
  const tile = post.tile(),
    unit = post instanceof Unit ? post : null;

  return {
    id: post.id(),
    kind: unit === null ? 'city' : 'unit',
    x: tile.x(),
    y: tile.y(),
    city: officers.cityAt(tile)?.name() ?? null,
    unit: unit === null ? null : typeNameOf(unit.sourceClass()),
    units: officers.unitsAt(tile, post.player()).length,
  };
};

const reported = (
  officers: Officers,
  officer: Officer,
  isOwn: boolean
): ReportedOfficer => {
  const post = isOwn ? officer.unit() ?? officer.city() : null;

  return {
    officer: officer.officer(),
    command: officer.command(),
    governance: officer.governance(),
    guile: officer.guile(),
    loyalty: officer.loyalty(),
    lord: civilizationOf(officer.player()),
    captor: civilizationOf(officer.captor()),
    post: post === null ? null : reportedPost(officers, post),
  };
};

const prospect = (
  officers: Officers,
  officer: Officer,
  player: Player
): ReportedProspect => ({
  ...reported(officers, officer, false),
  price: officers.priceFor(officer, player),
  chance: officers.chanceWith(officer, player),
  canAsk: officers.canPersuade(officer, player),
});

/**
 * What `player` is told of officers: their own, those they hold, and who else would listen to them. `knows` says whose
 *  officers they can have heard of: everyone's, if not given.
 */
export const officerReport = (
  officers: Officers,
  player: Player,
  knows: (other: Player) => boolean = () => true
): OfficerReport => {
  const registry = officers.registry();

  return {
    own: registry
      .getByPlayer(player)
      .map((officer) => reported(officers, officer, true)),
    captives: registry
      .getByCaptor(player)
      .map((officer) => prospect(officers, officer, player)),
    others: registry
      .entries()
      .filter((officer: Officer): boolean => {
        const lord = officer.player();

        return (
          lord !== player &&
          officer.captor() === null &&
          officers.listens(officer) &&
          (lord === null || knows(lord))
        );
      })
      .map((officer) => prospect(officers, officer, player)),
  };
};

/** Everywhere `officer` could be sent just now, cities first: none for one who can't be sent anywhere. */
export const postsFor = (officers: Officers, officer: Officer): Post[] => {
  const player = officer.player();

  if (player === null) {
    return [];
  }

  const at = officers.tileOf(officer),
    tiles =
      at === null ? officers.citiesOf(player).map((city) => city.tile()) : [at];

  return [
    ...tiles.flatMap((tile) => officers.cityAt(tile) ?? []),
    ...tiles.flatMap((tile) =>
      officers
        .unitsAt(tile, player)
        .filter((unit: Unit): boolean => officers.canLead(unit))
    ),
  ].filter(
    (post: Post): boolean =>
      officers.inCharge(post) !== officer && officers.canPost(officer, post)
  );
};

export const reportedPostsFor = (
  officers: Officers,
  officer: Officer
): ReportedChoice[] =>
  postsFor(officers, officer).map((post) => ({
    ...reportedPost(officers, post),
    inCharge: officers.inCharge(post)?.officer() ?? null,
  }));

export default officerReport;
