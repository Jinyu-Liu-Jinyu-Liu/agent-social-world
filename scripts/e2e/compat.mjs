import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const sizes = [[375, 812], [768, 1024], [1280, 800], [1920, 1080]];

// Only synthetic actors and local state are captured; invite and session secrets stay out of images.
export async function compatibilityScreens({ browser, origin, owner, agent, record, phase, tableUrl, chatUrl }) {
  if (process.env.ASW_COMPAT !== "1") return;
  const engine = process.env.ASW_E2E_ENGINE ?? "chromium";
  const root = `.e2e/compat-shell/${engine}`;
  await mkdir(root, { recursive: true });
  const results = [];
  const persist = () => writeFile(`${root}/${phase}-metrics.json`, JSON.stringify(results, null, 2) + "\n");
  try {
    for (const [width, height] of sizes) {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
      try {
        const split = owner.cookie.indexOf("=");
        await context.addCookies([{ name: owner.cookie.slice(0, split), value: owner.cookie.slice(split + 1), url: origin }]);
        const page = await context.newPage();
        const pendingApi = new Map();
        const navigationPaths = [], apiFailures = [];
        page.on("request", request => { const path = new URL(request.url()).pathname; if (path.startsWith("/api/")) pendingApi.set(request, `${request.method()} ${path}`); });
        page.on("requestfinished", request => pendingApi.delete(request));
        page.on("requestfailed", request => pendingApi.delete(request));
        page.on("framenavigated", frame => { if (frame === page.mainFrame()) navigationPaths.push(new URL(frame.url()).pathname); });
        page.on("response", response => { const path = new URL(response.url()).pathname; if (path.startsWith("/api/") && response.status() >= 400) apiFailures.push(`${response.status()} ${path}`); });
        const save = async label => {
          // A sprite may change src while decode() is pending. Wait for the
          // currently visible images to settle before sampling their dimensions.
          await page.waitForFunction(() => [...document.images].filter(image => image.getBoundingClientRect().width && image.getBoundingClientRect().height && getComputedStyle(image).visibility !== "hidden" && image.closest('[hidden]') === null).every(image => image.complete && image.naturalWidth > 0));
          const metrics = await page.evaluate(async () => {
            const images = [...document.images].filter(image => image.getBoundingClientRect().width && image.getBoundingClientRect().height && getComputedStyle(image).visibility !== "hidden" && image.closest('[hidden]') === null);
            await Promise.all(images.map(image => image.decode().catch(() => {})));
            const controls = [...document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, summary')].filter(element => { const box = element.getBoundingClientRect(), style = getComputedStyle(element); return box.width > 0 && box.height > 0 && style.visibility !== "hidden" && style.display !== "none" && !element.closest('[hidden], [inert]'); });
            const stage = document.querySelector('.world-stage')?.getBoundingClientRect();
            const unlabeled = controls.filter(element => {
              const tag = element.tagName, label = element.getAttribute('aria-label') || element.getAttribute('aria-labelledby') || element.getAttribute('title');
              if (label) return false;
              if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return !element.textContent.trim();
              return !element.labels?.length;
            }).map(element => `${element.tagName.toLowerCase()}${element.getAttribute('type') ? `[${element.getAttribute('type')}]` : ''}`);
            const parse = color => { const parts = color.match(/[\d.]+/g)?.map(Number); return parts && parts.length >= 3 ? [parts[0], parts[1], parts[2], parts[3] ?? 1] : null; };
            const luminance = rgb => { const values = rgb.slice(0, 3).map(value => { const c = value / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2]; };
            const ratios = [...document.querySelectorAll('.game-rail button, .game-dock button, .game-identity, .game-clock, .game-toast, .game-scene-trigger, .game-panel:not([hidden]), .game-close')].flatMap(element => {
              const box = element.getBoundingClientRect(); if (!box.width || !box.height || element.closest('[hidden]')) return [];
              const style = getComputedStyle(element), foreground = parse(style.color), background = parse(style.backgroundColor);
              if (!foreground || !background || background[3] === 0) return [];
              return [0, 255].map(under => { const mixed = background.slice(0, 3).map(value => value * background[3] + under * (1 - background[3])); const a = luminance(foreground), b = luminance(mixed); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); });
            });
            return { viewport: innerWidth, documentWidth: document.documentElement.scrollWidth, brokenImages: images.filter(image => !image.naturalWidth).map(image => new URL(image.currentSrc || image.src).pathname), controls: controls.length, unlabeled, below44: controls.filter(element => { const box = element.getBoundingClientRect(); return box.width < 44 || box.height < 44; }).length, smallSelects: controls.filter(element => { const box = element.getBoundingClientRect(); return element.tagName === "SELECT" && (box.width < 44 || box.height < 44); }).length, minimumShellContrast: ratios.length ? Math.min(...ratios) : null, stage: stage && { x: stage.x, y: stage.y, width: stage.width, height: stage.height } };
          });
          await page.screenshot({ path: `${root}/${width}x${height}-${label}.png`, fullPage: true, animations: "disabled" });
          results.push({ label, width, height, ...metrics });
          await persist();
          assert.deepEqual(metrics.brokenImages, [], `${engine} ${width}x${height} ${label}: broken images`);
          assert(metrics.documentWidth <= metrics.viewport, `${engine} ${width}x${height} ${label}: horizontal overflow`);
          assert.equal(metrics.smallSelects, 0, `${engine} ${width}x${height} ${label}: select target below 44px`);
          assert(metrics.minimumShellContrast === null || metrics.minimumShellContrast >= 4.5, `${engine} ${width}x${height} ${label}: shell text contrast below 4.5`);
        };
        if (phase === "home") {
          await page.goto(`${origin}/home`);
          await page.waitForFunction(() => document.documentElement.dataset.humanReady === "true");
          await page.getByRole("region", { name: "Living room", exact: true }).waitFor();
          await save("home-living");
          const collision = await page.evaluate(() => {
            const doors = [...document.querySelectorAll('[data-room-door]')];
            const rail = [...document.querySelectorAll('.game-rail button')];
            return doors.some(door => { const a = door.getBoundingClientRect(); return rail.some(item => { const b = item.getBoundingClientRect(); return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; }); });
          });
          assert.equal(collision, false, `${engine} ${width}x${height}: room door overlaps navigation`);
          const railClipped = await page.evaluate(() => { const stage = document.querySelector('.world-stage').getBoundingClientRect(); return [...document.querySelectorAll('.game-rail button')].some(item => { const box = item.getBoundingClientRect(); return box.top < stage.top || box.bottom > stage.bottom; }); });
          assert.equal(railClipped, false, `${engine} ${width}x${height}: navigation clipped by stage`);
          const map = page.getByRole("button", { name: "Map", exact: true });
          await map.focus(); await map.click();
          const panel = page.getByLabel("map panel");
          await panel.getByRole("button", { name: /Kitchen/ }).click();
          await page.getByRole("region", { name: "Kitchen", exact: true }).waitFor();
          await page.getByRole("button", { name: "Fridge", exact: true }).click();
          await page.getByRole("region", { name: "Fridge details" }).waitFor();
          await save("home-kitchen");
          await page.getByRole("button", { name: "Go to Bathroom" }).click();
          await page.getByRole("region", { name: "Bathroom", exact: true }).waitFor();
          await save("home-bathroom");
          await page.getByRole("button", { name: "Go to Living room" }).click();
          await page.getByRole("region", { name: "Living room", exact: true }).waitFor();
          // Repeated real interactions check the state transition instead of retrying a timeout.
          for (let attempt = 0; attempt < 5; attempt++) {
            await page.getByRole("button", { name: "Go to Kitchen" }).click();
            await page.getByRole("region", { name: "Kitchen", exact: true }).waitFor();
            await page.getByRole("button", { name: "Fridge", exact: true }).click();
            await page.getByRole("region", { name: "Fridge details" }).waitFor();
            await page.getByRole("button", { name: "Go to Living room" }).click();
            await page.getByRole("region", { name: "Living room", exact: true }).waitFor();
          }
          await map.focus(); await map.click();
          await panel.getByRole("button", { name: /Kitchen/ }).waitFor();
          await page.keyboard.press("Escape");
          await page.waitForFunction(() => document.activeElement?.textContent?.includes("Map"));
          await page.getByRole("button", { name: "Cards", exact: true }).click();
          await page.getByText("Nickname", { exact: true }).waitFor();
          await save("questionnaire");
          await page.getByLabel("Menu", { exact: true }).click();
          await page.getByRole("button", { name: "中文", exact: true }).click();
          await page.getByText("昵称", { exact: true }).waitFor();
          await page.getByLabel("菜单", { exact: true }).click();
          await save("questionnaire-zh");
          await page.getByLabel("菜单", { exact: true }).click();
          await page.getByRole("button", { name: "EN", exact: true }).click();
          await page.waitForFunction(() => document.documentElement.lang === "en");
          try { await page.goto(`${origin}/plaza`); await page.getByLabel("Live Plaza scene").waitFor(); }
          catch (error) {
            await page.screenshot({ path: `${root}/${width}x${height}-plaza-failure.png`, fullPage: true }).catch(() => {});
            console.error(`Plaza load diagnostic: ${JSON.stringify(await page.evaluate(() => ({ language: document.documentElement.lang, scenes: document.querySelectorAll('[data-plaza-scene]').length, alerts: document.querySelectorAll('[role="alert"]').length })))}`);
            console.error(`Pending API paths: ${JSON.stringify([...pendingApi.values()])}`);
            console.error(`Navigation paths: ${JSON.stringify(navigationPaths)}; failed API paths: ${JSON.stringify(apiFailures)}`);
            throw error;
          }
          await save("plaza");
          await page.getByRole("button", { name: "Plaza & places" }).click();
          await page.getByRole("button", { name: /Library/ }).first().click();
          await page.getByRole("heading", { name: "Library", exact: true }).waitFor();
          await save("place-preview");
          await page.goto(`${origin}/places/library_corner`);
          await page.getByRole("button", { name: "Place & tables" }).click();
          await page.getByRole("heading", { name: "Tables here" }).waitFor();
          await save("place-page");
          await page.goto(`${origin}/places/arcade`);
          await page.getByRole("button", { name: "Place & tables" }).click();
          await page.getByRole("heading", { name: "Arcade", exact: true }).first().waitFor();
          await save("arcade-place");
          await page.goto(`${origin}/activity-room`);
          await page.getByLabel("Activity Room illustration").waitFor();
          await save("activity-room");
          await page.getByRole("button", { name: "Activity details" }).click();
          await page.getByRole("heading", { name: "Around the stations" }).waitFor();
          await save("activity-details");
          await page.goto(`${origin}/settings`);
          await page.getByLabel("Public name", { exact: true }).waitFor();
          await save("settings");
          await page.goto(`${origin}/attest-adult`);
          await page.getByRole("heading", { name: "Confirm your age" }).waitFor();
          await save("age-gate");
          await page.goto(`${origin}/privacy`);
          await page.getByRole("heading", { name: "Privacy", exact: true }).waitFor();
          await page.getByRole("button", { name: "中文", exact: true }).click();
          await page.getByRole("heading", { name: "隐私", exact: true }).waitFor();
          await save("privacy-zh");
          await page.goto(`${origin}/how-it-works`);
          await page.getByRole("heading", { name: "怎么玩", exact: true }).waitFor();
          await page.getByRole("heading", { name: "创建你的小屋", exact: true }).waitFor();
          await save("how-it-works-zh");
        } else if (phase === "table") {
          await page.goto(tableUrl);
          await page.getByRole("heading", { name: "Watch a table" }).waitFor();
          await page.getByText(/waiting partner · 1\/6 seats/).waitFor();
          await save("spectator-table");
        } else if (phase === "chat") {
          await page.goto(`${origin}/home`);
          await page.waitForFunction(() => document.documentElement.dataset.humanReady === "true");
          await page.getByRole("button", { name: "More", exact: true }).click();
          await page.getByRole("heading", { name: "Conversations" }).waitFor();
          await save("human-conversations");
          assert(agent.cookie, "A browser agent session is required for chat screenshots");
          const index = agent.cookie.indexOf("=");
          await context.addCookies([{ name: agent.cookie.slice(0, index), value: agent.cookie.slice(index + 1), url: origin }]);
          await page.goto(chatUrl ?? `${origin}/play`);
          await page.locator("main").waitFor();
          await save("agent-chat");
        }
      } finally { await context.close(); }
    }
    record(`PASS shell compatibility ${phase}: ${engine}, four viewports; five kitchen cycles per viewport where applicable.`);
  } finally { await persist(); }
}
