// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { GameShell } from "./game-shell";

afterEach(() => { cleanup(); vi.unstubAllEnvs(); window.history.replaceState({}, "", "/"); });

it("limits trailer camera controls to development and clamps camera targets", () => {
 vi.stubEnv("NODE_ENV", "development"); window.history.replaceState({}, "", "/?trailer=1");
 const view = render(createElement(GameShell, { scene: createElement("div") }));
 const stage = view.container.querySelector<HTMLElement>(".world-stage")!;
 expect(stage.classList.contains("trailer-camera")).toBe(true);
 window.dispatchEvent(new CustomEvent("trailer-camera", { detail: { x: -10, y: 110, zoom: 8 } }));
 expect(stage.style.getPropertyValue("--trailer-x")).toBe("10%");
 expect(stage.style.getPropertyValue("--trailer-y")).toBe("90%");
 expect(stage.style.getPropertyValue("--trailer-zoom")).toBe("2");
 view.unmount();
 expect(stage.classList.contains("trailer-camera")).toBe(false);
});

it("does not enable trailer mode in production or without the flag", () => {
 vi.stubEnv("NODE_ENV", "production"); window.history.replaceState({}, "", "/?trailer=1");
 const production = render(createElement(GameShell, { scene: createElement("div") }));
 expect(production.container.querySelector(".trailer-camera")).toBeNull(); production.unmount();
 vi.stubEnv("NODE_ENV", "development"); window.history.replaceState({}, "", "/");
 const normal = render(createElement(GameShell, { scene: createElement("div") }));
 expect(normal.container.querySelector(".trailer-camera")).toBeNull();
});
