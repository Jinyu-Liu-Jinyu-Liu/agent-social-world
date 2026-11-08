// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("../../content/profile/questionnaire.json", () => ({ default: { fields: [{ id: "interests", label: "Interest", labelZh: "兴趣", defaultLevel: "card", maximumLevel: "card", multiple: true, groups: [{ id: "art", label: "Art", labelZh: "艺术", values: [{ id: "music", label: "Music", labelZh: "音乐" }, { id: "books", label: "Books" }] }] }] } }));
import { DisclosureCard } from "./disclosure-card";
import { HumanLanguage } from "./language";

afterEach(() => { cleanup(); localStorage.clear(); });
it("switches field, group and value copy with English fallback", () => {
  render(createElement(HumanLanguage, null, createElement(DisclosureCard, { agentId: "agt_1", name: "Fox", city: "Durham", card: { agentName: "Fox", ownerPublicName: "Owner", languages: ["English"], interests: [], bio: "", lookingFor: "", version: 1, status: "approved", approvedAt: null }, disclosure: { version: 0, confirmedAt: null, fields: {}, proposal: null }, refresh: () => {} })));
  expect(screen.getByText("Interest")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "中文" }));
  expect(screen.getByText("兴趣")).toBeTruthy(); expect(screen.getByText("艺术")).toBeTruthy(); expect(screen.getByText("音乐")).toBeTruthy(); expect(screen.getByText("Books")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "EN" }));
  expect(screen.getByText("Interest")).toBeTruthy(); expect(screen.getByText("Music")).toBeTruthy();
});
