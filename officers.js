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
    content: 10,
    idle: -1,
    captive: -4,
    capitalFell: -10,
    deaf: 70,
    refused: 3,
    turned: 75,
    released: 10,
    hire: 50,
    priceEach: 3,
    priceEachUnit: 40,
    priceEachCitizen: 40,
    disloyalty: 0.6,
    guileEach: 0.04,
    captivity: 0.25,
    unlikeliest: 0.02,
    likeliest: 0.95,
    garrisonAfter: 3,
};
const isUnit = (post) => post instanceof Unit_1.default;
/**
 * A game's officers, and everything that can be done with them. Made once for a game, with its numbers, and given to
 *  `officerRules`. It keeps nothing itself: what there is to save is in the game's `OfficerRegistry`.
 *
 * What happens is told on the game's engine, for a UI: `officer:posted`, `officer:captured`, `officer:escaped`,
 *  `officer:killed`, `officer:relieved` (left with no post), `officer:released`, `officer:turned` and
 *  `officer:lordless`, each with the officer first. And `officer:army`, with a unit that has gained a commander or lost one,
 *  and `officer:city`, with a city and its governor.
 */
class Officers {
    constructor(game, options = {}) {
        // The turn each player last called a commander back for an army that left without one.
        this._calledBack = new WeakMap();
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
     *  so nobody crosses the country in a moment: one in the field can only be called back from a city, and one who has
     *  none can be sent to any of their lord's cities, or to a unit in one, from the turn after they were left without.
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
            ? this._isFree(officer) && this._ownCityAt(post.tile(), player)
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
        // In the field the two change places: neither can leave it but by a city.
        if (before !== null) {
            const theirs = this._ownCityAt(post.tile(), before.player())
                ? null
                : officer.unit();
            if (theirs === null) {
                this._unpost(before);
                this._tell('relieved', before);
            }
            else {
                this._put(officer, null);
                this._put(before, theirs);
                this._tell('posted', before);
            }
        }
        if (post === null) {
            this._unpost(officer);
        }
        else {
            this._put(officer, post);
        }
        this._tell(post === null ? 'relieved' : 'posted', officer);
        return true;
    }
    /** Whether `unit` is one worth an officer: one that can attack, or what the game's `leads` says. */
    canLead(unit) {
        var _a, _b, _c;
        return (_c = (_b = (_a = this.options).leads) === null || _b === void 0 ? void 0 : _b.call(_a, unit)) !== null && _c !== void 0 ? _c : unit.attack().value() > 0;
    }
    /** `player`'s cities, for a report. */
    citiesOf(player) {
        return this._game.cities
            .getByPlayer(player)
            .filter((city) => !city.destroyed());
    }
    cityAt(tile) {
        return this._game.cities.getByTile(tile);
    }
    unitsAt(tile, player) {
        return this._game.units
            .getByTile(tile)
            .filter((unit) => unit.player() === player);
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
        var _a, _b;
        return ((_b = (_a = this.leaderOf(unit)) === null || _a === void 0 ? void 0 : _a.command()) !== null && _b !== void 0 ? _b : 0) * this.numbers.commandEach;
    }
    /** Whose command that is: the best of its side's officers with their army on its tile or beside it. */
    leaderOf(unit) {
        return this.registry()
            .getByPlayer(unit.player())
            .reduce((best, officer) => {
            var _a, _b;
            const tile = (_a = officer.unit()) === null || _a === void 0 ? void 0 : _a.tile();
            return tile !== undefined &&
                (tile === unit.tile() ||
                    (tile.isLand() === unit.tile().isLand() &&
                        tile.isNeighbourOf(unit.tile()))) &&
                officer.command() > ((_b = best === null || best === void 0 ? void 0 : best.command()) !== null && _b !== void 0 ? _b : 0)
                ? officer
                : best;
        }, null);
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
    /** Their lord is beaten: they serve nobody, and are held by whoever beat them, if anyone did. */
    loseLord(officer, by) {
        const before = officer.captor();
        this._put(officer, null);
        this._side(officer, null, before !== null && before !== void 0 ? before : by);
        officer.settle(0);
        this._tell('lordless', officer, officer.captor(), before);
    }
    capture(officer, by) {
        this._side(officer, officer.player(), by);
        this._tell('captured', officer, by);
    }
    escape(officer) {
        this._unpost(officer);
        this._tell('escaped', officer);
    }
    kill(officer, by = null) {
        this._put(officer, null);
        this.registry().unregister(officer);
        this._tell('killed', officer, by);
    }
    /** Lets a captive go back to their lord, who finds them the more loyal for it. One with no lord is simply free. */
    release(officer) {
        const captor = officer.captor();
        if (captor === null) {
            return;
        }
        this._side(officer, officer.player());
        officer.setLeftPost(this._game.turn.value());
        officer.setLoyalty(officer.loyalty() + this.numbers.released);
        this._tell('released', officer, captor);
    }
    /** What it costs `by` to ask `officer` to join them: nothing for a captive, and more for one who'd not come alone. */
    priceFor(officer, by) {
        const { hire, priceEach, priceEachCitizen, priceEachUnit } = this.numbers;
        if (officer.captor() === by) {
            return 0;
        }
        const city = officer.city(), goes = city !== null && this._cityGoes(city, by);
        return (hire +
            officer.loyalty() * priceEach +
            (this._armyOf(officer).length +
                (goes
                    ? this._game.units
                        .getByTile(city.tile())
                        .filter((unit) => unit.player() === city.player()).length
                    : 0)) *
                priceEachUnit +
            (goes ? this._sizeOf(city) * priceEachCitizen : 0));
    }
    /**
     * Whether `by` may ask `officer` to join them this turn: a captive of theirs, someone who serves nobody, or a rival's
     *  officer who isn't too loyal to listen. Once a turn each, and not someone else's captive.
     */
    canPersuade(officer, by) {
        return (this.registry().includes(officer) &&
            officer.player() !== by &&
            (officer.captor() === null
                ? this.listens(officer)
                : officer.captor() === by) &&
            officer.askedBy(by) !== this._game.turn.value());
    }
    /** Whether someone nobody holds would hear a rival of their lord's out: they serve nobody, or aren't too loyal to. */
    listens(officer) {
        return officer.player() === null || officer.loyalty() < this.numbers.deaf;
    }
    /**
     * The chance that `officer` would join `by`: the less loyal the likelier, a captive likelier still, and the more so
     *  the more guile the best of `by`'s officers has than they do.
     */
    chanceWith(officer, by) {
        const { captivity, disloyalty, guileEach, likeliest, unlikeliest } = this.numbers;
        const guile = this.registry()
            .getByPlayer(by)
            .filter((own) => own.captor() === null)
            .reduce((most, own) => Math.max(most, own.guile()), 0);
        if (officer.player() === null) {
            return likeliest;
        }
        return Math.min(likeliest, Math.max(unlikeliest, (1 - officer.loyalty() / 100) *
            (disloyalty +
                (guile - officer.guile()) * guileEach +
                (officer.captor() === by ? captivity : 0))));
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
        const unit = officer.unit(), city = officer.city(), army = this._armyOf(officer);
        // Theirs first, and with no post, so nothing that follows takes them for someone who has lost it.
        this._unpost(officer);
        this._side(officer, to);
        officer.settle(this.numbers.turned);
        if (unit !== null && army.length > 0) {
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
     * Sees to `player`'s officers: captives are asked to join, and a rival's officer if there is gold to `spare`, and
     *  those with no post are given the one they'd do best.
     *  Each goes to the largest city with no governor, or to the strongest army that is in a city and has nobody, by which
     *  of their skills is the better; then to the other, if there's none of those. A commander who has just lost a post
     *  waits a while first, for an army to set out with (`setOut`).
     */
    manage(player) {
        const registry = this.registry();
        registry
            .getByCaptor(player)
            .forEach((captive) => this.persuade(captive, player));
        this._court(player);
        const idle = registry
            .getByPlayer(player)
            .filter((officer) => {
            const left = officer.leftPost();
            return (this.stateOf(officer) === 'idle' &&
                (left === null ||
                    this._game.turn.value() - left >=
                        (officer.command() >= officer.governance()
                            ? this.numbers.garrisonAfter
                            : 1)));
        })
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
            this.canLead(unit) &&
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
    /**
     * `unit` has left the city at `from`: for a computer player, if it is one that attacks and nobody leads those with it,
     *  the best commander goes too. They come from the garrison it leaves, or from those with no post. With none of
     *  those, the best in another garrison is called back, for the next army to set out: one a turn.
     */
    setOut(unit, from) {
        const player = unit.player();
        if (unit.destroyed() ||
            !this._ownCityAt(from, player) ||
            !unit.tile().isLand() ||
            this._game.cities.getByTile(unit.tile()) !== null ||
            !this.canLead(unit) ||
            unit.attack().value() <= unit.defence().value() ||
            // One who stays in the city it has left is no leader of it.
            this.registry()
                .getByPlayer(player)
                .some((officer) => {
                var _a;
                const tile = (_a = officer.unit()) === null || _a === void 0 ? void 0 : _a.tile();
                return (tile !== undefined &&
                    (tile === unit.tile() || tile.isNeighbourOf(unit.tile())) &&
                    this._game.cities.getByTile(tile) === null);
            })) {
            return;
        }
        const commanders = this.registry()
            .getByPlayer(player)
            .filter((officer) => officer.captor() === null &&
            officer.city() === null &&
            officer.command() >= officer.governance())
            .sort((a, b) => b.command() - a.command()), ready = commanders.find((officer) => {
            const at = this.tileOf(officer);
            return at === null ? this._isFree(officer) : at === from;
        });
        if (ready !== undefined) {
            this._put(ready, unit);
            this._tell('posted', ready);
            return;
        }
        // One a turn: a dozen units leaving together are one army, and would strip every garrison.
        if (this._calledBack.get(player) === this._game.turn.value()) {
            return;
        }
        const elsewhere = commanders.find((officer) => this.canPost(officer, null));
        if (elsewhere !== undefined) {
            this._calledBack.set(player, this._game.turn.value());
            this.post(elsewhere, null);
        }
    }
    // Asks the rival's officer likeliest to come, if there is one worth the gold.
    _court(player) {
        var _a, _b, _c;
        const spare = (_c = (_b = (_a = this.options).spare) === null || _b === void 0 ? void 0 : _b.call(_a, player)) !== null && _c !== void 0 ? _c : 0;
        if (spare <= 0) {
            return;
        }
        const [best] = this.registry()
            .entries()
            .filter((officer) => officer.captor() === null &&
            this.canPersuade(officer, player) &&
            this.priceFor(officer, player) <= spare)
            .map((officer) => [
            officer,
            this.chanceWith(officer, player),
        ])
            .filter(([, chance]) => chance >= 0.25)
            .sort(([, a], [, b]) => b - a);
        if (best !== undefined) {
            this.persuade(best[0], player);
        }
    }
    // Whether one with no post has had the time to be anywhere.
    _isFree(officer) {
        return officer.leftPost() !== this._game.turn.value();
    }
    // Every change of post goes by here, so that whoever shows an army or a city hears who has come to it, or gone.
    _put(officer, post) {
        var _a, _b;
        const before = (_a = officer.unit()) !== null && _a !== void 0 ? _a : officer.city();
        officer.setPost(post);
        this._tellPosts(before, (_b = officer.unit()) !== null && _b !== void 0 ? _b : officer.city());
    }
    _side(officer, player, captor = null) {
        var _a, _b;
        const before = (_a = officer.unit()) !== null && _a !== void 0 ? _a : officer.city();
        officer.setSide(player, captor);
        this._tellPosts(before, (_b = officer.unit()) !== null && _b !== void 0 ? _b : officer.city());
    }
    _tellPosts(before, now) {
        if (before !== now) {
            [before, now].forEach((post) => {
                if (post !== null) {
                    this._game.engine.emit(`officer:${isUnit(post) ? 'army' : 'city'}`, post);
                }
            });
        }
    }
    _unpost(officer) {
        this._put(officer, null);
        officer.setLeftPost(this._game.turn.value());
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
    // Everyone who'd change sides with the commander of an army: nobody, from a city or at sea.
    _armyOf(officer) {
        const unit = officer.unit();
        return unit === null ||
            unit.destroyed() ||
            !unit.tile().isLand() ||
            this._game.cities.getByTile(unit.tile()) !== null
            ? []
            : this._game.units
                .getByTile(unit.tile())
                .filter((other) => other.player() === unit.player());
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
            this._put(officer, post);
        }
    }
    _tell(what, officer, other = null, ...more) {
        this._game.engine.emit(`officer:${what}`, officer, other, ...more);
    }
}
exports.Officers = Officers;
exports.default = Officers;
//# sourceMappingURL=officers.js.map