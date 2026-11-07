import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { HumanHomeSchema } from "../../contracts";
import examples from "../../contracts/fixtures/examples.json";
import { HomeView } from "./home";

describe("human home", () => {
  it("renders pairing, energy presets and escapes authored letter text", () => {
    const home = structuredClone(examples.HumanHomeSchema);
    home.letters[0].text = '<script>alert("x")</script>';
    const html = renderToStaticMarkup(createElement(HomeView, { home: HumanHomeSchema.parse(home), refresh: vi.fn() }));
    expect(html).toContain("MOSS-7K");
    expect(html).toContain(">Approve</button>");
    expect(html).toContain(">30</button>");
    expect(html).toContain(">100</button>");
    expect(html).toContain(">300</button>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain('<script>alert');
  });
});
