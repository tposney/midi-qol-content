/**
 * Helpers of the midi-qol test suite (midi-qol-tests-next/src/test-helpers.ts) that the content batches use, copied
 * unchanged: keep them in step with the originals.
 */

// Type declarations - MidiQOL types come from midi-qol's globals.d.ts via tsconfig include
declare global {
  interface DocumentClassConfig {
    Combat: typeof Combat;
  }
}

// Use typeof for Workflow/TrapWorkflow instance types
export type WorkflowInstance = InstanceType<typeof MidiQOL.Workflow>;
export type TrapWorkflowInstance = InstanceType<typeof MidiQOL.TrapWorkflow>;

export const MODULE_ID = "midi-qol";

// Helper functions that will be populated from MidiQOL
export let completeItemUse: any;
export let completeActivityUse: any;
export let TrapWorkflow: any;
export let Workflow: any;
export let DummyWorkflow: any;
export let DamageOnlyWorkflow: any;
export let applyTokenDamage: any;
export let findNearby: any;
export let hasCondition: any;

// CE interface functions
export let CEHasEffectApplied: any;
export let CERemoveEffect: any;

export function initMidiQOLReferences() {
  const MidiQOL = globalThis.MidiQOL;
  if (!MidiQOL) {
    console.error("midi-qol-tests | MidiQOL not available");
    return false;
  }
  completeItemUse = MidiQOL.completeItemUse;
  completeActivityUse = MidiQOL.completeActivityUse;
  TrapWorkflow = MidiQOL.TrapWorkflow;
  Workflow = MidiQOL.Workflow;
  DummyWorkflow = (MidiQOL as any).DummyWorkflow;
  DamageOnlyWorkflow = MidiQOL.DamageOnlyWorkflow;
  applyTokenDamage = MidiQOL.applyTokenDamage;
  findNearby = MidiQOL.findNearby;
  hasCondition = MidiQOL.hasCondition;

  // CE functions - these may not be exported, so we'll define fallbacks
  CEHasEffectApplied = async ({ effectName, uuid }: { effectName: string, uuid: string }) => {
    const actor: any = await fromUuid(uuid);
    return actor?.effects?.some((e: any) => e.name === effectName) ?? false;
  };
  CERemoveEffect = async ({ effectName, uuid }: { effectName: string, uuid: string }) => {
    const actor: any = await fromUuid(uuid);
    const effect = actor?.effects?.find((e: any) => e.name === effectName);
    if (effect) await effect.delete();
  };

  return true;
}

export function busyWait(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function waitFor(condition: () => unknown, timeout = 5000, interval = 50): Promise<boolean> {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await condition()) return true; } catch { /* keep polling */ }
    await busyWait(interval);
  }
  return false;
}

/**
 * Resolves true when `hook` fires with arguments `matches` accepts, or false after `timeout` ms. Call it before the action
 * that fires the hook and await the result afterwards.
 */
export function waitForHook(hook: string, matches: (...args: any[]) => unknown = () => true, timeout = 5000): Promise<boolean> {
  return new Promise(resolve => {
    const id = Hooks.on(hook as any, (...args: any[]) => {
      try { if (!matches(...args)) return; } catch { return; }
      Hooks.off(hook as any, id); clearTimeout(timer); resolve(true);
    });
    const timer = setTimeout(() => { Hooks.off(hook as any, id); resolve(false); }, timeout);
  });
}

/**
 * Puts actors back after a test without racing their own removals (concentration's dependents, Stable ending on
 * healing, midi's 0 hit point statuses): ends concentration and restores hit points and death saves first, waits for
 * what that removes, then deletes the remaining effects `isTemp` picks in one call per actor.
 */
