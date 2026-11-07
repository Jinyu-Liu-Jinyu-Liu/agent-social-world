// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { CocreateArt } from "./cocreate-art";
import { canvasSvg } from "../../activities/cocreate/render";

afterEach(cleanup);
test("live shared artwork uses an isolated image and participant text stays escaped", () => {
  const caption = '<script>alert("caption")</script>';
  const { container } = render(createElement(CocreateArt, { canvas: { pack: "guess-drawing", round: 1, rounds: 2, prompt: "Draw together", svg: canvasSvg([]), captions: [caption], guide: ["<b>Fold center</b>"], scores: [{ player: 1, score: 2 }] } }));
  const image = screen.getByAltText("Live shared canvas");
  expect(image.getAttribute("src")).toMatch(/^data:image\/svg\+xml,/);
  expect(container.querySelector("svg,script,b")).toBeNull();
  expect(screen.getByText(`Panel 1: ${caption}`)).toBeTruthy();
  expect(screen.getByText("<b>Fold center</b>")).toBeTruthy();
  expect(screen.getByText("Player 1: 2")).toBeTruthy();
});
