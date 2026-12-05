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
import { DEFAULT_SETTINGS, randomDealer, randomNewRound, playCard, showHidden } from '@gur/pishpirik';

const settings = { ...DEFAULT_SETTINGS, mode: 'teams' };
let round = randomNewRound(settings, randomDealer(4, Math.random), Math.random);
round = playCard(round, round.current, cardId); // captures, pishpiriks and new deals happen by themselves
round = showHidden(round, seat); // the player who took the hidden cards shows them to everyone
// round.status === 'over' once every card is played; round.captured holds each side's cards
```

Still to come: scoring a round, the game to the target score, `playerView`, `timeoutMove` and the bots.
