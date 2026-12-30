import { expect, test, type Browser, type Page } from "@playwright/test";

// M9 "done when": three simulated players finish a match. Three real browser
// windows, using only what a person can see and click.

const PHONE = { width: 375, height: 740 };
const DESKTOP = { width: 1000, height: 900 };
const ROUNDS = 3;
const POINTS = [15, 8, 0]; // first, second and last of three players
const PENALTY = 3;
const CHARACTERS: Record<string, string> = { Leona: "bunny", Sam: "fox", Ana: "blueberry" };
const WEARING: Record<string, string> = { Leona: "flowers", Sam: "party hat", Ana: "bow tie" };

interface Player {
  name: string;
  page: Page;
}

// Each player gets their own context: separate storage, like another computer.
async function openPlayer(browser: Browser, name: string, viewport: typeof PHONE): Promise<Player> {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await page.goto("/");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel(CHARACTERS[name], { exact: true }).check({ force: true }); // the drawing covers the radio
  await page.getByLabel(WEARING[name], { exact: true }).check({ force: true });
  return { name, page };
}

const seat = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^${name}: `) });
const cardOn = (page: Page, name: string) => seat(page, name).locator(".tile-name").innerText();

async function whoseTurn(players: Player[]): Promise<Player> {
  // wait until exactly one player is told it's their turn
  let current: Player | undefined;
  await expect(async () => {
    const mine = await Promise.all(players.map((p) => p.page.getByText("Your turn!").isVisible()));
    expect(mine.filter(Boolean)).toHaveLength(1);
    current = players[mine.indexOf(true)];
  }).toPass({ timeout: 5000 });
  return current!;
}

async function guess(player: Player, card: string) {
  await player.page.getByRole("button", { name: "Guess", exact: true }).click();
  await player.page.getByRole("button", { name: `Pick ${card}`, exact: true }).click();
  await player.page.getByRole("button", { name: `Guess ${card}`, exact: true }).click();
}

async function expectNoSidewaysScroll(page: Page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(extra).toBeLessThanOrEqual(0);
}

test("three players finish a match", async ({ browser }) => {
  const [leona, sam, ana] = await Promise.all([
    openPlayer(browser, "Leona", DESKTOP),
    openPlayer(browser, "Sam", PHONE),
    openPlayer(browser, "Ana", DESKTOP),
  ]);
  const players = [leona, sam, ana];

  // lobby
  await leona.page.getByRole("button", { name: "Create a room" }).click();
  const code = await leona.page.locator(".room-code").innerText();
  // Sam types the code; Ana opens an invite link, which fills it in
  await sam.page.getByLabel("Room code").fill(code);
  await ana.page.goto(`/?room=${code}`);
  await expect(ana.page.getByLabel("Room code")).toHaveValue(code);
  await ana.page.getByLabel("Your name").fill("Ana");
  for (const p of [sam, ana]) {
    // Join stays off until the page has connected, which takes longer online
    await expect(p.page.getByRole("button", { name: "Join" })).toBeEnabled();
    await p.page.getByLabel("Room code").focus();
    await p.page.keyboard.press("Enter");
    await expect(p.page.getByText("Waiting for the host to start")).toBeVisible();
  }
  await expectNoSidewaysScroll(sam.page);
  await leona.page.getByLabel("Category").selectOption("animals");
  await leona.page.getByRole("slider").fill("5");
  await expect(leona.page.getByText("250 seconds")).toBeVisible();
  await leona.page.getByRole("button", { name: String(ROUNDS), exact: true }).click();
  await leona.page.getByRole("button", { name: "Start game" }).click();

  const total = new Map(players.map((p) => [p.name, 0]));
  const add = (name: string, points: number) => total.set(name, total.get(name)! + points);

  for (let round = 1; round <= ROUNDS; round++) {
    for (const p of players) await expect(p.page.getByText(`Round ${round} of ${ROUNDS}`, { exact: true })).toBeVisible();

    // your own card is a mystery, and others can see it
    for (const p of players) await expect(p.page.locator(".my-card")).toContainText("Your card");
    const cards = new Map<string, string>();
    for (const p of players) cards.set(p.name, await cardOn(players.find((o) => o !== p)!.page, p.name));
    expect(new Set(cards.values()).size).toBe(3);

    if (round === 1) {
      // everyone sees what the others are wearing
      for (const p of players) {
        for (const o of players) {
          if (o !== p) await expect(seat(p.page, o.name).locator(`[data-accessory="${WEARING[o.name]}"]`)).toBeVisible();
        }
      }
      await expectNoSidewaysScroll(sam.page);
      // a flip survives a refresh
      const flipped = sam.page.getByRole("button", { name: "Lion, flipped down" });
      await sam.page.getByRole("button", { name: "Flip down Lion" }).click();
      await expect(flipped).toBeVisible();
      await sam.page.reload();
      await expect(flipped).toBeVisible();
      await expect(sam.page.locator(".my-card")).toContainText("Your card");

      // Reset turns it back up
      await sam.page.getByRole("button", { name: "Reset" }).click();
      await expect(sam.page.getByRole("button", { name: "Flip down Lion" })).toBeEnabled();

      // a wrong guess costs points and passes the turn
      const first = await whoseTurn(players);
      const wrong = cards.get(players.find((p) => p !== first)!.name)!;
      await guess(first, wrong);
      add(first.name, -PENALTY);
      await expect(leona.page.getByText(`${first.name} guessed ${wrong}. Wrong!`)).toBeVisible();
      expect(await whoseTurn(players)).not.toBe(first);
    }

    // two right guesses end the round
    const waiting = new Set(players);
    for (let place = 0; place < 2; place++) {
      const current = await whoseTurn(players);
      waiting.delete(current);
      await guess(current, cards.get(current.name)!);
      add(current.name, POINTS[place]);
      if (place === 0) await expect(current.page.getByText("Your turn!")).toBeHidden();
    }
    expect(waiting.size).toBe(1);

    const heading = round < ROUNDS ? `Round ${round} of ${ROUNDS} results` : "Final leaderboard";
    for (const p of players) {
      await expect(p.page.getByRole("heading", { name: heading })).toBeVisible();
      for (const [name, points] of total) {
        const row = p.page.getByRole("listitem").filter({ hasText: name });
        await expect(row.locator(".ranking-points strong")).toHaveText(String(points));
      }
    }
    await expectNoSidewaysScroll(sam.page);
    if (round < ROUNDS) await leona.page.getByRole("button", { name: "Next round" }).click();
  }

  // the players with the most points are on the podium's top step
  const best = Math.max(...total.values());
  const winners = [...total].filter(([, points]) => points === best).map(([name]) => name);
  for (const p of players) {
    const names = await p.page.locator(".step-1 .step-name").allInnerTexts();
    expect(names.sort()).toEqual(winners.sort());
  }

  // the leaderboard is in order, best first
  const shown = await ana.page.locator(".ranking-points strong").allInnerTexts();
  expect(shown.map(Number)).toEqual([...total.values()].sort((a, b) => b - a));

  await leona.page.getByRole("button", { name: "Play again" }).click();
  await expect(sam.page.getByText("Waiting for the host to start")).toBeVisible();

  // and the next game can use another category
  await leona.page.getByLabel("Category").selectOption("fastfood");
  await expect(sam.page.getByText("Fast food", { exact: true })).toBeVisible();
  await leona.page.getByRole("button", { name: "Start game" }).click();
  for (const p of players) await expect(p.page.getByRole("button", { name: "Flip down Burger King" })).toBeVisible();
});
