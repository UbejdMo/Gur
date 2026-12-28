# Setting up sign-in

Players can sign in with Google to keep a name, an eight-digit ID and a picture. The accounts live in a [Supabase](https://supabase.com) project. Until that project exists and the app knows its address, nothing about signing in is shown and everybody plays as a guest.

This is done once, by whoever owns the game. It takes about 15 minutes and costs nothing.

## 1. The Supabase project

1. Create an account at [supabase.com](https://supabase.com) and a **new project** (the free plan is enough). Pick a region close to the players (Frankfurt is next to the game server). The database password it asks for is not needed by the game; keep it somewhere safe.
2. Set up the database. Either let GitHub do it (see [The database keeps itself up to date](#the-database-keeps-itself-up-to-date) below), or do it by hand: open **SQL Editor** and run every file in [`supabase/migrations`](../supabase/migrations), one after the other in the order of their numbers (new query, paste the whole file, **Run**). They make the table of profiles and the rules for who may change what.

## 2. Google

1. In the Supabase project, open **Authentication**, then **Sign In / Providers** (just "Providers" in some versions of the dashboard), and pick **Google**. Leave the page open: it shows a **Callback URL** (it looks like `https://<project>.supabase.co/auth/v1/callback`) that Google needs.
2. Open the [Google Cloud console](https://console.cloud.google.com), create a project (any name, for example "Gurik"), and open **Google Auth Platform**.
3. **Branding**: app name "Gurik" and your e-mail address. **Audience**: External.
4. **Clients > Create client**, type **Web application**:
   - **Authorized JavaScript origins**: `https://ubejdmo.github.io`
   - **Authorized redirect URIs**: the Callback URL from step 1
5. Copy the **Client ID** and **Client secret** into the Google page in Supabase, switch the provider on and save. The secret goes nowhere else: not into the code, not into a chat. On the same list of providers, switch **Email** off: a new project has it on, the game never uses it, and with it anybody could make any number of accounts. (The database refuses them as well, `0014_safer_accounts.sql`; this closes the door in front of it.)
6. Back in Google, under **Audience**, add yourself and anyone else who will try the game under **Test users**. While the app says "Testing", only they can sign in (up to 100 people).
7. To open sign-in to everybody, fill in three links under **Branding** and save, then press **Publish app** under **Audience**. Google only allows publishing once they are there:
   - **Application home page**: `https://ubejdmo.github.io/Gur/`
   - **Application privacy policy link**: `https://ubejdmo.github.io/Gur/privacy.html`
   - **Application terms of service link**: `https://ubejdmo.github.io/Gur/terms.html`

## 3. Where players come back to

In Supabase, open **Authentication > URL Configuration**:

- **Site URL**: `https://ubejdmo.github.io/Gur/`
- **Redirect URLs**: add `https://ubejdmo.github.io/Gur/**`, and `http://localhost:8081/**` for the app running on a developer's computer.
- For the phone app, add two more: `exp://u.expo.dev/**` (the app in Expo Go: its address there changes with each version, but it is always on Expo's own server) and `gur://**` (the app from the App Store and Google Play).

Never a wider one, such as `exp://**` or `https://**`: whoever can name the address a sign-in comes back to can be handed somebody else's. When the game is in the stores and nobody opens it in Expo Go any more, take the `exp://` one out.

The phone app signs in through the phone's own sign-in sheet and comes back to one of those addresses with a one-time code, which only the phone that asked can use (PKCE). Without them in the list, Supabase sends the sheet to the web game instead and the phone app stays signed out.

## 4. Tell the app and the game server

Two values are needed. Both are public by design, so they can be in the code:

- the **project URL** (`https://<project>.supabase.co`)
- the **publishable key** (`sb_publishable_...`); both are in the project's **Connect** dialog, and the key is also under **Settings > API Keys**

Never use the secret key (`sb_secret_...`) or the `service_role` key anywhere in this repo.

They go in two places:

| Where           | How                                                                                      |
| --------------- | ---------------------------------------------------------------------------------------- |
| The app         | `DEFAULT_SUPABASE_URL` and `DEFAULT_SUPABASE_KEY` in `apps/client/src/account/config.ts` |
| The game server | `SUPABASE_URL` and `SUPABASE_KEY` in `render.yaml`                                       |

### Coins and stats: the secret key, in Render only

Games are recorded with the players' accounts (coins, titles, stats) by the game server, with the project's **secret** key. It is the one key that must never be in this repo, in a chat or in the app:

1. In Supabase, open **Project Settings > API Keys**, and under **Secret keys** create one (call it `game-server`) and copy it (`sb_secret_...`).
2. In the Render dashboard, open the game server, then **Environment**, add `SUPABASE_SECRET_KEY` with that value and save. Render restarts the server.
3. The server's address then answers `Gurik game server: ok (accounts on, coins on)`.

`render.yaml` names the setting with `sync: false`, so Render asks for it and the file never holds it. If the key is ever shown somewhere it should not be, delete it in Supabase and make a new one.

Once that is merged, the web game shows **Sign in with Google** on its first screen, and the game server's address (opened in a browser) answers `Gurik game server: ok (accounts on)`. If it still says `guests only`, the server was not made from `render.yaml`: add the two values by hand under **Environment** in the Render dashboard.

## The database keeps itself up to date

Changes to the database are files in `supabase/migrations`. After every merge into `main`, once the checks have passed, the **Deploy** workflow applies the files the database has not seen yet, in the order of their numbers, and only then publishes the web game. If a file fails, it is undone as a whole and the deploy stops; nothing is left half-done.

For that, GitHub needs the database's address, password included. It is set once:

1. In Supabase, press **Connect** at the top of the project and choose **Session pooler**. Copy the address; it looks like `postgresql://postgres.<project>:[YOUR-PASSWORD]@aws-...pooler.supabase.com:5432/postgres`. (The "Direct connection" does not work from GitHub.)
2. Replace `[YOUR-PASSWORD]` with the database password. If you do not have it any more, make a new one under **Database > Settings > Reset database password**; nothing in the game uses it. A password of letters and digits only saves trouble: other characters have to be written in a special way inside an address.
3. In the GitHub repository, open **Settings > Secrets and variables > Actions**, press **New repository secret**, name it `SUPABASE_DB_URL`, paste the address and save.

This address opens the whole database. It belongs in that secret and nowhere else: not in the code, not in a chat, not in an issue.

Without the secret the workflow leaves the database alone and says so; new files then have to be run by hand in the SQL Editor.

The first run applies the files that were run by hand before; that is harmless, they are written to be safe to run again. From then on the database remembers what it has seen (in `supabase_migrations.schema_migrations`), so a file is applied exactly once and must never be changed after it was merged: a change is a new file.

Every pull request rehearses the update first (`pnpm --filter @gur/server rehearse:migrations`): the same tool applies all the files to a database made for the test.

## Reports, and the list of blocked words

Players can report each other from a conversation. Reports land in the database, and nobody is told: look at them in the Supabase dashboard under **Table Editor > reports**. Each one has the reason, the player's note, the reported player's name and ID, and a copy of the last 20 messages between the two. When you have dealt with one, tick **handled**. The app stores expect reports to be acted on: check them regularly, and remove accounts that break the rules (**Authentication > Users**, then delete the user; the profile, friends and messages go with it). Reports are deleted after a year.

Words in **Table Editor > blocked_words** are starred out of messages ("idiot" becomes "\*\*\*\*\*"), as whole words, in any letter case. The list starts empty: add a row per word, in lower case, letters and digits only (a phrase of several words is fine). Names with such a word are refused, for accounts and for guests; a word of five letters or more also inside a longer name.

## How it fits together

- The app sends the player to Google through Supabase and gets a sign-in token back. The token is kept by the browser, so the player stays signed in.
- The first sign-in makes the player's profile by itself: the Google name without spaces (four digits are added if it is taken), a random eight-digit ID, the Google picture. The player can change the name; the ID never changes. Accounts are made only by signing in with Google, the picture is only ever Google's, and names that pass for the game or its owners, mix alphabets, or hold a word from the list below are refused (`0014_safer_accounts.sql`).
- When a signed-in player opens or joins a lobby, the app sends the token along. The game server asks Supabase whose token it is and reads that player's profile, so a name and picture at the table cannot be made up. A player without a token is a guest under the name they typed.
- A player can delete their account on the first screen. That removes the sign-in and the profile from Supabase at once; the player's own request to the database does it (`delete_account` in `0002_delete_account.sql`), so no secret key is involved.
- Friends (`0003_friends.sql`): a player asks another by username or ID, the other accepts or declines. The app calls four functions in the database; the table behind them cannot be read or written directly, so a player only ever sees and changes what is between them and somebody else.
- Messages (`0004_messages.sql`): only friends can write to each other; a message goes straight into the database through `send_message`, and the app then asks the game server to nudge the friend's open apps (`poke`), which fetch it. Blocking ends the friendship and stops messages and requests both ways; the blocked player is never told.
- Signing in works in the web game and in the phone app.

## Trying it without a Supabase project

The browser tests do exactly this: `apps/client/e2e/fake-supabase.mjs` stands in for Supabase, and `e2e/account.spec.ts` signs in, renames and plays through it (`pnpm test:e2e`).
