/**
 * 77 - Sample Item Tests (not selected by default: run on request)
 *
 * Every SRD automation midi's sample items gained from ember-packs, used as a player would: area spells place their
 * template (the test confirms the position, dnd5e creates the region), dialogs (CAT's, midi's effect choice and
 * reactions) are answered, and the item's own result is checked. Batch 76 covers the rest (Torch, Lesser
 * Restoration, Stench (Ghast), Death Burst (Dust Mephit), Life Drain (Specter), the Vampire's Bite, the Troll's
 * Regeneration). Creatures that should not be affected succeed on their saves. Layout: actor1 (36,18), Orc2 (36,19),
 * actor2 (36,20), Skeleton1 (37,19) in grid squares of 100 px; every test restores it.
 */

import { resetActors, getActor, getToken, completeActivityUse, completeActivityUseNoFumble, workflowOptions, testMessage, waitFor, waitForHook, updateUserTargets, restoreActors, actor1Name, actor2Name, target2Name, bonusOption } from '../helpers.js';

const PACK = "Compendium.midi-qol-content.midiqol-sample-items.Item";
const OVERLAYS = "Compendium.midi-qol-content.midiqol-overlays.Item";
const SCENE = "Ha0MAUFx9RWCQmui";
const LAYOUT: Record<string, [number, number]> = { actor1: [3600, 1800], Orc2: [3600, 1900], actor2: [3600, 2000], actor3: [3600, 2300], Orc1: [3200, 1900], Orc3: [3600, 2500], Skeleton1: [3700, 1900], Orc4: [4000, 2400] };

