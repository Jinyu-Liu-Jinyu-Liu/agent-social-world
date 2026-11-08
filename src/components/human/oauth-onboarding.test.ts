import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { Onboarding } from "./oauth-onboarding";

test("Google's first screen is the invitation with required adult confirmation and no city form", () => {
  const html = renderToStaticMarkup(createElement(Onboarding, { name: "Person", provider: "google" }));
  expect(html).toContain("邀请你的 Agent");
  expect(html).toContain('name="adultAttested"');
  expect(html).toContain('name="startInvite"');
  expect(html).not.toContain('name="publicName"');
  expect(html).not.toContain('name="location"');
});
