"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Officers = exports.NUMBERS = void 0;
const Officer_1 = require("./Officer");
const Unit_1 = require("@civ-clone/core-unit/Unit");
const canGainCity_1 = require("@civ-clone/core-city/lib/canGainCity");
const handOver_1 = require("@civ-clone/base-deal-term-city/handOver");
/** First guesses, for a game to change. */
exports.NUMBERS = {
    commandEach: 0.03,
    governanceEach: 0.03,
    killed: 0.1,
    captured: 0.35,
    posted: 1,
    idle: -1,
    captive: -4,
    capitalFell: -10,
    deaf: 70,
    refused: 3,
    turned: 60,
};
const isUnit = (post) => post instanceof Unit_1.default;
/**
 * A game's officers, and everything that can be done with them. Made once for a game, with its numbers, and given to
 *  `officerRules`. It keeps nothing itself: what there is to save is in the game's `OfficerRegistry`.
 *
 * What happens is told on the game's engine, for a UI: `officer:posted`, `officer:captured`, `officer:escaped`,
 *  `officer:killed`, `officer:released` and `officer:turned`, each with the officer first.
 */
class Officers {
    constructor(game, options = {}) {
        this._game = game;
        this.options = options;
        this.numbers = { ...exports.NUMBERS, ...options.numbers };
    }
    registry() {
        return this._game.extension(Officer_1.officers);
    }
    /** Brings someone into the game, serving `player`, or nobody. Refused if they are in it already. */
    add(definition, player) {
        if (this.registry().named(definition.id) !== null) {
            throw new TypeError(`The officer '${definition.id}' is in the game.`);
        }
        const officer = new Officer_1.default(definition, player);
        this.registry().register(officer);
        return officer;
    }
    /** Where they are: with their army, or in their city. `null` for one with no post, who waits on their lord. */
    tileOf(officer) {
        var _a, _b, _c, _d;
        return (_d = (_b = (_a = officer.unit()) === null || _a === void 0 ? void 0 : _a.tile()) !== null && _b !== void 0 ? _b : (_c = officer.city()) === null || _c === void 0 ? void 0 : _c.tile()) !== null && _d !== void 0 ? _d : null;
    }
    /**
     * Whether `officer` may be put in charge of `post`, or of nothing with `null`. They take a post only where they are,
     *  so nobody crosses the country in a moment: one who has none can be sent to any of their lord's cities, or to a
     *  unit in one, and one in the field can only be called back from a city.
     */
    canPost(officer, post) {
        const player = officer.player(), at = this.tileOf(officer);
        if (!this._serves(officer) || player === null) {
            return false;
        }
        if (post === null) {
            return at !== null && this._ownCityAt(at, player);
        }
        if (post.player() !== player || post.destroyed()) {
            return false;
        }
        return at === null
            ? this._ownCityAt(post.tile(), player)
            : post.tile() === at;
    }
    /** Puts `officer` in charge of `post`, in place of whoever was, who is left with none. Whether it was allowed. */
    post(officer, post) {
        if (!this.canPost(officer, post)) {
            return false;
        }
        const before = post === null ? null : this.inCharge(post);
        if (post !== null && before === officer) {
            return true;
        }
        before === null || before === void 0 ? void 0 : before.setPost(null);
        officer.setPost(post);
        this._tell('posted', officer);
        return true;
    }
    /** Who is in charge of `post`. */
    inCharge(post) {
        return isUnit(post)
            ? this.registry().getByUnit(post)
            : this.registry().getByCity(post);
    }
    /**
     * What an officer adds to `unit`'s attack and defence, as a share of them: that of the best with their army on its
     *  tile or beside it, and never the sum of several. One aboard a ship is no help ashore.
     */
    commandOver(unit) {
        return this.registry()
            .getByPlayer(unit.player())
            .reduce((most, officer) => {
            var _a;
            const tile = (_a = officer.unit()) === null || _a === void 0 ? void 0 : _a.tile();
            return tile !== undefined &&
                (tile === unit.tile() ||
                    (tile.isLand() === unit.tile().isLand() &&
                        tile.isNeighbourOf(unit.tile())))
                ? Math.max(most, officer.command() * this.numbers.commandEach)
                : most;
        }, 0);
    }
    /** What `city`'s governor adds to its output, as a share of it. */
    governanceOver(city) {
        var _a, _b;
        return (((_b = (_a = this.registry().getByCity(city)) === null || _a === void 0 ? void 0 : _a.governance()) !== null && _b !== void 0 ? _b : 0) *
            this.numbers.governanceEach);
    }
    /**
     * What becomes of an officer whose army is beaten, or whose city falls: killed, captured by `by`, or away, with no
     *  post. Nobody to capture them, and they always get away.
     */
    fall(officer, by) {
        if (by === null || by === officer.player()) {
            this.escape(officer);
            return;
        }
        const roll = this._game.rng();
        if (roll < this.numbers.killed) {
            this.kill(officer, by);
        }
        else if (roll < this.numbers.killed + this.numbers.captured) {
            this.capture(officer, by);
        }
        else {
            this.escape(officer);
        }
    }
    capture(officer, by) {
        officer.setSide(officer.player(), by);
        this._tell('captured', officer, by);
    }
    escape(officer) {
        officer.setPost(null);
        this._tell('escaped', officer);
    }
    kill(officer, by = null) {
        officer.setPost(null);
        this.registry().unregister(officer);
        this._tell('killed', officer, by);
    }
    /** Lets a captive go back to their lord, who finds them the more loyal for it. One with no lord is simply free. */
    release(officer) {
        const captor = officer.captor();
        if (captor === null) {
            return;
        }
        officer.setSide(officer.player());
        this._tell('released', officer, captor);
    }
    /** What it costs `by` to ask `officer` to join them: nothing for a captive. */
    priceFor(officer, by) {
        return officer.captor() === by ? 0 : 50 + officer.loyalty() * 3;
    }
    /**
     * Whether `by` may ask `officer` to join them this turn: a captive of theirs, someone who serves nobody, or a rival's
     *  officer who isn't too loyal to listen. Once a turn each, and not someone else's captive.
     */
    canPersuade(officer, by) {
        return (this.registry().includes(officer) &&
            officer.player() !== by &&
            (officer.captor() === null
                ? officer.player() === null || officer.loyalty() < this.numbers.deaf
                : officer.captor() === by) &&
            officer.askedBy(by) !== this._game.turn.value());
    }
    /**
     * The chance that `officer` would join `by`: the less loyal the likelier, a captive likelier still, and the more so
     *  the more guile the best of `by`'s officers has than they do.
     */
    chanceWith(officer, by) {
        const guile = this.registry()
            .getByPlayer(by)
            .filter((own) => own.captor() === null)
            .reduce((most, own) => Math.max(most, own.guile()), 0);
        if (officer.player() === null) {
            return 0.95;
        }
        return Math.min(0.95, Math.max(0.02, (1 - officer.loyalty() / 100) * 0.6 +
            (guile - officer.guile()) * 0.04 +
            (officer.captor() === by ? 0.15 : 0)));
    }
    /**
     * Asks `officer` to join `by`, for its price, and answers whether they did: `null` if it couldn't be asked, or paid
     *  for, and nothing has happened.
     */
    persuade(officer, by) {
        var _a, _b;
        if (!this.canPersuade(officer, by)) {
            return null;
        }
        const price = this.priceFor(officer, by);
        if (price > 0 && ((_b = (_a = this.options).pay) === null || _b === void 0 ? void 0 : _b.call(_a, by, price)) !== true) {
            return null;
        }
        officer.setAskedBy(by, this._game.turn.value());
        if (this._game.rng() < this.chanceWith(officer, by)) {
            this.turn(officer, by);
            return true;
        }
        // A captive hasn't the heart for it: their loyalty only ever wears away.
        if (officer.captor() === null) {
            officer.setLoyalty(officer.loyalty() + this.numbers.refused);
        }
        return false;
    }
    /**
     * `officer` goes over to `to`, with what they are in charge of if it can go:
     *
     * - **An army** in the field takes with it every unit of their old lord's on its tile, so that two sides never stand
     *   on one. Other officers there get away. One in a city, or at sea, goes alone.
     * - **A city** goes with its governor as a treaty would give it (`handOver`), unless it is the capital, or the last
     *   their lord has, or `to` may not have it. Other officers there get away.
     */
    turn(officer, to) {
        const from = officer.player();
        if (!this.registry().includes(officer) || from === to) {
            return;
        }
        const unit = officer.unit(), city = officer.city();
        // Theirs first, and with no post, so nothing that follows takes them for someone who has lost it.
        officer.setPost(null);
        officer.setSide(to);
        officer.setLoyalty(this.numbers.turned);
        if (from !== null && unit !== null && this._armyGoes(unit)) {
            const army = this._game.units
                .getByTile(unit.tile())
                .filter((other) => other.player() === from);
            army.forEach((other) => other.transfer(to));
            this._keepPost(officer, unit);
        }
        else if (from !== null && city !== null && this._cityGoes(city, to)) {
            (0, handOver_1.handOver)(this._game, city, to);
            this._keepPost(officer, city);
        }
        this._tell('turned', officer, from);
    }
    /** What changes an officer's loyalty this turn, for the rules to answer. */
    stateOf(officer) {
        return officer.captor() !== null
            ? 'captive'
            : officer.unit() === null && officer.city() === null
                ? 'idle'
                : 'posted';
    }
    /**
     * Sees to `player`'s officers: captives are asked to join, and those with no post are given the one they'd do best.
     *  Each goes to the largest city with no governor, or to the strongest army that is in a city and has nobody, by which
     *  of their skills is the better; then to the other, if there's none of those.
     */
    manage(player) {
        const registry = this.registry();
        registry
            .getByCaptor(player)
            .forEach((captive) => this.persuade(captive, player));
        const idle = registry
            .getByPlayer(player)
            .filter((officer) => this.stateOf(officer) === 'idle')
            .sort((a, b) => Math.max(b.command(), b.governance()) -
            Math.max(a.command(), a.governance()));
        if (idle.length === 0) {
            return;
        }
        const cities = this._game.cities
            .getByPlayer(player)
            .filter((city) => !city.destroyed() && this.inCharge(city) === null)
            .sort((a, b) => this._sizeOf(b) - this._sizeOf(a)), armies = this._game.cities
            .getByPlayer(player)
            .flatMap((city) => this._game.units.getByTile(city.tile()))
            .filter((unit) => unit.player() === player &&
            unit.attack().value() > 0 &&
            this.inCharge(unit) === null)
            .map((unit) => [
            unit,
            unit.attack().value() + unit.defence().value(),
        ])
            .sort(([, a], [, b]) => b - a)
            .map(([unit]) => unit);
        idle.forEach((officer) => {
            var _a;
            const [first, second] = officer.command() >= officer.governance()
                ? [armies, cities]
                : [cities, armies], post = (_a = first.shift()) !== null && _a !== void 0 ? _a : second.shift();
            if (post !== undefined) {
                this.post(officer, post);
            }
        });
    }
    // A game need not have cities grow.
    _sizeOf(city) {
        var _a, _b;
        return (_b = (_a = this._game.cityGrowth.getBy('city', city)[0]) === null || _a === void 0 ? void 0 : _a.size()) !== null && _b !== void 0 ? _b : 0;
    }
    _serves(officer) {
        return this.registry().includes(officer) && officer.captor() === null;
    }
    _ownCityAt(tile, player) {
        const city = this._game.cities.getByTile(tile);
        return city !== null && !city.destroyed() && city.player() === player;
    }
    _armyGoes(unit) {
        return (!unit.destroyed() &&
            unit.tile().isLand() &&
            this._game.cities.getByTile(unit.tile()) === null);
    }
    _cityGoes(city, to) {
        var _a, _b;
        return (!city.destroyed() &&
            ((_b = (_a = this.options).isCapital) === null || _b === void 0 ? void 0 : _b.call(_a, city)) !== true &&
            this._game.cities
                .getByPlayer(city.player())
                .filter((other) => !other.destroyed()).length > 1 &&
            (0, canGainCity_1.canGainCity)(city, to));
    }
    // Back in charge of what came with them, if it did.
    _keepPost(officer, post) {
        if (post.player() === officer.player() && !post.destroyed()) {
            officer.setPost(post);
        }
    }
    _tell(what, officer, other) {
        this._game.engine.emit(`officer:${what}`, officer, other !== null && other !== void 0 ? other : null);
    }
}
exports.Officers = Officers;
exports.default = Officers;
//# sourceMappingURL=officers.js.map