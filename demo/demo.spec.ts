import { readFile } from 'node:fs/promises';
import { test, type Locator, type Page } from '@playwright/test';

// Note: the tour writes to the database (picks a screening, RSVPs, sends a friend request,
// switches Alice to French). Re-seed before each take: podman restart development-backend
const USER = process.env.DEMO_USER ?? 'alice_admin';
const PASS = process.env.DEMO_PASS ?? '123456';

// ---------- Pacing helpers: change the numbers here to change the rhythm of the film ----------

const SPEED = 2;            // 1 = slow walkthrough, 2 = twice as fast; every delay below is divided by it
const READ = 3000 / SPEED;  // time to look at a page after it opens
const BEAT = 1200 / SPEED;  // short pause between two actions on the same page
const TYPE = 110 / SPEED;   // ms per key when typing

const pause = (page: Page, ms = BEAT) => page.waitForTimeout(ms);

// Scrolls in small steps so the motion is smooth on video
const scroll = async (page: Page, px: number) => {
  const steps = 15;
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, px / steps);
    await page.waitForTimeout(40 / SPEED);
  }
  await pause(page);
};

// Glides the visible cursor to the element, then clicks it
const click = async (page: Page, target: Locator) => {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: Math.round(25 / SPEED) });
  await pause(page, 300 / SPEED);
  await target.click();
};

const type = async (page: Page, target: Locator, text: string) => {
  await click(page, target);
  await target.pressSequentially(text, { delay: TYPE });
  await pause(page, 600 / SPEED);
};

// Navbar links are matched by address, not text: an unread badge renames "Notifications" to "Notifications New"
const nav = async (page: Page, path: string) => {
  await click(page, page.locator(`nav a[href="${path}"]`).first());
  await pause(page, READ);
};

// The GDPR export is a file download, invisible on video: lay its JSON over the page,
// scroll through it, then take it away
const showData = async (page: Page, json: string) => {
  await page.evaluate((text) => {
    const box = document.createElement('pre');
    box.id = 'demo-export';
    box.textContent = text;
    Object.assign(box.style, {
      position: 'fixed', inset: '80px 15%', zIndex: '2147483646', overflow: 'auto', margin: '0',
      padding: '24px', background: '#1e1e1e', color: '#d4d4d4', font: '14px/1.5 monospace',
      borderRadius: '12px', boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
    });
    document.body.appendChild(box);
  }, json);
  await pause(page, READ);
  const vp = page.viewportSize() ?? { width: 1500, height: 1200 };
  await page.mouse.move(vp.width / 2, vp.height / 2);   // wheel events go to what is under the mouse
  await scroll(page, 1200);
  await scroll(page, 1200);
  await page.evaluate(() => document.getElementById('demo-export')?.remove());
  await pause(page);
};

// Playwright's video does not show the mouse: draw a dot that follows it and shrinks on click
const showCursor = (page: Page) =>
  page.addInitScript(() => {
    const add = () => {
      const c = document.createElement('div');
      Object.assign(c.style, {
        position: 'fixed', left: '-100px', top: '-100px', width: '24px', height: '24px',
        margin: '-12px 0 0 -12px', borderRadius: '50%', pointerEvents: 'none', zIndex: '2147483647',
        background: 'rgba(200, 70, 40, 0.30)', border: '2px solid rgba(200, 70, 40, 0.9)',
        transition: 'transform 0.15s',
      });
      document.documentElement.appendChild(c);
      addEventListener('mousemove', (e) => { c.style.left = `${e.clientX}px`; c.style.top = `${e.clientY}px`; }, true);
      addEventListener('mousedown', () => { c.style.transform = 'scale(0.6)'; }, true);
      addEventListener('mouseup', () => { c.style.transform = ''; }, true);
    };
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', add);
    else add();
  });

// ---------- The tour ----------

