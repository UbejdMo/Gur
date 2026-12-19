/**
 * Invitations into a friend's lobby, in both games. Any signed-in player in a friends lobby may
 * invite, before the game: only their friends (the database's friends list decides, with the
 * inviter's own token), and only friends who have the game open (they said `hello` on Gur's
 * namespace, whatever they are doing in the app). An invite lasts `inviteMs` and cannot be sent
 * again until it runs out.
 *
 * Gur's invites go out as `invited`; Pishpirik's as `pishpirikInvited`, which an app from before
 * Pishpirik's invites does not listen to, so it never tries to join a table in the wrong game.
 */
import type { Server } from 'socket.io';
import { LobbyError } from './lobby';
import type { SignedInPlayer } from './lobby';
import type { Invite } from './protocol';

/** Every connection of one signed-in player: their open apps, in any tab or on any device. */
export const userRoom = (userId: string) => `user:${userId}`;

/** Whether two players are friends, asked with the first one's sign-in token. */
export type FriendsCheck = (token: string, userId: string) => Promise<boolean>;

export class Invitations {
  /** Invitations still running: lobby code and invited account -> when they run out. */
  private readonly running = new Map<string, number>();

  constructor(
    private readonly io: Server,
    private readonly options: { areFriends?: FriendsCheck; inviteMs: number; now: () => number },
  ) {}

  /**
   * Sends an invitation after the checks, or refuses it with the reason. `check` asks the lobby
   * whether this player may invite that one (it throws the lobby's reason) and returns the
   * inviter; it is asked again after the slow checks, since the lobby may have changed meanwhile.
   */
  async send(request: {
    game: 'gur' | 'pishpirik';
    code: string;
    userId: string;
    token: unknown;
    identify: (token: unknown) => Promise<SignedInPlayer | undefined>;
    check: () => SignedInPlayer;
  }): Promise<{ seconds: number }> {
    const { game, code, userId } = request;
    const inviter = request.check();
    // The token proves who is asking; the friends list in the database decides who may be asked.
    const player = await request.identify(request.token);
    if (!player || player.userId !== inviter.userId) {
      throw new LobbyError('Your sign-in has expired. Please sign in again');
    }
    const { areFriends } = this.options;
    if (!areFriends || !(await areFriends(request.token as string, userId))) {
      throw new LobbyError('You can only invite your friends');
    }
    request.check();
    const key = `${code}:${userId}`;
    const time = this.options.now();
    for (const [k, until] of this.running) if (until <= time) this.running.delete(k);
    if ((this.running.get(key) ?? 0) > time)
      throw new LobbyError('You invited them already. Wait until the invite runs out');
    if (!this.io.of('/').adapter.rooms.get(userRoom(userId))?.size) {
      throw new LobbyError('Your friend does not have the game open right now');
    }
    this.running.set(key, time + this.options.inviteMs);
    const seconds = Math.round(this.options.inviteMs / 1000);
    const invite: Invite = { code, from: { name: inviter.username, avatarUrl: inviter.avatarUrl }, seconds };
    this.io.to(userRoom(userId)).emit(game === 'gur' ? 'invited' : 'pishpirikInvited', invite);
    return { seconds };
  }
}
