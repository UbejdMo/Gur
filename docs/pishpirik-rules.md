# Pishpirik: rulebook

This is the source of truth for how Pishpirik is played in this app, the way it is played in Kosovo. If the code and this rulebook disagree, ask before changing either. Every numbered rule has at least one test in `packages/pishpirik` named after it (for example `rule 5.3: a second face-up jack goes into the first player's hand`).

Rules marked **(option)** are chosen before the game (see section 14). Everything else is fixed.

## Words used here

- **Pile**: the cards in the middle of the table. Players play onto it and capture it.
- **Deal**: everyone gets 4 cards.
- **Round**: the whole deck is played out, then points are counted.
- **Game**: rounds are played until someone reaches the target score.
- **Side**: a player, or a team in 2v2. Cards and points belong to a side.
- **First player**: the player who sits after the dealer in the direction of play.

## 1. Players

1.1. The game has four modes:

| Mode          | Players | Sides                         |
| ------------- | ------- | ----------------------------- |
| 1v1           | 2       | each for themselves           |
| Three players | 3       | each for themselves           |
| Four players  | 4       | each for themselves (1v1v1v1) |
| Teams         | 4       | two teams of two (2v2)        |

1.2. In 2v2, partners sit opposite each other and play as one side: their captured cards, pishpiriks and points are added together.

## 2. The cards

2.1. A standard 52-card deck: four suits, A, 2 to 10, J, Q, K. No jokers.

2.2. Only the rank matters for capturing. Suits matter only for scoring (10♦ and 2♣, section 10).

## 3. Seats, direction and the dealer

3.1. Play goes counter-clockwise, the same direction as Gur. The deal goes in the same direction.

3.2. The dealer of the first round is chosen at random.

3.3. After every round (once the points are counted), the next player in the direction of play becomes the dealer.

## 4. Starting a round

4.1. The deck is shuffled.

4.2. The dealer puts 3 cards face down on the table, then 1 card face up on top of them. Together they start the pile. The face-down cards stay hidden; the face-up card is the top card.

4.3. Then every player gets 4 cards, starting with the first player and ending with the dealer (section 6).

## 5. A jack turned face up at the start

5.1. If the face-up card is not a jack, play starts normally.

5.2. If the face-up card is a jack, it goes to the bottom of the deck, and the dealer turns the next card face up. Because the bottom card is the last card dealt, the dealer gets this jack in the last deal of the round.

5.3. If that next card is also a jack, it goes straight into the first player's hand, and the dealer turns the next card face up. The first player then gets only 3 cards in the first deal, so they still hold 4.

5.4. If that next card is a jack too (a third jack in a row), it stays face up as the top card, and play starts. Any player who plays a jack takes the pile as usual (rule 8.2).

**Example.** A deals; the order is B, C, D, A. The face-up card is J♠: it goes under the deck. The next card is J♥: it goes into B's hand. The next card is 7♣: it stays face up and play starts. B gets 3 more cards, C, D and A get 4 each. A will get J♠ in the last deal.

## 6. Dealing

6.1. Each deal gives every player 4 cards, starting with the first player and ending with the dealer.

6.2. When every player's hand is empty, the next deal follows, until the deck runs out.

6.3. The deck always splits evenly: after the 4 table cards, 48 cards are left, so a round has 6 deals with 2 players, 4 deals with 3 players and 3 deals with 4 players. Rule 5.3 does not change this.

## 7. A turn

7.1. The first player plays first; then play goes around the table.

7.2. On their turn, a player plays exactly one card from their hand, face up, onto the pile.

7.3. A player may play any card in their hand. They never have to capture, even when they can.

## 8. Capturing

8.1. A card of the same rank as the top card captures the whole pile.

8.2. A jack captures the whole pile, whatever the top card is.

8.3. Otherwise the card stays on the pile and becomes the new top card.

8.4. A jack played on an empty table does not capture anything: it stays there as the only card on the pile.

