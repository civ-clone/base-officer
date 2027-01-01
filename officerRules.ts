import { Attack, Defence } from '@civ-clone/core-unit/Yields';
import CityCaptured from '@civ-clone/core-city/Rules/Captured';
import CityDestroyed from '@civ-clone/core-city/Rules/Destroyed';
import CityTransferred from '@civ-clone/core-city/Rules/Transferred';
import Action from '@civ-clone/core-unit/Action';
import PlayerActionRule from '@civ-clone/core-player/Rules/Action';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import { PersuadeOfficer, PostOfficer, ReleaseOfficer } from './PlayerActions';
import City from '@civ-clone/core-city/City';
import { CityAttackers } from './CityAttackers';
import Criterion from '@civ-clone/core-rule/Criterion';
import Defeated from '@civ-clone/core-player/Rules/Defeated';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import High from '@civ-clone/core-rule/Priorities/High';
import Low from '@civ-clone/core-rule/Priorities/Low';
import { LoyaltyChange } from './Rules';
import Moved from '@civ-clone/core-unit/Rules/Moved';
import Officer from './Officer';
import Officers from './officers';
import Player from '@civ-clone/core-player/Player';
import Rule from '@civ-clone/core-rule/Rule';
import Strength from '@civ-clone/core-unit/Rules/Strength';
import TurnStart from '@civ-clone/core-player/Rules/TurnStart';
import Unit from '@civ-clone/core-unit/Unit';
import UnitDestroyed from '@civ-clone/core-unit/Rules/Destroyed';
import UnitTransferred from '@civ-clone/core-unit/Rules/Transferred';
import Yield from '@civ-clone/core-yield/Yield';
import YieldModifier from '@civ-clone/core-city/Rules/YieldModifier';

/** What a governor's share of a city's yields is put down to. */
export const GOVERNOR = 'Governor';

/** What an officer's share of a unit's strength is put down to. */
export const COMMANDER = 'Commander';

/** The ids of the rules `officerRules` makes. */
export const officerRuleIds = (id: string) => ({
  actions: `${id}:player/action/officers`,
  armyLost: `${id}:unit/destroyed/officer`,
  armyTurned: `${id}:unit/transferred/officer`,
  captive: `${id}:officer/loyalty/captive`,
  battle: `${id}:unit/defeated/officer-city`,
  battleOver: `${id}:unit/defeated/officer-city-over`,
  cityDestroyed: `${id}:city/destroyed/officer`,
  cityGiven: `${id}:city/transferred/officer`,
  cityTaken: `${id}:city/captured/officer`,
  cityTakenOver: `${id}:city/captured/officer-over`,
  command: `${id}:unit/strength/officer`,
  governor: `${id}:city/yield-modifier/governor`,
  idle: `${id}:officer/loyalty/idle`,
  leads: `${id}:unit/moved/officer`,
  lordLost: `${id}:player/defeated/officers`,
  posted: `${id}:officer/loyalty/posted`,
  turn: `${id}:player/turn-start/officers`,
});

/**
 * The rules that make officers matter: what they add to armies and cities, what becomes of them when those are lost,
 *  and how their loyalty changes each turn. `id` begins the id of each.
 */
