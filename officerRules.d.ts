import Game from '@civ-clone/core-game/Game';
import Officers from './officers';
import Rule from '@civ-clone/core-rule/Rule';
/** What a governor's share of a city's yields is put down to. */
export declare const GOVERNOR = 'Governor';
/** What an officer's share of a unit's strength is put down to. */
export declare const COMMANDER = 'Commander';
/** The ids of the rules `officerRules` makes. */
export declare const officerRuleIds: (id: string) => {
  actions: string;
  armyLost: string;
  armyTurned: string;
  captive: string;
  battle: string;
  battleOver: string;
  cityDestroyed: string;
  cityGiven: string;
  cityTaken: string;
  cityTakenOver: string;
  command: string;
  governor: string;
  idle: string;
  leads: string;
  lordLost: string;
  posted: string;
  turn: string;
};
/**
 * The rules that make officers matter: what they add to armies and cities, what becomes of them when those are lost,
 *  and how their loyalty changes each turn. `id` begins the id of each.
 */
export declare const officerRules: (
  game: Game,
  officers: Officers,
  id: string
) => Rule[];
export default officerRules;
