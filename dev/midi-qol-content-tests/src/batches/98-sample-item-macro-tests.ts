/**
 * 98 - Sample Item Macro Tests (not selected by default: run on request)
 *
 * Sample items with macros that no other batch uses, each used as a player would and checked for its own result.
 * A skipped test is written as the item should behave; its comment says what stops it. Layout as batch 77:
 * actor1 (36,18), Orc2 (36,19), actor2 (36,20), Skeleton1 (37,19) in grid squares of 100 px; every test restores it.
 */

import { resetActors, getActor, getToken, completeActivityUse, workflowOptions, testMessage, waitFor, waitForHook, waitForStable, updateUserTargets, restoreActors, actor1Name, actor2Name, target2Name, target3Name, bonusOption } from '../helpers.js';

const PACK = "Compendium.midi-qol-content.midiqol-sample-items.Item";
const SCENE = "Ha0MAUFx9RWCQmui";
const LAYOUT: Record<string, [number, number]> = { actor1: [3600, 1800], Orc2: [3600, 1900], actor2: [3600, 2000], actor3: [3600, 2300], Orc1: [3200, 1900], Orc3: [3600, 2500], Skeleton1: [3700, 1900], Orc4: [4000, 2400] };
const DIALOGS = ["DialogApp", "ReactionDialog", "DialogV2", "ActivityUsageDialog", "MidiActivityUsageDialog", "MidiRollChoiceDialog", "CompendiumBrowser"];

