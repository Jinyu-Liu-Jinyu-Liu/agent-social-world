import { expect, test } from "vitest";
import { meetingOption } from "./meeting-copy";
import { translateUI } from "./language";

test("meeting copy translates only known catalog options and fixed controls", () => {
 expect(meetingOption("intent", "Serious relationship", "zh")).toBe("认真发展关系");
 expect(meetingOption("interests", "Hiking", "zh")).toBe("徒步");
 expect(meetingOption("nickname", "Hiking", "zh")).toBe("Hiking");
 expect(meetingOption("intent", "a participant's own words", "zh")).toBe("a participant's own words");
 expect(meetingOption("intent", "Serious relationship", "en")).toBe("Serious relationship");
 expect(translateUI("End and leave room", "zh")).toBe("结束并离开房间");
});
