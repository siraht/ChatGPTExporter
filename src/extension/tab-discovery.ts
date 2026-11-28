import type { FindTabResult } from "./protocol";

export const RELAY_PING = "CHATGPT_EXPORTER_RELAY_PING";
export const RELAY_PONG = "CHATGPT_EXPORTER_RELAY_PONG";

type Candidate = Pick<chrome.tabs.Tab, "id" | "title" | "active" | "discarded">;

// This probe is local to the extension; it never asks the page bridge for
// authentication, workspace information or conversation content.
export async function findResponsiveTab(
  tabs: readonly Candidate[],
  ping: (tabId: number) => Promise<unknown>,
  timeoutMs = 1_000,
): Promise<FindTabResult> {
  const candidates = tabs.filter((tab) => tab.id !== undefined && !tab.discarded);
  if (tabs.length === 0) {
    return { ok: false, error: "Open and sign in to chatgpt.com, then try again." };
  }
  const ordered = [...candidates].sort((a, b) => Number(b.active) - Number(a.active));
  for (const tab of ordered) {
    if (tab.id === undefined) continue;
    if (await responds(tab.id, ping, timeoutMs)) {
      return { ok: true, tabId: tab.id, ...(tab.title === undefined ? {} : { title: tab.title }) };
    }
  }
  return {
    ok: false,
    error: "No open ChatGPT tab has a responding extension content script. Reload a ChatGPT tab and check the extension's site access, then try again.",
  };
}

async function responds(
  tabId: number,
  ping: (tabId: number) => Promise<unknown>,
  timeoutMs: number,
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), timeoutMs);
    });
    const response = await Promise.race([ping(tabId), timeout]);
    return response === RELAY_PONG;
  } catch {
    // A closed tab, missing listener or restricted host is not a usable tab.
    return false;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
