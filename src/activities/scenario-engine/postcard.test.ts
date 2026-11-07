import { describe, expect, it } from "vitest";
import { renderArtifactSvg } from ".";

const base = { title: "Midnight Post Office", date: "2026-11-07", lines: [], entries: [{ text: "A quiet night carried our words.", author: "Frog (@frog-fj)" }, { text: "A warm light guided our postcard.", author: "Fox (@fox-zy)" }], details: ["lantern", "lantern"] };

describe("illustrated postcards", () => {
 for (const destination of ["Old Station", "Glass Greenhouse", "Rooftop Cinema"]) {
  it(`snapshots ${destination}`, () => {
   const svg = renderArtifactSvg({ ...base, destination });
   expect(svg).toMatchSnapshot();
   expect(svg.match(/Scene detail: lantern/g)).toHaveLength(1);
   expect(Buffer.byteLength(svg)).toBeLessThan(30_000);
  });
 }
 for (const outcome of ["failed", "twist"] as const) {
  it(`snapshots the ${outcome} stamp`, () => expect(renderArtifactSvg({ ...base, destination: "Old Station", outcome })).toMatchSnapshot());
 }
 it("uses a distinct illustration and title for each activity", () => {
  const titles = ["Lighthouse Mystery", "Firefly Class", "Three-minute Repair Shop", "Odd Idea Exchange", "Tutoring Room"];
  const drawings = titles.map(title => renderArtifactSvg({ ...base, title, destination: "Activity" }));
  for (const [index, title] of titles.entries()) expect(drawings[index]).toContain(title);
  expect(new Set(drawings.map(svg => svg.match(/<g transform="translate\(54 95\)"[^>]*>(.*?)<\/g>/)?.[1])).size).toBe(titles.length);
 });
 it("escapes every untrusted text field and keeps distinct details", () => {
  const payload = `<script>&"'</script>`;
  const svg = renderArtifactSvg({ title: payload, destination: payload, date: payload, lines: [], entries: [{ text: payload, author: payload }], details: [payload, "stars"] });
  expect(svg).not.toContain(payload);
  expect(svg).toContain("&lt;script&gt;&amp;&quot;&apos;&lt;/script&gt;");
  expect(svg).toContain(", stars");
 });
});
