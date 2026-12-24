import { expect } from '@playwright/test';
import { signedIn, test } from './helpers';

test('two players become friends: one asks by ID, the other accepts; later one removes the other', async ({
  browser,
}, testInfo) => {
  const ana = await signedIn(browser, testInfo.project.use);
  const ben = await signedIn(browser, testInfo.project.use);

  // Ana asks Ben by his ID
  await ana.page.getByRole('button', { name: 'Friends', exact: true }).click();
  await expect(ana.page.getByTestId('friends-panel')).toBeVisible();
  await expect(ana.page.getByRole('heading', { name: 'Friends', exact: true })).toBeVisible();
  await expect(ana.page.getByTestId('friends-list')).toContainText('Nobody yet');
  await ana.page.getByLabel('Username or ID').fill('no_such_player');
  await ana.page.getByRole('button', { name: 'Send request' }).click();
  await expect(ana.page.getByTestId('people-message')).toHaveText('Nobody has that name or ID');
  await ana.page.getByLabel('Username or ID').fill(ben.id);
  await ana.page.getByRole('button', { name: 'Send request' }).click();
  await expect(ana.page.getByTestId('people-message')).toHaveText(`Request sent to ${ben.name}`);
  await expect(ana.page.getByTestId('sent')).toContainText(ben.name);

  // Ben sees the request counted on his first screen, and accepts it
  await ben.page.reload();
  await expect(ben.page.getByTestId('requests-badge')).toHaveText('1');
  await ben.page.getByRole('button', { name: /^Friends/ }).click();
  await expect(ben.page.getByTestId('requests')).toContainText(ana.name);
  await testInfo.attach('request', { body: await ben.page.screenshot(), contentType: 'image/png' });
  await ben.page.getByRole('button', { name: `Accept ${ana.name}` }).click();
  await expect(ben.page.getByTestId('friends-list')).toContainText(ana.name);
  await expect(ben.page.getByTestId('requests')).toHaveCount(0);

  // Ana has Ben as a friend now (she opens her friends again); asking again says so
  await ana.page.getByRole('button', { name: 'Close friends' }).click();
  await ana.page.getByRole('button', { name: 'Friends', exact: true }).click();
  await expect(ana.page.getByTestId('friends-list')).toContainText(ben.name);
  await expect(ana.page.getByTestId('sent')).toHaveCount(0);
  await ana.page.getByLabel('Username or ID').fill(ben.name.toLowerCase());
  await ana.page.getByRole('button', { name: 'Send request' }).click();
  await expect(ana.page.getByTestId('people-message')).toHaveText(`You and ${ben.name} are friends already`);

  // Ana removes Ben, after being asked; Ben's list is empty again
  await ana.page.getByRole('button', { name: `Remove ${ben.name}`, exact: true }).click();
  await ana.page.getByRole('button', { name: `Yes, remove ${ben.name}` }).click();
  await expect(ana.page.getByTestId('friends-list')).toContainText('Nobody yet');
  await ben.page.getByRole('button', { name: 'Close friends' }).click();
  await expect(ben.page.getByTestId('requests-badge')).toHaveCount(0);
  await ben.page.getByRole('button', { name: 'Friends', exact: true }).click();
  await expect(ben.page.getByTestId('friends-list')).toContainText('Nobody yet');

  await ana.page.context().close();
  await ben.page.context().close();
});

test('two players who meet at a table become friends from it: a tap on a seat, Add friend, then Accept', async ({
  browser,
}, testInfo) => {
  const ana = await signedIn(browser, testInfo.project.use);
  const ben = await signedIn(browser, testInfo.project.use);

  // they meet in Ana's lobby, by its code, and start
  await ana.page.getByRole('button', { name: 'Play with friends' }).click();
  await ana.page.getByRole('button', { name: 'Create a lobby' }).click();
  const code = (await ana.page.getByTestId('lobby-code').textContent())!;
  await ben.page.getByRole('button', { name: 'Play with friends' }).click();
  await ben.page.getByRole('button', { name: 'Join a lobby' }).click();
  await ben.page.getByLabel('Lobby code').fill(code);
  await ben.page.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(ana.page.getByTestId('members')).toContainText(ben.name);
  await ana.page.getByRole('button', { name: 'Start the game' }).click();
  await expect(ben.page.getByTestId('rack-row')).toHaveCount(2);

  // Ana taps Ben's seat: his card, with a friend request to send
  await ana.page.getByTestId('seat').filter({ hasText: ben.name }).click();
  const anaCard = ana.page.getByTestId('player-card');
  await expect(anaCard).toContainText(ben.name);
  await anaCard.getByRole('button', { name: 'Add friend' }).click();
  await expect(anaCard.getByTestId('friendship')).toHaveText('Friend request sent');
  await expect(anaCard.getByTestId('friendship-note')).toHaveText(`Request sent to ${ben.name}`);
  await testInfo.attach('asked', { body: await ana.page.screenshot(), contentType: 'image/png' });
  await anaCard.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(anaCard).toHaveCount(0);

  // Ben taps Ana's seat and accepts, without leaving the game
  await ben.page.getByTestId('seat').filter({ hasText: ana.name }).click();
  const benCard = ben.page.getByTestId('player-card');
  await benCard.getByRole('button', { name: 'Accept friend request' }).click();
  await expect(benCard.getByTestId('friendship')).toHaveText('You are friends');
  await expect(benCard.getByRole('button', { name: 'Accept friend request' })).toHaveCount(0);
  await benCard.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(ben.page.getByTestId('rack-row')).toHaveCount(2);

  await ana.page.context().close();
  await ben.page.context().close();
});
