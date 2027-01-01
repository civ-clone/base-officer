import City from '@civ-clone/core-city/City';
import CityRegistry from '@civ-clone/core-city/CityRegistry';
import Player from '@civ-clone/core-player/Player';
import Rule from '@civ-clone/core-rule/Rule';
/**
 * Who is beating a city's defender just now. As Civilization has it, a city of one citizen is destroyed by that, and the
 *  city's `Destroyed` rules are told that nobody did it. These say who it was, while the battle's own rules run and no
 *  longer: a city that starves later the same turn was destroyed by nobody.
 */
export declare class CityAttackers {
  private _cities;
  private _battles;
  constructor(cities: CityRegistry);
  of(city: City): Player | null;
  /** The rules it needs: `began` and `ended` are their ids. */
  rules(began: string, ended: string): Rule[];
}
export default CityAttackers;
