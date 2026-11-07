import { describe, expect, it } from "vitest";
import catalog from "./questionnaire.json";

describe("questionnaire catalog", () => {
  it("contains the approved sections and valid, unique values", () => {
    expect(catalog.version).toBe(1);
    expect(catalog.status).toBe("v0_placeholder");
    expect(catalog.owner).toBe("Penny");
    expect(catalog.levels).toEqual(["card", "visit", "matching", "off"]);
    expect(new Set(catalog.fields.map(field => field.id)).size).toBe(catalog.fields.length);
    expect(new Set(catalog.fields.map(field => field.section))).toEqual(new Set(["A", "B", "C", "D", "E"]));
    for (const field of catalog.fields) {
      expect(field.preferNotToSay).toBe(true);
      expect(catalog.levels).toContain(field.defaultLevel);
      expect(catalog.levels).toContain(field.maximumLevel);
      expect(catalog.levels.indexOf(field.defaultLevel)).toBeGreaterThanOrEqual(catalog.levels.indexOf(field.maximumLevel));
      const values = [...("values" in field && field.values ? field.values : []), ...("groups" in field && field.groups ? field.groups.flatMap(group => group.values) : [])];
      expect(values.length > 0 || "valueSource" in field).toBe(true);
      expect(new Set(values.map(value => value.id)).size).toBe(values.length);
      for (const value of values) {
        expect(value.id).toMatch(/^[a-z0-9_]+$/);
        expect(value.label.length).toBeGreaterThan(0);
      }
      if (field.section === "E") {
        expect(field.defaultLevel).toBe("off");
        expect(field.maximumLevel).toBe("visit");
        expect(field.agentMayPropose).toBe(false);
      }
    }
  });

  it("keeps interests grouped and limits selection to ten; offers all MBTI types and unknown", () => {
    const interests = catalog.fields.find(field => field.id === "interests");
    expect(interests && "groups" in interests && interests.groups).toHaveLength(10);
    expect(interests && "maxSelections" in interests && interests.maxSelections).toBe(10);
    const mbti = catalog.fields.find(field => field.id === "mbti");
    expect(mbti && "values" in mbti && mbti.values).toHaveLength(17);
  });
});
