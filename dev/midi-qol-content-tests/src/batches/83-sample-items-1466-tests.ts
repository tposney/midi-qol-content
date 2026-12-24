/**
 * 83 - Sample Items 14.6.6 Tests (not selected by default: run on request)
 *
 * The sample items added in midi-qol 14.6.6, each new set of sample items gets its own batch so it can be run on its
 * own: the NPC monster features Ambusher, Brave,
 * Dark Devotion, Keen Senses, Steadfast and Sure-Footed; Legendary Resistance's sample retired (83.8 tests the built-in one). Brave, Dark
 * Devotion and Sure-Footed use CAT's condition resistance. Layout as batch 77: actor1 (36,18), Orc2 (36,19),
 * actor2 (36,20), Skeleton1 (37,19) in grid squares of 100 px; every test restores it.
 */

import { resetActors, getActor, getToken, completeActivityUse, completeActivityUseNoFumble, workflowOptions, testMessage, waitFor, waitForHook, updateUserTargets, restoreActors, actor1Name, actor2Name, target2Name, isBonusPrompt, bonusOption, showEveryOffer, dropOrphanTokens } from '../helpers.js';

const PACK = "Compendium.midi-qol-content.midiqol-sample-items.Item";
const SCENE = "Ha0MAUFx9RWCQmui";
const LAYOUT: Record<string, [number, number]> = { actor1: [3600, 1800], Orc2: [3600, 1900], actor2: [3600, 2000], actor3: [3600, 2300], Orc1: [3200, 1900], Orc3: [3600, 2500], Skeleton1: [3700, 1900], Orc4: [4000, 2400] };

