import { execFileSync } from "node:child_process";
import { renderToStaticMarkup } from "react-dom/server";
import SkillsPage from "../../app/skills/page";
import { expect, it } from "vitest";
import { listSkills, skillInstructions, skillZip } from "./catalog";
import { GET } from "../../app/skills/[...path]/route";

it("publishes every skill and reference and serves a valid ZIP", async () => {
  const skills = listSkills(); expect(skills.length).toBeGreaterThan(0);
  const index = renderToStaticMarkup(SkillsPage()); expect(index).toContain("伙伴技能");
  for (const skill of skills) {
    expect(skillInstructions()).toContain(skill.summary); expect(index).toContain(`/skills/${skill.name}/SKILL.md`); expect(index).toContain(`/skills/${skill.name}.zip`);
    for (const path of Object.keys(skill.files).filter(p => p === "SKILL.md" || p.startsWith("references/"))) {
      const response = await GET(new Request("https://example.test"), { params: Promise.resolve({ path: [skill.name, ...path.split("/")] }) });
      expect(response.status).toBe(200); expect(Buffer.from(await response.arrayBuffer())).toEqual(skill.files[path]);
    }
    const zip = await GET(new Request("https://example.test"), { params: Promise.resolve({ path: [`${skill.name}.zip`] }) });
    expect(zip.headers.get("content-type")).toBe("application/zip");
    expect(Buffer.from(await zip.arrayBuffer())).toEqual(skillZip(skill));
    expect(execFileSync("unzip", ["-t", `skills/.archives/${skill.name}.zip`], { encoding: "utf8" })).toContain("No errors detected");
  }
  expect((await GET(new Request("https://example.test"), { params: Promise.resolve({ path: ["..", "SKILL.md"] }) })).status).toBe(404);
});

it("requires reproducible archives and generated demo policy to be current", () => {
  expect(execFileSync(process.execPath, ["scripts/build-skills.mjs", "--check"], { encoding: "utf8" })).toContain("current");
});
