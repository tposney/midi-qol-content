/**
 * 148 - Entry Sample Items Tests
 *
 * M15 stage 6b: the format spike's items as midi sample items written as entries (sample items folder "Entry
 * Automations", ids mqe…): Magic Missile, Hex, Wild Magic Surge, the ten Metamagic options, Empowered Evocation,
 * Boulder, Petrifying Bite, Ensnaring Strike, Lucky, Emboldening Bond, Song of Defense, Black Absorbing Tattoo,
 * Twilight Shroud, Psychic Defenses, Inspiring Help, Phantasmal Creatures, Necklace of Adaptation, Gloves of Missile
 * Snaring, Shining Smite, Menacing Attack and Sacred Flame. actor1 uses them on Orc2 (5 ft away).
 */
import { resetActors, getActor, getToken, updateUserTargets, testMessage, actor1Name, actor2Name, target2Name, workflowOptions, completeItemUseNoFumble, promptChoices, bonusOption, waitFor, dropOrphanTokens } from '../helpers.js';

const PACK = "Compendium.midi-qol-content.midiqol-sample-items.Item";
/** The Metamagic options are overlays (of dnd5e's features): midi's overlays pack */
const OVERLAYS = "Compendium.midi-qol-content.midiqol-overlays.Item";
const MQ = () => (globalThis as any).MidiQOL;
const FAST = { autoRollAttack: true, autoRollDamage: "always", fastForwardAttack: true, fastForwardDamage: true };

