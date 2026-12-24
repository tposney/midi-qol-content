/**
 * 219 - Extra Attack Overlay Tests
 *
 * The Extra Attack overlays (extra-attack, two-extra-attacks, three-extra-attacks; 2024) upgrade
 * flags.midi-qol.actions.attacksMax, a number field from 1: the highest feature wins in any order, a limit applied
 * after the upgrades (Slow: override 1, default priority 50) still applies, 0 allows no weapon attacks.
 */
import { resetActors, getActor, getActorItem, testMessage, waitFor, actor1Name, dropOrphanTokens } from '../helpers.js';

export function register219ExtraAttackOverlayTests() {
  globalThis.quench.registerBatch(
    "quench.midi-qol.extraAttackOverlays",
    (context) => {
      const { describe, it, before, after, afterEach } = context;
      const assert: any = context.assert;
      const midi = () => (globalThis as any).MidiQOL;
      const cleanup: (() => Promise<unknown>)[] = [];
      let actor: any;
      let savedEnforce: unknown;

      const flag = () => actor.flags?.["midi-qol"]?.actions?.attacksMax;
      const feature = async (name: string, identifier: string) => {
        const [item] = await actor.createEmbeddedDocuments("Item", [{ name, type: "feat", system: { identifier, source: { rules: "2024" } } }]);
        cleanup.push(async () => { if (actor.items.get(item.id)) await item.delete(); });
        // The overlay's marker: applied before the test goes on (or is cleaned up)
        const marked = () => actor.items.get(item.id)?.effects.some((e: any) => typeof e.getFlag("midi-qol", "overlayPart") === "object");
        assert.isTrue(await waitFor(marked, 8000), `${name}: the overlay is applied`);
        return item;
      };
      const limit = async (value: string) => {
        const [effect] = await actor.createEmbeddedDocuments("ActiveEffect", [{ name: `219 limit ${value}`,
          system: { changes: [{ key: "flags.midi-qol.actions.attacksMax", type: "override", value }] } }]);
        cleanup.push(async () => { if (actor.effects.get(effect.id)) await effect.delete(); });
      };

      describe("219. Extra Attack Overlay Tests", function () {
        before(async function () {
          this.timeout(30000);
          await resetActors();
          actor = getActor(actor1Name);
          savedEnforce = midi().configSettings().enforceActions;
          midi().configSettings().enforceActions = "all";
        });
        after(async function () { this.timeout(30000); midi().configSettings().enforceActions = savedEnforce; });
        afterEach(async function () { this.timeout(30000); dropOrphanTokens(); for (const undo of cleanup.splice(0).reverse()) await undo(); });

        it("219.1 Extra Attack's overlay sets attacksMax 2 through its effect", async function () {
          await testMessage("219.1", "extra attack overlay");
          this.timeout(20000);
          await feature("Extra Attack", "extra-attack");
          assert.isTrue(await waitFor(() => flag() === 2, 8000), `the overlay's upgrade: ${flag()}`);
          assert.equal(midi().economy.attacksMax(actor), 2);
        });

        it("219.2 with Two and Three Extra Attacks the highest wins, whatever order they come in", async function () {
          await testMessage("219.2", "highest feature wins");
          this.timeout(20000);
          await feature("Three Extra Attacks", "three-extra-attacks");
          await feature("Extra Attack", "extra-attack");
          await feature("Two Extra Attacks", "two-extra-attacks");
          assert.isTrue(await waitFor(() => flag() === 4, 8000), `the highest upgrade: ${flag()}`);
          assert.equal(midi().economy.attacksMax(actor), 4);
        });

        it("219.3 a limit applied after the upgrades (Slow: override 1, default priority 50) applies over the features", async function () {
          await testMessage("219.3", "slow limits");
          this.timeout(20000);
          await feature("Two Extra Attacks", "two-extra-attacks");
          assert.isTrue(await waitFor(() => flag() === 3, 8000), `the feature: ${flag()}`);
          await limit("1");
          assert.equal(flag(), 1, "limited to one attack");
          assert.equal(midi().economy.attacksMax(actor), 1);
        });

        it("219.4 attacksMax 0 allows no weapon attacks: the Attack action raises noAttacks", async function () {
          await testMessage("219.4", "no attacks");
          this.timeout(20000);
          await feature("Extra Attack", "extra-attack");
          await limit("0");
          assert.equal(midi().economy.attacksMax(actor), 0);
          const sword = getActorItem(actor, "Longsword") as any;
          const issues = await midi().economy.issues(sword.system.activities.find((a: any) => a.type === "attack"));
          assert.include(issues.map((i: any) => i.id), "noAttacks");
        });
      });
    },
    { displayName: "219. Extra Attack Overlay Tests" }
  );
}