8.5. The captured cards, together with the card that captured them, go face down to the capturing side. They are out of play for the rest of the round.

8.6. Only the top card counts for capturing (rule 8.1). Cards further down the pile can never be matched.

## 9. The hidden cards

9.1. The first capture of the round also takes the 3 face-down cards.

9.2. Only the capturing side sees them: the player who captured, and their partner in 2v2. The other players only see that 3 cards went to that side.

9.3. The player who captured may show them to everyone ("Show opponents"). This is a friendly gesture and has no effect on the score.

## 10. Pishpirik

10.1. A **pishpirik** is capturing a pile of exactly one card with a card of the same rank. It is worth **10 points**.

10.2. A **jack pishpirik** is capturing a lone jack with another jack. It is worth **15 points**.

10.3. A jack taking a lone card that is not a jack is an ordinary capture, not a pishpirik.

10.4. The first capture of the round is never a pishpirik, because the 3 hidden cards are under the top card.

10.5. **(option)** The last card played in the round can make a pishpirik when the option "Last card counts as pishpirik" is on (the default). When it is off, that capture is an ordinary capture.

10.6. The card a pishpirik was made on (the lone card that was taken) is laid face up and crosswise under the captured cards of the side that made it, so every player can see which pishpiriks each side has. They stay there until the round ends; a pishpirik knocked down by rrëzimi (12.5) is turned face down.

**Examples.**

- The pile is a lone 7♥, and you play 7♠: pishpirik, 10 points.
- The pile is a lone J♦ (someone played it on an empty table), and you play J♣: jack pishpirik, 15 points.
- The pile is a lone 9♠, and you play a jack: ordinary capture, no bonus.
- At the start, the pile is 3 hidden cards with 5♦ on top, and you play 5♣: the first capture, not a pishpirik.

## 11. End of a round

11.1. A round ends when the deck is empty and every player has played their last card.

11.2. Cards still on the pile go to the side that made the last capture of the round.

11.2.1. A round always has at least one capture: at least one jack is always dealt to a player (only 3 cards are hidden, and face-up jacks go to players or stay on top), and until the first capture the pile is never empty, so the first jack played captures. If a round ever ended without any capture anyway, it would not count: no points are given, the deck is shuffled, and a new round starts with the next dealer.

11.3. Then points are counted (section 12), and the next round starts with the next dealer (rule 3.3), unless the game is over (section 13).

## 12. Scoring a round

12.1. Card points, from the cards each side captured:

| Card                       | Points | In the deck | Total  |
| -------------------------- | ------ | ----------- | ------ |
| Each ace                   | 1      | 4           | 4      |
| Each king                  | 1      | 4           | 4      |
| Each queen                 | 1      | 4           | 4      |
| Each jack                  | 1      | 4           | 4      |
| Each 10 except 10♦         | 1      | 3           | 3      |
| 10♦                        | 2      | 1           | 2      |
| 2♣                         | 1      | 1           | 1      |
| **Card points in a round** |        |             | **22** |

12.2. **Majority**: the side that captured the most cards gets **3 points**. If two or more sides tie for the most cards, nobody gets them. (With two sides this means 27 cards or more; at 26 to 26 nobody gets the 3.)

12.3. **Pishpiriks**: 10 points each, 15 for each jack pishpirik (section 10), for each one still standing (not knocked down by rrëzimi, 12.5).

12.4. A side's points for the round are its card points, plus the majority, plus its pishpiriks. Without pishpiriks, a round gives out 25 points in total.

12.5. **(option) Rrëzimi** (pishpiriks knock each other down), on by default, only in 1v1 and 2v2:

