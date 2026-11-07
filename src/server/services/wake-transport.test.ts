import { describe, expect, it, vi } from "vitest";
import { isPublicWakeAddress, parseWakeUrl, resolveWakeUrl } from "./wake-transport";

describe("wake destination safety", () => {
  it.each(["http://example.com", "https://example.com:8443", "https://u:p@example.com", "https://example.com/#fragment"])('refuses URL %s', url => {
    expect(() => parseWakeUrl(url)).toThrow();
  });
  it.each(["127.0.0.1", "10.1.2.3", "172.16.1.1", "192.168.1.1", "169.254.169.254", "224.0.0.1", "0.0.0.0", "::1", "::", "fc00::1", "fe80::1", "ff02::1", "::ffff:127.0.0.1", "2001:db8::1", "2002:7f00:1::"])('refuses address %s', address => {
    expect(isPublicWakeAddress(address)).toBe(false);
  });
  it.each(["8.8.8.8", "2606:4700:4700::1111"])('accepts public address %s', address => {
    expect(isPublicWakeAddress(address)).toBe(true);
  });
  it("rejects a hostname when any DNS answer is unsafe", async () => {
    const resolve = vi.fn(async () => [{ address: "8.8.8.8", family: 4 }, { address: "127.0.0.1", family: 4 }]);
    await expect(resolveWakeUrl("https://example.com", resolve)).rejects.toThrow();
  });
  it("does not resolve a local address literal", async () => {
    const resolve = vi.fn(async () => [{ address: "8.8.8.8", family: 4 }]);
    await expect(resolveWakeUrl("https://127.0.0.1", resolve)).rejects.toThrow();
    expect(resolve).not.toHaveBeenCalled();
  });
  it.each(["https://2130706433", "https://0177.0.0.1", "https://0x7f000001", "https://[::ffff:7f00:1]", "https://localhost.", "https://sub.localhost"]) ("rejects alternative loopback destination %s", async url => {
    await expect(resolveWakeUrl(url, async () => [{ address: "127.0.0.1", family: 4 }])).rejects.toThrow();
  });
  it("pins an accepted address", async () => {
    const result = await resolveWakeUrl("https://example.com/path", async () => [{ address: "8.8.8.8", family: 4 }]);
    expect(result.address).toEqual({ address: "8.8.8.8", family: 4 });
  });
});
