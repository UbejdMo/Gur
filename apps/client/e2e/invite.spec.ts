import { expect } from '@playwright/test';
import { becomeFriends, signedIn, test } from './helpers';

test('the lobby leader invites a friend, who gets the invite wherever they are in the app and joins', async ({
  browser,
}, testInfo) => {
  const ana = await signedIn(browser, testInfo.project.use);
  const ben = await signedIn(browser, testInfo.project.use);
  await becomeFriends(ana, ben);

  // Ben is busy with a game against the bots
  await ben.page.getByRole('button', { name: 'Play against bots' }).click();
  await ben.page.getByRole('button', { name: 'Start the game' }).click();
  await expect(ben.page.getByTestId('rack-row')).toHaveCount(2);

  // Ana opens a lobby and invites him
  await ana.page.getByRole('button', { name: 'Play with friends' }).click();
  await ana.page.getByRole('button', { name: 'Create a lobby' }).click();
  const code = (await ana.page.getByTestId('lobby-code').textContent())!;
  await expect(ana.page.getByTestId('invite-friends')).toContainText(ben.name);
  await ana.page.getByRole('button', { name: `Invite ${ben.name}` }).click();
  await expect(ana.page.getByTestId(`invite-${ben.name}`)).toContainText(/Invited · \d+s/);
  await testInfo.attach('leader', { body: await ana.page.screenshot(), contentType: 'image/png' });

  // it pops up over his game, with the seconds running down
  const invite = ben.page.getByTestId('invite');
  await expect(invite).toContainText(`${ana.name} invites you to play`);
  await expect(ben.page.getByTestId('invite-seconds')).toContainText(`Lobby ${code}`);
  await testInfo.attach('invited', { body: await ben.page.screenshot(), contentType: 'image/png' });
  await ben.page.getByRole('button', { name: `Join ${ana.name}` }).click();

  // he is in her lobby: he sees the code and the players, and waits for her; no options for him,
  // but he may invite his own friends too (Ana, the only one, is here already)
  await expect(ben.page.getByTestId('lobby-code')).toHaveText(code);
  await expect(ben.page.getByTestId('members')).toContainText(ana.name);
  await expect(ben.page.getByTestId('waiting-for-host')).toContainText(`lobby leader (${ana.name})`);
  await expect(ben.page.getByRole('switch', { name: 'Allow 12-13-1' })).toHaveCount(0);
  await expect(ben.page.getByTestId('invite-friends')).toContainText('All your friends are here');
  await testInfo.attach('member', { body: await ben.page.screenshot(), contentType: 'image/png' });
  // his game against the bots does not play on underneath
  await expect(ben.page.getByTestId('rack')).toHaveCount(0);

  // Ana sees him arrive; he drops off her invite list
  await expect(ana.page.getByTestId('members')).toContainText(ben.name);
  await expect(ana.page.getByTestId('invite-friends')).toContainText('All your friends are here');

  // she opens another lobby and invites him again, while he sits in the first: he moves to the new one
  await ana.page.getByRole('button', { name: 'Leave the lobby' }).click();
  await ana.page.getByRole('button', { name: 'Play with friends' }).click();
  await ana.page.getByRole('button', { name: 'Create a lobby' }).click();
  const second = (await ana.page.getByTestId('lobby-code').textContent())!;
  await ana.page.getByRole('button', { name: `Invite ${ben.name}` }).click();
  await ben.page.getByRole('button', { name: `Join ${ana.name}` }).click();
  await expect(ben.page.getByTestId('lobby-code')).toHaveText(second);
  await expect(ana.page.getByTestId('members')).toContainText(ben.name);

  // in the game, at one table and not two, Ben can leave; the game goes on for Ana
  await ana.page.getByRole('button', { name: 'Start the game' }).click();
  await expect(ben.page.getByTestId('rack-row')).toHaveCount(2);
  await ben.page.getByRole('button', { name: 'Leave the game' }).click();
  await expect(ben.page.getByTestId('leave-confirm')).toContainText('You have 30 seconds to come back');
  await ben.page.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(ben.page.getByRole('heading', { name: 'Gur' })).toBeVisible();
  await expect(ana.page.getByTestId('rack-row')).toHaveCount(2);

  await ana.page.context().close();
  await ben.page.context().close();
});