- It happens on the spot: when a side makes a pishpirik while the other side has one of the same kind standing, the two knock each other down right there. Neither counts any more, and both cards are turned face down (10.6).
- So normal pishpiriks cancel each other one for one: if one side makes 3 and the other 1, the first keeps 2 and the other 0, whatever the order they were made in.
- Jack pishpiriks only knock down jack pishpiriks, in the same way. A jack pishpirik never knocks down a normal one, and the other way round.
- A pishpirik made when the other side has none standing stays up, until the other side makes one.
- In the modes with 3 or 4 players each for themselves, the option is not offered, and every pishpirik counts.

**Example (1v1, rrëzimi off).** You capture 29 cards with 13 card points and make 1 pishpirik: 13 + 3 + 10 = 26. Your opponent captures 23 cards with 9 card points and makes 1 jack pishpirik: 9 + 15 = 24.

**Example (1v1, rrëzimi on).** You make a pishpirik. Later your opponent makes one: both are knocked down at once. Then you make 2 more pishpiriks and 1 jack pishpirik. At the end you have 2 pishpiriks and the jack pishpirik standing (20 + 15 = 35); your opponent has none.

## 13. End of the game

13.1. **(option)** The game is played to a target score: 101, 121 (the default) or 151.

13.2. Points add up from round to round. The game is checked only after a round is scored.

13.3. When at least one side has reached the target, the side with the most points wins.

13.4. If two or more sides reach the target and tie for the most points, they share the win.

## 14. Options

Chosen before the game, in the setup for a game against bots (remembered on the device) and by the leader of a friends' lobby. In Play online, players are only matched with players who chose the same mode and options.

| Option                              | Choices                                             | Default              |
| ----------------------------------- | --------------------------------------------------- | -------------------- |
| Mode                                | 1v1, three players, four players, teams (section 1) | 1v1                  |
| Target score                        | 101, 121, 151                                       | 121                  |
| Last card counts as pishpirik       | on, off                                             | on                   |
| Rrëzimi                             | on, off (only in 1v1 and teams)                     | on                   |
| Bot speed (games against bots only) | 1 to 10 seconds per bot turn                        | 5 seconds, as in Gur |

## 15. The turn clock

15.1. Online and in friends' lobbies, each turn lasts **15 seconds**. Gur's turns last 20 seconds; Pishpirik needs less time, with only 4 cards in hand.

15.2. When a player's time runs out, the bot plays their turn for them, choosing the best move it can find (the same choice a bot would make in their seat). It is never a random card.

15.3. A player who goes from a game that is still on keeps their seat for **30 seconds**, as in Gur, however they went: the app closed, the connection lost, or the Leave button. Their turns keep their normal clock meanwhile, and if they come back the game carries on as if they never went. After that they are gone: at a table of three or four the game plays on, and the bot plays their turns after a short wait. A player who pressed Leave is then gone for good; a player whose app went away can still come back while the game is on. Whoever sits down at another table gives the old seat up at once. Before a game, and once it is over, leaving is leaving: no seat waits.

15.4. In a two-player game, when one player is gone (as in 15.3), the game waits and the other player chooses: **end the game**, which they win (they wear the plis), or **play on against a bot** in the empty seat (chosen by itself after a minute without an answer). If a player whose app went away comes back before the choice is made, the game carries on as before; once the game has ended, they cannot come back to it. Nobody is asked about a game that is already over: it has been won and counted.

## 16. What a player can see

16.1. Their own hand.

16.2. The whole pile: the top card fully visible, the cards under it overlapped so only their corner shows, enough to read every card's rank and suit. The 3 hidden cards are never shown until someone captures them (section 9).

16.3. For every other player: their name, how many cards they hold (as card backs), and their total score.

16.4. How many cards are left in the deck.

16.5. For every side: how many cards it has captured and how many pishpiriks and jack pishpiriks it has made, live during the round, with the card of each pishpirik face up under its captured cards (rule 10.6).

16.6. Card points and the majority are only shown at the end of the round, in the results.

16.7. A player never sees another player's hand, the order of the deck, or the hidden cards they did not capture (unless the capturer shows them, rule 9.3).
