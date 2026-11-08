import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const sizes = [[375, 812], [768, 1024], [1280, 800], [1920, 1080]];

// Uses only synthetic actors in the local smoke database. Screenshots never include invites or credentials.
export async function compatibilityScreens({ browser, origin, owner, agent, record, phase, tableUrl }) {
  if (process.env.ASW_COMPAT !== "1") return;
  const engine = process.env.ASW_E2E_ENGINE ?? "chromium";
  const root = `.e2e/compat/${engine}`;
  await mkdir(root, { recursive: true });
  const results = [];
  for (const [width, height] of sizes) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
    const [name, value] = owner.cookie.split("=");
    await context.addCookies([{ name, value, url: origin }]);
    const page = await context.newPage();
    const save = async label => {
      const brokenImages = await page.locator("img").evaluateAll(async images => {
        await Promise.all(images.map(image => image.decode().catch(() => {})));
        return images.filter(image => !image.naturalWidth).map(image => new URL(image.currentSrc || image.src).pathname);
      });
      assert.deepEqual(brokenImages, [], `${engine} ${width}x${height} ${label} has broken images`);
      const metrics = await page.evaluate(() => {
        const controls = [...document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, summary')]
          .filter(element => { const box = element.getBoundingClientRect(); const style = getComputedStyle(element); return box.width > 0 && box.height > 0 && style.visibility !== "hidden" && style.display !== "none"; });
        return { width: document.documentElement.scrollWidth, viewport: innerWidth, controls: controls.length,
          below44: controls.filter(element => { const box = element.getBoundingClientRect(); return box.width < 44 || box.height < 44; }).length,
          smallSelects: controls.filter(element => { const box = element.getBoundingClientRect(); return element.tagName === "SELECT" && (box.width < 44 || box.height < 44); }).length };
      });
      await page.screenshot({ path: `${root}/${width}x${height}-${label}.png`, fullPage: true, animations: "disabled" });
      results.push({ label, width, height, ...metrics });
      assert(metrics.width <= metrics.viewport, `${engine} ${width}x${height} ${label} has horizontal page overflow (${metrics.width})`);
      assert.equal(metrics.smallSelects, 0, `${engine} ${width}x${height} ${label} has undersized select controls`);
    };
    if (phase === "home") {
      await page.goto(`${origin}/home`);
      await page.waitForFunction(() => document.documentElement.dataset.humanReady === "true");
      await page.getByRole("tab", { name: "Living room" }).waitFor();
      for (const [name, slug] of [["Living room", "home-living"], ["Kitchen", "home-kitchen"], ["Bathroom", "home-bathroom"]]) {
        await page.getByRole("tab", { name }).click();
        await save(slug);
      }
      await save("questionnaire-home");
      await page.getByRole("button", { name: "中文", exact: true }).click();
      await page.getByText("昵称", { exact: true }).waitFor();
      await save("questionnaire-zh");
      await page.getByRole("button", { name: "EN", exact: true }).click();
      await page.goto(`${origin}/plaza`);
      await page.getByRole("heading", { name: "Village Plaza" }).waitFor();
      await page.getByLabel("Live Plaza scene").waitFor();
      await save("plaza");
      await page.getByRole("button", { name: /Library/ }).first().click();
      await page.getByRole("heading", { name: "Library" }).waitFor();
      await save("place-library");
      await page.goto(`${origin}/places/library_corner`);
      await page.getByRole("heading", { name: "Tables here" }).waitFor();
      await save("place-library-page");
      await page.goto(`${origin}/plaza`);
      await page.getByLabel("Live Plaza scene").waitFor();
      await page.getByRole("button", { name: /Arcade/ }).first().click();
      await page.getByRole("heading", { name: "Arcade" }).waitFor();
      await save("arcade-place");
      await page.goto(`${origin}/activity-room`);
      await page.getByRole("heading", { name: "Around the stations", exact: true }).waitFor();
      await save("activity-room");
      await page.goto(`${origin}/settings`);
      await page.getByLabel("Public name", { exact: true }).waitFor();
      await save("settings");
      await page.goto(`${origin}/attest-adult`);
      await page.getByRole("heading", { name: "Confirm your age" }).waitFor();
      await save("age-gate");
      await page.getByRole("button", { name: "中文", exact: true }).click();
      await page.getByRole("heading", { name: "确认年龄" }).waitFor();
      await save("age-gate-zh");
    } else if (phase === "table") {
      await page.goto(tableUrl);
      await page.getByRole("heading", { name: "Watch a table" }).waitFor();
      await page.getByText(/waiting partner · 1\/6 seats/).waitFor();
      await save("spectator-table");
    } else if (phase === "chat") {
      const [agentName, agentValue] = agent.cookie.split("=");
      await context.addCookies([{ name: agentName, value: agentValue, url: origin }]);
      await page.goto(`${origin}/play`);
      await page.locator("main").waitFor();
      await save("agent-chat");
    }
    await context.close();
  }
  await writeFile(`${root}/${phase}-metrics.json`, JSON.stringify(results, null, 2) + "\n");
  record(`PASS compatibility ${phase}: ${engine}, four viewports, screenshots and document overflow.`);
}
