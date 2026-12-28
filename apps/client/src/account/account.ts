/**
 * Your account: whether you are signed in, and your profile (the name others see, your
 * eight-digit id, your picture). One for the whole app, kept outside the screens.
 *
 * Signing in is optional. Without an account you play as a guest under a name you type.
 */

import { strings } from '@/i18n';

export type Profile = {
  id: string;
  /** Eight digits a friend can add you by. */
  publicId: string;
  username: string;
  avatarUrl: string | null;
};

export type AccountSnapshot = {
  /** False when this build has no accounts at all: nothing about signing in is shown. */
  available: boolean;
  /** 'starting' until the saved sign-in has been looked up. */
  status: 'starting' | 'signedOut' | 'signedIn';
  profile: Profile | null;
  /**
   * There is a sign-in here, but the accounts could not be asked about it just now (no connection).
   * What is shown is from before; it is asked again by itself.
   */
  unreachable: boolean;
};

export type RenameResult =
  { ok: true; profile: Profile } | { ok: false; reason: 'taken' | 'invalid' | 'refused' | 'failed' };

/**
 * What the account needs from the service behind it (Supabase). Tests put a stand-in here.
 * `session` and `profile` answer null only when there is none; when the service could not be asked
 * (no connection), they fail.
 */
export interface AuthBackend {
  /** The saved sign-in, if there is one: who, and the token that proves it to the game server. */
  session: () => Promise<{ userId: string; token: string } | null>;
  /** Calls back whenever the player signs in or out, on this tab or another. */
  onChange: (listener: () => void) => () => void;
  /** Sends the player to Google and back to `returnTo`. Resolves to an error in words, or null. */
  signInWithGoogle: (returnTo: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  profile: (userId: string) => Promise<Profile | null>;
  rename: (userId: string, username: string) => Promise<RenameResult>;
  /** Deletes the signed-in player's account for good and forgets the sign-in. False when it did not work. */
  deleteAccount: () => Promise<boolean>;
}

/** Where the device remembers who is signed in. */
const KEY = 'gur.account';

/** Who was signed in here when the accounts last answered: the game opens as theirs, connection or not. */
function remembered(): Profile | null {
  try {
    // Coming back from Google, with a code in the address: somebody is signing in right now.
    if (typeof window !== 'undefined' && new URLSearchParams(window.location?.search ?? '').has('code')) return null;
    const p = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null') as Partial<Profile> | null;
    if (typeof p?.id !== 'string' || typeof p.publicId !== 'string' || typeof p.username !== 'string') return null;
    const avatarUrl = typeof p.avatarUrl === 'string' ? p.avatarUrl : null;
    return { id: p.id, publicId: p.publicId, username: p.username, avatarUrl };
  } catch {
    return null;
  }
}

function remember(profile: Profile | null): void {
  try {
    if (profile) globalThis.localStorage?.setItem(KEY, JSON.stringify(profile));
    else globalThis.localStorage?.removeItem(KEY);
  } catch {
    // Storage full or blocked: looked up again the next time.
  }
}

/** After a sign-in could not be looked up, how long until the next try: soon at first, then every half minute. */
const LOOK_AGAIN_MS = [2_000, 5_000, 15_000, 30_000] as const;

/** The same rule as the database: 3 to 16 letters, digits or underscores. */
export function usernameProblem(name: string): string | null {
  const t = strings();
  if (name.length < 3) return t.profile.nameShort;
  if (name.length > 16) return t.profile.nameLong;
  if (/[^\p{L}\p{N}_]/u.test(name)) return t.profile.nameChars;
  return null;
}

export class Account {
  private snapshot: AccountSnapshot;
  private readonly listeners = new Set<() => void>();
  private started = false;
  /** Counts the look-ups, so an answer that comes back late cannot overwrite a newer one. */
  private looks = 0;
  /** Look-ups that failed in a row, and the next try after one. */
  private failures = 0;
  private again: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly backend: AuthBackend | null) {
    const profile = backend ? remembered() : null;
    this.snapshot = {
      available: backend !== null,
      status: profile ? 'signedIn' : backend ? 'starting' : 'signedOut',
      profile,
      unreachable: false,
    };
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    this.start();
    return () => this.listeners.delete(listener);
  };

  /**
   * Hears every change without starting the account (the screens start it when they first ask):
   * starting it as the app loads would settle the sign-in before the router is ready to tidy
   * Google's code out of the address.
   */
  observe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get = (): AccountSnapshot => this.snapshot;

  /** Looks up the saved sign-in and keeps following it. Safe to call more than once. */
  start(): void {
    if (this.started || !this.backend) return;
    this.started = true;
    // The service must not be called back into from inside its own callback, so step out of it first.
    this.backend.onChange(() => setTimeout(() => void this.refresh(), 0));
    void this.refresh();
  }