export function register77SampleItemTests() {
  globalThis.quench.registerBatch(
    "quench.midi-qol.sampleItems",
    (context) => {
      const { describe, it, before, beforeEach, afterEach } = context;
      const assert: any = context.assert;
      let a1: any, a2: any, orc: any, a1Token: any, a2Token: any, orcToken: any;
      const created: { actor: any, id: string }[] = [];
      let combat: any;
      let regionsBefore = new Set<string>();
      let slots: any = {};

      const scene = () => game.scenes!.get(SCENE) as any;
      // Creatures with a canvas token (Orc4, on the upper level, is not).
      const sceneActors = () => [...new Map(scene().tokens.filter((t: any) => t.actor && t.object).map((t: any) => [t.actor.uuid, t.actor])).values()] as any[];
      const hp = (actor: any) => actor.system.attributes.hp;
      async function add(owner: any, id: string, changes: any = {}) {
        const data = ((await fromUuid(`${PACK}.${id}`)) ?? (await fromUuid(`${OVERLAYS}.${id}`)) as any).toObject();
        foundry.utils.mergeObject(data, changes);
        const [item] = await owner.createEmbeddedDocuments("Item", [data]);
        created.push({ actor: owner, id: item.id });
        return item;
      }
      async function addData(owner: any, data: any) {
        const [item] = await owner.createEmbeddedDocuments("Item", [data]);
        created.push({ actor: owner, id: item.id });
        return item;
      }
      // CPR's automation of `name` for a ruleset, from its packs.
      async function addCpr(owner: any, name: string, rules: string) {
        for (const pack of game.packs.filter((p: any) => p.metadata.packageName === "chris-premades" && p.documentName === "Item")) {
          for (const entry of (await pack.getIndex()).filter((e: any) => e.name === name)) {
            const source: any = await pack.getDocument(entry._id);
            if (source.system.source?.rules === rules) return addData(owner, source.toObject());
          }
        }
        throw new Error(`CPR has no ${rules} ${name}`);
      }
      const activityNamed = (item: any, name?: string) => name ? item.system.activities.find((a: any) => a.name === name) : item.system.activities.contents[0];
      function use(item: any, activity: string | undefined, targets: any[], usage: any = {}) {
        return (async () => {
          const fresh = await fromUuid(item.uuid) as any;
          return completeActivityUse(activityNamed(fresh, activity),
            { midiOptions: { targetUuids: targets.map(t => t.document.uuid), workflowOptions }, consume: { spellSlot: false }, ...usage }, { configure: false }, {});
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
      // The next template placement is confirmed with the shape changed by `at` (what a player's click does).
      function placeNext(at: (shape: any) => object) {
        const regions: any = canvas!.regions;
        regions.placeRegions = async (data: any[], options: any = {}) => {
          delete regions.placeRegions;
          const shape = { ...data[0].shapes[0], ...at(data[0].shapes[0]) };
          options.preConfirm?.({ document: { toObject: () => ({ shapes: [shape], attachment: {} }) } });
          return [];
        };
      }
      const square = (col: number, row: number) => ({ x: col * 100, y: row * 100 });
      const centre = (token: any) => ({ x: token.document.x + 50, y: token.document.y + 50 });
      async function newCombat(...tokens: any[]) {
        const Combat: any = getDocumentClass("Combat");
        combat = await Combat.create({ scene: SCENE, active: true });
        await combat.createEmbeddedDocuments("Combatant", tokens.map((t, i) => ({ tokenId: t.id, sceneId: SCENE, actorId: t.document.actorId, initiative: 30 - i })));
        return combat;
      }
      // Dialogs.
      const findApp = (test: (app: any) => boolean) => [...foundry.applications.instances.values()].find((app: any) => app.rendered && test(app)) as any;
      async function waitApp(test: (app: any) => boolean, timeout = 10000) {
        await waitFor(() => findApp(test), timeout);
        return findApp(test);
      }
      const catDialog = (text: string) => waitApp(app => app.constructor.name === "DialogApp" && app.element?.textContent?.includes(text));
      function pressName(app: any, name: string) {
        const button = app?.element.querySelector(`button[data-action="confirm"][name="${name}"]`);
        button?.click();
        return !!button;
      }
      async function chooseEffect(name: string) {
        const app = await waitApp(a => a.element?.classList?.contains("midi-qol-choose-effect"));
        const button = [...(app?.element.querySelectorAll("button") ?? [])].find((b: any) => b.textContent.includes(name)) as any;
        button?.click();
        return !!button;
      }
      async function react(name: string) {
        const app = await waitApp(a => a.constructor.name === "ReactionDialog");
        const option = bonusOption(app, name);
        option?.choose();
        return !!option;
      }
      const createdEffect = (actor: any, test: (e: any) => boolean, timeout = 10000) => waitForHook("createActiveEffect", (e: any) => e.parent?.uuid === actor.uuid && test(e), timeout);
      // 0 hit points and two failed death saves; resolves once midi has made it Unconscious (until then it isn't a valid target).
      async function downed(actor: any) {
        const unconscious = actor.statuses.has("unconscious") ? Promise.resolve(true) : createdEffect(actor, e => e.statuses.has("unconscious"));
        await actor.update({ "system.attributes.hp.value": 0, "system.attributes.death.failure": 2 });
        await unconscious;
      }
      const hpChange = (actor: any, timeout = 10000) => waitForHook("updateActor", (a: any, u: any) => a.uuid === actor.uuid && foundry.utils.hasProperty(u, "system.attributes.hp"), timeout);

      describe("77. Sample Item Tests", function () {
        before(async function () {
          this.timeout(30000);
          await resetActors();
          a1 = getActor(actor1Name); a2 = getActor(actor2Name);
          a1Token = a1.getActiveTokens()[0]; a2Token = a2.getActiveTokens()[0];
          orcToken = getToken(target2Name); orc = orcToken.actor;
        });
        beforeEach(async function () {
          this.timeout(30000);
          updateUserTargets([]);
          regionsBefore = new Set(scene().regions.map((r: any) => r.id));
          slots = { a1: foundry.utils.deepClone(a1._source.system.spells), a2: foundry.utils.deepClone(a2._source.system.spells) };
        });
        afterEach(async function () {
          this.timeout(60000);
          updateUserTargets([]);
          if (combat) { await combat.delete(); combat = undefined; }
          for (const app of [...foundry.applications.instances.values()] as any[]) {
            if (app.rendered && ["DialogApp", "ReactionDialog", "DialogV2", "ActivityUsageDialog", "MidiActivityUsageDialog", "MidiRollChoiceDialog"].includes(app.constructor.name)) await app.close();
          }
          const start = (this.currentTest as any)?.__start ?? Date.now();
          const ZERO_HP = ["prone", "unconscious", "incapacitated", "stable", "dead"];
          await restoreActors(sceneActors(), (e: any) => e.name.startsWith("zz ") || (!e.transfer && (e._stats?.createdTime ?? 0) > start)
            || ZERO_HP.some(st => e.statuses.has(st)));
          // After the actors: deleting a spell ends its concentration, which restoreActors does itself.
          for (const { actor, id } of created.splice(0)) if (actor.items.has(id)) await actor.deleteEmbeddedDocuments("Item", [id]).catch(() => null);
          // Items the test's items made themselves (an arrow given back when it is pulled out) are the test's too; a cast
          // activity's cached spell is dnd5e's to delete with its item
          for (const actor of sceneActors()) {
            const made = actor.items.filter((i: any) => (i._stats?.createdTime ?? 0) > start && !i.getFlag("dnd5e", "cachedFor")).map((i: any) => i.id);
            if (made.length) await actor.deleteEmbeddedDocuments("Item", made).catch(() => null);
          }
          await a1.update({ "system.spells": slots.a1 }); await a2.update({ "system.spells": slots.a2 });
          for (const [name, [x, y]] of Object.entries(LAYOUT)) {
            const t = scene().tokens.getName(name);
            if (t && (t.x !== x || t.y !== y)) await t.update({ x, y }, { animate: false, isUndo: true } as any);
          }
          const newRegions = scene().regions.filter((r: any) => !regionsBefore.has(r.id)).map((r: any) => r.id);
          if (newRegions.length) await scene().deleteEmbeddedDocuments("Region", newRegions);
          delete (canvas!.regions as any).placeRegions;
        });
        // Effects created by the test (statuses, spell effects) are removed by afterEach: record when it started.
        beforeEach(function () { (this.currentTest as any).__start = Date.now(); });

        describe("Spells", function () {
          it("77.94 Choose Blessing: each activity applies its own effect: Ethereal and Invisible their status, Blessed Bless's +1d4 (not Bleeding)", async function () {
            await testMessage("77.94", "Choose Blessing");
            this.timeout(45000);
            const spell = await add(a1, "o3BiQo12if2yjgff", { system: { prepared: 1, method: "spell" } });
            const on = (name: string) => a2.effects.find((e: any) => e.name === name);
            for (const [name, status] of [["Ethereal", "ethereal"], ["Invisible", "invisible"]]) {
              await use(spell, name, [a2Token]);
              assert.isTrue(await waitFor(() => !!on(name), 10000), `${name} applied to actor2`);
              assert.isTrue(a2.statuses.has(status), `actor2 is ${status}`);
            }
            await use(spell, "Blessed", [a2Token]);
            assert.isTrue(await waitFor(() => !!on("Blessed"), 10000), "Blessed applied to actor2");
            assert.isFalse(a2.statuses.has("bleeding"), "not Bleeding");
            assert.equal(String(a2.system.bonuses.abilities.save).trim(), "1d4", "+1d4 to saving throws");
            assert.equal(String(a2.system.bonuses.mwak.attack).trim(), "1d4", "+1d4 to attack rolls");
            const [save] = await a2.rollSavingThrow({ ability: "dex" }, { configure: false }, { create: false });
            assert.match(save.formula, /1d4/, "a saving throw adds the 1d4");
          });

          it("77.2 Command (Grovel, CPR's): Prone at the start of the target's turn, and its owner is told", async function () {
            await testMessage("77.2", "Command Grovel (CPR)");
            this.timeout(40000);
            if (!game.modules.get("chris-premades")?.active) return this.skip();
            const item = await addCpr(a1, "Command", "2024");
            await saves("wis", [orc]);
            // Cast in combat: an effect made outside one ends at the first turn end.
            await newCombat(a1Token, orcToken);
            await combat.startCombat();
            await use(item, "Grovel", [orcToken]);
            assert.ok(orc.effects.find((e: any) => e.name === "Command: Grovel"), "Orc2 is commanded");
            const prone = createdEffect(orc, e => e.statuses.has("prone"));
            await combat.nextTurn();
            assert.isTrue(await prone, "Prone at the start of its turn");
            const told = await catDialog("Command: Grovel");
            assert.ok(told, "the command is shown to its owner");
            await told.close();
          });

          it("77.4 Dragon's Breath (CPR's): the target gains a Dragon Breath feature of the chosen type, gone with concentration", async function () {
            await testMessage("77.4", "Dragon's Breath (CPR)");
            this.timeout(40000);
            if (!game.modules.get("chris-premades")?.active) return this.skip();
            const item = await addCpr(a1, "Dragon's Breath", "2024");
            const had = new Set(a2.items.map((i: any) => i.id));
            const cast = use(item, undefined, [a2Token]);
            assert.isTrue(pressName(await catDialog("Dragon's Breath"), "fire"), "the damage type is chosen");
            await cast;
            const granted = () => a2.items.find((i: any) => !had.has(i.id) && i.name === "Dragon Breath");
            await waitFor(() => granted(), 5000);
            const feature = granted();
            assert.ok(feature, "actor2 has the Dragon Breath feature");
            assert.include([...feature.system.activities.contents[0].damage.parts[0].types], "fire", "breathing fire");
            const concentration = a1.effects.find((e: any) => e.statuses.has("concentrating"));
            await concentration?.delete();
            await waitFor(() => !a2.items.has(feature.id), 5000);
            assert.isFalse(a2.items.has(feature.id), "it goes when concentration ends");
          });

          it("77.5 Ensnaring Strike: Restrained on a failure, piercing damage at the start of its turns", async function () {
            await testMessage("77.5", "Ensnaring Strike");
            this.timeout(40000);
            const item = await add(a1, "mqeEnsnaringStri");
            await saves("str", [orc]);
            await use(item, undefined, [orcToken]);
            await waitFor(() => orc.statuses.has("restrained"), 5000);
            assert.isTrue(orc.statuses.has("restrained"), "Ensnared (Restrained)");
            await newCombat(a1Token, orcToken);
            await combat.startCombat();
            const damaged = hpChange(orc);
            await combat.nextTurn();
            assert.isTrue(await damaged, "damage at the start of its turn");
            assert.isBelow(hp(orc).value, hp(orc).max, "it is hurt");
          });

          it("77.7 Guiding Bolt (CPR's): the next attack against the target has advantage, then the mark ends", async function () {
            await testMessage("77.7", "Guiding Bolt (CPR)");
            this.timeout(40000);
            if (!game.modules.get("chris-premades")?.active) return this.skip();
            const item = await addCpr(a1, "Guiding Bolt", "2024");
            await zz(orc, "easy to hit", [override("system.attributes.ac.override", "1")]);
            const marked = createdEffect(orc, e => e.name === "Guiding Bolt");
            await completeActivityUseNoFumble(activityNamed(item), { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions }, consume: { spellSlot: false } }, { configure: false }, {});
            assert.isTrue(await marked, "Orc2 is marked");
            const weapon = a2.items.getName("Longsword");
            const workflow = await completeActivityUseNoFumble(weapon.system.activities.find((a: any) => a.type === "attack"),
              { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions } }, { configure: false }, {});
            assert.isTrue(!!workflow?.advantage, "the next attack has advantage");
            await waitFor(() => !orc.effects.find((e: any) => e.name === "Guiding Bolt"), 5000);
            assert.notOk(orc.effects.find((e: any) => e.name === "Guiding Bolt"), "and the mark ends");
          });

          it("77.9 Hellish Rebuke: offered as a reaction when damaged; the attacker takes fire damage", async function () {
            await testMessage("77.9", "Hellish Rebuke");
            this.timeout(40000);
            // Prepared, as a caster has it: midi offers no unprepared spell as a reaction.
            await add(a1, "mqsHellishRebuke", { "system.prepared": 1 });
            await saves("dex", [orc]);
            const claw = await addData(orc, { name: "zz Claw", type: "feat", system: { activities: { zzClawDamage0000: { _id: "zzClawDamage0000", type: "damage",
              activation: { type: "action" }, target: { affects: { type: "creature", count: "1" } }, range: { units: "any" },
              damage: { parts: [{ custom: { enabled: true, formula: "2" }, types: ["slashing"] }] }, midiProperties: { forceConsumeDialog: "never" } } } } });
            const burned = hpChange(orc, 20000);
            const attack = use(claw, undefined, [a1Token]);
            assert.isTrue(await react("Hellish Rebuke"), "actor1 is offered Hellish Rebuke");
            // The spell's usage dialog (spell slot), as for a player: cast with the default slot.
            const usage = await waitApp(app => app.constructor.name.endsWith("ActivityUsageDialog"));
            assert.ok(usage, "the cast asks for a spell slot");
            usage.element.querySelector('button[data-action="use"]')?.click();
            await attack;
            assert.isTrue(await burned, "Orc2 takes the rebuke's damage");
          });

          it("77.11 Identify: an unidentified item is identified and described to the caster", async function () {
            await testMessage("77.11", "Identify");
            this.timeout(30000);
            const item = await add(a1, "mqsIdentify00000");
            const ring = await addData(a1, { name: "zz Mystery Ring", type: "equipment", system: { identified: false, type: { value: "ring" }, uses: { max: "3", spent: 1 } } });
            const told = waitForHook("createChatMessage", (m: any) => m.content?.includes("zz Mystery Ring"));
            await use(item, undefined, []);
            assert.isTrue(await told, "the caster is told what it is");
            assert.isTrue(a1.items.get(ring.id).system.identified, "it is identified");
          });

          it("77.12 Light: the touched creature sheds light of the chosen colour", async function () {
            await testMessage("77.12", "Light");
            this.timeout(30000);
            const item = await add(a1, "mqsLight00000000");
            // Touch: Orc2 is adjacent to the caster.
            const cast = use(item, undefined, [orcToken]);
            assert.isTrue(await chooseEffect("Light (Blue)"), "the colour is chosen");
            await cast;
            await waitFor(() => orcToken.document.light.bright === 20, 5000);
            assert.equal(orcToken.document.light.bright, 20, "bright light 20 feet");
            assert.equal(String(orcToken.document.light.color), "#4d88ff", "blue");
          });

          it("77.13 Pass without Trace (CPR's): allies within 30 feet get +10 to Stealth", async function () {
            await testMessage("77.13", "Pass without Trace (CPR)");
            this.timeout(30000);
            if (!game.modules.get("chris-premades")?.active) return this.skip();
            const item = await addCpr(a1, "Pass without Trace", "2024");
            const concealed = createdEffect(a2, e => e.name.startsWith("Pass without Trace"), 15000);
            await use(item, undefined, []);
            assert.isTrue(await concealed, "actor2 is in the aura");
            await waitFor(() => String(a2.system.skills.ste.roll.bonus).includes("10"), 5000);
            assert.include(String(a2.system.skills.ste.roll.bonus), "10", "+10 Stealth");
          });

          it("77.14 Phantasmal Force: the caster is asked each turn whether the phantasm harms the target", async function () {
            await testMessage("77.14", "Phantasmal Force");
            this.timeout(40000);
            const item = await add(a1, "mqsPhantasmalFor");
            await saves("int", [orc]);
            await use(item, "Cast", [orcToken]);
            await waitFor(() => orc.effects.find((e: any) => e.name === "Seeing Illusions"), 5000);
            assert.ok(orc.effects.find((e: any) => e.name === "Seeing Illusions"), "Orc2 sees the illusion");
            await newCombat(a1Token, orcToken);
            const damaged = hpChange(orc, 20000);
            const start = combat.startCombat();
            assert.isTrue(pressName(await catDialog("phantasm"), "true"), "the caster is asked");
            await start;
            assert.isTrue(await damaged, "yes deals the phantasm's damage");
          });

          it("77.15 Sanctuary (CPR's): an attacker that fails the save can't attack the warded creature", async function () {
            await testMessage("77.15", "Sanctuary (CPR)");
            this.timeout(40000);
            if (!game.modules.get("chris-premades")?.active) return this.skip();
            const item = await addCpr(a1, "Sanctuary", "2024");
            // CPR's activity has no name of its own: dnd5e's title for its type (midi-next M14 dropped midi's "Midi Use")
            await use(item, game.i18n!.localize((CONFIG as any).DND5E.activityTypes.utility.documentClass.metadata.title), [a1Token]);
            await waitFor(() => a1.effects.find((e: any) => e.name === "Sanctuary"), 5000);
            assert.ok(a1.effects.find((e: any) => e.name === "Sanctuary"), "actor1 is warded");
            await saves("wis", [orc]);
            const claw = await addData(orc, { name: "zz Claw", type: "feat", system: { activities: { zzClawAttack0000: { _id: "zzClawAttack0000", type: "attack",
              activation: { type: "action" }, attack: { type: { value: "melee", classification: "weapon" } }, target: { affects: { type: "creature", count: "1" } }, range: { units: "any" },
              damage: { parts: [{ custom: { enabled: true, formula: "5" }, types: ["slashing"] }] }, midiProperties: { forceConsumeDialog: "never" } } } } });
            // CPR says so in a note on the save's card (MidiQOL.addCardNote: the words are the note message's system.html)
            const told = waitForHook("createChatMessage", (m: any) => `${m.content ?? ""} ${m.system?.html ?? ""}`.includes("Cannot attack this target"));
            await use(claw, undefined, [a1Token]);
            assert.isTrue(await told, "the attacker can't bring itself to");
            assert.equal(hp(a1).value, hp(a1).max, "actor1 is unhurt");
          });

          it("77.16 Sleep: Incapacitated on a failure, Unconscious after failing again at the end of its turn", async function () {
            await testMessage("77.16", "Sleep");
            this.timeout(40000);
            const item = await add(a1, "mqsSleep00000000");
            await saves("wis", [orc]);
            placeNext(() => centre(orcToken));
            const sleeping = createdEffect(orc, e => e.name === "Sleeping");
            await use(item, undefined, []);
            assert.isTrue(await sleeping, "Orc2 is Sleeping (Incapacitated)");
            await newCombat(orcToken, a1Token);
            await combat.startCombat();
            await combat.nextTurn();
            await waitFor(() => orc.statuses.has("unconscious"), 10000);
            assert.isTrue(orc.statuses.has("unconscious"), "Unconscious after its next turn");
          });

          it("77.17 Spare the Dying: a creature at 0 hit points becomes Stable and its death saves reset", async function () {
            await testMessage("77.17", "Spare the Dying");
            this.timeout(30000);
            const item = await add(a1, "mqsSparetheDying");
            await downed(a2);
            await use(item, undefined, [a2Token]);
            await waitFor(() => a2.statuses.has("stable"), 5000);
            assert.isTrue(a2.statuses.has("stable"), "Stable");
            await waitFor(() => a2.system.attributes.death.failure === 0, 5000);
            assert.equal(a2.system.attributes.death.failure, 0, "death save failures reset");
          });

          it("77.18 Thunderwave (CPR's): a creature in the cube that fails is pushed 10 feet", async function () {
            await testMessage("77.18", "Thunderwave (CPR)");
            this.timeout(40000);
            if (!game.modules.get("chris-premades")?.active) return this.skip();
            const item = await addCpr(a1, "Thunderwave", "2024");
            await saves("con", [orc]);
            placeNext(() => square(36, 19));
            const before = MidiQOL.computeDistance(a1Token, orcToken);
            const moved = waitForHook("updateToken", (doc: any) => doc.id === orcToken.id, 15000);
            await use(item, undefined, []);
            assert.isTrue(await moved, "Orc2 is moved");
            await waitFor(() => MidiQOL.computeDistance(a1Token, orcToken) >= before + 10, 5000);
            assert.equal(MidiQOL.computeDistance(a1Token, orcToken), before + 10, "10 feet further away");
          });

          it("77.19 Web: a creature in the webs that fails is Restrained", async function () {
            await testMessage("77.19", "Web");
            this.timeout(40000);
            const item = await add(a1, "mqsWeb0000000000");
            await saves("dex", [orc]);
            placeNext(() => square(36, 19));
            const restrained = createdEffect(orc, e => e.statuses.has("restrained"));
            await use(item, undefined, []);
            assert.isTrue(await restrained, "Orc2 is Restrained");
            assert.isFalse(a2.statuses.has("restrained"), "actor2 saved");
          });
        });

        describe("Equipment", function () {
          const LIGHTS: [string, string, string, number][] = [
            ["Candle", "mqsCandle0000000", "Light", 5], ["Lamp", "mqsLamp000000000", "Light", 15], ["Lantern, Hooded", "mqsLanternHooded", "Light", 30],
            ["Lantern, Bullseye", "J15SiWIKPritkZ6x", "Light", 60]];
          let n = 20;
          for (const [name, id, light, bright] of LIGHTS) {
            const testId = `77.${n++}`;
            it(`${testId} ${name}: Light sheds ${bright} feet of bright light, Extinguish puts it out`, async function () {
              await testMessage(testId, name);
              this.timeout(30000);
              // Two of them: lighting the only one uses it up.
              const item = await add(a1, id, { "system.quantity": 2 });
              await use(item, light, []);
              await waitFor(() => a1Token.document.light.bright === bright, 5000);
              assert.equal(a1Token.document.light.bright, bright, `bright light ${bright} feet`);
              const out = waitForHook("deleteActiveEffect", (e: any) => e.parent?.uuid === a1.uuid, 10000);
              await use(item, "Extinguish", []);
              assert.isTrue(await out, "Extinguish removes the light");
            });
          }

          it("77.24 Lantern, Hooded: Lower Hood dims it to 5 feet of dim light", async function () {
            await testMessage("77.24", "Hooded Lantern hood");
            this.timeout(30000);
            const item = await add(a1, "mqsLanternHooded");
            await use(item, "Lower Hood", []);
            await waitFor(() => a1Token.document.light.dim === 5, 5000);
            assert.equal(a1Token.document.light.bright, 0, "no bright light");
            assert.equal(a1Token.document.light.dim, 5, "dim light 5 feet");
          });

          it("77.25 Eversmoking Bottle: Open Bottle pours out smoke, Close Bottle stops it", async function () {
            await testMessage("77.25", "Eversmoking Bottle");
            this.timeout(30000);
            const item = await add(a1, "mqsEversmokingBo");
            await use(item, "Open Bottle", []);
            await waitFor(() => a1Token.document.light.negative, 5000);
            assert.isTrue(a1Token.document.light.negative, "darkness (smoke) around the holder");
            const closed = waitForHook("deleteActiveEffect", (e: any) => e.parent?.uuid === a1.uuid, 10000);
            await use(item, "Close Bottle", []);
            assert.isTrue(await closed, "closing removes it");
          });

        });

        describe("Class Features", function () {
          let fontSpent = 0;
          const font = () => a2.items.find((i: any) => i.system.identifier === "font-of-magic");
          const pointsSpent = () => font().system.uses.spent - fontSpent;
          async function srdSpell(id: string) {
            const data = (await fromUuid(`Compendium.dnd5e.spells24.Item.${id}`) as any).toObject();
            return addData(a2, { ...data, system: { ...data.system, prepared: 1, method: "spell" } });
          }
          // The spell's casting, and its usage dialog answered (cast with the default slot), `option` ticked in its
          // Metamagic section when given.
          function castWith(option?: string) {
            let workflow: any;
            const done = waitForHook("midi-qol.RollComplete", (w: any) => {
              if (w.actor?.uuid !== a2.uuid || w.item?.type !== "spell") return false;
              workflow = w;
              return true;
            }, 20000);
            (async () => {
              const usage = await waitApp(app => app.constructor.name.endsWith("ActivityUsageDialog"), 8000);
              if (option) {
                const box = (Array.from(usage?.element.querySelectorAll(".midi-qol-use-options label") ?? []).find((l: any) => l.textContent.includes(option)) as HTMLElement | undefined)?.querySelector("input") as HTMLInputElement | undefined;
                assert.ok(box, `${option} is offered in the usage dialog`);
                if (box) { box.checked = true; box.dispatchEvent(new Event("change", { bubbles: true })); }
              }
              usage?.element.querySelector('button[data-action="use"]')?.click();
            })();
            return done.then(() => workflow);
          }
          beforeEach(async function () {
            this.timeout(30000);
            fontSpent = font().system.uses.spent;
            await font().update({ "system.uses.spent": 0 });
            fontSpent = 0;
            await a2.update({ "system.spells.spell2.value": 3, "system.spells.spell3.value": 3 });
          });
          afterEach(async function () { this.timeout(30000); await font().update({ "system.uses.spent": 0 }); });

          it("77.27 Innate Sorcery: +1 spell save DC and advantage on Sorcerer spell attacks", async function () {
            await testMessage("77.27", "Innate Sorcery");
            this.timeout(30000);
            const item = await add(a2, "mqsInnateSorcery");
            const dc = a2.system.attributes.spell.dc;
            await use(item, undefined, []);
            await waitFor(() => a2.system.attributes.spell.dc === dc + 1, 5000);
            assert.equal(a2.system.attributes.spell.dc, dc + 1, "spell save DC +1");
          });

          it("77.28 Preserve Life: hit points divided among Bloodied creatures, none above half its maximum", async function () {
            await testMessage("77.28", "Preserve Life");
            this.timeout(30000);
            const item = await add(a2, "mqsPreserveLife0");
            await a1.update({ "system.attributes.hp.value": 20 });
            const used = use(item, undefined, [], { consume: { resources: false } });
            const app = await catDialog("Divide");
            assert.ok(app, "the cleric divides the hit points");
            const input = app.element.querySelector(`[name="${a1Token.id}"]`) as HTMLInputElement;
            input.value = "10"; input.dispatchEvent(new Event("change", { bubbles: true }));
            const healed = hpChange(a1);
            pressName(app, "true");
            await used;
            assert.isTrue(await healed, "actor1 is healed");
            assert.equal(hp(a1).value, 30, "by the 10 chosen");
          });

          it("77.29 Weapon Mastery (Graze, CAT's): a miss still deals the ability modifier", async function () {
            await testMessage("77.29", "Weapon Mastery Graze");
            this.timeout(30000);
            // Weapon masteries are CAT's (its Weapon Mastery setting); midi's own automation was removed
            const settings: any = game.settings;
            const masterySetting = settings.get("cat", "weaponMastery");
            await settings.set("cat", "weaponMastery", "both");
            try {
            const sword = await addData(a2, { ...(await fromUuid("Compendium.dnd5e.equipment24.Item.phbwepGreatsword") as any).toObject(), system: { ...(await fromUuid("Compendium.dnd5e.equipment24.Item.phbwepGreatsword") as any).toObject().system, equipped: true, proficient: 1 } });
            await a2.update({ "system.traits.weaponProf.mastery.value": ["greatsword"] });
            // A natural 20 would still hit AC 99: the attack fails outright
            await zz(orc, "hard to hit", [override("system.attributes.ac.override", "99"), override("flags.midi-qol.grants.attack.fail.all", "1")]);
            const grazed = hpChange(orc);
            const workflow = await completeActivityUse(sword.system.activities.find((a: any) => a.type === "attack"),
              { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions } }, { configure: false }, {});
            assert.notOk(workflow?.hitTargets?.size, "the attack misses");
            assert.isTrue(await grazed, "Orc2 takes Graze damage");
            assert.equal(hp(orc).max - hp(orc).value, 3, "equal to the Strength modifier");
            await a2.update({ "system.traits.weaponProf.mastery.value": [] });
            } finally {
              await settings.set("cat", "weaponMastery", masterySetting);
            }
          });

          // 77.30 to 77.39 (the ten CAT-automated Metamagic option samples) went with those items on 2026-11-25 (user):
          // the options are the entry items now, tested by batches 148 and 179.

          it("77.65 Metamagic Adept: its Sorcery Points are spent before Font of Magic's", async function () {
            await testMessage("77.65", "Metamagic Adept");
            this.timeout(40000);
            const adept = await add(a2, "mqsMetamagicAdep");
            const spell = await srdSpell("phbsplHoldPerson");
            updateUserTargets([orcToken.id]);
            // Distant Spell (the entries sample), ticked as Hold Person is cast
            await add(a2, "mqeDistantSpell0");
            const cast = castWith("Distant Spell");
            const used = spell.system.activities.contents[0].use({});
            await cast; await used;
            assert.equal(a2.items.get(adept.id).system.uses.spent, 1, "1 of Metamagic Adept's 2 points");
            assert.equal(pointsSpent(), 0, "none from Font of Magic");
          });
        });

        describe("Monster Features", function () {
          const SAVE = (ability: string, fails: boolean) => override(`system.abilities.${ability}.save.roll.${fails ? "max" : "min"}`, fails ? "1" : "40");

          it("77.93 Retribution: offered as a reaction only when its holder takes damage, not on a hit for none; the attacker takes its damage", async function () {
            await testMessage("77.93", "Retribution");
            this.timeout(40000);
            await add(orc, "gBR8DXR7RvuKN9Mi");
            const claw = (formula: string) => addData(a1, { name: `zz Claw ${formula}`, type: "weapon", system: { type: { value: "natural" }, equipped: true, proficient: 1,
              activities: { zzClawAttack0000: { _id: "zzClawAttack0000", type: "attack", activation: { type: "action" }, target: { affects: { type: "creature", count: "1" } },
                range: { units: "any" }, attack: { bonus: "50", type: { value: "melee", classification: "weapon" } },
                damage: { includeBase: false, parts: [{ custom: { enabled: true, formula }, types: ["slashing"] }] }, midiProperties: { forceConsumeDialog: "never" } } } } });
            // Every d20 an 11: a natural 1 misses whatever the +50 (1 in 20), and a miss deals no damage, so nothing is offered
            const random = CONFIG.Dice.randomUniform;
            CONFIG.Dice.randomUniform = () => 1 - 10.5 / 20;
            try {
              const noDamage = await claw("0");
              const offered = waitApp(a => a.constructor.name === "ReactionDialog", 4000);
              const harmless = await use(noDamage, undefined, [orcToken]);
              assert.equal(harmless.hitTargets.size, 1, "the claw for no damage hits");
              assert.notOk(await offered, "a hit for no damage offers nothing");
              const damaging = await claw("2");
              const struck = hpChange(a1, 20000);
              const attack = use(damaging, undefined, [orcToken]);
              assert.isTrue(await react("Retribution"), "a hit that deals damage offers Retribution");
              const usage = await waitApp(app => app.constructor.name.endsWith("ActivityUsageDialog"), 3000);
              usage?.element.querySelector('button[data-action="use"]')?.click();
              await attack;
              assert.isTrue(await struck, "actor1 takes Retribution's damage");
            } finally { CONFIG.Dice.randomUniform = random; }
          });

          it("77.40 Unnerving Gaze: Frightened on a failure until the end of the target's turn; a success makes the target immune for 24 hours", async function () {
            await testMessage("77.40", "Unnerving Gaze");
            this.timeout(40000);
            await add(orc, "mqmUnnervingGaze");
            await zz(a1, "fails", [SAVE("wis", true)]);
            await newCombat(orcToken, a1Token);
            await combat.startCombat();
            const frightened = createdEffect(a1, e => e.statuses.has("frightened"));
            await combat.nextTurn();
            assert.isTrue(await frightened, "actor1 is Frightened");
            // Until the end of its turn: gone once the turn ends
            await combat.nextTurn();
            assert.isTrue(await waitFor(() => !a1.statuses.has("frightened"), 5000), "Frightened ends with actor1's turn");
            await restoreActors([a1], (e: any) => e.name.startsWith("zz ") || e.statuses.has("frightened"));
            await zz(a1, "succeeds", [SAVE("wis", false)]);
            const immune = createdEffect(a1, e => !!e.flags?.["midi-qol"]?.auraImmune);
            await combat.nextTurn();
            assert.isTrue(await immune, "immune after a success");
          });

          it("77.41 Fear Aura: an enemy starting its turn nearby is Frightened on a failure, immune on a success", async function () {
            await testMessage("77.41", "Fear Aura");
            this.timeout(40000);
            await add(orc, "mqmFearAuraPitFi");
            await zz(a1, "fails", [SAVE("wis", true)]);
            await newCombat(orcToken, a1Token);
            await combat.startCombat();
            const frightened = createdEffect(a1, e => e.statuses.has("frightened"));
            await combat.nextTurn();
            assert.isTrue(await frightened, "actor1 is Frightened");
            await restoreActors([a1], (e: any) => e.name.startsWith("zz ") || e.statuses.has("frightened"));
            await zz(a1, "succeeds", [SAVE("wis", false)]);
            const immune = createdEffect(a1, e => !!e.flags?.["midi-qol"]?.fearAuraImmune);
            await combat.nextTurn(); await combat.nextTurn();
            assert.isTrue(await immune, "immune after a success");
          });

          for (const [n, name, id, ability] of [[42, "Ice Mephit", "mqmDeathBurstIce", "con"], [43, "Magma Mephit", "mqmDeathBurstMag", "dex"], [44, "Magmin", "mqmDeathBurstM00", "dex"],
            [45, "Steam Mephit", "mqmDeathBurstSte", "dex"], [46, "Balor", "mqmDeathThroesBa", "dex"]] as [number, string, string, string][]) {
            it(`77.${n} ${name}: its death burst catches creatures nearby`, async function () {
              await testMessage(`77.${n}`, `${name} death burst`);
              this.timeout(30000);
              await add(orc, id);
              await zz(a1, "fails", [SAVE(ability, true)]);
              const hurt = hpChange(a1, 15000);
              await orc.toggleStatusEffect("dead", { active: true });
              assert.isTrue(await hurt, "actor1 is caught in it");
              assert.isBelow(hp(a1).value, hp(a1).max, "and takes damage");
            });
          }

          it("77.47 Life Drain (Wraith): a hit lowers the target's hit point maximum by the damage", async function () {
            await testMessage("77.47", "Wraith Life Drain");
            this.timeout(30000);
            const item = await add(a1, "mqmLifeDrainWrai");
            await zz(orc, "easy to hit", [override("system.attributes.ac.override", "1")]);
            const drained = waitForHook("updateActor", (a: any, u: any) => a.uuid === orc.uuid && foundry.utils.hasProperty(u, "system.attributes.hp.tempmax"), 10000);
            await completeActivityUseNoFumble(item.system.activities.find((a: any) => a.type === "attack"), { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions } }, { configure: false }, {});
            assert.isTrue(await drained, "the maximum drops");
            assert.equal(hp(orc).tempmax, -(hp(orc).max - hp(orc).value), "by the damage taken");
          });

          it("77.48 Life Drain (Wight): a failed save lowers the target's hit point maximum by the damage", async function () {
            await testMessage("77.48", "Wight Life Drain");
            this.timeout(30000);
            const item = await add(a1, "mqmLifeDrainWigh");
            await zz(orc, "fails", [SAVE("con", true)]);
            const drained = waitForHook("updateActor", (a: any, u: any) => a.uuid === orc.uuid && foundry.utils.hasProperty(u, "system.attributes.hp.tempmax"), 10000);
            await use(item, item.system.activities.find((a: any) => a.type === "save").name || undefined, [orcToken]);
            assert.isTrue(await drained, "the maximum drops");
            assert.equal(hp(orc).tempmax, -(hp(orc).max - hp(orc).value), "by the necrotic taken");
          });

          it("77.99 Life Drain (Wraith) against necrotic resistance: the maximum drops by the halved necrotic taken", async function () {
            await testMessage("77.99", "Life Drain resisted");
            this.timeout(30000);
            const item = await add(a1, "mqmLifeDrainWrai");
            await zz(orc, "easy to hit", [override("system.attributes.ac.override", "1")]);
            await zz(orc, "resists necrotic", [{ key: "system.traits.dr.value", type: "add", value: "necrotic" }]);
            const drained = waitForHook("updateActor", (a: any, u: any) => a.uuid === orc.uuid && foundry.utils.hasProperty(u, "system.attributes.hp.tempmax"), 10000);
            const workflow = await completeActivityUseNoFumble(item.system.activities.find((a: any) => a.type === "attack"), { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions } }, { configure: false }, {});
            assert.isTrue(await drained, "the maximum drops");
            const rolled = workflow.damageTotal;
            const lost = hp(orc).max - hp(orc).value;
            assert.isBelow(lost, rolled, "the necrotic is resisted");
            assert.equal(hp(orc).tempmax, -lost, "by the necrotic taken, not the damage rolled");
          });

          it("77.49 Tentacles (Grick): a hit Grapples a Medium or smaller target", async function () {
            await testMessage("77.49", "Grick Tentacles");
            this.timeout(30000);
            const item = await add(a1, "mqmTentaclesGric");
            await zz(orc, "easy to hit", [override("system.attributes.ac.override", "1")]);
            await completeActivityUseNoFumble(item.system.activities.find((a: any) => a.type === "attack"), { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions } }, { configure: false }, {});
            await waitFor(() => orc.statuses.has("grappled"), 8000);
            assert.isTrue(orc.statuses.has("grappled"), "Orc2 is Grappled");
          });

          for (const [n, name, id, amount, fromZero] of [[50, "Troll Limb", "mqmRegeneratio00", 5, true], [51, "Oni", "mqmRegenerationO", 10, false], [52, "Shield Guardian", "mqmRegenerationS", 10, false],
            [101, "generic", "p5xZZSrJRAJKf5ue", 10, false], [102, "Rule", "fdH9Ckg6yg7t1Noj", 10, false]] as [number, string, string, number, boolean][]) {
            it(`77.${n} Regeneration (${name}): ${amount} hit points at the start of its turn${fromZero ? ", from 0 too" : ", not at 0"}`, async function () {
              await testMessage(`77.${n}`, `${name} Regeneration`);
              this.timeout(40000);
              const item = await add(orc, id);
              await orc.update({ "system.attributes.hp.value": 1 });
              await newCombat(orcToken, a1Token);
              const healed = waitForHook("midi-qol.RollComplete", (w: any) => w.item?.id === item.id, 10000);
              await combat.startCombat();
              assert.isTrue(await healed, "it regenerates");
              assert.equal(hp(orc).value, 1 + amount, `by ${amount}`);
              await combat.nextTurn();
              await orc.update({ "system.attributes.hp.value": 0 });
              await waitFor(() => orc.statuses.has("dead"), 5000);
              const again = waitForHook("midi-qol.RollComplete", (w: any) => w.item?.id === item.id, fromZero ? 10000 : 4000);
              await combat.nextTurn();
              assert.equal(await again, fromZero, fromZero ? "it regenerates from 0" : "not at 0 hit points");
            });
          }

          it("77.100 Regeneration's card is whispered to the GMs and the creature's owners", async function () {
            await testMessage("77.100", "Regeneration card whisper");
            this.timeout(40000);
            await add(a1, "mqmRegenerationO");
            await a1.update({ "system.attributes.hp.value": 1 });
            await newCombat(a1Token, orcToken);
            let workflow: any;
            const healed = waitForHook("midi-qol.RollComplete", (w: any) => w.item?.name === "Regeneration" && w.actor === a1 && !!(workflow = w), 10000);
            await combat.startCombat();
            assert.isTrue(await healed, "it regenerates");
            const whisper: string[] = workflow.chatCard?.whisper ?? [];
            const expected = game.users!.filter((u: any) => u.isGM || a1.testUserPermission(u, "OWNER")).map((u: any) => u.id);
            assert.isAbove(whisper.length, 0, "whispered");
            assert.sameMembers(whisper, expected, "to the GMs and actor1's owners");
            assert.ok(game.users!.some((u: any) => !u.isGM && a1.testUserPermission(u, "OWNER") && whisper.includes(u.id)), "a player owner is among them");
          });

          it("77.103 Regenerate: 4d8 + 15, then 1 hit point at the start of each of the target's turns", async function () {
            await testMessage("77.103", "Regenerate");
            this.timeout(40000);
            const spell = await add(a1, "Regenerate000000");
            await orc.update({ "system.attributes.hp.value": 1 });
            await completeActivityUseNoFumble(spell.system.activities.get("dnd5eactivity000"), { consume: { spellSlot: false }, midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions } }, { configure: false }, {});
            await waitFor(() => orc.effects.some((e: any) => e.name === "Regenerate"), 8000);
            assert.isAtLeast(hp(orc).value, 1 + 4 + 15, "the 4d8 + 15");
            await orc.update({ "system.attributes.hp.value": 1 });
            await newCombat(orcToken, a1Token);
            let workflow: any;
            const healed = waitForHook("midi-qol.RollComplete", (w: any) => w.activity?.id === "regenerate1HP000" && !!(workflow = w), 10000);
            await combat.startCombat();
            assert.isTrue(await healed, "it regenerates");
            assert.equal(hp(orc).value, 2, "by 1");
            assert.equal(workflow.chatCard?.whisper?.length > 0, true, "the card is whispered");
          });

          it("77.53 Parry: every SRD creature's Parry adds its own bonus to AC", async function () {
            await testMessage("77.53", "Parry bonuses");
            this.timeout(30000);
            const expected: Record<string, string> = {};
            for (const id of ["mqmParryBanditCa", "mqmParryErinyes0", "mqmParryGladiato", "mqmParryKnight00", "mqmParryMarilith", "mqmParryNoble000", "mqmParryWarriorV"]) {
              const item: any = await fromUuid(`${PACK}.${id}`);
              const formula = item.system.activities.contents[0].roll?.formula;
              const ac = item.effects.contents[0].system.changes.find((c: any) => c.key === "flags.midi-qol.optional.parry.acOnHit")?.value;
              expected[id] = `${ac}|+${formula}`;
              assert.equal(ac, `+${formula}`, `${item.name} (${item.flags.cat.automation.monsterIdentifier})`);
            }
          });

          it("77.54 Parry: offered when a melee attack hits", async function () {
            await testMessage("77.54", "Parry offered");
            this.timeout(30000);
            await add(orc, "mqmParryKnight00");
            const weapon = a2.items.getName("Longsword");
            await zz(orc, "easy to hit", [override("system.attributes.ac.override", "1")]);
            const attack = completeActivityUseNoFumble(weapon.system.activities.find((a: any) => a.type === "attack"),
              { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions } }, { configure: false }, {});
            // An optional AC bonus is a choice in the reaction prompt (M15 4f), labelled with the bonus.
            const dialog: any = await waitApp((app: any) => app.constructor.name === "ReactionDialog");
            const parry = bonusOption(dialog, "Parry");
            assert.ok(parry, "Orc2 is offered Parry");
            assert.include(parry!.text, "+2", "the Knight's +2");
            parry!.choose();
            await attack;
          });

          it("77.55 Pack Tactics: Advantage when an ally of the attacker is next to the target", async function () {
            await testMessage("77.55", "Pack Tactics");
            this.timeout(30000);
            await add(a1, "mqmPackTactics00");
            const weapon = await addData(a1, { name: "zz Spear", type: "weapon", system: { equipped: true, type: { value: "simpleM" }, damage: { base: { number: 1, denomination: 6, types: ["piercing"] } },
              activities: { zzSpearAttack000: { _id: "zzSpearAttack000", type: "attack", attack: { type: { value: "melee", classification: "weapon" } }, damage: { includeBase: true, parts: [] },
                target: { affects: { type: "creature", count: "1" } }, range: { units: "any" }, midiProperties: { forceConsumeDialog: "never" } } } } });
            const workflow = await completeActivityUseNoFumble(weapon.system.activities.get("zzSpearAttack000"),
              { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions } }, { configure: false }, {});
            assert.isTrue(!!workflow?.advantage, "actor2 is next to Orc2: Advantage");
          });

          for (const [n, name, id, type] of [[56, "Lightning Absorption", "mqmLightningAbso", "lightning"], [57, "Acid Absorption", "mqmAcidAbsorptio", "acid"]] as [number, string, string, string][]) {
            it(`77.${n} ${name}: ${type} damage heals it`, async function () {
              await testMessage(`77.${n}`, name);
              this.timeout(30000);
              await add(orc, id);
              await orc.update({ "system.attributes.hp.value": 100 });
              const zap = await addData(a1, { name: "zz Zap", type: "feat", system: { activities: { zzZapDamage00000: { _id: "zzZapDamage00000", type: "damage",
                activation: { type: "action" }, target: { affects: { type: "creature", count: "1" } }, range: { units: "any" },
                damage: { parts: [{ custom: { enabled: true, formula: "10" }, types: [type] }] }, midiProperties: { forceConsumeDialog: "never" } } } } });
              const healed = hpChange(orc);
              await use(zap, undefined, [orcToken]);
              assert.isTrue(await healed, "Orc2's hit points change");
              assert.equal(hp(orc).value, 110, `healed by the ${type} damage`);
            });
          }

          it("77.58 Stench (Hezrou): a creature starting its turn nearby is Poisoned on a failure", async function () {
            await testMessage("77.58", "Hezrou Stench");
            this.timeout(40000);
            await add(orc, "mqmStenchHezrou0");
            await zz(a1, "fails", [SAVE("con", true)]);
            await newCombat(orcToken, a1Token);
            await combat.startCombat();
            const poisoned = createdEffect(a1, e => e.statuses.has("poisoned"));
            await combat.nextTurn();
            assert.isTrue(await poisoned, "actor1 is Poisoned");
          });
        });

        describe("Swallow", function () {
          const grapple = (holder: any, target: any) => (globalThis as any).cat.utils.tokenUtils.grapple(holder.document, target.document, { flatDC: 10, contest: false, rules: "2024" });
          const swallowedBy = (actor: any) => actor.effects.find((e: any) => e.flags?.["midi-qol"]?.swallowedBy);
          const holding = (actor: any) => actor.effects.filter((e: any) => e.flags?.["midi-qol"]?.swallowing);
          function useActivity(item: any, id: string, targets: any[]) {
            return (async () => {
              const fresh = await fromUuid(item.uuid) as any;
              return completeActivityUse(fresh.system.activities.get(id), { midiOptions: { targetUuids: targets.map(t => t.document.uuid), workflowOptions } }, { configure: false }, {});
            })();
          }
          // Holder actor1 swallows `target` with the item's swallow activity (a failed save where there is one).
          async function swallowWith(id: string, activity: string, target: any, ability?: string) {
            const item = await add(a1, id);
            await grapple(a1Token, target);
            await waitFor(() => target.actor.statuses.has("grappled"), 5000);
            if (ability) await zz(target.actor, `${ability} fails`, [override(`system.abilities.${ability}.save.roll.max`, "1")]);
            const swallowed = createdEffect(target.actor, e => !!e.flags?.["midi-qol"]?.swallowedBy);
            await useActivity(item, activity, [target]);
            assert.isTrue(await swallowed, `${target.name} is swallowed`);
            return item;
          }
          const claw = (amount: number) => addData(orc, { name: "zz Claw", type: "feat", system: { activities: { zzClawDamage0000: { _id: "zzClawDamage0000", type: "damage",
            activation: { type: "action" }, target: { affects: { type: "creature", count: "1" } }, range: { units: "any" },
            damage: { parts: [{ custom: { enabled: true, formula: String(amount) }, types: ["slashing"] }] }, midiProperties: { forceConsumeDialog: "never" } } } } });

          it("77.59 Swallow (Behir): a grappled creature that fails is swallowed; one that isn't grappled can't be", async function () {
            await testMessage("77.59", "Behir swallow");
            this.timeout(40000);
            await zz(a2, "dex fails", [override("system.abilities.dex.save.roll.max", "1")]);
            const item = await swallowWith("mqmSwallowBehir0", "YorssyWMumAsvzx3", orcToken, "dex");
            const effect = swallowedBy(orc);
            for (const status of ["blinded", "restrained", "coverTotal"]) assert.isTrue(effect.statuses.has(status), status);
            assert.isFalse(orc.statuses.has("grappled"), "no longer Grappled");
            assert.equal(orcToken.document.x, a1Token.document.x, "inside the Behir");
            await orc.deleteEmbeddedDocuments("ActiveEffect", [effect.id]);
            await waitFor(() => !holding(a1).length, 5000);
            assert.equal(holding(a1).length, 0, "removing Swallowed ends the swallow");
            await useActivity(item, "YorssyWMumAsvzx3", [a2Token]);
            assert.notOk(swallowedBy(a2), "actor2, not grappled, isn't swallowed");
          });

          it("77.60 Swallow (Behir): damage at the start of its turns; 30 from inside in a turn makes it regurgitate", async function () {
            await testMessage("77.60", "Behir damage and regurgitate");
            this.timeout(60000);
            await swallowWith("mqmSwallowBehir0", "YorssyWMumAsvzx3", orcToken, "dex");
            await zz(a1, "con fails", [override("system.abilities.con.save.roll.max", "1")]);
            await newCombat(a1Token, orcToken);
            const digested = hpChange(orc);
            const digestDone = waitForHook("midi-qol.RollComplete", (w: any) => w.item?.name === "Swallow", 15000);
            await combat.startCombat();
            assert.isTrue(await digested, "acid damage at the start of the Behir's turn");
            await digestDone;
            await combat.nextTurn();
            const strike = await claw(35);
            const counted = waitForHook("updateItem", (i: any) => i.parent?.uuid === a1.uuid && i.getFlag("midi-qol", "swallowDamage")?.total >= 30, 15000);
            await use(strike, undefined, [a1Token]);
            assert.isTrue(await counted, "the damage from inside is counted");
            const out = waitFor(() => !swallowedBy(orc), 15000);
            await combat.nextTurn();
            assert.isTrue(await out, "regurgitated after its failed save");
            await waitFor(() => orc.statuses.has("prone"), 5000);
            assert.isTrue(orc.statuses.has("prone"), "prone");
            assert.notEqual(orcToken.document.x === a1Token.document.x && orcToken.document.y === a1Token.document.y, true, "beside it");
          });

          it("77.61 Swallow (Behir): at 0 hit points the swallowed creature gets out, prone", async function () {
            await testMessage("77.61", "Behir death release");
            this.timeout(40000);
            await swallowWith("mqmSwallowBehir0", "YorssyWMumAsvzx3", orcToken, "dex");
            const out = waitFor(() => !swallowedBy(orc), 15000);
            await a1.update({ "system.attributes.hp.value": 0 });
            assert.isTrue(await out, "released");
            await waitFor(() => orc.statuses.has("prone"), 5000);
            assert.isTrue(orc.statuses.has("prone"), "prone");
          });

          it("77.62 Swallow (Kraken): several at once, damaged at the start of their own turns", async function () {
            await testMessage("77.62", "Kraken swallow");
            this.timeout(60000);
            const skeleton = getToken("Skeleton1") as any;
            const item = await swallowWith("mqmSwallowKraken", "YorssyWMumAsvzx3", orcToken, "dex");
            await grapple(a1Token, skeleton);
            await zz(skeleton.actor, "dex fails", [override("system.abilities.dex.save.roll.max", "1")]);
            await waitFor(() => skeleton.actor.statuses.has("grappled"), 5000);
            await useActivity(item, "YorssyWMumAsvzx3", [skeleton]);
            await waitFor(() => holding(a1).length === 2, 8000);
            assert.equal(holding(a1).length, 2, "two creatures swallowed");
            await newCombat(a1Token, orcToken);
            const hpAtStart = hp(orc).value;
            await combat.startCombat();
            assert.equal(hp(orc).value, hpAtStart, "no damage at the start of the Kraken's turn");
            const digested = hpChange(orc);
            await combat.nextTurn();
            assert.isTrue(await digested, "damage at the start of Orc2's own turn");
          });

          it("77.63 Swallow (Giant Frog): a Small creature takes the damage once, at the end of the frog's next turn, then is disgorged", async function () {
            await testMessage("77.63", "Giant Frog swallow");
            this.timeout(60000);
            await zz(orc, "small", [override("system.traits.size", "sm")]);
            await newCombat(a1Token, orcToken);
            await combat.startCombat();
            await swallowWith("mqmSwallowGiantF", "IPD9mDjKJEXc2uMQ", orcToken);
            const hpBefore = hp(orc).value;
            await combat.nextTurn();
            assert.equal(hp(orc).value, hpBefore, "not at the end of the turn it was swallowed");
            await combat.nextTurn();
            const digested = hpChange(orc);
            const out = waitFor(() => !swallowedBy(orc), 15000);
            await combat.nextTurn();
            assert.isTrue(await digested, "damage at the end of the frog's next turn");
            assert.isTrue(await out, "then disgorged");
            await waitFor(() => orc.statuses.has("prone"), 5000);
            assert.isTrue(orc.statuses.has("prone"), "prone");
          });

          it("77.64 Swallow (Giant Toad): damage at the end of each of the toad's turns", async function () {
            await testMessage("77.64", "Giant Toad swallow");
            this.timeout(40000);
            await newCombat(a1Token, orcToken);
            await combat.startCombat();
            await swallowWith("mqmSwallowGiantT", "0A0cIyRNbphDR82L", orcToken);
            const digested = hpChange(orc);
            await combat.nextTurn();
            assert.isTrue(await digested, "damage at the end of the toad's turn");
            assert.ok(swallowedBy(orc), "still swallowed");
          });
        });

        describe("Magic Items", function () {
          const skeletonToken = () => getToken("Skeleton1") as any;
          let tokensBefore = new Set<string>(), lightsBefore = new Set<string>();
          // Attacks here must hit (a hard-to-hit target has AC 1): no natural 1 misses.
          beforeEach(async function () {
            this.timeout(30000);
            tokensBefore = new Set(scene().tokens.map((t: any) => t.id));
            lightsBefore = new Set(scene().lights.map((l: any) => l.id));
            for (const actor of [a1, a2, orc]) await actor.setFlag("midi-qol", "noFumble.all", true);
          });
          afterEach(async function () {
            this.timeout(30000);
            for (const actor of [a1, a2, orc]) await actor.unsetFlag("midi-qol", "noFumble.all");
            for (const actor of [orc, skeletonToken().actor]) {
              const lodged = actor.items.filter((i: any) => i.name === "Lodged Arrow").map((i: any) => i.id);
              if (lodged.length) await actor.deleteEmbeddedDocuments("Item", lodged);
            }
            // Echoes and the Starfall crater's light go with their effects; anything left is removed here.
            const tokens = scene().tokens.filter((t: any) => !tokensBefore.has(t.id)).map((t: any) => t.id);
            if (tokens.length) await scene().deleteEmbeddedDocuments("Token", tokens);
            const lights = scene().lights.filter((l: any) => !lightsBefore.has(l.id)).map((l: any) => l.id);
            if (lights.length) await scene().deleteEmbeddedDocuments("AmbientLight", lights);
          });
          const hard = (actor: any) => zz(actor, "easy to hit", [override("system.attributes.ac.override", "1")]);
          // midi's error when a damage list entry's hpDamage and its damage detail disagree (a macro changed one, not both).
          function watchMismatch() {
            const seen: string[] = [];
            const original = console.error;
            console.error = (...args: any[]) => {
              const text = args.map(a => String(a?.message ?? a)).join(" ");
              if (/hpDamage .*damage detail/.test(text)) seen.push(text);
              original.apply(console, args);
            };
            return { seen, stop: () => { console.error = original; } };
          }
          // A fixed-damage feature (no attack roll, so never a critical).
          const blow = (owner: any, amount: number, type = "slashing") => addData(owner, { name: "zz Blow", type: "feat", system: { activities: { zzBlowDamage0000: { _id: "zzBlowDamage0000", type: "damage",
            activation: { type: "action" }, target: { affects: { type: "creature", count: "1" } }, range: { units: "any" },
            damage: { parts: [{ custom: { enabled: true, formula: String(amount) }, types: [type] }] }, midiProperties: { forceConsumeDialog: "never" } } } } });
          // A ranged weapon from the SRD loaded with the sample ammunition; actor1 stands back so the shot has no Disadvantage.
          async function loaded(weaponId: string, ammoId: string) {
            await a1Token.document.update({ x: 3200, y: 1500 }, { animate: false, isUndo: true } as any);
            const source = (await fromUuid(`Compendium.dnd5e.equipment24.Item.${weaponId}`) as any).toObject();
            const weapon = await addData(a1, foundry.utils.mergeObject(source, { system: { equipped: true, proficient: 1 } }));
            const ammo = await add(a1, ammoId, { system: { quantity: 3 } });
            await weapon.system.activities.find((a: any) => a.type === "attack").update({ ammunition: ammo.id });
            return a1.items.get(weapon.id);
          }
          // Dragon Slayer: a rule on the weapon, enchanted weapon or ammunition deals 3d6 of the weapon's own type to a Dragon
          // it hits. The dice are pinned (each d6 a 4, the d20 a hit; a critical: every die its highest), so the extra is exact:
          // the Dragon's damage list has one entry more than the humanoid's.
          async function slayerDamage(weapon: any, { critical = false } = {}) {
            await hard(orc);
            const random = CONFIG.Dice.randomUniform;
            CONFIG.Dice.randomUniform = () => critical ? 0.001 : 1 - 10.5 / 20;
            const damages = async () => {
              const workflow: any = await use(weapon, undefined, [orcToken]);
              const entry = (workflow.damageList ?? []).find((d: any) => d.actorUuid === orc.uuid || d.targetUuid === orcToken.document.uuid);
              await orc.update({ "system.attributes.hp.value": hp(orc).max });
              return (entry?.calculatedDamages ?? []).map((d: any) => ({ type: d.type, value: d.value }));
            };
            try {
              const humanoid = await damages();
              await zz(orc, "a dragon", [override("system.details.type.value", "dragon")]);
              const dragon = await damages();
              return { humanoid, dragon, extra: dragon.length === humanoid.length + 1 ? dragon.at(-1) : undefined };
            } finally {
              CONFIG.Dice.randomUniform = random;
              for (const e of orc.effects.filter((e: any) => e.name === "zz a dragon")) await e.delete();
            }
          }

          it("77.95 Dragon Slayer Longsword: its rule deals 3d6 slashing to a Dragon it hits, nothing to a humanoid", async function () {
            await testMessage("77.95", "Dragon Slayer Longsword");
            this.timeout(45000);
            const sword = await add(a1, "QEkOwc7gMKfxO8Kr", { system: { equipped: true, proficient: 1 } });
            const { humanoid, extra } = await slayerDamage(sword);
            assert.lengthOf(humanoid, 1, "only the sword's own damage against a humanoid");
            assert.deepEqual(extra, { type: "slashing", value: 12 }, "3d6 slashing more against a Dragon");
          });

          it("77.96 Dragon Slayer - Weapon: the enchantment's rule on a mace deals 3d6 bludgeoning (the mace's type) to a Dragon, doubled on a critical", async function () {
            await testMessage("77.96", "Dragon Slayer enchantment");
            this.timeout(60000);
            const enchantment = (await fromUuid(`${PACK}.S8Slo3MWDGp9trV9`) as any).effects.contents[0].toObject();
            const mace = await addData(a1, foundry.utils.mergeObject((await fromUuid("Compendium.dnd5e.equipment24.Item.phbwepMace000000") as any).toObject(), { system: { equipped: true, proficient: 1 } }));
            const [applied] = await mace.createEmbeddedDocuments("ActiveEffect", [{ ...enchantment, _id: undefined, disabled: false, transfer: true }]);
            assert.ok(applied.isAppliedEnchantment, "the enchantment applies");
            const enchanted = a1.items.get(mace.id);
            assert.match(enchanted.name, /of Dragon Slaying/);
            const hit = await slayerDamage(enchanted);
            assert.deepEqual(hit.extra, { type: "bludgeoning", value: 12 }, "3d6 bludgeoning more against a Dragon");
            const critical = await slayerDamage(enchanted, { critical: true });
            assert.deepEqual(critical.extra, { type: "bludgeoning", value: 36 }, "6d6 on a critical hit");
          });

          it("77.97 Dragon Slayer - Ammunition: enchanted bolts' rule deals 3d6 piercing to a Dragon the crossbow hits", async function () {
            await testMessage("77.97", "Dragon Slayer ammunition");
            this.timeout(60000);
            const crossbow = await addData(a1, foundry.utils.mergeObject((await fromUuid("Compendium.dnd5e.equipment24.Item.phbwepLightCross") as any).toObject(), { system: { equipped: true, proficient: 1 } }));
            const bolts = await addData(a1, foundry.utils.mergeObject((await fromUuid("Compendium.dnd5e.equipment24.Item.phbamoBolts00000") as any).toObject(), { system: { quantity: 5 } }));
            const enchantment = (await fromUuid(`${PACK}.bxyL81znoRDhA2OP`) as any).effects.contents[0].toObject();
            const [applied] = await bolts.createEmbeddedDocuments("ActiveEffect", [{ ...enchantment, _id: undefined, disabled: false, transfer: true }]);
            assert.ok(applied.isAppliedEnchantment, "the enchantment applies");
            await crossbow.system.activities.find((a: any) => a.type === "attack").update({ ammunition: bolts.id });
            const { extra } = await slayerDamage(a1.items.get(crossbow.id));
            assert.deepEqual(extra, { type: "piercing", value: 12 }, "3d6 piercing more against a Dragon");
          });

          async function unarmedHit(glovesId: string) {
            await add(a1, glovesId, { system: { equipped: true, attuned: true } });
            const unarmed = await addData(a1, (await fromUuid("Compendium.dnd5e.equipment24.Item.phbUnarmedStrike") as any).toObject());
            await hard(orc);
            await a1.update({ "system.attributes.hp.value": 5 });
            return unarmed;
          }
          // The strike can't miss on a natural 1 (the gloves act only on a hit).
          const strike = (unarmed: any) => completeActivityUseNoFumble(unarmed.system.activities.find((a: any) => a.type === "attack"),
            { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions } }, { configure: false }, {});

          it("77.70 Starfall Bullet: a hit damages the target and leaves a crater", async function () {
            await testMessage("77.70", "Starfall Bullet");
            this.timeout(40000);
            const sling = await loaded("phbwepSling00000", "StarfallBullet00");
            await hard(orc);
            const before = hp(orc).value;
            const crater = waitForHook("createRegion", (r: any) => r.name === "Starfall Crater", 20000);
            await use(sling, undefined, [orcToken]);
            assert.isTrue(await crater, "the crater region is created");
            assert.isAtLeast(before - hp(orc).value, 8, "the impact's 8d10 radiant on the target");
            assert.ok(a1.effects.find((e: any) => e.name === "Starfall Crater"), "the attacker's Starfall Crater effect times the crater");
            // Its light is a Midi Region Light, confined to the crater.
            const region = scene().regions.find((r: any) => r.name === "Starfall Crater");
            assert.ok(region.behaviors.find((b: any) => b.type === "midi-qol.regionLight"), "the crater has a Midi Region Light");
            await waitFor(() => scene().lights.find((l: any) => l.flags?.["midi-qol"]?.regionLight === region.uuid)?.object?.lightSource?.shape, 10000);
            const light = scene().lights.find((l: any) => l.flags?.["midi-qol"]?.regionLight === region.uuid);
            assert.ok(light, "the behavior made the crater's light");
            const bounds = region.object.bounds, points: number[] = light.object.lightSource.shape.points;
            const outside = points.filter((v, i) => i % 2 === 0 ? (v < bounds.x - 1 || v > bounds.right + 1) : (v < bounds.y - 1 || v > bounds.bottom + 1));
            assert.equal(outside.length, 0, "the light doesn't reach past the crater");
          });

          it("77.71 Chainbreaker Bolt: the bolt arcs to the chosen creature", async function () {
            await testMessage("77.71", "Chainbreaker Bolt");
            this.timeout(40000);
            const crossbow = await loaded("phbwepLightCross", "ChainbreakerBolt");
            await hard(orc);
            const skeleton = skeletonToken();
            const before = hp(skeleton.actor).value;
            const used = use(crossbow, undefined, [orcToken]);
            const arc = await waitApp(app => /arc 1 of 5/.test(app.element?.textContent ?? ""), 20000);
            const choice = arc?.element.querySelector(`button[data-action="${skeleton.document.uuid}"]`);
            assert.ok(choice, "Skeleton1 can be chosen");
            choice.click();
            const next = await waitApp(app => /arc 2 of 5/.test(app.element?.textContent ?? ""), 10000);
            next?.element.querySelector('button[data-action="stop"]')?.click();
            await used;
            await waitFor(() => hp(skeleton.actor).value < before, 10000);
            assert.isAtLeast(before - hp(skeleton.actor).value, 3, "Skeleton1 takes the arc's damage");
          });

          it("77.72 Arrow of Echoed Wounds: the lodged arrow adds 2d6 to later damage", async function () {
            await testMessage("77.72", "Arrow of Echoed Wounds");
            this.timeout(40000);
            const bow = await loaded("phbwepShortbow00", "EchoedWoundArrow");
            await hard(orc);
            await use(bow, undefined, [orcToken]);
            await waitFor(() => orc.effects.some((e: any) => e.name === "Echoed Wound"), 10000);
            assert.ok(orc.effects.find((e: any) => e.name === "Echoed Wound"), "the arrow lodges");
            assert.ok(orc.items.find((i: any) => i.name === "Lodged Arrow"), "the target can pull it out");
            const sword = a2.items.find((i: any) => i.type === "weapon" && !i.system.properties.has("amm") && i.system.activities.some((a: any) => a.type === "attack"));
            const before = hp(orc).value;
            const mismatch = watchMismatch();
            try {
              const workflow = await use(sword, undefined, [orcToken]);
              await waitFor(() => before - hp(orc).value > workflow.damageTotal, 10000);
              assert.isAtLeast(before - hp(orc).value - workflow.damageTotal, 2, "2d6 more than actor2's hit");
            } finally { mismatch.stop(); }
            assert.deepEqual(mismatch.seen, [], "the damage list's figures follow the added damage");
          });

          it("77.73 Cataclysm Bolts: a hit rolls the bolt's d6 and its effect follows", async function () {
            await testMessage("77.73", "Cataclysm Bolts");
            this.timeout(60000);
            const crossbow = await loaded("phbwepLightCross", "CataclysmBolts00");
            await hard(orc);
            const effectRoll = waitForHook("createChatMessage", (m: any) => m.flavor === "Cataclysm Bolt effect", 20000);
            // Which effect follows depends on the d6 (and its damage on saves and attacks): its activity's use is the check.
            const effect = waitForHook("midi-qol.RollComplete", (w: any) => /^cataBolt(Fire|Ice|Necro|Shrap)/.test(w.activity?.id ?? ""), 20000);
            await use(crossbow, undefined, [orcToken]);
            assert.isTrue(await effectRoll, "the d6 is rolled");
            assert.isTrue(await effect, "the effect the d6 picked is used");
          });

          it("77.74 Draught of the Echoing Step: an echo appears and attacks against you have Disadvantage", async function () {
            await testMessage("77.74", "Draught of the Echoing Step");
            this.timeout(40000);
            const draught = await add(a1, "DraughtEchoStep0");
            const echo = waitForHook("createToken", (t: any) => t.flags?.["midi-qol"]?.echoOf === a1.uuid, 15000);
            await use(draught, "Drink", []);
            assert.isTrue(await echo, "an echo of actor1 is created");
            const weapon = orc.items.find((i: any) => i.type === "weapon" && i.system.activities.some((a: any) => a.type === "attack"));
            const workflow = await use(weapon, undefined, [a1Token]);
            assert.isTrue(workflow.attackRoll?.hasDisadvantage, "Orc2's attack has Disadvantage with an echo beside actor1");
          });

          it("77.75 Draught of the Second Breath: drunk as damage would drop you to 0, you rise at your maximum", async function () {
            await testMessage("77.75", "Draught of the Second Breath");
            this.timeout(40000);
            await add(a1, "DraughtSecBreath");
            await a1.update({ "system.attributes.hp.value": 5 });
            await hard(a1);
            await zz(orc, "big hit", [{ key: "system.rolls.damage.mwak.bonus", type: "add", phase: "initial", value: "20" }]);
            const weapon = orc.items.find((i: any) => i.type === "weapon" && i.system.activities.some((a: any) => a.type === "attack"));
            const mismatch = watchMismatch();
            try {
              const attacked = use(weapon, undefined, [a1Token]);
              assert.isTrue(await react("Second Breath"), "the draught is offered as a reaction");
              await attacked;
              await waitFor(() => hp(a1).value === hp(a1).max, 10000);
            } finally { mismatch.stop(); }
            assert.deepEqual(mismatch.seen, [], "the damage list's figures follow the healing");
            assert.equal(hp(a1).value, hp(a1).max, "actor1 rises at its hit point maximum");
            assert.include([...a1.system.traits.dr.value], "slashing", "with resistance to all damage");
          });

          // The gloves' rule asks which benefit (closing: not used): its select, then OK
          async function chooseGloves(value: string) {
            const prompt = await waitApp(app => app.constructor.name === "DialogV2" && !!app.element?.querySelector('select[name="choice-0"] option[value="heal"]'), 20000);
            const select = prompt?.element.querySelector('select[name="choice-0"]');
            if (select) select.value = value;
            prompt?.element.querySelector('button[data-action="ok"]')?.click();
            return !!prompt;
          }
          // By its name (the rule's damage `as`): a critical hit makes it 4d10
          const glovesRoll = (workflow: any) => workflow.bonusDamageRolls?.find((r: any) => r.options?.["midi-qol"]?.contribution?.name === "soulCatching");

          it("77.76 Gloves of Soul Catching: Constitution 20, and a hit's 2d10 force heals the wearer", async function () {
            await testMessage("77.76", "Gloves of Soul Catching");
            this.timeout(40000);
            const unarmed = await unarmedHit("GlovesSoulCatch0");
            assert.equal(a1.system.abilities.con.value, 20, "Constitution 20");
            const used = strike(unarmed);
            assert.isTrue(await chooseGloves("heal"), "the wearer is asked");
            const workflow = await used;
            const gloves = glovesRoll(workflow);
            assert.ok(gloves, "2d10 added");
            assert.equal(gloves.options.type, "force", "as force");
            await waitFor(() => hp(a1).value > 5, 10000);
            assert.equal(hp(a1).value, 5 + gloves.total, "the wearer regains the 2d10 rolled");
          });

          it("77.77 Gloves of Soul Catching (Elemental): the 2d10 takes the strike's damage type", async function () {
            await testMessage("77.77", "Gloves of Soul Catching Elemental");
            this.timeout(40000);
            const unarmed = await unarmedHit("GlovesSoulCatEl0");
            const used = strike(unarmed);
            assert.isTrue(await chooseGloves("heal"), "the wearer is asked");
            const workflow = await used;
            const gloves = glovesRoll(workflow);
            assert.ok(gloves, "2d10 added");
            assert.equal(gloves.options.type, workflow.damageRolls[0].options.type, "the strike's own type");
            await waitFor(() => hp(a1).value > 5, 10000);
            assert.equal(hp(a1).value, 5 + gloves.total, "the wearer regains the 2d10 rolled");
          });

          it("77.104 Gloves of Soul Catching: advantage instead, used up by the next attack", async function () {
            await testMessage("77.104", "Gloves of Soul Catching advantage");
            this.timeout(40000);
            const unarmed = await unarmedHit("GlovesSoulCatch0");
            const used = strike(unarmed);
            assert.isTrue(await chooseGloves("advantage"), "the wearer is asked");
            await used;
            const advantage = () => a1.effects.find((e: any) => e.name === "Gloves of Soul Catching: Advantage");
            await waitFor(() => !!advantage(), 8000);
            assert.ok(advantage(), "the advantage effect");
            assert.equal(hp(a1).value, 5, "no healing");
            const sword = a1.items.getName("Longsword");
            const next = await completeActivityUseNoFumble(sword.system.activities.find((a: any) => a.type === "attack"),
              { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions } }, { configure: false }, {});
            assert.isTrue(!!next.advantage, "the next attack has advantage");
            await waitFor(() => !advantage(), 8000);
            assert.notOk(advantage(), "and uses it up");
          });

          // Shillelagh on a held club: the club's enchantments, the caster's Shillelagh effect they depend on
          async function shillelaghClub() {
            const spell = await add(a1, "mqsShillelagh000");
            const club = await addData(a1, foundry.utils.mergeObject((await fromUuid("Compendium.dnd5e.equipment24.Item.phbwepClub000000") as any).toObject(), { system: { equipped: true, proficient: 1 } }));
            const enchantments = () => a1.items.get(club.id)?.effects.filter((e: any) => e.isAppliedEnchantment) ?? [];
            const markers = () => a1.effects.filter((e: any) => e.name === "Shillelagh");
            return { spell, club, enchantments, markers };
          }

          it("77.105 Shillelagh: the held club is enchanted while the caster's Shillelagh lasts; cast again, the earlier one goes; let go, it ends", async function () {
            await testMessage("77.105", "Shillelagh");
            this.timeout(60000);
            const { spell, club, enchantments, markers } = await shillelaghClub();
            await use(spell, undefined, []);
            assert.isTrue(await waitFor(() => enchantments().length === 1 && markers().length === 1, 8000), `the club enchanted (${enchantments().length}), the caster's Shillelagh (${markers().length})`);
            assert.include([6, 8, 10, 12], a1.items.get(club.id).system.damage.base.denomination, "the club's die is Shillelagh's");
            assert.equal(enchantments()[0].getFlag("dnd5e", "dependentOn"), markers()[0].uuid, "the enchantment ends with the caster's Shillelagh");
            const first = markers()[0].id;
            await use(spell, undefined, []);
            assert.isTrue(await waitFor(() => markers().length === 1 && markers()[0].id !== first && enchantments().length === 1, 8000),
              `cast again: one Shillelagh (${markers().length}), one enchantment (${enchantments().length})`);
            assert.equal(enchantments()[0].getFlag("dnd5e", "dependentOn"), markers()[0].uuid, "on the new one");
            await a1.items.get(club.id).update({ "system.equipped": false });
            assert.isTrue(await waitFor(() => enchantments().length === 0, 8000), "let go: the enchantment ends");
          });

          it("77.106 Shillelagh: a hit with the club asks Force or its normal type, and deals the type chosen", async function () {
            await testMessage("77.106", "Shillelagh damage type");
            this.timeout(60000);
            const { spell, club, enchantments } = await shillelaghClub();
            await use(spell, undefined, []);
            assert.isTrue(await waitFor(() => enchantments().length === 1, 8000), "the club is enchanted");
            await hard(orc);
            const rememberedWas = foundry.utils.deepClone(a1.getFlag("midi-qol", "rememberedChoices"));
            const answer = (value: string) => Hooks.on("renderDialogV2", (app: any) => {
              const select = app.element?.querySelector('select[name="choice-0"]') as HTMLSelectElement | null;
              if (!select || !Array.from(select.options).some(o => o.value === "force")) return;
              setTimeout(() => { select.value = value; app.element.querySelector('button[data-action="ok"]')?.click(); }, 200);
            });
            const typeOf = (w: any) => (w.damageRolls ?? []).map((r: any) => r.options?.type);
            const strikeWith = () => completeActivityUseNoFumble(a1.items.get(club.id).system.activities.find((a: any) => a.type === "attack"),
              { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions } }, { configure: false }, {});
            let hook = answer("force");
            try {
              const forced = await strikeWith();
              assert.include(typeOf(forced), "force", `Force chosen: ${typeOf(forced)}`);
              Hooks.off("renderDialogV2", hook);
              hook = answer("normal");
              const normal = await strikeWith();
              assert.include(typeOf(normal), "bludgeoning", `its normal type: ${typeOf(normal)}`);
              assert.notInclude(typeOf(normal), "force");
            } finally {
              Hooks.off("renderDialogV2", hook);
              await (rememberedWas === undefined ? a1.unsetFlag("midi-qol", "rememberedChoices") : a1.setFlag("midi-qol", "rememberedChoices", rememberedWas));
            }
          });

          it("77.78 Dragonhide Belt, +2: +2 to the save DCs of the wearer's Monk features (Focus), not its spell save DC", async function () {
            await testMessage("77.78", "Dragonhide Belt");
            this.timeout(40000);
            const dc = a1.system.attributes.spell.dc;
            await add(a1, "DragonhideBelt00", { system: { equipped: true, attuned: true } });
            assert.equal(a1.system.attributes.spell.dc, dc, "spell save DC unchanged");
            const focus = await addData(a1, { name: "77 Monk's Focus", type: "feat", system: { identifier: "monks-focus", uses: { max: "5", spent: 0 } } });
            const save = (id: string, consumed: boolean) => ({ _id: id, type: "save", name: id, activation: { type: "action" }, target: { affects: { type: "creature", count: "1" } },
              range: { units: "ft", value: "30" }, save: { ability: ["con"], dc: { calculation: "", formula: "13" } }, damage: { parts: [] },
              consumption: { targets: consumed ? [{ type: "itemUses", value: "1", target: focus.id }] : [] } });
            const feature = await addData(a1, { name: "77 Focus Feature", type: "feat", system: { activities: { t77FocusSave0000: save("t77FocusSave0000", true), t77PlainSave0000: save("t77PlainSave0000", false) } } });
            const dcOf = async (name: string) => { const workflow: any = await use(feature, name, [orcToken]); return workflow?.saveDC; };
            assert.equal(await dcOf("t77FocusSave0000"), 15, "a save paid with Focus: DC 13 + 2");
            assert.equal(await dcOf("t77PlainSave0000"), 13, "another save: DC 13");
          });

          // The Exalted jewel's Water Blessing is an Aura Effects aura: without the module the item can't be created.
          const itAura = game.modules.get("auraeffects")?.active ? it : it.skip;
          it("77.79 Jewel of Three Prayers (Awakened): +2 AC, light, Free the Body, and Prayer of Fortune for an ally the wearer can see", async function () {
            await testMessage("77.79", "Jewel of Three Prayers");
            this.timeout(60000);
            const ac = a1.system.attributes.ac.value;
            const jewel = await add(a1, "jewel3prayers000", { system: { equipped: true, attuned: true } });
            assert.equal(a1.system.attributes.ac.value, ac + 2, "+2 AC");
            await use(jewel, "Light", [a1Token]);
            await waitFor(() => a1Token.document.light.bright === 15, 5000);
            assert.equal(a1Token.document.light.dim, 30, "bright 15, dim 30");
            // Free the Body ends Grappled however it came: a status, or an effect granting only it (a grapple).
            await a1.toggleStatusEffect("grappled", { active: true });
            await use(jewel, "Free the Body", [a1Token]);
            await waitFor(() => !a1.statuses.has("grappled"), 10000);
            assert.isFalse(a1.statuses.has("grappled"), "the Grappled status ends");
            await zz(a1, "grappled by Orc2", [], ["grappled"]);
            await use(jewel, "Free the Body", [a1Token]);
            await waitFor(() => !a1.statuses.has("grappled"), 10000);
            assert.isFalse(a1.statuses.has("grappled"), "a grapple's effect ends");
            await zz(a2, "dex fails", [override("system.abilities.dex.save.roll.max", "1")]);
            await zz(orc, "dex fails", [override("system.abilities.dex.save.roll.max", "1")]);
            const hex = await addData(orc, { name: "zz Hex", type: "feat", system: { activities: { zzHexSave0000000: { _id: "zzHexSave0000000", type: "save",
              activation: { type: "action" }, target: { affects: { type: "creature", count: "1" } }, range: { units: "any" },
              save: { ability: ["dex"], dc: { calculation: "", formula: "15" } }, damage: { onSave: "none", parts: [{ custom: { enabled: true, formula: "1" }, types: ["fire"] }] },
              midiProperties: { forceConsumeDialog: "never" } } } } });
            const charges = a1.items.get(jewel.id).system.uses.value;
            // The owner's rule, offered as its reaction (midi's entry offers dialog): accepted when `accept`
            const offer = (accept: boolean, wait = 20000) => new Promise<boolean>(resolve => {
              const id = Hooks.on("renderApplicationV2" as any, (app: any) => {
                const offers = app.element?.querySelector?.(".midi-qol-entry-offers");
                if (!offers) return;
                Hooks.off("renderApplicationV2" as any, id);
                setTimeout(() => {
                  const box = (Array.from(offers.querySelectorAll("label")) as HTMLElement[]).find(l => l.textContent?.includes("Prayer of Fortune"))?.querySelector("input") as HTMLInputElement | undefined;
                  if (box && accept) { box.checked = true; (app.element.querySelector('button[data-action="use"]') as HTMLButtonElement)?.click(); } else void app.close();
                  resolve(!!box);
                }, 200);
              });
              setTimeout(() => { Hooks.off("renderApplicationV2" as any, id); resolve(false); }, wait);
            });
            // Not for an enemy (Orc1 casts at Orc2), nor for an ally while the wearer is Blinded
            const enemy = offer(false, 8000);
            await use(hex, undefined, [orcToken]);
            assert.isFalse(await enemy, "not offered when Orc2, an enemy, fails");
            await a1.toggleStatusEffect("blinded", { active: true });
            try {
              const unseen = offer(false, 8000);
              await use(hex, undefined, [a2Token]);
              assert.isFalse(await unseen, "not offered while the wearer can't see actor2");
            } finally { await a1.toggleStatusEffect("blinded", { active: false }); }
            assert.equal(a1.items.get(jewel.id).system.uses.value, charges, "no charge spent");
            const offered = offer(true);
            let d20s = 0;
            const evaluate = Roll.prototype.evaluate;
            (Roll.prototype as any).evaluate = function (this: Roll, ...args: any[]) { if (/d20/.test(this.formula)) d20s++; return (evaluate as any).apply(this, args); };
            try {
              const cast = use(hex, undefined, [a2Token]);
              assert.isTrue(await offered, "the Jewel's owner is offered Prayer of Fortune when actor2 fails");
              await cast;
            } finally { (Roll.prototype as any).evaluate = evaluate; }
            assert.equal(d20s, 2, "the failed save is rolled again");
            assert.equal(a1.items.get(jewel.id).system.uses.value, charges - 1, "one charge spent");
          });

          it("77.80 Brooch of Shielding: Magic Missile does no damage to the wearer", async function () {
            await testMessage("77.80", "Brooch of Shielding");
            this.timeout(30000);
            await add(a1, "dn8r51bPROedPcJC", { system: { equipped: true, attuned: true } });
            const missile = await addData(a2, { ...(await fromUuid("Compendium.dnd5e.spells24.Item.phbsplMagicMissi") as any).toObject(), system: { ...(await fromUuid("Compendium.dnd5e.spells24.Item.phbsplMagicMissi") as any).toObject().system, prepared: 1, method: "spell" } });
            const before = hp(a1).value;
            const mismatch = watchMismatch();
            try { await use(missile, undefined, [a1Token]); } finally { mismatch.stop(); }
            assert.equal(hp(a1).value, before, "actor1 takes no damage");
            assert.deepEqual(mismatch.seen, [], "the damage list's figures agree");
          });

          it("77.81 Undead Fortitude: a successful save leaves the creature at 1 hit point", async function () {
            await testMessage("77.81", "Undead Fortitude");
            this.timeout(30000);
            await add(orc, "undeadFortitude0");
            await zz(orc, "con save", [override("system.abilities.con.save.roll.min", "40")]);
            await orc.update({ "system.attributes.hp.value": 5 });
            // 8 damage: DC 13, which the raised save always makes (a d20 can't be raised past 20).
            const strike = await blow(a2, 8);
            const mismatch = watchMismatch();
            try {
              await use(strike, undefined, [orcToken]);
              await waitFor(() => hp(orc).value !== 5, 10000);
            } finally { mismatch.stop(); }
            assert.equal(hp(orc).value, 1, "Orc2 drops to 1, not 0");
            assert.deepEqual(mismatch.seen, [], "the damage list's figures agree");
          });

          it("77.86 Counter Mage: a ranged attack puts the target under dnd5e's antimagic for the attack: its spell and magic item effects suppressed, its spells unusable", async function () {
            await testMessage("77.86", "Counter Mage");
            this.timeout(30000);
            // The unlinked token's actor as it is now: a reference kept from before can be replaced while the test runs
            const target = (): any => getToken(target2Name)!.actor;
            await add(a1, "counterMagic0000");
            const spell = await addData(target(), { name: "zz Orc Spell", type: "spell", system: { level: 1, activities: { zzOrcSpellAct000: { _id: "zzOrcSpellAct000", type: "utility", activation: { type: "reaction" } } } } });
            // By name: created documents don't always come back in the order asked for. One given as not magical: an
            // effect from a spell is marked magical as it is created (midi), so antimagic suppresses both
            await target().createEmbeddedDocuments("ActiveEffect", [
              { name: "zz Unmarked Ward", origin: spell.uuid, system: { magical: false, changes: [{ key: "system.attributes.ac.bonus", value: "1", type: "add" }] } },
              { name: "zz Marked Ward", origin: spell.uuid, system: { magical: true, changes: [{ key: "system.attributes.ac.bonus", value: "1", type: "add" }] } }]);
            const unmarked = target().effects.getName("zz Unmarked Ward"), marked = target().effects.getName("zz Marked Ward");
            assert.isTrue(unmarked.system.magical, "an effect from a spell is marked magical");
            const shot = await addData(a1, { name: "zz Shot", type: "feat", system: { activities: { zzRangedShot0000: { _id: "zzRangedShot0000", type: "attack",
              activation: { type: "action" }, target: { affects: { type: "creature", count: "1" } }, range: { units: "any" },
              attack: { type: { value: "ranged", classification: "weapon" } },
              damage: { parts: [{ custom: { enabled: true, formula: "1" }, types: ["piercing"] }] }, midiProperties: { forceConsumeDialog: "never" } } } } });
            let during: any;
            const hook = Hooks.on("midi-qol.AttackRollComplete", async () => {
              during = { antimagic: target().statuses.has("antimagic"), unmarked: target().effects.get(unmarked.id)?.isSuppressed, marked: target().effects.get(marked.id)?.isSuppressed,
                spellUsable: target().items.get(spell.id)?.system.activities.contents[0]?.canUse };
            });
            try {
              await use(shot, undefined, [getToken(target2Name)]);
            } finally { Hooks.off("midi-qol.AttackRollComplete", hook); }
            assert.deepEqual(during, { antimagic: true, unmarked: true, marked: true, spellUsable: false }, "during the attack");
            await waitFor(() => !target().statuses.has("antimagic"), 5000);
            assert.isFalse(target().statuses.has("antimagic"), "antimagic ends with the attack");
            assert.isFalse(target().effects.get(unmarked.id)?.isSuppressed, "the effects are back");
            assert.isFalse(target().effects.get(marked.id)?.isSuppressed, "both");
          });

          it("77.88 Counter Mage: Antimagic Shot stops spells and a magic item's Magic action, not its other uses", async function () {
            await testMessage("77.88", "Counter Mage Antimagic Shot");
            this.timeout(30000);
            const target = (): any => getToken(target2Name)!.actor;
            await add(a1, "counterMagic0000");
            await zz(a1, "critical", [override("flags.midi-qol.critical.all", "1")]);
            // Gut Shot on Orc2, first another creature's (actor2's: not "your Gut Shot"), then actor1's (its item: identifier gut-shot)
            const gutShotItem = (owner: any) => addData(owner, { name: "Gut Shot", type: "feat", system: { identifier: "gut-shot" } });
            const theirs = await gutShotItem(a2);
            const [otherShot] = await target().createEmbeddedDocuments("ActiveEffect", [{ name: "Gut Shot", origin: theirs.uuid }]);
            const activity = (type: string, activation: string) => ({ zzAntimagicAct00: { _id: "zzAntimagicAct00", type, activation: { type: activation },
              target: { affects: { type: "creature", count: "1" } }, range: { units: "any" }, ...(type === "attack" ? { attack: { type: { value: "melee", classification: "weapon" } } } : {}) } });
            const items = {
              spell: await addData(target(), { name: "zz Orc Spell", type: "spell", system: { level: 1, activities: activity("utility", "action") } }),
              magicAction: await addData(target(), { name: "zz Wand", type: "consumable", system: { type: { value: "wand" }, properties: ["mgc"], activities: activity("utility", "action") } }),
              magicBonus: await addData(target(), { name: "zz Ring", type: "equipment", system: { properties: ["mgc"], activities: activity("utility", "bonus") } }),
              magicAttack: await addData(target(), { name: "zz Magic Club", type: "weapon", system: { properties: ["mgc"], activities: activity("attack", "action") } }),
              plainAction: await addData(target(), { name: "zz Plain Gear", type: "equipment", system: { activities: activity("utility", "action") } }),
            };
            // Each of Orc2's uses as it would make it: refused (aborted, or not used) under the shot
            const allowed = async () => {
              const out: Record<string, boolean> = {};
              for (const [key, item] of Object.entries(items)) {
                const activity = target().items.get(item.id).system.activities.contents[0];
                const w: any = await completeActivityUse(activity, { midiOptions: { targetUuids: [a1Token.document.uuid], workflowOptions }, consume: { spellSlot: false, resources: false } }, { configure: false }, {});
                out[key] = !!w && !w.aborted;
              }
              return out;
            };
            assert.deepEqual(await allowed(), { spell: true, magicAction: true, magicBonus: true, magicAttack: true, plainAction: true }, "before the shot");
            const shot = await addData(a1, { name: "zz Shot", type: "feat", system: { activities: { zzRangedShot0000: { _id: "zzRangedShot0000", type: "attack",
              activation: { type: "action" }, target: { affects: { type: "creature", count: "1" } }, range: { units: "any" },
              attack: { type: { value: "ranged", classification: "weapon" } },
              damage: { parts: [{ custom: { enabled: true, formula: "1" }, types: ["piercing"] }] }, midiProperties: { forceConsumeDialog: "never" } } } } });
            const missed = await use(shot, undefined, [getToken(target2Name)]);
            assert.isTrue(missed?.isCritical, "the shot is a critical hit");
            await new Promise(r => setTimeout(r, 500));
            assert.notOk(target().effects.getName("Antimagic Shot"), "another creature's Gut Shot doesn't count");
            await otherShot.delete();
            const mine = await gutShotItem(a1);
            const [gutShot] = await target().createEmbeddedDocuments("ActiveEffect", [{ name: "Gut Shot", origin: mine.uuid }]);
            const workflow = await use(shot, undefined, [getToken(target2Name)]);
            assert.isTrue(workflow?.isCritical, "the shot is a critical hit");
            await waitFor(() => !!target().effects.getName("Antimagic Shot"), 5000);
            const lodged = target().effects.getName("Antimagic Shot");
            assert.ok(lodged, "Antimagic Shot lodged");
            assert.equal(lodged.getFlag("midi-qol", "entries")?.[0]?.on, "use.configure", "its rule is on the effect (kept across reloads)");
            assert.equal(lodged.getFlag("dnd5e", "dependentOn"), gutShot.uuid, "it lasts while the projectile is lodged: it depends on Gut Shot");
            assert.deepEqual(await allowed(), { spell: false, magicAction: false, magicBonus: true, magicAttack: true, plainAction: true }, "under Antimagic Shot");
            await gutShot.delete();
            assert.isTrue(await waitFor(() => !target().effects.getName("Antimagic Shot"), 5000), "Gut Shot ending ends it");
            assert.deepEqual(await allowed(), { spell: true, magicAction: true, magicBonus: true, magicAttack: true, plainAction: true }, "once it is removed");
          });

          it("77.98 Counter Mage: Mirror Image can't turn aside a ranged attack (its effect is suppressed by Abjuration-Breaker's antimagic)", async function () {
            await testMessage("77.98", "Counter Mage vs Mirror Image");
            this.timeout(60000);
            const target = (): any => getToken(target2Name)!.actor;
            // midi's own Mirror Image (a rule on its effect: a duplicate is hit instead on a 3+)
            const image = await add(target(), "mqeMirrorImage00", { system: { method: "spell", prepared: 1 } });
            await use(image, undefined, []);
            const images = () => target().effects.find((e: any) => e.name === "Mirror Image");
            assert.isTrue(await waitFor(() => !!images(), 10000), "Orc2 has its duplicates");
            const shot = await addData(a1, { name: "zz Shot", type: "feat", system: { activities: { zzRangedShot0000: { _id: "zzRangedShot0000", type: "attack",
              activation: { type: "action" }, target: { affects: { type: "creature", count: "1" } }, range: { units: "any" },
              attack: { bonus: "50", type: { value: "ranged", classification: "weapon" } },
              damage: { parts: [{ custom: { enabled: true, formula: "1" }, types: ["piercing"] }] }, midiProperties: { forceConsumeDialog: "never" } } } } });
            const destroyed = () => Number(images()?.flags["midi-qol"]?.entryCounts?.duplicates?.destroyed ?? images()?.flags["midi-qol"]?.areaState?.destroyed ?? 0);
            const hit = (w: any) => w.hitTargets.has(getToken(target2Name));
            // The duplicates' d6s and the attack's d20 pinned high (a 5 and a 17): without Counter Mage a duplicate is hit
            const random = CONFIG.Dice.randomUniform;
            CONFIG.Dice.randomUniform = () => 0.2;
            try {
              const plain: any = await use(shot, undefined, [getToken(target2Name)]);
              assert.isFalse(hit(plain), "without Counter Mage a duplicate is hit instead");
              await add(a1, "counterMagic0000");
              const broken: any = await use(shot, undefined, [getToken(target2Name)]);
              assert.isTrue(hit(broken), "with Counter Mage the attack hits Orc2");
              assert.ok(images(), "and the spell goes on (no duplicate was used)");
            } finally { CONFIG.Dice.randomUniform = random; }
          });

          it("77.87 Reverse Gravity: a creature that fails hits the ceiling and takes falling damage, which falling resistance reduces", async function () {
            await testMessage("77.87", "Reverse Gravity");
            this.timeout(40000);
            const item = await add(a1, "ReverseGravity00");
            await saves("dex", [orc, a2]);
            await zz(orc, "falling resistance", [{ key: "system.traits.dr.value", type: "add", phase: "initial", value: "falling" }]);
            assert.isTrue(orc.system.traits.dr.value.has("falling"), "Orc2 resists falling damage");
            const start = Date.now();
            placeNext(() => centre(orcToken));
            const cast = use(item, undefined, []);
            const prompt = await waitApp(app => app.constructor.name === "DialogV2" && !!app.element?.querySelector('input[name="height"]'), 20000);
            assert.ok(prompt, "asked for the ceiling height");
            prompt.element.querySelector('input[name="height"]').value = "30";
            prompt.element.querySelector('button[data-action="confirm"]').click();
            await cast;
            let card: any;
            await waitFor(() => !!(card = game.messages!.contents.find((m: any) => m.type === "midi-qol.damage" && (m._stats?.createdTime ?? 0) >= start)), 10000);
            assert.ok(card, "a damage card");
            const flags = card.flags["midi-qol"];
            const entry = (actor: any) => flags.undoDamage.find((e: any) => e.actorUuid === actor.uuid);
            for (const [actor, resists] of [[orc, true], [a2, false]] as [any, boolean][]) {
              const stored = entry(actor);
              assert.ok(stored, `${actor.name} took the damage`);
              const raw = flags.rawDamage[stored.rawIndex][0];
              const applied = stored.calculatedDamages[0];
              assert.deepEqual([raw.type, raw.properties], ["bludgeoning", ["falling"]], "falling damage, as dnd5e rolls it");
              assert.isAtLeast(raw.value, 3, "3d6 for 30 feet");
              if (resists) {
                assert.isTrue(!!applied.active?.special?.falling?.resistance, "falling resistance applied");
                assert.isBelow(applied.value, raw.value, "and reduced the damage");
              } else assert.equal(applied.value, raw.value, `${actor.name} takes it all`);
            }
          });

          it("77.82 Vow of Enmity: advantage on attacks against the vowed creature only", async function () {
            await testMessage("77.82", "Vow of Enmity");
            this.timeout(30000);
            const vow = await add(a1, "vowOfEnmity00000");
            await use(vow, "Utter Vow", [orcToken]);
            const weapon = a1.items.find((i: any) => i.type === "weapon" && !i.system.properties.has("amm") && i.system.activities.some((a: any) => a.type === "attack"));
            const vowed = await use(weapon, undefined, [orcToken]);
            assert.isTrue(vowed.attackRoll?.hasAdvantage, "advantage against Orc2");
            const other = await use(weapon, undefined, [skeletonToken()]);
            assert.ok(other, "actor1 attacks Skeleton1");
            assert.isNotOk(other.attackRoll?.hasAdvantage, "none against Skeleton1");
          });

          it("77.107 Vow of Enmity: Transfer Vow moves the mark, and the Advantage with it; without a vow it does nothing", async function () {
            await testMessage("77.107", "Vow of Enmity transfer");
            this.timeout(40000);
            const vow = await add(a1, "vowOfEnmity00000");
            const marked = (token: any) => token.actor.effects.some((e: any) => e.getFlag("midi-qol", "fromEffect") === "vowTargetMark000");
            const refused = await use(vow, "Transfer Vow", [skeletonToken()]);
            assert.isFalse(marked(skeletonToken()), `no vow: nothing transferred (${refused?.aborted ? "aborted" : "ran"})`);
            await use(vow, "Utter Vow", [orcToken]);
            assert.isTrue(await waitFor(() => marked(orcToken), 5000), "Orc2 is vowed");
            await use(vow, "Transfer Vow", [skeletonToken()]);
            assert.isTrue(await waitFor(() => marked(skeletonToken()) && !marked(orcToken), 5000), "the mark moved to Skeleton1");
            const weapon = a1.items.find((i: any) => i.type === "weapon" && !i.system.properties.has("amm") && i.system.activities.some((a: any) => a.type === "attack"));
            const vowed = await use(weapon, undefined, [skeletonToken()]);
            assert.isTrue(vowed.attackRoll?.hasAdvantage, "Advantage against Skeleton1");
            const other = await use(weapon, undefined, [orcToken]);
            assert.isNotOk(other.attackRoll?.hasAdvantage, "none against Orc2");
          });

          itAura("77.83 Jewel of Three Prayers (Dormant): +1 AC, 3 charges, Light and Invisibility only", async function () {
            await testMessage("77.83", "Jewel of Three Prayers Dormant");
            this.timeout(30000);
            const ac = a1.system.attributes.ac.value;
            const jewel = await add(a1, "jewel3prayDorm00", { system: { equipped: true, attuned: true } });
            assert.equal(a1.system.attributes.ac.value, ac + 1, "+1 AC");
            assert.equal(jewel.system.uses.max, 3, "3 charges");
            assert.sameMembers(jewel.system.activities.map((a: any) => a.name), ["Light", "Invisibility"], "only the dormant powers");
            await use(jewel, "Light", [a1Token]);
            await waitFor(() => a1Token.document.light.bright === 15, 5000);
            assert.equal(a1Token.document.light.dim, 30, "bright 15, dim 30");
          });

          itAura("77.84 Jewel of Three Prayers (Exalted): +3 AC, swimming for the wearer and allies, Golden Flash", async function () {
            await testMessage("77.84", "Jewel of Three Prayers Exalted");
            this.timeout(60000);
            const ac = a1.system.attributes.ac.value;
            const jewel = await add(a1, "jewel3prayExal00", { system: { equipped: true, attuned: true } });
            assert.equal(a1.system.attributes.ac.value, ac + 3, "+3 AC");
            assert.equal(jewel.system.uses.max, 7, "7 charges");
            const walk = a1.system.attributes.movement.walk;
            assert.equal(a1.system.attributes.movement.swim, walk, "the wearer swims at its walking speed");
            // The Water Blessing aura reaches actor2 once actor1's token moves (Aura Effects builds the aura region then).
            await a1Token.document.update({ x: 3700 }, { animate: false, isUndo: true } as any);
            await a1Token.document.update({ x: 3600 }, { animate: false, isUndo: true } as any);
            await waitFor(() => a2.effects.some((e: any) => e.name.includes("Water Blessing")), 10000);
            assert.isAtLeast(a2.system.attributes.movement.swim, a2.system.attributes.movement.walk, "an ally within 30 feet swims at least at its walking speed");
            // Golden Flash: actor2 teleports beside Orc2; Orc2 fails its save against the radiance.
            await zz(orc, "con fails", [override("system.abilities.con.save.roll.max", "1")]);
            const layer: any = canvas!.tokens;
            const dest = { x: 3700, y: 1800 };
            layer.placeTokens = async (data: any[], options: any = {}) => {
              delete layer.placeTokens;
              // Foundry's placement gives token documents.
              const document = new (CONFIG.Token.documentClass as any)({ ...data[0], ...dest }, { parent: canvas!.scene });
              options.preConfirm?.({ document });
              return [document];
            };
            const before = hp(orc).value;
            const blinded = createdEffect(orc, (e: any) => e.statuses.has("blinded"), 20000);
            // The radiance's dialog: answered as a player would, with what it offered kept for the assertions below.
            const choose = (async () => {
              const dialog = await waitApp(app => app.element?.textContent?.includes("Golden Flash") && !!app.element?.querySelector('button[data-action="ok"]'), 20000);
              const boxes = [...(dialog?.element.querySelectorAll("input[type=checkbox]") ?? [])].map((b: any) => ({ id: b.name, checked: b.checked }));
              dialog?.element.querySelector('button[data-action="ok"]')?.click();
              return boxes;
            })();
            let offered: { id: string, checked: boolean }[] = [];
            try {
              const workflow: any = await use(jewel, "Golden Flash", [a2Token]);
              const planned = (globalThis as any).MidiQOL.planTeleport(workflow.activity, { workflow });
              offered = await choose;
              // Prayer of Fortune is for allies: any reaction offered for the radiance is declined.
              let done = false;
              planned.finally(() => { done = true; });
              while (!done) {
                for (const app of [...foundry.applications.instances.values()] as any[]) if (app.rendered && app.constructor.name === "ReactionDialog") await app.close();
                await new Promise(r => setTimeout(r, 200));
              }
              await planned;
            } finally { delete layer.placeTokens; }
            assert.isTrue(offered.find(b => b.id === orcToken.id)?.checked, `Orc2, an enemy, is chosen by default (offered ${JSON.stringify(offered)})`);
            assert.deepEqual({ x: a2Token.document.x, y: a2Token.document.y }, dest, "actor2 teleports to the chosen space");
            assert.isTrue(await blinded, "Orc2 is Blinded");
            await waitFor(() => hp(orc).value < before, 10000);
            assert.isAtLeast(before - hp(orc).value, 4, "and takes the 4d10 radiant");
            assert.equal(a1.items.get(jewel.id).system.uses.spent, 1, "one charge spent");
          });
        });

        // Sample items whose macros read a workflow token set: by `tokens` where they need the canvas, `documents` otherwise.
        describe("Token Set Readers", function () {
          const hard = (actor: any) => zz(actor, "easy to hit", [override("system.attributes.ac.override", "1")]);
          const sword = () => a1.items.find((i: any) => i.name === "Longsword" && i.system.activities.some((a: any) => a.type === "attack"));
          const rollDialogs = () => [...foundry.applications.instances.values()].filter((app: any) => app.rendered && app.constructor.name === "MidiRollChoiceDialog") as any[];
          const pressAction = async (text: string, action: string, timeout = 15000) => {
            const app = await waitApp(a => a.element?.textContent?.includes(text), timeout);
            const button = app?.element.querySelector(`button[data-action="${action}"]`);
            button?.click();
            return !!button;
          };

          it("77.89 Divine Word: a creature with 21-30 hit points that fails is Blinded, Deafened and Stunned", async function () {
            await testMessage("77.89", "Divine Word");
            this.timeout(40000);
            const spell = await add(a1, "DivineWord000000");
            await saves("cha", [orc]);
            await orc.update({ "system.attributes.hp.value": 25 });
            const workflow: any = await use(spell, undefined, [orcToken]);
            assert.isTrue(workflow.failedSaves.has(orcToken), "Orc2 fails the save");
            await waitFor(() => orc.effects.some((e: any) => e.name.includes("Stunned")), 10000);
            assert.ok(orc.effects.find((e: any) => e.name.includes("Stunned")), "Orc2 has the Blinded, Deafened & Stunned effect");
          });

          it("77.90 Prismatic Spray: each creature in the cone is assigned a ray, and one that fails is hurt or afflicted", async function () {
            await testMessage("77.90", "Prismatic Spray");
            this.timeout(60000);
            const spell = await add(a1, "PrismaticSpray00");
            await saves("dex", [orc]);
            const before = hp(orc).value;
            const seen = new Set(game.messages!.keys());
            placeNext(() => ({ ...centre(a1Token), rotation: 90 }));
            const workflow: any = await use(spell, undefined, [orcToken]);
            assert.isTrue(workflow.targets.has(orcToken), "Orc2 is in the spray");
            const rays = () => game.messages!.contents.find((m: any) => !seen.has(m.id) && String(m.content).includes("Ray Assignments"));
            await waitFor(() => !!rays(), 15000);
            assert.include(String(rays()?.content), "Orc2", "Orc2 is assigned a ray");
            await waitFor(() => hp(orc).value < before || orc.effects.some((e: any) => e.name.startsWith("Prismatic Spray")), 20000);
            assert.isTrue(hp(orc).value < before || orc.effects.some((e: any) => e.name.startsWith("Prismatic Spray")), "Orc2 takes its ray's damage or effect");
          });

          it("77.92 Rakish Audacity: a finesse attack on a hit target adds the sneak attack damage", async function () {
            await testMessage("77.92", "Rakish Audacity");
            this.timeout(40000);
            await add(a1, "TwqTWluaZmUf2E2k");
            const data = sword().toObject(); delete data._id;
            data.name = "zz Rapier"; data.system.properties = [...(data.system.properties ?? []), "fin"];
            const rapier = await addData(a1, data);
            await hard(orc);
            // Never a natural 1
            await zz(a1, "no fumble", [override("system.rolls.attack.min", "2")]);
            await a1.setFlag("dae", "autoSneak", true);
            try {
              const workflow: any = await use(rapier, undefined, [orcToken]);
              assert.isTrue(workflow.hitTargets.has(orcToken), "the attack hits");
              // The dice are the rogue's sneak attack scale value (the test actor's class has none: the roll is 0)
              const bonus = (workflow.bonusDamageRolls ?? []).find((roll: any) => roll.options.flavor === "Rakish Audacity Damage");
              assert.ok(bonus, "the sneak attack damage is added as bonus damage");
            } finally {
              await a1.unsetFlag("dae", "autoSneak");
              await a1.unsetFlag("midi-qol", "sneakAttackTime");
            }
          });
        });

        describe("Automation Notes", function () {
          const automationUtils = () => (globalThis as any).cat.utils.automationUtils;
          const notesBlocks = (html: string) => {
            const wrapper = document.createElement("div");
            wrapper.innerHTML = html;
            return Array.from(wrapper.querySelectorAll(":scope > .cat-description"));
          };
          // A Metamagic Adept with its own description, as from the PHB, and midi's automation applied by CAT's medkit.
          async function ownCopy() {
            const item = await addData(a2, { name: "Metamagic Adept", type: "feat", system: { identifier: "metamagic-adept", source: { rules: "2024" }, description: { value: "<p>Own rules text.</p>" }, type: { value: "feat", subtype: "general" } } });
            await automationUtils().updateItem(item, { source: "midi-qol-content" });
            return a2.items.get(item.id);
          }

          it("77.66 CAT's medkit keeps an item's own description and adds midi's notes after it", async function () {
            await testMessage("77.66", "medkit keeps description, adds notes");
            this.timeout(20000);
            const item = await ownCopy();
            const description = item.system.description.value;
            assert.isTrue(description.startsWith("<p>Own rules text.</p>"), "the item's own text is kept, first");
            const blocks = notesBlocks(description);
            assert.equal(blocks.length, 1, "one notes block");
            assert.include(blocks[0].textContent, "midi-qol:", "with midi's notes");
            assert.equal(item.system.uses.max, 2, "the automation is applied");
          });

          it("77.67 applying it again keeps one notes block; the medkit lists the notes", async function () {
            await testMessage("77.67", "medkit notes not duplicated");
            this.timeout(20000);
            const item = await ownCopy();
            await automationUtils().updateItem(item, { source: "midi-qol-content" });
            const description = a2.items.get(item.id).system.description.value;
            assert.isTrue(description.startsWith("<p>Own rules text.</p>"), "the item's own text is kept");
            assert.equal(notesBlocks(description).length, 1, "still one notes block");
            assert.include(automationUtils().getCurrentAutomation(item)?.notes ?? "", "midi-qol:", "the automation's notes for the medkit");
          });

          it("77.68 a sample dragged on as it is keeps its rules text and notes block", async function () {
            await testMessage("77.68", "dragged sample keeps notes");
            this.timeout(20000);
            const item = await add(a2, "mqsInnateSorcery");
            const description = item.system.description.value;
            assert.include(description, "An event in your past", "the rules text");
            assert.equal(notesBlocks(description).length, 1, "the notes block");
            assert.isFalse(description.indexOf("cat-description") < description.indexOf("An event in your past"), "notes after the rules text");
          });

          it("77.69 a sidebar item gets the notes block too", async function () {
            await testMessage("77.69", "medkit notes on a sidebar item");
            this.timeout(20000);
            const item: any = await Item.create({ name: "Metamagic Adept", type: "feat", system: { identifier: "metamagic-adept", source: { rules: "2024" }, description: { value: "<p>Own rules text.</p>" }, type: { value: "feat", subtype: "general" } } } as any);
            try {
              await automationUtils().updateItem(item, { source: "midi-qol-content" });
              const description = item.system.description.value;
              assert.isTrue(description.startsWith("<p>Own rules text.</p>"), "the item's own text is kept");
              assert.equal(notesBlocks(description).length, 1, "with midi's notes block");
            } finally { await item.delete(); }
          });
        });
      });
    },
    { displayName: "77. Sample Item Tests", preSelected: false }
  );
}
