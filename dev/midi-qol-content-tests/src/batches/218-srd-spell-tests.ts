/**
 * 218 - SRD Spell Tests
 *
 * The SRD items pack (midiqol-srd-items): dnd5e's SRD spells with midi rules added where dnd5e's data doesn't do what
 * the spell says. Cantrips: Chill Touch, Eldritch Blast, Guidance, Resistance, Produce Flame, Shocking Grasp, Starry
 * Wisp, True Strike, Vicious Mockery, Spare the Dying. Eldritch Blast's beams are strikes (218.11–218.13). 1st level: 218.14–218.29. 2nd level: 218.30–218.40. 3rd level: 218.41–218.49. Darkness (2nd level): 218.50. Silence (2nd level): 218.59. Entangle (1st level): 218.60. Web (2nd level): 218.61. Spike Growth (2nd level): 218.62. Fog Cloud (1st level): 218.63. Pass without Trace (2nd level): 218.64. Hunter's Mark finding its quarry (1st level): 218.65. Protection from Evil and Good against charms (1st level): 218.66. Hideous Laughter's Prone (1st level): 218.67. Detect Evil and Good (1st level): 218.68. Wind Wall (3rd level): 218.69. Glyph of Warding (3rd level): 218.70. True Strike's normal type, and the weapon afterwards: 218.82. (Sacred Flame and Shillelagh are the sample items' rules: 77.)
 */
import { resetActors, getActor, getToken, testMessage, waitFor, actor1Name, actor2Name, target1Name, target2Name, target3Name, TEST_SCENE_ID, dropOrphanTokens, updateUserTargets } from '../helpers.js';

const PACK = "Compendium.midi-qol-content.midiqol-srd-items.Item";
const DAMAGE = "t218damage000000";
const HEAL = "t218heal00000000";
const STRIKE = "t218strike000000";
const WEAPON = "t218weaponAtk000";

