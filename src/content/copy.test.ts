import { describe, expect, it } from "vitest";
import { EventCopySchema, NoticeCopySchema, QuestionnaireCopySchema, localizedCopy } from "./copy";

const notice = { startHour: 0, endHour: 24, message: "Hello", messageZh: "你好", future: true };
const event = { id: "rain", text: "Rain", textZh: "雨", effect: "signal", weight: 1, cooldown: 0, rarity: "common", future: true };
const catalog = { fields: [{ id: "interest", label: "Interest", labelZh: "兴趣", groups: [{ id: "art", label: "Art", labelZh: "艺术", values: [{ id: "music", label: "Music", labelZh: "音乐", extra: true }] }] }] };

describe("bilingual content", () => {
  it("accepts translations, omitted translations and unknown fields", () => {
    expect(NoticeCopySchema.parse(notice).future).toBe(true);
    expect(EventCopySchema.parse(event).textZh).toBe("雨");
    expect(QuestionnaireCopySchema.parse(catalog).fields[0].groups?.[0].values[0].labelZh).toBe("音乐");
    expect(NoticeCopySchema.safeParse({ startHour: 0, endHour: 1, message: "English" }).success).toBe(true);
    expect(localizedCopy("Hello", "你好", "zh")).toBe("你好");
    expect(localizedCopy("Hello", "你好", "en")).toBe("Hello");
    expect(localizedCopy("Hello", undefined, "zh")).toBe("Hello");
  });
  it("rejects blank and overlong translations at every level", () => {
    for (const text of ["", "   ", "x".repeat(281)]) expect(NoticeCopySchema.safeParse({ ...notice, messageZh: text }).success).toBe(false);
    for (const text of ["", "   ", "x".repeat(1001)]) expect(EventCopySchema.safeParse({ ...event, textZh: text }).success).toBe(false);
    for (const text of ["", "   ", "x".repeat(81)]) {
      for (const level of ["field", "group", "value"]) {
        const copy = structuredClone(catalog);
        if (level === "field") copy.fields[0].labelZh = text;
        if (level === "group") copy.fields[0].groups[0].labelZh = text;
        if (level === "value") copy.fields[0].groups[0].values[0].labelZh = text;
        expect(QuestionnaireCopySchema.safeParse(copy).success).toBe(false);
      }
    }
  });
});
