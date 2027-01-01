import Officer from './Officer';
import Rule from '@civ-clone/core-rule/Rule';
/**
 * How much an officer's loyalty changes as their lord's turn starts. Every answer is added together, so a game adds its
 *  own beside those `officerRules` makes, or replaces one of those by its id.
 */
export declare class LoyaltyChange extends Rule<[Officer], number> {
}