export function register218SrdSpellTests() {
  globalThis.quench.registerBatch(
    "quench.midi-qol.srdSpells",
    (context) => {
      const { describe, it, before, beforeEach, afterEach } = context;
      const assert: any = context.assert;
      const midi = () => (globalThis as any).MidiQOL;
      const cleanup: (() => unknown)[] = [];
      const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
      const caster = () => getActor(actor1Name) as any;
      const orc1 = () => getToken(target1Name) as any;
      const orc2 = () => getToken(target2Name) as any;

      async function made(actor: any, data: object[]): Promise<any[]> {
        const created: any[] = await actor.createEmbeddedDocuments("Item", data);
        for (const item of created) cleanup.push(() => actor.items.get(item.id)?.delete());
        // In the order asked for: Foundry returns created documents in no fixed order
        const left = [...created];
        return data.map((d: any) => left.splice(Math.max(0, left.findIndex(item => item.name === d.name)), 1)[0]);
      }
      /** The pack's spell on the caster */
      async function spell(id: string, actor = caster()): Promise<any> {
        const data = (await fromUuid(`${PACK}.${id}`) as any)?.toObject();
        assert.ok(data, `${id} is in the SRD pack`);
        const [item] = await made(actor, [data]);
        return item;
      }
      async function use(item: any, activityId: string | undefined, targets: any[], extra: object = {}): Promise<any> {
        const fresh: any = await fromUuid(item.uuid);
        const activity = activityId ? fresh.system.activities.get(activityId) : fresh.system.activities.contents[0];
        const workflow = await midi().completeActivityUse(activity, { consume: { spellSlot: false }, midiOptions: { targetUuids: targets.map(t => t.document.uuid),
          workflowOptions: { targetConfirmation: "none", autoRollAttack: true, autoFastAttack: true, autoRollDamage: "always", fastForwardDamage: true, ...extra } } }, { configure: false }, {});
        await wait(800);
        return workflow;
      }
      /** d20s and damage dice land high (or low), restored after */
      function rolls(high = true) {
        const random = CONFIG.Dice.randomUniform;
        CONFIG.Dice.randomUniform = () => high ? 0.001 : 0.999;
        cleanup.push(() => { CONFIG.Dice.randomUniform = random; });
      }
      /** Answers midi's dialogs as they open; removed after */
      function answering(answer: (app: any) => boolean) {
        const hook = Hooks.on("renderApplicationV2", (app: any) => { setTimeout(() => answer(app), 200); });
        cleanup.push(() => Hooks.off("renderApplicationV2", hook));
      }
      /** The next bonus prompt: the row named is ticked (its slot chosen first) and applied */
      function takeBonus(label: string, slot?: string) {
        const id = Hooks.on("renderBonusPromptApp" as any, (app: any) => {
          Hooks.off("renderBonusPromptApp" as any, id);
          setTimeout(async () => {
            const row = () => (Array.from(app.element.querySelectorAll("li")) as HTMLElement[]).find(li => li.querySelector("input[name='bonus']") && li.textContent!.includes(label));
            const select = (row()?.nextElementSibling as HTMLElement | null)?.querySelector<HTMLSelectElement>("select[name='usage']");
            if (slot && select) {
              select.value = slot;
              select.dispatchEvent(new Event("change", { bubbles: true }));
              await wait(300);
            }
            const box = row()?.querySelector<HTMLInputElement>("input[name='bonus']");
            if (box) box.checked = true;
            app.element.querySelector("[data-bonus-action='apply']")?.click();
          }, 200);
        });
        cleanup.push(() => Hooks.off("renderBonusPromptApp" as any, id));
      }
      const pickEffect = (name: string) => answering(app => {
        if (!app.element?.classList.contains("midi-qol-choose-effect")) return false;
        const button = [...app.element.querySelectorAll("button")].find((b: any) => b.textContent.includes(name)) as HTMLButtonElement | undefined;
        button?.click();
        return !!button;
      });
      const pickChoice = (value: string) => answering(app => {
        const select = app.element?.querySelector('select[name="choice-0"]') as HTMLSelectElement | null;
        if (!select) return false;
        select.value = value;
        app.element.querySelector('button[data-action="ok"]')?.click();
        return true;
      });
      const damageFeat = (formula: string, type: string, name = "218 Damage") => ({ name, type: "feat", img: "icons/svg/fire.svg", system: { activities: { [DAMAGE]: {
        _id: DAMAGE, type: "damage", activation: { type: "action" }, range: { units: "any" }, target: { affects: { type: "creature" } },
        damage: { parts: [{ custom: { enabled: true, formula }, types: [type] }] } } } } });
      const healFeat = { name: "218 Heal", type: "feat", img: "icons/svg/heal.svg", system: { activities: { [HEAL]: {
        _id: HEAL, type: "heal", activation: { type: "action" }, range: { units: "any" }, target: { affects: { type: "creature" } },
        healing: { custom: { enabled: true, formula: "10" }, types: ["healing"] } } } } };
      const strikeFeat = { name: "218 Strike", type: "feat", img: "icons/svg/target.svg", system: { activities: { [STRIKE]: {
        _id: STRIKE, type: "attack", activation: { type: "action" }, range: { value: "150", units: "ft" }, target: { affects: { type: "creature" } },
        attack: { ability: "str", type: { value: "ranged", classification: "weapon" } }, damage: { parts: [{ custom: { enabled: true, formula: "1" }, types: ["bludgeoning"] }] } } } } };
      const hp = (token: any) => token.actor.system.attributes.hp.value;
      /** The creature each strike attacked, in order, as each strike's use completes */
      function struck(): string[] {
        const names: string[] = [];
        // A strike's card is linked to the cast's (its origin); the cast's own use completes too
        cleanup.push(midi().facts.register("use.completed", "t218.struck", (p: any) => {
          if ((fromUuidSync(p.messageUuid) as any)?.system?.origin) names.push((fromUuidSync(p.targets[0]) as any)?.name);
        }, { on: "all" }));
        return names;
      }
      const skeleton = () => getToken(target3Name) as any;
      const casterToken = () => getToken(actor1Name) as any;
      /** Feet between two tokens' corners on the grid */
      const feet = (a: any, b: any) => Math.round(Math.hypot(a.document.x - b.document.x, a.document.y - b.document.y) / canvas!.grid!.size * canvas!.grid!.distance);
      /** The token goes back where it was after the test */
      function keepPlace(token: any) {
        const { x, y } = token.document;
        cleanup.push(() => token.document.update({ x, y, elevation: 0 }, { animate: false, teleport: true, isUndo: true }));
      }
      // The next template placement is confirmed centred on `at` (what a player's click does); `squares`: a radius resized to that many grid squares
      function placeAt(token: any, squares?: number) {
        const regions: any = canvas!.regions;
        regions.placeRegions = async (data: any[], options: any = {}) => {
          delete regions.placeRegions;
          const proposed = squares && "radius" in data[0].shapes[0] ? { ...data[0].shapes[0], radius: squares * canvas!.grid!.size } : data[0].shapes[0];
          const [cx, cy] = [token.document.x + 50, token.document.y + 50];
          // A rectangle is placed by its corner, a circle by its centre
          const shape = proposed.type === "rectangle" ? { ...proposed, x: cx - proposed.width / 2, y: cy - proposed.height / 2 } : { ...proposed, x: cx, y: cy };
          options.preConfirm?.({ document: { toObject: () => ({ shapes: [shape], attachment: {} }) } });
          return [];
        };
        const before = new Set(canvas!.scene!.regions.map((r: any) => r.id));
        cleanup.push(async () => {
          delete regions.placeRegions;
          const made = canvas!.scene!.regions.filter((r: any) => !before.has(r.id)).map((r: any) => r.id);
          if (made.length) await canvas!.scene!.deleteEmbeddedDocuments("Region", made);
        });
      }
      async function combatOf(...tokens: any[]) {
        const Combat: any = getDocumentClass("Combat");
        const combat = await Combat.create({ scene: TEST_SCENE_ID, active: true });
        cleanup.push(() => combat.delete());
        await combat.createEmbeddedDocuments("Combatant", tokens.map((t, i) => ({ tokenId: t.id, sceneId: TEST_SCENE_ID, actorId: t.document.actorId, initiative: 30 - i })));
        await combat.startCombat();
        return combat;
      }
      const damageOf = (w: any) => [...(w?.damageRolls ?? []), ...(w?.bonusDamageRolls ?? [])].reduce((sum: number, r: any) => sum + (r.total ?? 0), 0);
      const effectNamed = (token: any, name: string) => token.actor.effects.find((e: any) => e.name === name);
      /** Answers each strike share form: `set` sees its rows (creature name: share input) and may change them, then OK */
      function sharing(set: (rows: Record<string, HTMLInputElement>) => void) {
        answering(app => {
          const inputs = [...(app.element?.querySelectorAll('input[name^="choice-0-"]') ?? [])] as HTMLInputElement[];
          const ok = app.element?.querySelector('button[data-action="ok"]') as HTMLButtonElement | null;
          if (!inputs.length || !ok) return false;
          set(Object.fromEntries(inputs.map(input => [input.closest(".form-group")?.querySelector("label")?.textContent?.trim() ?? "", input])));
          ok.click();
          return true;
        });
      }
      /** The pack's Eldritch Blast with three beams (still a formula, as the level's count is) */
      async function threeBeams(): Promise<any> {
        const blast = await spell("phbsplEldritchBl");
        await blast.update({ "system.activities.bs1cjAs0zaHB959h.target.affects.count": "1 + 2" });
        return blast;
      }
      /** Call before casting; the returned check asserts the spell's new area is difficult terrain for `token` */
      function difficultTerrainOnPlacing() {
        const before = new Set(canvas!.scene!.regions.map((r: any) => r.id));
        return (token: any) => {
          const region: any = canvas!.scene!.regions.find((r: any) => !before.has(r.id));
          assert.ok(region, "the spell's area");
          const terrain: any = region.behaviors.find((b: any) => b.type === "dnd5e.difficultTerrain");
          assert.ok(terrain && !terrain.disabled, `a difficult terrain behaviour: ${region.behaviors.map((b: any) => b.type)}`);
          assert.deepEqual(terrain.system._getTerrainEffects(token.document, {}), [{ name: "difficultTerrain" }], "difficult terrain for creatures moving in it");
          return region;
        };
      }
      async function wound(token: any, by = 20) {
        const actor = token.actor;
        await actor.update({ "system.attributes.hp.value": actor.system.attributes.hp.max - by });
      }

      describe("218. SRD Spell Tests", function () {
        before(async function () { this.timeout(30000); await resetActors(); });
        // The test actors' effects before each test: any effect a test leaves (a concentration spell's copies have the
        // caster's concentration as their origin, a status may have none) is deleted after it
        const testActors = () => [caster(), getActor(actor2Name) as any, orc1().actor, orc2().actor, skeleton().actor];
        let effectsBefore = new Map<string, Set<string>>();
        beforeEach(function () {
          // No token left selected by an earlier test: a GM with a token selected sees through it, and what it can't
          // see is not offered (Eldritch Blast's beams left) nor auto-targeted
          canvas.tokens?.releaseAll();
          effectsBefore = new Map(testActors().map((a: any) => [a.uuid, new Set(a.effects.map((e: any) => e.id))]));
        });
        afterEach(async function () {
          dropOrphanTokens();
          this.timeout(30000);
          // Concentration first, before its spell or a combat goes: its dependents go with it
          for (const e of caster().effects.filter((e: any) => e.statuses.has("concentrating"))) await e.delete().catch(() => undefined);
          await wait(500);
          for (const undo of cleanup.splice(0).reverse()) { try { await undo(); } catch { /* gone */ } }
          for (const actor of testActors()) {
            const had = effectsBefore.get(actor.uuid) ?? new Set();
            // Not dnd5e's turn marker: its combat's deletion removes it (deleting it too races that)
            // The Reaction and Bonus Action markers are removed by midi's own queued removal: dnd5e removes them too as a
            // creature leaves a combat, and a second delete of the same fixed id fails on the server
            await midi().removeReactionUsed?.(actor, true);
            await midi().removeBonusActionUsed?.(actor, true);
            const markers = ["dnd5eturn0000000", "dnd5ereaction000", "dnd5ebonusaction"];
            const ids = actor.effects.filter((e: any) => !markers.includes(e.id) && (!had.has(e.id) || (!e.transfer && (e.origin?.includes(".Item.") || e.statuses.has("invisible"))))).map((e: any) => e.id);
            if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids).catch(() => undefined);
            await actor.update({ "system.attributes.hp.value": actor.system.attributes.hp.max, "system.attributes.death.success": 0, "system.attributes.death.failure": 0 });
          }
        });

        it("218.1 Chill Touch: a hit blocks the target's healing", async function () {
          await testMessage("218.1", "Chill Touch");
          this.timeout(60000);
          rolls();
          const touch = await spell("phbsplChillTouch");
          const [heal] = await made(caster(), [healFeat]);
          await wound(orc2());
          await use(touch, undefined, [orc2()]);
          assert.ok(orc2().actor.effects.find((e: any) => e.name === "Blocked Healing"), "Blocked Healing on the target");
          const before = hp(orc2());
          await use(heal, HEAL, [orc2()]);
          await wait(500);
          assert.equal(hp(orc2()), before, "no hit points regained");
        });

        it("218.2 Eldritch Blast: one beam per target by level, as strikes", async function () {
          await testMessage("218.2", "Eldritch Blast beams");
          this.timeout(60000);
          const blast = await spell("phbsplEldritchBl");
          const level = caster().system.details.level ?? 0;
          const beams = 1 + (level >= 17 ? 3 : level >= 11 ? 2 : level >= 5 ? 1 : 0);
          const activity = caster().items.get(blast.id).system.activities.contents[0];
          assert.equal(Number(activity.target.affects.count), beams, `beams at level ${level}`);
          assert.isTrue(activity.strikes, "the beams are strikes");
        });

        it("218.3 Guidance: only the chosen skill's effect is applied", async function () {
          await testMessage("218.3", "Guidance choice");
          this.timeout(60000);
          const guidance = await spell("phbsplGuidance00");
          pickEffect("Stealth");
          await use(guidance, undefined, [orc2()]);
          const applied = orc2().actor.effects.filter((e: any) => e.name.endsWith("Guidance")).map((e: any) => e.name);
          assert.deepEqual(applied, ["Stealth Guidance"]);
        });

        it("218.4 Resistance: the chosen type's damage reduced by 1d4, once a turn", async function () {
          await testMessage("218.4", "Resistance");
          this.timeout(60000);
          const resistance = await spell("phbsplResistance");
          const [acid] = await made(caster(), [damageFeat("10", "acid")]);
          const [fire] = await made(caster(), [damageFeat("10", "fire", "218 Fire")]);
          // In combat, where "once a turn" counts
          const [combat] = await Combat.createDocuments([{ scene: canvas!.scene!.id, active: true }] as any) as any[];
          cleanup.push(() => combat.delete());
          await combat.createEmbeddedDocuments("Combatant", [[getToken(actor1Name), 20], [orc2(), 5]].map(([t, initiative]: any) => ({ tokenId: t.id, sceneId: canvas!.scene!.id, actorId: t.document.actorId, initiative })));
          await combat.startCombat();
          await wait(500);
          pickEffect("Acid Protection");
          await use(resistance, undefined, [orc2()]);
          assert.ok(orc2().actor.effects.find((e: any) => e.name === "Acid Protection"), "Acid Protection on the target");
          rolls();
          let before = hp(orc2());
          await use(fire, DAMAGE, [orc2()]);
          assert.equal(before - hp(orc2()), 10, "fire: not reduced");
          before = hp(orc2());
          await use(acid, DAMAGE, [orc2()]);
          assert.equal(before - hp(orc2()), 6, "acid: reduced by the 1d4 (4)");
          before = hp(orc2());
          await use(acid, DAMAGE, [orc2()]);
          assert.equal(before - hp(orc2()), 10, "acid again this turn: not reduced");
        });

        it("218.5 Produce Flame: the flame lights the caster's token; casting again replaces it", async function () {
          await testMessage("218.5", "Produce Flame");
          this.timeout(60000);
          const flame = await spell("phbsplProduceFla");
          const token: any = getToken(actor1Name);
          await use(flame, "MModRd17Oi6hhztj", []);
          assert.isTrue(await waitFor(() => token.document.light.bright === 20 && token.document.light.dim === 40, 5000), `lit: ${token.document.light.bright}/${token.document.light.dim}`);
          await use(flame, "MModRd17Oi6hhztj", []);
          await wait(500);
          assert.equal(caster().effects.filter((e: any) => e.name === "Produce Flame").length, 1, "one flame");
        });

        it("218.6 Shocking Grasp: a Shocked creature is offered no opportunity attack", async function () {
          await testMessage("218.6", "Shocking Grasp");
          this.timeout(60000);
          rolls();
          const grasp = await spell("phbsplShockingGr");
          await use(grasp, undefined, [orc2()]);
          assert.ok(orc2().actor.effects.find((e: any) => e.name === "Shocked"), "Shocked");
          let prompted = false;
          answering(app => {
            if (!app.element?.querySelector(".midi-qol-reaction-offers, [data-reaction]") && !/reaction/i.test(app.title ?? "")) return false;
            prompted = true;
            app.close();
            return true;
          });
          const result = await midi().reactions.offerOpportunity(orc2().document, getToken(actor1Name)!.document, "218.6");
          await wait(500);
          assert.isFalse(result.taken, "no opportunity attack taken");
          assert.isFalse(prompted, "no prompt");
        });

        it("218.7 Starry Wisp: an Illuminated creature sheds Dim Light and gains nothing from Invisible", async function () {
          await testMessage("218.7", "Starry Wisp");
          this.timeout(60000);
          rolls();
          const wisp = await spell("phbsplStarryWisp");
          const [strike] = await made(caster(), [strikeFeat]);
          const rules = midi().configSettings();
          const saved = rules.optionalRules.invisAdvantage;
          rules.optionalRules.invisAdvantage = "RAW2014";
          cleanup.push(() => { rules.optionalRules.invisAdvantage = saved; });
          await orc1().actor.toggleStatusEffect("invisible", { active: true });
          const unseen = await use(strike, STRIKE, [orc1()]);
          assert.equal(unseen.attackRoll?.options?.advantageMode, -1, "Invisible: disadvantage");
          await use(wisp, undefined, [orc1()]);
          assert.isTrue(await waitFor(() => orc1().document.light.dim >= 10, 5000), "Dim Light 10 feet");
          const seen = await use(strike, STRIKE, [orc1()]);
          assert.equal(seen.attackRoll?.options?.advantageMode, 0, "Illuminated: a normal attack");
        });

        /** The caster: Strength +0, Charisma +4 its spellcasting ability (restored after); and a mace it is proficient with */
        async function trueStrikeCaster(): Promise<any> {
          const actor = caster();
          const was = { "system.abilities.str.value": actor.system.abilities.str.value, "system.abilities.cha.value": actor.system.abilities.cha.value,
            "system.attributes.spellcasting": actor.system.attributes.spellcasting };
          cleanup.push(() => caster().update(was));
          await actor.update({ "system.abilities.str.value": 10, "system.abilities.cha.value": 18, "system.attributes.spellcasting": "cha" });
          const [weapon] = await made(actor, [{ name: "218 Mace", type: "weapon", img: "icons/svg/sword.svg", system: { type: { value: "simpleM" }, equipped: true, proficient: 1,
            damage: { base: { number: 1, denomination: 6, types: ["bludgeoning"] } },
            activities: { [WEAPON]: { _id: WEAPON, type: "attack", activation: { type: "action" }, attack: { ability: "str", type: { value: "melee", classification: "weapon" } }, damage: { includeBase: true, parts: [] } } } } }]);
          return weapon;
        }
        /** The workflows of the item's uses, as each completes */
        function usesOf(item: any): any[] {
          const list: any[] = [];
          cleanup.push(midi().facts.register("use.completed", `t218.uses.${item.id}`, (p: any) => { list.push(midi().Workflow.getWorkflow(p.workflowId)); }, { on: "all", about: { item: item.uuid } }));
          return list;
        }
        /** Every damage roll of a use: its own, bonuses and added activities' (True Strike's own damage) */
        const allDamage = (workflow: any) => [...(workflow.damageRolls ?? []), ...(workflow.bonusDamageRolls ?? []), ...(workflow.otherDamageRolls ?? [])];
        /** The d6s a use's damage rolled: the weapon's 1d6 and True Strike's extra Radiant at levels 5, 11, 17, doubled by a critical */
        const d6s = (workflow: any) => allDamage(workflow).flatMap((r: any) => r.dice).filter((d: any) => d.faces === 6).reduce((n: number, d: any) => n + d.number, 0);
        /** The cantrip's upgrades, as dnd5e counts them (its cantrip level: 1 at 5, 2 at 11, 3 at 17) */
        const upgradeDice = (spell: any) => caster().items.get(spell.id)?.system.scalingIncrease ?? 0;

        it("218.8 True Strike: the cast makes one attack with the chosen weapon, with the spellcasting ability for its attack and damage; Radiant on a hit if chosen", async function () {
          await testMessage("218.8", "True Strike");
          this.timeout(60000);
          rolls();
          const strike = await spell("phbsplTrueStrike");
          const weapon = await trueStrikeCaster();
          const attacks = usesOf(weapon);
          const since = Date.now();
          pickChoice("radiant");
          await use(strike, "4TlVwMTDg8tqME2z", [orc2()], { choices: { weapon: weapon.uuid } });
          assert.isTrue(await waitFor(() => attacks.length === 1, 8000), "the cast made one attack with the mace");
          const attack = attacks[0];
          assert.equal(attack.attackRoll?.options?.ability, "cha", "the attack uses the spellcasting ability");
          assert.isTrue(attack.hitTargets.has(orc2().document), "it hits Orc2");
          const types = allDamage(attack).map((r: any) => r.options?.type);
          assert.deepEqual([...new Set(types)], ["radiant"], `all Radiant: ${types}`);
          assert.match(attack.damageRolls[0].formula, /\+ 4\b/, `the damage adds Charisma's +4: ${attack.damageRolls[0].formula}`);
          assert.equal(d6s(attack), (1 + upgradeDice(strike)) * (attack.isCritical ? 2 : 1), "the mace's 1d6 and the extra Radiant from level 5");
          assert.isTrue((attack.otherDamageRolls ?? []).some((r: any) => r.options?.type === "radiant"), "the extra Radiant is the spell's own damage, scaled by dnd5e");
          // Its damage is part of the casting that made the attack, not a cast of its own: no level, its card note no level either
          const added = (attack.addedActivities ?? []).find((a: any) => a.label === "True Strike");
          assert.ok(added, "True Strike's damage is added to the attack");
          assert.isUndefined(added.level, "not cast again");
          const notes = game.messages!.contents.filter((m: any) => m.timestamp >= since && m.type === "midi-qol.note").map((m: any) => String(m.system?.html ?? ""));
          assert.isTrue(notes.length > 0 && notes.every(html => html.includes("True Strike") && !html.includes("Cantrip")), `the bonus note names True Strike, no casting level: ${notes}`);
          assert.equal(caster().items.get(weapon.id)?.effects.size, 0, "the weapon is not enchanted");
        });

        it("218.82 True Strike: the weapon's normal type if chosen; the weapon's own attacks afterwards are unchanged", async function () {
          await testMessage("218.82", "True Strike");
          this.timeout(60000);
          rolls();
          const strike = await spell("phbsplTrueStrike");
          const weapon = await trueStrikeCaster();
          const attacks = usesOf(weapon);
          pickChoice("normal");
          await use(strike, "4TlVwMTDg8tqME2z", [orc2()], { choices: { weapon: weapon.uuid } });
          assert.isTrue(await waitFor(() => attacks.length === 1, 8000), "the cast made the attack");
          const types = (attacks[0].damageRolls ?? []).map((r: any) => r.options?.type);
          assert.include(types, "bludgeoning", `the weapon's type: ${types}`);
          const own = await use(caster().items.get(weapon.id), WEAPON, [orc2()]);
          assert.equal(own.attackRoll?.options?.ability, "str", "its own attack uses Strength");
          const ownTypes = (own.damageRolls ?? []).map((r: any) => r.options?.type);
          assert.deepEqual(ownTypes, ["bludgeoning"], `no True Strike damage: ${ownTypes}`);
          assert.notMatch(own.damageRolls[0].formula, /\+ 4\b/, `Strength's +0, not Charisma's: ${own.damageRolls[0].formula}`);
          assert.equal(d6s(own), own.isCritical ? 2 : 1, "only the mace's 1d6");
        });

        it("218.9 Vicious Mockery: the target's next attack roll has Disadvantage, then it ends", async function () {
          await testMessage("218.9", "Vicious Mockery");
          this.timeout(60000);
          rolls(false);
          const mockery = await spell("phbsplViciousMoc");
          await use(mockery, undefined, [orc2()]);
          assert.ok(orc2().actor.effects.find((e: any) => e.name === "Mocked"), "Mocked");
          const [strike] = await made(orc2().actor, [strikeFeat]);
          const first = await use(strike, STRIKE, [getToken(actor1Name)]);
          assert.equal(first.attackRoll?.options?.advantageMode, -1, "Disadvantage");
          assert.isTrue(await waitFor(() => !orc2().actor.effects.find((e: any) => e.name === "Mocked"), 5000), "Mocked ends after the attack");
          const second = await use(strike, STRIKE, [getToken(actor1Name)]);
          assert.equal(second.attackRoll?.options?.advantageMode, 0, "the next is normal");
        });

        it("218.10 Spare the Dying: Stable resets the death saves and ends when the creature is healed", async function () {
          await testMessage("218.10", "Spare the Dying");
          this.timeout(60000);
          const spare = await spell("phbsplSparetheDy");
          const [heal] = await made(caster(), [healFeat]);
          const dying: any = getActor(actor2Name);
          await dying.update({ "system.attributes.hp.value": 0, "system.attributes.death.success": 1, "system.attributes.death.failure": 2 });
          await use(spare, undefined, [getToken(actor2Name)]);
          const stable = () => dying.effects.find((e: any) => e.statuses.has("stable") && e.origin?.includes(".Item."));
          assert.ok(stable(), "Stable");
          assert.isTrue(await waitFor(() => dying.system.attributes.death.success === 0 && dying.system.attributes.death.failure === 0, 5000), "death saves reset");
          assert.ok(dying.flags["midi-qol"]?.noDeathSaves, "no death saves while stable");
          await use(heal, HEAL, [getToken(actor2Name)]);
          assert.isTrue(await waitFor(() => !stable(), 5000), "healed: no longer Stable");
        });

        it("218.11 Eldritch Blast: one target takes every beam, each its own attack", async function () {
          await testMessage("218.11", "Eldritch Blast beams at one target");
          this.timeout(60000);
          rolls();
          const blast = await threeBeams();
          const names = struck();
          await use(blast, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => names.length >= 3, 10000), `three beams: ${names.join(", ")}`);
          assert.deepEqual(names, [target2Name, target2Name, target2Name]);
        });

        it("218.12 Eldritch Blast: beams shared out; a dropped target's beams are shared again", async function () {
          await testMessage("218.12", "Eldritch Blast beams shared");
          this.timeout(60000);
          rolls();
          const blast = await threeBeams();
          await orc1().actor.update({ "system.attributes.hp.value": 1 });
          // Each share form starts one each on the targets and the rest on the first: Orc1 2, Orc2 1; then Orc2 2
          const forms: string[][] = [];
          sharing(rows => { forms.push(Object.keys(rows)); });
          const names = struck();
          await use(blast, undefined, [orc1(), orc2()]);
          assert.isTrue(await waitFor(() => names.length >= 3, 10000), `three beams: ${names.join(", ")}`);
          assert.equal(forms.length, 2, "asked at the start and when Orc1 dropped");
          assert.includeMembers(forms[0], [target1Name, target2Name]);
          assert.notInclude(forms[1], target1Name, "a dropped creature isn't offered");
          assert.isAbove(forms[1].length, 1, "other creatures in range are offered");
          assert.deepEqual(names, [target1Name, target2Name, target2Name], "Orc1's second beam went to Orc2");
        });

        it("218.13 Eldritch Blast: when every target drops, the beams left can go to a creature added then", async function () {
          await testMessage("218.13", "Eldritch Blast beams to a new target");
          this.timeout(60000);
          rolls();
          const blast = await threeBeams();
          await orc1().actor.update({ "system.attributes.hp.value": 1 });
          sharing(rows => {
            for (const [name, input] of Object.entries(rows)) input.value = name === target2Name ? "2" : "0";
          });
          const names = struck();
          await use(blast, undefined, [orc1()]);
          assert.isTrue(await waitFor(() => names.length >= 3, 10000), `three beams: ${names.join(", ")}`);
          assert.deepEqual(names, [target1Name, target2Name, target2Name], "Orc2, not targeted, took the two beams left");
        });

        it("218.142 Eldritch Blast: the beams left are offered by what the attacker sees, not by what a token the GM has selected sees", async function () {
          await testMessage("218.142", "leftover beams follow the attacker's sight");
          this.timeout(60000);
          rolls();
          const scene: any = canvas!.scene;
          const watcher = (canvas!.tokens!.placeables as any[]).find(t => t.name === "actor3");
          if (!watcher?.document.sight.enabled) return this.skip();
          // A wall between the selected token and Orc2 that is not between the caster and Orc2
          const [wall] = await scene.createEmbeddedDocuments("Wall", [{ c: [watcher.document.x - 400, watcher.document.y - 50, watcher.document.x + 500, watcher.document.y - 50] }]);
          cleanup.push(async () => { canvas!.tokens!.releaseAll(); if (scene.walls.has(wall.id)) await wall.delete(); });
          watcher.control({ releaseOthers: true });
          await wait(600);
          assert.isFalse(orc2().visible, "the precondition: with that token selected, the GM's view does not show Orc2");
          const blast = await threeBeams();
          await orc1().actor.update({ "system.attributes.hp.value": 1 });
          let offered: string[] = [];
          sharing(rows => {
            offered = Object.keys(rows);
            for (const [name, input] of Object.entries(rows)) input.value = name === target2Name ? "2" : "0";
          });
          const names = struck();
          await use(blast, undefined, [orc1()]);
          assert.isTrue(await waitFor(() => names.length >= 3, 10000), `three beams: ${names.join(", ")} (offered: ${offered.join(", ")})`);
          assert.include(offered, target2Name, "Orc2, which the caster sees, is offered");
          assert.deepEqual(names, [target1Name, target2Name, target2Name], "and takes the two beams left");
        });

        it("218.143 Mass Cure Wounds: the caster chooses up to six creatures in the sphere; only those are healed", async function () {
          await testMessage("218.143", "Mass Cure Wounds");
          this.timeout(60000);
          const ally = getToken(actor2Name) as any;
          for (const token of [ally, orc2()]) {
            const { max } = token.actor.system.attributes.hp;
            await token.actor.update({ "system.attributes.hp.value": max - 30 });
            cleanup.push(() => token.actor.update({ "system.attributes.hp.value": max }));
          }
          const cure = await spell("phbsplMassCureWo");
          let seen: { start: string[] } | undefined;
          const hook = Hooks.on("renderTargetConfirmationDialog" as any, async (app: any) => {
            if (seen) return;
            seen = { start: [...game.user!.targets].map((t: any) => t.name) };
            await wait(200);
            // The caster keeps its ally, not the Orc
            for (const token of [...game.user!.targets]) token.setTarget(false, { releaseOthers: false });
            ally.setTarget(true, { releaseOthers: false });
            await wait(200);
            (app.element.querySelector('button[data-action="roll"]') as HTMLButtonElement)?.click();
          });
          cleanup.push(() => Hooks.off("renderTargetConfirmationDialog" as any, hook));
          placeAt(orc2());
          // As a player casts it: no targets given, the sphere's creatures confirmed
          updateUserTargets([]);
          const activity = ((await fromUuid(cure.uuid)) as any).system.activities.contents[0];
          const workflow = await midi().completeActivityUse(activity, { consume: { spellSlot: false }, midiOptions: { workflowOptions: { autoRollDamage: "always", fastForwardDamage: true } } }, { configure: false }, {});
          await wait(800);
          assert.ok(seen, "asked which creatures in the sphere, after it is placed");
          assert.include(seen!.start, target2Name, "the creatures in it to start with");
          assert.deepEqual(workflow.targets.documents.map((t: any) => t.name), [actor2Name], "the creatures chosen");
          assert.isAbove(hp(ally), ally.actor.system.attributes.hp.max - 30, "the ally is healed");
          assert.equal(hp(orc2()), orc2().actor.system.attributes.hp.max - 30, "the Orc left out is not");
        });

        /** The spell's activity used at a slot level on these targets */
        async function castAt(item: any, level: number, targets: any[], activityId?: string): Promise<any> {
          const fresh: any = await fromUuid(item.uuid);
          const activity = activityId ? fresh.system.activities.get(activityId) : fresh.system.activities.contents[0];
          const workflow = await midi().completeActivityUse(activity, { consume: { spellSlot: false }, midiOptions: { spellLevel: level, targetUuids: targets.map(t => t.document.uuid),
            workflowOptions: { targetConfirmation: "none", autoRollDamage: "always", fastForwardDamage: true } } }, { configure: false }, {});
          await wait(800);
          return workflow;
        }

        it("218.144 Darkvision: the creature touched has Darkvision 150 feet", async function () {
          await testMessage("218.144", "Darkvision");
          this.timeout(30000);
          const ally = getToken(actor2Name) as any;
          await castAt(await spell("phbsplDarkvision"), 2, [ally]);
          assert.isTrue(await waitFor(() => !!effectNamed(ally, "Darkvision"), 5000), "the effect");
          assert.equal(ally.actor.system.attributes.senses.ranges.darkvision, 150);
        });

        it("218.145 Jump: one more creature for each slot level above 1", async function () {
          await testMessage("218.145", "Jump");
          this.timeout(30000);
          const ally = getToken(actor2Name) as any;
          const workflow = await castAt(await spell("phbsplJump000000"), 2, [casterToken(), ally]);
          assert.sameMembers(workflow.targets.documents.map((t: any) => t.name), [actor1Name, actor2Name], "two creatures at level 2");
          assert.isTrue(await waitFor(() => !!effectNamed(casterToken(), "Jump") && !!effectNamed(ally, "Jump"), 5000), "each has the effect");
        });

        it("218.146 Animal Messenger: the message is carried for the spell's duration at the slot used (72 hours at level 3)", async function () {
          await testMessage("218.146", "Animal Messenger");
          this.timeout(30000);
          rolls(false);
          await castAt(await spell("phbsplAnimalMess"), 3, [orc2()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Carrying Message"), 5000), "a failed save: the effect");
          const { value, units } = effectNamed(orc2(), "Carrying Message")._source.duration;
          const seconds = Number(value) * ({ seconds: 1, minutes: 60, hours: 3600, days: 86400 } as Record<string, number>)[units];
          assert.equal(seconds, 72 * 3600, `${value} ${units}`);
        });

        it("218.147 Zone of Truth: a creature in the zone as it is made, or entering it, saves; a failure lasts while it stays in the zone", async function () {
          await testMessage("218.147", "Zone of Truth");
          this.timeout(60000);
          rolls(false);
          keepPlace(orc2());
          const zone = await spell("phbsplZoneofTrut");
          placeAt(orc1());
          keepPlace(orc1());
          await use(zone, "mqsZoneTruthArea", []);
          assert.isTrue(await waitFor(() => !!effectNamed(orc1(), "Cannot Lie"), 8000), "Orc1, inside as it is made, fails and can't lie");
          assert.notOk(effectNamed(orc2(), "Cannot Lie"), "Orc2, outside, makes no save");
          // Orc1 walks out: the zone no longer holds it
          const grid = canvas!.grid!.size;
          await orc1().document.update({ x: orc1().document.x - 5 * grid }, { animate: false });
          assert.isTrue(await waitFor(() => !effectNamed(orc1(), "Cannot Lie"), 8000), "leaving the zone ends it");
          // Orc2 walks in
          const centre = { x: orc1().document.x + 5 * grid, y: orc1().document.y };
          await orc2().document.update(centre, { animate: false });
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Cannot Lie"), 8000), "entering, Orc2 saves and fails");
        });

        it("218.148 Prayer of Healing: heals, and a creature it healed can't be healed by it again until a Long Rest", async function () {
          await testMessage("218.148", "Prayer of Healing");
          this.timeout(60000);
          const ally = getToken(actor2Name) as any;
          const { max } = ally.actor.system.attributes.hp;
          await ally.actor.update({ "system.attributes.hp.value": max - 30 });
          cleanup.push(() => ally.actor.update({ "system.attributes.hp.value": max }));
          const prayer = await spell("phbsplPrayerofHe");
          await castAt(prayer, 2, [ally]);
          const healed = hp(ally);
          assert.isAbove(healed, max - 30, "healed");
          assert.isTrue(await waitFor(() => !!effectNamed(ally, "Healed by Prayer"), 5000), "marked");
          await ally.actor.update({ "system.attributes.hp.value": max - 30 });
          const again = await castAt(prayer, 2, [ally]);
          assert.notInclude(again?.targets?.documents?.map((t: any) => t.name) ?? [], actor2Name, "not a target again");
          assert.equal(hp(ally), max - 30, "so not healed again");
          await ally.actor.longRest({ dialog: false, chat: false, newDay: false });
          assert.isTrue(await waitFor(() => !effectNamed(ally, "Healed by Prayer"), 5000), "a Long Rest ends the mark");
        });

        /** Hallow's tests: a 10-foot Hallow three squares east of Skeleton1 (resized by hand from 60 feet) */
        async function hallowAt(activityId: string, choices: object, { orc2Inside = false } = {}): Promise<{ x0: number, y0: number, size: number, region: any }> {
          const hallow = await spell("phbsplHallow0000");
          keepPlace(skeleton());
          keepPlace(orc2());
          const size = canvas!.grid!.size;
          const { x: x0, y: y0 } = skeleton().document;
          const before = new Set(canvas!.scene!.regions.map((r: any) => r.id));
          // Orc2 already where the area will be: its first entry comes as the area appears
          if (orc2Inside) await orc2().document.update({ x: x0 + 3 * size, y: y0 + size }, { animate: false, teleport: true });
          placeAt({ document: { x: x0 + 3 * size, y: y0 } }, 2);
          await use(hallow, activityId, [], { choices });
          await wait(1000);
          const region: any = canvas!.scene!.regions.find((r: any) => !before.has(r.id));
          assert.ok(region, "the Hallow is placed");
          assert.equal(region.shapes[0].radius, 2 * size, "at the size it was placed at");
          // Orc2 waits beside Skeleton1, outside
          if (!orc2Inside) await orc2().document.update({ x: x0, y: y0 + size }, { animate: false, teleport: true });
          await wait(300);
          return { x0, y0, size, region };
        }
        const walk = async (token: any, x: number, y: number) => { await token.document.move([{ x, y }], { animate: false }); await wait(1200); };
        async function givenBy(token: any, by: any, name: string, status: string): Promise<any> {
          const [source] = await made(by, [{ name: `${name} source`, type: "feat", img: "icons/svg/aura.svg" }]);
          const [effect] = await token.actor.createEmbeddedDocuments("ActiveEffect", [{ name, img: "icons/svg/aura.svg", statuses: [status], origin: source.uuid }]);
          cleanup.push(() => token.actor.effects.get(effect.id)?.delete());
          return effect;
        }

        it("218.149 Hallow's ward: a creature of a chosen type can't walk in; inside, Charmed or Frightened by one isn't, by anyone else is; leaving, the conditions come back", async function () {
          await testMessage("218.149", "Hallow ward");
          this.timeout(60000);
          const { x0, y0, size } = await hallowAt("dnd5eactivity000", { ward: ["undead"], extra: "peacefulRest", affects: [], damageType: "" });
          await walk(skeleton(), x0 + 2 * size, y0);
          assert.equal(skeleton().document.x, x0, "Skeleton1, Undead, turned back at the edge");
          const human = await givenBy(orc2(), caster(), "218 Charmed by a Human", "charmed");
          await walk(orc2(), x0 + 3 * size, y0 + size);
          assert.equal(orc2().document.x, x0 + 3 * size, "Orc2 walks in");
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Hallowed Ground"), 5000), "on hallowed ground");
          assert.isTrue(orc2().actor.statuses.has("charmed"), "Charmed by a Human: still Charmed");
          assert.notOk(effectNamed(orc2(), "Hallowed Ward"), "no ward against a Human");
          // Frightened by the Undead while inside
          await givenBy(orc2(), skeleton().actor, "218 Frightened by the Undead", "frightened");
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Hallowed Ward"), 5000), "warded");
          assert.isTrue(await waitFor(() => !orc2().actor.statuses.has("frightened"), 5000), "not Frightened by the Undead inside");
          await walk(orc2(), x0, y0 + size);
          assert.isTrue(await waitFor(() => !effectNamed(orc2(), "Hallowed Ward") && !effectNamed(orc2(), "Hallowed Ground"), 5000), "leaving ends what the Hallow gave");
          assert.isTrue(orc2().actor.statuses.has("frightened"), "Frightened again outside");
          // Already Frightened by the Undead as it walks in
          await human.delete();
          await walk(orc2(), x0 + 3 * size, y0 + size);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Hallowed Ward"), 5000), "warded on entering");
          assert.isFalse(orc2().actor.statuses.has("frightened"), "not Frightened inside");
          assert.ok(effectNamed(orc2(), "218 Frightened by the Undead"), "the condition is kept, for leaving");
        });

        it("218.150 Hallow's Resistance: the chosen types have Resistance to the chosen damage type while inside", async function () {
          await testMessage("218.150", "Hallow Resistance");
          this.timeout(60000);
          const { x0, y0, size } = await hallowAt("dnd5eactivity000", { ward: [], extra: "resistance", affects: ["humanoid"], damageType: "fire" });
          await walk(orc2(), x0 + 3 * size, y0 + size);
          assert.isTrue(await waitFor(() => orc2().actor.system.traits.dr.value.has("fire"), 5000), "Orc2, a Humanoid, resists fire inside");
          await walk(skeleton(), x0 + 2 * size, y0);
          assert.isTrue(await waitFor(() => !!effectNamed(skeleton(), "Hallowed Ground"), 5000), "Skeleton1 walks in");
          assert.notOk(effectNamed(skeleton(), "Hallow: Resistance"), "an Undead doesn't resist");
          await walk(orc2(), x0, y0 + size);
          assert.isTrue(await waitFor(() => !orc2().actor.system.traits.dr.value.has("fire"), 5000), "outside, no Resistance");
        });

        it("218.152 Hallow on creatures already inside: the extra effect follows the cast's choices as the area appears", async function () {
          await testMessage("218.152", "Hallow already inside");
          this.timeout(60000);
          await hallowAt("dnd5eactivity000", { ward: [], extra: "resistance", affects: ["humanoid"], damageType: "fire" }, { orc2Inside: true });
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Hallowed Ground"), 5000), "Orc2, inside as it appears, is on hallowed ground");
          assert.isTrue(await waitFor(() => orc2().actor.system.traits.dr.value.has("fire"), 5000), "and, a Humanoid, resists fire");
        });

        it("218.151 Hallow (Daylight) and (Darkness): a light, or a darkness source, that stops at the area's edge", async function () {
          await testMessage("218.151", "Hallow light");
          this.timeout(60000);
          for (const [activityId, negative] of [["mqsHallowDaylght", false], ["mqsHallowDarknss", true]] as const) {
            const { x0, y0, size, region } = await hallowAt(activityId, { ward: ["undead"] });
            assert.isTrue(await waitFor(() => !!canvas!.scene!.lights.find((l: any) => l.flags?.["midi-qol"]?.regionLight === region.uuid), 5000), `${activityId}: its light`);
            const light: any = canvas!.scene!.lights.find((l: any) => l.flags?.["midi-qol"]?.regionLight === region.uuid);
            assert.equal(!!light.config.negative, negative, `${activityId}: ${negative ? "darkness" : "light"}`);
            assert.isAtLeast(light.config.bright, 60, "60 feet of it");
            await waitFor(() => !!light.object?.lightSource?.shape?.points?.length, 3000);
            const points: number[] = light.object.lightSource.shape.points;
            const [cx, cy] = [x0 + 3 * size + 50, y0 + 50];
            let far = 0;
            for (let i = 0; i < points.length; i += 2) far = Math.max(far, Math.hypot(points[i] - cx, points[i + 1] - cy));
            assert.isAtMost(far, 2 * size + 2, `${activityId}: it stops at the 10-foot edge (${Math.round(far)} px from the centre)`);
            await region.delete();
          }
        });

        it("218.14 Charm Person: Advantage in combat; Charmed ends when the caster damages it", async function () {
          await testMessage("218.14", "Charm Person");
          this.timeout(60000);
          rolls(false);
          const charm = await spell("phbsplCharmPerso");
          const [hurt] = await made(caster(), [damageFeat("1", "bludgeoning")]);
          await use(charm, undefined, [orc2()]);
          assert.ok(orc2().actor.statuses.has("charmed"), "Charmed on a failed save");
          await use(hurt, DAMAGE, [orc2()]);
          assert.isTrue(await waitFor(() => !orc2().actor.statuses.has("charmed"), 5000), "the caster's damage ends it");
        });

        it("218.15 Command: Grovel knocks a target that fails Prone", async function () {
          await testMessage("218.15", "Command");
          this.timeout(60000);
          rolls(false);
          const cmd = await spell("phbsplCommand000");
          await use(cmd, undefined, [orc2()], { choices: { command: "grovel" } });
          assert.isTrue(await waitFor(() => orc2().actor.statuses.has("prone"), 5000), "Prone");
        });

        it("218.16 Dissonant Whispers: a target that fails moves its Speed away", async function () {
          await testMessage("218.16", "Dissonant Whispers");
          this.timeout(60000);
          rolls(false);
          keepPlace(orc2());
          const whispers = await spell("phbsplDissonantW");
          const before = feet(casterToken(), orc2());
          await use(whispers, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => feet(casterToken(), orc2()) >= before + 20, 8000), `moved away: ${before} -> ${feet(casterToken(), orc2())} ft`);
        });

        it("218.17 Divine Smite: 1d8 more against an Undead, none against an Orc", async function () {
          await testMessage("218.17", "Divine Smite");
          this.timeout(60000);
          rolls();
          const smite = await spell("phbsplDivineSmit");
          const orc = await use(smite, "dnd5eactivity200", [orc1()]);
          const undead = await use(smite, "dnd5eactivity200", [skeleton()]);
          assert.equal(damageOf(orc), 16, "2d8 against the Orc");
          assert.equal(damageOf(undead), 24, "3d8 against the Skeleton");
        });

        it("218.18 Faerie Fire: an outlined creature sheds light and attacks against it have Advantage", async function () {
          await testMessage("218.18", "Faerie Fire");
          this.timeout(60000);
          rolls(false);
          const fire = await spell("phbsplFaerieFire");
          placeAt(orc2());
          await use(fire, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Outlined"), 5000), "Outlined");
          assert.isAtLeast(orc2().document.light.dim, 10, "Dim Light");
          const [strike] = await made(caster(), [strikeFeat]);
          const w = await use(strike, STRIKE, [orc2()]);
          assert.isTrue(!!w?.advantage, "the attack has Advantage");
        });

        it("218.19 Grease: a creature in the square that fails falls Prone", async function () {
          await testMessage("218.19", "Grease");
          this.timeout(60000);
          rolls(false);
          const grease = await spell("phbsplGrease0000");
          const terrain = difficultTerrainOnPlacing();
          placeAt(orc1());
          await use(grease, undefined, [orc1()]);
          assert.isTrue(await waitFor(() => orc1().actor.statuses.has("prone"), 5000), "Prone");
          terrain(orc1());
        });

        it("218.20 Guiding Bolt: the next attack against the target has Advantage, then the effect ends", async function () {
          await testMessage("218.20", "Guiding Bolt");
          this.timeout(60000);
          rolls();
          const bolt = await spell("phbsplGuidingBol");
          const [strike] = await made(caster(), [strikeFeat]);
          await wound(orc1(), -100);
          await use(bolt, undefined, [orc1()]);
          assert.ok(effectNamed(orc1(), "Guiding Bolt"), "Guiding Bolt on the target");
          const first = await use(strike, STRIKE, [orc1()]);
          assert.isTrue(!!first?.advantage, "the next attack has Advantage");
          assert.isTrue(await waitFor(() => !effectNamed(orc1(), "Guiding Bolt"), 5000), "used up");
        });

        it("218.21 Heroism: Temporary Hit Points equal to the caster's spellcasting modifier at the target's turn start", async function () {
          await testMessage("218.21", "Heroism");
          this.timeout(60000);
          const heroism = await spell("phbsplHeroism000");
          const ally: any = getToken(actor2Name);
          await use(heroism, undefined, [ally]);
          await ally.actor.update({ "system.attributes.hp.temp": 0 });
          const mod = caster().system.attributes.spell.mod;
          const combat = await combatOf(casterToken(), ally);
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => ally.actor.system.attributes.hp.temp === mod, 8000), `temp ${ally.actor.system.attributes.hp.temp}, mod ${mod}`);
          cleanup.push(() => ally.actor.update({ "system.attributes.hp.temp": 0 }));
        });

        it("218.22 Hideous Laughter: damage brings a save, which ends it on a success", async function () {
          await testMessage("218.22", "Hideous Laughter");
          this.timeout(60000);
          rolls(false);
          const laughter = await spell("phbsplTashasHide");
          const [hurt] = await made(caster(), [damageFeat("1", "bludgeoning")]);
          await use(laughter, undefined, [orc2()]);
          assert.ok(effectNamed(orc2(), "Uncontrollable Laughter"), "laughing");
          rolls(true);
          await use(hurt, DAMAGE, [orc2()]);
          assert.isTrue(await waitFor(() => !effectNamed(orc2(), "Uncontrollable Laughter"), 8000), "the save ends it");
        });

        it("218.23 Hunter's Mark: the caster's hits on the marked creature deal 1d6 Force more", async function () {
          await testMessage("218.23", "Hunter's Mark");
          this.timeout(60000);
          rolls();
          const mark = await spell("phbsplHuntersMar");
          const [strike] = await made(caster(), [strikeFeat]);
          await wound(orc1(), -100);
          await use(mark, "vxr2JKuQ3jyMDTwb", [orc1()]);
          assert.ok(effectNamed(orc1(), "Hunter's Mark"), "marked");
          const before = hp(orc1());
          await use(strike, STRIKE, [orc1()]);
          assert.isTrue(await waitFor(() => before - hp(orc1()) >= 7, 5000), `took ${before - hp(orc1())}: 1 and the mark's d6`);
        });

        it("218.24 Ice Knife: the shard explodes on the target and each creature within 5 feet of it, the caster too", async function () {
          await testMessage("218.24", "Ice Knife");
          this.timeout(60000);
          rolls(false);
          const knife = await spell("phbsplIceKnife00");
          const near = [orc2(), ...canvas!.tokens!.placeables.filter((t: any) => t !== orc2() && t.actor && feet(t, orc2()) <= 5)];
          assert.include(near, casterToken(), "the caster is within 5 feet of Orc2");
          const was = near.map(hp);
          await use(knife, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => near.every((t, i) => hp(t) < was[i]), 8000), `cold damage on ${near.map((t: any) => t.name).join(", ")}`);
        });

        it("218.76 Animal Friendship: only a Beast can be targeted; a Beast that fails is Charmed", async function () {
          await testMessage("218.76", "Animal Friendship");
          this.timeout(60000);
          rolls(false);
          const friendship = await spell("phbsplAnimalFrie");
          const w = await use(friendship, undefined, [orc2()]);
          assert.equal(w?.targets?.size ?? 0, 0, "a humanoid isn't a target");
          assert.isFalse(orc2().actor.statuses.has("charmed"), "nor charmed");
          const type = orc1().actor.system.details.type.value;
          await orc1().actor.update({ "system.details.type.value": "beast" });
          cleanup.push(() => orc1().actor.update({ "system.details.type.value": type }));
          await use(friendship, undefined, [orc1()]);
          assert.isTrue(await waitFor(() => orc1().actor.statuses.has("charmed"), 5000), "the Beast is charmed");
        });

        it("218.77 Calm Emotions: only the Humanoids in the sphere are affected", async function () {
          await testMessage("218.77", "Calm Emotions");
          this.timeout(60000);
          // Every save made: no effect to choose
          rolls();
          keepPlace(skeleton());
          const sk = skeleton().document;
          await sk.update({ x: orc2().document.x + canvas!.grid!.size, y: orc2().document.y }, { animate: false, teleport: true });
          await wait(500);
          const calm = await spell("phbsplCalmEmotio");
          placeAt(orc2());
          const w = await use(calm, undefined, []);
          const targets = [...(w?.targets ?? [])].map((t: any) => t.name);
          assert.include(targets, orc2().name, "Orc2 (a Humanoid) is affected");
          assert.notInclude(targets, skeleton().name, "the Skeleton (Undead), in the sphere too, is not");
        });

        it("218.78 Dissonant Whispers: a target that fails spends its Reaction to flee; one with no Reaction left stays", async function () {
          await testMessage("218.78", "Dissonant Whispers");
          this.timeout(60000);
          const rules = midi().configSettings();
          const enforced = rules.enforceReactions;
          rules.enforceReactions = "all";
          cleanup.push(() => { rules.enforceReactions = enforced; });
          rolls(false);
          keepPlace(orc1());
          keepPlace(orc2());
          // A Reaction is tracked only in a started combat
          const [combat] = await Combat.createDocuments([{ scene: canvas!.scene!.id, active: true }] as any) as any[];
          cleanup.push(() => combat.delete());
          await combat.createEmbeddedDocuments("Combatant", [casterToken(), orc1(), orc2()].map((t: any, i: number) => ({ tokenId: t.id, sceneId: canvas!.scene!.id, actorId: t.document.actorId, initiative: 20 - i })));
          await combat.startCombat();
          const whispers = await spell("phbsplDissonantW");
          const before = feet(casterToken(), orc2());
          await use(whispers, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => feet(casterToken(), orc2()) > before, 8000), `Orc2 fled: ${before} -> ${feet(casterToken(), orc2())} ft`);
          assert.isTrue(midi().hasUsedReaction(orc2().actor), "Orc2's Reaction is spent");
          await midi().setReactionUsed(orc1().actor);
          const start = feet(casterToken(), orc1());
          await use(whispers, undefined, [orc1()]);
          await wait(1500);
          assert.equal(feet(casterToken(), orc1()), start, "Orc1, its Reaction already spent, stays");
        });

        it("218.79 Mage Armor: a shield doesn't end it; equipping armor does", async function () {
          await testMessage("218.79", "Mage Armor");
          this.timeout(60000);
          const mageArmor = await spell("phbsplMageArmor0");
          await use(mageArmor, undefined, [casterToken()]);
          assert.ok(effectNamed(casterToken(), "Mage Armor"), "Mage Armor is on");
          const [shield, mail] = await made(caster(), [
            { name: "218 Shield", type: "equipment", system: { type: { value: "shield" }, armor: { value: 2 }, equipped: false } },
            { name: "218 Chain Mail", type: "equipment", system: { type: { value: "heavy" }, armor: { value: 16 }, equipped: false } }]);
          await shield.update({ "system.equipped": true });
          await wait(1000);
          assert.ok(effectNamed(casterToken(), "Mage Armor"), "a shield doesn't end it");
          await mail.update({ "system.equipped": true });
          assert.isTrue(await waitFor(() => !effectNamed(casterToken(), "Mage Armor"), 5000), "armor ends it");
        });

        it("218.80 Daylight (Object): the light's emanation is on the creature given or targeted before the cast, and follows it", async function () {
          await testMessage("218.80", "Daylight on an object");
          this.timeout(60000);
          const daylight = await spell("phbsplDaylight00");
          const cast = async (how: () => Promise<unknown>) => {
            const before = new Set(canvas!.scene!.regions.map((r: any) => r.id));
            await how();
            const made = () => canvas!.scene!.regions.find((r: any) => !before.has(r.id));
            assert.isTrue(await waitFor(() => !!made()?.attachment?.token, 8000), `an attached area: ${JSON.stringify(canvas!.scene!.regions.filter((r: any) => !before.has(r.id)).map((r: any) => [r.name, r.attachment?.token?.id ?? r.attachment?.token ?? null]))}`);
            const region: any = made();
            cleanup.push(() => region.delete());
            assert.equal(region.attachment.token?.id ?? region.attachment.token, orc1().document.id, "it follows Orc1");
            assert.equal(region.behaviors.contents.filter((b: any) => b.type === "midi-qol.regionLight").length, 1, "it gives light");
            await region.delete();
          };
          // Given its target (a rule, a macro): the area doesn't auto-target, so the given target is kept
          await cast(() => use(daylight, "mqsDaylightObjct", [orc1()]));
          // Cast as a player does, Orc1 targeted first
          orc1().setTarget(true, { releaseOthers: true });
          cleanup.push(() => orc1().setTarget(false));
          await cast(async () => (await fromUuid(daylight.uuid) as any).system.activities.get("mqsDaylightObjct").use({ consume: { spellSlot: false } }, { configure: false }, {}));
        });

        it("218.81 Arcane Vigor: the chosen number of the largest Hit Point Dice are rolled and spent, healing their total plus the spellcasting modifier", async function () {
          await testMessage("218.81", "Arcane Vigor");
          this.timeout(60000);
          const classes = caster().items.filter((i: any) => i.type === "class");
          assert.isAbove(classes.length, 0, "the caster has a class");
          const largest = classes.sort((a: any, b: any) => Number(b.system.hd.denomination.slice(1)) - Number(a.system.hd.denomination.slice(1)))[0];
          const spent = largest.system.hd.spent;
          await largest.update({ "system.hd.spent": 0 });
          cleanup.push(() => largest.update({ "system.hd.spent": spent }));
          assert.isAtLeast(largest.system.hd.value, 2, "two of the largest dice left");
          await wound(casterToken(), 40);
          rolls();
          const vigor = await spell("phbsplArcaneVigo");
          const mod = vigor.system.activities.contents[0].getRollData().mod;
          const face = Number(largest.system.hd.denomination.slice(1));
          const before = hp(casterToken());
          await use(vigor, undefined, [], { choices: { dice: "2" } });
          assert.isTrue(await waitFor(() => hp(casterToken()) === before + 2 * face + mod, 8000), `healed ${hp(casterToken()) - before}, expected 2d${face} (high) + ${mod}`);
          assert.equal(caster().items.get(largest.id).system.hd.spent, 2, "two dice spent");
        });

        it("218.25 Protection from Evil and Good: an Undead attacks the protected creature with Disadvantage", async function () {
          await testMessage("218.25", "Protection from Evil and Good");
          this.timeout(60000);
          const protection = await spell("phbEvilAndGoodPr");
          await use(protection, undefined, [casterToken()]);
          const [strike] = await made(skeleton().actor, [strikeFeat]);
          const w = await use(strike, STRIKE, [casterToken()]);
          assert.isTrue(!!w?.disadvantage, "the Skeleton's attack has Disadvantage");
        });

        it("218.83 Protection from Evil and Good: a player character whose species is a Fey attacks with Disadvantage (its type, not its species' name)", async function () {
          await testMessage("218.83", "Protection from Evil and Good, a Fey character");
          this.timeout(60000);
          // Dice high: the Humanoid's strike hits the protected caster for 1, and the caster's concentration save (DC 10 at
          // +0) must be made, or the protection is gone before the Fey attacks (9 or less on that d20: 2 runs in 5)
          rolls();
          const attacker: any = getActor(actor2Name);
          const protection = await spell("phbEvilAndGoodPr");
          await use(protection, undefined, [casterToken()]);
          const [strike] = await made(attacker, [strikeFeat]);
          const plain = await use(strike, STRIKE, [casterToken()]);
          assert.isFalse(!!plain?.disadvantage, "as a Humanoid: no Disadvantage");
          assert.ok(effectNamed(casterToken(), "Protected"), "the caster, hit, keeps its concentration and the protection");
          const species = attacker._source.system.details.race;
          const [fairy] = await made(attacker, [{ name: "218 Fairy", type: "race", system: { type: { value: "fey" } } }]);
          cleanup.push(() => attacker.update({ "system.details.race": species }));
          // The species is the character's once its sheet field names it (dnd5e sets that after the item is made)
          if (attacker._source.system.details.race !== fairy.id) await attacker.update({ "system.details.race": fairy.id });
          assert.isTrue(await waitFor(() => attacker.system.details.type?.value === "fey" && attacker.system.details.race?.id === fairy.id, 5000), "its species makes it a Fey");
          const w = await use(strike, STRIKE, [casterToken()]);
          assert.isTrue(!!w?.disadvantage, "the Fey character's attack has Disadvantage");
        });

        it("218.26 Searing Smite: fire damage at the target's turn start, then a save that ends it", async function () {
          await testMessage("218.26", "Searing Smite");
          this.timeout(60000);
          const smite = await spell("phbsplSearingSmi");
          await wound(orc2(), -100);
          rolls();
          await use(smite, "M4KS57lcf4K6fUMU", [orc2()]);
          assert.ok(effectNamed(orc2(), "Seared"), "Seared");
          const before = hp(orc2());
          const combat = await combatOf(casterToken(), orc2());
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => hp(orc2()) < before && !effectNamed(orc2(), "Seared"), 8000), `burned ${before - hp(orc2())}, then saved`);
        });

        it("218.27 Shield: Magic Missile deals no damage", async function () {
          await testMessage("218.27", "Shield");
          this.timeout(60000);
          const shieldSpell = await spell("phbsplShield0000", getActor(actor2Name) as any);
          const ally: any = getToken(actor2Name);
          await use(shieldSpell, undefined, [ally]);
          const missile = await spell("phbsplMagicMissi");
          const before = hp(ally);
          await use(missile, undefined, [ally], { choices: { darts: { [ally.document.uuid]: 3 } } });
          await wait(1000);
          assert.equal(hp(ally), before, "no damage");
        });

        it("218.28 Thunderwave: a creature that fails is pushed 10 feet away", async function () {
          await testMessage("218.28", "Thunderwave");
          this.timeout(60000);
          rolls(false);
          keepPlace(orc1());
          const wave = await spell("phbsplThunderwav");
          const before = feet(casterToken(), orc1());
          const start = { document: { x: orc1().document.x, y: orc1().document.y } };
          placeAt(orc1());
          await use(wave, undefined, [orc1()]);
          // 10 feet moved, away from the caster: the distance from the caster grows by less when the Orc is off the caster's row
          assert.isTrue(await waitFor(() => feet(start, orc1()) >= 10 && feet(casterToken(), orc1()) > before, 8000),
            `pushed: moved ${feet(start, orc1())} ft, ${before} -> ${feet(casterToken(), orc1())} ft from the caster`);
        });

        it("218.29 Divine Smite: offered on a melee hit, cast as part of that hit, its dice doubled by the critical", async function () {
          await testMessage("218.29", "Divine Smite offered on a hit");
          this.timeout(60000);
          rolls();
          await spell("phbsplDivineSmit");
          const slots = caster().system.spells.spell1.value;
          await caster().update({ "system.spells.spell1.value": Math.max(1, slots) });
          cleanup.push(() => caster().update({ "system.spells.spell1.value": slots }));
          // Offered in the bonus prompt on the hit's damage roll; added to the hit (an added activity), not cast apart
          takeBonus("Divine Smite");
          const [strike] = await made(caster(), [{ ...strikeFeat, name: "218 Melee", system: { activities: { [STRIKE]: { ...strikeFeat.system.activities[STRIKE],
            range: { value: "5", units: "ft" }, attack: { ability: "str", type: { value: "melee", classification: "weapon" } } } } } }]);
          await wound(orc2(), -100);
          const before = hp(orc2());
          const w = await use(strike, STRIKE, [orc2()]);
          assert.isTrue(await waitFor(() => before - hp(orc2()) >= 33, 10000), `took ${before - hp(orc2())}: the hit's 1 and the smite's 4d8`);
          assert.equal(w?.otherDamageTotal, 32, "the smite's damage is the hit's other damage, on its card");
          assert.equal(caster().system.spells.spell1.value, Math.max(1, slots) - 1, "a 1st-level slot spent");
        });

        it("218.75 Divine Smite offered on a hit against an Undead: one die more than against another creature", async function () {
          await testMessage("218.75", "Divine Smite on a hit, against an Undead");
          this.timeout(60000);
          rolls();
          await spell("phbsplDivineSmit");
          const slots = caster().system.spells.spell1.value;
          await caster().update({ "system.spells.spell1.value": Math.max(1, slots) });
          cleanup.push(() => caster().update({ "system.spells.spell1.value": slots }));
          takeBonus("Divine Smite");
          const [strike] = await made(caster(), [{ ...strikeFeat, name: "218 Melee", system: { activities: { [STRIKE]: { ...strikeFeat.system.activities[STRIKE],
            range: { value: "5", units: "ft" }, attack: { ability: "str", type: { value: "melee", classification: "weapon" } } } } } }]);
          placeAt(skeleton());
          await wound(skeleton(), -100);
          const before = hp(skeleton());
          const w = await use(strike, STRIKE, [skeleton()]);
          assert.isTrue(await waitFor(() => before - hp(skeleton()) >= 49, 10000), `took ${before - hp(skeleton())}: the hit's 1 and the smite's 6d8`);
          assert.equal(w?.otherDamageTotal, 48, "3d8 against an Undead, doubled by the critical: one die more than against the Orc");
        });

        // 2nd level
        const meleeStrike = () => ({ ...strikeFeat, name: "218 Melee", system: { activities: { [STRIKE]: { ...strikeFeat.system.activities[STRIKE],
          range: { value: "5", units: "ft" }, attack: { ability: "str", type: { value: "melee", classification: "weapon" } } } } } });
        /** The caster's next turn, then the target's turn end */
        async function targetTurnEnds(token: any) {
          const combat = await combatOf(casterToken(), token);
          await combat.nextTurn();
          await combat.nextTurn();
        }

        it("218.30 Acid Arrow: a hit burns again at the end of the target's next turn; a miss splashes half", async function () {
          await testMessage("218.30", "Acid Arrow");
          this.timeout(60000);
          const arrow = await spell("phbsplMelfsAcidA");
          await wound(orc2(), -100);
          rolls(false);
          let before = hp(orc2());
          await use(arrow, "UvDr2eESFyDiTwTX", [orc2()]);
          assert.isTrue(await waitFor(() => hp(orc2()) < before, 5000), `a miss splashes: ${before} -> ${hp(orc2())}`);
          rolls(true);
          await use(arrow, "UvDr2eESFyDiTwTX", [orc2()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Lingering Acid"), 5000), "lingering acid on a hit");
          before = hp(orc2());
          await targetTurnEnds(orc2());
          assert.isTrue(await waitFor(() => hp(orc2()) < before && !effectNamed(orc2(), "Lingering Acid"), 8000), `burns at its turn end: ${before} -> ${hp(orc2())}`);
        });

        it("218.31 Blur: attacks against the caster have Disadvantage", async function () {
          await testMessage("218.31", "Blur");
          this.timeout(60000);
          const blur = await spell("phbsplBlur000000");
          await use(blur, undefined, [casterToken()]);
          assert.isTrue(await waitFor(() => !!effectNamed(casterToken(), "Blurred"), 5000), "Blurred");
          const [strike] = await made(orc2().actor, [strikeFeat]);
          const w = await use(strike, STRIKE, [casterToken()]);
          assert.isTrue(!!w?.disadvantage, "Orc2 attacks with Disadvantage");
        });

        it("218.32 Heat Metal: the burned holder fails its save and has Disadvantage on attacks and checks", async function () {
          await testMessage("218.32", "Heat Metal");
          this.timeout(60000);
          rolls(false);
          const heat = await spell("phbsplHeatMetal0");
          await use(heat, "2jWlvr2titPfBMEm", [orc2()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Heated Metal"), 8000), "Heated Metal on a failed save");
          const [strike] = await made(orc2().actor, [strikeFeat]);
          const w = await use(strike, STRIKE, [casterToken()]);
          assert.isTrue(!!w?.disadvantage, "its attack has Disadvantage");
        });

        it("218.33 Hold Person: the target repeats the save at its turn end; a success ends it", async function () {
          await testMessage("218.33", "Hold Person");
          this.timeout(60000);
          rolls(false);
          const hold = await spell("phbsplHoldPerson");
          await use(hold, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => orc2().actor.statuses.has("paralyzed"), 5000), "Paralyzed");
          rolls(true);
          await targetTurnEnds(orc2());
          assert.isTrue(await waitFor(() => !orc2().actor.statuses.has("paralyzed"), 8000), "the save at its turn end ends it");
        });

        it("218.34 Protection from Poison: the Poisoned condition ends", async function () {
          await testMessage("218.34", "Protection from Poison");
          this.timeout(60000);
          await orc2().actor.toggleStatusEffect("poisoned", { active: true });
          const protection = await spell("phbsplProtection");
          await use(protection, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => !orc2().actor.statuses.has("poisoned"), 5000), "no longer Poisoned");
          assert.ok(effectNamed(orc2(), "Poison Protection"), "protected");
        });

        it("218.35 Ray of Enfeeblement: a success gives Disadvantage on the target's next attack, then it ends", async function () {
          await testMessage("218.35", "Ray of Enfeeblement");
          this.timeout(60000);
          rolls(true);
          const ray = await spell("phbsplRayofEnfee");
          await use(ray, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Brief Enfeeblement"), 5000), "Brief Enfeeblement on a success");
          assert.notOk(effectNamed(orc2(), "Enervated"), "not Enervated");
          const [strike] = await made(orc2().actor, [strikeFeat]);
          const w = await use(strike, STRIKE, [casterToken()]);
          assert.isTrue(!!w?.disadvantage, "its next attack has Disadvantage");
          assert.isTrue(await waitFor(() => !effectNamed(orc2(), "Brief Enfeeblement"), 5000), "then it ends");
        });

        it("218.36 Scorching Ray: three rays at one creature, each its own attack", async function () {
          await testMessage("218.36", "Scorching Ray");
          this.timeout(60000);
          rolls();
          const ray = await spell("phbsplScorchingR");
          await wound(orc2(), -100);
          const names = struck();
          await use(ray, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => names.length >= 3, 10000), `three rays: ${names.join(", ")}`);
          assert.deepEqual(names, [target2Name, target2Name, target2Name]);
        });

        it("218.37 Shining Smite: offered on a melee hit, its dice doubled by the critical", async function () {
          await testMessage("218.37", "Shining Smite offered on a hit");
          this.timeout(60000);
          rolls();
          await spell("phbsplShiningSmi");
          const slots = caster().system.spells.spell2.value;
          await caster().update({ "system.spells.spell2.value": Math.max(1, slots) });
          cleanup.push(() => caster().update({ "system.spells.spell2.value": slots }));
          takeBonus("Shining Smite");
          const [strike] = await made(caster(), [meleeStrike()]);
          await wound(orc2(), -100);
          const before = hp(orc2());
          await use(strike, STRIKE, [orc2()]);
          assert.isTrue(await waitFor(() => before - hp(orc2()) >= 25, 10000), `took ${before - hp(orc2())}: the hit's 1 and the smite's 4d6`);
          assert.ok(effectNamed(orc2(), "Shining"), "Shining");
        });

        it("218.57 Searing Smite: taken on a hit with a 2nd-level slot, the target is Seared and burns 2d6 at its turn start", async function () {
          await testMessage("218.57", "Searing Smite on a hit, upcast");
          this.timeout(60000);
          rolls();
          await spell("phbsplSearingSmi");
          const slots = { spell1: caster().system.spells.spell1.value, spell2: caster().system.spells.spell2.value };
          await caster().update({ "system.spells.spell1.value": 1, "system.spells.spell2.value": 1 });
          cleanup.push(() => caster().update({ "system.spells.spell1.value": slots.spell1, "system.spells.spell2.value": slots.spell2 }));
          takeBonus("Searing Smite", "spell2");
          const [strike] = await made(caster(), [meleeStrike()]);
          await wound(orc2(), -200);
          const w = await use(strike, STRIKE, [orc2()]);
          assert.equal(w?.otherDamageTotal, 24, "2d6 at 2nd level, doubled by the critical");
          assert.equal(caster().system.spells.spell2.value, 0, "the 2nd-level slot spent");
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Seared"), 5000), "Seared");
          rolls(false);
          const before = hp(orc2());
          const combat = await combatOf(casterToken(), orc2());
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => before - hp(orc2()) === 2, 8000), `burned ${before - hp(orc2())}: 2d6 of ones at the level it was cast`);
        });

        it("218.58 Divine Smite on a hit: 1d8 more against an Undead", async function () {
          await testMessage("218.58", "Divine Smite on an Undead");
          this.timeout(60000);
          rolls();
          await spell("phbsplDivineSmit");
          const slots = caster().system.spells.spell1.value;
          await caster().update({ "system.spells.spell1.value": Math.max(1, slots) });
          cleanup.push(() => caster().update({ "system.spells.spell1.value": slots }));
          takeBonus("Divine Smite");
          // A melee strike with the reach for the Skeleton where it stands
          const reach = meleeStrike();
          reach.system.activities[STRIKE].range = { value: "60", units: "ft" };
          const [strike] = await made(caster(), [reach]);
          await wound(skeleton(), -200);
          const w = await use(strike, STRIKE, [skeleton()]);
          assert.equal(w?.otherDamageTotal, 48, "3d8 against the Skeleton, doubled by the critical");
        });

        it("218.38 Suggestion: the Charmed condition ends when the caster damages the target", async function () {
          await testMessage("218.38", "Suggestion");
          this.timeout(60000);
          rolls(false);
          const suggestion = await spell("phbsplSuggestion");
          const [hurt] = await made(caster(), [damageFeat("1", "bludgeoning")]);
          await use(suggestion, undefined, [orc2()]);
          assert.ok(orc2().actor.statuses.has("charmed"), "Charmed on a failed save");
          await use(hurt, DAMAGE, [orc2()]);
          assert.isTrue(await waitFor(() => !orc2().actor.statuses.has("charmed"), 5000), "the caster's damage ends it");
        });

        it("218.39 See Invisibility: the caster's token sees invisible creatures, so attacking one has no Disadvantage", async function () {
          await testMessage("218.39", "See Invisibility");
          this.timeout(60000);
          // midi's 2024 invisibility rule for this test (the world has it off)
          const rules = midi().configSettings();
          const saved = rules.optionalRules.invisAdvantage;
          rules.optionalRules.invisAdvantage = "RAW2024";
          cleanup.push(() => { rules.optionalRules.invisAdvantage = saved; });
          const [strike] = await made(caster(), [strikeFeat]);
          await orc2().actor.toggleStatusEffect("invisible", { active: true });
          cleanup.push(() => orc2().actor.toggleStatusEffect("invisible", { active: false }));
          const before = await use(strike, STRIKE, [orc2()]);
          assert.isTrue(!!before?.disadvantage, "without the spell: Disadvantage against the invisible Orc2");
          const see = await spell("phbsplSeeInvisib");
          await use(see, undefined, [casterToken()]);
          assert.isTrue(await waitFor(() => !!casterToken().document.detectionModes?.seeInvisibility?.enabled, 5000),
            `See Invisibility detection: ${JSON.stringify(casterToken().document.detectionModes)}`);
          const after = await use(strike, STRIKE, [orc2()]);
          assert.isFalse(!!after?.disadvantage, "with the spell: no Disadvantage");
        });

        it("218.40 Flaming Sphere: a creature that ends its turn beside the sphere takes its fire", async function () {
          await testMessage("218.40", "Flaming Sphere");
          this.timeout(60000);
          rolls(false);
          const sphereSpell = await spell("phbsplFlamingSph");
          const fresh: any = await fromUuid(sphereSpell.uuid);
          const summon = fresh.system.activities.find((a: any) => a.type === "summon");
          const before = new Set(canvas!.scene!.tokens.map((t: any) => t.id));
          // The sphere placed beside Orc2 (east of it)
          await midi().completeActivityUse(summon, { consume: { spellSlot: false }, create: { summons: true },
            summons: { placements: [{ x: orc2().document.x + 100, y: orc2().document.y, elevation: 0 }] },
            midiOptions: { workflowOptions: { targetConfirmation: "none" } } }, { configure: false }, {});
          assert.isTrue(await waitFor(() => canvas!.scene!.tokens.some((t: any) => !before.has(t.id)), 8000), "the sphere appears");
          const sphere: any = canvas!.scene!.tokens.find((t: any) => !before.has(t.id));
          cleanup.push(async () => { const a = sphere.actor; await canvas!.scene!.deleteEmbeddedDocuments("Token", [sphere.id]).catch(() => 0); if (a && !a.isToken) await a.delete().catch(() => 0); });
          await wound(orc2(), -100);
          const hpBefore = hp(orc2());
          const combat = await combatOf(orc2(), casterToken());
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => hp(orc2()) < hpBefore, 10000), `Orc2 burned at its turn end: ${hpBefore} -> ${hp(orc2())}`);
        });

        // 3rd level
        it("218.41 Beacon of Hope: healing the creature receives is the most it can be", async function () {
          await testMessage("218.41", "Beacon of Hope");
          this.timeout(60000);
          rolls(false);
          // Orc2, beside the caster: Cure Wounds is a touch spell
          const beacon = await spell("phbsplBeaconofHo");
          await use(beacon, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Hopeful"), 5000), "Hopeful");
          await orc2().actor.update({ "system.attributes.hp.value": 1 });
          const cure = await spell("phbsplCureWounds");
          const mod = caster().system.attributes.spell.mod;
          await use(cure, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => hp(orc2()) === 1 + 16 + mod, 5000), `healed to ${hp(orc2())}: 2d8 at most (16) + ${mod}`);
        });

        it("218.42 Bestow Curse (attacks): the target's attacks against the caster have Disadvantage, not against others", async function () {
          await testMessage("218.42", "Bestow Curse attacks");
          this.timeout(60000);
          rolls(false);
          const curse = await spell("phbsplBestowCurs");
          await use(curse, "azVyTkiGPeIqMzxu", [orc2()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Cursed Attacks"), 5000), "cursed");
          const [strike] = await made(orc2().actor, [strikeFeat]);
          const atCaster = await use(strike, STRIKE, [casterToken()]);
          assert.isTrue(!!atCaster?.disadvantage, "against the caster: Disadvantage");
          const atOther = await use(strike, STRIKE, [getToken(actor2Name)]);
          assert.isFalse(!!atOther?.disadvantage, "against actor2: none");
        });

        it("218.43 Blink: a 4-6 at the end of the caster's turn makes it Ethereal", async function () {
          await testMessage("218.43", "Blink");
          this.timeout(60000);
          rolls(true);
          const blinkSpell = await spell("phbsplBlink00000");
          await use(blinkSpell, undefined, [casterToken()]);
          assert.isTrue(await waitFor(() => !!effectNamed(casterToken(), "Blinking"), 5000), "Blinking");
          const combat = await combatOf(casterToken(), orc2());
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => caster().statuses.has("ethereal"), 8000), "Ethereal after a high roll");
          // It lasts through the other creature's turn, to the start of the caster's next turn
          await new Promise(resolve => setTimeout(resolve, 1500));
          assert.isTrue(caster().statuses.has("ethereal"), "still Ethereal during Orc2's turn");
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => !caster().statuses.has("ethereal"), 8000), "back at the start of the caster's turn");
        });

        it("218.44 Hypnotic Pattern: a creature that fails is Charmed and Incapacitated until damaged", async function () {
          await testMessage("218.44", "Hypnotic Pattern");
          this.timeout(60000);
          rolls(false);
          const pattern = await spell("phbsplHypnoticPa");
          const [hurt] = await made(caster(), [damageFeat("1", "bludgeoning")]);
          // Centred on Orc1: a caster inside the cube is hypnotized too and loses concentration, ending the spell
          placeAt(orc1());
          await use(pattern, undefined, [orc1()]);
          assert.isTrue(await waitFor(() => orc1().actor.statuses.has("charmed") && orc1().actor.statuses.has("incapacitated"), 5000), "hypnotized");
          await use(hurt, DAMAGE, [orc1()]);
          assert.isTrue(await waitFor(() => !effectNamed(orc1(), "Hypnotized"), 5000), "damage ends it");
        });

        it("218.45 Revivify: a dead creature revives with 1 Hit Point", async function () {
          await testMessage("218.45", "Revivify");
          this.timeout(60000);
          // Orc2, beside the caster: a touch spell
          await orc2().actor.update({ "system.attributes.hp.value": 0 });
          // midi marks a creature at 0 hit points dead itself; added only when it hasn't
          await waitFor(() => orc2().actor.statuses.has("dead"), 2000);
          if (!orc2().actor.statuses.has("dead")) await orc2().actor.toggleStatusEffect("dead", { active: true });
          const revivify = await spell("phbsplRevivify00");
          await use(revivify, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => hp(orc2()) === 1 && !orc2().actor.statuses.has("dead"), 5000), `hp ${hp(orc2())}, dead ${orc2().actor.statuses.has("dead")}`);
        });

        it("218.46 Sleet Storm: a creature in the area that fails falls Prone", async function () {
          await testMessage("218.46", "Sleet Storm");
          this.timeout(60000);
          rolls(false);
          const sleet = await spell("phbsplSleetStorm");
          placeAt(orc1());
          await use(sleet, undefined, [orc1()]);
          assert.isTrue(await waitFor(() => orc1().actor.statuses.has("prone"), 5000), "Prone");
        });

        it("218.47 Slow: the target repeats the save at its turn end; a success ends it", async function () {
          await testMessage("218.47", "Slow");
          this.timeout(60000);
          rolls(false);
          const slowSpell = await spell("phbsplSlow000000");
          placeAt(orc2());
          await use(slowSpell, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Slowed"), 5000), "Slowed");
          rolls(true);
          await targetTurnEnds(orc2());
          assert.isTrue(await waitFor(() => !effectNamed(orc2(), "Slowed"), 8000), "the save ends it");
        });

        it("218.48 Stinking Cloud: a creature starting its turn in the cloud that fails is Poisoned until the end of that turn", async function () {
          await testMessage("218.48", "Stinking Cloud");
          this.timeout(60000);
          rolls(false);
          const cloud = await spell("phbsplStinkingCl");
          placeAt(orc2());
          await use(cloud, "UNmK4NzLyiQsdD1S", []);
          const combat = await combatOf(casterToken(), orc2());
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => orc2().actor.statuses.has("poisoned"), 8000), "Poisoned at its turn start");
          // Until the end of the current turn: gone once Orc2's turn ends
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => !orc2().actor.statuses.has("poisoned"), 5000), "Poisoned ends with Orc2's turn");
        });

        it("218.49 Vampiric Touch: the caster regains half the Necrotic damage dealt", async function () {
          await testMessage("218.49", "Vampiric Touch");
          this.timeout(60000);
          rolls();
          const touch = await spell("phbsplVampiricTo");
          await wound(orc2(), -100);
          await caster().update({ "system.attributes.hp.value": 1 });
          const before = hp(orc2());
          await use(touch, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => before - hp(orc2()) > 0, 5000), "Orc2 took necrotic damage");
          const dealt = before - hp(orc2());
          assert.isTrue(await waitFor(() => hp(casterToken()) === 1 + Math.floor(dealt / 2), 5000), `dealt ${dealt}, caster at ${hp(casterToken())}`);
        });

        it("218.50 Darkness: the area is a darkness source", async function () {
          await testMessage("218.50", "Darkness");
          this.timeout(60000);
          const darknessSpell = await spell("phbsplDarkness00");
          const before = new Set(canvas!.scene!.regions.map((r: any) => r.id));
          placeAt(orc1());
          await use(darknessSpell, undefined, []);
          assert.isTrue(await waitFor(() => canvas!.scene!.regions.some((r: any) => !before.has(r.id)), 5000), "the area is placed");
          const region: any = canvas!.scene!.regions.find((r: any) => !before.has(r.id));
          const light = region.behaviors.find((b: any) => b.type === "midi-qol.regionLight");
          assert.ok(light, `a region light: ${region.behaviors.map((b: any) => b.type).join(", ")}`);
          assert.isTrue(!!light.system.negative, "darkness, not light");
        });

        it("218.51 Hypnotic Pattern: a creature that can't see the pattern is not affected", async function () {
          await testMessage("218.51", "Hypnotic Pattern unseen");
          this.timeout(60000);
          rolls(false);
          await orc1().actor.toggleStatusEffect("blinded", { active: true });
          const pattern = await spell("phbsplHypnoticPa");
          placeAt(orc1());
          await use(pattern, undefined, [orc1()]);
          await wait(1500);
          assert.isFalse(orc1().actor.statuses.has("charmed"), "the Blinded Orc1 is not hypnotized");
        });

        it("218.52 Slow: a slowed creature's somatic spell can fail (made to: it does)", async function () {
          await testMessage("218.52", "Slow somatic failure");
          this.timeout(60000);
          rolls(false);
          const slowSpell = await spell("phbsplSlow000000");
          placeAt(orc2());
          await use(slowSpell, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Slowed"), 5000), "Slowed");
          const [gesture] = await made(orc2().actor, [{ name: "218 Gesture", type: "spell", img: "icons/svg/fire.svg",
            system: { level: 0, properties: ["somatic"], activities: { [HEAL]: healFeat.system.activities[HEAL] } } }]);
          // The one-in-four chance (Math.random in the flag's condition) made to happen
          const random = Math.random;
          Math.random = () => 0.1;
          cleanup.push(() => { Math.random = random; });
          const w = await use(gesture, HEAL, [orc2()]);
          Math.random = random;
          assert.isTrue(!w || !!w.aborted, "the somatic spell fails");
        });

        /**
         * Every creature's items put back after a drop test: a save every creature fails (Fear's cone) makes each one in
         * the area drop what it holds. Recorded now; after the test what reached the ground (tiles, their world items,
         * piles) is removed, and each creature gets back its missing items, its equipped ones re-equipped and its hand
         * sets as they were.
         */
        function keepEveryonesItems() {
          const scene: any = canvas!.scene!;
          const creatures = scene.tokens.filter((t: any) => t.actor).map((t: any) => ({ id: t.id, items: t.actor.items.map((i: any) => i.toObject()),
            hands: foundry.utils.deepClone(t.actor.getFlag("midi-qol", "hands") ?? null) }));
          const tiles = new Set(scene.tiles.map((t: any) => t.id));
          const tokens = new Set(scene.tokens.map((t: any) => t.id));
          const worldItems = new Set(game.items!.map((i: any) => i.id));
          cleanup.push(async () => {
            // A ground tile's deletion deletes its world item; the creatures' copies come from what was recorded
            for (const tile of scene.tiles.filter((t: any) => !tiles.has(t.id))) await tile.delete();
            // Midi QOL World deletes a ground tile's item after the tile: wait for it before deleting what is left
            await new Promise(r => setTimeout(r, 500));
            const piles = scene.tokens.filter((t: any) => !tokens.has(t.id)).map((t: any) => t.id);
            if (piles.length) await scene.deleteEmbeddedDocuments("Token", piles);
            const left = game.items!.filter((i: any) => !worldItems.has(i.id)).map((i: any) => i.id);
            if (left.length) await Item.deleteDocuments(left);
            for (const creature of creatures) {
              const actor: any = scene.tokens.get(creature.id)?.actor;
              if (!actor) continue;
              const missing = creature.items.filter((i: any) => !actor.items.get(i._id));
              if (missing.length) await actor.createEmbeddedDocuments("Item", missing, { keepId: true });
              const unequipped = creature.items.filter((i: any) => i.system?.equipped && actor.items.get(i._id)?.system?.equipped === false)
                .map((i: any) => ({ _id: i._id, "system.equipped": true }));
              if (unequipped.length) await actor.updateEmbeddedDocuments("Item", unequipped);
              const hands = actor.getFlag("midi-qol", "hands") ?? null;
              if (JSON.stringify(hands) !== JSON.stringify(creature.hands))
                await (creature.hands ? actor.setFlag("midi-qol", "hands", creature.hands) : actor.unsetFlag("midi-qol", "hands"));
            }
          });
        }
        /** An equipped weapon for Orc2 to drop */
        async function orcMace(name: string) {
          const [mace] = await made(orc2().actor, [{ name, type: "weapon", img: "icons/svg/sword.svg", system: { equipped: true, type: { value: "simpleM" }, quantity: 1 } }]);
          return mace;
        }
        const dropped = (mace: any) => !orc2().actor.items.get(mace.id)?.system.equipped;

        it("218.53 Command: Drop makes a target that fails drop what it holds (the items chosen)", async function () {
          await testMessage("218.53", "Command: Drop");
          this.timeout(60000);
          keepEveryonesItems();
          rolls(false);
          const mace = await orcMace("218 Command Mace");
          const cmd = await spell("phbsplCommand000");
          await use(cmd, undefined, [orc2()], { choices: { command: "drop", drop: [orc2().actor.items.get(mace.id).uuid] } });
          assert.isTrue(await waitFor(() => dropped(mace), 5000), "the mace dropped");
        });

        it("218.54 Fear: a creature that fails drops what it holds", async function () {
          await testMessage("218.54", "Fear: drop");
          this.timeout(60000);
          keepEveryonesItems();
          rolls(false);
          const mace = await orcMace("218 Fear Mace");
          const fear = await spell("phbsplFear000000");
          placeAt(orc2());
          await use(fear, undefined, [orc2()], { choices: { drop: [orc2().actor.items.get(mace.id).uuid] } });
          assert.isTrue(await waitFor(() => dropped(mace), 5000), "the mace dropped");
          assert.isTrue(await waitFor(() => orc2().actor.statuses.has("frightened"), 5000), "Frightened");
        });

        it("218.55 Vampiric Touch: Touch Again is at the level cast, and only while the spell lasts", async function () {
          await testMessage("218.55", "Vampiric Touch level");
          this.timeout(60000);
          rolls();
          await wound(orc2(), -100);
          const touch = await spell("phbsplVampiricTo");
          const fresh: any = await fromUuid(touch.uuid);
          await midi().completeActivityUse(fresh.system.activities.get("dnd5eactivity000"), { consume: { spellSlot: false }, midiOptions: { spellLevel: 5, targetUuids: [orc2().document.uuid],
            workflowOptions: { targetConfirmation: "none", autoRollAttack: true, autoFastAttack: true, autoRollDamage: "always", fastForwardDamage: true } } }, { configure: false }, {});
          assert.isTrue(await waitFor(() => !!effectNamed(casterToken(), "Vampiric Touch"), 5000), "the spell's effect on the caster");
          const again = await use(touch, "mqsVampTouchAgn0", [orc2()]);
          const dice = (again?.damageRolls ?? []).flatMap((r: any) => r.dice).reduce((n: number, d: any) => n + d.number, 0);
          assert.ok(again && !again.aborted, "Touch Again made while the spell lasts");
          // High rolls make the attack a critical hit, which doubles the dice
          assert.equal(again.isCritical ? dice / 2 : dice, 5, "5d6: the level cast at (5), not the base 3d6");
          await effectNamed(casterToken(), "Vampiric Touch").delete();
          const ended = await use(touch, "mqsVampTouchAgn0", [orc2()]);
          assert.isTrue(!ended || !!ended.aborted, "refused once the spell has ended");
        });

        it("218.56 a class feature from the pack (Extra Attack, the overlay made part of it): two attacks, its overlay not applied again", async function () {
          await testMessage("218.56", "baked class feature");
          this.timeout(30000);
          const actor = caster();
          const pack = (await fromUuid(`${PACK}.phbftrExtraAttac`) as any).toObject();
          const [feature] = await made(actor, [pack]);
          await wait(800);
          const own: any = actor.items.get(feature.id);
          assert.equal(own.getFlag("midi-qol", "overlayMode"), "disable", "its overlay is off");
          assert.equal(own.effects.size, pack.effects.length, "no effect added by the overlay on top");
          assert.equal(midi().economy.attacksMax(actor), 2, "two attacks with the Attack action");
        });

        it("218.59 Silence: a creature inside (the caster too) is Deafened and Silenced, its verbal spell fails, Thunder does nothing; leaving or the spell ending removes it", async function () {
          await testMessage("218.59", "Silence");
          this.timeout(60000);
          // The verbal failure is the effect's own flag, not midi's condition rule for the Silenced status
          const optional = midi().configSettings().optionalRules;
          const rulesWere = optional.conditionRules;
          optional.conditionRules = false;
          cleanup.push(() => { optional.conditionRules = rulesWere; });
          const silence = await spell("phbsplSilence000");
          keepPlace(orc2());
          placeAt(orc2());
          await use(silence, undefined, []);
          const silenced = (token: any) => effectNamed(token, "Silenced");
          assert.isTrue(await waitFor(() => !!silenced(orc2()), 5000), "Orc2, inside, has the item's Silenced effect");
          assert.isTrue(orc2().actor.statuses.has("silenced") && orc2().actor.statuses.has("deafened"), `Silenced and Deafened: ${[...orc2().actor.statuses]}`);
          assert.isTrue(orc2().actor.statuses.has("inaudible") && midi().hasCondition(orc2().actor, "silent") === 1, "and inaudible (Vision 5e's hearing)");
          assert.include(silenced(orc2()).system.changes.map((c: any) => c.key), "flags.midi-qol.fail.spell.vocal", "the item's effect, with the verbal failure flag");
          assert.isTrue(!!silenced(casterToken()), "the caster, 5 feet away inside its own Silence, too");
          // A spell with a Verbal component fails
          const [word] = await made(orc2().actor, [{ name: "218 Word", type: "spell", img: "icons/svg/fire.svg",
            system: { level: 0, properties: ["vocal"], activities: { [HEAL]: healFeat.system.activities[HEAL] } } }]);
          const w = await use(word, HEAL, [orc2()]);
          assert.isTrue(!w || !!w.aborted, "the verbal spell fails");
          // Thunder damage does nothing
          const [thunder] = await made(caster(), [damageFeat("10", "thunder", "218 Thunder")]);
          await wound(orc2());
          const before = hp(orc2());
          await use(thunder, DAMAGE, [orc2()]);
          assert.equal(hp(orc2()), before, "no Thunder damage");
          // Leaving the Sphere: 40 feet away
          await orc2().document.update({ x: orc2().document.x + 8 * canvas!.grid!.size }, { animate: false });
          assert.isTrue(await waitFor(() => !silenced(orc2()), 5000), "left: no longer Silenced");
          assert.isTrue(!!silenced(casterToken()), "the caster still inside");
          // The spell ending (concentration) removes the area and its effect
          await caster().endConcentration();
          assert.isTrue(await waitFor(() => !silenced(casterToken()), 5000), "ended: the caster no longer Silenced");
        });

        it("218.60 Entangle: the area is difficult terrain, a creature in it that fails is Restrained (not the caster), breaks free with Athletics, and the spell ending removes both", async function () {
          await testMessage("218.60", "Entangle");
          this.timeout(60000);
          rolls(false);
          const entangle = await spell("phbsplEntangle00");
          const terrain = difficultTerrainOnPlacing();
          keepPlace(orc2());
          // The 20-foot square centred on Orc2 covers the caster, 5 feet away
          placeAt(orc2());
          await use(entangle, undefined, []);
          const restrained = (token: any) => token.actor.effects.find((e: any) => e.statuses.has("restrained") && !e.disabled);
          assert.isTrue(await waitFor(() => !!restrained(orc2()), 5000), "Orc2 fails its save and is Restrained");
          assert.isFalse(!!restrained(casterToken()), "the caster, inside the area, is not");
          const region = terrain(orc1());
          // Break free: an action, a Strength (Athletics) check against the spell save DC
          const effect = restrained(orc2());
          const feature = () => orc2().actor.items.find((i: any) => i.flags?.["midi-qol"]?.actionFeature?.effect === effect.uuid);
          assert.isTrue(await waitFor(() => !!feature(), 5000), "Orc2 has a Break free feature");
          const check = feature().system.activities.contents[0];
          assert.equal(check.type, "check");
          assert.sameMembers([...check.check.associated], ["ath"], "Athletics");
          assert.equal(Number(check.check.dc.value ?? check.check.dc.formula), caster().system.attributes.spell.dc, "against the spell save DC");
          rolls(true);
          await midi().completeActivityUse(check, {}, { configure: false }, {});
          assert.isTrue(await waitFor(() => !restrained(orc2()), 8000), "the check made: free");
          assert.ok(canvas!.scene!.regions.get(region.id), "the area stays");
          // The spell ending (concentration) removes the area
          await caster().endConcentration();
          assert.isTrue(await waitFor(() => !canvas!.scene!.regions.get(region.id), 5000), "ended: the area is gone");
        });

        it("218.61 Web: the webs are difficult terrain", async function () {
          await testMessage("218.61", "Web terrain");
          this.timeout(60000);
          rolls(false);
          const web = await spell("phbsplWeb0000000");
          const terrain = difficultTerrainOnPlacing();
          placeAt(orc1());
          await use(web, undefined, [orc1()]);
          terrain(orc1());
        });

        it("218.62 Spike Growth: casting deals nothing; moving 10 feet within the area deals 4d4 Piercing; a teleport within it deals none", async function () {
          await testMessage("218.62", "Spike Growth");
          this.timeout(60000);
          rolls(true);
          const spikes = await spell("phbsplSpikeGrowt");
          await wound(orc2(), -100);
          const start = hp(orc2());
          keepPlace(orc2());
          const terrain = difficultTerrainOnPlacing();
          placeAt(orc2());
          await use(spikes, undefined, []);
          const region = terrain(orc2());
          await wait(500);
          assert.equal(hp(orc2()), start, "casting deals no damage");
          assert.isTrue(region.behaviors.some((b: any) => b.type === "midi-qol.regionActivity"), `midi's area behaviour: ${region.behaviors.map((b: any) => b.type)}`);
          // Two squares east (clear on the test scene), still inside the 20-foot sphere
          const size = canvas!.grid!.size;
          const doc = orc2().document;
          const step = { x: size, y: 0 };
          assert.isTrue(!!(await doc.move([{ x: doc.x + 2 * step.x, y: doc.y }], { animate: false })), "Orc2 moved");
          assert.isTrue(await waitFor(() => hp(orc2()) === start - 16, 8000), `10 feet: 4d4 (16 with the dice high): ${start - hp(orc2())}, in the area: ${doc.regions?.has(region)}`);
          // A teleport back: no travel through the spikes
          const after = hp(orc2());
          assert.isTrue(!!(await doc.move([{ x: doc.x - 2 * step.x, y: doc.y, action: "displace" }], { animate: false })), "Orc2 teleported back");
          await wait(1500);
          assert.equal(hp(orc2()), after, "a teleport deals none");
        });

        it("218.63 Fog Cloud: a creature in the sphere can't be seen or see out, on the map and in midi's rules; Blindsight sees through; the spell ending clears it", async function () {
          await testMessage("218.63", "Fog Cloud");
          this.timeout(60000);
          const sees = (a: any, b: any) => midi().canSee(a, b, { forceVision: true });
          assert.isTrue(sees(casterToken(), orc1()) && sees(orc1(), casterToken()), "they see each other before");
          const fog = await spell("phbsplFogCloud00");
          const before = new Set(canvas!.scene!.regions.map((r: any) => r.id));
          placeAt(orc1());
          await use(fog, undefined, []);
          const region: any = canvas!.scene!.regions.find((r: any) => !before.has(r.id));
          assert.deepEqual(region?.getFlag("midi-qol", "obscures")?.seeThrough, ["blindsight", "feelTremor"], "the area obscures");
          assert.isFalse(sees(casterToken(), orc1()), "the caster can't see Orc1 in the fog");
          assert.isFalse(sees(orc1(), casterToken()), "Orc1 can't see out");
          // On the map: with the caster's token selected, Orc1 is hidden
          casterToken().control({ releaseOthers: true });
          cleanup.push(() => casterToken().release());
          assert.isTrue(await waitFor(() => !orc1().isVisible, 3000), "hidden on the map from the caster's view");
          // Blindsight sees through
          const [sight] = await caster().createEmbeddedDocuments("ActiveEffect", [{ name: "218 Blindsight", img: "icons/svg/eye.svg",
            system: { changes: [{ key: "system.attributes.senses.ranges.blindsight", type: "upgrade", value: "60" }] } }]);
          cleanup.push(() => caster().effects.get(sight.id)?.delete());
          assert.isTrue(await waitFor(() => sees(casterToken(), orc1()), 3000), "Blindsight sees Orc1 in the fog");
          await sight.delete();
          // The spell ending removes the fog
          await caster().endConcentration();
          assert.isTrue(await waitFor(() => !canvas!.scene!.regions.get(region.id) && sees(casterToken(), orc1()), 5000), "ended: seen again");
        });

        it("218.64 Pass without Trace: +10 Stealth for the creatures targeted (the caster among them) within 30 feet of the caster, none farther away or once the spell ends", async function () {
          await testMessage("218.64", "Pass without Trace");
          this.timeout(60000);
          rolls(true);
          const stealth = async (actor: any) => (await actor.rollSkill({ skill: "ste" }, { configure: false }, { create: false }))?.[0]?.total;
          const base = { caster: await stealth(caster()), near: await stealth(orc2().actor), far: await stealth(orc1().actor) };
          const pass = await spell("phbsplPasswithou");
          await use(pass, undefined, [casterToken(), orc1(), orc2()]);
          assert.ok(effectNamed(orc2(), "Concealed") && effectNamed(orc1(), "Concealed") && effectNamed(casterToken(), "Concealed"), "the caster and both Orcs targeted have it");
          // Orc1 taken 40 feet farther from the caster: 60 feet away
          keepPlace(orc1());
          const size = canvas!.grid!.size;
          const dx = Math.sign(orc1().document.x - casterToken().document.x) || 1;
          await orc1().document.move([{ x: orc1().document.x + dx * 8 * size, y: orc1().document.y, action: "displace" }], { animate: false });
          assert.isAbove(feet(casterToken(), orc1()), 30, "Orc1 is beyond 30 feet");
          assert.equal(await stealth(caster()), base.caster + 10, "the caster: +10");
          assert.equal(await stealth(orc2().actor), base.near + 10, "Orc2, 5 feet away: +10");
          assert.equal(await stealth(orc1().actor), base.far, "Orc1, beyond 30 feet: no bonus");
          await caster().endConcentration();
          assert.isTrue(await waitFor(() => !effectNamed(orc2(), "Concealed"), 5000), "ended: Concealed gone");
          assert.equal(await stealth(orc2().actor), base.near, "ended: no bonus");
        });

        it("218.65 Hunter's Mark: before a Perception or Survival check the caster is asked whether it is to find the marked creature; taken, Advantage", async function () {
          await testMessage("218.65", "Hunter's Mark finding");
          this.timeout(60000);
          // Each entry offer dialog: its labels recorded, then `take` decides whether its offer is ticked
          const asked: string[][] = [];
          let take = false;
          const hook = Hooks.on("renderDialogV2", (app: any) => {
            const offers = app.element?.querySelector(".midi-qol-entry-offers");
            if (!offers) return;
            setTimeout(() => {
              asked.push(Array.from(offers.querySelectorAll("label")).map((l: any) => l.textContent.trim()));
              // A single offer comes ticked: declining unticks it
              offers.querySelectorAll("input").forEach((i: any) => { i.checked = take; });
              (app.element.querySelector('button[data-action="use"]') as HTMLButtonElement)?.click();
            }, 200);
          });
          cleanup.push(() => Hooks.off("renderDialogV2", hook));
          const check = async (skill: string, takeIt = false) => {
            take = takeIt;
            const roll = (await caster().rollSkill({ skill }, { configure: false }, { create: false }))?.[0];
            return { advantage: !!roll?.hasAdvantage, asked: asked.splice(0).length };
          };
          const mark = await spell("phbsplHuntersMar");
          await use(mark, "vxr2JKuQ3jyMDTwb", [orc1()]);
          assert.ok(effectNamed(orc1(), "Hunter's Mark"), "Orc1 marked");
          assert.ok(effectNamed(casterToken(), "Hunting"), "the caster is Hunting");
          assert.deepEqual(await check("prc", true), { advantage: true, asked: 1 }, "Perception: asked, taken, Advantage");
          assert.deepEqual(await check("sur", false), { advantage: false, asked: 1 }, "Survival: asked, declined, no Advantage");
          assert.deepEqual(await check("ath", true), { advantage: false, asked: 0 }, "Athletics: not asked");
          await caster().endConcentration();
          assert.isTrue(await waitFor(() => !effectNamed(casterToken(), "Hunting"), 5000), "ended: Hunting gone");
          assert.deepEqual(await check("prc", true), { advantage: false, asked: 0 }, "ended: Perception not asked");
        });

        it("218.66 Protection from Evil and Good: an Undead's charm is removed as it lands, an Orc's is not; a charm it already had is saved against with Advantage", async function () {
          await testMessage("218.66", "Protection from Evil and Good charms");
          this.timeout(60000);
          const types = ["aberration", "celestial", "elemental", "fey", "fiend", "undead"];
          assert.equal(skeleton().actor.system.details.type.value, "undead", "the Skeleton is Undead");
          assert.notInclude(types, orc1().actor.system.details.type.value, "Orc1 is none of the types");
          const [undeadCharm] = await made(skeleton().actor, [{ name: "218 Undead Charm", type: "feat", img: "icons/svg/aura.svg" }]);
          const [orcCharm] = await made(orc1().actor, [{ name: "218 Orc Charm", type: "feat", img: "icons/svg/aura.svg" }]);
          // A charm made by the item's creature; the Wisdom save at the bearer's turn end (DC 30: it stays)
          const charm = (by: any) => orc2().actor.createEmbeddedDocuments("ActiveEffect", [{ name: `218 Charmed by ${by.actor.name}`, img: "icons/svg/aura.svg",
            statuses: ["charmed"], origin: by.uuid, flags: { "midi-qol": { entries: [{ id: "t218-save", on: "turnEnd", do: [{ type: "save", ability: ["wis"], dc: "30", to: "self" }] }] } } }]);
          const charmedBy = (by: any) => orc2().actor.effects.find((e: any) => e.origin === by.uuid);
          // Charmed by the Skeleton before the protection: it stays, and its save has Advantage
          await charm(undeadCharm);
          const protection = await spell("phbEvilAndGoodPr");
          await use(protection, undefined, [orc2()]);
          assert.ok(effectNamed(orc2(), "Protected"), "Orc2 protected");
          assert.ok(charmedBy(undeadCharm), "the charm it already had stays");
          // Orc2's Wisdom save message made after this point
          const since = Date.now();
          const save = () => game.messages!.contents.find((m: any) => m.timestamp >= since && m.speaker?.actor === orc2().actor.id && m.type === "save");
          await targetTurnEnds(orc2());
          assert.isTrue(await waitFor(() => !!save(), 8000), "the charm's save is rolled at its turn end");
          assert.isTrue(!!(save() as any).rolls[0].hasAdvantage, "with Advantage");
          await charmedBy(undeadCharm).delete();
          await wait(500);
          // New charms while protected: the Undead's removed as it lands, the Orc's kept
          await charm(undeadCharm);
          assert.isTrue(await waitFor(() => !charmedBy(undeadCharm), 5000), "the Skeleton's new charm is removed");
          await charm(orcCharm);
          await wait(1500);
          assert.ok(charmedBy(orcCharm), "Orc1's charm stays");
        });

        it("218.67 Hideous Laughter: the target can't stand up from Prone, by moving or the Stand up button; once it ends, it can", async function () {
          await testMessage("218.67", "Hideous Laughter prone");
          this.timeout(60000);
          rolls(false);
          keepPlace(orc2());
          await combatOf(casterToken(), orc2());
          const laughter = await spell("phbsplTashasHide");
          await use(laughter, undefined, [orc2()]);
          const actor = () => orc2().actor;
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Uncontrollable Laughter") && actor().statuses.has("prone"), 5000), "laughing and Prone");
          assert.equal(actor().flags["midi-qol"]?.movement?.standCost, "none", "standCost none");
          assert.isFalse(await midi().economy.standUp(orc2().document), "the Stand up button refuses");
          const doc = orc2().document;
          await doc.move([{ x: doc.x + canvas!.grid!.size, y: doc.y }], { animate: false });
          await wait(1000);
          assert.isTrue(actor().statuses.has("prone"), "a move doesn't stand it up");
          // The spell ends; Prone (a separate one) can be stood up from
          await effectNamed(orc2(), "Uncontrollable Laughter").delete();
          await wait(500);
          assert.notEqual(actor().flags["midi-qol"]?.movement?.standCost, "none", "ended: standCost back");
          await actor().toggleStatusEffect("prone", { active: true });
          assert.isTrue(await midi().economy.standUp(orc2().document), "ended: it can stand");
          assert.isTrue(await waitFor(() => !actor().statuses.has("prone"), 3000), "ended: stood up");
        });

        it("218.68 Detect Evil and Good: the cast, the turn start and Sense whisper the Undead within 30 feet with where it is; unseen when invisible; the types its setting names; nothing through a wall", async function () {
          await testMessage("218.68", "Detect Evil and Good");
          this.timeout(60000);
          keepPlace(skeleton());
          const size = canvas!.grid!.size;
          const at = casterToken().document;
          await skeleton().document.move([{ x: at.x + 2 * size, y: at.y, action: "displace" }], { animate: false });
          assert.equal(feet(casterToken(), skeleton()), 10, "the Skeleton 10 feet east");
          /** The next whisper of the spell, after `act` */
          const whispered = async (act: () => Promise<unknown>) => {
            const since = Date.now();
            await act();
            const found = () => game.messages!.contents.filter((m: any) => m.timestamp >= since && m.content.includes("You sense")).pop() as any;
            assert.isTrue(await waitFor(() => !!found(), 8000), "a whisper");
            return found();
          };
          const detect = await spell("phbsplDetectEvil");
          // As a player casts it: dnd5e's use, its targets as midi finds them
          for (const t of [...game.user!.targets]) t.setTarget(false, { releaseOthers: false });
          let message = await whispered(() => midi().completeActivityUse(caster().items.get(detect.id).system.activities.get("dnd5eactivity000"), { consume: { spellSlot: false } }, { configure: false }, {}));
          assert.include(message.content, "You sense:<br>undead 10 ft east", message.content);
          assert.notInclude(message.content, "humanoid", "the Orcs aren't sensed");
          assert.include(message.whisper, game.user!.id, "whispered to the GM");
          assert.ok(effectNamed(casterToken(), "Detect Evil and Good"), "the caster has the effect");
          assert.equal(game.user!.targets.size, 0, `the cast targets nobody: ${[...game.user!.targets].map((t: any) => t.name)}`);
          // Invisible: sensed, unseen
          await skeleton().actor.toggleStatusEffect("invisible", { active: true });
          cleanup.push(() => skeleton().actor.toggleStatusEffect("invisible", { active: false }));
          message = await whispered(() => use(detect, "mqsDEGSense00000", []));
          assert.include(message.content, "unseen undead 10 ft east", message.content);
          // The caster's turn start (round 2) senses again
          const combat = await combatOf(casterToken(), orc2());
          message = await whispered(async () => { await combat.nextTurn(); await combat.nextTurn(); });
          assert.include(message.content, "unseen undead 10 ft east", `at its turn start: ${message.content}`);
          // The item's setting: Humanoids instead, so the Orcs and not the Skeleton
          await caster().items.get(detect.id).setFlag("midi-qol", "config", { types: ["humanoid"] });
          message = await whispered(() => use(detect, "mqsDEGSense00000", []));
          assert.include(message.content, "humanoid", `the setting's types: ${message.content}`);
          assert.notInclude(message.content, "undead", "not the Skeleton");
          await caster().items.get(detect.id).unsetFlag("midi-qol", "config");
          // A wall between them: nothing
          const a = casterToken().center, t = skeleton().center;
          const mx = (a.x + t.x) / 2;
          const [wall]: any[] = await canvas!.scene!.createEmbeddedDocuments("Wall", [{ c: [mx, a.y - 300, mx, a.y + 300].map(Math.round), move: 20, sight: 20, light: 0, sound: 0 }] as any);
          cleanup.push(() => wall.delete());
          await wait(300);
          message = await whispered(() => use(detect, "mqsDEGSense00000", []));
          assert.include(message.content, "You sense:<br>nothing", message.content);
        });

        it("218.69 Wind Wall: arrows and thrown weapons across the wall miss, either way; a giant's boulder and a creature's own ranged attack get through", async function () {
          await testMessage("218.69", "Wind Wall");
          this.timeout(60000);
          rolls(true);
          const wind = await spell("phbsplWindWall00");
          // One rule on the item, for the area either wall activity places
          const rule = (caster().items.get(wind.id)._source.flags?.["midi-qol"]?.entries ?? []).find((e: any) => e.on === "area.cover");
          assert.equal(rule?.if, "tags.use.projectile", "the wall's projectile rule");
          const weapon = (name: string, id: string, type: string, properties: string[], attack: string) => ({ name, type: "weapon", img: "icons/svg/target.svg",
            system: { type: { value: type }, properties, quantity: 5, range: { value: 60, long: 120, units: "ft" }, activities: { [id]: {
              _id: id, type: "attack", activation: { type: "action" }, range: { override: true, value: "60", units: "ft" }, target: { affects: { type: "creature" } },
              attack: { ability: "str", type: { value: attack, classification: "weapon" } }, damage: { includeBase: false, parts: [{ custom: { enabled: true, formula: "1" }, types: ["bludgeoning"] }] } } } } });
          const [javelin, boulder] = await made(caster(), [
            weapon("218 Javelin", "t218javelin00000", "simpleM", ["thr"], "melee"),
            weapon("218 Boulder", "t218boulder00000", "natural", [], "ranged")]);
          const [strike] = await made(caster(), [strikeFeat]);
          const hit = (w: any) => !!w?.attackRoll && w.hitTargets?.size === 1;
          const control = await use(javelin, "t218javelin00000", [orc1()], { attackMode: "thrown" });
          assert.isTrue(hit(control), `without the wall, the thrown javelin hits: ${JSON.stringify({ use: !!control, aborted: control?.aborted, attack: control?.attackRoll?.total,
            hits: control?.hitTargets?.size, targets: control?.targets?.size, at: String(control?.currentAction?.name ?? control?.currentAction) })}`);
          // The wall's area as the cast makes it: a thin strip between the caster and Orc1, placed by the single wall activity
          const a = casterToken().center, t = orc1().center;
          const dx = t.x - a.x, dy = t.y - a.y, length = Math.hypot(dx, dy);
          const ux = dx / length, uy = dy / length, px = -uy * 300, py = ux * 300, mx = (a.x + t.x) / 2, my = (a.y + t.y) / 2;
          const points = [mx + px - ux * 5, my + py - uy * 5, mx + px + ux * 5, my + py + uy * 5, mx - px + ux * 5, my - py + uy * 5, mx - px - ux * 5, my - py - uy * 5].map(Math.round);
          const placing = caster().items.get(wind.id).system.activities.get("dnd5eactivity000");
          const [region]: any[] = await canvas!.scene!.createEmbeddedDocuments("Region", [{ name: "218 Wind Wall", shapes: [{ type: "polygon", points }],
            flags: { dnd5e: { activity: placing.uuid } } }] as any);
          cleanup.push(() => region.delete());
          await wait(300);
          const blocked = await use(javelin, "t218javelin00000", [orc1()], { attackMode: "thrown" });
          assert.isFalse(hit(blocked), "a thrown javelin across the wall misses");
          // A natural 20 (the dice high) that total cover stopped: shown as a miss, not a critical
          const shown: any = Object.values(blocked?.hitDisplayData ?? {})[0];
          assert.deepEqual({ symbol: shown?.hitSymbol, isHit: shown?.isHit, ac: shown?.acDisplay }, { symbol: "fa-xmark", isHit: false, ac: "∞" }, "the card: a miss against total cover");
          // The other way: Orc1 throws at the caster across it
          const [orcJavelin] = await made(orc1().actor, [weapon("218 Javelin", "t218javelin00000", "simpleM", ["thr"], "melee")]);
          assert.isFalse(hit(await use(orcJavelin, "t218javelin00000", [casterToken()], { attackMode: "thrown" })), "Orc1's javelin thrown back across the wall misses");
          assert.isTrue(hit(await use(boulder, "t218boulder00000", [orc1()])), "a natural boulder gets through");
          assert.isTrue(hit(await use(strike, STRIKE, [orc1()])), "a creature's own ranged attack (not a weapon item) gets through");
          // An item's own say: the boulder marked a projectile is stopped
          await caster().items.get(boulder.id).setFlag("midi-qol", "projectile", true);
          assert.isFalse(hit(await use(boulder, "t218boulder00000", [orc1()])), "flags.midi-qol.projectile true: stopped");
        });

        it("218.70 Glyph of Warding: the explosive rune is hidden, ignores creature types not chosen, and on a chosen one entering bursts in a 20-foot sphere of the cast's damage type, then ends", async function () {
          await testMessage("218.70", "Glyph of Warding");
          this.timeout(60000);
          rolls(true);
          const glyph = await spell("phbsplGlyphofWar");
          await wound(orc2(), -100);
          await wound(skeleton(), -100);
          const start = hp(orc2());
          keepPlace(orc2());
          keepPlace(skeleton());
          // The glyph two squares east of Orc2, next to Skeleton1: a creature there as it is inscribed doesn't set it off
          const size = canvas!.grid!.size;
          const spot = { x: orc2().document.x + 2 * size, y: orc2().document.y };
          const before = new Set(canvas!.scene!.regions.map((r: any) => r.id));
          placeAt({ document: spot });
          await use(glyph, "mqsGlyphRuneCast", [], { damageTypeChoice: "fire", choices: { creatures: ["humanoid"] } });
          const region: any = canvas!.scene!.regions.find((r: any) => !before.has(r.id));
          assert.ok(region, "the glyph's area is placed");
          assert.equal(region.visibility, CONST.REGION_VISIBILITY.GAMEMASTER, "shown only to the GM");
          assert.deepEqual(region.getFlag("midi-qol", "choices")?.creatures, ["humanoid"], "the cast's choices kept on the area");
          await wait(1500);
          assert.ok(canvas!.scene!.regions.get(region.id), "not set off by a creature already in it");
          // An undead stepping on it: not a chosen type
          const skeletonStart = hp(skeleton());
          const sk = skeleton().document;
          await sk.update({ x: sk.x, y: sk.y - 2 * size }, { animate: false, teleport: true });
          await wait(500);
          assert.isTrue(!!(await sk.move([spot], { animate: false })), "Skeleton1 moved onto the glyph");
          await wait(2000);
          assert.ok(canvas!.scene!.regions.get(region.id), "the glyph is still there");
          assert.equal(hp(skeleton()), skeletonStart, "no explosion for an undead");
          // Orc2, a humanoid resisting fire, steps on it: 5d8 fire (40 with the dice high), saved (the d20 high): half, then
          // halved again (the cast's damage type)
          const [resist] = await orc2().actor.createEmbeddedDocuments("ActiveEffect", [{ name: "218 Fire Resistance", img: "icons/svg/fire.svg",
            system: { changes: [{ key: "system.traits.dr.value", type: "add", value: "fire" }] } }]);
          cleanup.push(() => orc2().actor.effects.get(resist.id)?.delete());
          const doc = orc2().document;
          assert.isTrue(!!(await doc.move([{ x: doc.x + 2 * size, y: doc.y }], { animate: false })), "Orc2 moved onto the glyph");
          assert.isTrue(await waitFor(() => hp(orc2()) === start - 10, 10000), `the rune bursts, fire: ${start - hp(orc2())} damage`);
          assert.isBelow(hp(skeleton()), skeletonStart, "Skeleton1, in the sphere, is caught too");
          assert.isTrue(await waitFor(() => !canvas!.scene!.regions.get(region.id), 5000), "the glyph ends once triggered");
        });

        it("218.71 Call Lightning: the cast strikes the first bolt at the level cast and marks the caster; Lightning Strike spends no slot and is at that level; refused once the spell ends; the storm casts strike harder", async function () {
          await testMessage("218.71", "Call Lightning");
          this.timeout(60000);
          rolls(false);
          const call = await spell("phbsplCallLightn");
          await wound(orc1(), -100);
          const start = hp(orc1());
          const activity = (id: string) => caster().items.get(call.id).system.activities.get(id);
          // Cast at 4th level: the save fails (the d20 low), 4d10 of 1s
          placeAt(orc1());
          await midi().completeActivityUse(activity("sPDfCSoPWxrz2niL"), { consume: { spellSlot: false }, midiOptions: { spellLevel: 4,
            workflowOptions: { targetConfirmation: "none", autoRollDamage: "always", fastForwardDamage: true } } }, { configure: false }, {});
          await wait(800);
          assert.equal(start - hp(orc1()), 4, "the first bolt: 4d10 at 4th level");
          assert.ok(effectNamed(casterToken(), "Call Lightning"), "the caster marked");
          assert.ok(caster().effects.find((e: any) => e.statuses.has("concentrating")), "concentrating");
          // A later bolt: no slot, the cast's level
          const slots = caster().system.spells.spell3.value;
          placeAt(orc1());
          await use(call, "dnd5eactivity000", []);
          assert.equal(start - hp(orc1()), 8, "Lightning Strike: 4d10 again");
          assert.equal(caster().system.spells.spell3.value, slots, "no slot spent");
          // The spell ends with concentration: refused
          for (const e of caster().effects.filter((e: any) => e.statuses.has("concentrating"))) await e.delete();
          assert.isTrue(await waitFor(() => !effectNamed(casterToken(), "Call Lightning"), 5000), "the mark goes with concentration");
          placeAt(orc1());
          const late = await use(call, "dnd5eactivity000", []);
          assert.isTrue(!late || !!late.aborted, "a strike after the spell ended is refused");
          assert.equal(start - hp(orc1()), 8, "no more damage");
          // In a storm, at 3rd level: 4d10, and the storm's strike too; the plain strike is refused
          placeAt(orc1());
          await use(call, "8DvTC5lYcdKn1Q3r", []);
          assert.equal(start - hp(orc1()), 12, "the storm cast: 4d10");
          assert.ok(effectNamed(casterToken(), "Call Lightning (Storm)"), "the storm mark");
          placeAt(orc1());
          await use(call, "mqsCallLightStrm", []);
          assert.equal(start - hp(orc1()), 16, "the storm's strike: 4d10");
          placeAt(orc1());
          const plain = await use(call, "dnd5eactivity000", []);
          assert.isTrue(!plain || !!plain.aborted, "the plain strike needs the plain cast");
        });

        it("218.72 Plant Growth: Overgrowth leaves an area where each foot of movement costs 4, lasting after the cast", async function () {
          await testMessage("218.72", "Plant Growth");
          this.timeout(30000);
          const growth = await spell("phbsplPlantGrowt");
          const before = new Set(canvas!.scene!.regions.map((r: any) => r.id));
          placeAt(skeleton());
          await use(growth, "dnd5eactivity000", []);
          await wait(1000);
          const region: any = canvas!.scene!.regions.find((r: any) => !before.has(r.id));
          assert.ok(region, "the overgrowth's area stays");
          const cost: any = region.behaviors.find((b: any) => b.type === "modifyMovementCost");
          assert.equal(cost?.system.difficulties.walk, 4, "Foundry's movement cost behaviour, walking at 4");
          const size = canvas!.grid!.size, doc = skeleton().document;
          // Core's measure of a walked path over its terrain (the canvas token's cost function)
          const path = skeleton().createTerrainMovementPath([{ x: doc.x, y: doc.y, elevation: 0, action: "walk" }, { x: doc.x + size, y: doc.y, elevation: 0, action: "walk" }]);
          const measured: any = skeleton().measureMovementPath(path);
          assert.equal(measured.cost, 4 * canvas!.grid!.distance, `one square costs 20 feet: ${measured.cost}`);
        });

        it("218.73 Magic Circle: a creature of a chosen type can't move in, another can; inside, the chosen types attack with Disadvantage; reversed, they can't move out", async function () {
          await testMessage("218.73", "Magic Circle");
          this.timeout(60000);
          const circle = await spell("phbsplMagicCircl");
          keepPlace(skeleton());
          keepPlace(orc2());
          const size = canvas!.grid!.size;
          const sk = skeleton().document;
          // The circle (10-foot radius) three squares east of Skeleton1, against Undead
          const centre = { document: { x: sk.x + 3 * size, y: sk.y } };
          placeAt(centre);
          await use(circle, "dnd5eactivity000", [], { choices: { types: ["undead"] } });
          await wait(1000);
          const inCircle = { x: sk.x + 2 * size, y: sk.y };
          await sk.move([inCircle], { animate: false });
          await wait(1500);
          assert.equal(skeleton().document.x, centre.document.x - 3 * size, `Skeleton1 turned back at the edge: x ${skeleton().document.x}`);
          const o2 = orc2().document;
          await o2.update({ x: sk.x, y: sk.y + size }, { animate: false, teleport: true });
          await wait(300);
          await o2.move([{ x: sk.x + 2 * size, y: sk.y + size }], { animate: false });
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Magic Circle"), 5000), "Orc2, a Humanoid, walks in and is warded");
          assert.equal(orc2().document.x, sk.x + 2 * size, "Orc2 inside");
          // Skeleton1 shoots Orc2 inside: Disadvantage
          const [bow] = await made(skeleton().actor, [{ name: "218 Bow", type: "weapon", img: "icons/svg/target.svg", system: { type: { value: "simpleR" }, activities: { t218bow000000000: {
            _id: "t218bow000000000", type: "attack", activation: { type: "action" }, range: { override: true, value: "60", units: "ft" }, target: { affects: { type: "creature" } },
            attack: { ability: "dex", type: { value: "ranged", classification: "weapon" } }, damage: { includeBase: false, parts: [{ custom: { enabled: true, formula: "1" }, types: ["piercing"] }] } } } } }]);
          const shot = await use(bow, "t218bow000000000", [orc2()]);
          assert.isTrue(!!shot?.attackRoll?.hasDisadvantage, "the Undead's attack has Disadvantage");
          // Reversed around Skeleton1: it can't walk out
          placeAt(skeleton());
          await use(circle, "mqsMagicCircRevr", [], { choices: { types: ["undead"] } });
          await wait(1000);
          const here = skeleton().document.x;
          await skeleton().document.move([{ x: here, y: skeleton().document.y - 3 * size }], { animate: false });
          await wait(1500);
          assert.equal(skeleton().document.x, here, "Skeleton1 can't leave the reversed circle");
          assert.equal(skeleton().document.y, sk.y, "back where it was");
        });

        it("218.74 Glyph of Warding's Spell Glyph: the stored spell's slot is spent as the glyph is made; the first chosen creature to enter takes the spell (Hold Person, with nobody concentrating); with no slot for it the glyph isn't made", async function () {
          await testMessage("218.74", "Spell Glyph");
          this.timeout(60000);
          rolls(false);
          const glyph = await spell("phbsplGlyphofWar");
          const hold = await spell("phbsplHoldPerson");
          await caster().items.get(hold.id).update({ "system.method": "spell", "system.prepared": 1 });
          keepPlace(orc2());
          const slots = Object.fromEntries([2, 3, 4, 5].map(n => [`system.spells.spell${n}.value`, caster().system.spells[`spell${n}`].value]));
          cleanup.push(() => caster().update(slots));
          await caster().update({ "system.spells.spell2.value": 1 });
          const size = canvas!.grid!.size;
          const spot = { x: orc2().document.x + 2 * size, y: orc2().document.y };
          const before = new Set(canvas!.scene!.regions.map((r: any) => r.id));
          placeAt({ document: spot });
          await use(glyph, "dnd5eactivity000", [], { choices: { spell: caster().items.get(hold.id).uuid, creatures: ["humanoid"] } });
          const region: any = canvas!.scene!.regions.find((r: any) => !before.has(r.id));
          assert.ok(region, "the glyph is placed");
          assert.equal(caster().system.spells.spell2.value, 0, "Hold Person's 2nd-level slot spent as the glyph is made");
          await wait(500);
          const doc = orc2().document;
          assert.isTrue(!!(await doc.move([{ x: doc.x + 2 * size, y: doc.y }], { animate: false })), "Orc2 moved onto the glyph");
          assert.isTrue(await waitFor(() => orc2().actor.statuses.has("paralyzed"), 10000), "Orc2 fails the save and is held");
          assert.isUndefined(caster().effects.find((e: any) => e.statuses.has("concentrating")), "nobody concentrates on it");
          assert.isTrue(await waitFor(() => !canvas!.scene!.regions.get(region.id), 5000), "the glyph ends once triggered");
          // Hold Person's effect first: the status it gave goes with it
          for (const e of orc2().actor.effects.filter((e: any) => e.statuses.has("paralyzed"))) await orc2().actor.effects.get(e.id)?.delete().catch(() => undefined);
          // No 2nd-level or higher slot left: the glyph isn't made
          await caster().update({ "system.spells.spell2.value": 0, "system.spells.spell3.value": 0, "system.spells.spell4.value": 0, "system.spells.spell5.value": 0 });
          const again = new Set(canvas!.scene!.regions.map((r: any) => r.id));
          placeAt({ document: spot });
          const refused = await use(glyph, "dnd5eactivity000", [], { choices: { spell: caster().items.get(hold.id).uuid, creatures: ["humanoid"] } });
          assert.isTrue(!refused || !!refused.aborted, "the cast stops");
          await wait(500);
          assert.isFalse(canvas!.scene!.regions.some((r: any) => !again.has(r.id)), "no glyph left behind");
        });

        // 4th level
        const meleeFeat = { name: "218 Melee", type: "feat", img: "icons/svg/sword.svg", system: { activities: { t218melee0000000: {
          _id: "t218melee0000000", type: "attack", activation: { type: "action" }, range: { value: "5", units: "ft" }, target: { affects: { type: "creature" } },
          attack: { ability: "str", type: { value: "melee", classification: "weapon" } }, damage: { parts: [{ custom: { enabled: true, formula: "1" }, types: ["bludgeoning"] }] } } } } };
        /** An actor's data changed for the test, put back after */
        async function changed(actor: any, path: string, value: unknown) {
          const old = foundry.utils.getProperty(actor._source, path);
          await actor.update({ [path]: value });
          // diff: false, or an unlinked token's change back to its base actor's value is dropped as no change
          cleanup.push(() => actor.update({ [path]: old }, { diff: false }));
        }

        it("218.84 Blight: a Plant fails the save whatever it rolls; another creature can save", async function () {
          await testMessage("218.84", "Blight");
          this.timeout(60000);
          rolls(true);
          const blight = await spell("phbsplBlight0000");
          const other = await use(blight, undefined, [orc1()]);
          assert.equal(other?.failedSaves?.size, 0, "an Orc saves on a high roll");
          await changed(orc2().actor, "system.details.type.value", "plant");
          const plant = await use(blight, undefined, [orc2()]);
          assert.equal(plant?.failedSaves?.size, 1, "a Plant fails on the same roll");
        });

        it("218.85 Charm Monster: Charmed on a failure; the caster's damage ends it", async function () {
          await testMessage("218.85", "Charm Monster");
          this.timeout(60000);
          rolls(false);
          const charm = await spell("phbsplCharmMonst");
          const [hurt] = await made(caster(), [damageFeat("1", "bludgeoning")]);
          await use(charm, undefined, [orc2()]);
          assert.ok(orc2().actor.statuses.has("charmed"), "Charmed on a failed save");
          await use(hurt, DAMAGE, [orc2()]);
          assert.isTrue(await waitFor(() => !orc2().actor.statuses.has("charmed"), 5000), "the caster's damage ends it");
        });

        it("218.86 Dominate Beast: damage brings a save, which ends it on a success", async function () {
          await testMessage("218.86", "Dominate Beast");
          this.timeout(60000);
          rolls(false);
          const dominate = await spell("phbsplDominateBe");
          const [hurt] = await made(caster(), [damageFeat("1", "bludgeoning")]);
          await use(dominate, undefined, [orc2()]);
          assert.ok(effectNamed(orc2(), "Dominated"), "Dominated");
          await use(hurt, DAMAGE, [orc2()]);
          await wait(1500);
          assert.ok(effectNamed(orc2(), "Dominated"), "a failed save keeps it");
          rolls(true);
          await use(hurt, DAMAGE, [orc2()]);
          assert.isTrue(await waitFor(() => !effectNamed(orc2(), "Dominated"), 8000), "the save ends it");
        });

        it("218.87 Confusion: no Bonus Action or Reaction, the behavior table rolled at the turn's start, a save at its end that ends it", async function () {
          await testMessage("218.87", "Confusion");
          this.timeout(60000);
          rolls(false);
          const confusion = await spell("phbsplConfusion0");
          placeAt(orc1());
          await use(confusion, undefined, [orc1()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc1(), "Confused"), 5000), "Confused");
          const limits = orc1().actor.flags?.["midi-qol"]?.actions ?? {};
          assert.deepEqual([Number(limits.reactionsMax), Number(limits.bonusActionsMax)], [0, 0], "no Reaction and no Bonus Action");
          const drawn = () => game.messages!.contents.slice(-6).some((m: any) => m.flags?.core?.RollTable === "phbsplConfusionB" || /Behavior for the Turn/i.test(`${m.flavor} ${m.content}`));
          assert.isFalse(drawn(), "nothing drawn before its turn");
          const combat = await combatOf(casterToken(), orc1());
          await combat.nextTurn();
          assert.isTrue(await waitFor(drawn, 8000), `the behavior table is drawn at its turn's start: ${JSON.stringify(game.messages!.contents.slice(-3).map((m: any) => [m.flavor, m.flags?.core, String(m.content).slice(0, 80)]))}`);
          rolls(true);
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => !effectNamed(orc1(), "Confused"), 8000), "the save at its turn's end ends it");
        });

        it("218.88 Phantasmal Killer: Disadvantage on attacks and checks; the damage again at each turn end until a save ends it; a first save ends the concentration", async function () {
          await testMessage("218.88", "Phantasmal Killer");
          this.timeout(90000);
          rolls(false);
          const killer = await spell("phbsplPhantasmal");
          assert.deepEqual([...caster().items.get(killer.id).system.activities.get("dnd5eactivity000").save.ability], ["wis"], "a Wisdom save");
          await use(killer, undefined, [orc2()]);
          assert.ok(effectNamed(orc2(), "Fears Manifested"), "Fears Manifested");
          const modes = orc2().actor.system.rolls;
          assert.deepEqual([modes?.attack?.mode, modes?.ability?.check?.mode], [-1, -1], "Disadvantage on attack rolls and ability checks");
          let before = hp(orc2());
          const combat = await combatOf(casterToken(), orc2());
          await combat.nextTurn();
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => hp(orc2()) < before, 8000), "a failed save at its turn end: the damage again");
          assert.ok(effectNamed(orc2(), "Fears Manifested"), "and the spell goes on");
          before = hp(orc2());
          rolls(true);
          await combat.nextTurn();
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => !effectNamed(orc2(), "Fears Manifested"), 8000), "a save ends it");
          assert.equal(hp(orc2()), before, "with no damage");
          await use(killer, undefined, [orc1()]);
          assert.isTrue(await waitFor(() => !caster().statuses.has("concentrating"), 5000), "a save on the first roll ends the concentration");
        });

        it("218.89 Vitriolic Sphere: a creature that fails takes 5d4 Acid at the end of its next turn, once", async function () {
          await testMessage("218.89", "Vitriolic Sphere");
          this.timeout(60000);
          rolls(false);
          const sphere = await spell("phbsplVitriolicS");
          placeAt(orc1());
          await use(sphere, undefined, [orc1()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc1(), "Lingering Acid"), 5000), "Lingering Acid");
          const before = hp(orc1());
          await targetTurnEnds(orc1());
          assert.isTrue(await waitFor(() => !effectNamed(orc1(), "Lingering Acid"), 8000), "it ends at the turn's end");
          const lost = before - hp(orc1());
          assert.isTrue(lost >= 5 && lost <= 20, `5d4 Acid: ${lost}`);
        });

        it("218.90 Death Ward: damage that would drop the target to 0 leaves it at 1 and ends the spell; smaller damage doesn't", async function () {
          await testMessage("218.90", "Death Ward");
          this.timeout(60000);
          const ward = await spell("phbsplDeathWard0");
          const [small, great] = await made(caster(), [damageFeat("5", "bludgeoning", "218 Small"), damageFeat("5000", "bludgeoning", "218 Great")]);
          await use(ward, undefined, [orc2()]);
          assert.ok(effectNamed(orc2(), "Protection from Death"), "warded");
          const full = hp(orc2());
          await use(small, DAMAGE, [orc2()]);
          assert.equal(hp(orc2()), full - 5, "ordinary damage is taken");
          assert.ok(effectNamed(orc2(), "Protection from Death"), "and the ward stays");
          await use(great, DAMAGE, [orc2()]);
          assert.isTrue(await waitFor(() => hp(orc2()) === 1, 5000), `left at 1 Hit Point: ${hp(orc2())}`);
          assert.isTrue(await waitFor(() => !effectNamed(orc2(), "Protection from Death"), 5000), "the spell ends");
          cleanup.push(async () => { for (const s of ["dead", "unconscious", "prone"]) if (orc2().actor.statuses.has(s)) await orc2().actor.toggleStatusEffect(s, { active: false }); });
          await use(great, DAMAGE, [orc2()]);
          assert.isTrue(await waitFor(() => hp(orc2()) === 0, 5000), "the next such damage drops it");
        });

        it("218.91 Fire Shield: only the chosen shield; a creature within 5 feet that hits with a melee attack takes 2d8 of its type, a ranged attacker none", async function () {
          await testMessage("218.91", "Fire Shield");
          this.timeout(60000);
          const shield = await spell("phbsplFireShield");
          pickEffect("Warm Shield");
          await use(shield, "dnd5eactivity000", []);
          assert.isTrue(await waitFor(() => !!effectNamed(casterToken(), "Warm Shield"), 5000), "the warm shield");
          assert.notOk(effectNamed(casterToken(), "Chill Shield"), "not the chill shield");
          const [melee] = await made(orc2().actor, [meleeFeat]);
          const [ranged] = await made(orc1().actor, [strikeFeat]);
          rolls(true);
          const before = [hp(orc2()), hp(orc1())];
          await use(melee, "t218melee0000000", [casterToken()]);
          const burned = before[0] - hp(orc2());
          assert.isTrue(burned >= 2 && burned <= 16, `2d8 Fire to the melee attacker: ${burned}`);
          await use(ranged, STRIKE, [casterToken()]);
          assert.equal(hp(orc1()), before[1], "a ranged attacker 20 feet away takes none");
        });

        it("218.92 Black Tentacles: Difficult Terrain; a creature that fails takes 3d6 and is Restrained, and saves again ending its turn there; one that saves takes nothing", async function () {
          await testMessage("218.92", "Black Tentacles");
          this.timeout(90000);
          rolls(false);
          const tentacles = await spell("phbsplEvardsBlac");
          const terrain = difficultTerrainOnPlacing();
          placeAt(orc1());
          const full = hp(orc1());
          await use(tentacles, undefined, [orc1()]);
          terrain(orc1());
          assert.isTrue(await waitFor(() => orc1().actor.statuses.has("restrained"), 5000), "Restrained");
          const first = full - hp(orc1());
          assert.isTrue(first >= 3 && first <= 18, `3d6 as it appears, once: ${first}`);
          await targetTurnEnds(orc1());
          assert.isTrue(await waitFor(() => full - hp(orc1()) > first, 8000), "the save again as it ends its turn in the area");
          const escape = effectNamed(orc1(), "Restrained")?.flags?.["midi-qol"]?.entries?.find((e: any) => e.on === "action");
          assert.equal(escape?.do?.[0]?.type, "check", "the Restrained effect's action to break free");
        });

        it("218.93 Wind Wall: a Small flying creature and a creature in Gaseous Form can't move into the wall; a Medium flyer and a walker can", async function () {
          await testMessage("218.93", "Wind Wall barred");
          this.timeout(60000);
          const wind = await spell("phbsplWindWall00");
          const o = orc1().document, size = canvas!.grid!.size, start = { x: o.x, y: o.y }, into = { x: o.x, y: o.y - 2 * size };
          keepPlace(orc1());
          // The wall's area with midi's area behaviour, as the cast makes it (a wall template has its own placement): a strip
          // across the square two squares north of Orc1
          const placing = caster().items.get(wind.id).system.activities.get("dnd5eactivity000");
          const [wall]: any[] = await canvas!.scene!.createEmbeddedDocuments("Region", [{ name: "218 Wind Wall", shapes: [{ type: "rectangle", x: into.x, y: into.y + 40, width: size, height: 20 }],
            flags: { dnd5e: { activity: placing.uuid } }, behaviors: [{ type: "midi-qol.regionActivity", system: { sourceItemUuid: wind.uuid, sourceActorUuid: caster().uuid, engine: true,
              activityUuid: placing.uuid, dispositionFilter: 0, excludeSource: false } }] }] as any);
          cleanup.push(() => wall.delete());
          await wait(400);
          const tries = async (label: string) => {
            await o.update(start, { animate: false, teleport: true });
            await wait(300);
            await o.move([into], { animate: false });
            await wait(800);
            return `${label}: ${o.y === into.y ? "in" : "stopped"}`;
          };
          assert.equal(await tries("walking"), "walking: in");
          cleanup.push(() => o.update({ movementAction: "walk" }));
          await o.update({ movementAction: "fly" });
          assert.equal(await tries("a Medium flyer"), "a Medium flyer: in");
          await changed(orc1().actor, "system.traits.size", "sm");
          assert.equal(await tries("a Small flyer"), "a Small flyer: stopped");
          await o.update({ movementAction: "walk" });
          assert.equal(await tries("Small, walking"), "Small, walking: in");
          await orc1().actor.update({ "system.traits.size": "med" });
          const gas = await spell("phbsplGaseousFor");
          await use(gas, undefined, [orc1()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc1(), "Gaseous Form"), 5000), "in Gaseous Form");
          assert.equal(await tries("in Gaseous Form"), "in Gaseous Form: stopped");
        });

        it("218.94 Conjure Woodland Beings: casting deals nothing; a creature the Emanation comes over saves against Force damage; Disengage is midi's action", async function () {
          await testMessage("218.94", "Conjure Woodland Beings");
          this.timeout(90000);
          rolls(false);
          const beings = await spell("phbsplConjureWoo");
          const before = [hp(orc2()), hp(orc1())];
          keepPlace(casterToken());
          await use(beings, "dnd5eactivity000", []);
          await wait(1500);
          assert.deepEqual([hp(orc2()), hp(orc1())], before, "the cast harms nobody (Orc2 is 5 feet away)");
          // The caster steps a square and back: the Emanation comes over Orc2 again
          const c = casterToken().document, here = { x: c.x, y: c.y };
          await c.move([{ x: c.x + canvas!.grid!.size, y: c.y - canvas!.grid!.size * 3 }], { animate: false });
          await wait(1000);
          await c.move([here], { animate: false });
          assert.isTrue(await waitFor(() => hp(orc2()) < before[0], 10000), `Orc2 saves as the Emanation comes over it: ${before[0] - hp(orc2())}`);
          const lost = before[0] - hp(orc2());
          assert.isTrue(lost >= 5 && lost <= 40, `5d8 Force: ${lost}`);
          assert.equal(hp(orc1()), before[1], "Orc1, 20 feet away, is untouched");
          const combat = await combatOf(casterToken(), orc2());
          await use(beings, "GAQKUmYcWR3SjxiV", []);
          assert.isTrue(await waitFor(() => caster().statuses.has("disengaged"), 5000), "Disengaged");
          cleanup.push(async () => { if (caster().statuses.has("disengaged")) await caster().toggleStatusEffect("disengaged", { active: false }); });
          void combat;
        });

        it("218.95 Conjure Minor Elementals: an attack that hits a creature within 15 feet deals 2d8 more of the chosen type; one 20 feet away none; Difficult Terrain for enemies", async function () {
          await testMessage("218.95", "Conjure Minor Elementals");
          this.timeout(90000);
          const elementals = await spell("phbsplConjureMin");
          const [strike] = await made(caster(), [strikeFeat]);
          const terrain = difficultTerrainOnPlacing();
          await use(elementals, "VSwMJFQoi3KU3Ais", []);
          assert.isTrue(await waitFor(() => !!effectNamed(casterToken(), "Elemental Spirits"), 5000), "Elemental Spirits on the caster");
          const region = terrain(orc2());
          assert.deepEqual(region.behaviors.find((b: any) => b.type === "dnd5e.difficultTerrain").system._getTerrainEffects(casterToken().document, {}), [], "no difficult terrain for the caster");
          rolls(true);
          pickChoice("cold");
          let before = hp(orc2());
          const near = await use(strike, STRIKE, [orc2()]);
          const lost = before - hp(orc2());
          assert.isTrue(lost >= 3 && lost <= 34, `1 and 2d8 (doubled on a critical) to a creature 5 feet away: ${lost}`);
          const types = [...(near?.bonusDamageRolls ?? []), ...(near?.damageRolls ?? [])].map((r: any) => r.options?.type);
          assert.include(types, "cold", `the chosen type: ${types}`);
          before = hp(orc1());
          await use(strike, STRIKE, [orc1()]);
          assert.isTrue(before - hp(orc1()) <= 2, `only the strike's own damage 20 feet away: ${before - hp(orc1())}`);
        });

        it("218.96 Aura of Life: casting heals nobody; the caster and an ally in the aura resist Necrotic, an enemy doesn't; an ally at 0 Hit Points regains 1 at its turn's start", async function () {
          await testMessage("218.96", "Aura of Life");
          this.timeout(90000);
          const aura = await spell("phbsplAuraofLife");
          const ally = getToken(actor2Name) as any;
          await ally.actor.update({ "system.attributes.hp.value": 0 });
          await use(aura, undefined, []);
          assert.isTrue(await waitFor(() => !!effectNamed(casterToken(), "Aura of Life") && !!effectNamed(ally, "Aura of Life"), 8000), "the caster and the ally 10 feet away have the aura's effect");
          assert.equal(hp(ally), 0, "the cast heals nobody");
          assert.isTrue(ally.actor.system.traits.dr.value.has("necrotic"), "Resistance to Necrotic");
          assert.notOk(effectNamed(orc2(), "Aura of Life"), "not an enemy inside it");
          const combat = await combatOf(casterToken(), ally);
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => hp(ally) === 1, 8000), `1 Hit Point at its turn's start: ${hp(ally)}`);
        });

        it("218.97 Ice Storm: the damage as cast, and the area stays as Difficult Terrain", async function () {
          await testMessage("218.97", "Ice Storm");
          this.timeout(60000);
          rolls(false);
          const storm = await spell("phbsplIceStorm00");
          const terrain = difficultTerrainOnPlacing();
          placeAt(orc1());
          const before = hp(orc1());
          await use(storm, undefined, [orc1()]);
          assert.isTrue(hp(orc1()) < before, "Orc1 takes the hail");
          await wait(1500);
          terrain(orc1());
        });

        it("218.98 Banishment: a banished creature's token is hidden while the spell lasts and shown again when it ends", async function () {
          await testMessage("218.98", "Banishment");
          this.timeout(60000);
          rolls(false);
          const banish = await spell("phbsplBanishment");
          cleanup.push(() => orc2().document.update({ hidden: false }));
          await use(banish, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Banished") && orc2().document.hidden, 5000), "Banished and hidden");
          await effectNamed(orc2(), "Banished").delete();
          assert.isTrue(await waitFor(() => !orc2().document.hidden, 5000), "shown again as the spell ends");
        });

        it("218.99 Resilient Sphere: an enclosed creature takes no damage from outside and deals none outside", async function () {
          await testMessage("218.99", "Resilient Sphere");
          this.timeout(60000);
          rolls(false);
          const sphere = await spell("phbsplOtilukesRe");
          const [hurt] = await made(caster(), [damageFeat("7", "fire")]);
          const [orcHurt] = await made(orc2().actor, [damageFeat("7", "fire")]);
          await use(sphere, undefined, [orc2()]);
          assert.ok(effectNamed(orc2(), "Enclosed in Sphere"), "enclosed");
          const before = [hp(orc2()), hp(casterToken())];
          await use(hurt, DAMAGE, [orc2()]);
          assert.equal(hp(orc2()), before[0], "nothing gets in");
          await use(orcHurt, DAMAGE, [casterToken()]);
          assert.equal(hp(casterToken()), before[1], "nothing gets out");
          await effectNamed(orc2(), "Enclosed in Sphere").delete();
          await wait(500);
          await use(hurt, DAMAGE, [orc2()]);
          assert.equal(hp(orc2()), before[0] - 7, "the damage is taken once the sphere is gone");
        });

        it("218.100 Compulsion: Designate Direction moves a Charmed creature its Speed that way, then it saves; a success ends the spell on it", async function () {
          await testMessage("218.100", "Compulsion");
          this.timeout(90000);
          rolls(false);
          const compulsion = await spell("phbsplCompulsion");
          keepPlace(orc1());
          await use(compulsion, "dnd5eactivity000", [orc1()]);
          assert.ok(orc1().actor.statuses.has("charmed"), "Charmed");
          const at = { x: orc1().document.x, y: orc1().document.y };
          const speed = orc1().actor.system.attributes.movement.walk ?? orc1().actor.system.attributes.movement.speeds?.walk;
          await use(compulsion, "mqsCompelDirectn", [orc1()], { choices: { direction: "w" } });
          await wait(1000);
          assert.deepEqual({ x: orc1().document.x, y: orc1().document.y }, { x: at.x - speed / canvas!.grid!.distance * canvas!.grid!.size, y: at.y }, `its Speed (${speed} feet) west`);
          assert.ok(orc1().actor.statuses.has("charmed"), "a failed save keeps it Charmed");
          rolls(true);
          await use(compulsion, "mqsCompelDirectn", [orc1()], { choices: { direction: "e" } });
          assert.isTrue(await waitFor(() => !orc1().actor.statuses.has("charmed"), 5000), "a success ends it");
          // The token's prepared position follows its animation: read once the move has landed
          assert.isTrue(await waitFor(() => orc1().document.x === at.x, 5000), `after moving back east (${orc1().document.x})`);
        });

        it("218.101 Guardian of Faith: an enemy that starts its turn within 10 feet of the guardian takes 20 Radiant on a failed save; the damage comes off the feature's 60, and at 60 the summoning ends and the guardian is removed", async function () {
          await testMessage("218.101", "Guardian of Faith");
          this.timeout(90000);
          rolls(false);
          const guardianSpell = await spell("phbsplGuardianof");
          const fresh: any = await fromUuid(guardianSpell.uuid);
          const summon = fresh.system.activities.find((a: any) => a.type === "summon");
          const before = new Set(canvas!.scene!.tokens.map((t: any) => t.id));
          // The Large guardian placed west of Orc2, adjacent to it
          await midi().completeActivityUse(summon, { consume: { spellSlot: false }, create: { summons: true },
            summons: { placements: [{ x: orc2().document.x - 200, y: orc2().document.y - 100, elevation: 0 }] },
            midiOptions: { workflowOptions: { targetConfirmation: "none" } } }, { configure: false }, {});
          assert.isTrue(await waitFor(() => canvas!.scene!.tokens.some((t: any) => !before.has(t.id)), 8000), "the guardian appears");
          const guardian: any = canvas!.scene!.tokens.find((t: any) => !before.has(t.id));
          cleanup.push(async () => { const a = guardian.actor; await canvas!.scene!.deleteEmbeddedDocuments("Token", [guardian.id]).catch(() => 0); if (a && !a.isToken) await a.delete().catch(() => 0); });
          await wait(1500);
          const hpBefore = hp(orc2());
          const combat = await combatOf(casterToken(), orc2());
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => hp(orc2()) === hpBefore - 20, 10000), `Orc2 takes 20 at its turn's start: ${hpBefore} -> ${hp(orc2())}`);
          const pool = () => guardian.actor.items.find((i: any) => i.system.identifier === "guarded-area");
          assert.isTrue(await waitFor(() => pool().system.uses.spent === 20, 5000), `the damage dealt is taken from the feature's 60: ${pool().system.uses.spent}`);
          assert.isTrue(canvas!.scene!.tokens.has(guardian.id), "the guardian stays while it has damage left to deal");
          assert.ok(caster().effects.find((e: any) => e.origin === guardianSpell.uuid), "the summoner has midi's effect for the spell (Auto remove summoned creatures is on)");
          await pool().update({ "system.uses.spent": 40 });
          await combat.nextTurn();
          await combat.nextTurn();
          const second = await waitFor(() => hp(orc2()) === hpBefore - 40 && pool().system.uses.spent === 60, 10000);
          assert.isTrue(second, `20 more the next round, 60 in all: ${hpBefore - hp(orc2())}, ${pool().system.uses.spent}, round ${combat.round} turn ${combat.turn}`);
          assert.isTrue(await waitFor(() => !canvas!.scene!.tokens.has(guardian.id), 8000), "the guardian is removed once it has dealt 60");
          assert.notOk(caster().effects.find((e: any) => e.origin === guardianSpell.uuid), "with the summoner's effect for the spell");
          await combat.nextTurn();
          await combat.nextTurn();
          await wait(1500);
          assert.equal(hp(orc2()), hpBefore - 40, "and Orc2 is harmed no more");
          assert.equal(hp(casterToken()), caster().system.attributes.hp.max, "its summoner, beside it all along, was never asked to save");
        });

        it("218.102 Giant Insect: the insect disappears when it drops to 0 Hit Points, and the spell ends", async function () {
          await testMessage("218.102", "Giant Insect");
          this.timeout(60000);
          const insectSpell = await spell("phbsplGiantInsec");
          const fresh: any = await fromUuid(insectSpell.uuid);
          const summon = fresh.system.activities.find((a: any) => a.type === "summon");
          const before = new Set(canvas!.scene!.tokens.map((t: any) => t.id));
          await midi().completeActivityUse(summon, { consume: { spellSlot: false }, create: { summons: true },
            summons: { profile: summon.profiles[0]._id, placements: [{ x: casterToken().document.x + 200, y: casterToken().document.y, elevation: 0 }] },
            midiOptions: { workflowOptions: { targetConfirmation: "none" } } }, { configure: false }, {});
          assert.isTrue(await waitFor(() => canvas!.scene!.tokens.some((t: any) => !before.has(t.id)), 8000), "the insect appears");
          const insect: any = canvas!.scene!.tokens.find((t: any) => !before.has(t.id));
          cleanup.push(async () => { await canvas!.scene!.tokens.get(insect.id)?.delete().catch(() => 0); });
          const concentrating = () => caster().effects.some((e: any) => e.statuses.has("concentrating"));
          assert.isTrue(await waitFor(() => !!insect.flags?.dnd5e?.dependentOn && concentrating(), 5000), "it depends on the caster's concentration");
          await insect.actor.update({ "system.attributes.hp.value": 1 });
          await wait(1000);
          assert.isTrue(canvas!.scene!.tokens.has(insect.id), "it stays at 1 Hit Point");
          await insect.actor.update({ "system.attributes.hp.value": 0 });
          assert.isTrue(await waitFor(() => !canvas!.scene!.tokens.has(insect.id), 8000), "it disappears at 0 Hit Points");
          assert.isTrue(await waitFor(() => !concentrating(), 8000), "and the spell ends");
        });

        it("218.103 Control Water: the whirlpool holds a creature until it pulls away; one that enters or ends its turn there saves against 2d8, and one starting its turn there is pulled 10 feet toward its centre", async function () {
          await testMessage("218.103", "Control Water");
          this.timeout(120000);
          rolls(true);
          const water = await spell("phbsplControlWat");
          const o = orc1().document, size = canvas!.grid!.size;
          keepPlace(orc1());
          // West of the others, so that only Orc1 is in the whirlpool (25 feet: 5 squares around its centre)
          await o.update({ x: o.x - 4 * size }, { animate: false, teleport: true });
          await wait(400);
          const centre = { x: o.x, y: o.y }, outside = { x: o.x - 8 * size, y: o.y }, inside = { x: o.x - 2 * size, y: o.y };
          const full = hp(orc1());
          placeAt(orc1());
          await use(water, "dnd5eactivity000", []);
          assert.isTrue(await waitFor(() => !!effectNamed(orc1(), "In the Whirlpool"), 5000), "a creature there as the whirlpool forms is in it");
          assert.equal(hp(orc1()), full, "and takes nothing from the casting");
          const goes = async (to: { x: number, y: number }) => { await o.move([to], { animate: false }); await wait(1200); return o.x; };
          assert.equal(await goes(outside), centre.x - 4 * size, "it can't swim out of the whirlpool: stopped on the last square inside it");
          await o.update(centre, { animate: false, teleport: true });
          await wait(400);
          assert.isTrue(await midi().entries.takeAction(effectNamed(orc1(), "In the Whirlpool"), "pull-away", orc1().actor), "Pull Away is taken");
          assert.isTrue(await waitFor(() => !!effectNamed(orc1(), "Pulled Away"), 5000), "the Athletics check passes: Pulled Away");
          assert.equal(await goes(outside), outside.x, "and it swims out");
          assert.isTrue(await waitFor(() => !effectNamed(orc1(), "In the Whirlpool"), 5000), "no longer in the whirlpool");
          assert.equal(hp(orc1()), full, "unharmed so far");
          assert.equal(await goes(inside), inside.x, "it moves back in");
          assert.isTrue(await waitFor(() => hp(orc1()) < full, 8000), "and saves against 2d8 as it enters");
          const entered = full - hp(orc1());
          assert.isTrue(entered >= 1 && entered <= 16, `2d8, half on a success: ${entered}`);
          await effectNamed(orc1(), "Pulled Away")?.delete();
          const combat = await combatOf(casterToken(), orc1());
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => o.x === centre.x, 8000), `starting its turn there it is pulled 10 feet toward the centre: ${o.x}`);
          await combat.nextTurn();
          assert.isTrue(await waitFor(() => full - hp(orc1()) > entered, 8000), "and it saves again ending its turn there");
        });

        it("218.104 Freedom of Movement: a Grappled target is offered an escape that ends the condition", async function () {
          await testMessage("218.104", "Freedom of Movement");
          this.timeout(60000);
          const freedom = await spell("phbsplFreedomofM");
          await use(freedom, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Unrestricted Movement"), 5000), "the spell's effect");
          const effect = effectNamed(orc2(), "Unrestricted Movement");
          cleanup.push(() => orc2().actor.effects.get(effect.id)?.delete());
          assert.isFalse(await midi().entries.takeAction(effect, "escape", orc2().actor), "not offered while not Grappled");
          await orc2().actor.toggleStatusEffect("grappled", { active: true });
          cleanup.push(() => orc2().actor.toggleStatusEffect("grappled", { active: false }));
          assert.isTrue(await waitFor(() => orc2().actor.statuses.has("grappled"), 5000), "Grappled");
          assert.isTrue(await midi().entries.takeAction(effect, "escape", orc2().actor), "the escape is taken");
          assert.isTrue(await waitFor(() => !orc2().actor.statuses.has("grappled"), 5000), "and the Grappled condition ends");
          assert.ok(effectNamed(orc2(), "Unrestricted Movement"), "the spell's effect stays");
        });

        it("218.105 Polymorph: a target that fails the save is transformed into the chosen Beast with its Hit Points as Temporary Hit Points; with none left the spell ends and it returns to its own form", async function () {
          await testMessage("218.105", "Polymorph");
          this.timeout(120000);
          rolls(false);
          const NAME = "218 Polymorph Target";
          const mine = () => canvas!.scene!.tokens.filter((t: any) => t.name.startsWith(NAME)) as any[];
          await canvas!.scene!.createEmbeddedDocuments("Token", [{ ...orc2().document.toObject(), _id: undefined, name: NAME, actorLink: false,
            x: orc2().document.x - canvas!.grid!.size, y: orc2().document.y }] as any);
          cleanup.push(async () => { for (const t of mine()) { if (t.actor?.isPolymorphed) await t.actor.revertOriginalForm({ renderSheet: false }).catch(() => 0); }
            await wait(500); const ids = mine().map(t => t.id); if (ids.length) await canvas!.scene!.deleteEmbeddedDocuments("Token", ids); });
          assert.isTrue(await waitFor(() => mine().length === 1 && !!mine()[0].object, 5000), "the target's token");
          const settings: any = game.settings.get("midi-qol", "ConfigSettings");
          await game.settings.set("midi-qol", "ConfigSettings", { ...settings, autoUndoTransformations: true } as any);
          cleanup.push(() => game.settings.set("midi-qol", "ConfigSettings", settings));
          // The Beast chosen (dnd5e asks with its compendium browser)
          const beasts: any = game.packs.get("dnd5e.actors24");
          const wolf: any = await beasts.getDocument(beasts.index.find((e: any) => e.name === "Wolf")._id);
          const transformClass: any = (CONFIG as any).DND5E.activityTypes.transform.documentClass;
          const had = Object.getOwnPropertyDescriptor(transformClass.prototype, "queryActor");
          transformClass.prototype.queryActor = async () => wolf.uuid;
          cleanup.push(() => { if (had) Object.defineProperty(transformClass.prototype, "queryActor", had); else delete transformClass.prototype.queryActor; });
          // dnd5e's usage dialog for the transform: confirmed, as the caster would
          answering(app => {
            const cast = app.constructor.name === "TransformUsageDialog" ? app.element?.querySelector('button[data-action="use"]') as HTMLButtonElement | null : null;
            cast?.click();
            return !!cast;
          });
          const poly = await spell("phbsplPolymorph0");
          await use(poly, "dnd5eactivity000", [mine()[0].object]);
          assert.isTrue(await waitFor(() => mine().some(t => t.actor?.isPolymorphed), 15000), `the target that failed is transformed: ${mine().map(t => t.name)}`);
          const form = () => mine().find(t => t.actor?.isPolymorphed);
          const temp = () => form()?.actor.system.attributes.hp.temp ?? 0;
          assert.equal(temp(), wolf.system.attributes.hp.max, "it has the Beast's Hit Points as Temporary Hit Points");
          const concentrating = () => caster().effects.some((e: any) => e.statuses.has("concentrating"));
          assert.isTrue(concentrating(), "the caster concentrates");
          assert.ok(form().actor.effects.find((e: any) => e.name === "Polymorphed"), `the new form keeps the spell's effect: ${form().actor.effects.map((e: any) => e.name)}`);
          await form().actor.applyDamage(temp() - 1);
          await wait(1500);
          assert.isTrue(!!form() && concentrating(), "it stays transformed with 1 Temporary Hit Point left");
          await form().actor.applyDamage(1);
          assert.isTrue(await waitFor(() => !concentrating(), 8000), "with no Temporary Hit Points left the spell ends");
          assert.isTrue(await waitFor(() => !form() && mine().length === 1, 10000), "and the target returns to its own form");
        });

        it("218.106 Hold Monster: the target repeats the save at its turn end; a success ends it", async function () {
          await testMessage("218.106", "Hold Monster");
          this.timeout(60000);
          rolls(false);
          const hold = await spell("phbsplHoldMonste");
          await use(hold, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => orc2().actor.statuses.has("paralyzed"), 5000), "Paralyzed");
          rolls(true);
          await targetTurnEnds(orc2());
          assert.isTrue(await waitFor(() => !orc2().actor.statuses.has("paralyzed"), 8000), "the save at its turn end ends it");
        });

        it("218.107 Dominate Person: damage brings a save, which ends it on a success", async function () {
          await testMessage("218.107", "Dominate Person");
          this.timeout(60000);
          rolls(false);
          const dominate = await spell("phbsplDominatePe");
          const [hurt] = await made(caster(), [damageFeat("1", "bludgeoning")]);
          await use(dominate, undefined, [orc2()]);
          assert.ok(effectNamed(orc2(), "Dominated"), "Dominated");
          await use(hurt, DAMAGE, [orc2()]);
          await wait(1500);
          assert.ok(effectNamed(orc2(), "Dominated"), "a failed save keeps it");
          rolls(true);
          await use(hurt, DAMAGE, [orc2()]);
          assert.isTrue(await waitFor(() => !effectNamed(orc2(), "Dominated"), 8000), "the save ends it");
        });

        /** A level 5 cloud: the save as it appears, at a turn's end in it and on entering it, once a turn; `each` the damage of one failed save with the dice low */
        async function cloudSaves(id: string, each: number, appeared?: () => Promise<void>) {
          rolls(false);
          const cloud = await spell(id);
          const o = orc1().document, size = canvas!.grid!.size;
          keepPlace(orc1());
          // West of the others, so that only Orc1 is in the 20-foot sphere
          await o.update({ x: o.x - 4 * size }, { animate: false, teleport: true });
          await wait(400);
          const inside = { x: o.x, y: o.y }, outside = { x: o.x - 8 * size, y: o.y };
          const full = hp(orc1());
          placeAt(orc1());
          await use(cloud, "dnd5eactivity000", [orc1()]);
          assert.isTrue(await waitFor(() => full - hp(orc1()) === each, 8000), `the save as it appears: ${full - hp(orc1())}`);
          await appeared?.();
          await targetTurnEnds(orc1());
          assert.isTrue(await waitFor(() => full - hp(orc1()) === 2 * each, 8000), `the save ending its turn there: ${full - hp(orc1())}`);
          const goes = async (to: { x: number, y: number }) => { await o.move([to], { animate: false }); await wait(1500); };
          await goes(outside);
          await goes(inside);
          assert.isTrue(await waitFor(() => full - hp(orc1()) === 3 * each, 8000), `the save entering it, on another turn: ${full - hp(orc1())}`);
          await goes(outside);
          await goes(inside);
          await wait(1500);
          assert.equal(full - hp(orc1()), 3 * each, "entering again on the same turn brings no second save");
        }

        it("218.108 Cloudkill: 5d8 Poison as the fog appears, ending a turn in it and entering it, once a turn", async function () {
          await testMessage("218.108", "Cloudkill");
          this.timeout(120000);
          await cloudSaves("phbsplCloudkill0", 5);
        });

        it("218.128 Cloudkill: the fog moves 10 feet away from its caster at the start of the caster's turn; a creature it moves onto saves", async function () {
          await testMessage("218.128", "Cloudkill drifts");
          this.timeout(120000);
          rolls(false);
          const cloud = await spell("phbsplCloudkill0");
          const o = orc1().document, other = orc2().document, size = canvas!.grid!.size;
          keepPlace(orc1()); keepPlace(orc2());
          await o.update({ x: o.x - 4 * size }, { animate: false, teleport: true });
          // 25 feet west of the fog's centre: outside its 20 feet, inside once it has moved 10 feet west
          await other.update({ x: o.x - 5 * size, y: o.y }, { animate: false, teleport: true });
          await wait(400);
          const full = hp(orc1()), otherFull = hp(orc2());
          placeAt(orc1());
          await use(cloud, "dnd5eactivity000", [orc1()]);
          assert.isTrue(await waitFor(() => full - hp(orc1()) === 5, 8000), `the save as it appears: ${full - hp(orc1())}`);
          assert.equal(hp(orc2()), otherFull, "Orc2 starts outside the fog");
          const area = () => canvas!.scene!.regions.contents.find((r: any) => r.flags?.dnd5e?.item === cloud.uuid) as any;
          const centre = () => area().bounds.center;
          assert.sameMembers(area().flags?.["midi-qol"]?.obscures?.seeThrough ?? [], ["blindsight", "feelTremor"], "the fog heavily obscures");
          assert.isFalse(midi().canSee(casterToken(), orc1(), { forceVision: true }), "the caster cannot see a creature in the fog");
          const from = casterToken().document.getCenterPoint ? casterToken().document.getCenterPoint() : casterToken().center;
          const before = { ...centre() };
          await targetTurnEnds(orc1());
          const far = (p: { x: number, y: number }) => Math.hypot(p.x - from.x, p.y - from.y);
          assert.isTrue(await waitFor(() => Math.abs(far(centre()) - far(before) - 2 * size) < 2, 8000), `moved ${far(centre()) - far(before)} px away, expected ${2 * size}`);
          assert.isTrue(await waitFor(() => otherFull - hp(orc2()) === 5, 8000), `the creature the fog moved onto saves: ${otherFull - hp(orc2())}`);
          await wait(1500);
          assert.equal(full - hp(orc1()), 10, "Orc1, still in the fog, saved only as it appeared and ending its turn");
        });

        it("218.109 Insect Plague: 4d10 Piercing as the swarm appears, ending a turn in it and entering it, once a turn; Difficult Terrain", async function () {
          await testMessage("218.109", "Insect Plague");
          this.timeout(120000);
          const terrain = difficultTerrainOnPlacing();
          const obscured = () => orc1().actor.statuses.has("lightlyObscured");
          await cloudSaves("phbsplInsectPlag", 4, async () => assert.isTrue(await waitFor(obscured, 5000), "Lightly Obscured in the swarm"));
          assert.isTrue(obscured(), "Lightly Obscured again once back in the swarm");
          terrain(orc1());
        });

        it("218.110 Contact Other Plane: the caster saves; a failure deals 6d6 Psychic and Incapacitates until a Long Rest, a success nothing", async function () {
          await testMessage("218.110", "Contact Other Plane");
          this.timeout(60000);
          const contact = await spell("phbsplContactOth");
          const full = hp(casterToken());
          cleanup.push(async () => { await effectNamed(casterToken(), "Broken Mind")?.delete(); await caster().update({ "system.attributes.hp.value": full }); });
          rolls(true);
          await use(contact, undefined, []);
          await wait(1000);
          assert.equal(hp(casterToken()), full, "a success: no damage");
          assert.notOk(effectNamed(casterToken(), "Broken Mind"), "and no effect");
          rolls(false);
          await use(contact, undefined, []);
          assert.isTrue(await waitFor(() => full - hp(casterToken()) === 6, 8000), `a failure: 6d6 Psychic to the caster: ${full - hp(casterToken())}`);
          assert.isTrue(await waitFor(() => caster().statuses.has("incapacitated"), 5000), "Incapacitated");
          assert.deepEqual(effectNamed(casterToken(), "Broken Mind")?.flags?.dae?.specialDuration, ["longRest"], "until a Long Rest");
        });

        it("218.130 Contagion: a target immune to the Poisoned condition takes the damage and no Infected effect", async function () {
          await testMessage("218.130", "Contagion, immune to Poisoned");
          this.timeout(60000);
          const contagion = await spell("phbsplContagion0");
          // By an effect: a changed trait on an unlinked token isn't put back by an update to the base actor's value
          const [immunity] = await orc2().actor.createEmbeddedDocuments("ActiveEffect", [{ name: "zz immune to Poisoned", system: { changes: [{ key: "system.traits.ci.value", type: "add", value: "poisoned", phase: "initial" }] } }]);
          cleanup.push(() => immunity.delete().catch(() => undefined));
          assert.isTrue(orc2().actor.system.traits.ci.value.has("poisoned"), "immune to Poisoned");
          const full = hp(orc2());
          rolls(false); pickEffect("Infected (Wisdom)");
          await use(contagion, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => full - hp(orc2()) === 11, 5000), `11d8 Necrotic on the failure: ${full - hp(orc2())}`);
          assert.isTrue(await waitFor(() => !effectNamed(orc2(), "Infected (Wisdom)"), 8000), "the Infected effect does not stay");
          assert.equal(orc2().actor.system.abilities.wis.save.roll.mode, 0, "no Disadvantage on Wisdom saves");
        });

        it("218.111 Contagion: the chosen ability's saves at Disadvantage; three successes at turn ends end it, three failures stop the saves", async function () {
          await testMessage("218.111", "Contagion");
          this.timeout(180000);
          const contagion = await spell("phbsplContagion0");
          const infected = () => effectNamed(orc2(), "Infected (Wisdom)");
          const full = hp(orc2());
          const cast = async () => { rolls(false); pickEffect("Infected (Wisdom)"); await use(contagion, undefined, [orc2()]); };
          await cast();
          assert.isTrue(await waitFor(() => !!infected(), 5000), "the chosen Infected effect");
          assert.equal(full - hp(orc2()), 11, "11d8 Necrotic on the failure");
          assert.isTrue(orc2().actor.statuses.has("poisoned"), "Poisoned");
          assert.notOk(effectNamed(orc2(), "Infected (Strength)"), "only the chosen ability's");
          assert.equal(orc2().actor.system.abilities.wis.save.roll.mode, -1, "Disadvantage on Wisdom saves");
          assert.equal(orc2().actor.system.abilities.str.save.roll.mode, 0, "not on Strength saves");
          const combat = await combatOf(casterToken(), orc2());
          const turnEnds = async () => { await combat.nextTurn(); await combat.nextTurn(); await wait(2500); };
          rolls(true);
          await turnEnds();
          await turnEnds();
          assert.ok(infected(), "two successes: still infected");
          await turnEnds();
          assert.isTrue(await waitFor(() => !infected(), 8000), "the third success ends it");
          await cast();
          assert.isTrue(await waitFor(() => !!infected(), 5000), "infected again");
          await turnEnds();
          await turnEnds();
          await turnEnds();
          rolls(true);
          await turnEnds();
          await turnEnds();
          await turnEnds();
          assert.ok(infected(), "after three failures it saves no more: three turns of high rolls leave it infected");
        });

        /** A summon that is removed at 0 Hit Points, the spell ending with it */
        async function summonGoneAtZero(id: string) {
          const summonSpell = await spell(id);
          const fresh: any = await fromUuid(summonSpell.uuid);
          const summon = fresh.system.activities.find((a: any) => a.type === "summon");
          const before = new Set(canvas!.scene!.tokens.map((t: any) => t.id));
          await midi().completeActivityUse(summon, { consume: { spellSlot: false }, create: { summons: true },
            summons: { profile: summon.profiles[0]._id, placements: [{ x: casterToken().document.x + 200, y: casterToken().document.y - 300, elevation: 0 }] },
            midiOptions: { workflowOptions: { targetConfirmation: "none" } } }, { configure: false }, {});
          assert.isTrue(await waitFor(() => canvas!.scene!.tokens.some((t: any) => !before.has(t.id)), 8000), "the summoned creature appears");
          const summoned: any = canvas!.scene!.tokens.find((t: any) => !before.has(t.id));
          cleanup.push(async () => { await canvas!.scene!.tokens.get(summoned.id)?.delete().catch(() => 0); });
          const concentrating = () => caster().effects.some((e: any) => e.statuses.has("concentrating"));
          assert.isTrue(await waitFor(() => !!summoned.flags?.dnd5e?.dependentOn && concentrating(), 5000), "it depends on the caster's concentration");
          assert.isTrue(summoned.actor.system.attributes.hp.value > 1, `it has Hit Points: ${summoned.actor.system.attributes.hp.value}`);
          await summoned.actor.update({ "system.attributes.hp.value": 1 });
          await wait(1000);
          assert.isTrue(canvas!.scene!.tokens.has(summoned.id), "it stays at 1 Hit Point");
          await summoned.actor.update({ "system.attributes.hp.value": 0 });
          assert.isTrue(await waitFor(() => !canvas!.scene!.tokens.has(summoned.id), 8000), "it is removed at 0 Hit Points");
          assert.isTrue(await waitFor(() => !concentrating(), 8000), "and the spell ends");
        }

        it("218.112 Summon Dragon: the spirit disappears when it drops to 0 Hit Points, and the spell ends", async function () {
          await testMessage("218.112", "Summon Dragon");
          this.timeout(60000);
          await summonGoneAtZero("phbsplSummonDrag");
        });

        it("218.113 Arcane Hand: the hand is removed when it drops to 0 Hit Points, and the spell ends", async function () {
          await testMessage("218.113", "Arcane Hand");
          this.timeout(60000);
          await summonGoneAtZero("phbsplBigbysHand");
        });

        it("218.114 Antilife Shell: a living creature can't move into the Emanation; an Undead can", async function () {
          await testMessage("218.114", "Antilife Shell");
          this.timeout(60000);
          const shell = await spell("phbsplAntilifeSh");
          await use(shell, undefined, []);
          await wait(1000);
          // Orc1 is 20 feet west of the caster's column; it tries to walk to the square beside the caster
          const o = orc1().document, start = { x: o.x, y: o.y }, beside = { x: casterToken().document.x - canvas!.grid!.size, y: casterToken().document.y };
          keepPlace(orc1());
          const tries = async () => { await o.update(start, { animate: false, teleport: true }); await wait(400); await o.move([beside], { animate: false }); await wait(1200); return feet(orc1(), casterToken()); };
          assert.isTrue(await tries() > 10, `an Orc is stopped outside the 10-foot barrier: ${feet(orc1(), casterToken())} feet away`);
          await changed(orc1().actor, "system.details.type.value", "undead");
          assert.equal(await tries(), 5, "an Undead walks through it");
        });

        it("218.129 Antilife Shell: a creature inside as it is cast stays and can't walk out; a push is stopped, a teleport is not; the caster moving the barrier across a creature ends the spell", async function () {
          await testMessage("218.129", "Antilife Shell ends");
          this.timeout(60000);
          const shell = await spell("phbsplAntilifeSh");
          const size = canvas!.grid!.size, me = casterToken().document, o = orc2().document;
          keepPlace(casterToken()); keepPlace(orc2());
          const up = () => casterToken().actor.effects.some((e: any) => e.name.includes(shell.name)) && canvas!.scene!.regions.some((r: any) => r.flags?.dnd5e?.item === shell.uuid);
          await use(shell, undefined, []);
          await wait(1500);
          assert.isTrue(up(), "cast with Orc2 5 feet away: the spell stands");
          await o.move([{ x: o.x, y: o.y + 6 * size }], { animate: false });
          await wait(1500);
          assert.isAtMost(feet(orc2(), casterToken()), 10, "Orc2 can't walk out through the barrier");
          assert.isTrue(up(), "and the spell still stands");
          // Orc1, 20 feet away, is pushed to the square beside the caster, then teleports there
          const other = orc1().document, beside = { x: me.x - size, y: me.y };
          keepPlace(orc1());
          await other.move([{ ...beside, action: "forced" }], { animate: false });
          await wait(1500);
          assert.isAbove(feet(orc1(), casterToken()), 10, "a pushed creature is stopped at the barrier");
          await other.move([{ ...beside, action: "blink" }], { animate: false });
          await wait(1500);
          assert.equal(feet(orc1(), casterToken()), 5, "a teleport gets through");
          assert.isTrue(up(), "and the spell still stands");
          // 10 feet east: the barrier leaves Orc1 behind
          await me.move([{ x: me.x + 2 * size, y: me.y }], { animate: false });
          assert.isTrue(await waitFor(() => !up(), 8000), "the caster moved the barrier across a creature: the spell ends");
        });

        it("218.131 Wall of Stone: ten panels as walls that block movement and sight, gone when the spell ends", async function () {
          await testMessage("218.131", "Wall of Stone");
          this.timeout(90000);
          const stone = await spell("phbsplWallofSton");
          const regions: any = canvas!.regions, scene: any = canvas!.scene, size = canvas!.grid!.size;
          const before = new Set(scene.regions.map((r: any) => r.id)), wallsBefore = scene.walls.size;
          // Ten 10-foot panels end to end, running east, 30 feet north of the caster
          regions.placeRegions = async (data: any[], options: any = {}) => {
            delete regions.placeRegions;
            data.forEach((entry, i) => {
              const proposed = entry.shapes[0];
              const shape = { ...proposed, x: casterToken().document.x - 5 * 2 * size + i * 2 * size, y: casterToken().document.y - 6 * size, rotation: 0 };
              options.preConfirm?.({ document: { toObject: () => ({ shapes: [shape], attachment: {} }) } });
            });
            return [];
          };
          cleanup.push(async () => {
            delete regions.placeRegions;
            const made = scene.regions.filter((r: any) => !before.has(r.id)).map((r: any) => r.id);
            if (made.length) await scene.deleteEmbeddedDocuments("Region", made);
          });
          await use(stone, "8GZK7DivdBjael8n", []);
          const panels = () => scene.regions.filter((r: any) => !before.has(r.id));
          const walls = () => scene.walls.filter((w: any) => w.flags?.["midi-qol"]?.barrier);
          // One area holding the ten panels as its shapes
          const shapes = () => panels().reduce((n: number, r: any) => n + r.shapes.length, 0);
          assert.isTrue(await waitFor(() => shapes() === 10, 10000), `ten panels: ${shapes()} in ${panels().length} area(s)`);
          assert.isTrue(await waitFor(() => walls().length >= 1, 10000), "the panels are walls");
          // End to end they span 100 feet
          const xs = walls().flatMap((w: any) => [w.c[0], w.c[2]]);
          assert.closeTo(Math.max(...xs) - Math.min(...xs), 20 * size, 2, `the walls span the ten panels: ${walls().length} wall(s)`);
          for (const wall of walls()) {
            assert.equal(wall.move, CONST.WALL_MOVEMENT_TYPES.NORMAL, "blocks movement");
            assert.equal(wall.sight, CONST.WALL_SENSE_TYPES.NORMAL, "blocks sight");
          }
          // Each panel an object Midi QOL World can attack: the spell's settings (AC 15, 180 Hit Points for a square panel)
          for (const wall of walls()) assert.deepEqual(wall.flags?.["midi-qol-world"]?.interactable?.object, { ac: 15, hp: { value: 180, max: 180 }, onZero: "destroy" }, "a panel's object record");
          const world: any = game.modules.get("midi-qol-world");
          if (world?.active) assert.include(world.api.objects.profile(walls()[0]), { ac: 15, onZero: "destroy" }, "Midi QOL World reads it");
          const concentration = casterToken().actor.effects.find((e: any) => e.name.includes(stone.name));
          assert.ok(concentration, "the caster concentrates on it");
          await concentration.delete();
          assert.isTrue(await waitFor(() => panels().length === 0 && scene.walls.size === wallsBefore, 10000), `the wall goes with the spell: ${panels().length} panels, ${scene.walls.size - wallsBefore} walls left`);
        });

        /** The next placement puts each of the use's panels where `at` says (x, y, rotation) */
        function placePanels(at: (i: number) => { x: number, y: number, rotation: number }) {
          const regions: any = canvas!.regions, scene: any = canvas!.scene;
          const before = new Set(scene.regions.map((r: any) => r.id)), wallsBefore = new Set(scene.walls.map((w: any) => w.id));
          regions.placeRegions = async (data: any[], options: any = {}) => {
            delete regions.placeRegions;
            data.forEach((entry, i) => options.preConfirm?.({ document: { toObject: () => ({ shapes: [{ ...entry.shapes[0], ...at(i) }], attachment: {} }) } }));
            return [];
          };
          cleanup.push(async () => {
            delete regions.placeRegions;
            const made = scene.regions.filter((r: any) => !before.has(r.id)).map((r: any) => r.id);
            if (made.length) await scene.deleteEmbeddedDocuments("Region", made);
            await wait(500);
            const walls = scene.walls.filter((w: any) => !wallsBefore.has(w.id)).map((w: any) => w.id);
            if (walls.length) await scene.deleteEmbeddedDocuments("Wall", walls);
          });
          return { newWalls: () => scene.walls.filter((w: any) => !wallsBefore.has(w.id)) as any[] };
        }

        it("218.132 Wall of Stone: a creature inside a closed loop of panels makes the Enclosed save; a success spends its Reaction (the Enclosed activity's macro)", async function () {
          await testMessage("218.132", "Wall of Stone, enclosed");
          this.timeout(90000);
          const stone = await spell("phbsplWallofSton");
          await combatOf(casterToken(), orc1());
          const size = canvas!.grid!.size, o = orc1().document;
          // A 30 by 20 foot loop of the ten panels around Orc1 alone: three along the top, two down, three back, two up
          const left = o.x - 2 * size + size / 2, top = o.y - 2 * size + size / 2;
          const corners = [[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 90], [3, 1, 90], [3, 2, 180], [2, 2, 180], [1, 2, 180], [0, 2, 270], [0, 1, 270]];
          const { newWalls } = placePanels(i => ({ x: left + corners[i][0] * 2 * size, y: top + corners[i][1] * 2 * size, rotation: corners[i][2] }));
          rolls(true);
          await use(stone, "8GZK7DivdBjael8n", []);
          assert.isTrue(await waitFor(() => midi().hasUsedReaction(orc1().actor), 10000), "Orc1, enclosed, saved and its Reaction is spent");
          await wait(1500);
          assert.equal(newWalls().filter(w => w.flags?.["midi-qol"]?.barrier).length, 10, "the wall stands after the Enclosed save (the save is no new casting)");
          assert.ok(casterToken().actor.effects.find((e: any) => e.name.includes(stone.name)), "the caster still concentrates on it");
          assert.isFalse(midi().hasUsedReaction(orc2().actor), "Orc2, outside the loop, is not asked");
        });

        it("218.133 Wall of Stone: held for its full 10 minutes the panels become permanent walls (the Enclosed activity's macro)", async function () {
          await testMessage("218.133", "Wall of Stone, permanent");
          this.timeout(90000);
          const stone = await spell("phbsplWallofSton");
          const size = canvas!.grid!.size, me = casterToken().document;
          const { newWalls } = placePanels(i => ({ x: me.x - 10 * size + i * 2 * size, y: me.y - 6 * size, rotation: 0 }));
          await use(stone, "8GZK7DivdBjael8n", []);
          const barrier = () => newWalls().filter(w => w.flags?.["midi-qol"]?.barrier);
          assert.isTrue(await waitFor(() => barrier().length === 10, 10000), `the ten panels: ${barrier().length}`);
          cleanup.push(() => game.time.advance(-600));
          await game.time.advance(600);
          assert.isTrue(await waitFor(() => !casterToken().actor.effects.some((e: any) => e.name.includes(stone.name)), 10000), "the spell has run out");
          assert.isTrue(await waitFor(() => barrier().length === 0 && newWalls().length === 10, 10000), `ten ordinary walls stay: ${newWalls().length} walls, ${barrier().length} still the spell's`);
          for (const wall of newWalls()) {
            assert.equal(wall.move, CONST.WALL_MOVEMENT_TYPES.NORMAL, "still blocks movement");
            assert.equal(wall.flags?.["midi-qol-world"]?.interactable?.object?.hp?.max, 180, "still an object with its Hit Points");
          }
        });

        it("218.134 Wall of Stone, dnd5e's own copy through the overlay: Hit Points from the overlay's settings, the Enclosed save and permanent walls", async function () {
          await testMessage("218.134", "Wall of Stone overlay");
          this.timeout(120000);
          const source = (await game.packs.get("dnd5e.spells24")!.getDocuments() as any[]).find(d => d.name === "Wall of Stone");
          const [stone] = await casterToken().actor.createEmbeddedDocuments("Item", [source.toObject()]) as any[];
          cleanup.push(() => casterToken().actor.items.get(stone.id)?.delete());
          const fresh = () => casterToken().actor.items.get(stone.id) as any;
          assert.isTrue(await waitFor(() => !!fresh().system.activities.get("mqsEnclosedSv000") && fresh().system.activities.get("8GZK7DivdBjael8n")?.regionBarrier?.enabled, 10000), "the overlay adds the Enclosed activity and the barrier");
          const combat = await combatOf(casterToken(), orc1());
          const size = canvas!.grid!.size, o = orc1().document;
          const left = o.x - 2 * size + size / 2, top = o.y - 2 * size + size / 2;
          const corners = [[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 90], [3, 1, 90], [3, 2, 180], [2, 2, 180], [1, 2, 180], [0, 2, 270], [0, 1, 270]];
          const { newWalls } = placePanels(i => ({ x: left + corners[i][0] * 2 * size, y: top + corners[i][1] * 2 * size, rotation: corners[i][2] }));
          rolls(true);
          await use(fresh(), "8GZK7DivdBjael8n", []);
          const barrier = () => newWalls().filter(w => w.flags?.["midi-qol"]?.barrier);
          assert.isTrue(await waitFor(() => barrier().length === 10, 10000), `the ten panels: ${barrier().length}`);
          assert.deepEqual(barrier()[0].flags?.["midi-qol-world"]?.interactable?.object, { ac: 15, hp: { value: 180, max: 180 }, onZero: "destroy" }, "the overlay's settings give the panels' AC and Hit Points");
          assert.isTrue(await waitFor(() => midi().hasUsedReaction(orc1().actor), 10000), "Orc1, enclosed, saved and its Reaction is spent");
          // Out of combat the spell's time runs by the clock
          await combat.delete();
          await wait(500);
          cleanup.push(() => game.time.advance(-600));
          await game.time.advance(600);
          assert.isTrue(await waitFor(() => barrier().length === 0 && newWalls().length === 10, 15000), `ten ordinary walls stay: ${newWalls().length} walls, ${barrier().length} still the spell's`);
        });

        it("218.135 The SRD spells that had relied on an overlay carry its automation themselves: no overlay acts on them", async function () {
          await testMessage("218.135", "SRD spells with their overlay merged");
          this.timeout(120000);
          const merged = ["phbsplRemoveCurs", "phbsplHaste00000", "phbsplDispelMagi", "phbsplSpiritGuar", "phbsplCounterspe", "phbsplMoonbeam00", "phbsplMistyStep0",
            "phbsplLesserRest", "phbsplWallofForc", "phbsplWallofFire", "phbsplDimensionD"];
          const items: any[] = [];
          for (const id of merged) items.push(await spell(id));
          // Time for an overlay's part to be added, were one to act
          await wait(4000);
          for (const item of items) {
            const fresh: any = casterToken().actor.items.get(item.id);
            assert.equal(fresh.flags?.["midi-qol"]?.overlayMode, "disable", `${fresh.name}: overlays are off for it`);
            assert.isFalse(fresh.effects.some((e: any) => typeof e.flags?.["midi-qol"]?.overlayPart === "object"), `${fresh.name}: no overlay marker`);
            assert.ok(fresh.flags?.cat?.automation?.version, `${fresh.name}: an automation`);
          }
          const barrier = (id: string) => (casterToken().actor.items.find((i: any) => i._stats?.compendiumSource?.endsWith(id)) as any).system.activities.contents.some((a: any) => a.regionBarrier?.enabled);
          assert.isTrue(barrier("phbsplWallofForc"), "Wall of Force: its barrier is its own");
          assert.isTrue(barrier("phbsplWallofFire"), "Wall of Fire: its barrier is its own");
          const moonbeam: any = casterToken().actor.items.find((i: any) => i._stats?.compendiumSource?.endsWith("phbsplMoonbeam00"));
          assert.ok(moonbeam.system.activities.get("mqeMoonbeamMove0"), "Moonbeam: Move the Beam is its own activity");
        });

        it("218.136 Lesser Restoration and Remove Curse (SRD items): the condition and the curse end with overlays off for them", async function () {
          await testMessage("218.136", "Lesser Restoration, Remove Curse");
          this.timeout(60000);
          const restoration = await spell("phbsplLesserRest"), uncurse = await spell("phbsplRemoveCurs");
          const actor = orc2().actor;
          await actor.toggleStatusEffect("poisoned", { active: true });
          cleanup.push(() => actor.toggleStatusEffect("poisoned", { active: false }));
          await use(restoration, undefined, [orc2()], { choices: { restore: ["poisoned"] } });
          assert.isTrue(await waitFor(() => !actor.statuses.has("poisoned"), 8000), "Lesser Restoration ends Poisoned");
          const [curse] = await actor.createEmbeddedDocuments("ActiveEffect", [{ name: "zz curse", statuses: ["cursed"] }]);
          cleanup.push(() => curse.delete().catch(() => undefined));
          await use(uncurse, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => !actor.effects.get(curse.id), 8000), "Remove Curse ends the curse");
        });

        it("218.137 Contagion: Lesser Restoration ends its Poisoned only if the target makes the Constitution save; a success ends the spell on it", async function () {
          await testMessage("218.137", "Contagion resists a cure");
          this.timeout(90000);
          const contagion = await spell("phbsplContagion0"), restoration = await spell("phbsplLesserRest");
          const infected = () => effectNamed(orc2(), "Infected (Wisdom)");
          rolls(false); pickEffect("Infected (Wisdom)");
          await use(contagion, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => !!infected(), 5000), "infected");
          const cure = () => use(restoration, undefined, [orc2()], { choices: { restore: ["poisoned"] } });
          await cure();
          await wait(2000);
          assert.ok(infected(), "the save fails: the Infected effect stays");
          assert.isTrue(orc2().actor.statuses.has("poisoned"), "and the target is still Poisoned");
          rolls(true);
          await cure();
          assert.isTrue(await waitFor(() => !infected(), 8000), "the save succeeds: the spell ends on the target");
          assert.isFalse(orc2().actor.statuses.has("poisoned"), "no longer Poisoned");
          assert.equal(orc2().actor.system.abilities.wis.save.roll.mode, 0, "and no Disadvantage left behind");
        });

        it("218.138 Contact Other Plane: a Greater Restoration cast on the victim ends Broken Mind, whatever it was asked to remove", async function () {
          await testMessage("218.138", "Broken Mind ends with Greater Restoration");
          this.timeout(60000);
          const contact = await spell("phbsplContactOth"), restoration = await spell("phbsplGreaterRes");
          const actor = orc2().actor;
          // The effect as the spell applies it, on another creature (its own caster is Incapacitated by it)
          const data = contact.effects.get("mqsContactBroken").toObject();
          const [broken] = await actor.createEmbeddedDocuments("ActiveEffect", [{ ...data, origin: contact.uuid }]);
          cleanup.push(() => actor.effects.get(broken.id)?.delete().catch(() => undefined));
          assert.isTrue(await waitFor(() => actor.statuses.has("incapacitated"), 5000), "Broken Mind: Incapacitated");
          // Another spell cast on it changes nothing
          await use(await spell("phbsplLesserRest"), undefined, [orc2()]);
          await wait(1000);
          assert.ok(actor.effects.get(broken.id), "another spell leaves it");
          await use(restoration, undefined, [orc2()], { choices: { restore: "other" } });
          assert.isTrue(await waitFor(() => !actor.effects.get(broken.id), 8000), "Greater Restoration ends it");
          assert.isFalse(actor.statuses.has("incapacitated"), "no longer Incapacitated");
        });

        it("218.115 Greater Restoration: the chosen one of an Exhaustion level, Charmed, Petrified or a curse is removed", async function () {
          await testMessage("218.115", "Greater Restoration");
          this.timeout(60000);
          const restoration = await spell("phbsplGreaterRes");
          const actor = orc2().actor;
          await changed(actor, "system.attributes.exhaustion", 2);
          await actor.toggleStatusEffect("charmed", { active: true });
          await actor.toggleStatusEffect("petrified", { active: true });
          cleanup.push(async () => { for (const s of ["charmed", "petrified"]) await actor.toggleStatusEffect(s, { active: false }); });
          await use(restoration, undefined, [orc2()], { choices: { restore: "exhaustion" } });
          assert.isTrue(await waitFor(() => actor.system.attributes.exhaustion === 1, 5000), `one Exhaustion level removed: ${actor.system.attributes.exhaustion}`);
          assert.isTrue(actor.statuses.has("charmed") && actor.statuses.has("petrified"), "the conditions stay");
          await use(restoration, undefined, [orc2()], { choices: { restore: "petrified" } });
          assert.isTrue(await waitFor(() => !actor.statuses.has("petrified"), 5000), "Petrified removed");
          assert.isTrue(actor.statuses.has("charmed"), "Charmed stays");
          assert.equal(actor.system.attributes.exhaustion, 1, "no further Exhaustion level");
          await use(restoration, undefined, [orc2()], { choices: { restore: "charmed" } });
          assert.isTrue(await waitFor(() => !actor.statuses.has("charmed"), 5000), "Charmed removed");
        });

        it("218.116 Geas: casting deals nothing; acting against the command deals 5d10 Psychic, once a day", async function () {
          await testMessage("218.116", "Geas");
          this.timeout(60000);
          rolls(false);
          const geas = await spell("phbsplGeas000000");
          const full = hp(orc2());
          await use(geas, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Under Orders"), 5000), "Charmed by the command");
          assert.equal(hp(orc2()), full, "the casting deals no damage");
          assert.isTrue(await midi().entries.takeAction(effectNamed(orc2(), "Under Orders"), "defies", orc2().actor), "it acts against the command");
          assert.isTrue(await waitFor(() => full - hp(orc2()) === 5, 8000), `5d10 Psychic: ${full - hp(orc2())}`);
          await midi().entries.takeAction(effectNamed(orc2(), "Under Orders"), "defies", orc2().actor);
          await wait(1500);
          assert.equal(full - hp(orc2()), 5, "no more than once a day");
          assert.ok(effectNamed(orc2(), "Under Orders"), "still under orders");
          // A new day ends the mark: it can be punished again
          assert.equal(effectNamed(orc2(), "Geas: Punished Today")?.duration.expiry, "newDay", "marked until the next new day");
          await (globalThis as any).DAE.expireEffect(effectNamed(orc2(), "Geas: Punished Today"));
          assert.isTrue(await waitFor(() => !effectNamed(orc2(), "Geas: Punished Today"), 5000), "expired, the mark is deleted");
          await midi().entries.takeAction(effectNamed(orc2(), "Under Orders"), "defies", orc2().actor);
          assert.isTrue(await waitFor(() => full - hp(orc2()) === 10, 8000), `a new day: 5d10 again: ${full - hp(orc2())}`);
        });

        it("218.117 Dream: the trance is the messenger's; a dreamer that fails takes the 3d6 Psychic only when it wakes, one that saves nothing", async function () {
          await testMessage("218.117", "Dream");
          this.timeout(60000);
          const dream = await spell("phbsplDream00000");
          await use(dream, "mqsDreamTrance00", [casterToken()]);
          assert.isTrue(await waitFor(() => !!effectNamed(casterToken(), "Trance State"), 5000), "the messenger is in the trance");
          cleanup.push(() => effectNamed(casterToken(), "Trance State")?.delete());
          assert.notOk(effectNamed(orc2(), "Trance State"), "not the dreamer");
          // The messenger is Incapacitated: the message's save is rolled for it here
          await effectNamed(casterToken(), "Trance State").delete();
          const full = hp(orc2());
          rolls(true);
          await use(dream, "dnd5eactivity000", [orc2()]);
          await wait(1000);
          assert.notOk(effectNamed(orc2(), "Terrifying Dream"), "a dreamer that saves is unaffected");
          assert.equal(hp(orc2()), full, "and takes nothing");
          rolls(false);
          await use(dream, "dnd5eactivity000", [orc2()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Terrifying Dream"), 5000), "a dreamer that fails has the Terrifying Dream");
          assert.equal(hp(orc2()), full, "and takes nothing while it sleeps");
          assert.isTrue(await midi().entries.takeAction(effectNamed(orc2(), "Terrifying Dream"), "wakes", orc2().actor), "it wakes");
          assert.isTrue(await waitFor(() => full - hp(orc2()) === 3, 8000), `3d6 Psychic on waking: ${full - hp(orc2())}`);
          assert.isTrue(await waitFor(() => !effectNamed(orc2(), "Terrifying Dream"), 5000), "and the effect ends");
        });

        it("218.118 Animate Objects: an object at 0 Hit Points is removed alone; the spell ends with the last", async function () {
          await testMessage("218.118", "Animate Objects");
          this.timeout(60000);
          const animate = await spell("phbsplAnimateObj");
          const summon = ((await fromUuid(animate.uuid)) as any).system.activities.find((a: any) => a.type === "summon");
          const scene: any = canvas!.scene;
          const before = new Set(scene.tokens.map((t: any) => t.id));
          const made2 = () => scene.tokens.filter((t: any) => !before.has(t.id));
          cleanup.push(async () => { for (const t of made2()) await t.delete().catch(() => 0); });
          const { x, y } = casterToken().document;
          const medium = summon.profiles.find((pr: any) => pr.uuid.endsWith("phbmaoAnimatedOb"));
          await midi().completeActivityUse(summon, { consume: { spellSlot: false }, create: { summons: true },
            summons: { profile: medium._id, placements: [{ x: x + 200, y: y - 300, elevation: 0 }, { x: x + 300, y: y - 300, elevation: 0 }] },
            midiOptions: { workflowOptions: { targetConfirmation: "none" } } }, { configure: false }, {});
          assert.isTrue(await waitFor(() => made2().length === 2 && made2().every((t: any) => t.flags?.dnd5e?.dependentOn), 8000), `two animated objects: ${made2().length}`);
          const [first, second] = made2();
          const concentrating = () => caster().effects.some((e: any) => e.statuses.has("concentrating"));
          await first.actor.update({ "system.attributes.hp.value": 0 });
          assert.isTrue(await waitFor(() => !scene.tokens.has(first.id), 8000), "the object at 0 Hit Points is removed");
          await wait(1500);
          assert.isTrue(scene.tokens.has(second.id) && concentrating(), "the other stays and the spell holds");
          await second.actor.update({ "system.attributes.hp.value": 0 });
          assert.isTrue(await waitFor(() => !scene.tokens.has(second.id) && !concentrating(), 8000), "the last goes and the spell ends");
        });

        it("218.119 Awaken: Intelligence 10 and Charmed, until the awakener's side damages it", async function () {
          await testMessage("218.119", "Awaken");
          this.timeout(60000);
          rolls(true);
          const awaken = await spell("phbsplAwaken0000");
          const [mine] = await made(caster(), [damageFeat("1", "bludgeoning")]);
          const [theirs] = await made(orc1().actor, [damageFeat("1", "bludgeoning", "218 Orc Damage")]);
          await changed(orc2().actor, "system.abilities.int.value", 3);
          await use(awaken, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Awakened"), 5000), "Awakened");
          assert.isTrue(orc2().actor.statuses.has("charmed"), "Charmed");
          assert.equal(orc2().actor.system.abilities.int.value, 10, "an Intelligence of 10");
          await use(theirs, DAMAGE, [orc2()]);
          await wait(1500);
          assert.ok(effectNamed(orc2(), "Awakened"), "damage from another side leaves it Charmed");
          await use(mine, DAMAGE, [orc2()]);
          assert.isTrue(await waitFor(() => !effectNamed(orc2(), "Awakened"), 8000), "damage from its awakener ends it");
        });

        it("218.120 Commune: a second casting before a Long Rest rolls the 25 percent chance of no answer, a third 50", async function () {
          await testMessage("218.120", "Commune");
          this.timeout(60000);
          const commune = await spell("phbsplCommune000");
          cleanup.push(() => effectNamed(casterToken(), "Communed")?.delete());
          // The roll's note is a midi note card: read as rendered
          const said = async (from: number) => (await Promise.all(game.messages!.contents.slice(from).map(async (m: any) => m.type === "midi-qol.note" ? (await m.renderHTML()).innerText : ""))).join(" | ");
          const says = async (from: number, text: string) => { for (let i = 0; i < 20; i++) { if ((await said(from)).includes(text)) return true; await wait(250); } return false; };
          let from = game.messages!.size;
          await use(commune, undefined, []);
          assert.isTrue(await waitFor(() => !!effectNamed(casterToken(), "Communed"), 5000), "Communed until a Long Rest");
          assert.equal((await said(from)).trim(), "", "the first casting rolls nothing");
          assert.deepEqual(effectNamed(casterToken(), "Communed").flags?.dae?.specialDuration, ["longRest"]);
          // d100 high (100 - 25): answered
          rolls(true);
          from = game.messages!.size;
          await use(commune, undefined, []);
          assert.isTrue(await says(from, "the deity answers"), `the second, rolling high: ${(await said(from)).slice(0, 300)}`);
          // d100 low (1 - 50): no answer
          rolls(false);
          from = game.messages!.size;
          await use(commune, undefined, []);
          assert.isTrue(await says(from, "no answer"), `the third, rolling low: ${(await said(from)).slice(0, 300)}`);
        });

        it("218.121 Dispel Evil and Good: an Undead attacks the caster with Disadvantage, a Humanoid without", async function () {
          await testMessage("218.121", "Dispel Evil and Good");
          this.timeout(60000);
          rolls();
          const dispel = await spell("phbsplDispelEvil");
          await use(dispel, "0vS3We98acymzUXC", [casterToken()]);
          assert.isTrue(await waitFor(() => !!effectNamed(casterToken(), "Dispelling Evil and Good"), 5000), "the spell's effect");
          const [orcStrike] = await made(orc2().actor, [strikeFeat]);
          const plain = await use(orcStrike, STRIKE, [casterToken()]);
          assert.isFalse(!!plain?.disadvantage, "an Orc: no Disadvantage");
          const [strike] = await made(skeleton().actor, [strikeFeat]);
          const w = await use(strike, STRIKE, [casterToken()]);
          assert.isTrue(!!w?.disadvantage, "the Skeleton's attack has Disadvantage");
        });

        it("218.122 Mislead: the caster is Invisible as the double appears, until it deals damage", async function () {
          await testMessage("218.122", "Mislead");
          this.timeout(60000);
          rolls(true);
          const mislead = await spell("phbsplMislead000");
          const [hurt] = await made(caster(), [damageFeat("1", "bludgeoning")]);
          const summon = ((await fromUuid(mislead.uuid)) as any).system.activities.find((a: any) => a.type === "summon");
          const before = new Set(canvas!.scene!.tokens.map((t: any) => t.id));
          cleanup.push(async () => { for (const t of canvas!.scene!.tokens.filter((t: any) => !before.has(t.id))) await t.delete().catch(() => 0); });
          await midi().completeActivityUse(summon, { consume: { spellSlot: false }, create: { summons: true },
            summons: { profile: summon.profiles[0]._id, placements: [{ x: casterToken().document.x + 200, y: casterToken().document.y - 300, elevation: 0 }] },
            midiOptions: { workflowOptions: { targetConfirmation: "none" } } }, { configure: false }, {});
          assert.isTrue(await waitFor(() => canvas!.scene!.tokens.some((t: any) => !before.has(t.id)), 8000), "the double appears");
          assert.isTrue(await waitFor(() => caster().statuses.has("invisible"), 5000), "the caster is Invisible");
          const double: any = canvas!.scene!.tokens.find((t: any) => !before.has(t.id));
          assert.isFalse(!!double.actor?.statuses.has("invisible"), "the double is not");
          await use(hurt, DAMAGE, [orc2()]);
          assert.isTrue(await waitFor(() => !caster().statuses.has("invisible"), 8000), "dealing damage ends the invisibility");
          assert.isTrue(canvas!.scene!.tokens.has(double.id), "the double stays");
        });

        it("218.123 Modify Memory: damage ends the spell", async function () {
          await testMessage("218.123", "Modify Memory");
          this.timeout(60000);
          rolls(false);
          const modify = await spell("phbsplModifyMemo");
          const [hurt] = await made(caster(), [damageFeat("1", "bludgeoning")]);
          await use(modify, undefined, [orc2()]);
          assert.isTrue(await waitFor(() => !!effectNamed(orc2(), "Memory Modification"), 5000), "Charmed and Incapacitated");
          const concentrating = () => caster().effects.some((e: any) => e.statuses.has("concentrating"));
          assert.isTrue(concentrating(), "the caster concentrates");
          rolls(true);
          await use(hurt, DAMAGE, [orc2()]);
          assert.isTrue(await waitFor(() => !effectNamed(orc2(), "Memory Modification") && !concentrating(), 8000), "damage ends the spell");
        });

        it("218.124 Raise Dead: poisons end; the -4 penalty eases by 1 with each Long Rest", async function () {
          await testMessage("218.124", "Raise Dead");
          this.timeout(90000);
          const raise = await spell("phbsplRaiseDead0");
          const actor = orc2().actor;
          await actor.toggleStatusEffect("poisoned", { active: true });
          cleanup.push(async () => { await actor.toggleStatusEffect("poisoned", { active: false }); for (const e of actor.effects.filter((e: any) => e.name.startsWith("Resurrection Sickness"))) await e.delete(); });
          await use(raise, undefined, [orc2()]);
          const sickness = () => actor.effects.filter((e: any) => e.name.startsWith("Resurrection Sickness")).map((e: any) => e.name).join(", ");
          assert.isTrue(await waitFor(() => sickness() === "Resurrection Sickness (-4)", 5000), `the -4 penalty alone: ${sickness()}`);
          assert.isTrue(await waitFor(() => !actor.statuses.has("poisoned"), 5000), "no longer Poisoned");
          assert.equal(Number(actor.system.rolls.ability.check.bonus), -4, "-4 to ability checks");
          for (const next of ["Resurrection Sickness (-3)", "Resurrection Sickness (-2)", "Resurrection Sickness (-1)", ""]) {
            await actor.longRest({ dialog: false, chat: false, advanceTime: false });
            assert.isTrue(await waitFor(() => sickness() === next, 8000), `after a Long Rest: "${next}", has "${sickness()}"`);
          }
        });

        it("218.125 Telekinesis: a creature that fails is moved 30 feet the chosen way and Restrained", async function () {
          await testMessage("218.125", "Telekinesis");
          this.timeout(60000);
          rolls(false);
          const telekinesis = await spell("phbsplTelekinesi");
          const o = orc1().document, startX = o.x;
          keepPlace(orc1());
          await use(telekinesis, undefined, [orc1()], { choices: { direction: "w" } });
          assert.isTrue(await waitFor(() => o.x === startX - 6 * canvas!.grid!.size, 8000), `moved 30 feet west: ${(startX - o.x) / canvas!.grid!.size * 5} feet`);
          assert.isTrue(await waitFor(() => orc1().actor.statuses.has("restrained"), 5000), "Restrained");
          assert.equal(effectNamed(orc1(), "Telekinetic Grip")?._source?.duration?.expiry ?? effectNamed(orc1(), "Telekinetic Grip")?.duration?.expiry, "sourceEnd", "until the end of the caster's turn");
        });

        it("218.126 Tree Stride: Cast gives the effect that offers the stride once a turn, a teleport that takes no spell slot", async function () {
          await testMessage("218.126", "Tree Stride");
          this.timeout(60000);
          const stride = await spell("phbsplTreeStride");
          await use(stride, "mqsTreeStrideCst", []);
          assert.isTrue(await waitFor(() => !!effectNamed(casterToken(), "Tree Stride"), 5000), "the Tree Stride effect on the caster");
          // The stride itself asks for a place on the canvas, so it is not used here: its rule and activity are checked
          const rule = effectNamed(casterToken(), "Tree Stride").flags?.["midi-qol"]?.entries?.find((e: any) => e.on === "action");
          assert.deepEqual(rule?.limit, { per: "turn" }, "once on each turn");
          const teleport = ((await fromUuid(stride.uuid)) as any).system.activities.get(rule?.do?.[0]?.activity);
          assert.equal(teleport?.type, "teleport", "the action uses the teleport");
          assert.isFalse(!!teleport.consumption.spellSlot, "which takes no spell slot");
        });

        /** The spell's next template is placed centred on a point */
        function placeCentred(cx: number, cy: number) {
          const regions: any = canvas!.regions, scene: any = canvas!.scene;
          const before = new Set(scene.regions.map((r: any) => r.id));
          regions.placeRegions = async (data: any[], options: any = {}) => {
            delete regions.placeRegions;
            const proposed = data[0].shapes[0];
            const shape = proposed.type === "rectangle" ? { ...proposed, x: cx - proposed.width / 2, y: cy - proposed.height / 2 } : { ...proposed, x: cx, y: cy };
            options.preConfirm?.({ document: { toObject: () => ({ shapes: [shape], attachment: {} }) } });
            return [];
          };
          cleanup.push(async () => {
            delete regions.placeRegions;
            const made = scene.regions.filter((r: any) => !before.has(r.id)).map((r: any) => r.id);
            if (made.length) await scene.deleteEmbeddedDocuments("Region", made);
          });
          return () => scene.regions.filter((r: any) => !before.has(r.id)) as any[];
        }
        const held = (token: any) => effectNamed(token, "Restrained by the Spirit");
        /** Conjure Elemental cast with the spirit's space west of Orc2: Orc2, the caster and actor2 within 5 feet of it, Orc1 outside */
        async function conjureSpirit(type: string | undefined = "lightning") {
          const conjure = await spell("phbsplConjureEle");
          const size = canvas!.grid!.size, o = orc2().document;
          const areas = placeCentred(o.x - size, o.y + size / 2);
          await use(conjure, "dnd5eactivity000", [], type ? { damageTypeChoice: type } : {});
          assert.isTrue(await waitFor(() => areas().length === 2, 10000), `the spirit's space and the 5 feet around it: ${areas().length} area(s)`);
          return { conjure, areas, space: { x: o.x - 2 * size, y: o.y } };
        }

        it("218.127 Conjure Elemental (built without a summoned creature): entering the spirit's space or starting a turn within 5 feet brings the save; 8d8 and Restrained, 4d8 on each failed repeat, freed on a success; the spirit holds one creature", async function () {
          await testMessage("218.127", "Conjure Elemental");
          this.timeout(180000);
          rolls(false);
          const { conjure, areas, space } = await conjureSpirit();
          const sizes = areas().map((r: any) => r.shapes[0].width).sort((a: number, b: number) => a - b);
          assert.deepEqual(sizes, [2 * canvas!.grid!.size, 4 * canvas!.grid!.size], "a 10-foot space inside a 20-foot area");
          const [inner, outer] = areas().sort((x: any, y: any) => x.shapes[0].width - y.shapes[0].width);
          assert.equal(outer.shapes[0].x + outer.shapes[0].width / 2, inner.shapes[0].x + inner.shapes[0].width / 2, "the second area is centred on the first");
          assert.equal(outer.shapes[0].y + outer.shapes[0].height / 2, inner.shapes[0].y + inner.shapes[0].height / 2, "in both directions");
          for (const area of [inner, outer]) assert.equal(area.behaviors.find((b: any) => String(b.type).endsWith("regionActivity"))?.system.damageType, "lightning", "each area knows the damage type chosen");
          const full = hp(orc2()), full1 = hp(orc1());
          const combat = await combatOf(casterToken(), orc2());
          const orcTurn = async () => { await combat.nextTurn(); if (combat.combatant?.tokenId !== orc2().id) await combat.nextTurn(); await wait(3000); };
          await orcTurn();
          assert.isTrue(await waitFor(() => full - hp(orc2()) === 8, 10000), `starting its turn within 5 feet: 8d8 on the failed save: ${full - hp(orc2())}`);
          assert.isTrue(await waitFor(() => !!held(orc2()) && orc2().actor.statuses.has("restrained"), 5000), "Restrained by the spirit");
          assert.equal(held(orc2()).flags?.["midi-qol"]?.choices?.damageType, "lightning", "the Restrained effect carries the damage type for its repeat save");
          // The spirit holds Orc2: Orc1 walking into its space is not made to save
          keepPlace(orc1());
          await orc1().document.move([space], { animate: false });
          await wait(2500);
          assert.equal(hp(orc1()), full1, "the spirit holds a creature: another entering its space is left alone");
          await orcTurn();
          assert.isTrue(await waitFor(() => full - hp(orc2()) === 12, 10000), `4d8 more on the failed repeat: ${full - hp(orc2())}`);
          rolls(true);
          let seized = 0;
          const counting = Hooks.on("createActiveEffect", (effect: any) => { if (effect.name === "Restrained by the Spirit" && effect.parent === orc2().actor) seized++; });
          cleanup.push(() => Hooks.off("createActiveEffect", counting));
          await orcTurn();
          assert.isTrue(await waitFor(() => !held(orc2()), 10000), "a successful repeat frees it");
          assert.equal(full - hp(orc2()), 12, "with no more damage");
          await wait(2000);
          assert.equal(seized, 0, "freed at the start of its turn, it is not seized again in that same turn start");
          // Free again: a creature entering its space is made to save
          rolls(false);
          await orc1().document.move([{ x: space.x - 3 * canvas!.grid!.size, y: space.y }], { animate: false });
          await wait(800);
          await orc1().document.move([space], { animate: false });
          assert.isTrue(await waitFor(() => full1 - hp(orc1()) === 8, 10000), `entering the spirit's space: 8d8 on the failed save: ${full1 - hp(orc1())}`);
          assert.isTrue(await waitFor(() => !!held(orc1()), 5000), "and Restrained");
          const concentration = casterToken().actor.effects.find((e: any) => e.name.includes(conjure.name));
          assert.ok(concentration, "the caster concentrates on it");
          await concentration.delete();
          assert.isTrue(await waitFor(() => areas().length === 0 && !held(orc1()), 10000), `the spell ends: ${areas().length} area(s) left, Orc1 ${held(orc1()) ? "still" : "no longer"} Restrained`);
        });

        it("218.140 Conjure Elemental, dnd5e's own copy through the overlay: its summon activity is gone and the spirit's two areas and save work", async function () {
          await testMessage("218.140", "Conjure Elemental overlay");
          this.timeout(120000);
          rolls(false);
          const source = (await game.packs.get("dnd5e.spells24")!.getDocuments() as any[]).find(d => d.name === "Conjure Elemental");
          const [conjure] = await casterToken().actor.createEmbeddedDocuments("Item", [source.toObject()]) as any[];
          cleanup.push(() => casterToken().actor.items.get(conjure.id)?.delete());
          const fresh = () => casterToken().actor.items.get(conjure.id) as any;
          // What an overlay removes is taken away while it acts (deleted only by "Make it mine"): the item keeps it, unused
          const summon = fresh().system.activities.find((a: any) => a.type === "summon");
          const removed = () => (globalThis as any).MidiQOL.internals.overlayRemovedParts(fresh()).activities as Set<string>;
          assert.isTrue(await waitFor(() => removed().has(summon.id) && fresh().system.activities.filter((a: any) => a.type === "utility").length === 2, 10000),
            `the overlay takes away dnd5e's summon activity and adds its two: removed ${[...removed()].join(",")}`);
          const cast = fresh().system.activities.find((a: any) => a.type === "utility" && a.name === "Conjure");
          const size = canvas!.grid!.size, o = orc2().document;
          const areas = placeCentred(o.x - size, o.y + size / 2);
          await use(fresh(), cast.id, [], { damageTypeChoice: "fire" });
          assert.isTrue(await waitFor(() => areas().length === 2, 10000), `the spirit's space and the 5 feet around it: ${areas().length} area(s)`);
          const full = hp(orc2());
          const combat = await combatOf(casterToken(), orc2());
          await combat.nextTurn(); if (combat.combatant?.tokenId !== orc2().id) await combat.nextTurn();
          assert.isTrue(await waitFor(() => full - hp(orc2()) === 8, 10000), `starting its turn within 5 feet: 8d8 on the failed save: ${full - hp(orc2())}`);
          assert.isTrue(await waitFor(() => !!held(orc2()), 5000), "Restrained by the spirit");
        });

        it("218.139 Conjure Elemental: nobody is asked; an enemy is made to save at once, the caster starting its own turn within 5 feet is not", async function () {
          await testMessage("218.139", "Conjure Elemental never asks");
          this.timeout(120000);
          const seen: string[] = [];
          answering(app => {
            if (app instanceof foundry.applications.api.DialogV2 && /conjure elemental/i.test(app.title ?? "")) seen.push(app.title);
            return false;
          });
          await conjureSpirit();
          const full = hp(orc2()), casterFull = hp(casterToken());
          const combat = await combatOf(casterToken(), orc2());
          const turnOf = async (token: any) => { await combat.nextTurn(); if (combat.combatant?.tokenId !== token.id) await combat.nextTurn(); await wait(3000); };
          // Orc2 saves, so the spirit holds no one when the caster's turn starts
          rolls(true);
          await turnOf(orc2());
          assert.equal(hp(orc2()), full, "the enemy saved: no damage");
          assert.isFalse(!!held(orc2()), "and the spirit holds no one");
          rolls(false);
          await turnOf(casterToken());
          assert.equal(hp(casterToken()), casterFull, "the caster, within 5 feet at the start of its turn, is not made to save");
          await turnOf(orc2());
          assert.isTrue(await waitFor(() => full - hp(orc2()) === 8, 10000), `the enemy's next turn: the save, 8d8 on a failure: ${full - hp(orc2())}`);
          assert.deepEqual(seen, [], `no prompt was shown: ${seen.join(" | ")}`);
        });

        it("218.141 Conjure Elemental cast by hand: the damage type is asked once, as the spirit's space is placed, and both areas have the answer", async function () {
          await testMessage("218.141", "Conjure Elemental's damage type asked once");
          this.timeout(60000);
          let asked = 0;
          answering(app => {
            const select = app instanceof foundry.applications.api.DialogV2 && /damage type/i.test(app.title ?? "") ? app.element?.querySelector('select[name="damageType"]') as HTMLSelectElement | null : null;
            if (!select) return false;
            asked++;
            select.value = "fire";
            (app.element.querySelector('button[data-action="ok"]') as HTMLButtonElement | null)?.click();
            return true;
          });
          const { areas } = await conjureSpirit("");
          const types = areas().map((r: any) => r.behaviors.find((b: any) => String(b.type).endsWith("regionActivity"))?.system.damageType);
          assert.deepEqual(types, ["fire", "fire"], "both areas roll the type chosen");
          assert.equal(asked, 1, "asked once");
        });
      });
    },
    { displayName: "218. SRD Spell Tests" }
  );
}
