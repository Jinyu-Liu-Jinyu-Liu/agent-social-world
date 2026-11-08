// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CallVoice } from "./call-voice";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("keeps microphone and speech output off until explicitly enabled", () => {
 const start = vi.fn(), speak = vi.fn();
 const Recognition = vi.fn(function () { return { start, abort: vi.fn() }; });
 vi.stubGlobal("webkitSpeechRecognition", Recognition);
 vi.stubGlobal("speechSynthesis", { speak, cancel: vi.fn(), getVoices: () => [] });
 const send = vi.fn();
 const view = render(createElement(CallVoice, { onTranscript: send }));
 expect(screen.getByRole("button", { name: "Voice: off" }).getAttribute("aria-pressed")).toBe("false");
 expect(screen.getByText(/speech service may process audio/)).toBeTruthy();
 view.rerender(createElement(CallVoice, { onTranscript: send, line: { id: "one", text: "Hello", species: "fox" } }));
 expect(Recognition).not.toHaveBeenCalled(); expect(start).not.toHaveBeenCalled(); expect(speak).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole("button", { name: "Voice: off" }));
 expect(Recognition).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole("button", { name: "Start speaking" }));
 expect(start).toHaveBeenCalledOnce();
});

it("delivers final recognized text only while the microphone is enabled", () => {
 let current: { onresult: ((event: unknown) => void) | null } | undefined;
 const Recognition = vi.fn(function () { current = { onresult: null }; return Object.assign(current, { start: vi.fn(), abort: vi.fn() }); });
 vi.stubGlobal("webkitSpeechRecognition", Recognition);
 vi.stubGlobal("speechSynthesis", { cancel: vi.fn() });
 const send = vi.fn(); render(createElement(CallVoice, { onTranscript: send }));
 fireEvent.click(screen.getByRole("button", { name: "Voice: off" }));
 fireEvent.click(screen.getByRole("button", { name: "Start speaking" }));
 const event = { resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "  Hello friend  " } }] };
 current?.onresult?.(event); expect(send).toHaveBeenCalledWith("Hello friend");
 fireEvent.click(screen.getByRole("button", { name: "Voice: on" }));
 current?.onresult?.(event); expect(send).toHaveBeenCalledTimes(1);
});
it("speaks only new agent lines after opt-in and picks a voice for the species", () => {
 const speak = vi.fn(), cancel = vi.fn();
 const voices = [{ lang: "en-US", name: "Voice A" }, { lang: "en-US", name: "Voice B" }];
 vi.stubGlobal("speechSynthesis", { speak, cancel, getVoices: () => voices });
 vi.stubGlobal("SpeechSynthesisUtterance", vi.fn(function (this: { text: string }, text: string) { this.text = text; }));
 const onTranscript = vi.fn();
 const line = { id: "one", text: "Hello", species: "fox" };
 const view = render(createElement(CallVoice, { onTranscript, line }));
 fireEvent.click(screen.getByRole("button", { name: "Voice: off" }));
 expect(speak).not.toHaveBeenCalled();
 view.rerender(createElement(CallVoice, { onTranscript, line: { ...line, id: "two" } }));
 expect(speak).toHaveBeenCalledOnce();
 expect(voices).toContain(speak.mock.calls[0][0].voice);
 view.rerender(createElement(CallVoice, { onTranscript, line: { ...line, id: "two" } }));
 expect(speak).toHaveBeenCalledOnce();
 fireEvent.click(screen.getByRole("button", { name: "Voice: on" }));
 expect(cancel).toHaveBeenCalledOnce();
});
