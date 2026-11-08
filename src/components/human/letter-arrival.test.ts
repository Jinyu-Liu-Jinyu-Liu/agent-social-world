// @vitest-environment jsdom
import { createElement } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HumanHomeSchema } from "../../contracts";
import examples from "../../contracts/fixtures/examples.json";
import { LETTER_ART, LETTER_TIMING, LetterArrival, letterPicture } from "./letter-arrival";

afterEach(() => { cleanup(); vi.useRealTimers(); });
const home = () => HumanHomeSchema.parse(structuredClone(examples.HumanHomeSchema));
const phase = (container: HTMLElement) => container.querySelector("section")?.getAttribute("data-phase");
const secret = "Meet me by the willow at dusk.";

describe("letter arrival", () => {
 it("plays writing, flying and arrival, then opens with the text, the picture and Keep", () => {
  vi.useFakeTimers();
  const onOpen = vi.fn(); const onKeep = vi.fn();
  const picture = { kind: "souvenir" as const, src: "data:image/svg+xml,%3Csvg%2F%3E", alt: "Willow leaf" };
  const props = { viewer: "owner" as const, letter: { id: "let_1", from: "Moss", text: secret }, picture, onOpen, onKeep };
  const { container, rerender } = render(createElement(LetterArrival, props));
  expect(phase(container)).toBe("writing");
  expect(screen.getByRole("status").textContent).toBe("Moss is writing you a letter.");
  expect(container.textContent).not.toContain(secret);
  act(() => vi.advanceTimersByTime(LETTER_TIMING.writing));
  expect(phase(container)).toBe("flying");
  expect(container.querySelector(".lh-flight")).toBeTruthy();
  act(() => vi.advanceTimersByTime(LETTER_TIMING.flying));
  expect(phase(container)).toBe("arrived");
  expect(container.textContent).not.toContain(secret);
  fireEvent.click(screen.getByRole("button", { name: /Letter from Moss/ }));
  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(phase(container)).toBe("opening");
  act(() => vi.advanceTimersByTime(LETTER_TIMING.opening));
  expect(phase(container)).toBe("open");
  expect(screen.getByRole("article", { name: "Letter text" }).textContent).toContain(secret);
  expect(screen.getByRole("img", { name: "Willow leaf" }).getAttribute("src")).toBe(picture.src);
  fireEvent.click(screen.getByRole("button", { name: "Keep" }));
  expect(onKeep).toHaveBeenCalledTimes(1);
  rerender(createElement(LetterArrival, { ...props, kept: true }));
  const kept = screen.getByRole("button", { name: "Kept" });
  expect(kept.getAttribute("aria-pressed")).toBe("true");
  expect((kept as HTMLButtonElement).disabled).toBe(true);
 });

 it("never renders private text for spectators", () => {
  vi.useFakeTimers();
  const { container } = render(createElement(LetterArrival, { viewer: "spectator", from: "Moss", ownerName: "Ada" }));
  act(() => vi.advanceTimersByTime(LETTER_TIMING.writing)); act(() => vi.advanceTimersByTime(LETTER_TIMING.flying)); act(() => vi.advanceTimersByTime(10_000));
  expect(phase(container)).toBe("arrived");
  expect(screen.queryByRole("button")).toBeNull();
  expect(container.textContent).toContain("Only they can read it.");
  expect(container.querySelector(".lh-letter")).toBeNull();
 });

 it("skips the flight and opens with a fade when motion is reduced", () => {
  const { container } = render(createElement(LetterArrival, { viewer: "owner", reducedMotion: true, letter: { id: "let_1", from: "Moss", text: secret }, picture: { kind: "card", src: `${LETTER_ART}keepsake-card.png`, alt: "Keepsake card" } }));
  const section = container.querySelector("section")!;
  expect(section.hasAttribute("data-reduced")).toBe(true);
  expect(phase(container)).toBe("arrived");
  expect(container.querySelector("style")?.textContent).toContain(".lh[data-reduced]");
  fireEvent.click(screen.getByRole("button", { name: /Letter from Moss/ }));
  expect(phase(container)).toBe("open");
  expect(screen.getByRole("article").textContent).toContain(secret);
  expect(screen.getByRole("img", { name: "Keepsake card" })).toBeTruthy();
  expect((screen.getByRole("button", { name: "Keep" }) as HTMLButtonElement).disabled).toBe(true);
 });

 it("attaches the souvenir that shares a source event, else the drawn card", () => {
  const h = home(); const letter = h.letters[0];
  const souvenir = { ...h.collectibles[0], id: "col_souvenir", kind: "souvenir" as const, title: "Willow leaf" };
  expect(letterPicture(letter, [h.collectibles[0], souvenir])).toMatchObject({ kind: "souvenir", alt: "Willow leaf" });
  expect(letterPicture(letter, [h.collectibles[0]])).toMatchObject({ kind: "souvenir", alt: "A garden postcard" });
  expect(letterPicture({ ...letter, eventIds: ["evt_elsewhere"], sourceRefs: ["evt_elsewhere"] }, h.collectibles)).toEqual({ kind: "card", alt: "Keepsake card", src: `${LETTER_ART}keepsake-card.png` });
  expect(letterPicture(letter, [{ ...h.collectibles[0], art: { kind: "image", imageUrl: "https://example.com/a.png" } }]).kind).toBe("card");
 });
});
