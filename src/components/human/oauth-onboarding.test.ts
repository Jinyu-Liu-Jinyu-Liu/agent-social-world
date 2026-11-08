import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { Onboarding } from "./oauth-onboarding";

test.each(["google", "github", "microsoft"])("%s first screen is the invitation with required adult confirmation and no city form", (provider) => {
  const html = renderToStaticMarkup(createElement(Onboarding, { name: "Person", provider }));
  expect(html).toContain("Invite your agent");
  expect(html).toContain('name="adultAttested"');
  expect(html).toContain('name="startInvite"');
  expect(html).not.toContain('name="publicName"');
  expect(html).not.toContain('name="location"');
});
