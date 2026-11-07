import { expect, test } from "vitest";
import { violations } from "./boundaries";
import config from "../ownership.json";
test("enforces ownership, lead rules, unknown owners and explicit override", () => {
 const files = ["src/server/db/client.ts", "src/server/safety/a.ts", "src/contracts/a.ts", "package.json", "src/app/play/page.tsx"];
 expect(violations(files, "ruize", config)).toEqual(files.slice(2));
 expect(violations(files, "jl", config)).toEqual([]);
 expect(violations(files, "penny", config, true)).toEqual([]);
 expect(violations(["docs/business/a.md"], "dongju", config)).toEqual([]);
 expect(violations(["src/app/(human)/home/page.tsx"], "penny", config)).toEqual([]);
 expect(violations(["x"], "unknown", config)).toEqual(["x"]);
});
