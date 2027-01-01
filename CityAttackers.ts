import City from '@civ-clone/core-city/City';
import CityRegistry from '@civ-clone/core-city/CityRegistry';
import Defeated from '@civ-clone/core-unit/Rules/Defeated';
import Effect from '@civ-clone/core-rule/Effect';
import High from '@civ-clone/core-rule/Priorities/High';
import Low from '@civ-clone/core-rule/Priorities/Low';
import Player from '@civ-clone/core-player/Player';
import Rule from '@civ-clone/core-rule/Rule';
import Unit from '@civ-clone/core-unit/Unit';
import UnitAction from '@civ-clone/core-unit/Action';

/**
 * Who is beating a city's defender just now. As Civilization has it, a city of one citizen is destroyed by that, and the
 *  city's `Destroyed` rules are told that nobody did it. These say who it was, while the battle's own rules run and no
 *  longer: a city that starves later the same turn was destroyed by nobody.
 */
export class CityAttackers {
  private _cities: CityRegistry;
  private _by = new Map<City, Player>();

  constructor(cities: CityRegistry) {
    this._cities = cities;
  }

  of(city: City): Player | null {
    return this._by.get(city) ?? null;
  }

  /** The rules it needs: `began` and `ended` are their ids. */
  rules(began: string, ended: string): Rule[] {
    return [
      new Defeated(
        began,
        new High(),
        new Effect((loser: Unit, winner: Unit, action: UnitAction): void => {
          const city = this._cities.getByTile(loser.tile());

          this._by.clear();

          if (city !== null && action.unit() !== loser) {
            this._by.set(city, winner.player());
          }
        })
      ),
      new Defeated(ended, new Low(), new Effect((): void => this._by.clear())),
    ] as Rule[];
  }
}

export default CityAttackers;