export async function restoreActors(actors: any[], isTemp: (effect: any) => boolean): Promise<void> {
  const effectCount = () => actors.map(a => a.effects.size).join();
  for (const actor of actors) {
    const concentration = actor.effects.filter((e: any) => e.statuses.has("concentrating") && isTemp(e));
    if (!concentration.length) continue;
    // Its dependents (on any creature) go after it, in their own time: wait until they have.
    const dependents = concentration.flatMap((e: any) => e.getDependents?.() ?? []).map((d: any) => d.uuid);
    // A rule or a combat's end may be ending the same concentration: one already gone is done
    try { await actor.deleteEmbeddedDocuments("ActiveEffect", concentration.map((e: any) => e.id).filter((id: string) => actor.effects.has(id))); }
    catch (err: any) { if (!/does not exist/.test(String(err?.message ?? err))) throw err; }
    await waitFor(() => dependents.every((uuid: string) => !fromUuidSync(uuid)), 5000);
  }
  for (const actor of actors) {
    const hp = actor.system.attributes.hp;
    await actor.update({ "system.attributes.hp.tempmax": null, "system.attributes.hp.temp": null, "system.attributes.hp.value": hp.max,
      "system.attributes.death.success": 0, "system.attributes.death.failure": 0 });
  }
  await waitForStable(effectCount, 400, 5000);
  // An effect that depends on another one being deleted goes with it: leave it out and wait for it.
  const doomed = new Set(actors.flatMap(actor => actor.effects.filter(isTemp).map((e: any) => e.uuid)));
  // Also a condition DAE added for a status one of them grants (Dependent Conditions): DAE removes it with them.
  const grantedByDoomed = (actor: any, effect: any) => actor.effects.some((other: any) => other !== effect && doomed.has(other.uuid) && [...effect.statuses].some(s => other.statuses.has(s)));
  const followers = actors.flatMap(actor => actor.effects.filter((e: any) => doomed.has(e.flags?.dnd5e?.dependentOn)
    || (e.flags?.dae?.autoCreated && grantedByDoomed(actor, e))).map((e: any) => e.uuid));
  for (const actor of actors) {
    const temp = actor.effects.filter((e: any) => isTemp(e) && !followers.includes(e.uuid));
    if (!temp.length) continue;
    try { await actor.deleteEmbeddedDocuments("ActiveEffect", temp.map((e: any) => e.id)); }
    catch (err) { throw new Error(`restoreActors ${actor.name} (${actor.uuid}): ${temp.map((e: any) => `${e.name}/${e.id}/${e.parent?.uuid}`).join(", ")}: ${err}`); }
  }
  await waitFor(() => followers.every(uuid => !fromUuidSync(uuid)), 5000);
  await waitForStable(effectCount, 400, 5000);
  dropOrphanTokens();
}

/**
 * Resolves once `read()` has returned the same value (compared as JSON) for `quiet` ms, or after `timeout` ms. For
 * waiting out asynchronous side effects whose end has no signal, such as OverTime damage after a turn change.
 */
export async function waitForStable(read: () => unknown, quiet = 500, timeout = 5000, interval = 50): Promise<void> {
  const end = Date.now() + timeout;
  let last = JSON.stringify(read());
  let since = Date.now();
  while (Date.now() < end) {
    await busyWait(interval);
    const now = JSON.stringify(read());
    if (now !== last) { last = now; since = Date.now(); }
    else if (Date.now() - since >= quiet) return;
  }
}

export function warn(...args: any[]) {
  console.warn("midi-qol-tests |", ...args);
}

/**
 * Token positions as they were the first time resetActors() ran this session, so a test that moves
 * a token cannot leak that position into later tests. A displaced attacker silently breaks any test
 * that depends on reach, flanking geometry or a token obstructing a line of sight.
 */
const homePositions = new Map<string, { x: number, y: number, elevation: number }>();

