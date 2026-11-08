import { expect, test } from "vitest";
import { containsMeetingContact } from "./meeting-contact";

test("meeting contact screen catches common direct contact formats", () => {
  for (const text of ["alex@example.com", "+1 (919) 555-1234", "9195551234", "10 Main Street", "@myhandle", "wechat: myname", "微信号：abc123", "https://t.me/hello"]) expect(containsMeetingContact(text), text).toBe(true);
  expect(containsMeetingContact("Let's make a paper airplane together.")).toBe(false);
});
