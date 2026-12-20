// These functions are injected into the page with chrome.scripting.executeScript,
// so they must be self-contained (no imports or outer variables).

const FILLABLE_TYPES = ["password", "text", "email", "tel", "url", "search", ""];

// Both run only in the page's own origin: the top frame and same-origin iframes, never an embedded
// third-party frame (Chrome's activeTab already blocks those; this makes every browser behave alike).

/** Runs in each frame. The focused field's type ("password", "text", "textarea"…) if it can be filled, else false. */
export function hasFillableFocus(types) {
  try {
    if (window.top.location.origin !== location.origin) return false;
  } catch {
    return false; // cross-origin frame
  }
  const el = document.activeElement;
  if (!el || el.disabled || el.readOnly) return false;
  if (el instanceof HTMLTextAreaElement) return "textarea";
  const type = el.getAttribute("type")?.toLowerCase() ?? "";
  return el instanceof HTMLInputElement && types.includes(type) ? type || "text" : false;
}

/** Runs in each frame. Fills the focused field, firing the events frameworks like React listen for. */
export function fillFocused(value, types) {
  try {
    if (window.top.location.origin !== location.origin) return false;
  } catch {
    return false; // cross-origin frame
  }
  const el = document.activeElement;
  if (!el || el.disabled || el.readOnly) return false;
  const isTextArea = el instanceof HTMLTextAreaElement;
  if (!isTextArea && !(el instanceof HTMLInputElement && types.includes(el.getAttribute("type")?.toLowerCase() ?? ""))) {
    return false;
  }
  const proto = isTextArea ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  el.focus();
  return true;
}

export async function runInFrames(tabId, func, args) {
  const inject = (target) => chrome.scripting.executeScript({ target, func, args: [...args, FILLABLE_TYPES] });
  let results;
  try {
    results = await inject({ tabId, allFrames: true });
  } catch {
    // activeTab may not cover cross-origin iframes; fall back to the top frame.
    results = await inject({ tabId });
  }
  return results.some((r) => r.result === true);
}

/** Like runInFrames, but returns the first frame's non-false result (or false). */
export async function firstInFrames(tabId, func, args) {
  const inject = (target) => chrome.scripting.executeScript({ target, func, args: [...args, FILLABLE_TYPES] });
  let results;
  try {
    results = await inject({ tabId, allFrames: true });
  } catch {
    results = await inject({ tabId });
  }
  return results.map((r) => r.result).find((r) => r) ?? false;
}