async function restoreTokenPositions() {
  const placeables = canvas.tokens?.placeables ?? [];
  if (!homePositions.size) {
    for (const t of placeables) homePositions.set(t.document.id!, { x: t.document.x!, y: t.document.y!, elevation: t.document.elevation! });
    return;
  }
  const updates: object[] = [];
  for (const t of placeables) {
    const home = homePositions.get(t.document.id!);
    if (!home) continue;
    const update: Record<string, unknown> = {};
    if (t.document.x !== home.x || t.document.y !== home.y || t.document.elevation !== home.elevation) Object.assign(update, home);
    // dnd5e 6 writes a size effect's token size into the token, unawaited: one removed at once can leave it behind
    const prototype = t.actor?.prototypeToken;
    if (prototype && (t.document._source.width !== prototype.width || t.document._source.height !== prototype.height))
      Object.assign(update, { width: prototype.width, height: prototype.height });
    if (Object.keys(update).length) updates.push({ _id: t.document.id, ...update });
  }
  if (updates.length) await canvas.scene?.updateEmbeddedDocuments("Token", updates);
}

export function updateUserTargets(targetIds: string[]) {
  game.user?.targets.forEach(t => t.setTarget(false, { releaseOthers: false }));
  for (const id of targetIds) {
    const token = canvas.tokens?.get(id);
    if (token) {
      // @ts-expect-error fvtt-types v14: setTarget takes releaseOthers only (the midi-qol test suite compiles against 13.x types)
      token.setTarget(true, { user: game.user!, releaseOthers: false, groupSelection: true });
    }
  }
}

/**
 * Wrapper for completeItemUse that disables fumbles during the test.
 * Use this instead of completeItemUse when fumbles could cause test failures.
 *
 * This uses the flags.midi-qol.noFumble.all flag on the attacker to prevent fumbles.
 */
export async function completeItemUseNoFumble(item: any, options: any = {}, dialogOptions: any = {}, messageOptions: any = {}): Promise<any> {
  const actor = item.parent;
  if (actor) {
    await (actor as any).setFlag("midi-qol", "noFumble.all", true);
  }
  try {
    return await MidiQOL.completeItemUse(item, options, dialogOptions, messageOptions);
  } finally {
    if (actor) {
      await (actor as any).unsetFlag("midi-qol", "noFumble.all");
    }
  }
}

/**
 * Wrapper for completeActivityUse that disables fumbles during the test.
 * Use this when you need to use a specific activity on an item.
 *
 * This uses the flags.midi-qol.noFumble.all flag on the attacker to prevent fumbles.
 */
export async function completeActivityUseNoFumble(activity: any, options: any = {}, dialogOptions: any = {}, messageOptions: any = {}): Promise<any> {
  const actor = activity.item?.parent;
  if (actor) {
    await (actor as any).setFlag("midi-qol", "noFumble.all", true);
  }
  try {
    return await MidiQOL.completeActivityUse(activity, options, dialogOptions, messageOptions);
  } finally {
    if (actor) {
      await (actor as any).unsetFlag("midi-qol", "noFumble.all");
    }
  }
}

export async function applySettings(settingName: string, force: boolean = false) {
  // Apply test settings directly to the database
  // force parameter ensures settings are saved without any UI interaction
  const MidiQOL = globalThis.MidiQOL;
  if (!MidiQOL) return;

  try {
    // Get fresh settings from the database to avoid stale data
    const settings: any = foundry.utils.deepClone(game.settings.get("midi-qol", "ConfigSettings"));

    if (settings && settingName === "FullAuto") {
      settings.autoRollAttack = true;
      settings.autoRollDamage = "always";
      settings.autoFastForward = ["attack", "damage"];
      settings.autoCheckHit = "all";
      settings.autoCheckSaves = "all";
      settings.autoApplyDamage = "yesCard";
      settings.checkFlanking = "off"; // Disable flanking by default - flanking tests enable it explicitly

      await game.settings.set("midi-qol", "ConfigSettings", settings);

      // Call fetchParams to ensure in-memory settings are updated
      MidiQOL.fetchParams();
    }
  } catch (err) {
    warn("Could not apply settings:", err);
  }
}

