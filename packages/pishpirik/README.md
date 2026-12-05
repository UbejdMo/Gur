# @gur/pishpirik

The rules of Pishpirik as pure TypeScript with no dependencies, built the same way as `@gur/engine`. The rulebook is [`docs/pishpirik-rules.md`](../../docs/pishpirik-rules.md): every numbered rule has a test here named after it (`rule 5.3: ...`).

| File            | What it covers                                                                            |
| --------------- | ----------------------------------------------------------------------------------------- |
| `src/cards.ts`  | The 52 cards: ids, suits, ranks (1 ace, 11 jack, 12 queen, 13 king), names                |
| `src/random.ts` | `Rng`, `seededRng` for tests and replays, `shuffle`                                       |
| `src/errors.ts` | `RuleError`: an illegal move, with a message a player can read                            |
| `src/deal.ts`   | Seats and the dealer, starting a round (hidden cards, face-up jacks), dealing 4 at a time |

Nothing changes its input. Seats are numbered counter-clockwise, as in Gur, so the next player is seat + 1. A deck is an array of card ids with the top card first.

```ts
import { randomDealer, randomRound, dealAgain } from '@gur/pishpirik';

const dealer = randomDealer(4, Math.random);
let cards = randomRound(4, dealer, Math.random); // 3 hidden, 1 face up, 4 cards each
// ...when every hand is empty:
cards = dealAgain(cards, dealer);
```

Still to come: playing a card and capturing, pishpiriks, the end of a round and scoring, the game, `playerView`, `timeoutMove` and the bots.
