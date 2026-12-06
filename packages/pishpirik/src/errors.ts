/** An illegal move or setup. The message is shown to the player, so it is written for them. */
export class RuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RuleError';
  }
}