// Actor/Token names used in tests
export const actor1Name = "actor1";
export const actor2Name = "actor2";
export const actor3Name = "actor3"; // Used for ranged attacks - no enemies within 5ft
export const target1Name = "Orc1";
export const target2Name = "Orc2";
export const target3Name = "Skeleton1";
export const target4Name = "Orc3"; // Has wall between it and actor3 (full cover), token between it and Orc2 (half cover)
export const target5Name = "Orc4"; // On the "upper" level (elevation 20), sight disabled

export const workflowOptions = { targetConfirmation: "none" };

/** The scene the suites run on ("test scene"): its tokens are reset freely. */
export const TEST_SCENE_ID = "Ha0MAUFx9RWCQmui";

/**
 * Deletes every effect on the actor without racing midi: after midi's own status work for it (an HP change removing
 * unconscious runs after the update resolves), inside midi's per-actor effect queue, reading the ids just before the
 * delete. An effect a cascade (a dnd5e rider, a DAE dependent) deleted meanwhile counts as done.
 */
/** When a combat or combatant was last deleted: dnd5e's exits (Combat#_onExit deleting the action, bonus action and
 * reaction markers) run after the delete resolves, outside midi's effect queue */
let lastCombatExit = 0;
Hooks.on("deleteCombat", () => { lastCombatExit = Date.now(); });
Hooks.on("deleteCombatant", () => { lastCombatExit = Date.now(); });
const COMBAT_EXIT_MS = 1000;

export async function deleteAllEffects(actor: any): Promise<void> {
  const midi: any = globalThis.MidiQOL;
  // A combat just ended: its exits delete markers this would delete too (a second delete toasts "does not exist")
  const sinceExit = Date.now() - lastCombatExit;
  if (sinceExit < COMBAT_EXIT_MS) await new Promise(resolve => setTimeout(resolve, COMBAT_EXIT_MS - sinceExit));
  if (midi?.actorEffectsSettled) await midi.actorEffectsSettled(actor);
  else await busyWait(150);
  const remove = async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const ids = (actor.effects?.contents ?? []).map((e: any) => e.id).filter((id: string | null) => !!id);
      if (!ids.length) return;
      try {
        await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
        return;
      } catch (err: any) {
        if (!/does not exist/.test(String(err?.message ?? err))) throw err;
      }
    }
  };
  if (midi?.queueActorEffects) await midi.queueActorEffects(actor, remove);
  else await remove();
}

/**
 * Token documents registered as an actor's own that are not in their scene are dropped. Core registers every
 * TokenDocument with its base actor as it is initialised, the id-less one built while a token is being created too, and
 * never takes that one off; dnd5e's TokenDocument5e#_onRelatedUpdate then reads its `object` at the actor's next
 * embedded update, which makes it a canvas Token that is never drawn (no mesh). From then on the actor's next special
 * status (Invisible) throws inside its data preparation, on every later test of the page session: "Cannot read
 * properties of undefined (reading 'filters')". Unregistered here, their undrawn objects destroyed.
 * @returns what was dropped
 */
export function dropOrphanTokens(): string[] {
  const dropped: string[] = [];
  for (const actor of (game.actors ?? []) as Iterable<any>) {
    for (const token of [...(actor.getDependentTokens?.() ?? [])] as any[]) {
      // Only a document that was never created (no id) and whose object, if it has one, was never drawn (no mesh): a
      // placement's live preview and a token being deleted are core's, and destroying a drawn token's object breaks the canvas
      if (token.id || token._object?.mesh) continue;
      dropped.push(`${actor.name}: ${token.name}${token._object ? " (with an undrawn canvas object)" : ""}`);
      try { token._object?.destroy?.({ children: true }); } catch { /* never drawn */ }
      token._object = null;
      // Core makes no new object for a destroyed document
      token._destroyed = true;
      actor._unregisterDependentToken?.(token);
    }
  }
  return dropped;
}

