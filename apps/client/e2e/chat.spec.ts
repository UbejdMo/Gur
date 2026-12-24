import { expect } from '@playwright/test';
import { ACCOUNTS_PORT } from '../playwright.config';
import { becomeFriends, signedIn, test } from './helpers';

test('two friends write to each other; a message arrives at once, with an unread count', async ({
  browser,
}, testInfo) => {
  const ana = await signedIn(browser, testInfo.project.use);
  const ben = await signedIn(browser, testInfo.project.use);
  await becomeFriends(ana, ben);

  // Ana opens Ben from her friends and writes
  await ana.page.getByRole('button', { name: 'Friends', exact: true }).click();
  await ana.page.getByRole('button', { name: `Message ${ben.name}` }).click();
  await expect(ana.page.getByRole('heading', { name: ben.name })).toBeVisible();
  await expect(ana.page.getByText('No messages yet. Say hello!')).toBeVisible();
  await ana.page.getByLabel(`Message to ${ben.name}`).fill('Hi Ben! Up for a game?');
  await ana.page.getByLabel(`Message to ${ben.name}`).press('Enter');
  await expect(ana.page.getByTestId('mine')).toHaveText(/Hi Ben! Up for a game\?/);

  // Ben, on his first screen, sees the count on his messages button straight away
  await expect(ben.page.getByTestId('unread-badge')).toHaveText('1');
  await ben.page.getByRole('button', { name: 'Messages, 1 unread' }).click();
  await expect(ben.page.getByTestId(`chat-${ana.name}`)).toContainText('Hi Ben! Up for a game?');
  await testInfo.attach('conversations', { body: await ben.page.screenshot(), contentType: 'image/png' });
  await ben.page.getByTestId(`chat-${ana.name}`).click();
  await expect(ben.page.getByTestId('theirs')).toHaveText(/Up for a game/);
  await ben.page.getByLabel(`Message to ${ana.name}`).fill('Sure, invite me');
  await ben.page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(ben.page.getByTestId('unread-badge')).toHaveCount(0);

  // Ana has the conversation open: the reply appears in it, and her message shows as seen
  await expect(ana.page.getByTestId('theirs')).toHaveText(/Sure, invite me/);
  await expect(ana.page.getByText(/· Seen/)).toBeVisible();
  await testInfo.attach('conversation', { body: await ana.page.screenshot(), contentType: 'image/png' });

  await ana.page.context().close();
  await ben.page.context().close();
});

test('a message swiped left can be unsent for both, or deleted just for you', async ({ browser }, testInfo) => {
  const ana = await signedIn(browser, testInfo.project.use);
  const ben = await signedIn(browser, testInfo.project.use);
  await becomeFriends(ana, ben);

  await ana.page.getByRole('button', { name: 'Friends', exact: true }).click();
  await ana.page.getByRole('button', { name: `Message ${ben.name}` }).click();
  for (const text of ['See you at eight', 'Sorry, wrong chat']) {
    await ana.page.getByLabel(`Message to ${ben.name}`).fill(text);
    await ana.page.getByLabel(`Message to ${ben.name}`).press('Enter');
    await expect(ana.page.getByTestId('mine').filter({ hasText: text })).toBeVisible();
  }
  await ben.page.getByRole('button', { name: /^Messages/ }).click();
  await ben.page.getByTestId(`chat-${ana.name}`).click();
  await expect(ben.page.getByText('Sorry, wrong chat')).toBeVisible();

  // Ana drags her message left, as on any phone, and unsends it
  const oops = ana.page.getByTestId('mine').filter({ hasText: 'Sorry, wrong chat' });
  const box = (await oops.boundingBox())!;
  await ana.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await ana.page.mouse.down();
  for (let step = 1; step <= 10; step++) {
    await ana.page.mouse.move(box.x + box.width / 2 - step * 16, box.y + box.height / 2);
  }
  await ana.page.mouse.up();
  await testInfo.attach('swiped', { body: await ana.page.screenshot(), contentType: 'image/png' });
  await ana.page.getByRole('button', { name: 'Unsend' }).click();
  await expect(ana.page.getByText('Sorry, wrong chat')).toHaveCount(0);
  // ...and it leaves Ben's open conversation too
  await expect(ben.page.getByText('Sorry, wrong chat')).toHaveCount(0);
  await expect(ben.page.getByText('See you at eight')).toBeVisible();

  // Ben deletes her other message for himself only (holding it works as well as swiping)
  await ben.page.getByText('See you at eight').click({ delay: 600 });
  await expect(ben.page.getByRole('button', { name: 'Unsend' })).toHaveCount(0); // not his to unsend
  await ben.page.getByRole('button', { name: 'Delete for me' }).click();
  await expect(ben.page.getByText('See you at eight')).toHaveCount(0);
  await ana.page.reload();
  await ana.page.getByRole('button', { name: /^Messages/ }).click();
  await expect(ana.page.getByTestId(`chat-${ben.name}`)).toContainText('See you at eight'); // she still has it

  await ana.page.context().close();
  await ben.page.context().close();
});

