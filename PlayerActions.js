"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReleaseOfficer = exports.PersuadeOfficer = exports.PostOfficer = void 0;
const PlayerAction_1 = require("@civ-clone/core-player/PlayerAction");
// What a person may do about officers, each offered as one action for all of them: whom it is about, and which post, whoever
//  takes it says. None is mandatory, so nobody is held up by them. Computer players see to theirs with `Officers#manage`.
/** A player can give one of their officers a post, or call one back (`Officers#post`). */
class PostOfficer extends PlayerAction_1.default {
    constructor(player) {
        super(player, null);
    }
}
exports.PostOfficer = PostOfficer;
/** A player can ask somebody to join them: a captive, a rival's officer, or one who serves nobody (`Officers#persuade`). */
class PersuadeOfficer extends PlayerAction_1.default {
    constructor(player) {
        super(player, null);
    }
}
exports.PersuadeOfficer = PersuadeOfficer;
/** A player can let a captive go (`Officers#release`). */
class ReleaseOfficer extends PlayerAction_1.default {
    constructor(player) {
        super(player, null);
    }
}
exports.ReleaseOfficer = ReleaseOfficer;
//# sourceMappingURL=PlayerActions.js.map