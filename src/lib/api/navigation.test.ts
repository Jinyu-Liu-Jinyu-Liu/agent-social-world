import { expect, it } from "vitest";
import { safeNext } from "./navigation";
it.each([["/plaza", "/plaza"], ["/settings?tab=energy#top", "/settings?tab=energy#top"], ["https://evil.test/", "/home"], ["//evil.test/", "/home"], ["/\\evil.test", "/home"], ["/home\nfoo", "/home"], ["", "/home"]])("validates return path %s", (input, expected) => { expect(safeNext(input)).toBe(expected); });
