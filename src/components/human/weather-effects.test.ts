// @vitest-environment jsdom
import { createElement } from "react";
import { render, waitFor, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WeatherEffects, useWeather } from "./weather-effects";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("keeps a fast weather response after resetting the previous location", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ kind: "rain" }), { status: 200 })));
  function Scene() { return createElement(WeatherEffects, { kind: useWeather("Durham") }); }
  const { container } = render(createElement(Scene));
  await waitFor(() => expect(container.querySelector('[data-weather="rain"]')).not.toBeNull());
  await new Promise(resolve => setTimeout(resolve, 10));
  expect(container.querySelector('[data-weather="rain"]')).not.toBeNull();
});
