import Player from '@civ-clone/core-player/Player';
import PlayerAction from '@civ-clone/core-player/PlayerAction';

// What a person may do about officers, each offered as one action for all of them: whom it is about, and which post, whoever
//  takes it says. None is mandatory, so nobody is held up by them. Computer players see to theirs with `Officers#manage`.

/** A player can give one of their officers a post, or call one back (`Officers#post`). */
export class PostOfficer extends PlayerAction<null> {
  constructor(player: Player) {
    super(player, null);
  }
}

/** A player can ask somebody to join them: a captive, a rival's officer, or one who serves nobody (`Officers#persuade`). */
export class PersuadeOfficer extends PlayerAction<null> {
  constructor(player: Player) {
    super(player, null);
  }
}

/** A player can let a captive go (`Officers#release`). */
export class ReleaseOfficer extends PlayerAction<null> {
  constructor(player: Player) {
    super(player, null);
  }
}
