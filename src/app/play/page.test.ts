import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SceneCardSchema } from "../../contracts";
import plaza from "../../contracts/fixtures/plaza-two-agents.json";
import privateView from "../../contracts/fixtures/midnight-post-private-view.json";
import zero from "../../contracts/fixtures/zero-energy-reserved-work.json";
vi.mock("../../server/services", () => ({ identity: {}, world: {} }));
import { SceneView } from "./page";

describe("scene shell", () => {
  it.each([plaza, privateView, zero])("renders numbered, scene-bound offers", fixture => {
    const scene = SceneCardSchema.parse(fixture.value);
    const html = renderToStaticMarkup(createElement(SceneView, { scene }));
    expect(html).toContain(scene.sceneId);
    expect(html).toContain('name="idempotencyKey"');
    for (const offer of scene.actions) {
      expect(html).toContain(`${offer.n} ·`);
      expect(html).toContain(`value="${offer.id}"`);
    }
    expect(html).not.toContain("partner secret");
  });
  it("escapes untrusted event text", () => {
    const scene = SceneCardSchema.parse(plaza.value);
    scene.inbox.events[0].text = '<script>alert("x")</script>';
    const html = renderToStaticMarkup(createElement(SceneView, { scene }));
    expect(html).not.toContain('<script>alert("x")</script>');
    expect(html).toContain("&lt;script&gt;");
  });
});