export async function resetActors() {
  // Every token on the viewed scene loses its effects and HP below its maximum: never on another scene.
  if (canvas?.scene?.id !== TEST_SCENE_ID) {
    throw new Error(`midi-qol-tests | view "test scene" (${TEST_SCENE_ID}) before running: resetActors resets every token on the viewed scene, which is "${canvas?.scene?.name}"`);
  }
  // Force a re-read of config settings from the database to ensure clean state between tests
  try {
    if (globalThis.MidiQOL?.fetchParams) {
      globalThis.MidiQOL.fetchParams();
    }
  } catch (err) {
    console.warn("midi-qol-tests | fetchParams failed:", err);
  }

  dropOrphanTokens();
  await restoreTokenPositions();

  const midiFlags = ["advantage", "disadvantage", "noAdvantage", "noDisadvantage", "grants", "fail", "min", "max", "critical", "noCritical", "fumble", "noFumble", "superSaver", "semiSuperSaver", "magicResistance"];

  for (let name of [actor1Name, actor2Name, actor3Name, target1Name, target2Name, target3Name, target4Name, target5Name]) {
    // A token on a level not being viewed has no canvas token: its actor by its document
    const a: Actor = getToken(name) ? getActor(name) : getSceneTokenDocument(name)?.actor ?? getActor(name);
    // HP and spell slots back to full: tests cast spells, and slots used up made later casts fail
    const system: any = a.system;
    const slots = Object.fromEntries(Object.entries(system.spells ?? {})
      .filter(([, slot]: [string, any]) => slot?.max && slot.value < slot.max)
      .map(([level, slot]: [string, any]) => [`system.spells.${level}.value`, slot.max]));
    const update: Record<string, unknown> = { "system.attributes.hp.value": system.attributes.hp.max, ...slots };
    await a.update(update);

    // Clear flags first (only if they exist to avoid unnecessary db calls)
    if (a.getFlag("dnd5e", "initiativeAdv")) await a.unsetFlag("dnd5e", "initiativeAdv");
    if (a.getFlag("dnd5e", "initiativeDisadv")) await a.unsetFlag("dnd5e", "initiativeDisadv");
    for (const flag of midiFlags) {
      if (a.getFlag(MODULE_ID, flag)) await a.unsetFlag(MODULE_ID, flag);
    }
    await clearRollField(a, ROLL_FIELD_KINDS);

    // Then remove effects, once midi's status work from the HP change is done (it removes unconscious after the
    // update resolves) and through its effect queue
    const effects = a.effects?.contents ?? [];
    if (effects.length > 0) {
      const effectInfo = effects.map(e => `${e.name} (${e.id})`).join(", ");
      console.log(`midi-qol-tests | resetActors removing effects from ${name}: ${effectInfo}`);
      await deleteAllEffects(a);
    }
  }
  const tokens: Token[] | undefined = canvas.tokens.placeables;
  if (tokens) {
    for (let token of tokens) {
      if (token.actor) {
        const actor: Actor = token.actor;

        // Clear flags first (only if they exist to avoid unnecessary db calls)
        if (actor.getFlag("dnd5e", "initiativeAdv")) await actor.unsetFlag("dnd5e", "initiativeAdv");
        if (actor.getFlag("dnd5e", "initiativeDisadv")) await actor.unsetFlag("dnd5e", "initiativeDisadv");
        for (const flag of midiFlags) {
          if (actor.getFlag(MODULE_ID, flag)) await actor.unsetFlag(MODULE_ID, flag);
        }
        await clearRollField(actor, ROLL_FIELD_KINDS);

        // @ts-expect-error no dnd5e-types
        await actor.update({ "system.attributes.hp.value": actor.system.attributes.hp.max });

        // Then remove effects, as above
        if (actor.effects?.size) await deleteAllEffects(actor);
      }
    }
  }
}

