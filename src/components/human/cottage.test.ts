import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Cottage } from "./cottage";

describe("cottage scene", () => {
 it("shows the sleeping agent in its room", () => {
  const html = renderToStaticMarkup(createElement(Cottage, { species: "cat", spot: "kitchen", sleeping: true, away: false }));
  expect(html).toContain('left:50%');
  expect(html).toContain('aria-label="cat avatar"');
  expect(html).toContain('aria-label="Sleeping"');
 });
 it("shows an exploring sign instead of an avatar while away", () => {
  const html = renderToStaticMarkup(createElement(Cottage, { species: "cat", sleeping: false, away: true }));
  expect(html).toContain("Out exploring");
  expect(html).not.toContain('aria-label="cat avatar"');
 });
});
