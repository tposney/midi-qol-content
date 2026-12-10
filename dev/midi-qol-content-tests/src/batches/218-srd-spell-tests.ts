/**
 * 218 - SRD Spell Tests
 *
 * The SRD items pack (midiqol-srd-items): dnd5e's SRD spells with midi rules added where dnd5e's data doesn't do what
 * the spell says. Cantrips: Chill Touch, Eldritch Blast, Guidance, Resistance, Produce Flame, Shocking Grasp, Starry
 * Wisp, True Strike, Vicious Mockery, Spare the Dying. Eldritch Blast's beams are strikes (218.11–218.13). (Sacred Flame and Shillelagh are the sample items' rules: 77.)
 */
import { resetActors, getActor, getToken, testMessage, waitFor, actor1Name, actor2Name, target1Name, target2Name } from '../helpers.js';

const PACK = "Compendium.midi-qol-content.midiqol-srd-items.Item";
const DAMAGE = "t218damage000000";
const HEAL = "t218heal00000000";
const STRIKE = "t218strike000000";
const WEAPON = "t218weaponAtk000";

export function register218SrdSpellTests() {
  globalThis.quench.registerBatch(
    "quench.midi-qol.srdSpells",
    (context) => {
      const { describe, it, before, afterEach } = context;
      const assert: any = context.assert;
      const midi = () => (globalThis as any).MidiQOL;
      const cleanup: (() => unknown)[] = [];
      const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
      const caster = () => getActor(actor1Name) as any;
      const orc1 = () => getToken(target1Name) as any;
      const orc2 = () => getToken(target2Name) as any;

      async function made(actor: any, data: object[]): Promise<any[]> {
        const items = await actor.createEmbeddedDocuments("Item", data);
        for (const item of items) cleanup.push(() => actor.items.get(item.id)?.delete());
        return items;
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
      async function wound(token: any, by = 20) {
        const actor = token.actor;
        await actor.update({ "system.attributes.hp.value": actor.system.attributes.hp.max - by });
      }

      describe("218. SRD Spell Tests", function () {
        before(async function () { await resetActors(); });
        afterEach(async function () {
          // Concentration first, before its spell or a combat goes: its dependents go with it
          for (const e of caster().effects.filter((e: any) => e.statuses.has("concentrating"))) await e.delete().catch(() => undefined);
          await wait(500);
          for (const undo of cleanup.splice(0).reverse()) { try { await undo(); } catch { /* gone */ } }
          for (const actor of [caster(), getActor(actor2Name) as any, orc1().actor, orc2().actor]) {
            const ids = actor.effects.filter((e: any) => !e.transfer && (e.origin?.includes(".Item.") || e.statuses.has("invisible"))).map((e: any) => e.id);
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

        it("218.8 True Strike: the weapon's next attack can be Radiant; the enchantment ends after it", async function () {
          await testMessage("218.8", "True Strike");
          this.timeout(60000);
          rolls();
          const strike = await spell("phbsplTrueStrike");
          const [weapon] = await made(caster(), [{ name: "218 Mace", type: "weapon", img: "icons/svg/sword.svg", system: { type: { value: "simpleM" }, equipped: true,
            damage: { base: { number: 1, denomination: 6, types: ["bludgeoning"] } },
            activities: { [WEAPON]: { _id: WEAPON, type: "attack", activation: { type: "action" }, attack: { ability: "str", type: { value: "melee", classification: "weapon" } }, damage: { includeBase: true, parts: [] } } } } }]);
          answering(app => {
            const select = app.element?.querySelector('select[name="item"]') as HTMLSelectElement | null;
            if (!select) return false;
            select.value = weapon.id;
            app.element.querySelector('button[data-action="ok"]')?.click();
            return true;
          });
          await use(strike, "4TlVwMTDg8tqME2z", []);
          const enchanted = () => caster().items.get(weapon.id)?.effects.find((e: any) => e.type === "enchantment");
          assert.isTrue(await waitFor(() => !!enchanted(), 5000), "the weapon is enchanted");
          pickChoice("radiant");
          const attack = await use(caster().items.get(weapon.id), WEAPON, [orc2()]);
          const types = (attack.damageRolls ?? []).map((r: any) => r.options?.type);
          assert.include(types, "radiant", `damage types: ${types}`);
          assert.notInclude(types, "bludgeoning");
          assert.isTrue(await waitFor(() => !enchanted(), 5000), "the enchantment ends after the attack");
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
      });
    },
    { displayName: "218. SRD Spell Tests" }
  );
}
