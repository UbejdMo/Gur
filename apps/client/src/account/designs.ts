import type { Account } from './account';
import { equip, equipped, onEquip } from '@/cosmetics/equipped';
import type { DesignGame } from '@/cosmetics/equipped';
import { isThemeId } from '@/cosmetics/themes';
import type { ThemeId } from '@/cosmetics/themes';

/** What the saved designs need from the service behind the account (Supabase). Tests put a stand-in here. */
export interface DesignsBackend {
  /** The designs saved with the signed-in account, or null when it never chose one. */
  load: () => Promise<Partial<Record<DesignGame, string>> | null>;
  /** Saves the design for one game with the signed-in account. False when it did not work. */
  save: (game: DesignGame, theme: ThemeId) => Promise<boolean>;
}

const GAMES: DesignGame[] = ['gur', 'pishpirik'];

/**
 * Keeps a signed-in player's designs with their account, so they follow the player to every
 * device: on signing in, the account's designs are put on this device; a design chosen while
 * signed in is saved with the account. An account that never chose a design takes the ones
 * this device already has. Designs are chosen in the profile, so they come with an account:
 * signed out, this device shows Classic (and the account's designs come back on signing in).
 *
 * Offline or with the service down, the device's choice still counts; the account catches up
 * the next time a design is chosen.
 */
export class AccountDesigns {
  private signedInAs: string | null = null;
  /** True once the sign-in has been looked up. */
  private settled = false;
  private applying = false;
  private started = false;

  constructor(
    private readonly account: Account,
    private readonly backend: DesignsBackend | null,
  ) {}

  start(): void {
    if (this.started || !this.backend) return;
    this.started = true;
    this.account.subscribe(() => this.follow());
    onEquip((game, theme) => {
      if (this.applying || !this.signedInAs) return;
      void this.backend?.save(game, theme).catch(() => false);
    });
    this.follow();
  }

  private follow(): void {
    const { status, profile } = this.account.get();
    if (status === 'starting') return; // the saved sign-in is still being looked up
    const who = status === 'signedIn' ? (profile?.id ?? null) : null;
    if (this.settled && who === this.signedInAs) return;
    this.settled = true;
    this.signedInAs = who;
    if (who) void this.pull(who);
    else this.apply({}); // a guest plays in Classic
  }

  private async pull(who: string): Promise<void> {
    const backend = this.backend!;
    let saved: Partial<Record<DesignGame, string>> | null;
    try {
      saved = await backend.load();
    } catch {
      return;
    }
    if (this.signedInAs !== who) return; // signed out (or in as someone else) meanwhile
    if (!saved) {
      // a new account: it takes what this device already chose
      for (const game of GAMES) {
        if (equipped(game) !== 'classic') await backend.save(game, equipped(game)).catch(() => false);
      }
      return;
    }
    this.apply(saved);
  }

  /** Puts designs on this device without saving them back. */
  private apply(designs: Partial<Record<DesignGame, string>>): void {
    this.applying = true;
    try {
      for (const game of GAMES) {
        const theme = designs[game];
        equip(game, isThemeId(theme) ? theme : 'classic');
      }
    } finally {
      this.applying = false;
    }
  }
}
