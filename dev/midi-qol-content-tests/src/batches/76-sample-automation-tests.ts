/**
 * 76 - Sample Automation Tests
 *
 * midi's sample items whose automation runs through CAT macros (moved from ember-packs): the macros are registered,
 * the items say they need CAT, and representative ones work: forced movement, Regeneration (the Troll's suppression
 * and revival), Life Drain, the Vampire's Bite, Death Burst, a Torch, Lesser Restoration and Stench. actor1 and Orc2
 * are 5 feet apart.
 */

import { resetActors, getActor, getToken, completeActivityUse, completeActivityUseNoFumble, workflowOptions, testMessage, waitFor, waitForHook, updateUserTargets, restoreActors, actor1Name, target2Name } from '../helpers.js';

const PACK = "Compendium.midi-qol-content.midiqol-sample-items.Item";
const CAT_NOTE = "Automation requires Coven's Automation Toolkit (CAT)";
const ITEMS = {
  regenerationTroll: "mqmRegenerationT", lifeDrainSpecter: "mqmLifeDrainSpec", vampireBite: "mqmBiteVampire00", deathBurstDust: "mqmDeathBurstDus",
  torch: "mqsTorch00000000", lesserRestoration: "mqsLesserRestora", stenchGhast: "mqmStenchGhast00"
};

