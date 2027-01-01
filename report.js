"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reportedPostsFor = exports.postsFor = exports.officerReport = void 0;
const Unit_1 = require("@civ-clone/core-unit/Unit");
const DataObject_1 = require("@civ-clone/core-data-object/DataObject");
const civilizationOf = (player) => player === null ? null : (0, DataObject_1.typeNameOf)(player.civilization().sourceClass());
const reportedPost = (officers, post) => {
    var _a, _b;
    const tile = post.tile(), unit = post instanceof Unit_1.default ? post : null;
    return {
        id: post.id(),
        kind: unit === null ? 'city' : 'unit',
        x: tile.x(),
        y: tile.y(),
        city: (_b = (_a = officers.cityAt(tile)) === null || _a === void 0 ? void 0 : _a.name()) !== null && _b !== void 0 ? _b : null,
        unit: unit === null ? null : (0, DataObject_1.typeNameOf)(unit.sourceClass()),
        units: officers.unitsAt(tile, post.player()).length,
    };
};
const reported = (officers, officer, isOwn) => {
    var _a;
    const post = isOwn ? (_a = officer.unit()) !== null && _a !== void 0 ? _a : officer.city() : null;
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
const prospect = (officers, officer, player) => ({
    ...reported(officers, officer, false),
    price: officers.priceFor(officer, player),
    chance: officers.chanceWith(officer, player),
    canAsk: officers.canPersuade(officer, player),
});
/**
 * What `player` is told of officers: their own, those they hold, and who else would listen to them. `knows` says whose
 *  officers they can have heard of: everyone's, if not given.
 */
const officerReport = (officers, player, knows = () => true) => {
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
            .filter((officer) => {
            const lord = officer.player();
            return (lord !== player &&
                officer.captor() === null &&
                officers.listens(officer) &&
                (lord === null || knows(lord)));
        })
            .map((officer) => prospect(officers, officer, player)),
    };
};
exports.officerReport = officerReport;
/** Everywhere `officer` could be sent just now, cities first: none for one who can't be sent anywhere. */
const postsFor = (officers, officer) => {
    const player = officer.player();
    if (player === null) {
        return [];
    }
    const at = officers.tileOf(officer), tiles = at === null ? officers.citiesOf(player).map((city) => city.tile()) : [at];
    return [
        ...tiles.flatMap((tile) => { var _a; return (_a = officers.cityAt(tile)) !== null && _a !== void 0 ? _a : []; }),
        ...tiles.flatMap((tile) => officers
            .unitsAt(tile, player)
            .filter((unit) => officers.canLead(unit))),
    ].filter((post) => officers.inCharge(post) !== officer && officers.canPost(officer, post));
};
exports.postsFor = postsFor;
const reportedPostsFor = (officers, officer) => (0, exports.postsFor)(officers, officer).map((post) => {
    var _a, _b;
    return ({
        ...reportedPost(officers, post),
        inCharge: (_b = (_a = officers.inCharge(post)) === null || _a === void 0 ? void 0 : _a.officer()) !== null && _b !== void 0 ? _b : null,
    });
});
exports.reportedPostsFor = reportedPostsFor;
exports.default = exports.officerReport;
//# sourceMappingURL=report.js.map