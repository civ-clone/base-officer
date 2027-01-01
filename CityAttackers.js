"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CityAttackers = void 0;
const Defeated_1 = require("@civ-clone/core-unit/Rules/Defeated");
const Effect_1 = require("@civ-clone/core-rule/Effect");
const High_1 = require("@civ-clone/core-rule/Priorities/High");
const Low_1 = require("@civ-clone/core-rule/Priorities/Low");
/**
 * Who is beating a city's defender just now. As Civilization has it, a city of one citizen is destroyed by that, and the
 *  city's `Destroyed` rules are told that nobody did it. These say who it was, while the battle's own rules run and no
 *  longer: a city that starves later the same turn was destroyed by nobody.
 */
class CityAttackers {
    constructor(cities) {
        // The battles going on, the latest last: one may be fought inside another's rules.
        this._battles = [];
        this._cities = cities;
    }
    of(city) {
        var _a, _b;
        return ((_b = (_a = this._battles.find((battle) => battle.city === city)) === null || _a === void 0 ? void 0 : _a.by) !== null && _b !== void 0 ? _b : null);
    }
    /** The rules it needs: `began` and `ended` are their ids. */
    rules(began, ended) {
        return [
            new Defeated_1.default(began, new High_1.default(), new Effect_1.default((loser, winner, action) => {
                this._battles.push({
                    city: action.unit() === loser
                        ? null
                        : this._cities.getByTile(loser.tile()),
                    by: winner.player(),
                });
            })),
            new Defeated_1.default(ended, new Low_1.default(), new Effect_1.default(() => void this._battles.pop())),
        ];
    }
}
exports.CityAttackers = CityAttackers;
exports.default = CityAttackers;
//# sourceMappingURL=CityAttackers.js.map