export function getToken(tokenName: string): Token | undefined {
  const allTokens: Token[] | undefined = canvas.tokens?.placeables;
  let token: Token | undefined = allTokens?.find(t => t.name === tokenName)
  return token;
}

/** Find a token by name across all levels via scene token documents.
 *  Returns the Token placeable if on the current level, otherwise constructs
 *  a minimal token-like object from the TokenDocument for vision testing.
 */
export function getSceneTokenDocument(tokenName: string): any | undefined {
  return canvas.scene?.tokens?.find((t: any) => t.name === tokenName);
}

export function getActor(tokenName: string): Actor {
  const token: Token | undefined = getToken(tokenName);
  if (token?.actor) {
    const actor: Actor = token.actor
    // @ts-expect-error protected
    actor._initialize();
    return actor;
  };
  const actor = game.actors?.getName(tokenName);
  if (!actor) throw new Error(`No such actor ${tokenName}`)
    // @ts-expect-error protected
    actor?._initialize();
  return actor;
}

export function getActorItem(actor: Actor, itemName: string) {
  const item = actor?.items.getName(itemName);
  if (!item) throw new Error(`Could not find item ${itemName} on actor ${actor.name}`);
  return item;
}

/**
 * Creates a chat message to identify the current test being run.
 * @param testId The unique test ID in format "batch.test" (e.g., "1.3")
 * @param testName The name of the test
 */
export async function testMessage(testId: string, testName: string): Promise<void> {
  await ChatMessage.create({ content: `Test ${testId}: ${testName}` } as any);
}

function isHeavy(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (value instanceof foundry.abstract.DataModel || value instanceof foundry.canvas.placeables.PlaceableObject) return true;
  if (globalThis.MidiQOL?.Workflow && value instanceof globalThis.MidiQOL.Workflow) return true;
  if (value instanceof Set || Array.isArray(value)) return [...value].slice(0, 5).some(isHeavy);
  return false;
}

function label(value: unknown): unknown {
  if (!isHeavy(value)) return value;
  if (value instanceof Set || Array.isArray(value)) return `${value.constructor.name}[${[...value].map(label).join(", ")}]`;
  const v: any = value;
  return `${v.constructor?.name ?? "Object"} ${v.uuid ?? v.document?.uuid ?? v.id ?? ""}`.trim();
}

/**
 * A failed assertion on a document, placeable or workflow is reported by label, without a diff: mocha's diff
 * copies the whole object graph (a TokenDocument reaches its scene and every token), which runs the tab out of memory.
 */
export function guardAssertionDiffs() {
  if (typeof chai === "undefined") return;
  const proto: any = chai.Assertion.prototype;
  if (!proto || proto.assert.__midiGuarded) return;
  const assert = proto.assert;
  proto.assert = function (...args: unknown[]) {
    try {
      return assert.apply(this, args);
    } catch (err) {
      const e: any = err;
      if (e?.name === "AssertionError" && (isHeavy(e.actual) || isHeavy(e.expected))) {
        e.actual = label(e.actual);
        e.expected = label(e.expected);
        e.showDiff = false;
      }
      throw err;
    }
  };
  proto.assert.__midiGuarded = true;
}

/** Clear `field` (fail, success, min or max) in every dnd5e roll field the actor's source sets it in. */
type RollFieldKind = "fail" | "success" | "min" | "max";
const ROLL_FIELD_KINDS: RollFieldKind[] = ["fail", "success", "min", "max"];
export async function clearRollField(actor: any, field: RollFieldKind | RollFieldKind[]) {
  if (!actor) return;
  const fields = [field].flat();
  const flat = foundry.utils.flattenObject(actor._source?.system ?? {}) as Record<string, any>;
  const keys = Object.keys(flat).filter(key => fields.some(f => key.endsWith(`.roll.${f}`) || (key.startsWith("rolls.") && key.endsWith(`.${f}`)))
    && flat[key] !== null && flat[key] !== undefined);
  if (keys.length) await actor.update(Object.fromEntries(keys.map(key => [`system.${key}`, null])));
}

