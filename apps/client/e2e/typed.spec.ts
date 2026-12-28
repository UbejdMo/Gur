import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { becomeFriends, signedIn, test } from './helpers';

/**
 * Whatever somebody types into a field is only ever text: a name, a message or a code with a script in it does
 * nothing, to nobody. And names are no longer than there is room for, a guest's as well.
 */
const SCRIPT = '<img src=x onerror="window.gotIn=1"><script>window.gotIn=1</script>';
const DATABASE = `'; drop table profiles; --`;
const LONG = 'Bardhyl Krasniqi i Prishtines dhe shoket e tij';

/** Nothing that was typed ran, and nothing of it became a part of the page. */
async function onlyText(page: Page) {
  expect(await page.evaluate(() => 'gotIn' in window)).toBe(false);
  await expect(page.locator('img[src="x"]')).toHaveCount(0);
  expect(
    await page.locator('script').evaluateAll((all) => all.filter((s) => s.textContent.includes('gotIn')).length),
  ).toBe(0);
}

test('a guest has a name too: chosen once, cut to length, without what no name has, and used in both games', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Guest: choose a name' }).click();
  const field = page.getByTestId('guest-name');
  const save = page.getByTestId('guest-panel').getByRole('button', { name: 'Save' });
  await field.fill('★');
  await save.click();
  await expect(page.getByTestId('guest-said')).toHaveText('Please choose a name');

  // typed like a person, the field stops at 16
  await field.fill('');
  await field.pressSequentially(LONG);
  await expect(field).toHaveValue('Bardhyl Krasniqi');
  await save.click();
  await expect(page.getByTestId('guest-said')).toHaveText('Saved. The others will see you as Bardhyl Krasniqi.');
  await testInfo.attach('guest', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Close guest' }).click();
  await expect(page.getByRole('button', { name: 'Guest: Bardhyl Krasniqi' })).toBeVisible();

  // it is there wherever a name is asked for, and after the page was closed
  await page.goto('/friends');
  await expect(page.getByLabel('Your name')).toHaveValue('Bardhyl Krasniqi');
  await page.goto('/pishpirik/online');
  await expect(page.getByLabel('Your name')).toHaveValue('Bardhyl Krasniqi');
  await page.goto('/gur');
  await page.getByRole('button', { name: 'Play online' }).click();
  await expect(page.getByLabel('Your name')).toHaveValue('Bardhyl Krasniqi');
});

test('a script for a name, a code or a line of chat stays text, for whoever sees it', async ({ browser }, testInfo) => {
  const [ana, ben] = [
    await (await browser.newContext(testInfo.project.use)).newPage(),
    await (await browser.newContext(testInfo.project.use)).newPage(),
  ];
  await ana.goto('/friends');
  // past the field's own limit, as a program would
  await ana.getByLabel('Your name').evaluate((input) => input.removeAttribute('maxlength'));
  await ana.getByLabel('Your name').fill(SCRIPT);
  await ana.getByRole('button', { name: 'Create a lobby' }).click();
  const code = (await ana.getByTestId('lobby-code').textContent())!;
  await expect(ana.getByTestId('members')).toContainText('img srcx onerror');

  await ben.goto('/friends');
  // a name that passes for the game itself is refused, in words
  await ben.getByLabel('Your name').fill('Gurik Admin');
  await ben.getByRole('button', { name: 'Join a lobby' }).click();
  await ben.getByLabel('Lobby code').fill(code);
  await ben.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(ben.getByTestId('friends-error')).toHaveText('Please choose another name');
  await ben.getByLabel('Your name').fill(DATABASE.slice(0, 16));
  await ben.getByLabel('Lobby code').fill('<b>"&');
  await ben.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(ben.getByTestId('friends-error')).toHaveText('No lobby has that code. Check it and try again');
  await ben.getByLabel('Lobby code').fill(code);
  await ben.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(ben.getByTestId('members')).toContainText('img srcx onerror');

  await ana.getByRole('button', { name: 'Chat' }).click();
  await ana.getByLabel('Message to the table').fill(SCRIPT);
  await ana.getByLabel('Message to the table').press('Enter');
  await expect(ana.getByTestId('chat-mine')).toContainText(SCRIPT);
  await ben.getByRole('button', { name: 'Chat, 1 unread' }).click();
  await expect(ben.getByTestId('chat-theirs')).toContainText(SCRIPT);
  for (const page of [ana, ben]) await onlyText(page);
});

test('the same with an account: the username, a message to a friend, and looking for one', async ({
  browser,
}, testInfo) => {
  test.setTimeout(60_000);
  const [ana, ben] = [await signedIn(browser, testInfo.project.use), await signedIn(browser, testInfo.project.use)];
  await ana.page.getByRole('button', { name: 'Your profile' }).click();
  await ana.page.getByRole('button', { name: 'Change name' }).click();
  const name = ana.page.getByLabel('New name');
  await name.evaluate((input) => input.removeAttribute('maxlength'));
  for (const [typed, answer] of [
    [SCRIPT, 'A name can have 16 characters at most'],
    ['<b>Ana</b>', 'Use only letters, digits and _ (no spaces)'],
    [DATABASE.slice(0, 15), 'Use only letters, digits and _ (no spaces)'],
    [LONG.replaceAll(' ', '_'), 'A name can have 16 characters at most'],
    ['Ab', 'A name needs at least 3 characters'],
  ] as const) {
    await name.fill(typed);
    await ana.page.getByRole('button', { name: 'Save' }).click();
    await expect(ana.page.getByTestId('account-error')).toHaveText(answer);
  }
  await ana.page.getByRole('button', { name: 'Cancel' }).click();
  await expect(ana.page.getByTestId('account-name')).toHaveText(ana.name);
  await ana.page.getByRole('button', { name: 'Close profile' }).click();

  await ana.page.getByRole('button', { name: 'Friends', exact: true }).click();
  await ana.page.getByLabel('Username or ID').fill(`' or 1=1 --`);
  await ana.page.getByRole('button', { name: 'Send request' }).click();
  await expect(ana.page.getByTestId('people-message')).toHaveText('Nobody has that name or ID');
  await ana.page.getByRole('button', { name: 'Close friends' }).click();

  await becomeFriends(ana, ben);
  await ana.page.getByRole('button', { name: 'Friends', exact: true }).click();
  await ana.page.getByRole('button', { name: `Message ${ben.name}` }).click();
  const box = ana.page.getByLabel(`Message to ${ben.name}`);
  await box.fill(SCRIPT);
  await box.press('Enter');
  await expect(ana.page.getByTestId('mine')).toHaveText(new RegExp(SCRIPT.slice(0, 12)));
  await ben.page.getByRole('button', { name: /^Messages, 1 unread/ }).click();
  await expect(ben.page.getByTestId('conversations')).toContainText(SCRIPT);
  await ben.page.getByTestId(`chat-${ana.name}`).click();
  await expect(ben.page.getByTestId('theirs')).toContainText(SCRIPT);
  for (const { page } of [ana, ben]) await onlyText(page);
});
