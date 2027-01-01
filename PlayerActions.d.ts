import Player from '@civ-clone/core-player/Player';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
/** A player can give one of their officers a post, or call one back (`Officers#post`). */
export declare class PostOfficer extends PlayerAction<null> {
  constructor(player: Player);
}
/** A player can ask somebody to join them: a captive, a rival's officer, or one who serves nobody (`Officers#persuade`). */
export declare class PersuadeOfficer extends PlayerAction<null> {
  constructor(player: Player);
}
/** A player can let a captive go (`Officers#release`). */
export declare class ReleaseOfficer extends PlayerAction<null> {
  constructor(player: Player);
}
