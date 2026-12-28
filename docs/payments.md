# Buying with real money: the rules

Nothing is sold for real money yet: premium designs say "Coming soon". This page is written before the first line of it is built, so that nobody ever pays twice, pays for nothing, or gets something without paying, whatever happens to their phone in the middle of it.

## Where it can be sold

- **On the web only.** Inside the apps from the App Store and Google Play, digital items must be bought through Apple's and Google's own payments. The apps show premium designs, and use what was bought on the web, but have no Buy button for euros and no link to one.
- **On an address of our own.** The payment company approves one web address, and GitHub Pages does not allow running an online business on it. So the game moves to its own domain first.
- **On the payment company's page.** Card numbers are typed there and nowhere else: the game never sees one, so it can never lose one.

## The order comes first

1. The player taps Buy and confirms (as with coins today: what it is, and what it costs).
2. The database writes an **order** before the player goes anywhere: a number, the player, the item, the price and `waiting`. The price is the one in `shop_items`, never one the app sends. No order is made for something the player already owns.
3. Only then does the browser go to the payment company, with the order's number.

There is one waiting order for a player and an item (a unique index sees to it). So a second tap, a second tab, or Buy again after Back leads to the same order and the same payment, not to a second one.

## Only the payment company says that something was paid

- The payment company's server tells ours (its **callback**). Our server checks its signature, and that the order, the amount and the currency are right. Then one database function marks the order `paid` and gives the item, both in one go.
- **The page the player comes back to gives nothing.** Anybody can type its address. It only shows how the order stands: paid, still waiting ("this can take a minute, you may close the page"), or cancelled.
- The callback can come twice, late, or before the player is back. The function takes the order (`for update`) and does its work once: an order already `paid` stays as it is and answers "ok", or the company keeps calling. The payment's own number is unique too.
- A callback for an order that is no longer waiting for anything (cancelled long ago, or the item bought on another device meanwhile) is still money: it is written down, and paid back by hand if there is nothing to give for it.

## What happens when...

| ...the player                                         | What they find                                                                                      |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| taps Buy twice                                        | One order, one payment.                                                                             |
| goes Back from the payment page                       | The shop as it was. The order waits; Buy goes on with it.                                           |
| pays and closes the page, or the phone dies           | The item is theirs: the callback does not need the player. It is there when they open the game.     |
| pays and loses the connection on the way back         | The same. The shop looks again when the connection is back.                                         |
| pays, and the callback takes a while                  | "Waiting for the payment company": the page asks again by itself, and nothing has to be paid again. |
| reloads the page they came back to, or opens it later | How the order stands. It gives nothing a second time.                                               |
| pays on two devices at the same moment                | One item. The second payment is written down and paid back.                                         |
| asks for the money back, at us or at their bank       | The order becomes `refunded` and the item goes (only what this order gave).                         |

## Keys and records

- The payment company's keys live in Render's settings (`sync: false` in `render.yaml`, like `SUPABASE_SECRET_KEY`): never in this repository, in the app or in a chat.
- Orders are never deleted, only marked. The player sees their own under Purchases (date, item, price, order number); the owners see all of them in the Supabase dashboard.
- The terms and the privacy policy change in the same pull request: what is sold, the price with tax, how to get money back, and which company takes the payment.

## Before it goes live

Everything in the table above is tried in the payment company's test mode, and each line has a test. So have: a callback with a wrong signature, a wrong amount, a wrong currency, somebody else's order and an order that does not exist; the same callback ten times at once; the callback before the player is back, and long after.