test('blocking ends the friendship and the conversation; the blocked player can be unblocked', async ({
  browser,
}, testInfo) => {
  const ana = await signedIn(browser, testInfo.project.use);
  const ben = await signedIn(browser, testInfo.project.use);
  await becomeFriends(ana, ben);

  await ben.page.getByRole('button', { name: 'Messages' }).click();
  await ben.page.getByRole('button', { name: `Write to ${ana.name}` }).click();
  await ben.page.getByLabel(`Message to ${ana.name}`).fill('hey');
  await ben.page.getByRole('button', { name: 'Send', exact: true }).click();

  // Ana blocks Ben from the conversation
  await expect(ana.page.getByTestId('unread-badge')).toHaveText('1');
  await ana.page.getByRole('button', { name: /^Messages/ }).click();
  await ana.page.getByTestId(`chat-${ben.name}`).click();
  await ana.page.getByRole('button', { name: `Block ${ben.name}` }).click();
  await expect(ana.page.getByTestId('block-confirm')).toContainText('They are not told');
  await ana.page.getByRole('button', { name: `Yes, block ${ben.name}` }).click();
  await expect(ana.page.getByTestId('messages-notice')).toContainText(`You blocked ${ben.name}`);
  await expect(ana.page.getByTestId(`chat-${ben.name}`)).toHaveCount(0);

  // Ben, still in the conversation, can no longer write to her: he is told, and the box goes
  await ben.page.getByLabel(`Message to ${ana.name}`).fill('hello?');
  await ben.page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(ben.page.getByTestId('message-error')).toHaveText('You can only write to your friends');
  await expect(ben.page.getByTestId('not-friends')).toBeVisible();
  // nor ask her to be friends again: to him she is nobody
  await ben.page.getByRole('button', { name: 'All messages' }).click();
  await ben.page.getByRole('button', { name: 'Close messages' }).click();
  await ben.page.getByRole('button', { name: 'Friends', exact: true }).click();
  await ben.page.getByLabel('Username or ID').fill(ana.id);
  await ben.page.getByRole('button', { name: 'Send request' }).click();
  await expect(ben.page.getByTestId('people-message')).toHaveText('Nobody has that name or ID');

  // Ana finds him under Blocked in her friends, and unblocks him
  await ana.page.getByRole('button', { name: 'Close messages' }).click();
  await ana.page.getByRole('button', { name: 'Friends', exact: true }).click();
  await expect(ana.page.getByTestId('blocked')).toContainText(ben.name);
  await ana.page.getByRole('button', { name: `Unblock ${ben.name}` }).click();
  await expect(ana.page.getByTestId('blocked')).toHaveCount(0);

  await ana.page.context().close();
  await ben.page.context().close();
});