export function register83SampleItems1466Tests() {
  globalThis.quench.registerBatch(
    "quench.midi-qol.sampleItems1466",
    (context) => {
      showEveryOffer(context);
      const { describe, it, before, beforeEach, afterEach } = context;
      const assert: any = context.assert;
      let a1: any, a2: any, orc: any, a1Token: any, orcToken: any;
      const created: { actor: any, id: string }[] = [];
      let combat: any;
      let orcResources: any;
      const cleanups: (() => Promise<unknown> | unknown)[] = [];

      const scene = () => game.scenes!.get(SCENE) as any;
      const sceneActors = () => [...new Map(scene().tokens.filter((t: any) => t.actor && t.object).map((t: any) => [t.actor.uuid, t.actor])).values()] as any[];
      const hp = (actor: any) => actor.system.attributes.hp;
      async function add(owner: any, id: string) {
        const data = (await fromUuid(`${PACK}.${id}`) as any).toObject();
        const [item] = await owner.createEmbeddedDocuments("Item", [data]);
        created.push({ actor: owner, id: item.id });
        return item;
      }
      async function addData(owner: any, data: any) {
        const [item] = await owner.createEmbeddedDocuments("Item", [data]);
        created.push({ actor: owner, id: item.id });
        return item;
      }
      const override = (key: string, value: string) => ({ key, type: "override", phase: "initial", value });
      const zz = (actor: any, name: string, changes: any[] = [], statuses: string[] = []) =>
        actor.createEmbeddedDocuments("ActiveEffect", [{ name: `zz ${name}`, statuses, system: { changes } }]);
      const SAVE = (ability: string, fails: boolean) => override(`system.abilities.${ability}.save.roll.${fails ? "max" : "min"}`, fails ? "1" : "40");
      const findApp = (test: (app: any) => boolean) => [...foundry.applications.instances.values()].find((app: any) => app.rendered && test(app)) as any;
      async function waitApp(test: (app: any) => boolean, timeout = 10000) {
        await waitFor(() => findApp(test), timeout);
        return findApp(test);
      }
      const hpChange = (actor: any, timeout = 10000) => waitForHook("updateActor", (a: any, u: any) => a.uuid === actor.uuid && foundry.utils.hasProperty(u, "system.attributes.hp"), timeout);
      async function newCombat(...tokens: any[]) {
        const Combat: any = getDocumentClass("Combat");
        combat = await Combat.create({ scene: SCENE, active: true });
        await combat.createEmbeddedDocuments("Combatant", tokens.map((t, i) => ({ tokenId: t.id, sceneId: SCENE, actorId: t.document.actorId, initiative: 30 - i })));
        return combat;
      }
      /** A save (DC 30) whose effect gives `status`, used by `user` on `target`; resolves with the target's save roll mode */
      async function saveAgainst(user: any, target: any, ability: string, status: string) {
        const item = await addData(user, { name: `zz Inflict ${status}`, type: "feat", effects: [{ _id: "zzInflictEffect0", name: `zz ${status}`, statuses: [status], transfer: false, system: { changes: [] } }],
          system: { activities: { zzInflictSave000: { _id: "zzInflictSave000", type: "save", activation: { type: "action" }, target: { affects: { type: "creature", count: "1" } }, range: { units: "any" },
            save: { ability: [ability], dc: { calculation: "", formula: "30" } }, effects: [{ _id: "zzInflictEffect0" }], midiProperties: { forceConsumeDialog: "never" } } } } });
        let mode: number | undefined;
        const rolled = waitForHook("dnd5e.rollSavingThrow", (rolls: any[], data: any) => {
          if (data?.subject?.uuid !== target.actor.uuid) return false;
          mode = rolls?.[0]?.options?.advantageMode;
          return true;
        }, 15000);
        await completeActivityUse(item.system.activities.get("zzInflictSave000"), { midiOptions: { targetUuids: [target.document.uuid], workflowOptions } }, { configure: false }, {});
        await rolled;
        return mode;
      }
      function spear(owner: any) {
        return addData(owner, { name: "zz Spear", type: "weapon", system: { equipped: true, type: { value: "simpleM" }, damage: { base: { number: 1, denomination: 6, types: ["piercing"] } },
          activities: { zzSpearAttack000: { _id: "zzSpearAttack000", type: "attack", attack: { type: { value: "melee", classification: "weapon" } }, damage: { includeBase: true, parts: [] },
            target: { affects: { type: "creature", count: "1" } }, range: { units: "any" }, midiProperties: { forceConsumeDialog: "never" } } } } });
      }

      describe("83. Sample Items 14.6.6 Tests", function () {
        before(async function () {
          this.timeout(30000);
          await resetActors();
          a1 = getActor(actor1Name); a2 = getActor(actor2Name);
          a1Token = a1.getActiveTokens()[0];
          orcToken = getToken(target2Name); orc = orcToken.actor;
        });
        beforeEach(function () {
          (this.currentTest as any).__start = Date.now();
          updateUserTargets([]);
          orcResources = foundry.utils.deepClone(orc._source.system.resources);
        });
        afterEach(async function () {
          dropOrphanTokens();
          this.timeout(60000);
          updateUserTargets([]);
          if (combat) { await combat.delete(); combat = undefined; }
          // A failure here must not skip the restores below (they remove the test's items from the actors)
          try {
            for (const app of [...foundry.applications.instances.values()] as any[]) {
              if (app.rendered && (isBonusPrompt(app) || ["DialogApp", "ReactionDialog", "DialogV2", "ActivityUsageDialog"].includes(app.constructor.name))) await app.close();
            }
          } catch (err) { console.error("83 afterEach: closing dialogs", err); }
          for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
          const start = (this.currentTest as any)?.__start ?? Date.now();
          await restoreActors(sceneActors(), (e: any) => e.name.startsWith("zz ") || (!e.transfer && (e._stats?.createdTime ?? 0) > start)
            || ["surprised", "frightened", "charmed", "prone", "concentrating"].some(st => e.statuses.has(st)));
          for (const { actor, id } of created.splice(0)) if (actor.items.has(id)) await actor.deleteEmbeddedDocuments("Item", [id]).catch(() => null);
          await orc.update({ "system.resources": orcResources });
          for (const [name, [x, y]] of Object.entries(LAYOUT)) {
            const t = scene().tokens.getName(name);
            if (t && (t.x !== x || t.y !== y)) await t.update({ x, y }, { animate: false, isUndo: true } as any);
          }
        });

        it("83.2 Ambusher: Advantage in the first round against a Surprised creature, not otherwise", async function () {
          await testMessage("83.2", "Ambusher");
          this.timeout(40000);
          await add(a1, "mqmAmbusher00000");
          const weapon = await spear(a1);
          await newCombat(a1Token, orcToken);
          await combat.startCombat();
          const attack = async () => (await completeActivityUseNoFumble(weapon.system.activities.get("zzSpearAttack000"),
            { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions } }, { configure: false }, {}))?.attackRoll?.options?.advantageMode;
          assert.notEqual(await attack(), 1, "no Advantage against a creature that isn't Surprised");
          await orc.toggleStatusEffect("surprised", { active: true });
          assert.equal(await attack(), 1, "Advantage against a Surprised creature in round 1");
        });

        it("83.3 Brave: Advantage on saves against Frightened", async function () {
          await testMessage("83.3", "Brave");
          this.timeout(40000);
          await add(orc, "mqmBrave00000000");
          assert.equal(await saveAgainst(a1, orcToken, "wis", "frightened"), 1, "Orc2 saves with Advantage");
        });

        it("83.4 Dark Devotion: Advantage on saves against Charmed and Frightened", async function () {
          await testMessage("83.4", "Dark Devotion");
          this.timeout(60000);
          for (const id of ["mqmDarkDevot2024"]) {
            const item = await add(orc, id);
            assert.equal(await saveAgainst(a1, orcToken, "wis", "charmed"), 1, `${id}: Advantage against Charmed`);
            assert.equal(await saveAgainst(a1, orcToken, "wis", "frightened"), 1, `${id}: Advantage against Frightened`);
            await orc.deleteEmbeddedDocuments("Item", [item.id]);
          }
        });

        it("83.5 Keen Senses: Advantage on Perception checks", async function () {
          await testMessage("83.5", "Keen Senses");
          this.timeout(30000);
          await add(orc, "mqmKeenSenses000");
          const rolls = await orc.rollSkill({ skill: "prc" }, { configure: false }, { create: false });
          assert.equal(rolls?.[0]?.options?.advantageMode, 1, "the Perception check has Advantage");
        });

        it("83.6 Steadfast: immune to Frightened", async function () {
          await testMessage("83.6", "Steadfast");
          this.timeout(30000);
          await add(orc, "mqmSteadfast0000");
          assert.include([...orc.system.traits.ci.value], "frightened");
        });

        it("83.7 Sure-Footed: Advantage on Strength and Dexterity saves against being knocked Prone", async function () {
          await testMessage("83.7", "Sure-Footed");
          this.timeout(40000);
          await add(orc, "mqmSureFooted000");
          assert.equal(await saveAgainst(a1, orcToken, "dex", "prone"), 1, "a Dexterity save against Prone has Advantage");
        });

        it("83.9 dnd5e's SRD Bless and Bane: 2 + spell level targets, extra targets refused", async function () {
          await testMessage("83.9", "Bless and Bane target limit");
          this.timeout(90000);
          const four = [a1Token, a2.getActiveTokens()[0], orcToken, getToken("Skeleton1")];
          const warnings: string[] = [];
          const warn = ui.notifications!.warn;
          (ui.notifications as any).warn = (message: string, ...rest: any[]) => { warnings.push(String(message)); return warn.call(ui.notifications, message, ...rest); };
          cleanups.push(() => { (ui.notifications as any).warn = warn; });
          const blessed = (tokens: any[]) => tokens.filter(t => t.actor.effects.some((e: any) => e.name === "Blessed")).length;
          async function cast(uuid: string, targets: any[], spellLevel: number) {
            const [item] = await a1.createEmbeddedDocuments("Item", [(await fromUuid(uuid) as any).toObject()]);
            created.push({ actor: a1, id: item.id });
            const fresh = await fromUuid(item.uuid) as any;
            await completeActivityUse(fresh.system.activities.contents[0], { midiOptions: { targetUuids: targets.map(t => t.document.uuid), workflowOptions, spellLevel },
              consume: { spellSlot: false } }, { configure: false }, {});
            await new Promise(r => setTimeout(r, 1500));
          }
          const BLESS = "Compendium.dnd5e.spells24.Item.phbsplBless00000", BANE = "Compendium.dnd5e.spells24.Item.phbsplBane000000";

          await cast(BLESS, four, 1);
          assert.equal(blessed(four), 0, "Bless at 1st level on four creatures is refused");
          assert.isTrue(warnings.some(w => /target/i.test(w)), `warned: ${warnings.join(" | ")}`);

          await cast(BLESS, four.slice(0, 3), 1);
          assert.equal(blessed(four), 3, "on three creatures, all three are Blessed");
          await restoreActors(four.map(t => t.actor), (e: any) => e.name === "Blessed" || e.statuses.has("concentrating"));

          await cast(BLESS, four, 2);
          assert.equal(blessed(four), 4, "at 2nd level, four creatures are Blessed");
          await restoreActors(four.map(t => t.actor), (e: any) => e.name === "Blessed" || e.statuses.has("concentrating"));

          warnings.length = 0;
          await cast(BANE, four, 1);
          assert.isFalse(four.some(t => t.actor.effects.some((e: any) => e.name === "Bane")), "Bane at 1st level on four creatures is refused");
          assert.isTrue(warnings.some(w => /target/i.test(w)), `warned: ${warnings.join(" | ")}`);
        });

        it("83.8 Legendary Resistance (built in; the sample retired): a failed save offers the creature its Legendary Resistance; taken, the save succeeds and one is spent", async function () {
          await testMessage("83.8", "Legendary Resistance");
          this.timeout(40000);
          const legres = foundry.utils.deepClone(orc._source.system.resources.legres);
          try {
            await orc.update({ "system.resources.legres.max": 3, "system.resources.legres.spent": 0 });
            const item = await addData(a1, { name: "zz Hold", type: "feat", system: { activities: { zzHoldSave000000: { _id: "zzHoldSave000000", type: "save", activation: { type: "action" },
              target: { affects: { type: "creature", count: "1" } }, range: { units: "any" }, save: { ability: ["con"], dc: { calculation: "", formula: "30" } }, midiProperties: { forceConsumeDialog: "never" } } } } });
            const use = completeActivityUse(item.system.activities.get("zzHoldSave000000"), { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions } }, { configure: false }, {});
            const dialog = await waitApp(app => isBonusPrompt(app), 15000);
            const legRes = bonusOption(dialog, "Legendary Resistance");
            assert.ok(legRes, "the prompt offers Legendary Resistance");
            legRes?.choose();
            const workflow: any = await use;
            assert.ok(workflow.saves.has(orcToken.document), "the save succeeds");
            assert.equal(orc.system.resources.legres.spent, 1, "one spent");
          } finally {
            await orc.update({ "system.resources.legres": legres });
          }
        });
      });
    },
    { displayName: "83. Sample Items 14.6.6 Tests", preSelected: false }
  );
}
