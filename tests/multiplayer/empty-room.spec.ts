import { expect, test, type Page } from '@playwright/test';
import { roomMenu, leaveRoom } from './header.ts';

async function ready(page: Page) {
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => {
    const path = '/src/features/room/roomStore.ts';
    return !!(await import(path)).useRoomStore.getState().uid;
  }), { timeout: 30000 }).toBe(true);
}

// A host who creates a room ahead of the meeting and steps out must find it
// still open: the last person leaving used to delete it on Firebase, so it
// showed as closed in everyone's recent rooms and the shared link was dead.
test('a room everyone has left stays open and can be rejoined', async ({ browser }) => {
  const contexts = await Promise.all([browser.newContext(), browser.newContext()]);
  try {
    const [host, guest] = await Promise.all(contexts.map(c => c.newPage()));
    await Promise.all([ready(host), ready(guest)]);
    await host.getByLabel('Your name', { exact: true }).fill('Casey');
    await host.getByRole('button', { name: 'Create a room' }).click();
    await host.getByRole('button', { name: 'Create room', exact: true }).click();
    await expect(roomMenu(host)).toBeVisible();
    const code = await host.evaluate(async () => {
      const path = '/src/features/room/roomStore.ts';
      return (await import(path)).useRoomStore.getState().roomCode as string;
    });

    await leaveRoom(host);
    // Back on the join screen first: until the leave lands, the address bar
    // still carries ?room=, and reloading then rejoins through the link.
    await expect(host).not.toHaveURL(/room=/);
    await host.reload();
    const card = host.getByRole('button', { name: new RegExp(`Rejoin room ${code}`) });
    await expect(card).toBeVisible();
    await expect(host.getByRole('button', { name: new RegExp(`Room ${code} is closed`) })).toHaveCount(0);

    // Someone else can still come in by the code, and so can the host.
    await guest.getByLabel('Your name', { exact: true }).fill('Guest');
    await guest.getByLabel('Room code', { exact: true }).fill(code);
    await guest.getByRole('button', { name: 'Join room', exact: true }).click();
    await expect(roomMenu(guest)).toBeVisible();
    await card.click();
    await expect(host.getByText('Guest', { exact: true })).toBeVisible();
    await expect(guest.getByText('Casey', { exact: true })).toBeVisible();
    await Promise.all([host, guest].map(p => leaveRoom(p)));
  } finally { await Promise.all(contexts.map(c => c.close())); }
});

test('an invite opens for a new guest and rejoins a returning guest', async ({ browser }) => {
  const host = await browser.newPage();
  const guest = await browser.newPage();
  try {
    await ready(host);
    await host.getByLabel('Your name', { exact: true }).fill('Casey');
    await host.getByRole('button', { name: 'Create a room' }).click();
    await host.getByLabel(/Team name/).fill('Orchard');
    await host.getByRole('button', { name: 'Create room', exact: true }).click();
    await expect(roomMenu(host)).toBeVisible();
    // Capture the actual link without replacing the developer's clipboard.
    await host.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {
        value: async (text: string) => { document.body.dataset.invite = text; },
      });
    });
    await host.getByRole('button', { name: /Copy shareable invite link/ }).click();
    const link = (await host.locator('body').getAttribute('data-invite'))!;
    const code = new URL(link).searchParams.get('room')!;
    expect(code).toBeTruthy();
    await guest.goto(link);
    const codeInput = guest.getByLabel('Room code', { exact: true });
    await expect(codeInput).toHaveValue(code);
    await guest.reload();
    await expect(codeInput).toHaveValue(code);
    await guest.getByRole('button', { name: 'Create a room' }).click();
    await guest.getByRole('button', { name: 'Join a room' }).click();
    await expect(codeInput).toHaveValue(code);
    await guest.getByLabel('Your name', { exact: true }).fill('Robin');
    await guest.getByRole('button', { name: 'Join room', exact: true }).click();
    await expect(host.getByText('Robin', { exact: true })).toBeVisible();
    await expect(guest.getByText('Orchard', { exact: true })).toBeVisible();
    await leaveRoom(guest);
    await expect(guest).not.toHaveURL(/room=/);
    await guest.goto(link);
    await expect(roomMenu(guest)).toBeVisible();
    await expect(guest.getByText('Casey', { exact: true })).toBeVisible();
    await leaveRoom(guest);
    await leaveRoom(host);
  } finally { await Promise.all([host.close(), guest.close()]); }
});
