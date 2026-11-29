/**
 * 159 - Region and Table Sample Tests
 *
 * Spirit Guardians (sample, from dnd5e's SRD 5.2 item): the emanation is attached to the caster; enemies inside when it
 * is cast and creatures entering it make the save activity's Wisdom save (run by midi's region rule) and take radiant
 * damage, necrotic for an evil caster; no dialog. A region rule names its activity by identifier or id.
 * Wild Magic Surge (sample): on a 20 it rolls on a world table named Wild Magic Surge, else the Player's Handbook's.
 */
import { testMessage, actor1Name, target1Name, target2Name, getActor, updateUserTargets } from '../helpers.js';

export function register159RegionTableSampleTests() {
  globalThis.quench.registerBatch(
    "quench.midi-qol-content.regionTableSamples",
    (context) => {
      const { describe, it, before, afterEach } = context;
      const assert: any = context.assert;
      const MQ = () => (globalThis as any).MidiQOL;
      const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
      const cleanup: (() => Promise<unknown>)[] = [];
      let actor: any;

      /** The sample's data: dnd5e's Spirit Guardians with the sample's region rules and entries */
      async function spiritGuardians(ruleTarget = "spirit-guardians-save", config?: Record<string, unknown>): Promise<any> {
        const source: any = await game.packs!.get("dnd5e.spells24")!.getDocument("phbsplSpiritGuar");
        const data: any = source.toObject();
        delete data._id;
        data.name = "159 Spirit Guardians";
        const save = data.system.activities.dnd5eactivity000;
        const cast = Object.values(data.system.activities).find((a: any) => a.type === "utility") as any;
        cast.regionBehavior = { ...cast.regionBehavior, enabled: true, attachToken: "caster", dispositionFilter: -1, excludeSource: true, oncePerTurn: true,
          rules: [{ trigger: "entry", action: "useActivity", targetId: ruleTarget }, { trigger: "turnEnd", action: "useActivity", targetId: ruleTarget }] };
        save.damage.parts[0].types = ["radiant"];
        // As the sample: the area decides who saves
        save.target = { ...(save.target ?? {}), override: true, affects: { ...(save.target?.affects ?? {}), type: "creature", count: "" } };
        Object.assign(save.midiProperties ??= {}, { automationOnly: true, confirmTargets: "never", forceConsumeDialog: "never" });
        for (const a of [save, cast]) Object.assign(a.midiProperties ??= {}, { otherActivityId: "none", otherActivityCompatible: false });
        // The sample's entry: radiant, rolled as necrotic for an evil caster
        save.midiEntries = [{ id: "necrotic", on: "use.configure", if: "/evil/i.test(details.alignment ?? '')", do: [{ change: { damageType: { from: ["radiant"], to: "necrotic" } } }] }];
        // With a config: an item setting for the damage type (the per-item settings tests)
        if (config) {
          data.flags["midi-qol"] = { ...(data.flags["midi-qol"] ?? {}), config,
            configSpec: [{ key: "damageType", label: "Damage type", type: "select", options: { list: "damageTypes" }, default: "radiant" }] };
          save.midiEntries.push({ id: "configured", on: "use.configure", if: "config.damageType !== 'radiant'", do: [{ change: { damageType: { from: ["radiant"], to: "@config.damageType" } } }] });
        }
        const [item] = await actor.createEmbeddedDocuments("Item", [data]);
        cleanup.push(() => item.delete());
        return item;
      }

      /** Every actor the scene's tokens have (unlinked tokens' own included) and the world's */
      const allActors = () => [...new Set([...game.actors!.contents, ...canvas!.scene!.tokens.contents.map((t: any) => t.actor).filter(Boolean)])] as any[];

      /**
       * Casts it with the scene put back afterwards: regions; every token's hit points, then effects created meanwhile
       * (a dead creature's statuses go with them), then positions and elevations. Anything in the emanation takes damage
       * (Skeleton1 too), not only the orcs a test looks at.
       */
      async function cast(item: any, during: () => Promise<void> = async () => {}) {
        const tokens = canvas!.scene!.tokens;
        const orcs = [tokens.getName(target1Name), tokens.getName(target2Name)] as any[];
        const kept = orcs.map(o => ({ o, hp: o.actor.system.attributes.hp.value }));
        const scene = tokens.contents.filter((t: any) => t.actor).map((t: any) => ({ t, x: t.x, y: t.y, elevation: t.elevation, hp: t.actor.system.attributes.hp?.value }));
        const regions = new Set(canvas!.scene!.regions.map((r: any) => r.id));
        const effects = new Set(allActors().flatMap((a: any) => a.effects.map((e: any) => e.uuid)));
        const messages = game.messages!.size;
        cleanup.push(async () => {
          const quiet = async (f: () => Promise<unknown>) => { try { await f(); } catch { /* already gone */ } };
          for (const r of canvas!.scene!.regions.filter((r: any) => !regions.has(r.id))) await quiet(() => r.delete());
          await wait(400);
          for (const { t, hp } of scene) if (hp !== undefined && t.actor.system.attributes.hp.value !== hp) await quiet(() => t.actor.update({ "system.attributes.hp.value": hp }));
          for (const a of allActors()) for (const e of a.effects.filter((e: any) => !effects.has(e.uuid))) await quiet(() => e.delete());
          await wait(400);
          // isUndo: a token put back down doesn't fall
          for (const { t, x, y, elevation } of scene) if (t.x !== x || t.y !== y || t.elevation !== elevation) await quiet(() => t.update({ x, y, elevation }, { animate: false, isUndo: true }));
        });
        updateUserTargets([]);
        const activity = item.system.activities.find((a: any) => a.type === "utility");
        await MQ().completeActivityUse(activity, { spell: { slot: "spell3" }, consume: false, midiOptions: { workflowOptions: { targetConfirmation: "none" } } }, { configure: false }, {});
        await wait(3000);
        await during();
        const region = canvas!.scene!.regions.find((r: any) => !regions.has(r.id)) as any;
        return {
          region,
          lost: kept.map(({ o, hp }) => hp - o.actor.system.attributes.hp.value),
          damageTypes: game.messages!.contents.slice(messages).flatMap((m: any) => (m.rolls ?? []).filter((r: any) => r.constructor.name === "DamageRoll").map((r: any) => r.options?.type)),
          dialogs: Array.from(foundry.applications.instances.values()).filter((a: any) => /RollConfigurationDialog/.test(a.constructor.name)).length
        };
      }

      describe("159. Region and Table Sample Tests", function () {
        before(function () { actor = getActor(actor1Name); });
        afterEach(async function () { this.timeout(30000); for (const undo of cleanup.splice(0).reverse()) await undo(); });

        it("159.1 Spirit Guardians: attached to the caster; an enemy inside at the cast and one entering make the save and take radiant damage", async function () {
          await testMessage("159.1", "spirit guardians");
          this.timeout(60000);
          const item = await spiritGuardians();
          const caster = canvas!.tokens!.placeables.find((t: any) => t.actor === actor) as any;
          const orc1 = canvas!.scene!.tokens.getName(target1Name) as any;
          const result = await cast(item, async () => {
            // Orc1 (20 ft away) walks in beside the caster
            await orc1.update({ x: caster.document.x + canvas!.grid!.size, y: caster.document.y + canvas!.grid!.size }, { animate: false });
            await wait(4000);
          });
          assert.ok(result.region, "the emanation");
          assert.equal(result.region._source.attachment?.token, caster.document.id, "attached to the caster");
          assert.includeMembers(result.region.behaviors.map((b: any) => b.type), ["dnd5e.applyActiveEffect", "midi-qol.regionActivity"]);
          assert.isAbove(result.lost[1], 0, "Orc2, inside at the cast, took damage");
          assert.isAbove(result.lost[0], 0, "Orc1, entering, took damage");
          assert.isTrue(result.damageTypes.length > 0 && result.damageTypes.every((t: string) => t === "radiant"), result.damageTypes.join());
          assert.equal(result.dialogs, 0, "no dialog left open");
        });

        it("159.2 Spirit Guardians: an evil caster's guardians deal necrotic damage", async function () {
          await testMessage("159.2", "spirit guardians necrotic");
          this.timeout(60000);
          const alignment = actor.system.details.alignment;
          await actor.update({ "system.details.alignment": "Lawful Evil" });
          cleanup.push(() => actor.update({ "system.details.alignment": alignment }));
          // Orc2 immune to radiant: damage gets through only as necrotic
          const orc2 = canvas!.scene!.tokens.getName(target2Name) as any;
          const [immune] = await orc2.actor.createEmbeddedDocuments("ActiveEffect", [{ name: "159.2 Radiant Immunity", changes: [{ key: "system.traits.di.value", mode: 2, value: "radiant" }] }]);
          cleanup.push(() => immune.delete());
          const result = await cast(await spiritGuardians());
          assert.isTrue(result.damageTypes.length > 0 && result.damageTypes.every((t: string) => t === "necrotic"), result.damageTypes.join());
          assert.isAbove(result.lost[1], 0, "the radiant-immune Orc2 took necrotic damage");
        });

        it("159.3 a region rule names its activity by id as well as by identifier", async function () {
          await testMessage("159.3", "region rule by id");
          this.timeout(60000);
          const result = await cast(await spiritGuardians("dnd5eactivity000"));
          assert.include(result.region.behaviors.map((b: any) => b.type), "midi-qol.regionActivity", "the rule behaviour is made");
          assert.isAbove(result.lost[1], 0, "and runs the save");
        });

        it("159.5 Spirit Guardians: the damage type set for the spell is the damage dealt", async function () {
          await testMessage("159.5", "spirit guardians setting");
          this.timeout(60000);
          const orc2 = canvas!.scene!.tokens.getName(target2Name) as any;
          const [immune] = await orc2.actor.createEmbeddedDocuments("ActiveEffect", [{ name: "159.5 Radiant Immunity", changes: [{ key: "system.traits.di.value", mode: 2, value: "radiant" }] }]);
          cleanup.push(() => immune.delete());
          const result = await cast(await spiritGuardians(undefined, { damageType: "cold" }));
          assert.isTrue(result.damageTypes.length > 0 && result.damageTypes.every((t: string) => t === "cold"), result.damageTypes.join());
          assert.isAbove(result.lost[1], 0, "the radiant-immune Orc2 took cold damage");
        });

        it("159.6 the entry editor shows the spell's settings and saves the owner's choice", async function () {
          await testMessage("159.6", "settings in the editor");
          this.timeout(30000);
          const item = await spiritGuardians(undefined, {});
          const editor = new (MQ().apps.EntryEditor)(item, { view: "sentence" });
          cleanup.push(() => editor.close({ discard: true }));
          await editor.render({ force: true });
          await wait(400);
          const select = editor.element.querySelector("[name='cfg.damageType']") as HTMLSelectElement;
          assert.ok(select, "the damage type setting");
          assert.equal(select.value, "radiant", "its default");
          assert.includeMembers(Array.from(select.options).map(o => o.value), Object.keys(CONFIG.DND5E.damageTypes));
          select.value = "fire";
          select.dispatchEvent(new Event("change", { bubbles: true }));
          await wait(400);
          (editor.element.querySelector("[data-action='save']") as HTMLButtonElement).click();
          await wait(600);
          assert.equal(actor.items.get(item.id).getFlag("midi-qol", "config")?.damageType, "fire");
        });

        it("159.7 a region whose save offers two damage types asks once at the cast; every save it runs deals that type", async function () {
          await testMessage("159.7", "region damage type asked once");
          this.timeout(60000);
          // dnd5e's own data: the save's part offers necrotic and radiant
          const source: any = await game.packs!.get("dnd5e.spells24")!.getDocument("phbsplSpiritGuar");
          const data: any = source.toObject();
          delete data._id;
          data.name = "159 Two-Type Guardians";
          const save = data.system.activities.dnd5eactivity000;
          const castActivity = Object.values(data.system.activities).find((a: any) => a.type === "utility") as any;
          castActivity.regionBehavior = { ...castActivity.regionBehavior, enabled: true, attachToken: "caster", dispositionFilter: -1, oncePerTurn: true,
            rules: [{ trigger: "entry", action: "useActivity", targetId: "spirit-guardians-save" }] };
          Object.assign(save.midiProperties ??= {}, { automationOnly: true, confirmTargets: "never", forceConsumeDialog: "never" });
          for (const a of [save, castActivity]) Object.assign(a.midiProperties ??= {}, { otherActivityId: "none", otherActivityCompatible: false });
          const [item] = await actor.createEmbeddedDocuments("Item", [data]);
          cleanup.push(() => item.delete());
          const orc2 = canvas!.scene!.tokens.getName(target2Name) as any;
          const [immune] = await orc2.actor.createEmbeddedDocuments("ActiveEffect", [{ name: "159.7 Radiant Immunity", changes: [{ key: "system.traits.di.value", mode: 2, value: "radiant" }] }]);
          cleanup.push(() => immune.delete());
          // The caster's answer: necrotic
          let asked = 0;
          const id = Hooks.on("renderDialogV2" as any, (app: any) => {
            const button = app.element?.querySelector("button[data-action='necrotic']") as HTMLButtonElement | null;
            if (button) { asked++; button.click(); }
          });
          cleanup.push(async () => Hooks.off("renderDialogV2" as any, id));
          const result = await cast(item);
          assert.equal(asked, 1, "asked once, at the cast");
          assert.equal(result.region.behaviors.find((b: any) => b.type === "midi-qol.regionActivity")?.system.damageType, "necrotic", "kept on the region");
          assert.isTrue(result.damageTypes.length > 0 && result.damageTypes.every((t: string) => t === "necrotic"), result.damageTypes.join());
          assert.isAbove(result.lost[1], 0, "the radiant-immune Orc2 took necrotic damage");
          assert.equal(result.dialogs, 0, "no damage dialog for the region's saves");
        });

        it("159.4 Wild Magic Surge: a 20 rolls on a world table named Wild Magic Surge, else the Player's Handbook's", async function () {
          await testMessage("159.4", "wild magic surge table");
          this.timeout(60000);
          const find = { name: "Wild Magic Surge", uuids: ["Compendium.dnd-players-handbook.tables.RollTable.phbWildMagicSurg"] };
          const [feat] = await actor.createEmbeddedDocuments("Item", [{ name: "159 Surge", type: "feat", flags: { "midi-qol": { entries: [{ id: "surge", on: "use.end", who: "owner",
            if: "use.item.name === 'Longsword'", do: [{ table: { formula: "20", rows: [{ range: [20, 20], label: "Wild Magic Surge!", do: [{ table: { find, formula: "1d100", rows: [{ range: [1, 100], label: "159 none found", do: [] }] } }] }] } }] }] } } }]);
          cleanup.push(() => feat.delete());
          const orc = canvas!.scene!.tokens.getName(target2Name) as any;
          const hp = orc.actor.system.attributes.hp.value;
          cleanup.push(() => orc.actor.update({ "system.attributes.hp.value": hp }));
          const drawn = async () => {
            const before = game.messages!.size;
            updateUserTargets([orc.id]);
            try { await MQ().completeItemUse(actor.items.getName("Longsword"), { midiOptions: { workflowOptions: { targetConfirmation: "none", autoRollAttack: true, autoRollDamage: "always", autoFastForward: "on" } } }, { configure: false }); }
            finally { updateUserTargets([]); }
            await wait(1500);
            const cards = game.messages!.contents.slice(before) as any[];
            return { table: cards.map(m => m.getFlag("core", "RollTable")).find(Boolean), inline: cards.some(m => m.content.includes("159 none found")) };
          };
          const phb = game.modules.get("dnd-players-handbook")?.active;
          let result = await drawn();
          if (phb) assert.equal(result.table, "phbWildMagicSurg", "the Player's Handbook's table");
          else assert.isTrue(result.inline, "no table: the inline note");
          const [table] = await (RollTable as any).createDocuments([{ name: "Wild Magic Surge", formula: "1d1", results: [{ type: "text", name: "159 world surge", range: [1, 1] }] }]);
          cleanup.push(() => table.delete());
          result = await drawn();
          assert.equal(result.table, table.id, "the world's own table first");
        });

        it("159.8 Careful Spell with Spirit Guardians: Orc2 chosen at the cast's save is protected; a creature entering later that turn: not asked or paid again", async function () {
          await testMessage("159.8", "careful spell with an area");
          this.timeout(90000);
          const [font] = await actor.createEmbeddedDocuments("Item", [{ name: "Font of Magic", type: "feat", img: "icons/svg/aura.svg", system: { identifier: "font-of-magic", uses: { max: "10", spent: 0, recovery: [] } } }]);
          const careful: any = (await game.packs!.get("midi-qol-content.midiqol-overlays")!.getDocument("mqeCarefulSpell0"))!.toObject();
          delete careful._id;
          const [option] = await actor.createEmbeddedDocuments("Item", [careful]);
          cleanup.push(async () => { await option.delete(); await font.delete(); await actor.unsetFlag("midi-qol", "keptChoices"); });
          let offers = 0;
          const offerHook = Hooks.on("renderDialogV2", (app: any) => {
            // Offered as the spell is cast (the use options prompt), from 2026-11-25; an ask dialog would count too
            const list: HTMLElement | null = app.element?.querySelector(".midi-qol-use-options, .midi-qol-entry-offers");
            if (!list) return;
            offers++;
            setTimeout(() => {
              const box = Array.from(list.querySelectorAll("label")).find((l: any) => l.textContent.includes("Careful Spell"))?.querySelector("input") as HTMLInputElement | undefined;
              if (box) { box.checked = true; box.dispatchEvent(new Event("change", { bubbles: true })); }
              (app.element.querySelector('button[data-action="use"]') as HTMLButtonElement)?.click();
            }, 200);
          });
          const choiceHook = Hooks.on("renderDialogV2", (app: any) => {
            const element: HTMLElement = app.element;
            if (!element?.querySelector('[name^="choice-0"]')) return;
            setTimeout(() => {
              const orc2 = Array.from(element.querySelectorAll("label")).find((l: any) => l.textContent.includes(target2Name))?.querySelector("input") as HTMLInputElement | undefined;
              if (orc2) orc2.checked = true;
              (element.querySelector('button[data-action="ok"]') as HTMLButtonElement)?.click();
            }, 200);
          });
          cleanup.push(async () => { Hooks.off("renderDialogV2", offerHook); Hooks.off("renderDialogV2", choiceHook); });
          const item = await spiritGuardians();
          const caster = canvas!.tokens!.placeables.find((t: any) => t.actor === actor) as any;
          const orc1 = canvas!.scene!.tokens.getName(target1Name) as any;
          const result = await cast(item, async () => {
            await orc1.update({ x: caster.document.x + canvas!.grid!.size, y: caster.document.y + canvas!.grid!.size }, { animate: false });
            await wait(4000);
          });
          assert.equal(offers, 1, "offered once, as the spell is cast");
          assert.equal(actor.items.get(font.id).system.uses.spent, 1, "one Sorcery Point");
          assert.equal(result.lost[1], 0, "Orc2, chosen, took no damage");
          assert.isAbove(result.lost[0], 0, "Orc1, entering, not chosen, took damage");
        });
      });
    },
    { displayName: "159. Region and Table Sample Tests" }
  );
}
