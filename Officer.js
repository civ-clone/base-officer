"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.officers = exports.OfficerRegistry = exports.Officer = void 0;
const City_1 = require("@civ-clone/core-city/City");
const DataObject_1 = require("@civ-clone/core-data-object/DataObject");
const EntityRegistry_1 = require("@civ-clone/core-registry/EntityRegistry");
const Unit_1 = require("@civ-clone/core-unit/Unit");
const Extension_1 = require("@civ-clone/core-game/Extension");
const keysChanged_1 = require("@civ-clone/core-registry/keysChanged");
const within = (value, least, most) => Math.min(most, Math.max(least, value));
/**
 * Someone who serves a player, commanding an army or governing a city. Not a unit: an officer outlives the army they
 *  lose, can be held captive, and can change sides, and is the same person throughout.
 *
 * This only records it. What may be done, and what follows, is for `Officers`.
 */
class Officer extends DataObject_1.default {
    constructor(definition, player) {
        super();
        this._captor = null;
        this._unit = null;
        this._city = null;
        // Who took their lord's last city, while their lord fights on without one.
        this._claimedBy = null;
        // The turn they were last left with no post, if they have been.
        this._leftPost = null;
        // The turn each player last tried to persuade them, by the player's id.
        this._asked = {};
        this._officer = definition.id;
        this._command = definition.command;
        this._governance = definition.governance;
        this._guile = definition.guile;
        this._loyalty = within(definition.loyalty, 0, 100);
        this._settled = this._loyalty;
        this._player = player;
        this.addKey('officer', 'command', 'governance', 'guile', 'loyalty', 'player', 'captor', 'unit', 'city');
    }
    /** Who they are: the definition's `id`. */
    officer() {
        return this._officer;
    }
    command() {
        return this._command;
    }
    governance() {
        return this._governance;
    }
    guile() {
        return this._guile;
    }
    loyalty() {
        return this._loyalty;
    }
    setLoyalty(loyalty) {
        this._loyalty = within(loyalty, 0, 100);
    }
    /** How loyal they are by nature to the lord they have: what they came to them with. */
    settled() {
        return this._settled;
    }
    /** Starts them afresh with a lord: as loyal as this, and by nature too. */
    settle(loyalty) {
        this.setLoyalty(loyalty);
        this._settled = this._loyalty;
    }
    /** Whom they serve: `null` for one who serves nobody. A captive still serves their own lord. */
    player() {
        return this._player;
    }
    /** Who holds them captive, if anyone does. */
    captor() {
        return this._captor;
    }
    /** The unit they command. */
    unit() {
        return this._unit;
    }
    /** The city they govern. */
    city() {
        return this._city;
    }
    /** The turn they were last left with no post, or `null` for one who never has been. */
    leftPost() {
        return this._leftPost;
    }
    setLeftPost(turn) {
        this._leftPost = turn;
    }
    /** Who took their lord's last city, and will have them if their lord is beaten by nobody in particular. */
    claimedBy() {
        return this._claimedBy;
    }
    setClaimedBy(player) {
        this._claimedBy = player;
    }
    askedBy(player) {
        var _a;
        return (_a = this._asked[player.id()]) !== null && _a !== void 0 ? _a : null;
    }
    setAskedBy(player, turn) {
        this._asked[player.id()] = turn;
    }
    /** Puts them in charge of `post`, or of nothing. */
    setPost(post) {
        this._unit = post instanceof Unit_1.default ? post : null;
        this._city = post instanceof City_1.default ? post : null;
        (0, keysChanged_1.keysChanged)(this);
    }
    /** Whom they serve and who holds them, together: a captive has no post. */
    setSide(player, captor = null) {
        if (player !== this._player) {
            this._claimedBy = null;
        }
        this._player = player;
        this._captor = captor;
        if (captor !== null) {
            this._unit = null;
            this._city = null;
        }
        (0, keysChanged_1.keysChanged)(this);
    }
}
exports.Officer = Officer;
class OfficerRegistry extends EntityRegistry_1.default {
    constructor() {
        super(Officer);
        this._byCaptor = this.index((officer) => officer.captor());
        this._byCity = this.index((officer) => officer.city());
        this._byPlayer = this.index((officer) => officer.player());
        this._byUnit = this.index((officer) => officer.unit());
    }
    /** Those held by `player`, whoever they serve. */
    getByCaptor(player) {
        return this._byCaptor.get(player);
    }
    getByCity(city) {
        var _a;
        return (_a = this._byCity.get(city)[0]) !== null && _a !== void 0 ? _a : null;
    }
    /** Everyone who serves `player`, captives of others included. */
    getByPlayer(player) {
        return this._byPlayer.get(player);
    }
    getByUnit(unit) {
        var _a;
        return (_a = this._byUnit.get(unit)[0]) !== null && _a !== void 0 ? _a : null;
    }
    /** The officer defined as `id`, if they are alive. */
    named(id) {
        var _a;
        return ((_a = this.entries().find((officer) => officer.officer() === id)) !== null && _a !== void 0 ? _a : null);
    }
}
exports.OfficerRegistry = OfficerRegistry;
/** Every living officer, saved with the game. */
exports.officers = (0, Extension_1.defineExtension)('base-officer:officers', {
    create: () => new OfficerRegistry(),
    disposition: 'state',
});
exports.default = Officer;
//# sourceMappingURL=Officer.js.map