"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.officerRules = exports.officerRuleIds = exports.COMMANDER = exports.GOVERNOR = void 0;
const Captured_1 = require("@civ-clone/core-city/Rules/Captured");
const Destroyed_1 = require("@civ-clone/core-city/Rules/Destroyed");
const Transferred_1 = require("@civ-clone/core-city/Rules/Transferred");
const Criterion_1 = require("@civ-clone/core-rule/Criterion");
const Defeated_1 = require("@civ-clone/core-player/Rules/Defeated");
const Effect_1 = require("@civ-clone/core-rule/Effect");
const High_1 = require("@civ-clone/core-rule/Priorities/High");
const Low_1 = require("@civ-clone/core-rule/Priorities/Low");
const Rules_1 = require("./Rules");
const Moved_1 = require("@civ-clone/core-unit/Rules/Moved");
const Strength_1 = require("@civ-clone/core-unit/Rules/Strength");
const TurnStart_1 = require("@civ-clone/core-player/Rules/TurnStart");
const Destroyed_2 = require("@civ-clone/core-unit/Rules/Destroyed");
const Transferred_2 = require("@civ-clone/core-unit/Rules/Transferred");
const YieldModifier_1 = require("@civ-clone/core-city/Rules/YieldModifier");
/** What a governor's share of a city's yields is put down to. */
exports.GOVERNOR = 'Governor';
/** What an officer's share of a unit's strength is put down to. */
exports.COMMANDER = 'Commander';
/** The ids of the rules `officerRules` makes. */
const officerRuleIds = (id) => ({
    armyLost: `${id}:unit/destroyed/officer`,
    armyTurned: `${id}:unit/transferred/officer`,
    captive: `${id}:officer/loyalty/captive`,
    cityDestroyed: `${id}:city/destroyed/officer`,
    cityGiven: `${id}:city/transferred/officer`,
    cityTaken: `${id}:city/captured/officer`,
    command: `${id}:unit/strength/officer`,
    governor: `${id}:city/yield-modifier/governor`,
    idle: `${id}:officer/loyalty/idle`,
    leads: `${id}:unit/moved/officer`,
    lordLost: `${id}:player/defeated/officers`,
    posted: `${id}:officer/loyalty/posted`,
    turn: `${id}:player/turn-start/officers`,
});
exports.officerRuleIds = officerRuleIds;
/**
 * The rules that make officers matter: what they add to armies and cities, what becomes of them when those are lost,
 *  and how their loyalty changes each turn. `id` begins the id of each.
 */
const officerRules = (game, officers, id) => {
    const ids = (0, exports.officerRuleIds)(id), { governs = [], isCapital, automatic } = officers.options, { numbers } = officers, 
    // Who took each player's last city. Only asked as that city falls, so it needs no saving.
    lastTakenBy = new WeakMap(), loyalty = (state) => new Rules_1.LoyaltyChange(ids[state], new Criterion_1.default((officer) => officers.stateOf(officer) === state), new Effect_1.default((officer) => state === 'posted' &&
        officer.loyalty() >= officer.settled() + numbers.content
        ? 0
        : numbers[state]));
    return [
        // After the ground and being dug in, as a share of what those come to.
        new Strength_1.default(ids.command, new Low_1.default(), new Effect_1.default((attacker, defender, attack, defence) => {
            const attacking = officers.commandOver(attacker), defending = officers.commandOver(defender);
            if (attacking > 0) {
                attack.add(attack.value() * attacking, exports.COMMANDER);
            }
            if (defending > 0) {
                defence.add(defence.value() * defending, exports.COMMANDER);
            }
        })),
        ...(governs.length > 0
            ? [
                new YieldModifier_1.default(ids.governor, new Criterion_1.default((city) => officers.governanceOver(city) > 0), new Effect_1.default((city, _, base) => {
                    const share = officers.governanceOver(city);
                    return governs
                        .map((YieldType) => [
                        YieldType,
                        base
                            .filter((made) => made.constructor === YieldType)
                            .reduce((total, made) => total + made.value(), 0),
                    ])
                        .filter(([, total]) => total > 0)
                        .map(([YieldType, total]) => new YieldType(Math.round(total * share), exports.GOVERNOR));
                })),
            ]
            : []),
        // Before the rules that take the unit away, while it still stands somewhere.
        new Destroyed_2.default(ids.armyLost, new High_1.default(), new Effect_1.default((unit, by) => {
            const officer = officers.inCharge(unit);
            if (officer !== null) {
                officers.fall(officer, by);
            }
        })),
        // Bribed away, and its officer with no part in it.
        new Transferred_2.default(ids.armyTurned, new Effect_1.default((unit, player) => {
            const officer = officers.inCharge(unit);
            if (officer !== null && officer.player() !== player) {
                officers.escape(officer);
            }
        })),
        new Moved_1.default(ids.leads, new Criterion_1.default((unit, action) => action.from() !== unit.tile() && (automatic === null || automatic === void 0 ? void 0 : automatic(unit.player())) === true), new Effect_1.default((unit, action) => officers.setOut(unit, action.from()))),
        // Before the rules that take its buildings, which are how a game knows a capital.
        new Captured_1.default(ids.cityTaken, new High_1.default(), new Effect_1.default((city, by, from) => {
            const governor = officers.inCharge(city);
            if (governor !== null) {
                officers.fall(governor, by);
            }
            if (!game.cities
                .getByPlayer(from)
                .some((other) => other !== city)) {
                lastTakenBy.set(from, by);
            }
            if ((isCapital === null || isCapital === void 0 ? void 0 : isCapital(city)) === true) {
                officers
                    .registry()
                    .getByPlayer(from)
                    .forEach((officer) => officer.setLoyalty(officer.loyalty() + numbers.capitalFell));
            }
        })),
        new Transferred_1.default(ids.cityGiven, new Effect_1.default((city, player) => {
            const governor = officers.inCharge(city);
            if (governor !== null && governor.player() !== player) {
                officers.escape(governor);
            }
        })),
        new Destroyed_1.default(ids.cityDestroyed, new High_1.default(), new Effect_1.default((city, by) => {
            const governor = officers.inCharge(city);
            if (governor !== null) {
                officers.fall(governor, by);
            }
        })),
        // Their officers serve nobody: held by whoever beat them, if anyone did. Those they held go home.
        new Defeated_1.default(ids.lordLost, new Effect_1.default((player, by) => {
            const registry = officers.registry();
            registry
                .getByCaptor(player)
                .forEach((officer) => officers.release(officer));
            // A player may be beaten by nobody, as when the last unit their last city fed is disbanded with its fall: it
            //  is still whoever took that city who has them.
            registry
                .getByPlayer(player)
                .forEach((officer) => { var _a; return officers.loseLord(officer, (_a = by !== null && by !== void 0 ? by : lastTakenBy.get(player)) !== null && _a !== void 0 ? _a : null); });
        })),
        loyalty('posted'),
        loyalty('idle'),
        loyalty('captive'),
        new TurnStart_1.default(ids.turn, new Effect_1.default((player) => {
            officers
                .registry()
                .getByPlayer(player)
                .forEach((officer) => officer.setLoyalty(game.rules
                .process(Rules_1.LoyaltyChange, officer)
                .reduce((total, change) => total + change, officer.loyalty())));
            if ((automatic === null || automatic === void 0 ? void 0 : automatic(player)) === true) {
                officers.manage(player);
            }
        })),
    ];
};
exports.officerRules = officerRules;
exports.default = exports.officerRules;
//# sourceMappingURL=officerRules.js.map