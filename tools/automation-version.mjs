// A sample item's CAT automation version (flags.cat.automation.version), kept by compilePacks: the module's version
// when the item was made or first changed under it, then a fourth part counting each later change under that version
// (14.20.0, 14.20.0.1, 14.20.0.2), so CAT offers every change as an update. A change is seen by the item's fingerprint,
// kept beside it (flags.midi-qol-content.stamp).
import { createHash } from "node:crypto";

const STAMP_SCOPE = "midi-qol-content";

/** The item's content as a short hash, leaving out its version and the fingerprint itself */
export function fingerprint(item) {
  const copy = structuredClone(item);
  if (copy.flags?.cat?.automation) delete copy.flags.cat.automation.version;
  if (copy.flags?.[STAMP_SCOPE]) {
    delete copy.flags[STAMP_SCOPE].stamp;
    if (!Object.keys(copy.flags[STAMP_SCOPE]).length) delete copy.flags[STAMP_SCOPE];
  }
  return createHash("sha1").update(JSON.stringify(copy)).digest("hex").slice(0, 12);
}

/** The version a changed item gets: the module's, or the next count under it when the item already has the module's */
export function nextVersion(current, moduleVersion) {
  const parts = String(current ?? "").split(".");
  if (parts.slice(0, 3).join(".") !== moduleVersion) return moduleVersion;
  return `${moduleVersion}.${(Number(parts[3]) || 0) + 1}`;
}

/**
 * Brings an automation's version and fingerprint up to date
 * @param item the item's data (changed in place)
 * @param moduleVersion the module's version
 * @param baseline the item as last compiled, when it has no fingerprint yet (its committed file): a difference from it
 *   counts as a change; none: the item as it is becomes the baseline
 * @returns the old and new version when the version moved, true when only the fingerprint was set, else false
 */
export function stampAutomation(item, moduleVersion, baseline) {
  const automation = item.flags?.cat?.automation;
  if (!automation || typeof automation !== "object") return false;
  const now = fingerprint(item);
  const stored = item.flags[STAMP_SCOPE]?.stamp ?? (baseline ? fingerprint(baseline) : undefined);
  const from = automation.version;
  if (!from) automation.version = moduleVersion;
  else if (stored !== undefined && stored !== now) automation.version = nextVersion(from, moduleVersion);
  const moved = automation.version !== from;
  if (!moved && item.flags[STAMP_SCOPE]?.stamp === now) return false;
  item.flags[STAMP_SCOPE] = { ...item.flags[STAMP_SCOPE], stamp: now };
  return moved ? { from, to: automation.version } : true;
}