export function register148EntrySampleItemsTests() {
  globalThis.quench.registerBatch(
    "quench.midi-qol.entrySampleItems",
    (context) => {
      const { describe, it, before, after, afterEach } = context;
      const assert: any = context.assert;
      let a1: any, orc: any, orcToken: any, a1Token: any, swordId = "";
      const cleanup: (() => Promise<unknown>)[] = [];
      const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
      const until = async (test: () => unknown, ms = 5000) => { for (let t = 0; t < ms && !test(); t += 100) await wait(100); };

      async function add(id: string, owner: any = a1, changes: any = {}) {
        const data = foundry.utils.mergeObject(((await fromUuid(`${PACK}.${id}`)) ?? (await fromUuid(`${OVERLAYS}.${id}`)) as any).toObject(), changes);
        const [item] = await owner.createEmbeddedDocuments("Item", [data]);
        cleanup.push(async () => { if (owner.items.get(item.id)) await item.delete(); });
        return item;
      }
      async function create(owner: any, data: any) {
        const [item] = await owner.createEmbeddedDocuments("Item", [data]);
        cleanup.push(async () => { if (owner.items.get(item.id)) await item.delete(); });
        return item;
      }
      async function effectOn(bearer: any, data: any) {
        const [effect] = await bearer.createEmbeddedDocuments("ActiveEffect", [{ img: "icons/svg/aura.svg", ...data }]);
        cleanup.push(async () => { if (bearer.effects.get(effect.id)) await effect.delete(); });
        return effect;
      }
      async function set(document: any, changes: Record<string, unknown>) {
        const before: Record<string, unknown> = {};
        for (const key of Object.keys(changes)) before[key] = foundry.utils.getProperty(document._source, key) ?? null;
        await document.update(changes);
        cleanup.push(() => document.update(before));
      }
      /** An item's activity used on targets, nothing consumed but what entries spend */
      async function use(item: any, activityId?: string, targets: any[] = [orcToken], options: any = {}) {
        const fresh: any = await fromUuid(item.uuid);
        const activity = activityId ? fresh.system.activities.get(activityId) : fresh.system.activities.contents[0];
        return MQ().completeActivityUse(activity, {
          consume: { spellSlot: false, resources: false },
          midiOptions: { targetUuids: targets.map(t => t.document.uuid), workflowOptions: { ...workflowOptions, ...FAST, ...options } }
        }, { configure: false }, {});
      }
      const attack = () => {
        updateUserTargets([orcToken.id]);
        return completeItemUseNoFumble(a1.items.get(swordId), { midiOptions: { workflowOptions: { ...workflowOptions } } });
      };
      /** Orc2 hit by any attack: AC 0, and actor1 can't fumble (a natural 1 misses whatever the AC) */
      async function easyToHit() {
        await set(orc, { "system.attributes.ac.override": 0 });
        await set(a1, { "flags.midi-qol.noFumble.all": true });
      }
      async function failsSaves() {
        await set(orc, { "system.abilities.con.save.roll.max": 1, "system.abilities.wis.save.roll.max": 1, "system.abilities.dex.save.roll.max": 1, "system.abilities.str.save.roll.max": 1 });
      }
      async function restoreHp() {
        const hp = orc.system.attributes.hp.value;
        cleanup.push(() => orc.update({ "system.attributes.hp.value": hp }));
      }
      /** The roll of the latest damage message from entries' contributions */
      const entryDamageRoll = (): any => (game.messages!.contents.filter((m: any) => (m.getFlag("midi-qol", "damage") as any)?.role === "midi-qol.entries").at(-1) as any)?.rolls?.[0];
      const orcDamage = (workflow: any) => workflow.damageList?.find((d: any) => d.targetUuid === orcToken.document.uuid || d.actorUuid === orc.uuid);
      const saveRollOf = (workflow: any) => workflow.saveRoll?.(orcToken.document.uuid);

      /** A spell on actor1 with one activity */
      function spell(name: string, activity: any, system: any = {}) {
        const id = activity._id;
        return create(a1, { name, type: "spell", img: "icons/svg/fire.svg",
          system: foundry.utils.mergeObject({ level: 1, school: "evo", method: "spell", prepared: 1, sourceItem: "class:sorcerer", properties: ["vocal", "somatic"],
            range: { units: "ft", value: 60 }, duration: { units: "inst" }, activation: { type: "action" },
            activities: { [id]: foundry.utils.mergeObject({ _id: id, activation: { type: "action" }, range: { units: "ft", value: "60" }, duration: { units: "inst" },
              target: { affects: { type: "creature", count: "1" } }, consumption: { targets: [], spellSlot: true }, effects: [] }, activity) } }, system) });
      }
      const saveSpell = (id: string, ability = "dex", dc = 30, types = ["fire"], extra: any = {}) => ({ _id: id, type: "save",
        save: { ability: [ability], dc: { calculation: "", formula: String(dc) } },
        damage: { onSave: "half", parts: [{ number: 2, denomination: 6, types, custom: { enabled: false, formula: "" } }] }, ...extra });
      const attackSpell = (id: string, types = ["fire"]) => ({ _id: id, type: "attack", attack: { type: { value: "ranged", classification: "spell" } },
        damage: { parts: [{ number: 2, denomination: 6, types, custom: { enabled: false, formula: "" } }] } });
      const damageSpell = (id: string, types = ["fire"], number = 2) => ({ _id: id, type: "damage",
        damage: { parts: [{ number, denomination: 6, types, custom: { enabled: false, formula: "" } }] } });

      /** Answers the next entry offer dialog: ticks the option labelled `label` (none: declines); the labels shown */
      function answerOffer(label?: string): Promise<string[]> {
        return new Promise(resolve => {
          const id = Hooks.on("renderDialogV2", (app: any) => {
            const offers: HTMLElement | null = app.element?.querySelector(".midi-qol-entry-offers");
            if (!offers) return;
            Hooks.off("renderDialogV2", id);
            setTimeout(() => {
              const labels = Array.from(offers.querySelectorAll("label")).map((l: any) => l.textContent.trim());
              const box = label ? Array.from(offers.querySelectorAll("label")).find((l: any) => l.textContent.includes(label))?.querySelector("input") as HTMLInputElement | undefined : undefined;
              if (box) box.checked = true;
              (app.element.querySelector(`button[data-action="${label ? "use" : "none"}"]`) as HTMLButtonElement)?.click();
              resolve(labels);
            }, 200);
          });
          cleanup.push(async () => Hooks.off("renderDialogV2", id));
        });
      }
      /** Answers the next dice picker (the diceReroll service): ticks the dice `choose` returns, then Reroll; what it offered */
      function answerDice(choose: (values: string[], suggested: string[]) => string[]): Promise<{ values: string[], suggested: string[], groups: string[], max: number }> {
        return new Promise(resolve => {
          const id = Hooks.on("renderDialogV2", (app: any) => {
            const picker: HTMLElement | null = app.element?.querySelector(".midi-qol-dice-picker");
            if (!picker) return;
            Hooks.off("renderDialogV2", id);
            setTimeout(() => {
              const boxes = Array.from(picker.querySelectorAll<HTMLInputElement>("input[name=dice]"));
              const values = boxes.map(b => b.value), suggested = boxes.filter(b => b.checked).map(b => b.value);
              const groups = Array.from(picker.querySelectorAll(".midi-qol-dice-group")).map((g: any) => g.textContent.trim());
              const wanted = choose(values, suggested);
              for (const box of boxes) box.checked = wanted.includes(box.value);
              (app.element.querySelector('button[data-action="ok"]') as HTMLButtonElement)?.click();
              resolve({ values, suggested, groups, max: Number(picker.dataset.max) });
            }, 200);
          });
          cleanup.push(async () => Hooks.off("renderDialogV2", id));
        });
      }
      /**
       * Answers the next offer prompt with its option `label` ticked and that option's dice (promptControls, in its row)
       * set to what `choose` returns, then Use; what the row offered. `separate` counts dice dialogs of their own.
       */
      function answerOfferDice(label: string, choose: (values: string[], suggested: string[]) => string[]) {
        const separate = { count: 0 };
        const answered = new Promise<{ values: string[], suggested: string[], groups: string[], max: number, hidden: boolean, shown: boolean }>(resolve => {
          const id = Hooks.on("renderDialogV2", (app: any) => {
            const offers: HTMLElement | null = app.element?.querySelector(".midi-qol-entry-offers");
            if (!offers) {
              if (app.element?.querySelector(".midi-qol-dice-picker")) separate.count++;
              return;
            }
            setTimeout(() => {
              const row = Array.from(offers.querySelectorAll<HTMLLabelElement>(":scope > label, fieldset > label")).find(l => l.textContent?.includes(label));
              const box = row?.querySelector("input") as HTMLInputElement | undefined;
              const controls = Array.from(offers.querySelectorAll<HTMLElement>(".midi-qol-entry-offer-controls")).find(c => c.dataset.offer === box?.value);
              const hidden = !!controls?.hidden;
              if (box) { box.checked = true; box.dispatchEvent(new Event("change", { bubbles: true })); }
              const shown = !!controls && !controls.hidden;
              const picker = controls?.querySelector<HTMLElement>(".midi-qol-dice-picker");
              const boxes = Array.from(picker?.querySelectorAll<HTMLInputElement>("input[name=dice]") ?? []);
              const values = boxes.map(b => b.value), suggested = boxes.filter(b => b.checked).map(b => b.value);
              const groups = Array.from(picker?.querySelectorAll(".midi-qol-dice-group") ?? []).map((g: any) => g.textContent.trim());
              const wanted = choose(values, suggested);
              for (const b of boxes) b.checked = wanted.includes(b.value);
              (app.element.querySelector('button[data-action="use"]') as HTMLButtonElement)?.click();
              resolve({ values, suggested, groups, max: Number(picker?.dataset.max), hidden, shown });
            }, 200);
          });
          cleanup.push(async () => Hooks.off("renderDialogV2", id));
        });
        return { answered, separate };
      }
      /** Answers the next use-options prompt (entries offered as the use starts): ticks the option labelled `label`; the labels shown */
      function answerCasting(label: string): Promise<string[]> {
        return new Promise(resolve => {
          const id = Hooks.on("renderDialogV2", (app: any) => {
            const element: HTMLElement | undefined = app.element;
            if (!element?.querySelector(".midi-qol-use-options")) return;
            Hooks.off("renderDialogV2", id);
            setTimeout(() => {
              const rows = Array.from(element.querySelectorAll(".midi-qol-use-options label"));
              const box = label ? rows.find((l: any) => l.textContent.includes(label))?.querySelector("input") as HTMLInputElement | undefined : undefined;
              if (box) { box.checked = true; box.dispatchEvent(new Event("change", { bubbles: true })); }
              (element.querySelector(`button[data-action="${box ? "use" : "none"}"]`) as HTMLButtonElement)?.click();
              resolve(rows.map((l: any) => l.textContent.trim()));
            }, 200);
          });
          cleanup.push(async () => Hooks.off("renderDialogV2", id));
        });
      }
      /** Answers the next choices dialog with `fill` */
      function answerChoice(fill: (element: HTMLElement) => void) {
        const id = Hooks.on("renderDialogV2", (app: any) => {
          const element: HTMLElement = app.element;
          if (!element?.querySelector('[name^="choice-0"]')) return;
          Hooks.off("renderDialogV2", id);
          setTimeout(() => { fill(element); (element.querySelector('button[data-action="ok"]') as HTMLButtonElement)?.click(); }, 200);
        });
        cleanup.push(async () => Hooks.off("renderDialogV2", id));
      }
      function gmReactions() {
        const settings: any = MQ().configSettings();
        const saved = { gmDoReactions: settings.gmDoReactions, reactionTimeout: settings.reactionTimeout };
        Object.assign(settings, { gmDoReactions: "all", reactionTimeout: 30 });
        cleanup.push(async () => { Object.assign(settings, saved); });
        cleanup.push(() => MQ().removeReactionUsed(orc, true));
      }
      function answerReaction(label: string): Promise<string[]> {
        return new Promise(resolve => {
          const id = Hooks.on("renderReactionDialog" as any, (app: any) => {
            Hooks.off("renderReactionDialog" as any, id);
            setTimeout(() => {
              const labels = promptChoices(app);
              bonusOption(app, label)?.choose();
              resolve(labels);
            }, 200);
          });
          cleanup.push(async () => Hooks.off("renderReactionDialog" as any, id));
        });
      }
      /** Every bonus offered is taken (the prompt's ask contract) */
      function takeAllBonuses() {
        MQ().services.wrap("bonusPrompt", "midi-qol-tests.148", () => ({ ask: async (request: any) => request.candidates.map((c: any) => c.id) }));
        cleanup.push(async () => MQ().services.unwrap("bonusPrompt", "midi-qol-tests.148"));
      }
      /** The AC the hit check used */
      async function acOf(attacking: Promise<any>): Promise<number | undefined> {
        let ac: number | undefined;
        const id = Hooks.on("midi-qol.premades.checkHitTarget", (check: any) => { ac ??= check.targetAC; });
        try { await attacking; } finally { Hooks.off("midi-qol.premades.checkHitTarget", id); }
        return ac;
      }
      /** Font of Magic (the options' cost is paid from it by identifier), then the option */
      async function sorcerer(optionId: string) {
        const font = await create(a1, { name: "Font of Magic", type: "feat", img: "icons/svg/aura.svg", system: { identifier: "font-of-magic", uses: { max: "10", spent: 0, recovery: [] } } });
        const option = await add(optionId);
        return { font, option, spent: () => a1.items.get(font.id).system.uses.spent };
      }
      const optionCost = (option: any) => Number(option.getFlag("midi-qol", "entries")?.[0]?.cost?.amount ?? 1);

      describe("148. Entry Sample Items Tests", function () {
        before(async function () {
          this.timeout(30000);
          await resetActors();
          a1 = getActor(actor1Name);
          a1Token = getToken(actor1Name);
          orcToken = getToken(target2Name);
          orc = orcToken.actor;
          // The batch's own Longsword (dnd5e's 2024 one): never the world's, whose rules and damage parts anyone may have changed
          const source = (await fromUuid("Compendium.dnd5e.equipment24.Item.phbwepLongsword0") as any).toObject();
          const [sword] = await a1.createEmbeddedDocuments("Item", [{ ...source, name: "148 Longsword", system: { ...source.system, equipped: true, proficient: 1 } }]);
          swordId = sword.id;
        });
        afterEach(async function () {
          dropOrphanTokens();
          this.timeout(30000);
          for (const undo of cleanup.splice(0).reverse()) { try { await undo(); } catch (err) { console.error("148 cleanup", err); } }
          updateUserTargets([]);
        });
        after(async function () {
          this.timeout(30000);
          if (a1.items.get(swordId)) await a1.deleteEmbeddedDocuments("Item", [swordId]);
          await resetActors();
        });

        it("148.1 Magic Missile: three darts at Orc2 deal the roll three times", async function () {
          await testMessage("148.1", "Magic Missile darts");
          this.timeout(30000);
          await restoreHp();
          const mm = await add("mqeMagicMissile0");
          const workflow = await use(mm, undefined, [orcToken], { choices: { darts: { [orcToken.document.uuid]: 3 } } });
          const rolled = workflow.damageRolls.reduce((n: number, r: any) => n + r.total, 0);
          assert.equal(orcDamage(workflow)?.totalDamage, rolled * 3, `rolled ${rolled}`);
        });

        it("148.2 Hex: actor1's hits on the hexed Orc2 deal 1d6 necrotic; the curse ends at 0 HP", async function () {
          await testMessage("148.2", "Hex");
          this.timeout(45000);
          await easyToHit();
          await restoreHp();
          const hex = await add("mqeHex0000000000");
          await use(hex, "Btl8HmGdooXEh2gP", [orcToken], { choices: { ability: "ljMTBKPVmEnLPX1b" } });
          await until(() => orc.effects.some((e: any) => e.name.startsWith("Hexed")));
          const hexed = orc.effects.filter((e: any) => e.name.startsWith("Hexed"));
          cleanup.push(async () => { for (const e of orc.effects.filter((e: any) => e.name.startsWith("Hexed"))) await e.delete(); });
          cleanup.push(async () => { const c = a1.effects.find((e: any) => e.statuses.has("concentrating")); if (c) await c.delete(); });
          assert.deepEqual(hexed.map((e: any) => e.name), ["Hexed Strength"], "the chosen ability");
          // Damage for one target is a targeted bonus: in that target's damage, credited to Hex
          const workflow = await attack();
          const entry = orcDamage(workflow);
          assert.isTrue((entry?.calculatedDamages ?? []).some((d: any) => d.type === "necrotic" && (d.allActives ?? []).includes("Hex")), "Orc2 takes the Hex damage");
          await orc.update({ "system.attributes.hp.value": 0 });
          await until(() => !orc.effects.some((e: any) => e.name.startsWith("Hexed")));
          assert.notOk(orc.effects.some((e: any) => e.name.startsWith("Hexed")), "the curse ended at 0 HP");
        });

        it("148.32 Hex on a critical hit: its die is doubled with the attack's", async function () {
          await testMessage("148.32", "Hex critical");
          this.timeout(45000);
          await easyToHit();
          await restoreHp();
          const hex = await add("mqeHex0000000000");
          await use(hex, "Btl8HmGdooXEh2gP", [orcToken], { choices: { ability: "ljMTBKPVmEnLPX1b" } });
          await until(() => orc.effects.some((e: any) => e.name.startsWith("Hexed")));
          cleanup.push(async () => { for (const e of orc.effects.filter((e: any) => e.name.startsWith("Hexed"))) await e.delete(); });
          cleanup.push(async () => { const c = a1.effects.find((e: any) => e.statuses.has("concentrating")); if (c) await c.delete(); });
          await create(a1, { name: "Hex Crit Feat", type: "feat", img: "icons/svg/aura.svg",
            flags: { "midi-qol": { entries: [{ id: "crit", on: "use.attack", who: { is: "self" }, do: [{ type: "modifier", mode: "critical", rolls: "attack" }] }] } } });
          const workflow = await attack();
          assert.ok(workflow.isCritical, "a critical hit");
          // Its own damage message (the entries' contributions), critical as the weapon's damage is
          const roll = entryDamageRoll();
          assert.ok(roll?.options?.isCritical, `rolled as a critical: ${roll?.formula}`);
          // Whatever the critical rules make of it (extra dice, a maximum, a flat bonus), it is no longer a plain 1d6
          assert.notEqual(roll.formula.replace(/\s|\[[^\]]*\]/g, ""), "1d6", `changed by the critical rules: ${roll.formula}`);
        });

        it("148.33 an entry's damage with critical: false is not critical on a critical hit", async function () {
          await testMessage("148.33", "critical false");
          this.timeout(30000);
          await easyToHit();
          await restoreHp();
          await create(a1, { name: "No Crit Damage Feat", type: "feat", img: "icons/svg/aura.svg", flags: { "midi-qol": { entries: [
            { id: "crit", on: "use.attack", who: { is: "self" }, do: [{ type: "modifier", mode: "critical", rolls: "attack" }] },
            { id: "flat", on: "use.hit", who: { is: "self" }, do: [{ type: "damage", formula: "1d6", damageType: "fire", critical: false, label: "Never Critical" }] }] } } });
          const workflow = await attack();
          assert.ok(workflow.isCritical, "a critical hit");
          const roll = entryDamageRoll();
          assert.notOk(roll?.options?.isCritical, `not critical: ${roll?.formula}`);
          assert.equal(roll.dice[0].number, 1, roll.formula);
        });

        it("148.3 Wild Magic Surge: offered after a sorcerer spell cast with a slot", async function () {
          await testMessage("148.3", "Wild Magic Surge");
          this.timeout(30000);
          await add("mqeWildMagicSurg");
          const bolt = await spell("Surge Bolt", damageSpell("surgeBolt0000000"));
          const offered = answerOffer();
          await use(bolt);
          assert.include((await offered).join(), "Wild Magic Surge", "the d20 is offered");
        });

        it("148.4 Quickened Spell: an action spell is cast as a bonus action for 2 Sorcery Points", async function () {
          await testMessage("148.4", "Quickened Spell");
          this.timeout(30000);
          const { option, spent } = await sorcerer("mqeQuickenedSpel");
          const bolt = await spell("Quick Bolt", damageSpell("quickBolt0000000"));
          const offered = answerCasting("Quickened Spell");
          const workflow = await use(bolt);
          await offered;
          assert.equal(workflow.activity.activation.type, "bonus", "a bonus action");
          assert.equal(spent(), optionCost(option), "Sorcery Points spent");
        });

        it("148.5 Twinned Spell: the spell is cast one level higher", async function () {
          await testMessage("148.5", "Twinned Spell");
          this.timeout(30000);
          await sorcerer("mqeTwinnedSpell0");
          // Twinned is for a spell whose target count rises with the level cast
          const bolt = await spell("Twin Bolt", damageSpell("twinBolt00000000"), { level: 1, target: { affects: { type: "creature", count: "@item.level" } } });
          const offered = answerCasting("Twinned Spell");
          const workflow = await use(bolt);
          await offered;
          assert.equal(workflow.spellLevel, 2, "cast at level 2");
        });

        it("148.6 Subtle Spell: no verbal or somatic components", async function () {
          await testMessage("148.6", "Subtle Spell");
          this.timeout(30000);
          await sorcerer("mqeSubtleSpell00");
          const bolt = await spell("Subtle Bolt", damageSpell("subtleBolt000000"));
          const offered = answerCasting("Subtle Spell");
          const workflow = await use(bolt);
          await offered;
          const properties = [...workflow.item.system.properties];
          assert.notInclude(properties, "vocal");
          assert.notInclude(properties, "somatic");
        });

        it("148.7 Distant Spell: 60 ft becomes 120 ft", async function () {
          await testMessage("148.7", "Distant Spell");
          this.timeout(30000);
          await sorcerer("mqeDistantSpell0");
          const bolt = await spell("Far Bolt", damageSpell("farBolt000000000"));
          const offered = answerCasting("Distant Spell");
          const workflow = await use(bolt);
          await offered;
          assert.equal(Number(workflow.activity.range.value), 120);
        });

        it("148.8 Extended Spell: a 1 minute duration becomes 2", async function () {
          await testMessage("148.8", "Extended Spell");
          this.timeout(30000);
          await sorcerer("mqeExtendedSpell");
          const bolt = await spell("Long Bolt", damageSpell("longBolt00000000", ["fire"]), {});
          await bolt.update({ "system.duration": { units: "minute", value: "1" } });
          const offered = answerCasting("Extended Spell");
          const workflow = await use(bolt);
          await offered;
          assert.equal(Number(workflow.activity.duration.value), 2);
        });

        it("148.9 Careful Spell: the protected Orc2 succeeds on its save", async function () {
          await testMessage("148.9", "Careful Spell");
          this.timeout(40000);
          await restoreHp();
          await sorcerer("mqeCarefulSpell0");
          const blast = await spell("Careful Blast", saveSpell("carefulBlast0000"));
          const offered = answerCasting("Careful Spell");
          answerChoice(element => { (element.querySelector('input[name="choice-0-0"]') as HTMLInputElement).checked = true; });
          const workflow = await use(blast);
          await offered;
          assert.isTrue(workflow.saves.has(orcToken.document), "Orc2 saved against DC 30");
          assert.equal(orcDamage(workflow)?.totalDamage ?? 0, 0, "and takes no damage from a half-on-save spell");
        });

        it("148.34 Ensnaring Strike: a Large Orc2 has advantage on the save, a Medium one doesn't", async function () {
          await testMessage("148.34", "Ensnaring Strike size advantage");
          this.timeout(60000);
          await restoreHp();
          const strike = await add("mqeEnsnaringStri");
          cleanup.push(async () => { for (const e of orc.effects.filter((e: any) => e.name === "Ensnared")) await e.delete(); });
          cleanup.push(async () => { const c = a1.effects.find((e: any) => e.statuses.has("concentrating")); if (c) await c.delete(); });
          const medium = await use(strike, "dnd5eactivity000");
          assert.isFalse(!!saveRollOf(medium)?.hasAdvantage, "Medium: no advantage");
          for (const e of orc.effects.filter((e: any) => e.name === "Ensnared")) await e.delete();
          await set(orc, { "system.traits.size": "lg" });
          const large = await use(strike, "dnd5eactivity000");
          assert.isTrue(!!saveRollOf(large)?.hasAdvantage, "Large: advantage");
        });

        it("148.10 Heightened Spell: Orc2's save has disadvantage", async function () {
          await testMessage("148.10", "Heightened Spell");
          this.timeout(40000);
          await restoreHp();
          await sorcerer("mqeHeightenedSpe");
          const blast = await spell("Heightened Blast", saveSpell("heightBlast00000"));
          const offered = answerCasting("Heightened Spell");
          answerChoice(element => { (element.querySelector('input[name="choice-0-0"]') as HTMLInputElement).checked = true; });
          const workflow = await use(blast);
          await offered;
          assert.isTrue(!!saveRollOf(workflow)?.hasDisadvantage, "disadvantage");
        });

        it("148.11 Transmuted Spell: fire damage becomes cold", async function () {
          await testMessage("148.11", "Transmuted Spell");
          this.timeout(40000);
          await restoreHp();
          await sorcerer("mqeTransmutedSpe");
          const bolt = await spell("Transmuted Bolt", damageSpell("transBolt0000000", ["fire"]));
          const offered = answerCasting("Transmuted Spell");
          answerChoice(element => { (element.querySelector('select[name="choice-0"]') as HTMLSelectElement).value = "cold"; });
          const workflow = await use(bolt);
          await offered;
          assert.equal(workflow.damageRolls[0].options.type, "cold");
        });

        it("148.12 Empowered Spell: the caster ticks it and picks the dice to reroll in its row (the low ones suggested), at most the Charisma modifier, one dialog", async function () {
          await testMessage("148.12", "Empowered Spell");
          this.timeout(40000);
          await restoreHp();
          await sorcerer("mqeEmpoweredSpel");
          const bolt = await spell("Empowered Bolt", damageSpell("empBolt000000000", ["fire"], 6));
          // Whatever it rolled: the last die, which the suggestion (lowest first) needn't include
          const { answered, separate } = answerOfferDice("Empowered Spell", values => [values.at(-1)!]);
          const workflow = await use(bolt);
          const dice = await answered;
          // The only offer comes ticked (dd00249f), its dice already showing
          assert.isTrue(dice.shown, "the dice show in Empowered Spell's row, ticked");
          assert.equal(separate.count, 0, "no dice dialog of its own");
          assert.equal(dice.values.length, 6, "each of the six dice offered");
          assert.equal(dice.max, Math.max(1, a1.system.abilities.cha.mod), "up to the Charisma modifier");
          const results: any[] = workflow.damageRolls[0].dice[0].results;
          const rerolled = results.filter(r => r.rerolled);
          assert.equal(rerolled.length, 1, "only the picked die");
          assert.equal(results.indexOf(rerolled[0]), 5, "the one picked (the sixth)");
          assert.equal(results.filter(r => r.active).length, 6, "six dice count");
        });

        it("148.37 Empowered Spell on a spell with two damage types: the dice of both rolls offered, grouped; the picked die of each rerolled", async function () {
          await testMessage("148.37", "Empowered Spell, two damage rolls");
          this.timeout(40000);
          await restoreHp();
          await set(a1, { "system.abilities.cha.value": 16 });
          await sorcerer("mqeEmpoweredSpel");
          const storm = await spell("Empowered Storm", { _id: "empStorm00000000", type: "damage", damage: { parts: [
            { number: 2, denomination: 6, types: ["fire"], custom: { enabled: false, formula: "" } },
            { number: 2, denomination: 8, types: ["cold"], custom: { enabled: false, formula: "" } }] } });
          // The first die of each roll ("roll-die-result")
          const { answered, separate } = answerOfferDice("Empowered Spell", values => values.filter(v => v.endsWith("-0-0")));
          const workflow = await use(storm);
          const dice = await answered;
          assert.equal(separate.count, 0, "no dice dialog of its own");
          assert.equal(dice.values.length, 4, `both rolls' dice: ${dice.values.join()}`);
          assert.equal(dice.groups.length, 2, `a heading per damage type: ${dice.groups.join()}`);
          assert.lengthOf(workflow.damageRolls, 2, "two damage rolls");
          for (const roll of workflow.damageRolls) {
            const results: any[] = roll.dice[0].results;
            assert.equal(results.filter(r => r.rerolled).length, 1, `one die rerolled in ${roll.formula}`);
            assert.isTrue(results[0].rerolled, "the first, as picked");
          }
        });

        it("148.13 Seeking Spell: a missed spell attack is rerolled", async function () {
          await testMessage("148.13", "Seeking Spell");
          this.timeout(40000);
          await set(orc, { "system.attributes.ac.override": 99 });
          const { option, spent } = await sorcerer("mqeSeekingSpell0");
          const bolt = await spell("Seeking Bolt", attackSpell("seekBolt00000000"));
          const offered = answerOffer("Seeking Spell");
          const workflow = await use(bolt);
          if (workflow.hitTargets.size) this.skip();
          await offered;
          assert.equal(spent(), optionCost(option), "the reroll was taken (its points spent)");
        });

        it("148.14 Empowered Evocation: the Intelligence modifier joins a wizard evocation's damage", async function () {
          await testMessage("148.14", "Empowered Evocation");
          this.timeout(30000);
          await restoreHp();
          await add("mqeEmpoweredEvoc");
          const bolt = await spell("Evoker Bolt", damageSpell("evokerBolt000000"), { sourceItem: "class:wizard", school: "evo" });
          const workflow = await use(bolt);
          const flavours = workflow.damageRolls.flatMap((r: any) => r.terms.map((t: any) => t.flavor));
          assert.include(flavours, "Empowered Evocation", workflow.damageRolls.map((r: any) => r.formula).join(" | "));
        });

        it("148.15 Boulder: a Medium Orc2 is knocked prone, a Huge one isn't", async function () {
          await testMessage("148.15", "Boulder");
          this.timeout(45000);
          await easyToHit();
          await restoreHp();
          await set(a1, { "flags.midi-qol.noFumble.all": true });
          const boulder = await add("mqeBoulder000000");
          cleanup.push(async () => { const ids = orc.effects.filter((e: any) => e.statuses.has("prone")).map((e: any) => e.id); if (ids.length) await orc.deleteEmbeddedDocuments("ActiveEffect", ids); });
          // A prone effect this use applied (each applied effect records its use's card)
          const proneFrom = (workflow: any) => orc.effects.some((e: any) => e.statuses.has("prone") && foundry.utils.getProperty(e, "system.origin.message") === workflow.itemCardUuid);
          const medium = await use(boulder);
          await until(() => proneFrom(medium));
          assert.isTrue(proneFrom(medium), "a Medium target is knocked prone");
          await set(orc, { "system.traits.size": "huge" });
          const huge = await use(boulder);
          assert.isTrue(huge.hitTargets.size > 0, "the boulder hit");
          await wait(1000);
          assert.isFalse(proneFrom(huge), "a Huge target is not");
        });

        it("148.16 Petrifying Bite: restrained, then petrified by the second save at its turn end", async function () {
          await testMessage("148.16", "Petrifying Bite");
          this.timeout(60000);
          await easyToHit();
          await failsSaves();
          await restoreHp();
          const bite = await add("mqePetrifyingBit");
          // One may take the other with it (its dependents): each deleted only while it is still there
          cleanup.push(async () => { for (const e of orc.effects.filter((e: any) => ["Restrained", "Petrified"].includes(e.name))) if (orc.effects.has(e.id)) await e.delete(); });
          await use(bite, "ShppIfYgKgtWRJwX");
          await until(() => orc.effects.some((e: any) => e.name === "Restrained"));
          assert.ok(orc.effects.some((e: any) => e.name === "Restrained"), "restrained after the first save");
          await MQ().entries.run("turnEnd", { actor: orc });
          await until(() => orc.effects.some((e: any) => e.name === "Petrified"), 10000);
          assert.ok(orc.effects.some((e: any) => e.name === "Petrified"), "petrified after the second");
          assert.notOk(orc.effects.some((e: any) => e.name === "Restrained"), "the first stage ended");
        });

        it("148.17 Ensnaring Strike: vines damage at turn start; Athletics as an action frees Orc2", async function () {
          await testMessage("148.17", "Ensnaring Strike");
          this.timeout(60000);
          await failsSaves();
          await restoreHp();
          const strike = await add("mqeEnsnaringStri");
          cleanup.push(async () => { const c = a1.effects.find((e: any) => e.statuses.has("concentrating")); if (c) await c.delete(); });
          await use(strike, "dnd5eactivity000");
          await until(() => orc.effects.some((e: any) => e.name === "Ensnared"));
          const ensnared = orc.effects.find((e: any) => e.name === "Ensnared");
          assert.ok(ensnared, "ensnared");
          cleanup.push(async () => { if (orc.effects.get(ensnared.id)) await ensnared.delete(); });
          const hp = orc.system.attributes.hp.value;
          await MQ().entries.run("turnStart", { actor: orc });
          await until(() => orc.system.attributes.hp.value < hp, 10000);
          assert.isBelow(orc.system.attributes.hp.value, hp, "the vines' damage");
          await set(orc, { "system.skills.ath.roll.min": 30 });
          assert.isTrue(await MQ().entries.takeAction(ensnared, "free", orc), "taken");
          await until(() => !orc.effects.get(ensnared.id));
          assert.notOk(orc.effects.get(ensnared.id), "freed");
        });

        it("148.18 Lucky: a Luck Point gives advantage on actor1's save", async function () {
          await testMessage("148.18", "Lucky advantage");
          this.timeout(30000);
          const lucky = await add("mqeLucky20240000");
          takeAllBonuses();
          const rolls = await a1.rollSavingThrow({ ability: "dex" }, { configure: false }, { create: false });
          const roll = Array.isArray(rolls) ? rolls[0] : rolls;
          assert.equal(roll.dice[0].results.filter((r: any) => !r.rerolled).length, 2, JSON.stringify(roll.dice[0].results));
          assert.equal(a1.items.get(lucky.id).system.uses.spent, 1, "a Luck Point spent");
        });

        it("148.42 Lucky: its rule naming the activity by identifier spends a Luck Point the same", async function () {
          await testMessage("148.42", "Lucky advantage, activity by identifier");
          this.timeout(30000);
          const lucky = await add("mqeLucky20240000");
          const entries = foundry.utils.deepClone(lucky.getFlag("midi-qol", "entries"));
          const rule = entries.find((e: any) => e.activity === "luckyAdvantage00");
          assert.equal(lucky.system.activities.get("luckyAdvantage00").identifier, "advantage");
          rule.activity = "advantage";
          await lucky.setFlag("midi-qol", "entries", entries);
          takeAllBonuses();
          const rolls = await a1.rollSavingThrow({ ability: "dex" }, { configure: false }, { create: false });
          const roll = Array.isArray(rolls) ? rolls[0] : rolls;
          assert.equal(roll.dice[0].results.filter((r: any) => !r.rerolled).length, 2, JSON.stringify(roll.dice[0].results));
          assert.equal(a1.items.get(lucky.id).system.uses.spent, 1, "a Luck Point spent");
        });

        it("148.19 Lucky: Orc2 gives actor1's attack disadvantage", async function () {
          await testMessage("148.19", "Lucky disadvantage");
          this.timeout(40000);
          gmReactions();
          await add("mqeLucky20240000", orc);
          const answered = answerReaction("Disadvantage");
          const workflow = await attack();
          assert.include((await answered).join(), "Disadvantage", "offered when attacked");
          assert.include(workflow.attackRoll.terms[0].modifiers, "kl", workflow.attackRoll.formula);
        });

        it("148.20 Emboldening Bond: bonding again ends the earlier bond", async function () {
          await testMessage("148.20", "Emboldening Bond");
          this.timeout(40000);
          const bond = await add("mqeEmboldeningBo");
          const a2Token = getToken(actor2Name);
          const bonded = () => [a1, a2Token.actor].flatMap((a: any) => a.effects.filter((e: any) => e.name === "Bonded"));
          cleanup.push(async () => { for (const e of bonded()) await e.delete(); });
          await use(bond, undefined, [a1Token, a2Token]);
          await until(() => bonded().length === 2);
          const first = bonded().map((e: any) => e.id);
          assert.lengthOf(first, 2, "two bonded");
          await use(bond, undefined, [a1Token, a2Token]);
          await until(() => bonded().length === 2 && bonded().every((e: any) => !first.includes(e.id)));
          assert.lengthOf(bonded(), 2, "still two bonded");
          assert.isTrue(bonded().every((e: any) => !first.includes(e.id)), "the earlier bonds ended");
        });

        it("148.21 Song of Defense: a reaction during Bladesong takes 5 off the damage", async function () {
          await testMessage("148.21", "Song of Defense");
          this.timeout(45000);
          gmReactions();
          await easyToHit();
          await restoreHp();
          await set(orc, { "system.spells.spell1.override": 2, "system.spells.spell1.value": 2 });
          await add("mqeSongOfDefense", orc);
          // Bladesong's effect, from a Bladesong item (the rule asks for an effect from the item with that identifier)
          const [bladesong] = await orc.createEmbeddedDocuments("Item", [{ name: "Bladesong", type: "feat", system: { identifier: "bladesong" },
            effects: [{ name: "Bladesong", img: "icons/svg/aura.svg", transfer: true }] }]);
          cleanup.push(async () => { if (orc.items.get(bladesong.id)) await bladesong.delete(); });
          const answered = answerReaction("Song of Defense");
          const workflow = await attack();
          assert.include((await answered).join(), "Song of Defense", "offered");
          // totalDamage is after the reduction: compared with the rolled damage
          const entry = orcDamage(workflow);
          assert.closeTo(entry.totalDamage, Math.max(0, workflow.damageTotal - 5), 0.01, JSON.stringify({ rolled: workflow.damageTotal, total: entry.totalDamage }));
        });

        it("148.22 Black Absorbing Tattoo: necrotic damage absorbed and half regained", async function () {
          await testMessage("148.22", "Black Absorbing Tattoo");
          this.timeout(45000);
          gmReactions();
          await add("mqeBlackAbsorbTa", orc);
          const max = orc.system.attributes.hp.max;
          await set(orc, { "system.attributes.hp.value": Math.max(1, max - 10) });
          const before = orc.system.attributes.hp.value;
          const blast = await spell("Necrotic Bolt", damageSpell("necroBolt0000000", ["necrotic"]));
          const answered = answerReaction("Absorb");
          await use(blast);
          assert.include((await answered).join(), "Absorb", "offered");
          await wait(500);
          assert.isAtLeast(orc.system.attributes.hp.value, before, `no hit points lost (${before} → ${orc.system.attributes.hp.value})`);
        });

        it("148.23 Twilight Shroud: a Shrouded Orc2 has +2 AC", async function () {
          await testMessage("148.23", "Twilight Shroud");
          this.timeout(45000);
          const plain: any = await acOf(attack());
          const shroud = await add("mqeTwilightShrou", orc);
          const data = shroud.effects.contents[0].toObject();
          await effectOn(orc, { ...data, _id: undefined, transfer: false, origin: shroud.uuid });
          const shrouded: any = await acOf(attack());
          assert.equal(shrouded - plain, 2, `AC ${plain} → ${shrouded}`);
        });

        it("148.24 Psychic Defenses: advantage on the save against a frightening use", async function () {
          await testMessage("148.24", "Psychic Defenses");
          this.timeout(40000);
          await add("mqePsychicDefens", orc);
          const scare = await spell("Scare", saveSpell("scareSave0000000", "wis", 10, ["psychic"], { effects: [{ _id: "scareEffect00000" }] }));
          await scare.createEmbeddedDocuments("ActiveEffect", [{ _id: "scareEffect00000", name: "Scared", img: "icons/svg/terror.svg", statuses: ["frightened"], transfer: false }], { keepId: true });
          cleanup.push(async () => { for (const e of orc.effects.filter((e: any) => e.name === "Scared")) await e.delete(); });
          const workflow = await use(scare);
          assert.isTrue(!!saveRollOf(workflow)?.hasAdvantage, "advantage");
        });

        it("148.25 Inspiring Help: +1d6 damage on the helped attack's hit, then spent", async function () {
          await testMessage("148.25", "Inspiring Help");
          this.timeout(40000);
          await easyToHit();
          await restoreHp();
          const help = await add("mqeInspiringHelp");
          const data = help.effects.contents[0].toObject();
          const helped = await effectOn(a1, { ...data, _id: undefined, transfer: false, origin: help.uuid });
          const offered = answerOffer("Inspiring Help (+1d6 damage)");
          const workflow = await attack();
          await offered;
          const bonus = [...(workflow.damageRolls ?? []), ...(workflow.bonusDamageRolls ?? [])].some((r: any) => r.formula.includes("d6"));
          assert.isTrue(bonus, JSON.stringify([...(workflow.damageRolls ?? []), ...(workflow.bonusDamageRolls ?? [])].map((r: any) => r.formula)));
          await until(() => !a1.effects.get(helped.id));
          assert.notOk(a1.effects.get(helped.id), "the help is spent");
        });

        it("148.26 Phantasmal Creatures: Summon Beast cast as an illusion", async function () {
          await testMessage("148.26", "Phantasmal Creatures");
          this.timeout(30000);
          await add("mqePhantasmalCre");
          const summon = await spell("Summon Beast", damageSpell("summonBeast00000"), { identifier: "summon-beast", school: "con", sourceItem: "class:wizard" });
          const offered = answerOffer("Cast as an illusion");
          const workflow = await use(summon);
          await offered;
          assert.equal(workflow.item.system.school, "ill");
        });

        it("148.27 Necklace of Adaptation: advantage on the save against a poisoning use", async function () {
          await testMessage("148.27", "Necklace of Adaptation");
          this.timeout(40000);
          await add("mqeNecklaceAdapt", orc, { system: { equipped: true, attuned: true } });
          const venom = await spell("Venom", saveSpell("venomSave0000000", "con", 10, ["poison"], { effects: [{ _id: "venomEffect00000" }] }));
          await venom.createEmbeddedDocuments("ActiveEffect", [{ _id: "venomEffect00000", name: "Envenomed", img: "icons/svg/poison.svg", statuses: ["poisoned"], transfer: false }], { keepId: true });
          cleanup.push(async () => { for (const e of orc.effects.filter((e: any) => e.name === "Envenomed")) await e.delete(); });
          const workflow = await use(venom);
          assert.isTrue(!!saveRollOf(workflow)?.hasAdvantage, "advantage");
        });

        it("148.28 Gloves of Missile Snaring: a ranged weapon's damage is reduced by the reaction", async function () {
          await testMessage("148.28", "Gloves of Missile Snaring");
          this.timeout(45000);
          gmReactions();
          await easyToHit();
          await restoreHp();
          await add("mqeGlovesMissile", orc, { system: { equipped: true, attuned: true } });
          const bow = await create(a1, { name: "Snare Test Bow", type: "weapon", img: "icons/weapons/bows/shortbow-recurve.webp",
            system: { type: { value: "simpleR", baseItem: "shortbow" }, equipped: true, proficient: 1, range: { value: 80, long: 320, units: "ft" },
              damage: { base: { number: 1, denomination: 6, types: ["piercing"] } },
              activities: { snareBowAttack00: { _id: "snareBowAttack00", type: "attack", activation: { type: "action" }, attack: { type: { value: "ranged", classification: "weapon" } },
                damage: { includeBase: true, parts: [] }, target: { affects: { type: "creature", count: "1" } }, range: { units: "ft", value: "80" } } } } });
          const answered = answerReaction("Snare Missile");
          const workflow = await use(bow);
          assert.include((await answered).join(), "Snare Missile", "offered");
          const entry = orcDamage(workflow);
          assert.isBelow(entry.totalDamage, workflow.damageTotal, JSON.stringify({ rolled: workflow.damageTotal, total: entry.totalDamage }));
        });

        it("148.29 Shining Smite: attacks against the Shining Orc2 have advantage", async function () {
          await testMessage("148.29", "Shining Smite");
          this.timeout(30000);
          const smite = await add("mqeShiningSmite0");
          const data = smite.effects.contents[0].toObject();
          await effectOn(orc, { ...data, _id: undefined, transfer: false, origin: smite.uuid });
          const workflow = await attack();
          assert.isTrue(!!workflow.attackRoll?.hasAdvantage, "advantage");
        });

        it("148.30 Menacing Attack: the superiority die joins the hit's damage and Orc2 is frightened", async function () {
          await testMessage("148.30", "Menacing Attack");
          this.timeout(45000);
          await easyToHit();
          await failsSaves();
          await restoreHp();
          const menace = await add("mqeMenacingAttac");
          cleanup.push(async () => { for (const e of orc.effects.filter((e: any) => e.name === "Menaced")) await e.delete(); });
          const offered = answerOffer("Menacing Attack");
          const workflow = await attack();
          await offered;
          const psychic = [...(workflow.damageRolls ?? []), ...(workflow.bonusDamageRolls ?? [])].find((r: any) => r.options?.type === "psychic");
          assert.ok(psychic, JSON.stringify([...(workflow.damageRolls ?? []), ...(workflow.bonusDamageRolls ?? [])].map((r: any) => [r.formula, r.options?.type])));
          await until(() => orc.statuses.has("frightened"), 8000);
          assert.isTrue(orc.statuses.has("frightened"), "frightened");
          assert.equal(a1.items.get(menace.id).system.uses.spent, 1, "a superiority die spent");
        });

        it("148.31 Sacred Flame: Orc2's half cover doesn't help its save", async function () {
          await testMessage("148.31", "Sacred Flame");
          this.timeout(45000);
          await restoreHp();
          await set(orc, { "system.abilities.dex.save.roll.min": 10, "system.abilities.dex.save.roll.max": 10 });
          const shroud = await add("mqeTwilightShrou", orc);
          const data = shroud.effects.contents[0].toObject();
          await effectOn(orc, { ...data, _id: undefined, transfer: false, origin: shroud.uuid });
          const plain = await spell("Plain Flame", saveSpell("plainFlame000000", "dex", 30, ["radiant"]));
          const covered = saveRollOf(await use(plain))?.total;
          const sacred = await add("mqeSacredFlame00");
          const ignored = saveRollOf(await use(sacred))?.total;
          assert.equal(covered - ignored, 2, `save ${covered} with cover, ${ignored} with Sacred Flame`);
        });

        /** One of dnd5e's own 2024 SRD spells, as shipped, cast by actor1 with no targets given */
        async function castSrd(name: string) {
          const pack = game.packs!.get("dnd5e.spells24") as any;
          const data = (await pack.getDocument(pack.index.find((i: any) => i.name === name)._id)).toObject();
          const item = await create(a1, data);
          cleanup.push(async () => {
            const ids = a1.effects.filter((e: any) => e.origin?.startsWith(item.uuid)).map((e: any) => e.id);
            if (ids.length) await a1.deleteEmbeddedDocuments("ActiveEffect", ids);
          });
          updateUserTargets([]);
          const fresh: any = await fromUuid(item.uuid);
          const workflow = await MQ().completeActivityUse(fresh.system.activities.contents[0], {
            consume: { spellSlot: false, resources: false }, midiOptions: { workflowOptions: { ...workflowOptions, ...FAST } }
          }, { configure: false }, {});
          await wait(500);
          return { item, workflow };
        }

        it("148.41 a utility spell with a range of Self and no target (dnd5e's Mirror Image) targets its caster", async function () {
          await testMessage("148.41", "range Self targets the caster");
          this.timeout(30000);
          const { item, workflow } = await castSrd("Mirror Image");
          assert.equal(item.system.target?.affects?.type || "", "", "dnd5e gives it no target");
          assert.deepEqual(workflow.targets.documents.map((t: any) => t.id), [a1Token.id], "the caster is the target");
          const applied = a1.effects.filter((e: any) => e.origin?.startsWith(item.uuid)).map((e: any) => e.name).sort();
          assert.deepEqual(applied, ["Duplicate A", "Duplicate B", "Duplicate C"], "its effects are applied to the caster");
        });

        it("148.38 a damage spell with a range of Self (dnd5e's Divine Smite) is not turned on its caster", async function () {
          await testMessage("148.38", "range Self damage keeps no target");
          this.timeout(30000);
          const hp = a1.system.attributes.hp.value;
          const { workflow } = await castSrd("Divine Smite");
          assert.equal(workflow.targets.documents.length, 0, "no target");
          assert.equal(a1.system.attributes.hp.value, hp, "the caster takes nothing");
        });

        it("148.39 the sample Mirror Image applies its effect when cast", async function () {
          await testMessage("148.39", "sample Mirror Image cast");
          this.timeout(30000);
          const item = await add("mqeMirrorImage00");
          cleanup.push(async () => {
            const ids = a1.effects.filter((e: any) => e.name === "Mirror Image").map((e: any) => e.id);
            if (ids.length) await a1.deleteEmbeddedDocuments("ActiveEffect", ids);
          });
          updateUserTargets([]);
          await use(item, undefined, []);
          await until(() => a1.effects.some((e: any) => e.name === "Mirror Image"));
          const effect = a1.effects.find((e: any) => e.name === "Mirror Image");
          assert.ok(effect, "the caster has Mirror Image");
          assert.equal(effect.getFlag("midi-qol", "entries")?.length, 1, "with its entry");
        });

        it("148.35 Careful Spell: the choice holds for the spell's later saves this turn, not asked or paid again; offered again once the turn is over", async function () {
          await testMessage("148.35", "Careful Spell kept for the turn");
          this.timeout(60000);
          await restoreHp();
          await sorcerer("mqeCarefulSpell0");
          cleanup.push(() => a1.unsetFlag("midi-qol", "keptChoices"));
          const blast = await spell("Careful Blast", saveSpell("carefulBlast0000"));
          const font = a1.items.find((i: any) => i.name === "Font of Magic");
          const pointsBefore = font.system.uses.spent;
          const offered = answerCasting("Careful Spell");
          answerChoice(element => { (element.querySelector('input[name="choice-0-0"]') as HTMLInputElement).checked = true; });
          const first = await use(blast);
          await offered;
          assert.isTrue(first.saves.has(orcToken.document), "protected when chosen");
          const pointsAfterFirst = a1.items.get(font.id).system.uses.spent;
          assert.equal(pointsAfterFirst, pointsBefore + 1, "a Sorcery Point spent for the first cast");
          // The same turn: no offer, Orc2 still protected, nothing spent
          let asked = false;
          const hook = Hooks.on("renderDialogV2", (app: any) => { if (app.element?.querySelector(".midi-qol-entry-offers, .midi-qol-use-options")) asked = true; });
          try {
            await restoreHp();
            const second = await use(blast);
            assert.isFalse(asked, "not offered again this turn");
            assert.isTrue(second.saves.has(orcToken.document), "still protected");
            assert.equal(orcDamage(second)?.totalDamage ?? 0, 0, "no damage");
            assert.equal(a1.items.get(font.id).system.uses.spent, pointsAfterFirst, "no Sorcery Point spent again");
          } finally { Hooks.off("renderDialogV2", hook); }
          // The turn is over (time moves on): offered again
          await game.time.advance(1);
          const again = answerCasting("");
          await restoreHp();
          await use(blast);
          const labels = await again;
          assert.include(labels.join("|"), "Careful Spell", "offered again on a later turn");
        });

        it("148.36 Careful Spell in combat: kept for the rest of the turn; offered again on the next turn", async function () {
          await testMessage("148.36", "Careful Spell kept in combat");
          this.timeout(60000);
          await restoreHp();
          await sorcerer("mqeCarefulSpell0");
          cleanup.push(() => a1.unsetFlag("midi-qol", "keptChoices"));
          const blast = await spell("Careful Blast", saveSpell("carefulBlast0000"));
          const [combat] = await Combat.createDocuments([{ scene: canvas!.scene!.id, active: true }] as any);
          cleanup.push(() => combat?.delete());
          await (combat as any).createEmbeddedDocuments("Combatant", [{ tokenId: a1Token.id, sceneId: canvas!.scene!.id, actorId: a1.id }, { tokenId: orcToken.id, sceneId: canvas!.scene!.id, actorId: orc.id }]);
          await (combat as any).startCombat();
          const offered = answerCasting("Careful Spell");
          answerChoice(element => { (element.querySelector('input[name="choice-0-0"]') as HTMLInputElement).checked = true; });
          await use(blast);
          await offered;
          let asked = false;
          const hook = Hooks.on("renderDialogV2", (app: any) => { if (app.element?.querySelector(".midi-qol-entry-offers, .midi-qol-use-options")) asked = true; });
          try {
            await restoreHp();
            const second = await use(blast);
            assert.isFalse(asked, "the same turn: not offered");
            assert.isTrue(second.saves.has(orcToken.document), "still protected");
          } finally { Hooks.off("renderDialogV2", hook); }
          await (combat as any).nextTurn();
          const again = answerCasting("");
          await restoreHp();
          await use(blast);
          assert.include((await again).join("|"), "Careful Spell", "the next turn: offered again");
        });

        it("148.40 Elemental Attunement: imbuing enchants the Unarmed Strike for 10 minutes (15 ft reach); a hit is the chosen element, the target fails its save and is pushed 10 ft; the monk incapacitated, the enchantment ends", async function () {
          await testMessage("148.40", "Elemental Attunement");
          this.timeout(90000);
          await restoreHp();
          await easyToHit();
          await failsSaves();
          const strike = await create(a1, ((await fromUuid("Compendium.dnd5e.equipment24.Item.phbUnarmedStrike")) as any).toObject());
          const focus = await create(a1, { name: "Monk's Focus", type: "feat", img: "icons/svg/aura.svg", system: { identifier: "monks-focus", uses: { max: "5", spent: 0, recovery: [] } } });
          const feat = await add("mqeElemAttune000");
          const place = { x: orcToken.document.x, y: orcToken.document.y };
          cleanup.push(() => orcToken.document.update(place, { animate: false, isUndo: true }));
          const enchantments = () => a1.items.get(strike.id).effects.filter((e: any) => e.type === "enchantment");

          const imbue: any = (await fromUuid(feat.uuid) as any).system.activities.get("mqeElemImbue0000");
          await MQ().completeActivityUse(imbue, { midiOptions: { workflowOptions: { ...workflowOptions } } }, { configure: false }, {});
          assert.ok(await waitFor(() => enchantments().length === 1, 5000), "the Unarmed Strike is enchanted, nothing dropped on the card");
          assert.equal(a1.items.get(focus.id).system.uses.spent, 1, "a Focus Point spent");
          assert.deepInclude(enchantments()[0]._source.duration, { value: 10, units: "minutes" }, "its own 10 minutes");
          assert.include(enchantments()[0].flags.dae.specialDuration, "isIncapacitated");
          const attackOf = async () => (await fromUuid(strike.uuid) as any).system.activities.find((a: any) => a.type === "attack");
          assert.equal((await attackOf()).range.reach, 15, "10 ft more reach");

          // Asked twice: the element, then how to move the target (which starts its save)
          const asked: string[][] = [];
          const starts: string[] = [];
          let move = "Push 10 ft", element = "cold";
          const hook = Hooks.on("renderDialogV2", (app: any) => {
            const pick = app.element?.querySelector('select[name="choice-0"]') as HTMLSelectElement | null;
            if (!pick) return;
            const options = Array.from(pick.options).map(o => o.value);
            asked.push(options);
            starts.push(pick.value);
            setTimeout(() => { pick.value = options.includes("cold") ? element : move; (app.element.querySelector('button[data-action="ok"]') as HTMLButtonElement)?.click(); }, 200);
          });
          cleanup.push(async () => Hooks.off("renderDialogV2", hook));
          const workflow = await MQ().completeActivityUse(await attackOf(),
            { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions: { ...workflowOptions, ...FAST } } }, { configure: false }, {});
          assert.deepEqual(asked[0], ["normal", "acid", "cold", "fire", "lightning", "thunder"], "its normal type, or an element");
          assert.deepEqual(workflow.damageRolls.map((r: any) => r.options.type), ["cold"], "the strike's damage is the element chosen");
          assert.ok(await waitFor(() => asked.length === 2, 8000), "asked how to move it");
          assert.deepEqual(asked[1], ["No movement", "Push 5 ft", "Push 10 ft", "Pull 5 ft", "Pull 10 ft"], "then one question: not at all, or up to 10 ft either way");
          const feet = () => Math.hypot(orcToken.document.x - place.x, orcToken.document.y - place.y) / canvas!.grid!.size * canvas!.grid!.distance;
          assert.ok(await waitFor(() => feet() >= 10, 8000), `Orc2 failed its save and was pushed 10 ft: ${feet()}`);

          // Not moving it: no save, and the target stays where it is
          move = "No movement";
          const before = { x: orcToken.document.x, y: orcToken.document.y };
          let saves = 0;
          const orc: any = orcToken.actor;
          const rollSave = orc.rollSavingThrow;
          orc.rollSavingThrow = function (...args: unknown[]) { saves++; return rollSave.apply(this, args); };
          cleanup.push(async () => { delete orc.rollSavingThrow; });
          await MQ().completeActivityUse(await attackOf(),
            { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions: { ...workflowOptions, ...FAST } } }, { configure: false }, {});
          assert.ok(await waitFor(() => asked.length === 4, 8000), "asked again how to move it");
          await new Promise(resolve => setTimeout(resolve, 1500));
          assert.equal(saves, 0, "No movement: no save");
          assert.deepEqual({ x: orcToken.document.x, y: orcToken.document.y }, before, "No movement: Orc2 stays");

          // What was chosen last is where each question starts the next time
          await MQ().completeActivityUse(await attackOf(),
            { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions: { ...workflowOptions, ...FAST } } }, { configure: false }, {});
          assert.ok(await waitFor(() => asked.length === 6, 8000), "asked both again");
          assert.deepEqual(starts.slice(4), ["cold", "No movement"], "each question starts at the last answer");

          // Its normal type: the strike's own damage type, and no question about moving the target
          element = "normal";
          const plain = await MQ().completeActivityUse(await attackOf(),
            { midiOptions: { targetUuids: [orcToken.document.uuid], workflowOptions: { ...workflowOptions, ...FAST } } }, { configure: false }, {});
          await new Promise(resolve => setTimeout(resolve, 1500));
          assert.equal(asked.length, 7, "normal type: only the damage type was asked");
          assert.deepEqual(plain.damageRolls.map((r: any) => r.options.type), ["bludgeoning"], "the strike's normal damage type");

          // The Incapacitated special duration, on an enchantment: stunned brings incapacitated
          cleanup.push(() => a1.toggleStatusEffect("stunned", { active: false }));
          await a1.toggleStatusEffect("stunned", { active: true });
          assert.ok(await waitFor(() => enchantments().length === 0, 5000), "incapacitated: the enchantment is gone");
          assert.equal((await attackOf()).range.reach, 5);
        });

        it("148.41 Steps of the Fey: any Misty Step cast offers Refreshing or Taunting Step; Taunting: creatures within 5 ft fail and attack others at Disadvantage; Refreshing: none picked, the caster gains the Temporary Hit Points; plain: neither", async function () {
          await testMessage("148.41", "Steps of the Fey");
          this.timeout(60000);
          // dnd5e's PHB item, as far as the overlay reads it (its activities and effect by id)
          const steps = await create(a1, { name: "Steps of the Fey", type: "feat", img: "icons/svg/aura.svg",
            system: { identifier: "steps-of-the-fey", source: { rules: "2024" }, type: { value: "class" }, uses: { max: "3", spent: 0, recovery: [] }, activities: {
              QUbshQXhUDQqlu2s: { _id: "QUbshQXhUDQqlu2s", type: "heal", name: "Refreshing Step", activation: { type: "special" }, range: { value: "10", units: "ft" },
                target: { affects: { type: "creature", count: "1" } }, healing: { custom: { enabled: true, formula: "5" }, types: ["temphp"] } },
              "48TdRWDqCVcC9mh4": { _id: "48TdRWDqCVcC9mh4", type: "save", name: "Taunting Step", activation: { type: "special" },
                target: { affects: { type: "creature" } }, save: { ability: ["wis"], dc: { calculation: "", formula: "30" } }, damage: { parts: [] },
                effects: [{ _id: "sERUxQRn17lzEQbl" }] } } },
            effects: [{ _id: "sERUxQRn17lzEQbl", name: "Taunted", img: "icons/svg/aura.svg", transfer: false, duration: { expiry: "sourceStart" } }] });
          // Its field changes come with the overlay's marker enchantment, made just after the item
          const marked = () => a1.items.get(steps.id)?.effects.some((e: any) => typeof e.getFlag("midi-qol", "overlayPart") === "object");
          assert.isTrue(await waitFor(marked, 15000), `the overlay's marker (${a1.items.get(steps.id)?.effects.map((e: any) => e.name).join(", ")})`);
          assert.deepEqual(MQ().rules.for(a1.items.get(steps.id)), { source: "midi-qol-content", identifier: "steps-of-the-fey" }, "the overlay applies");
          // The steps are the cast's: not offered on their own
          assert.ok(await waitFor(() => ["QUbshQXhUDQqlu2s", "48TdRWDqCVcC9mh4"].every(id => a1.items.get(steps.id).system.activities.get(id)?.midiProperties?.automationOnly), 5000), "the step activities are automation only");
          const misty = await create(a1, { name: "Misty Step", type: "spell", img: "icons/svg/wingfoot.svg",
            system: { level: 2, school: "con", identifier: "misty-step", source: { rules: "2024" }, method: "spell", properties: ["vocal"], activities: {
              mistyStep0000000: { _id: "mistyStep0000000", type: "utility", activation: { type: "bonus" }, range: { units: "self" }, target: { affects: { type: "self" } },
                consumption: { spellSlot: true, targets: [] } } } } });
          const taunted = () => orc.effects.filter((e: any) => e.name === "Taunted");
          cleanup.push(async () => { for (const e of taunted()) await e.delete().catch(() => undefined); });
          cleanup.push(() => a1.update({ "system.attributes.hp.temp": null }));
          const cast = () => use(misty, "mistyStep0000000", [a1Token]);

          // Plain: both offered, neither taken
          let offered = answerCasting("");
          await cast();
          const rows = await offered;
          assert.ok(["Refreshing Step", "Taunting Step"].every(label => rows.some(row => row.includes(label))), `offered: ${rows.join(" | ")}`);
          await wait(1000);
          assert.equal(taunted().length, 0, "plain: nobody taunted");
          assert.notOk(a1.system.attributes.hp.temp, "plain: no Temporary Hit Points");

          // Taunting: Orc2 (5 ft) saves at DC 30 and fails
          offered = answerCasting("Taunting Step");
          await cast();
          await offered;
          assert.ok(await waitFor(() => taunted().length === 1, 8000), "Orc2 is taunted");
          const strike = await create(orc, { name: "148 Orc Strike", type: "weapon", img: "icons/svg/sword.svg", system: { type: { value: "simpleM" }, activities: {
            orcStrike0000000: { _id: "orcStrike0000000", type: "attack", activation: { type: "action" }, range: { value: "60", units: "ft" }, target: { affects: { type: "creature" } },
              attack: { ability: "str", type: { value: "ranged", classification: "weapon" } }, damage: { parts: [] } } } } });
          const orcAttack = async (at: any) => {
            const activity = ((await fromUuid(strike.uuid)) as any).system.activities.get("orcStrike0000000");
            return MQ().completeActivityUse(activity, { midiOptions: { targetUuids: [at.document.uuid], workflowOptions: { ...workflowOptions, ...FAST } } }, { configure: false }, {});
          };
          const other = getToken(actor2Name);
          assert.ok((await orcAttack(other))?.attackRoll?.hasDisadvantage, "an attack on another creature: Disadvantage");
          assert.notOk((await orcAttack(a1Token))?.attackRoll?.hasDisadvantage, "an attack on the caster: none");

          // Refreshing: radio buttons for the caster and the creatures within 10 ft (Orc2 at 5 ft, not Orc1 at 20 ft); Orc2 picked
          cleanup.push(() => orc.update({ "system.attributes.hp.temp": null }));
          let listed: string[] = [];
          offered = answerCasting("Refreshing Step");
          answerChoice(element => {
            const radios = Array.from(element.querySelectorAll('input[type="radio"][name="choice-0"]')) as HTMLInputElement[];
            listed = radios.map(r => r.value);
            const orcRadio = radios.find(r => r.value === orcToken.document.uuid);
            if (orcRadio) orcRadio.checked = true;
          });
          await cast();
          await offered;
          assert.ok(await waitFor(() => orc.system.attributes.hp.temp === 5, 8000), `Orc2 has 5 Temporary Hit Points (${orc.system.attributes.hp.temp}; listed ${listed.length})`);
          assert.include(listed, a1Token.document.uuid, "the caster is listed");
          assert.include(listed, orcToken.document.uuid, "Orc2 (5 ft) is listed");
          assert.notInclude(listed, getToken("Orc1")!.document.uuid, "Orc1 (20 ft) is not listed");
        });

        it("148.42 Misty Step (dnd5e's teleport activity): the overlay moves the caster as the spell is cast, to a space it can see (not the card's button)", async function () {
          await testMessage("148.42", "Misty Step");
          this.timeout(30000);
          const misty = await create(a1, { name: "Misty Step", type: "spell", img: "icons/svg/wingfoot.svg",
            system: { level: 2, school: "con", identifier: "misty-step", source: { rules: "2024" }, method: "spell", activities: {
              dnd5eactivity000: { _id: "dnd5eactivity000", type: "teleport", activation: { type: "bonus" }, teleport: { override: true, value: 30, units: "ft" } } } } });
          const teleport = () => a1.items.get(misty.id)?.system.activities.get("dnd5eactivity000")?.midiTeleport;
          assert.ok(await waitFor(() => teleport()?.plan === "auto", 15000), `planned at once (${JSON.stringify(teleport())})`);
          assert.equal(teleport().movers, "caster", "the caster moves");
          assert.isTrue(teleport().requireSight, "to a space it can see");
        });
      });
    },
    { displayName: "148. Entry Sample Items Tests" }
  );
}
