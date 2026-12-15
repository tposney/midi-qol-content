import test from "node:test";
import assert from "node:assert/strict";
import { fingerprint, nextVersion, stampAutomation } from "../tools/automation-version.mjs";

const item = (version, extra = {}) => ({ name: "Item", system: { n: 1 }, flags: { cat: { automation: { source: "midi-qol-content", ...(version ? { version } : {}) } } }, ...extra });

test("the next version: the module's, then a count under it", () => {
  assert.equal(nextVersion("14.19.2", "14.20.0"), "14.20.0");
  assert.equal(nextVersion("14.19.2.3", "14.20.0"), "14.20.0");
  assert.equal(nextVersion("14.20.0", "14.20.0"), "14.20.0.1");
  assert.equal(nextVersion("14.20.0.9", "14.20.0"), "14.20.0.10");
});

test("the fingerprint ignores the version and itself", () => {
  const a = item("14.20.0"), b = item("14.20.0.4");
  b.flags["midi-qol-content"] = { stamp: "x" };
  assert.equal(fingerprint(a), fingerprint(b));
  b.system.n = 2;
  assert.notEqual(fingerprint(a), fingerprint(b));
});

test("not an automation: left alone", () => {
  const plain = { name: "Demo", flags: {} };
  assert.equal(stampAutomation(plain, "14.20.0"), false);
  assert.deepEqual(plain, { name: "Demo", flags: {} });
});

test("no version: the module's; no fingerprint: set without a bump", () => {
  const fresh = item();
  assert.deepEqual(stampAutomation(fresh, "14.20.0"), { from: undefined, to: "14.20.0" });
  const old = item("14.19.0");
  assert.equal(stampAutomation(old, "14.20.0"), true);
  assert.equal(old.flags.cat.automation.version, "14.19.0");
  assert.equal(stampAutomation(old, "14.20.0"), false, "unchanged: nothing to do");
});

test("each change moves the version", () => {
  const it = item("14.19.0");
  stampAutomation(it, "14.20.0");
  it.system.n = 2;
  assert.deepEqual(stampAutomation(it, "14.20.0"), { from: "14.19.0", to: "14.20.0" });
  assert.equal(stampAutomation(it, "14.20.0"), false);
  it.system.n = 3;
  assert.deepEqual(stampAutomation(it, "14.20.0"), { from: "14.20.0", to: "14.20.0.1" });
  it.system.n = 4;
  assert.deepEqual(stampAutomation(it, "14.20.0"), { from: "14.20.0.1", to: "14.20.0.2" });
  it.system.n = 5;
  assert.deepEqual(stampAutomation(it, "14.21.0"), { from: "14.20.0.2", to: "14.21.0" });
});

test("no fingerprint yet, changed from its committed file: a bump", () => {
  const committed = item("14.20.0"), now = item("14.20.0");
  now.system.n = 2;
  assert.deepEqual(stampAutomation(now, "14.20.0", committed), { from: "14.20.0", to: "14.20.0.1" });
  const same = item("14.20.0");
  assert.equal(stampAutomation(same, "14.20.0", item("14.20.0")), true);
  assert.equal(same.flags.cat.automation.version, "14.20.0");
});
