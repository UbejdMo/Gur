# @gur/pishpirik

The rules of Pishpirik as pure TypeScript with no dependencies, built the same way as `@gur/engine`. The rulebook is [`docs/pishpirik-rules.md`](../../docs/pishpirik-rules.md): every numbered rule has a test here named after it (`rule 5.3: ...`).

| File              | What it covers                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------ |
| `src/cards.ts`    | The 52 cards: ids, suits, ranks (1 ace, 11 jack, 12 queen, 13 king), names                 |
| `src/random.ts`   | `Rng`, `seededRng` for tests and replays, `shuffle`                                        |
| `src/errors.ts`   | `RuleError`: an illegal move, with a message a player can read                             |
| `src/deal.ts`     | Seats and the dealer, starting a round (hidden cards, face-up jacks), dealing 4 at a time  |
| `src/settings.ts` | Modes (1v1, three, four, teams), sides and partners, the options and their defaults        |
| `src/round.ts`    | Playing a card: capturing, the hidden cards, pishpiriks, dealing again, the end of a round |

Nothing changes its input. Seats are numbered counter-clockwise, as in Gur, so the next player is seat + 1. A deck is an array of card ids with the top card first.

```ts
import { DEFAULT_SETTINGS, createGame, play, showHiddenCards, nextRound, lastResult } from '@gur/pishpirik';

let game = createGame({ ...DEFAULT_SETTINGS, mode: 'teams' }, ['ana', 'besa', 'dren', 'era'], Math.random);
game = play(game, game.round.current, cardId); // captures, pishpiriks, new deals and scoring happen by themselves
game = showHiddenCards(game, seat); // the player who took the hidden cards shows them to everyone
// game.status: 'playing' -> 'roundOver' (show lastResult(game)) -> nextRound(game, Math.random) ... -> 'over'
// game.scores per side, game.winners when it is over
```

The round-level functions (`newRound`, `playCard`, `showHidden`, `scoreRound`) are exported too, for tests.

The bot only uses what a player at its seat could know. It weighs each card: captures by the points and cards they take, pishpiriks by their bonus, a jack is kept for a better pile, and a card left on the table is weighed by how likely the next player can take it (a lone card whose rank is all gone is safe).