export function register76SampleAutomationTests() {
  globalThis.quench.registerBatch(
    "quench.midi-qol.sampleAutomation",
    (context) => {
      const { describe, it, before, afterEach } = context;
      const assert: any = context.assert;
      let actor: any, orc: any, orcToken: any, actorToken: any;
      const created: { actor: any, id: string }[] = [];
      let combat: any;
      let orcPosition: any;

      async function add(owner: any, id: string, changes: any = {}) {
        const data = (await fromUuid(`${PACK}.${id}`) as any).toObject();
        foundry.utils.mergeObject(data, changes);
        const [item] = await owner.createEmbeddedDocuments("Item", [data]);
        created.push({ actor: owner, id: item.id });
        return item;
      }
      async function use(item: any, activityId: string, targets: any[], options: any = {}) {
        const fresh = await fromUuid(item.uuid) as any;
        return completeActivityUse(fresh.system.activities.get(activityId),
          { midiOptions: { targetUuids: targets.map(t => t.document.uuid), workflowOptions, ...options }, consume: { spellSlot: false } }, { configure: false }, {});
      }
      const activityOfType = (item: any, type: string) => item.system.activities.find((a: any) => a.type === type);
      async function effectNamed(target: any, name: string, changes: any[] = [], statuses: string[] = []) {
        await target.createEmbeddedDocuments("ActiveEffect", [{ name: `zz ${name}`, statuses, system: { changes } }]);
      }
      const override = (key: string, value: string) => ({ key, type: "override", phase: "initial", value });
      const clearTestEffects = (target: any) => target.deleteEmbeddedDocuments("ActiveEffect", target.effects.filter((e: any) => e.name.startsWith("zz ")).map((e: any) => e.id));
      async function newCombat(first: any, second: any) {
        const Combat: any = getDocumentClass("Combat");
        combat = await Combat.create({ scene: canvas.scene?.id, active: true });
        await combat.createEmbeddedDocuments("Combatant", [
          { tokenId: first.id, sceneId: first.scene.id, actorId: first.document.actorId, initiative: 20 },
          { tokenId: second.id, sceneId: second.scene.id, actorId: second.document.actorId, initiative: 10 }]);
        return combat;
      }
      // Runs `act` and resolves when `actor`'s hit points next change, or false after the timeout.
      async function hpChange(target: any, act: () => Promise<unknown>, timeout = 8000) {
        const changed = waitForHook("updateActor", (a: any, update: any) => a === target && foundry.utils.hasProperty(update, "system.attributes.hp"), timeout);
        await act();
        return changed;
      }
      const hp = (target: any) => target.system.attributes.hp;
      const dialogWith = (text: string) => [...foundry.applications.instances.values()]
        .find((app: any) => app.rendered && app.constructor.name === "DialogApp" && app.element?.textContent?.includes(text)) as any;
      const press = (app: any, label: string) => [...app.element.querySelectorAll('button[data-action="confirm"]')]
        .find((b: any) => b.textContent.trim() === label)?.click();

      describe("76. Sample Automation Tests", function () {
        before(async function () {
          this.timeout(30000);
          await resetActors();
          actor = getActor(actor1Name);
          actorToken = actor.getActiveTokens()[0];
          orcToken = getToken(target2Name);
          orc = orcToken.actor;
          orcPosition = { x: orcToken.document.x, y: orcToken.document.y };
        });
        afterEach(async function () {
          this.timeout(30000);
          updateUserTargets([]);
          if (combat) { await combat.delete(); combat = undefined; }
          await restoreActors([actor, orc], (e: any) => e.name.startsWith("zz ") || ["dead", "poisoned", "restrained", "prone"].some(s => e.statuses.has(s))
            || e.flags?.["midi-qol"]?.auraImmune || e.flags?.["midi-qol"]?.fearAuraImmune);
          // A burst catches the creatures beside the Orc too (76.7's hurts actor2 and Skeleton1): every creature's hit points back
          for (const token of canvas!.scene!.tokens) {
            const hp = (token.actor as any)?.system.attributes.hp;
            if (hp && hp.value < hp.max) await token.actor!.update({ "system.attributes.hp.value": hp.max } as any);
          }
          for (const { actor: owner, id } of created.splice(0)) if (owner.items.has(id)) await owner.deleteEmbeddedDocuments("Item", [id]);
          if (orcToken.document.x !== orcPosition.x || orcToken.document.y !== orcPosition.y) await orcToken.document.update(orcPosition, { animate: false, isUndo: true } as any);
          for (const app of [...foundry.applications.instances.values()] as any[]) if (app.rendered && app.constructor.name === "DialogApp") await app.close();
        });

        it("76.1 every CAT macro midi's sample items reference is registered", async function () {
          await testMessage("76.1", "sample item CAT macros are registered");
          this.timeout(30000);
          const registry = (globalThis as any).cat.lib.constants.macros;
          const missing: string[] = [];
          const check = (name: string, macros: any) => {
            for (const entries of Object.values(macros ?? {}) as any[]) for (const m of entries ?? []) {
              if (m.source !== "midi-qol") continue;
              if (!registry.fnMacros.has(`midi-qol|${m.identifier}|${m.rules}`) && !registry.fnMacros.has(`midi-qol|${m.identifier}|all`)) missing.push(`${name}: ${m.identifier}`);
            }
          };
          const pack: any = game.packs.get("midi-qol-content.midiqol-sample-items");
          for (const item of await pack.getDocuments()) {
            check(item.name, item.flags.cat?.macros);
            for (const activity of item.system.activities ?? []) check(`${item.name} (${activity.name})`, activity.flags?.cat?.macros);
            for (const effect of item.effects) check(`${item.name} (${effect.name})`, effect.flags?.cat?.macros);
          }
          assert.deepEqual(missing, [], "no unregistered macro");
        });

        it("76.2 every sample item using a midi CAT macro says it needs CAT", async function () {
          await testMessage("76.2", "sample items using CAT macros carry the CAT note");
          this.timeout(30000);
          // automation-notes (every automation lists it) only restores the notes block; it needs CAT but runs only from CAT's medkit.
          const usesMidiMacro = (macros: any) => Object.values(macros ?? {}).some((entries: any) => (entries ?? []).some((m: any) => m.source === "midi-qol" && m.identifier !== "automation-notes"));
          const noteInBlock = (html: string) => {
            const wrapper = document.createElement("div");
            wrapper.innerHTML = html;
            return wrapper.querySelector(":scope > .cat-description")?.textContent?.includes(CAT_NOTE) ?? false;
          };
          const pack: any = game.packs.get("midi-qol-content.midiqol-sample-items");
          const unmarked = (await pack.getDocuments()).filter((item: any) => item.flags.cat?.automation?.version
            && (usesMidiMacro(item.flags.cat?.macros) || item.system.activities?.some((a: any) => usesMidiMacro(a.flags?.cat?.macros)) || item.effects.some((e: any) => usesMidiMacro(e.flags?.cat?.macros)))
            && !noteInBlock(item.system.description.value)).map((item: any) => item.name);
          assert.deepEqual(unmarked, [], "every one has the note, in its notes block");
        });

        it("76.3 forced movement pushes a creature that fails the save", async function () {
          await testMessage("76.3", "forced movement on a failed save");
          this.timeout(30000);
          const [item] = await actor.createEmbeddedDocuments("Item", [{ name: "zz Shove Wave", type: "feat", system: { activities: { zzShoveSave00000: { _id: "zzShoveSave00000", type: "save",
            activation: { type: "action" }, save: { ability: ["str"], dc: { calculation: "", formula: "40" } }, target: { affects: { type: "creature", count: "1" } }, range: { units: "any" },
            midiProperties: { forceConsumeDialog: "never" } } } },
            flags: { "midi-qol": { forcedMovement: [{ activity: "zzShoveSave00000", when: "failedSave", direction: "push", distance: 10 }] },
              cat: { macros: { roll: [{ source: "midi-qol-content", rules: "all", identifier: "forced-movement" }] } } } }]);
          created.push({ actor, id: item.id });
          const before = MidiQOL.computeDistance(actorToken, orcToken);
          const moved = waitForHook("updateToken", (doc: any) => doc === orcToken.document, 10000);
          await use(item, "zzShoveSave00000", [orcToken]);
          assert.isTrue(await moved, "the target moves");
          await waitFor(() => MidiQOL.computeDistance(actorToken, orcToken) >= before + 10, 3000);
          assert.equal(MidiQOL.computeDistance(actorToken, orcToken), before + 10, "10 feet further away");
        });

        it("76.4 the Troll's Regeneration heals, stops after fire damage and revives at 0 hit points", async function () {
          await testMessage("76.4", "Troll Regeneration");
          this.timeout(60000);
          await add(orc, ITEMS.regenerationTroll);
          await orc.update({ "system.attributes.hp.value": 1 });
          await newCombat(orcToken, actorToken);
          const regenerated = () => waitForHook("midi-qol.RollComplete", (w: any) => w.item?.name === "Regeneration", 10000);
          const firstHeal = regenerated();
          await combat.startCombat();
          assert.isTrue(await firstHeal, "it heals at the start of its turn");
          assert.equal(hp(orc).value, Math.min(hp(orc).max, 16), "by 15");
          await combat.nextTurn();
          await orc.update({ "system.attributes.hp.value": 1 });
          const [fire] = await actor.createEmbeddedDocuments("Item", [{ name: "zz Ember", type: "feat", system: { activities: { zzEmberDamage000: { _id: "zzEmberDamage000", type: "damage",
            activation: { type: "action" }, target: { affects: { type: "creature", count: "1" } }, range: { units: "any" },
            damage: { parts: [{ custom: { enabled: true, formula: "1" }, types: ["fire"] }] }, midiProperties: { forceConsumeDialog: "never" } } } } }]);
          created.push({ actor, id: fire.id });
          await orc.update({ "system.attributes.hp.value": 3 });
          // The rule's state, on the item's Regeneration effect
          const stopped = () => orc.items.getName("Regeneration")?.effects.get("regenerationRule")?.getFlag("midi-qol", "entryState")?.regeneration?.stopped === 1;
          await use(fire, "zzEmberDamage000", [orcToken]);
          assert.isTrue(await waitFor(stopped, 8000), "fire damage is recorded");
          const hpBefore = hp(orc).value;
          assert.isFalse(await hpChange(orc, () => combat.nextTurn(), 4000), "no healing on the turn after fire damage");
          assert.equal(hp(orc).value, hpBefore, "hit points unchanged");
          await combat.nextTurn();
          // midi marks it Dead at 0 hit points (toggling Dead here too would race midi's own).
          await orc.update({ "system.attributes.hp.value": 0 });
          await waitFor(() => orc.statuses.has("dead"), 5000);
          const revived = regenerated();
          await combat.nextTurn();
          assert.isTrue(await revived, "it regenerates from 0 hit points");
          await waitFor(() => !orc.statuses.has("dead"), 3000);
          assert.isAbove(hp(orc).value, 0, "back above 0");
          assert.isFalse(orc.statuses.has("dead"), "and no longer Dead");
        });

        // midi's card notes on a use card (the drain's and the heal's), by their text
        const notesOn = (workflow: any, text: string) => game.messages!.contents.filter((m: any) => m.type === "midi-qol.note"
          && (m._source.system?.origin === workflow?.chatCard?.id) && String(m.system?.html ?? "").includes(text));

        it("76.5 the Specter's Life Drain lowers the target's hit point maximum by the damage", async function () {
          await testMessage("76.5", "Life Drain on a hit");
          this.timeout(30000);
          const item = await add(actor, ITEMS.lifeDrainSpecter);
          await effectNamed(orc, "easy to hit", [override("system.attributes.ac.override", "1")]);
          const max = hp(orc).max;
          const drained = waitForHook("updateActor", (a: any, update: any) => a === orc && foundry.utils.hasProperty(update, "system.attributes.hp.tempmax"), 10000);
          const workflow = await completeActivityUseNoFumble(activityOfType(item, "attack"), { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions } }, { configure: false }, {});
          assert.ok(workflow?.hitTargets?.size, "the attack hits");
          assert.isTrue(await drained, "the maximum drops");
          const lost = max - hp(orc).value;
          assert.equal(hp(orc).tempmax, -lost, "by the damage taken");
          assert.isTrue(await waitFor(() => notesOn(workflow, `hit point maximum reduced by ${lost}`).length > 0, 5000), "noted on the Life Drain card");
        });

        it("76.6 the Vampire's Bite needs a held or willing target, then drains and heals", async function () {
          await testMessage("76.6", "Vampire Bite target restriction and drain");
          this.timeout(40000);
          const item = await add(actor, ITEMS.vampireBite);
          const bite = activityOfType(item, "save");
          const asked = waitFor(() => dialogWith("willing"), 8000);
          const refused = use(item, bite.id, [orcToken]);
          assert.ok(await asked, "the GM is asked whether it is willing");
          press(dialogWith("willing"), "No");
          const workflow = await refused;
          assert.equal(hp(orc).value, hp(orc).max, "no bite on an unwilling, free target");
          assert.ok(!workflow || workflow.aborted, "the use is cancelled");
          await effectNamed(orc, "held", [override("system.abilities.con.save.roll.max", "1")], ["restrained"]);
          await actor.update({ "system.attributes.hp.value": hp(actor).max - 20 });
          const before = hp(actor).value;
          const healed = waitForHook("updateActor", (a: any, update: any) => a === actor && foundry.utils.hasProperty(update, "system.attributes.hp.value"), 10000);
          await use(item, bite.id, [orcToken]);
          assert.isTrue(await healed, "the vampire regains hit points");
          await waitFor(() => (hp(orc).tempmax ?? 0) < 0, 3000);
          assert.isBelow(hp(orc).tempmax ?? 0, 0, "the target's maximum drops");
          // Healing stops at the vampire's maximum (the 3d8 can drain more than the 20 it is missing)
          assert.equal(hp(actor).value - before, Math.min(-hp(orc).tempmax, hp(actor).max - before), "the vampire regains what the target's maximum lost");
        });

        it("76.7 a Mephit's Death Burst runs when it gains the Dead status", async function () {
          await testMessage("76.7", "Death Burst on death");
          this.timeout(30000);
          await add(orc, ITEMS.deathBurstDust);
          await effectNamed(actor, "fails", [override("system.abilities.dex.save.roll.max", "1"), override("system.abilities.con.save.roll.max", "1")]);
          const hurt = waitForHook("updateActor", (a: any, update: any) => a === actor && foundry.utils.hasProperty(update, "system.attributes.hp.value"), 15000);
          await orc.toggleStatusEffect("dead", { active: true });
          assert.isTrue(await hurt, "the creature within 5 feet is caught in the burst");
          assert.isBelow(hp(actor).value, hp(actor).max, "and takes damage");
        });

        it("76.8 a Torch lights its holder and Extinguish puts it out", async function () {
          await testMessage("76.8", "Torch light and extinguish");
          this.timeout(30000);
          const item = await add(actor, ITEMS.torch, { "system.quantity": 2 });
          const light = item.system.activities.find((a: any) => a.name === "Light");
          const out = item.system.activities.find((a: any) => a.name === "Extinguish");
          const lit = () => actor.effects.find((e: any) => e.origin?.startsWith(item.uuid) || e.name === "Torch" || e.name?.startsWith("Torch"));
          await use(item, light.id, []);
          await waitFor(() => lit(), 5000);
          assert.ok(lit(), "the holder has the lit effect");
          await waitFor(() => actorToken.document.light.bright >= 20, 3000);
          assert.isAtLeast(actorToken.document.light.bright, 20, "bright light 20 feet");
          const gone = waitForHook("deleteActiveEffect", (e: any) => e.parent === actor, 8000);
          await use(item, out.id, []);
          assert.isTrue(await gone, "Extinguish removes it");
          assert.notOk(lit(), "no lit effect left");
        });

        it("76.9 Lesser Restoration ends the target's Poisoned condition", async function () {
          await testMessage("76.9", "Lesser Restoration ends a condition");
          this.timeout(30000);
          const item = await add(actor, ITEMS.lesserRestoration);
          await orc.toggleStatusEffect("poisoned", { active: true });
          const cured = waitForHook("deleteActiveEffect", (e: any) => e.parent === orc && e.statuses.has("poisoned"), 10000);
          await use(item, item.system.activities.contents[0].id, [orcToken]);
          assert.isTrue(await cured, "the Poisoned effect is removed");
          assert.isFalse(orc.statuses.has("poisoned"), "no longer Poisoned");
        });

        it("76.10 Stench poisons a creature starting its turn nearby, and a success makes it immune", async function () {
          await testMessage("76.10", "Stench save and immunity");
          this.timeout(40000);
          await add(orc, ITEMS.stenchGhast);
          await effectNamed(actor, "fails", [override("system.abilities.con.save.roll.max", "1")]);
          await newCombat(orcToken, actorToken);
          await combat.startCombat();
          const poisoned = waitForHook("createActiveEffect", (e: any) => e.parent === actor && e.statuses.has("poisoned"), 10000);
          await combat.nextTurn();
          assert.isTrue(await poisoned, "Poisoned on a failure");
          await actor.deleteEmbeddedDocuments("ActiveEffect", actor.effects.filter((e: any) => e.statuses.has("poisoned")).map((e: any) => e.id));
          await clearTestEffects(actor);
          await effectNamed(actor, "succeeds", [override("system.abilities.con.save.roll.min", "40")]);
          const immune = waitForHook("createActiveEffect", (e: any) => e.parent === actor && e.flags?.["midi-qol"]?.auraImmune, 10000);
          await combat.nextTurn();
          await combat.nextTurn();
          assert.isTrue(await immune, "immune after a success");
          assert.isFalse(actor.statuses.has("poisoned"), "and not Poisoned");
        });
      });
    },
    { displayName: "76. Sample Automation Tests" }
  );
}
