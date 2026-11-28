import { describe, expect, it, vi } from "vitest";
import { findResponsiveTab, RELAY_PONG } from "../../src/extension/tab-discovery";

const tab = (id: number, active = false, discarded = false) => ({ id, active, discarded, title: "Synthetic ChatGPT" });

describe("tab discovery", () => {
  it("skips an unreachable first tab and selects a responding tab", async () => {
    const ping = vi.fn(async (id: number) => {
      if (id === 1) throw new Error("Receiving end does not exist");
      return RELAY_PONG;
    });
    expect(await findResponsiveTab([tab(1), tab(2)], ping)).toMatchObject({ ok: true, tabId: 2 });
    expect(ping.mock.calls).toEqual([[1], [2]]);
  });

  it("prefers a responsive active tab and skips discarded tabs", async () => {
    const ping = vi.fn(async () => RELAY_PONG);
    expect(await findResponsiveTab([tab(1, false, true), tab(2), tab(3, true)], ping))
      .toMatchObject({ ok: true, tabId: 3 });
    expect(ping.mock.calls).toEqual([[3]]);
  });

  it("rejects a response that is not the expected pong", async () => {
    const ping = vi.fn(async (id: number) => id === 1 ? { ok: true } : RELAY_PONG);
    expect(await findResponsiveTab([tab(1), tab(2)], ping)).toMatchObject({ ok: true, tabId: 2 });
  });

  it("times out a hung tab and checks the next candidate", async () => {
    vi.useFakeTimers();
    try {
      const ping = vi.fn((id: number) => id === 1 ? new Promise(() => {}) : Promise.resolve(RELAY_PONG));
      const result = findResponsiveTab([tab(1), tab(2)], ping);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(await result).toMatchObject({ ok: true, tabId: 2 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("distinguishes no open tab from open but unreachable tabs", async () => {
    const ping = vi.fn(async () => { throw new Error("private diagnostic must not leak"); });
    expect(await findResponsiveTab([], ping)).toMatchObject({ ok: false, error: expect.stringContaining("Open and sign in") });
    const result = await findResponsiveTab([tab(1)], ping);
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("No open ChatGPT tab has a responding") });
    expect(result.error).not.toContain("private diagnostic");
  });
});
