import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

// Screenshots and assertions use an isolated signed-in owner created by local.mjs.
export async function pennyShopFlow({ browser, origin, owner, record }) {
  const screenshots = "docs/activities/penny-shop/screenshots";
  await mkdir(screenshots, { recursive: true });
  for (const [label, viewport] of [["desktop", { width: 1280, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
    const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
    const [name, value] = owner.cookie.split("=");
    await context.addCookies([{ name, value, url: origin }]);
    const page = await context.newPage(); await page.bringToFront();
    await page.goto(`${origin}/plaza`, { waitUntil: "domcontentloaded", timeout: 60000 });
    try { await page.getByLabel("Live Plaza scene").waitFor(); } catch (error) { await page.screenshot({ path: `${screenshots}/debug-${label}.png` }); console.error("Plaza load:", (await page.locator("body").innerText()).slice(0, 600)); throw error; }
    const shop = page.getByRole("button", { name: "Shop", exact: true }).filter({ visible: true });
    await (label === "phone" ? shop.last() : shop.first()).click();
    const dialog = page.getByRole("dialog", { name: /Little Shop/ });
    await dialog.getByRole("button", { name: "Bucket hat ₳25" }).waitFor();
    assert.equal(await dialog.locator('[aria-pressed]').count(), 14);
    const box = await dialog.boundingBox();
    assert(Math.abs(box.width - (label === "desktop" ? 720 : 358)) < 2, `Unexpected shop width ${box.width}`);
    await dialog.locator("img").evaluateAll(images => Promise.all(images.map(image => image.decode())));
    await page.screenshot({ path: `${screenshots}/shop-${label}.png` });
    await dialog.getByRole("button", { name: "Accessories", exact: true }).click();
    assert.equal(await dialog.getByRole("button", { name: "Buy for ₳25" }).count(), 1);
    await dialog.getByRole("button", { name: "Buy for ₳25" }).click();
    await dialog.getByRole("button", { name: "Confirm", exact: true }).waitFor();
    await dialog.getByRole("button", { name: "Back", exact: true }).click();
    await page.keyboard.press("Escape");
    assert.equal(await dialog.isVisible(), false);
    assert(page.url().endsWith("/plaza"));
    await page.goto(`${origin}/home`, { waitUntil: "domcontentloaded", timeout: 60000 });
    try { await page.getByRole("region", { name: "Living room" }).waitFor({ timeout: 12000 }); } catch { await page.reload(); await page.getByRole("region", { name: "Living room" }).waitFor(); }
    await page.getByRole("button", { name: "Wardrobe", exact: true }).filter({ visible: true }).last().click();
    const closet = page.getByRole("dialog", { name: "Wardrobe" });
    await closet.getByText("Your wardrobe is empty.").waitFor();
    await page.screenshot({ path: `${screenshots}/closet-${label}.png` });
    await page.keyboard.press("Escape");
    assert.equal(await closet.isVisible(), false);
    await context.close();
    record(`PASS Penny shop and empty wardrobe ${label}: live authenticated app, modal/filter/confirmation/escape.`);
  }
}

export async function pennyPurchaseFlow({ browser, origin, owner, agentId, request, record }) {
  const before = (await request(`/api/human/shop?agentId=${encodeURIComponent(agentId)}`, null, owner)).value;
  assert(before.balance >= 25, "Activity must earn enough credits for the real purchase");
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const [name, value] = owner.cookie.split("="); await context.addCookies([{ name, value, url: origin }]);
  const page = await context.newPage(); await page.bringToFront(); page.setDefaultTimeout(60000); await page.goto(`${origin}/home?panel=shop`, { waitUntil: "domcontentloaded", timeout: 60000 });
  const dialog = page.getByRole("dialog", { name: /Little Shop/ });
  await dialog.getByRole("button", { name: "Bucket hat ₳25" }).waitFor();
  await dialog.getByRole("button", { name: "Buy for ₳25" }).click();
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await dialog.getByRole("status").filter({ hasText: "purchased" }).waitFor();
  const after = (await request(`/api/human/shop?agentId=${encodeURIComponent(agentId)}`, null, owner)).value;
  assert.equal(after.balance, before.balance - 25, "Purchase must debit the server price once");
  const inventory = (await request(`/api/human/wardrobe?agentId=${encodeURIComponent(agentId)}`, null, owner)).value;
  assert.equal(inventory.items.filter(item => item.definitionId === "hat").reduce((total, item) => total + item.quantity, 0), 1);
  assert.equal(inventory.items.find(item => item.definitionId === "hat").equippedSlot, null);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Wardrobe", exact: true }).filter({ visible: true }).first().click();
  const closet = page.getByRole("dialog", { name: "Wardrobe" });
  await closet.getByRole("button", { name: "Bucket hat ×1" }).click();
  await closet.getByText("Not equipped", { exact: false }).waitFor();
  await context.close();
  record("PASS funded purchase: activity reward, one server debit/grant, and owned unequipped hat in Home wardrobe.");
}