/** midi's bonus prompt (a BonusPromptApp, or a provider's window built on it) */
export function isBonusPrompt(app: any): boolean {
  for (let proto = Object.getPrototypeOf(app ?? {}); proto; proto = Object.getPrototypeOf(proto))
    if (proto.constructor?.name === "BonusPromptApp") return true;
  return false;
}

/** A bonus offered in a bonus prompt, by label: its text, and choose() picks it (tick and Apply, or its button). */
export function bonusOption(dialog: any, label: string): { text: string, choose(): void } | undefined {
  const row = [...(dialog?.element.querySelectorAll("li") ?? [])].find((li: any) => li.querySelector("input[name='bonus']") && li.textContent.includes(label)) as HTMLElement | undefined;
  if (row) return {
    text: row.textContent ?? "",
    choose: () => {
      row.querySelector<HTMLInputElement>("input[name='bonus']")!.checked = true;
      dialog.element.querySelector("[data-bonus-action='apply']").click();
    }
  };
  const button = [...(dialog?.element.querySelectorAll(".dialog-button") ?? [])].find((b: any) => b.textContent.includes(label)) as HTMLElement | undefined;
  return button && { text: button.textContent ?? "", choose: () => button.click() };
}

/** The choices a bonus or reaction prompt shows (row or button texts; a reaction prompt's decline excluded) */
export function promptChoices(dialog: any): string[] {
  const rows = [...(dialog?.element.querySelectorAll("li") ?? [])].filter((li: any) => li.querySelector("input[name='bonus']"));
  if (rows.length) return rows.map((li: any) => li.textContent.replace(/\s+/g, " ").trim());
  return [...(dialog?.element.querySelectorAll(".dialog-button") ?? [])].filter((b: any) => !b.classList.contains("decline")).map((b: any) => b.textContent.replace(/\s+/g, " ").trim());
}

/**
 * For a batch that tests the bonus prompt itself: offers are shown even when they can't change the result (midi-next
 * M15 5b hides those for a user who can see the outcome, which would make a random roll decide whether a test's
 * prompt opens). Registers the batch's before/after; the user's value is put back.
 */
export function showEveryOffer(context: any) {
  let saved: unknown;
  context.before(async function () {
    saved = game.settings.get("midi-qol" as any, "ShowAllBonusOffers" as any);
    if (saved !== true) await game.settings.set("midi-qol" as any, "ShowAllBonusOffers" as any, true as any);
  });
  context.after(async function () {
    if (saved !== true) await game.settings.set("midi-qol" as any, "ShowAllBonusOffers" as any, saved as any);
  });
}


/**
 * Runs `use` with the `level` notifications matching `pattern` caught, not shown: the message a test causes on purpose
 * (a full run records every error shown as a fault). Others are still shown. At least `min` are expected, waited for up
 * to `timeout` ms after `use`. Returns `use`'s result and the messages caught.
 */
export async function expectNotification<T>(level: "error" | "warn", pattern: RegExp, use: () => Promise<T>, { min = 1, timeout = 2000 } = {}): Promise<{ result: T, caught: string[] }> {
  const notifications: any = ui.notifications;
  const own = Object.hasOwn(notifications, level);
  const shown = notifications[level];
  const caught: string[] = [];
  notifications[level] = (message: any, ...rest: any[]) => {
    const text = String(message?.message ?? message);
    if (pattern.test(text)) { caught.push(text); return undefined; }
    return shown.call(notifications, message, ...rest);
  };
  try {
    const result = await use();
    await waitFor(() => caught.length >= min, timeout);
    chai.assert.isAtLeast(caught.length, min, `the ${level} ${pattern} shown`);
    return { result, caught };
  } finally {
    if (own) notifications[level] = shown;
    else delete notifications[level];
  }
}