test('cineclub demo', async ({ page }) => {
  await showCursor(page);

  // 1. Landing page, logged out
  await page.goto('/');
  await pause(page, READ);
  await scroll(page, 400);

  // 2. Sign in
  await nav(page, '/signin');
  await type(page, page.locator('#identifier'), USER);
  await type(page, page.locator('#password'), PASS);
  await click(page, page.getByRole('button', { name: 'Sign In', exact: true }));
  await page.waitForURL('**/');
  await pause(page, READ);
  await scroll(page, 500);

  // 3. Admin: browse the live cinema feed, open the 3rd film, pick its 4th screening (the club has 5, now 6)
  await nav(page, '/select-movies');
  await scroll(page, 600);
  await click(page, page.locator('a[href^="/movies/"]').nth(2));
  await pause(page, READ);
  await scroll(page, 500);
  const slots = page.locator('main li button');   // one "Create Event" button per screening
  const slot = slots.nth(Math.min(3, (await slots.count()) - 1));   // 4th, or the last one if fewer
  await click(page, slot);
  await pause(page, READ);

  // 4. Notifications: club picks, friends going, friend requests
  await nav(page, '/notifications');
  await scroll(page, 400);

  // 5. Friends: accept a request, search someone, open a friend's profile
  await nav(page, '/friends');
  await click(page, page.getByRole('tab', { name: /Friend Requests/ }));
  await pause(page);
  await click(page, page.getByRole('button', { name: 'Accept', exact: true }).first());
  await pause(page);
  await click(page, page.getByRole('tab', { name: /Add Friends/ }));
  await type(page, page.getByPlaceholder('Enter username or display name...'), 'claire');
  await click(page, page.getByRole('button', { name: 'Search', exact: true }));
  await pause(page);
  await click(page, page.getByRole('button', { name: 'Add Friend', exact: true }).first());
  await pause(page, READ);
  await click(page, page.getByRole('tab', { name: /My Friends/ }));
  await pause(page);
  await click(page, page.locator('a[href^="/users/"]').first());
  await pause(page, READ);

  // 6. My screenings: upcoming, history, then one screening
  await nav(page, '/screenings');
  await click(page, page.getByRole('tab', { name: /History/ }));
  await pause(page);
  await click(page, page.getByRole('tab', { name: /Upcoming/ }));
  await pause(page);
  await click(page, page.locator('a[href^="/screenings/"]').first());
  await pause(page, READ);
  // Trailer: only shown when the browser can play the file. Click to play, watch 5 s, pause.
  const trailer = page.locator('main video');
  if (await trailer.isVisible()) {
    await click(page, trailer);
    if (await trailer.evaluate((v: HTMLVideoElement) => v.paused)) {
      await trailer.evaluate((v: HTMLVideoElement) => { v.muted = true; return v.play(); });
    }
    await page.waitForTimeout(5000);   // real time: not divided by SPEED
    await trailer.evaluate((v: HTMLVideoElement) => v.pause());
    await pause(page);
  }
  const rsvp = page.getByRole('button', { name: 'RSVP', exact: true });
  if (await rsvp.isVisible()) {
    await click(page, rsvp);
    await pause(page);
  }
  await scroll(page, 500);

  // 7. Group chat of that screening
  await click(page, page.getByText('Open chat'));
  await pause(page, READ);
  const group = page.getByPlaceholder('Message the group attendees...');
  await type(page, group, 'See you all there! Popcorn is on me 🍿');
  await group.press('Enter');
  await pause(page, READ);

  // 8. Direct message to Eve
  await click(page, page.getByRole('button', { name: 'Friends DM' }));
  await pause(page);
  await click(page, page.getByRole('button', { name: /Eve Dubois/ }));
  await pause(page, READ);
  const dm = page.getByPlaceholder('Type a message...');
  await type(page, dm, 'Saved you a seat, middle row 😄');
  await dm.press('Enter');
  await pause(page, READ);

  // 9. Calendar
  await nav(page, '/calendar');
  await scroll(page, 400);

  // 10. Own profile, switch the app to French (saved in the profile). From here on, labels are French.
  await nav(page, '/profile');
  await click(page, page.locator('a[href="/profile/edit"]'));
  await pause(page);
  const lang = page.locator('#language');
  await click(page, lang);
  await lang.selectOption('FR');
  await pause(page);
  await click(page, page.getByRole('button', { name: /Save|Enregistrer/ }));
  await pause(page, READ);

  // 11. Security: start 2FA setup to show the QR code, then cancel (nothing is turned on)
  await nav(page, '/profile');
  await click(page, page.locator('a[href="/profile/security"]'));
  await pause(page);
  await click(page, page.getByRole('button', { name: /Enable 2FA|Activer la 2FA/ }));
  await pause(page, READ * 1.5);
  await click(page, page.getByRole('button', { name: /^(Cancel|Annuler)$/ }));
  await pause(page);

  // 12. GDPR: export my data and show what was downloaded, then open the deletion dialog and cancel it
  await nav(page, '/profile');
  await click(page, page.locator('a[href="/profile/privacy"]'));
  await pause(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    click(page, page.getByRole('button', { name: /^(Export|Exporter)$/ })),
  ]);
  await pause(page, READ);
  const json = await readFile(await download.path(), 'utf8');
  await showData(page, json);
  await click(page, page.getByRole('button', { name: /^(Delete|Supprimer)$/ }));
  await pause(page, READ);
  await click(page, page.locator('dialog').getByRole('button', { name: /^(Cancel|Annuler)$/ }));
  await pause(page);

  // 13. Privacy policy and terms, in French, a quick glance each
  await click(page, page.locator('nav a[href="/privacypolicy"]').first());   // footer link
  await pause(page, BEAT);
  await scroll(page, 900);
  await click(page, page.locator('nav a[href="/termsofservice"]').first());  // footer link
  await pause(page, BEAT);
  await scroll(page, 900);

  // 14. Admin: members and system status
  await nav(page, '/admin');
  await scroll(page, 400);
  await click(page, page.getByText(/System status|État du système/));
  await pause(page, READ);
  await scroll(page, 400);

  // 15. Back home, end on a still frame
  await click(page, page.getByRole('link', { name: 'CineClub' }).first());
  await pause(page, READ + 1000);
});
