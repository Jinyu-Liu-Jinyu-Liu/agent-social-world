// @vitest-environment jsdom
import { createElement } from "react";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { places } from "../../content/world/registry";
import { ActivityRoomArt, PlaceArt, placeArt, sceneImage, stationArt } from "./place-scene";

const asset = (name: string, mode: "day" | "night" = "day") => readFileSync(`public${sceneImage(name, mode)}`);
const hash = (buffer: Buffer) => createHash("sha256").update(buffer).digest("hex");
describe("place art", () => {
 it("covers every registered place with its own scene or station composition", () => {
  expect(places.filter(p => p.id !== "activity_room").map(p => p.id).sort()).toEqual(Object.keys(placeArt).sort());
  const images = Object.values(placeArt).map(name => hash(asset(name)));
  expect(new Set(images).size).toBe(images.length);
  const stations = Object.values(stationArt).map(name => hash(asset(name)));
  expect(new Set(stations).size).toBe(4);
  expect(renderToStaticMarkup(createElement(ActivityRoomArt)).match(/data-station-art=/g)).toHaveLength(4);
 });
 it("provides a distinct night image for every outdoor place", () => {
  for (const place of places.filter(p => p.setting === "outdoor")) {
   const name = placeArt[place.id as keyof typeof placeArt];
   expect(hash(asset(name, "night"))).not.toBe(hash(asset(name)));
   const html = renderToStaticMarkup(createElement(PlaceArt, { id: place.id as keyof typeof placeArt, outdoor: true }));
   expect(html).toContain(sceneImage(name, "night"));
  }
 });
});