export const officerRules = (
  game: Game,
  officers: Officers,
  id: string
): Rule[] => {
  const ids = officerRuleIds(id),
    { governs = [], isCapital, automatic } = officers.options,
    { numbers } = officers,
    attackers = new CityAttackers(game.cities),
    // The cities being captured just now: one that is destroyed by it has been seen to already.
    beingTaken = new Set<City>(),
    // `from` has lost `city`, to `by` if to anyone.
    lost = (city: City, by: Player | null, from: Player): void => {
      const governor = officers.inCharge(city),
        people = officers.registry().getByPlayer(from);

      if (governor !== null) {
        officers.fall(governor, by);
      }

      // Theirs may go on without a city, and be beaten by nobody, as when their last unit is disbanded: it is still
      //  whoever took the last city who has their officers.
      if (
        !game.cities
          .getByPlayer(from)
          .some((other: City): boolean => other !== city && !other.destroyed())
      ) {
        people.forEach((officer: Officer): void => officer.setClaimedBy(by));
      }

      if (isCapital?.(city) === true) {
        people.forEach((officer: Officer): void =>
          officer.setLoyalty(officer.loyalty() + numbers.capitalFell)
        );
      }
    },
    loyalty = (state: 'captive' | 'idle' | 'posted'): Rule =>
      new LoyaltyChange(
        ids[state],
        new Criterion(
          (officer: Officer): boolean => officers.stateOf(officer) === state
        ),
        new Effect((officer: Officer): number =>
          state === 'posted' &&
          officer.loyalty() >= officer.settled() + numbers.content
            ? 0
            : numbers[state]
        )
      );

  return [
    // After the ground and being dug in, as a share of what those come to.
    new Strength(
      ids.command,
      new Low(),
      new Effect(
        (
          attacker: Unit,
          defender: Unit,
          attack: Attack,
          defence: Defence
        ): void => {
          const attacking = officers.commandOver(attacker),
            defending = officers.commandOver(defender);

          if (attacking > 0) {
            attack.add(attack.value() * attacking, COMMANDER);
          }

          if (defending > 0) {
            defence.add(defence.value() * defending, COMMANDER);
          }
        }
      )
    ),
    ...(governs.length > 0
      ? [
          new YieldModifier(
            ids.governor,
            new Criterion(
              (city: City): boolean => officers.governanceOver(city) > 0
            ),
            new Effect((city: City, _: Yield[], base: Yield[]): Yield[] => {
              const share = officers.governanceOver(city);

              return governs
                .map((YieldType: typeof Yield): [typeof Yield, number] => [
                  YieldType,
                  base
                    .filter((made) => made.constructor === YieldType)
                    .reduce((total, made) => total + made.value(), 0),
                ])
                .filter(([, total]): boolean => total > 0)
                .map(
                  ([YieldType, total]): Yield =>
                    new YieldType(Math.round(total * share), GOVERNOR)
                );
            })
          ),
        ]
      : []),
    // Before the rules that take the unit away, while it still stands somewhere.
    new UnitDestroyed(
      ids.armyLost,
      new High(),
      new Effect((unit: Unit, by: Player | null): void => {
        const officer = officers.inCharge(unit);

        if (officer !== null) {
          officers.fall(officer, by);
        }
      })
    ),
    // Bribed away, and its officer with no part in it.
    new UnitTransferred(
      ids.armyTurned,
      new Effect((unit: Unit, player: Player): void => {
        const officer = officers.inCharge(unit);

        if (officer !== null && officer.player() !== player) {
          officers.escape(officer);
        }
      })
    ),
    new Moved(
      ids.leads,
      new Criterion(
        (unit: Unit, action: Action): boolean =>
          // A journey's end is told of with where it began: each step of it has been told of already.
          action.from().isNeighbourOf(unit.tile()) &&
          automatic?.(unit.player()) === true
      ),
      new Effect((unit: Unit, action: Action): void =>
        officers.setOut(unit, action.from())
      )
    ),
    // Before the rules that take its buildings, which are how a game knows a capital.
    new CityCaptured(
      ids.cityTaken,
      new High(),
      new Effect((city: City, by: Player, from: Player): void => {
        beingTaken.add(city);
        lost(city, by, from);
      })
    ),
    new CityCaptured(
      ids.cityTakenOver,
      new Low(),
      new Effect((city: City): void => void beingTaken.delete(city))
    ),
    new CityTransferred(
      ids.cityGiven,
      new Effect((city: City, player: Player): void => {
        const governor = officers.inCharge(city);

        if (governor !== null && governor.player() !== player) {
          officers.escape(governor);
        }
      })
    ),
    new CityDestroyed(
      ids.cityDestroyed,
      new High(),
      new Effect((city: City, by: Player | null): void => {
        if (!beingTaken.has(city)) {
          lost(city, by ?? attackers.of(city), city.player());
        }
      })
    ),
    ...attackers.rules(ids.battle, ids.battleOver),
    // Their officers serve nobody: held by whoever beat them, if anyone did. Those they held go home.
    new Defeated(
      ids.lordLost,
      new Effect((player: Player, by: Player | null): void => {
        const registry = officers.registry();

        registry
          .getByCaptor(player)
          .forEach((officer: Officer): void => officers.release(officer));

        registry
          .getByPlayer(player)
          .forEach((officer: Officer): void =>
            officers.loseLord(officer, by ?? officer.claimedBy())
          );

        // Nobody is held by a player who is out of the game.
        registry
          .entries()
          .filter((officer: Officer): boolean => officer.claimedBy() === player)
          .forEach((officer: Officer): void => officer.setClaimedBy(null));
      })
    ),
    // What a person may do: a computer player's are seen to as its turn starts.
    new PlayerActionRule(
      ids.actions,
      new Criterion((player: Player): boolean => automatic?.(player) !== true),
      new Effect((player: Player): PlayerAction[] => {
        const registry = officers.registry();

        return [
          ...(registry
            .getByPlayer(player)
            .some((officer: Officer): boolean => officer.captor() === null)
            ? [new PostOfficer(player)]
            : []),
          ...(registry
            .entries()
            .some((officer: Officer): boolean =>
              officers.canPersuade(officer, player)
            )
            ? [new PersuadeOfficer(player)]
            : []),
          ...(registry.getByCaptor(player).length > 0
            ? [new ReleaseOfficer(player)]
            : []),
        ];
      })
    ),
    loyalty('posted'),
    loyalty('idle'),
    loyalty('captive'),
    new TurnStart(
      ids.turn,
      new Effect((player: Player): void => {
        officers
          .registry()
          .getByPlayer(player)
          .forEach((officer: Officer): void =>
            officer.setLoyalty(
              game.rules
                .process(LoyaltyChange, officer)
                .reduce(
                  (total: number, change: number): number => total + change,
                  officer.loyalty()
                )
            )
          );

        if (automatic?.(player) === true) {
          officers.manage(player);
        }
      })
    ),
  ];
};

export default officerRules;