export function register98SampleItemMacroTests() {
  globalThis.quench.registerBatch(
    "quench.midi-qol.sampleItemMacros",
    (context) => {
      const { describe, it, before, beforeEach, afterEach } = context;
      const assert: any = context.assert;
      const midi = () => (globalThis as any).MidiQOL;
      let a1: any, a2: any, orc: any, a1Token: any, a2Token: any, orcToken: any, skeletonToken: any;
      const created: { actor: any, id: string }[] = [];
      let combat: any;
      let regionsBefore = new Set<string>();
      let tokensBefore = new Map<string, any>();
      let actorsBefore = new Set<string>();
      let flagsBefore = new Set<string>();
      let slots: any = {};

      const scene = () => game.scenes!.get(SCENE) as any;
      const sceneActors = () => [...new Map(scene().tokens.filter((t: any) => t.actor && t.object).map((t: any) => [t.actor.uuid, t.actor])).values()] as any[];
      const hp = (actor: any) => actor.system.attributes.hp;
      async function add(owner: any, id: string, changes: any = {}) {
        const data = (await fromUuid(`${PACK}.${id}`) as any).toObject();
        foundry.utils.mergeObject(data, changes);
        return addData(owner, data);
      }
      async function addData(owner: any, data: any) {
        const [item] = await owner.createEmbeddedDocuments("Item", [data]);
        created.push({ actor: owner, id: item.id });
        return item;
      }
      const activityNamed = (item: any, name?: string) => name ? item.system.activities.find((a: any) => a.name === name) : item.system.activities.contents[0];
      function use(item: any, activity: string | undefined, targets: any[], usage: any = {}) {
        return (async () => {
          const fresh = await fromUuid(item.uuid) as any;
          return completeActivityUse(activityNamed(fresh, activity),
            { midiOptions: { targetUuids: targets.map(t => t.document.uuid), workflowOptions: { ...workflowOptions } }, consume: { spellSlot: false }, ...usage }, { configure: false }, {});
        })();
      }
      const override = (key: string, value: string) => ({ key, type: "override", phase: "initial", value });
      const zz = (actor: any, name: string, changes: any[] = [], statuses: string[] = []) =>
        actor.createEmbeddedDocuments("ActiveEffect", [{ name: `zz ${name}`, statuses, system: { changes } }]);
      // `failing` fail the ability's saves, every other creature on the scene succeeds.
      async function saves(ability: string, failing: any[]) {
        for (const actor of sceneActors()) {
          const fails = failing.some(f => f.uuid === actor.uuid);
          await zz(actor, `${ability} save`, [override(`system.abilities.${ability}.save.roll.${fails ? "max" : "min"}`, fails ? "1" : "40")]);
        }
      }
      const hard = (actor: any) => zz(actor, "easy to hit", [override("system.attributes.ac.override", "1")]);
      // Attack d20s: never a 1, or always a 20
      const noFumble = (actor: any) => zz(actor, "no fumble", [override("system.rolls.attack.min", "2")]);
      const natural20 = (actor: any) => zz(actor, "natural 20", [override("system.rolls.attack.min", "20")]);
      function placeNext(at: (shape: any) => object) {
        const regions: any = canvas!.regions;
        regions.placeRegions = async (data: any[], options: any = {}) => {
          delete regions.placeRegions;
          const shape = { ...data[0].shapes[0], ...at(data[0].shapes[0]) };
          options.preConfirm?.({ document: { toObject: () => ({ shapes: [shape], attachment: {} }) } });
          return [];
        };
      }
      const centre = (token: any) => ({ x: token.document.x + 50, y: token.document.y + 50 });
      async function newCombat(...tokens: any[]) {
        const Combat: any = getDocumentClass("Combat");
        combat = await Combat.create({ scene: SCENE, active: true });
        await combat.createEmbeddedDocuments("Combatant", tokens.map((t, i) => ({ tokenId: t.id, sceneId: SCENE, actorId: t.document.actorId, initiative: 30 - i })));
        await combat.startCombat();
        return combat;
      }
      const findApp = (test: (app: any) => boolean) => [...foundry.applications.instances.values()].find((app: any) => app.rendered && test(app)) as any;
      async function waitApp(test: (app: any) => boolean, timeout = 10000) {
        await waitFor(() => findApp(test), timeout);
        return findApp(test);
      }
      async function react(name: string) {
        const app = await waitApp(a => a.constructor.name === "ReactionDialog");
        const option = bonusOption(app, name);
        option?.choose();
        return !!option;
      }
      const sword = () => a1.items.find((i: any) => i.name === "Longsword" && i.system.activities.some((a: any) => a.type === "attack"));
      // A feature with one save activity (DC 12), for a creature to use on another
      const saveFeat = (types: string[], ability = "con") => ({
        name: "zz Save", type: "feat", system: { activities: { zzsaveactivity00: {
          _id: "zzsaveactivity00", type: "save", activation: { type: "action" }, save: { ability: [ability], dc: { calculation: "", formula: "12" } },
          damage: { onSave: "half", parts: types.length ? [{ number: 1, denomination: 4, types }] : [] },
          target: { affects: { type: "creature", count: "1" } }, range: { units: "ft", value: "60" } } } }
      }) as any;
      const saveRoll = (workflow: any) => Object.values(workflow.tokenSaves ?? {})[0] as any;
      const named = (actor: any, name: string) => actor.effects.find((e: any) => e.name === name);
      const wounds = () => orc.effects.filter((e: any) => e.name === "Wounded and Cannot Heal");
      // An enchant activity's card, and the weapon dropped on it
      async function enchant(source: any, weapon: any) {
        const seen = new Set(game.messages!.keys());
        await use(source, undefined, []);
        const card = () => game.messages!.contents.find((m: any) => !seen.has(m.id) && m.getFlag("dnd5e", "use.enchantmentProfile")) as any;
        await waitFor(() => !!card(), 10000);
        const activity = (await fromUuid(source.uuid) as any).system.activities.contents[0];
        await activity.applyEnchantment(card().getFlag("dnd5e", "use.enchantmentProfile"), weapon, { chatMessage: card() });
        await waitFor(() => a1.items.get(weapon.id).effects.some((e: any) => e.type === "enchantment"), 10000);
        // The enchantment requires attunement
        await a1.items.get(weapon.id).update({ "system.attuned": true, "system.equipped": true });
        return a1.items.get(weapon.id);
      }
      async function blade() {
        const data = sword().toObject(); delete data._id;
        data.name = "zz Blade";
        return addData(a1, data);
      }
      // midi's default for an activity with no other activity chosen (the test world has "none")
      async function pairingOthers(run: () => Promise<void>) {
        const settings = midi().configSettings();
        const saved = settings.defaultOtherActivity;
        settings.defaultOtherActivity = "auto";
        try { await run(); } finally { settings.defaultOtherActivity = saved; }
      }

      describe("98. Sample Item Macro Tests", function () {
        before(async function () {
          this.timeout(30000);
          await resetActors();
          a1 = getActor(actor1Name); a2 = getActor(actor2Name);
          a1Token = a1.getActiveTokens()[0]; a2Token = a2.getActiveTokens()[0];
          orcToken = getToken(target2Name); orc = orcToken.actor;
          skeletonToken = getToken(target3Name);
        });
        beforeEach(async function () {
          this.timeout(30000);
          (this.currentTest as any).__start = Date.now();
          updateUserTargets([]);
          regionsBefore = new Set(scene().regions.map((r: any) => r.id));
          tokensBefore = new Map(scene().tokens.map((t: any) => [t.id, { hidden: t._source.hidden, light: foundry.utils.deepClone(t._source.light), sight: foundry.utils.deepClone(t._source.sight) }]));
          actorsBefore = new Set(game.actors!.keys());
          flagsBefore = new Set(Object.keys(a1._source.flags?.["midi-qol"] ?? {}));
          slots = { a1: foundry.utils.deepClone(a1._source.system.spells), a2: foundry.utils.deepClone(a2._source.system.spells) };
        });
        afterEach(async function () {
          this.timeout(60000);
          updateUserTargets([]);
          if (combat) { await combat.delete(); combat = undefined; }
          for (const app of [...foundry.applications.instances.values()] as any[]) {
            if (!app.rendered || !DIALOGS.includes(app.constructor.name)) continue;
            // A compendium browser closed with a selection returns it: the transformation would start now
            app.selected?.clear?.();
            await app.close();
          }
          for (const actor of game.actors!.contents as any[]) if (actor.isPolymorphed) await actor.revertOriginalForm({ renderSheet: false });
          await waitFor(() => scene().tokens.get(a1Token.id)?.actorId === a1.id, 5000);
          const start = (this.currentTest as any)?.__start ?? Date.now();
          const ZERO_HP = ["prone", "unconscious", "incapacitated", "stable", "dead"];
          await restoreActors(sceneActors(), (e: any) => e.name.startsWith("zz ") || (!e.transfer && (e._stats?.createdTime ?? 0) > start)
            || ZERO_HP.some(st => e.statuses.has(st)));
          for (const { actor, id } of created.splice(0)) if (actor.items.has(id)) await actor.deleteEmbeddedDocuments("Item", [id]).catch(() => null);
          await a1.update({ "system.spells": slots.a1 }); await a2.update({ "system.spells": slots.a2 });
          for (const key of Object.keys(a1._source.flags?.["midi-qol"] ?? {})) if (!flagsBefore.has(key)) await a1.unsetFlag("midi-qol", key);
          // A once-a-turn rule's record on its bearer is the test's (98.22's Marked on Orc2 left one in the world for good)
          for (const actor of sceneActors()) if (actor.getFlag("midi-qol", "entryLimits") !== undefined) await actor.unsetFlag("midi-qol", "entryLimits");
          const newTokens = scene().tokens.filter((t: any) => !tokensBefore.has(t.id)).map((t: any) => t.id);
          if (newTokens.length) await scene().deleteEmbeddedDocuments("Token", newTokens);
          for (const actor of game.actors!.contents) if (!actorsBefore.has(actor.id!)) await actor.delete();
          for (const [id, was] of tokensBefore) {
            const t = scene().tokens.get(id);
            if (!t) continue;
            const update: any = {};
            if (t._source.hidden !== was.hidden) update.hidden = was.hidden;
            if (!foundry.utils.equals(t._source.light, was.light)) update.light = was.light;
            if (!foundry.utils.equals(t._source.sight, was.sight)) update.sight = was.sight;
            if (Object.keys(update).length) await t.update(update);
            for (const key of ["gogglesSave", "lanternSave"]) if (t.getFlag("midi-qol", key) !== undefined) await t.unsetFlag("midi-qol", key);
          }
          for (const [name, [x, y]] of Object.entries(LAYOUT)) {
            const t = scene().tokens.getName(name);
            if (t && (t.x !== x || t.y !== y)) await t.update({ x, y }, { animate: false, isUndo: true } as any);
          }
          const newRegions = scene().regions.filter((r: any) => !regionsBefore.has(r.id)).map((r: any) => r.id);
          if (newRegions.length) await scene().deleteEmbeddedDocuments("Region", newRegions);
          delete (canvas!.regions as any).placeRegions;
        });

        describe("Consumables and Features", function () {
          it("98.1 Antitoxin: a save against poison is made with advantage, another save is not", async function () {
            await testMessage("98.1", "Antitoxin");
            this.timeout(40000);
            const vial = await add(a1, "bIVzHw94NXZwFAso");
            await use(vial, undefined, []);
            assert.isTrue(await waitFor(() => named(a1, "Antitoxin"), 10000), "actor1 has the Antitoxin effect");
            const poison: any = await use(await addData(orc, saveFeat(["poison"])), undefined, [a1Token]);
            assert.isTrue(saveRoll(poison)?.hasAdvantage, "the poison save has advantage");
            const fire: any = await use(await addData(orc, saveFeat(["fire"])), undefined, [a1Token]);
            assert.isFalse(saveRoll(fire)?.hasAdvantage, "a fire save has none");
          });

          it("98.2 Arcane Ward: the ward's hit points (the feature's uses) take damage before actor2's", async function () {
            await testMessage("98.2", "Arcane Ward");
            this.timeout(40000);
            const ward = await add(a2, "mqeArcaneWard000", { system: { uses: { max: "5", spent: 0 } } });
            const claw = await addData(orc, { name: "zz Claw", type: "feat", system: { activities: { zzClawDamage0000: { _id: "zzClawDamage0000", type: "damage",
              activation: { type: "action" }, target: { affects: { type: "creature", count: "1" } }, range: { units: "any" },
              damage: { parts: [{ custom: { enabled: true, formula: "3" }, types: ["slashing"] }] }, midiProperties: { forceConsumeDialog: "never" } } } } });
            const before = hp(a2).value;
            await use(claw, undefined, [a2Token]);
            const spent = () => a2.items.get(ward.id).system.uses.spent;
            await waitFor(() => spent() === 3, 5000);
            assert.equal(spent(), 3, "the ward takes the 3 damage");
            assert.equal(hp(a2).value, before, "actor2 loses no hit points");
          });

          it("98.4 Blessed Healer: a spell cast with a slot that heals another creature heals the caster 2 + the slot's level (2024); innate, none", async function () {
            await testMessage("98.4", "Blessed Healer");
            this.timeout(40000);
            const healer = await add(a2, "3TQb0JMZ8uwZbt7k");
            assert.notOk(healer.flags.dae?.macro, "no macro: an entry");
            assert.equal(healer.getFlag("midi-qol", "entries")?.[0]?.on, "use.end");
            // actor1's Cure Wounds is innate (no slot): a copy cast from a prepared spell slot
            const data = a1.items.getName("Cure Wounds").toObject(); delete data._id;
            const innate = await addData(a2, foundry.utils.deepClone(data));
            data.system.method = "spell"; data.system.prepared = 1;
            const cure = await addData(a2, data);
            await a1.update({ "system.attributes.hp.value": hp(a1).max - 10 });
            await a2.update({ "system.attributes.hp.value": hp(a2).max - 10 });
            const before = hp(a2).value;
            await use(cure, undefined, [a1Token]);
            await waitFor(() => hp(a2).value !== before, 10000);
            assert.equal(hp(a2).value, before + 3, "actor2 regains 2 + 1 for a level 1 Cure Wounds");
            // Healing only itself gives nothing more
            await a2.update({ "system.attributes.hp.value": hp(a2).max - 60 });
            const workflow: any = await use(cure, undefined, [a2Token]);
            await waitFor(() => hp(a2).value !== hp(a2).max - 60, 10000);
            assert.equal(hp(a2).value, hp(a2).max - 60 + workflow.damageTotal, "healing itself adds no bonus");
            // Innate: no spell slot, no bonus
            await a1.update({ "system.attributes.hp.value": hp(a1).max - 10 });
            const innateBefore = hp(a2).value;
            await use(innate, undefined, [a1Token]);
            await waitFor(() => hp(a1).value !== hp(a1).max - 10, 10000);
            await new Promise(r => setTimeout(r, 1000));
            assert.equal(hp(a2).value, innateBefore, "an innate spell (no slot): no bonus");
          });

          it("98.7 Emboldening Bond: a bonded creature within 30 feet of another adds 1d4 to its save", async function () {
            await testMessage("98.7", "Emboldening Bond");
            this.timeout(40000);
            const bond = await add(a1, "mqeEmboldeningBo");
            await use(bond, undefined, [a1Token, a2Token]);
            const bonded = (actor: any) => actor.effects.some((e: any) => e.name === "Bonded");
            assert.isTrue(await waitFor(() => bonded(a1) && bonded(a2), 10000), "actor1 and actor2 are bonded");
            // Every offer shown and taken (an offer that can't change the result is otherwise hidden)
            const shown: unknown = game.settings.get("midi-qol" as any, "ShowAllBonusOffers" as any);
            if (shown !== true) await game.settings.set("midi-qol" as any, "ShowAllBonusOffers" as any, true as any);
            midi().services.wrap("bonusPrompt", "midi-qol-content-tests.98", () => ({ ask: async (request: any) => request.candidates.map((c: any) => c.id) }));
            // A failing save: after the roll a bonus is offered only when there is a failure to change
            const random = CONFIG.Dice.randomUniform;
            CONFIG.Dice.randomUniform = () => 1 - 1.5 / 20;
            try {
              const rolled: any = await a2.rollSavingThrow({ ability: "dex", target: 10 }, { configure: false }, { create: false });
              const roll = Array.isArray(rolled) ? rolled[0] : rolled;
              assert.include(roll?.formula ?? "", "1d4", `the bond's 1d4 added (${roll?.formula})`);
            } finally {
              CONFIG.Dice.randomUniform = random;
              midi().services.unwrap("bonusPrompt", "midi-qol-content-tests.98");
              if (shown !== true) await game.settings.set("midi-qol" as any, "ShowAllBonusOffers" as any, shown as any);
            }
          });

          it("98.8 Fey Ancestry (Elven): a save against an effect that charms is made with advantage", async function () {
            await testMessage("98.8", "Fey Ancestry");
            this.timeout(40000);
            await add(a1, "j5XfwKQG9CkyrzxH");
            const data = saveFeat([], "wis");
            data.effects = [{ _id: "zzcharmedeffect0", name: "Charmed", statuses: ["charmed"], transfer: false }];
            data.system.activities.zzsaveactivity00.effects = [{ _id: "zzcharmedeffect0" }];
            const workflow: any = await use(await addData(orc, data), undefined, [a1Token]);
            assert.isTrue(saveRoll(workflow)?.hasAdvantage, "the save has advantage");
          });

          it("98.10 GM Inspiration: advantage on the next roll, and the feature is used up", async function () {
            await testMessage("98.10", "GM Inspiration");
            this.timeout(40000);
            const feat = await add(a1, "ZVAOMo2eJdE5se3V");
            await use(feat, undefined, []);
            assert.isTrue(await waitFor(() => named(a1, "GM Inspiration"), 10000), "actor1 has the GM Inspiration effect");
            assert.isTrue(await waitFor(() => !a1.items.has(feat.id), 10000), "the feature is removed from actor1");
            const workflow: any = await use(await addData(orc, saveFeat(["fire"])), undefined, [a1Token]);
            assert.isTrue(saveRoll(workflow)?.hasAdvantage, "the next save has advantage");
            assert.isTrue(await waitFor(() => !named(a1, "GM Inspiration"), 10000), "the effect ends with that roll");
          });

          it("98.19 Multiattack (the Multiattack Automation sample retired): the orc's Multiattack opens a plan read from its description; a Greataxe attack then costs no action", async function () {
            await testMessage("98.19", "Multiattack run");
            this.timeout(60000);
            const MQ: any = (globalThis as any).MidiQOL;
            const multiattack = await addData(orc, { name: "Multiattack", type: "feat", system: { description: { value: "<p>The orc makes two Greataxe attacks.</p>" },
              activities: { zzmultiattack000: { _id: "zzmultiattack000", type: "utility", activation: { type: "action" } } } } });
            await completeActivityUse(multiattack.system.activities.contents[0], { midiOptions: { workflowOptions } }, { configure: false }, {});
            assert.ok(await waitFor(() => MQ.multiattack.open(orc)?.plan, 10000), "the run opened");
            const run = MQ.multiattack.open(orc);
            assert.equal(run.source, "parsed", "read from the description");
            const greataxe = orc.items.find((i: any) => i.name === "Greataxe");
            const attack = greataxe.system.activities.find((a: any) => a.type === "attack");
            assert.deepEqual(run.plan.options[0].groups, [{ n: 2, refs: [`${greataxe.system.identifier || "greataxe"}.${attack.id}`] }], "two Greataxe attacks");
            assert.equal(MQ.economy.cost(attack).action, 0, "a Greataxe attack costs no action");
            assert.notOk(MQ.multiattack.sampleCopies().includes(orc), "no Multiattack Automation on the orc");
          });

          it("98.20 Retribution: the attacked creature's reaction damages its attacker", async function () {
            await testMessage("98.20", "Retribution");
            this.timeout(60000);
            await add(orc, "gBR8DXR7RvuKN9Mi");
            await hard(orc); await noFumble(a1);
            const before = hp(a1).value;
            const used = use(sword(), undefined, [orcToken]);
            assert.isTrue(await react("Retribution"), "Orc2 is offered Retribution as a reaction");
            await used;
            await waitFor(() => hp(a1).value < before, 10000);
            assert.isBelow(hp(a1).value, before, "actor1 takes the force damage");
          });

          it("98.22 Slayer's Prey: the first weapon hit each turn on the marked creature adds 1d6 of the weapon's type; marking another ends the old mark, and so does a rest", async function () {
            await testMessage("98.22", "Slayer's Prey");
            this.timeout(90000);
            const feat = await add(a1, "XafMyar7lvZ9SfPA");
            const skeleton = skeletonToken.actor;
            await use(feat, undefined, [orcToken]);
            assert.isTrue(await waitFor(() => named(orc, "Marked") && named(a1, "Slayer's Prey"), 10000), "Orc2 is Marked and actor1 has Slayer's Prey");
            await hard(orc); await hard(skeleton); await noFumble(a1);
            const prey = (workflow: any, token: any) => (workflow.damageList ?? []).find((d: any) => d.targetUuid === token.document.uuid)?.calculatedDamages
              ?.find((d: any) => (d.allActives ?? []).includes("Slayer's Prey"));
            const slashing = sword().system.activities.find((a: any) => a.type === "attack").damage.parts[0].types.first() ?? "slashing";
            const first: any = await use(sword(), undefined, [orcToken]);
            assert.isTrue(first.hitTargets.has(orcToken), "the attack on Orc2 hits");
            assert.equal(prey(first, orcToken)?.type, slashing, "with the extra damage, of the weapon's type");
            const other: any = await use(sword(), undefined, [skeletonToken]);
            assert.isTrue(other.hitTargets.has(skeletonToken), "the attack on Skeleton1 hits");
            assert.isUndefined(prey(other, skeletonToken), "with no extra damage");
            // In combat: once a turn
            await newCombat(a1Token, orcToken);
            const once: any = await use(sword(), undefined, [orcToken]);
            assert.ok(prey(once, orcToken), "the turn's first hit has it");
            const twice: any = await use(sword(), undefined, [orcToken]);
            assert.isTrue(twice.hitTargets.has(orcToken), "the second hit on Orc2 hits");
            assert.isUndefined(prey(twice, orcToken), "and has no extra damage");
            // Marking Skeleton1 ends Orc2's mark
            await use(feat, undefined, [skeletonToken]);
            assert.isTrue(await waitFor(() => named(skeleton, "Marked") && !named(orc, "Marked"), 10000), "Skeleton1 is Marked, Orc2 no longer");
            assert.equal(a1.effects.filter((e: any) => e.name === "Slayer's Prey").length, 1, "actor1 has one Slayer's Prey");
            await a1.shortRest({ dialog: false, chat: false });
            assert.isTrue(await waitFor(() => !named(skeleton, "Marked") && !named(a1, "Slayer's Prey"), 10000), "a short rest ends actor1's Slayer's Prey, and the mark with it");
          });
        });

        describe("Spells", function () {
          it("98.3 Befuddlement: a creature that fails cannot cast spells, and can still attack", async function () {
            await testMessage("98.3", "Befuddlement");
            this.timeout(60000);
            const spell = await add(a1, "Befuddlement0000");
            await saves("int", [orc]);
            const before = hp(orc).value;
            const workflow: any = await use(spell, undefined, [orcToken]);
            assert.isTrue(workflow.failedSaves.has(orcToken), "Orc2 fails the save");
            assert.isTrue(await waitFor(() => named(orc, "Befuddled"), 10000), "Orc2 is Befuddled");
            assert.isBelow(hp(orc).value, before, "and takes the psychic damage");
            const cast: any = await use(orc.items.getName("Sacred Flame"), undefined, [a1Token]);
            assert.isTrue(cast?.aborted ?? true, "its spell is refused");
            const attack: any = await use(orc.items.getName("Greataxe"), undefined, [a1Token]);
            assert.isFalse(!!attack?.aborted, "its weapon attack is not");
            assert.ok(attack.attackRoll, "and rolls");
          });

          it("98.6 Delayed Blast Fireball: the bead gains a charge at the end of the caster's turns; when it ends the creatures in it take (12 + charges)d6", async function () {
            await testMessage("98.6", "Delayed Blast Fireball");
            this.timeout(60000);
            const spell = await add(a1, "DelayBlstFrball0");
            await newCombat(a1Token, orcToken);
            placeNext(() => centre(orcToken));
            await use(spell, "Place Bead", []);
            assert.isTrue(await waitFor(() => named(a1, "Delayed Blast Fireball (Charging)"), 10000), "actor1 is charging the bead");
            const bead = () => scene().regions.find((r: any) => !regionsBefore.has(r.id) && String(foundry.utils.getProperty(r, "flags.dnd5e.item") ?? "").startsWith(a1.items.get(spell.id).uuid));
            assert.ok(await waitFor(() => !!bead(), 10000), "the bead is placed");
            await combat.nextTurn();
            assert.isTrue(await waitFor(() => bead()?.getFlag("midi-qol", "areaState")?.charge === 1, 10000), "actor1's turn end charges the bead");
            await saves("dex", [orc]);
            const before = hp(orc).value;
            const exploded: any[] = [];
            const hook = Hooks.on("midi-qol.RollComplete" as any, (w: any) => { if (w.activity?.name === "Trigger Explosion") exploded.push(w); });
            // The spell ends as the bead explodes: a concentration save asked of the caster after that is a fault
            let concentrationSaves = 0;
            const saveHook = Hooks.on("dnd5e.rollConcentration" as any, (_rolls: any, data: any) => { if (data?.subject === a1) concentrationSaves++; });
            assert.isTrue(a1.statuses.has("concentrating"), "actor1 concentrates on the bead");
            try {
              await bead().delete();
              assert.isTrue(await waitFor(() => exploded.length > 0, 20000), "the bead explodes when deleted");
              const workflow = exploded[0];
              assert.isTrue(workflow.targets.has(orcToken), "Orc2, in the bead's area, is a target");
              assert.equal(workflow.damageRolls?.[0]?.dice?.[0]?.number, 13, "13d6");
              await waitFor(() => hp(orc).value < before, 10000);
              assert.equal(hp(orc).value, before - workflow.damageTotal, "Orc2 takes the damage");
              assert.isBelow(hp(a1).value, hp(a1).max, "the caster is caught in its own blast");
              // The explosion ends the spell: the caster's concentration on it and its Charging effect, whatever its own
              // blast does to it (no concentration save is asked for a spell that has ended)
              assert.isFalse(a1.statuses.has("concentrating"), "the explosion ends the caster's concentration");
              assert.notOk(named(a1, "Delayed Blast Fireball (Charging)"), "and its Charging effect");
              await waitForStable(() => a1.effects.map((e: any) => e.id).join(), 500, 5000);
              assert.equal(concentrationSaves, 0, "no concentration save is asked for a spell that has ended");
            } finally {
              Hooks.off("midi-qol.RollComplete" as any, hook);
              Hooks.off("dnd5e.rollConcentration" as any, saveHook);
            }
          });

          it("98.9 Finger of Death: a humanoid it kills in combat rises as a Zombie in its place at the start of the caster's next turn, its body hidden", async function () {
            await testMessage("98.9", "Finger of Death");
            this.timeout(60000);
            const spell = await add(a1, "FingerOfDeath000");
            await newCombat(a1Token, orcToken);
            await saves("con", [orc]);
            await orc.update({ "system.attributes.hp.value": 5 });
            await use(spell, undefined, [orcToken]);
            assert.equal(hp(orc).value, 0, "Orc2 is killed");
            assert.isTrue(await waitFor(() => !!named(orc, "Rising"), 10000), "Orc2 is Rising");
            const zombie = () => scene().tokens.find((t: any) => !tokensBefore.has(t.id) && t.name === "Zombie");
            assert.notOk(zombie(), "not yet");
            await combat.nextTurn();
            await combat.nextTurn();
            assert.isTrue(await waitFor(() => !!zombie(), 20000), "a Zombie is summoned at actor1's turn start");
            assert.deepEqual([zombie().x, zombie().y], [orcToken.document.x, orcToken.document.y], "where Orc2 stood");
            assert.isTrue(await waitFor(() => orcToken.document.hidden, 5000), "Orc2's token is hidden");
            assert.isTrue(await waitFor(() => !named(orc, "Rising"), 5000), "Rising ends");
          });

          it("98.26 Finger of Death out of combat: a humanoid it kills rises as a Zombie in its place at once, its body hidden", async function () {
            await testMessage("98.26", "Finger of Death out of combat");
            this.timeout(60000);
            const spell = await add(a1, "FingerOfDeath000");
            await saves("con", [orc]);
            await orc.update({ "system.attributes.hp.value": 5 });
            await use(spell, undefined, [orcToken]);
            assert.equal(hp(orc).value, 0, "Orc2 is killed");
            const zombie = () => scene().tokens.find((t: any) => !tokensBefore.has(t.id) && t.name === "Zombie");
            assert.isTrue(await waitFor(() => !!zombie(), 20000), "a Zombie is summoned at once");
            assert.deepEqual([zombie().x, zombie().y], [orcToken.document.x, orcToken.document.y], "where Orc2 stood");
            assert.isTrue(await waitFor(() => orcToken.document.hidden, 5000), "Orc2's token is hidden");
            assert.isTrue(await waitFor(() => !named(orc, "Rising"), 5000), "Rising ends");
          });

          it("98.18 Mass Heal: the pool heals each target chosen and ends Blinded, Deafened and Poisoned", async function () {
            await testMessage("98.18", "Mass Heal");
            this.timeout(60000);
            const spell = await add(a1, "MassHeal00000000");
            await a1.update({ "system.attributes.hp.value": hp(a1).max - 50 });
            await a2.update({ "system.attributes.hp.value": hp(a2).max - 60 });
            for (const status of ["blinded", "deafened", "poisoned"]) await midi().toggleStatus(a2, status, { active: true });
            const used = use(spell, undefined, [a1Token, a2Token]);
            const dialog = await waitApp(a => a.constructor.name === "DialogV2" && a.element?.textContent?.includes("Distribute"), 20000);
            assert.ok(dialog, "the healing is apportioned in a dialog");
            const amounts = [...dialog.element.querySelectorAll("input[type=number]")].map((input: any) => Number(input.value)).sort((a, b) => a - b);
            assert.deepEqual(amounts.filter(n => n), [50, 60], "pre-filled with each target's missing hit points");
            dialog.element.querySelector('button[data-action="heal"]')?.click();
            await used;
            await waitFor(() => hp(a1).value === hp(a1).max && hp(a2).value === hp(a2).max, 10000);
            assert.deepEqual([hp(a1).value, hp(a2).value], [hp(a1).max, hp(a2).max], "both are healed in full");
            await waitFor(() => !["blinded", "deafened", "poisoned"].some(status => a2.statuses.has(status)), 10000);
            assert.deepEqual(["blinded", "deafened", "poisoned"].filter(status => a2.statuses.has(status)), [], "actor2's conditions end");
          });

          it("98.21 Shapechange: the new form gets temporary hit points and an at-will Shapechange", async function () {
            await testMessage("98.21", "Shapechange");
            this.timeout(90000);
            const spell = await add(a1, "Shapechange00000");
            const used = use(spell, undefined, []);
            // The form is chosen in dnd5e's compendium browser
            const browser = await waitApp(a => a.constructor.name === "CompendiumBrowser", 20000);
            assert.ok(browser, "the form is asked for");
            const box = () => browser.element.querySelector("[data-uuid] input[type=checkbox], [data-uuid] dnd5e-checkbox");
            await waitFor(() => !!box(), 30000);
            box()?.click();
            // Select is enabled once the browser has drawn the selection
            const select = () => [...browser.element.querySelectorAll("button")].find((b: any) => b.textContent.trim().startsWith("Select") && !b.disabled) as any;
            assert.isTrue(await waitFor(() => !!select(), 10000), "a form can be selected");
            select().click();
            const form = () => scene().tokens.get(a1Token.id)?.actor;
            assert.isTrue(await waitFor(() => form()?.isPolymorphed, 30000), "actor1 is transformed");
            await used;
            const atWill = () => form().items.find((i: any) => i.flags["midi-qol"]?.atWillTransform);
            assert.isTrue(await waitFor(() => !!atWill(), 10000), "the new form has an at-will Shapechange");
            assert.isFalse(atWill().system.activities.contents[0].consumption.spellSlot, "that spends no spell slot");
            assert.isAbove(hp(form()).temp, 0, "and the form's hit points as temporary hit points");
          });

          it("98.23 Storm of Vengeance: the storm deafens, then rains acid at the start of the caster's next turn", async function () {
            await testMessage("98.23", "Storm of Vengeance");
            this.timeout(90000);
            const spell = await add(a1, "StormVengeance00");
            // The storm covers the scene: another creature in it (a player's character) must not stop the use with a reaction offer
            const noReactions = Hooks.on("midi-qol.ReactionFilter" as any, (() => false) as any);
            try {
              await newCombat(a1Token, orcToken);
              await saves("con", [orc]);
              placeNext(() => centre(orcToken));
              const workflow: any = await use(spell, "Create Storm", [orcToken]);
              assert.isTrue(workflow.failedSaves.has(orcToken), "Orc2 fails the save");
              assert.isTrue(await waitFor(() => orc.statuses.has("deafened"), 10000), "and is Deafened");
              assert.isTrue(await waitFor(() => a1.getFlag("midi-qol", "stormOfVengeanceRound") === 1, 10000), "the storm is in its first round");
              await waitFor(() => hp(orc).value < hp(orc).max, 5000);
              const before = hp(orc).value;
              await combat.nextTurn(); await combat.nextTurn();
              assert.isTrue(await waitFor(() => a1.getFlag("midi-qol", "stormOfVengeanceRound") === 2, 10000), "actor1's next turn is round 2");
              await waitFor(() => hp(orc).value < before, 15000);
              assert.isBelow(hp(orc).value, before, "Orc2 takes the acid rain");
            } finally { Hooks.off("midi-qol.ReactionFilter" as any, noReactions); }
          });

          it("98.24 True Resurrection: the dead creature has full hit points and no conditions", async function () {
            await testMessage("98.24", "True Resurrection");
            this.timeout(60000);
            const spell = await add(a1, "TrueResurrect000");
            await orc.update({ "system.attributes.hp.value": 0 });
            assert.isTrue(await waitFor(() => orc.statuses.has("dead"), 10000), "Orc2 is dead");
            await midi().toggleStatus(orc, "poisoned", { active: true });
            await use(spell, undefined, [orcToken]);
            await waitFor(() => hp(orc).value === hp(orc).max && !orc.statuses.has("dead") && !orc.statuses.has("poisoned"), 10000);
            assert.equal(hp(orc).value, hp(orc).max, "Orc2 has all its hit points");
            assert.deepEqual(["dead", "poisoned"].filter(status => orc.statuses.has(status)), [], "and is neither Dead nor Poisoned");
          });
        });

        describe("Equipment", function () {
          const sight = () => { const s = a1Token.document._source.sight; return { visionMode: s.visionMode, range: s.range }; };

          it("98.5 Cloak of Displacement (rules): attacks on the wearer have Disadvantage until it is damaged, and again from its next turn", async function () {
            await testMessage("98.5", "Cloak of Displacement");
            this.timeout(60000);
            await add(a1, "CloakDisplace000", { system: { equipped: true, attuned: true } });
            // dnd5e's Displacement Suppressed effect, applied by the rule when the wearer is damaged
            const suppressed = () => a1.effects.some((e: any) => e.getFlag("midi-qol", "fromEffect") === "LeHRRFBeh8gH0Us8");
            await hard(a1); await noFumble(orc);
            // The suppression's targetStart expiry ends it at the wearer's next turn
            await newCombat(orcToken, a1Token);
            const workflow: any = await use(orc.items.getName("Greataxe"), undefined, [a1Token]);
            assert.equal(workflow.attackRoll.options.advantageMode, -1, "Orc2 attacks with disadvantage");
            assert.isTrue(workflow.hitTargets.has(a1Token), "and hits");
            assert.isTrue(await waitFor(suppressed, 10000), "the damage suppresses the cloak");
            const again: any = await use(orc.items.getName("Greataxe"), undefined, [a1Token]);
            assert.notEqual(again.attackRoll.options.advantageMode, -1, "no disadvantage while suppressed");
            await combat.nextTurn();
            assert.isTrue(await waitFor(() => !suppressed(), 10000), "actor1's turn start ends the suppression");
          });

          it("98.11 Goggles of Night (Item Macro Light Amplification): worn, the token sees by light amplification; taken off, as before", async function () {
            await testMessage("98.11", "Goggles of Night (light amplification)");
            this.timeout(40000);
            const before = sight();
            const goggles = await add(a1, "DklFQQNLObR1NoK9");
            await goggles.update({ "system.equipped": true });
            await waitFor(() => sight().visionMode === "lightAmplification", 10000);
            assert.deepEqual(sight(), { visionMode: "lightAmplification", range: before.visionMode === "darkvision" ? before.range + 60 : 60 }, "light amplification to 60 feet");
            await a1.items.get(goggles.id).update({ "system.equipped": false });
            await waitFor(() => sight().visionMode === before.visionMode, 10000);
            assert.deepEqual(sight(), before, "the token's own sight is back");
          });

          it("98.12 Goggles of Night (RAW): used, the token has darkvision to 60 feet; the effect's end restores its sight", async function () {
            await testMessage("98.12", "Goggles of Night (RAW)");
            this.timeout(40000);
            const before = sight();
            const goggles = await add(a1, "kdUeEN6KnmNDvuuf");
            await use(goggles, undefined, []);
            await waitFor(() => sight().visionMode === "darkvision", 10000);
            assert.deepEqual(sight(), { visionMode: "darkvision", range: before.visionMode === "darkvision" ? before.range + 60 : 60 }, "darkvision to 60 feet");
            await named(a1, "Goggles of Night").delete();
            await waitFor(() => foundry.utils.equals(sight(), before), 10000);
            assert.deepEqual(sight(), before, "the token's own sight is back");
          });
        });

        describe("Weapons", function () {
          // Sword of Life Stealing (2024): its rules on the enchanted sword; Orc2's damage from the use, by type
          const orcTook = (workflow: any, type: string) => ((workflow.damageList ?? []).find((d: any) => d.actorUuid === orc.uuid)?.calculatedDamages ?? [])
            .filter((d: any) => d.type === type).reduce((sum: number, d: any) => sum + d.value, 0);
          // The attack's d20 showing `face` (a min-20 override raises the total, not the die the rule reads)
          async function rolling<T>(face: number, run: () => Promise<T>): Promise<T> {
            const random = CONFIG.Dice.randomUniform;
            CONFIG.Dice.randomUniform = () => 1 - (face - 0.5) / 20;
            try { return await run(); } finally { CONFIG.Dice.randomUniform = random; }
          }
          async function lifeStealer() {
            const weapon = await enchant(await add(a1, "bun3sPWYh5CFpQex"), await blade());
            assert.include(weapon.name, "of Life Stealing", "the sword is enchanted");
            await hard(orc);
            return weapon;
          }

          it("98.14 Sword of Life Stealing: a natural 20 deals an extra 15 necrotic, gained as temporary hit points", async function () {
            await testMessage("98.14", "Sword of Life Stealing");
            this.timeout(60000);
            const weapon = await lifeStealer();
            const workflow: any = await rolling(20, () => use(weapon, undefined, [orcToken]));
            assert.equal(orcTook(workflow, "necrotic"), 15, "Orc2 takes 15 necrotic");
            assert.isTrue(await waitFor(() => hp(a1).temp === 15, 10000), `actor1 gains 15 temporary hit points (${hp(a1).temp})`);
          });

          it("98.15 Sword of Life Stealing: not on a critical 19, not against an Undead; temporary hit points follow the necrotic taken", async function () {
            await testMessage("98.15", "Sword of Life Stealing limits");
            this.timeout(90000);
            const weapon = await lifeStealer();
            // A 19 that is a critical (Improved Critical): not a natural 20
            await zz(a1, "critical on 19", [override("flags.dnd5e.weaponCriticalThreshold", "19")]);
            const nineteen: any = await rolling(19, () => use(weapon, undefined, [orcToken]));
            assert.isTrue(nineteen.isCritical, "the 19 is a critical hit");
            assert.equal(orcTook(nineteen, "necrotic"), 0, "no extra necrotic");
            const undead = await zz(orc, "undead", [override("system.details.type.value", "undead")]);
            const dead: any = await rolling(20, () => use(weapon, undefined, [orcToken]));
            assert.equal(orcTook(dead, "necrotic"), 0, "none against an Undead");
            await orc.deleteEmbeddedDocuments("ActiveEffect", undead.map((e: any) => e.id));
            await zz(orc, "necrotic resistance", [{ key: "system.traits.dr.value", type: "add", phase: "initial", value: "necrotic" }]);
            await a1.update({ "system.attributes.hp.temp": 0 });
            const resisted: any = await rolling(20, () => use(weapon, undefined, [orcToken]));
            assert.equal(orcTook(resisted, "necrotic"), 7, "a resistant Orc2 takes 7");
            assert.isTrue(await waitFor(() => hp(a1).temp === 7, 10000), `temporary hit points equal to the necrotic taken (${hp(a1).temp})`);
          });

          it("98.16 Longsword of Sharpness: a natural 20 adds 4d6 slashing", async function () {
            await testMessage("98.16", "Longsword of Sharpness");
            this.timeout(60000);
            const weapon = await add(a1, "BtuJVytzMV8jUJFs", { system: { equipped: true, attuned: true } });
            await hard(orc); await natural20(a1);
            const before = hp(orc).value;
            const workflow: any = await use(weapon, undefined, [orcToken]);
            assert.equal(workflow.otherDamageRolls?.[0]?.formula, "4d6", "4d6 is rolled");
            await waitFor(() => hp(orc).value === before - workflow.damageTotal - workflow.otherDamageTotal, 10000);
            assert.equal(hp(orc).value, before - workflow.damageTotal - workflow.otherDamageTotal, "Orc2 takes both");
          });

          // Sword of Wounding (2024): the extra 2d6 necrotic is the enchanted sword's damage; its rule wounds on a failed save
          async function wounder() {
            const weapon = await enchant(await add(a1, "edNz67q1wmIV1xWu"), await blade());
            assert.include(weapon.name, "of Wounding", "the sword is enchanted");
            await hard(orc); await noFumble(a1);
            return weapon;
          }

          it("98.17 Sword of Wounding: a hit adds 2d6 necrotic; a failed save wounds: no healing, and a save at the end of its turns ends it", async function () {
            await testMessage("98.17", "Sword of Wounding");
            this.timeout(90000);
            await pairingOthers(async () => {
              const weapon = await wounder();
              await newCombat(a1Token, orcToken);
              await saves("con", [orc]);
              const workflow: any = await use(weapon, undefined, [orcToken]);
              assert.isTrue(workflow.hitTargets.has(orcToken), "the attack hits");
              const necrotic = ((workflow.damageList ?? []).find((d: any) => d.actorUuid === orc.uuid)?.calculatedDamages ?? []).filter((d: any) => d.type === "necrotic");
              assert.isNotEmpty(necrotic, "with necrotic damage");
              assert.isTrue(await waitFor(() => wounds().length === 1, 10000), "Orc2 fails its save and is Wounded");
              // No healing while Wounded
              const heal = await addData(a2, { name: "zz Heal", type: "feat", system: { activities: { zzHealActivity00: { _id: "zzHealActivity00", type: "heal", activation: { type: "action" },
                target: { affects: { type: "creature", count: "1" } }, range: { units: "any" }, healing: { custom: { enabled: true, formula: "5" }, types: ["healing"] } } } } });
              await orc.update({ "system.attributes.hp.value": Math.max(1, hp(orc).max - 10) });
              const before = hp(orc).value;
              await use(heal, undefined, [orcToken]);
              assert.equal(hp(orc).value, before, "Orc2 regains no hit points");
              // At the end of its turn it saves again: a success ends it
              for (const e of orc.effects.filter((e: any) => e.name === "zz con save")) await e.delete();
              await zz(orc, "con save", [override("system.abilities.con.save.roll.min", "40")]);
              await combat.nextTurn();
              await combat.nextTurn();
              assert.isTrue(await waitFor(() => wounds().length === 0, 15000), "its save at the end of its turn ends the wound");
            });
          });

          it("98.25 Sword of Wounding: a successful save leaves the target unwounded", async function () {
            await testMessage("98.25", "Sword of Wounding save");
            this.timeout(60000);
            await pairingOthers(async () => {
              const weapon = await wounder();
              await saves("con", []);
              const workflow: any = await use(weapon, undefined, [orcToken]);
              assert.isTrue(workflow.hitTargets.has(orcToken), "the attack hits");
              await new Promise(r => setTimeout(r, 1000));
              assert.lengthOf(wounds(), 0, "Orc2 saves and is not Wounded");
            });
          });
        });
      });
    },
    { displayName: "98. Sample Item Macro Tests", preSelected: false }
  );
}
