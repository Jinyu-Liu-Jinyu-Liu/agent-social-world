import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Avatar } from "./avatars";
import { skin } from "./skin";
import { validateSkin } from "./skin-validation";
import { renderArtifactSvg } from "../../activities/scenario-engine";

const empty = Object.fromEntries(Object.keys(skin).map(k => [k, null]));
mkdirSync(resolve(".e2e"), { recursive: true });
const root = mkdtempSync(resolve(".e2e/skin-test-"));
mkdirSync(resolve(root, "public/assets"), { recursive: true });
writeFileSync(resolve(root, "public/assets/good.svg"), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
writeFileSync(resolve(root, "public/assets/large.svg"), `<svg>${" ".repeat(300 * 1024)}</svg>`);
writeFileSync(resolve(root, "public/assets/fake.png"), "not a png");
writeFileSync(resolve(root, "public/outside.svg"), "<svg></svg>");
symlinkSync(resolve(root, "public/outside.svg"), resolve(root, "public/assets/escape.svg"));

describe("skin slots", () => {
 it("accepts empty and valid manifests", () => {
  expect(validateSkin(empty, root)).toEqual(empty);
  expect(validateSkin({ ...empty, "avatar.frog": "/assets/good.svg" }, root)["avatar.frog"]).toBe("/assets/good.svg");
 });
 it("rejects unknown, missing, unsafe, oversized and invalid files", () => {
  expect(() => validateSkin({ ...empty, unknown: null }, root)).toThrow(/Skin manifest/);
  expect(() => validateSkin({}, root)).toThrow(/Skin manifest/);
  for (const path of ["/assets/absent.svg", "/assets/../good.svg", "/assets/good.gif", "/assets/large.svg", "/assets/fake.png", "/assets/escape.svg"]) expect(() => validateSkin({ ...empty, "avatar.frog": path }, root)).toThrow(/Skin manifest/);
 });
 it("renders the built-in avatar or the configured image", () => {
  const previous = skin["avatar.frog"];
  try {
   skin["avatar.frog"] = null;
   expect(renderToStaticMarkup(createElement(Avatar, { species: "frog" }))).toContain("<svg");
   skin["avatar.frog"] = "/assets/good.svg";
   expect(renderToStaticMarkup(createElement(Avatar, { species: "frog" }))).toContain('src="/assets/good.svg"');
  } finally { skin["avatar.frog"] = previous; }
 });
 it("does not change the postcard artifact or its hash when skins change", () => {
  const make = () => JSON.stringify({ kind: "postcard", svg: renderArtifactSvg({ title: "Midnight Post Office", destination: "Old Station", date: "2026-11-07", lines: [] }) });
  const before = make(), hash = (s: string) => createHash("sha256").update(s).digest("hex");
  const previous = skin["postcard.old_station"];
  try { skin["postcard.old_station"] = "/assets/good.svg"; expect(make()).toBe(before); expect(hash(make())).toBe(hash(before)); }
  finally { skin["postcard.old_station"] = previous; }
 });
});