  /** Asks the accounts again now, rather than in a while: the player tapped "Try again", or the connection is back. */
  lookAgain(): void {
    if (this.started && this.snapshot.unreachable) void this.refresh();
  }

  /** Goes to Google to sign in. Resolves to an error in words, or null when the browser is on its way. */
  async signIn(returnTo: string): Promise<string | null> {
    if (!this.backend) return strings().profile.signInNotSetUp;
    try {
      return await this.backend.signInWithGoogle(returnTo);
    } catch {
      return strings().profile.signInFailed;
    }
  }

  async signOut(): Promise<void> {
    await this.backend?.signOut();
    this.newLook();
    this.update({ status: 'signedOut', profile: null, unreachable: false });
  }

  /** Changes your username. Resolves to what is wrong with it in words, or null when it is yours. */
  async rename(raw: string): Promise<string | null> {
    // One letter, however it was typed: some keyboards send ë as an e with two dots after it.
    const name = raw.trim().normalize('NFC');
    const { profile } = this.snapshot;
    if (!this.backend || !profile) return strings().common.signInFirst;
    const problem = usernameProblem(name);
    if (problem) return problem;
    if (name === profile.username) return null;
    let result: RenameResult;
    try {
      result = await this.backend.rename(profile.id, name);
    } catch {
      result = { ok: false, reason: 'failed' };
    }
    if (!result.ok && result.reason === 'failed') {
      const now = await this.asItIs(profile.id);
      if (now?.username === name) result = { ok: true, profile: now };
    }
    if (result.ok) {
      this.update({ profile: result.profile });
      return null;
    }
    if (result.reason === 'taken') return strings().profile.nameTaken;
    if (result.reason === 'invalid') return strings().profile.nameChars;
    if (result.reason === 'refused') return strings().profile.nameRefused;
    return strings().profile.nameNotSaved;
  }

  /**
   * Deletes your account for good: the sign-in, your name, id and picture.
   * Resolves to what went wrong in words, or null when it is gone.
   */
  async deleteAccount(): Promise<string | null> {
    if (!this.backend || !this.snapshot.profile) return strings().common.signInFirst;
    let gone: boolean;
    try {
      gone = await this.backend.deleteAccount();
    } catch {
      gone = false;
    }
    if (!gone) {
      if ((await this.asItIs(this.snapshot.profile.id)) !== null) return strings().profile.notDeleted;
      await this.backend.signOut();
    }
    this.newLook();
    this.update({ status: 'signedOut', profile: null, unreachable: false });
    return null;
  }

  /**
   * Something was asked for and no answer came: it may have been done all the same, so what is told to the
   * player is what the accounts hold now. Undefined when they cannot be asked either.
   */
  private async asItIs(userId: string): Promise<Profile | null | undefined> {
    try {
      return await this.backend?.profile(userId);
    } catch {
      return undefined;
    }
  }

  /** The token that proves to the game server who you are; null for a guest. */
  async token(): Promise<string | null> {
    if (!this.backend || this.snapshot.status !== 'signedIn') return null;
    try {
      return (await this.backend.session())?.token ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Looks up who is signed in. It runs whenever the service says something may have changed, which
   * includes every return to the game: a phone just taken out of a pocket often has no connection
   * for a moment. Then a player stays signed in as they were (as this device remembers them, when the
   * game has only just been opened), and it is tried again until it answers.
   */
  private async refresh(): Promise<void> {
    if (!this.backend) return;
    const look = this.newLook();
    try {
      const session = await this.backend.session();
      if (look !== this.looks) return;
      // Somebody else has signed in here (in another tab): not the player this device remembers.
      if (session && this.snapshot.profile && this.snapshot.profile.id !== session.userId) {
        this.update({ status: 'starting', profile: null });
      }
      const profile = session ? await this.backend.profile(session.userId) : null;
      if (look !== this.looks) return;
      this.failures = 0;
      this.update({ status: profile ? 'signedIn' : 'signedOut', profile, unreachable: false });
    } catch {
      if (look !== this.looks) return;
      // Opened without a connection and nobody remembered here, or the service is down: a guest for now.
      if (this.snapshot.status === 'starting') this.update({ status: 'signedOut', profile: null, unreachable: true });
      else if (!this.snapshot.unreachable) this.update({ unreachable: true });
      const wait = LOOK_AGAIN_MS[Math.min(this.failures, LOOK_AGAIN_MS.length - 1)];
      this.failures += 1;
      this.again = setTimeout(() => void this.refresh(), wait);
    }
  }

  /** Starts a new look-up (or, on signing out, only makes sure an older one no longer counts). */
  private newLook(): number {
    if (this.again !== null) clearTimeout(this.again);
    this.again = null;
    return ++this.looks;
  }

  private update(change: Partial<AccountSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...change };
    if ('profile' in change) remember(this.snapshot.profile);
    for (const listener of [...this.listeners]) listener();
  }
}