test('a player reports another with a reason and a note, and blocks them at the same time', async ({
  browser,
  request,
}, testInfo) => {
  const ana = await signedIn(browser, testInfo.project.use);
  const ben = await signedIn(browser, testInfo.project.use);
  await becomeFriends(ana, ben);

  await ana.page.getByRole('button', { name: 'Friends', exact: true }).click();
  await ana.page.getByRole('button', { name: `Message ${ben.name}` }).click();
  await ana.page.getByRole('button', { name: `Report ${ben.name}` }).click();
  await ana.page.getByRole('radio', { name: 'Hate or threats' }).click();
  await ana.page.getByLabel('What happened (optional)').fill('Threatened me after the game');
  await testInfo.attach('report', { body: await ana.page.screenshot(), contentType: 'image/png' });
  await ana.page.getByRole('button', { name: 'Send report' }).click();
  await expect(ana.page.getByTestId('report-sent')).toContainText(`${ben.name} is blocked`);

  const reports = (await (await request.get(`http://localhost:${ACCOUNTS_PORT}/test/reports`)).json()) as {
    reason: string;
    details: string;
  }[];
  expect(reports).toContainEqual(expect.objectContaining({ reason: 'hate', details: 'Threatened me after the game' }));

  await ana.page.getByRole('button', { name: 'Back to all messages' }).click();
  await ana.page.getByRole('button', { name: 'Close messages' }).click();
  await ana.page.getByRole('button', { name: 'Friends', exact: true }).click();
  await expect(ana.page.getByTestId('blocked')).toContainText(ben.name);

  await ana.page.context().close();
  await ben.page.context().close();
});

test('with a finger: swipe a message left and tap Unsend straight away', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name === 'desktop', 'fingers are for phones');
  const ana = await signedIn(browser, { ...testInfo.project.use, hasTouch: true });
  const ben = await signedIn(browser, testInfo.project.use);
  await becomeFriends(ana, ben);
  await ana.page.getByRole('button', { name: 'Friends', exact: true }).click();
  await ana.page.getByRole('button', { name: `Message ${ben.name}` }).click();
  await ana.page.getByLabel(`Message to ${ben.name}`).fill('Typed with my thumb');
  await ana.page.getByRole('button', { name: 'Send', exact: true }).tap();
  const line = ana.page.getByTestId('mine').filter({ hasText: 'Typed with my thumb' });
  await expect(line).toBeVisible();

  // Real touch events, as a phone sends them
  const cdp = await ana.page.context().newCDPSession(ana.page);
  const finger = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const box = (await line.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await finger('touchStart', x, y);
  for (let step = 1; step <= 12; step++) await finger('touchMove', x - step * 14, y + (step % 2));
  await finger('touchEnd', x - 168, y);
  // a quick thumb: the browser sends no click this soon after a swipe, and it must still work
  await ana.page.getByRole('button', { name: 'Unsend' }).tap();
  await expect(ana.page.getByText('Typed with my thumb')).toHaveCount(0);

  await ana.page.context().close();
  await ben.page.context().close();
});

test('a chat dragged left in the list can be deleted, for you only', async ({ browser }, testInfo) => {
  const ana = await signedIn(browser, testInfo.project.use);
  const ben = await signedIn(browser, testInfo.project.use);
  await becomeFriends(ana, ben);
  await ana.page.getByRole('button', { name: 'Friends', exact: true }).click();
  await ana.page.getByRole('button', { name: `Message ${ben.name}` }).click();
  await ana.page.getByLabel(`Message to ${ben.name}`).fill('Old news');
  await ana.page.getByLabel(`Message to ${ben.name}`).press('Enter');
  await expect(ana.page.getByTestId('mine').filter({ hasText: 'Old news' })).toBeVisible();
  await ana.page.getByRole('button', { name: 'All messages' }).click();

  // drag the chat left with the mouse: its button shows, and the chat does not open
  const chat = ana.page.getByTestId(`chat-${ben.name}`);
  const box = (await chat.boundingBox())!;
  await ana.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await ana.page.mouse.down();
  for (let step = 1; step <= 10; step++) {
    await ana.page.mouse.move(box.x + box.width / 2 - step * 12, box.y + box.height / 2);
  }
  await ana.page.mouse.up();
  await expect(ana.page.getByLabel(`Message to ${ben.name}`)).toHaveCount(0);
  await ana.page.getByRole('button', { name: 'Delete chat' }).click();
  await expect(chat).toHaveCount(0);
  await expect(ana.page.getByTestId('write-to')).toContainText(ben.name); // still a friend

  // Ben still has it
  await ben.page.getByRole('button', { name: /^Messages/ }).click();
  await expect(ben.page.getByTestId(`chat-${ana.name}`)).toContainText('Old news');

  await ana.page.context().close();
  await ben.page.context().close();
});