test('an invite that is not answered runs out, and can then be sent again', async ({ browser }, testInfo) => {
  test.slow();
  const ana = await signedIn(browser, testInfo.project.use);
  const ben = await signedIn(browser, testInfo.project.use);
  await becomeFriends(ana, ben);

  await ana.page.getByRole('button', { name: 'Play with friends' }).click();
  await ana.page.getByRole('button', { name: 'Create a lobby' }).click();
  await ana.page.getByRole('button', { name: `Invite ${ben.name}` }).click();
  await expect(ben.page.getByTestId('invite')).toBeVisible();
  // after ten seconds it is gone for Ben, and Ana can invite him again
  await expect(ben.page.getByTestId('invite')).toHaveCount(0, { timeout: 12_000 });
  await expect(ana.page.getByRole('button', { name: `Invite ${ben.name}` })).toHaveText('Invite again');
  await ana.page.getByRole('button', { name: `Invite ${ben.name}` }).click();
  await expect(ben.page.getByTestId('invite')).toBeVisible();
  await ben.page.getByRole('button', { name: 'Not now' }).click();
  await expect(ben.page.getByTestId('invite')).toHaveCount(0);

  await ana.page.context().close();
  await ben.page.context().close();
});

test('a friend who does not have the game open cannot be invited, and the leader is told so', async ({
  browser,
}, testInfo) => {
  const ana = await signedIn(browser, testInfo.project.use);
  const ben = await signedIn(browser, testInfo.project.use);
  await becomeFriends(ana, ben);
  await ben.page.context().close();

  await ana.page.getByRole('button', { name: 'Play with friends' }).click();
  await ana.page.getByRole('button', { name: 'Create a lobby' }).click();
  await ana.page.getByRole('button', { name: `Invite ${ben.name}` }).click();
  await expect(ana.page.getByTestId('invite-error')).toHaveText('Your friend does not have the game open right now');
  await ana.page.context().close();
});

test('Pishpirik: anyone at a table invites a friend, who joins from wherever they are in the app', async ({
  browser,
}, testInfo) => {
  const ana = await signedIn(browser, testInfo.project.use);
  const ben = await signedIn(browser, testInfo.project.use);
  await becomeFriends(ana, ben);

  // Ana opens a Pishpirik table; her friends are there to invite, as in Gur
  // (and, as in Gur, she plays under the name on her profile: there is none to type)
  await ana.page.goto('/pishpirik/friends');
  await expect(ana.page.getByTestId('pp-playing-as')).toHaveText(ana.name);
  await ana.page.getByTestId('create-table').click();
  const code = (await ana.page.getByTestId('pp-lobby-code').textContent())!;
  const list = ana.page.getByTestId('invite-friends');
  await expect(list).toContainText(ben.name);
  await testInfo.attach('pishpirik table', { body: await ana.page.screenshot(), contentType: 'image/png' });
  await ana.page.getByRole('button', { name: `Invite ${ben.name}` }).click();
  await expect(ana.page.getByTestId(`invite-${ben.name}`)).toContainText(/Invited · \d+s/);

  // Ben, on Gur's first screen, is asked to play Pishpirik, and lands at her table
  const invite = ben.page.getByTestId('invite');
  await expect(invite).toContainText(`${ana.name} invites you to play Pishpirik`);
  await expect(ben.page.getByTestId('invite-seconds')).toContainText(`Lobby ${code}`);
  await testInfo.attach('invited', { body: await ben.page.screenshot(), contentType: 'image/png' });
  await ben.page.getByRole('button', { name: `Join ${ana.name}` }).click();
  await expect(ben.page).toHaveURL(/\/pishpirik\/lobby$/);
  await expect(ben.page.getByTestId('pp-lobby-code')).toHaveText(code);
  await expect(ana.page.getByTestId('pp-member')).toHaveCount(2);
  // he is not the leader, and may invite his friends too: Ana, his only one, is here
  await expect(ben.page.getByTestId('invite-friends')).toContainText('All your friends are here');
  await expect(list).toContainText('All your friends are here');

  await ana.page.context().close();
  await ben.page.context().close();
});
