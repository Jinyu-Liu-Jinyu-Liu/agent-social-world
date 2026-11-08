import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { ActionTypeSchema } from "../../src/contracts";

const matrix = readFileSync("docs/INTERFACE_MATRIX.md", "utf8");
function routes(dir: string, prefix = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory()
    ? routes(join(dir, entry.name), `${prefix}/${entry.name.replace(/^\[(.+)\]$/, "{$1}")}`)
    : entry.name === "route.ts" ? [prefix] : []);
}
it("inventories every frozen offer type and HTTP operation path", () => {
  for (const type of ActionTypeSchema.options) expect(matrix, type).toMatch(new RegExp(`\\| ${type}(?: /| \\|)`));
  for (const path of routes("src/app").filter(path => /^\/(?:api|oauth|\.well-known|play)(?:\/|$)/.test(path))) expect(matrix, path).toContain(`\`${path}\``);
});
it("keeps matrix coverage counts reproducible", () => {
  const cells = matrix.split("\n").filter(line => line.startsWith("| ") && /[SP]\/[^/]+\/D/.test(line)).flatMap(line => line.split("|").slice(2, 13).map(c => c.trim()));
  const supported = cells.filter(c => c.startsWith("S/")).length;
  const tested = cells.filter(c => c.includes("/T/")).length;
  const documented = cells.filter(c => c.endsWith("/D")).length;
  expect(matrix).toContain(`Supported: **${supported}**`);
  expect(matrix).toContain(`automated evidence: **${tested}**`);
  expect(matrix).toContain(`documented: **${documented}**`);
});
