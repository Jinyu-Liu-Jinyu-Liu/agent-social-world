import { expect, test } from "vitest";
import { validateDreamTemplates } from "./validation";
import templates from "./templates.json";

test("dream templates require exactly the supported slots", () => {
 expect(validateDreamTemplates(templates)).toEqual(templates);
 for (const bad of [[], ["{{first}}"], ["{{first}} {{second}} {{other}}"], ["{{first}} {{first}}"], ["{{first}} {{second}} {oops}"]]) expect(() => validateDreamTemplates(bad)).toThrow();
});
