# The phone app in Expo Go

After every deploy, Gurik's phone app is sent to Expo. Anyone in Gurik's Expo organization can then open it in
Expo Go on an iPhone or an Android phone, wherever they are. No computer is needed. It is the same app as the web
game, running inside Expo Go, sign-in included (Supabase must allow the phone app's addresses:
`docs/sign-in-setup.md`, step 3).

Gurik's are the organization **gurpishp** and the project **@gurpishp/gur**
([on expo.dev](https://expo.dev/accounts/gurpishp/projects/gur)). To let someone else open the app, invite them to
the organization (step 3 below).

## Setting it up (once)

1. Make a free account at [expo.dev](https://expo.dev). Everyone who should open the app makes their own.
2. Click your username at the top → **Create Organization** → give it a name (for example `gurik`).
3. In the organization: **Settings → Members → Invite**, with the other person's Expo e-mail. **Developer** can
   also publish; **Viewer** can only open the app in Expo Go.
4. Your account's **Settings → Access tokens → Create token**. Copy it: it is shown only once.
5. On GitHub: the repository's **Settings → Secrets and variables → Actions → New repository secret**, named
   `EXPO_TOKEN`, with the token as its value. The token goes only there: never into the repository or a chat.
6. Put the organization's short name in `apps/client/app.json` as `"owner"`.

The next deploy (or **Actions → Deploy → Run workflow**) makes the Expo project in the organization and sends the
app. Its run says the project's id: put that in `app.json` too (`extra.eas.projectId`, and `updates.url` as
`https://u.expo.dev/<id>`), so later runs use the same project.

## Opening it

Install **Expo Go** from the App Store or Google Play and sign in with your Expo account. Then, every time:
**Projects** → **Gurik** → **main** → **Open**. That is the way to the newest version.

Every deploy sends a new version, but Expo Go does not go and look for it by itself. What it lists under **Recently
opened** is the version you opened then, and it stays that version however often you open it; so does a link copied
from one version (or a home screen shortcut made of such a link). When something new does not show, press **Clear**
beside Recently opened and take the way above.

## When Expo Go moves to a new SDK

Expo Go in the stores runs one Expo SDK at a time. Gurik is on SDK 58, which Expo Go in the stores runs until
early January 2027, when it moves to SDK 59. From then on Gurik opens there only once it is upgraded to SDK 59.
