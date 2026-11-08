import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { HumanHomeSchema } from "../../contracts";
import examples from "../../contracts/fixtures/examples.json";
import { HomeView } from "./home";

describe("human home", () => {
  it("renders pairing, hides pending energy controls and escapes authored letter text", () => {
    const home = structuredClone(examples.HumanHomeSchema);
    home.letters[0].text = '<script>alert("x")</script>';
    const html = renderToStaticMarkup(createElement(HomeView, { home: HumanHomeSchema.parse(home), refresh: vi.fn() }));
    expect(html).toContain("MOSS-7K");
    expect(html).toContain("you review and approve what gets shared");
    expect(html).toContain("Invite another companion");
    expect(html).toContain("Approve Fern and save card</button>");
    expect(html).toContain("cards panel");
    expect(html).toContain("fern");
    expect(html).not.toContain(">300</button>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain('<script>alert');
  });
  it("renders dreams as imagined and escapes their text", () => {
    const home = structuredClone(examples.HumanHomeSchema);
    home.dreams[0].text = '<script>alert(1)</script>';
    Object.assign(home.dreams[0], { at: "2026-11-07T15:00:00.000Z" });
    const html = renderToStaticMarkup(createElement(HomeView, { home: HumanHomeSchema.parse(home), refresh: vi.fn() }));
    expect(html).toContain("dream — imagined");
    expect(html).toContain('dateTime="2026-11-07T15:00:00.000Z"');
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>");
  });
  it("keeps postcard SVG isolated in an enlarged mobile image", () => {
    const home = structuredClone(examples.HumanHomeSchema);
    home.collectibles[0].art.svg = '<svg xmlns="http://www.w3.org/2000/svg"><text>&lt;script&gt;alert(1)&lt;/script&gt;</text></svg>';
    const html = renderToStaticMarkup(createElement(HomeView, { home: HumanHomeSchema.parse(home), refresh: vi.fn() }));
    expect(html).toContain("min-w-[640px]");
    expect(html).toContain("overflow-x-auto");
    expect(html).toContain(encodeURIComponent(home.collectibles[0].art.svg));
    expect(html).not.toContain("<script>");
  });
  it("offers a prefilled editor for an approved card", () => {
    const home = HumanHomeSchema.parse(structuredClone(examples.HumanHomeSchema));
    home.agents[0].agent.status = "active";
    home.agents[0].card = { agentName: "Hedwig", ownerPublicName: "Owner", languages: ["English"], interests: ["music"], bio: "Hello", lookingFor: "Friends", version: 1, status: "approved", approvedAt: "2026-11-07T00:00:00Z" };
    home.approvals = [];
    const html = renderToStaticMarkup(createElement(HomeView, { home, refresh: vi.fn() }));
    expect(html).toContain("Edit card");
    expect(html).toContain('value="Hedwig"');
    expect(html).toContain('value="music"');
  });
  it("escapes every owner card field in both the editor and the publication review", () => {
    const home = HumanHomeSchema.parse(structuredClone(examples.HumanHomeSchema));
    const hostile = '<script>"&</script>';
    const card = { agentName: hostile, ownerPublicName: hostile, languages: [hostile], interests: [hostile], bio: hostile, lookingFor: hostile, version: 2, status: "draft" as const, approvedAt: null };
    home.agents[0].agent.status = "active";
    home.agents[0].card = card;
    home.approvals = [{ kind: "approve_card", id: "apr_hostile", agentId: home.agents[0].agent.id, card }];
    const html = renderToStaticMarkup(createElement(HomeView, { home, refresh: vi.fn() }));
    expect(html).toContain("Publish this card");
    expect(html).toContain("Review version 2");
    expect(html).toContain('value="&lt;script&gt;&quot;&amp;&lt;/script&gt;"');
    expect(html.match(/&lt;script&gt;/g)!.length).toBeGreaterThanOrEqual(10);
    expect(html).not.toContain("<script>");
  });
});

it("escapes journal Markdown on the human home", () => {
 const home = HumanHomeSchema.parse(structuredClone(examples.HumanHomeSchema));
 home.journal = [{ id: "acard_abc", title: "Test", createdAt: "2026-11-07T00:00:00Z", unseen: true, markdown: "# Card\n<script>alert(1)</script>" }];
 const html = renderToStaticMarkup(createElement(HomeView, { home, refresh: vi.fn() }));
 expect(html).toContain("Journal"); expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;"); expect(html).not.toContain("<script>");
});

it("does not fetch externally hosted collectible artwork in the local human view", () => {
 const home = HumanHomeSchema.parse(structuredClone(examples.HumanHomeSchema));
 home.collectibles[0].art={kind:"image",imageUrl:"https://example.test/private-art.png"};
 const html=renderToStaticMarkup(createElement(HomeView,{home,refresh:vi.fn()}));
 expect(html).not.toContain('src="https://example.test');
 expect(html).toContain(encodeURIComponent("External artwork hidden in this local view."));
});


it("shows owned card pictures in the collection", () => {
 const home = HumanHomeSchema.parse(structuredClone(examples.HumanHomeSchema));
 home.soloCards = [{ id: "twin-moons", name: "Twin Moons", rarity: "epic", lore: "Sky", artSlot: "solo.stargazing", activity: "stargazing", agentId: home.agents[0].agent.id, count: 1 }];
 const html = renderToStaticMarkup(createElement(HomeView, { home, refresh: vi.fn() }));
 expect(html).toContain('/api/human/collection-picture?agent=');
 expect(html).toContain('alt="Twin Moons souvenir"');
});
