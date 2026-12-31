# Midi QOL Content to-do

What is open on Midi QOL Content. Tick an item (`- [x]`) when done; add new ones under their heading with where they
came from. Engine pieces these need are on midi-qol's `TODO.md`.

## SRD Items (proof of concept)

- [ ] Level 5 spells onward.
- [ ] When the SRD pass is finished (user, 2026-12-27): an SRD overlays compendium, every automated SRD item as an overlay, generated in a running world with midi's `writeOverlayFrom` against dnd5e's item. Checked over the 140 automated spells: nothing it could not carry; Magic Circle, Spike Growth and True Strike come back with one activity too many. Meanwhile: no item macros (an activity's macro, called as `ActivityMacro.<id>`), dnd5e's ids and `compendiumSource` kept.
- [ ] Level 4 (added 2026-12-26: all 34; Blight, Charm Monster, Dominate Beast, Confusion, Phantasmal Killer, Vitriolic
  Sphere, Death Ward, Fire Shield, Black Tentacles, Conjure Woodland Beings, Conjure Minor Elementals, Aura of Life, Ice
  Storm (duration 1 round so its difficult terrain lasts), Banishment (token hidden), Resilient Sphere (no damage in or
  out), Compulsion (Designate Direction: moved at once, not on its turn) automated, and the Guarded Area overlay for
  Guardian of Faith's guardian; tests 218.84-218.101). The guardian's damage comes off its feature's 60 uses; at 60 its
  summoning ends and it is removed (midi's `dependsOn` and `sustainer`, needs Auto remove summoned creatures). Added 2026-12-26: Giant Insect
  (disappears at 0 Hit Points: midi's `dismiss`), Control Water (the whirlpool: save on entering or ending a turn, pull at
  turn start, held until Pull Away), Freedom of Movement (escape a grapple), Polymorph (transformed on a failed save,
  ends with no Temporary Hit Points left; needs Auto undo transformations to change back); tests 218.102-218.105.
  Faithful Hound stays as dnd5e ships it (decided 2026-12-26: its Bite is used by hand, nothing consumed, no overlay).
  Left: Compulsion's move on the target's own turn, Fire
  Shield's light, Dominate Beast's Beast check, Aura of Life's Hit Point maximums; Ice Storm's area ending at the end
  of the caster's next turn is not tested. Dimension Door and Wall of Fire are the overlays.
- [ ] Level 5 (added 2026-12-26: all 38, each read against its rules text). Automated with rules: Hold Monster, Dominate
  Person, Cloudkill, Insect Plague, Contact Other Plane, Contagion, Summon Dragon, Arcane Hand, Antilife Shell, Greater
  Restoration, Geas, Dream, Animate Objects, Awaken, Commune, Dispel Evil and Good (now the item, not only the overlay),
  Mislead, Modify Memory, Raise Dead, Telekinesis, Tree Stride, and Conjure Elemental (built without a summoned creature: two areas placed at the cast; its one overlay removes dnd5e's summon activity); tests 218.106-218.128 (Cloudkill's drift is the area's own move setting, 218.128) and 218.139-218.142 (Conjure Elemental: enemies only, never asked; the overlay on dnd5e's copy; the damage type asked once; and Eldritch Blast's leftover beams by the attacker's sight). Cloudkill's fog heavily obscures (the area's setting); Insect Plague's swarm gives a Lightly Obscured reminder effect (the GM rules at a Search's confirmation). dnd5e data corrected in our copies: Contact Other Plane, Contagion, Geas, Dream,
  Dispel Evil and Good's effect duration, Raise Dead's penalties, Conjure Elemental's extra d8, Mass Cure Wounds (up to six
  creatures chosen in the sphere, 218.143; midi's confirmation now starts from an area's creatures). Complete as dnd5e ships
  them: Cone of Cold, Flame Strike, Planar Binding (its target types not checked), Reincarnate, Scrying, Seeming, Telepathic
  Bond, Teleportation Circle and the descriptive ones. Wall of Force and Wall of Stone are automated SRD items and overlays. Wall of Stone (SRD item and overlay alike, 218.131-218.134): the barrier, panels attackable with Midi QOL World from the spell's settings, and the Enclosed activity's macro (creatures in a closed loop of panels save; panels standing after the full 10 minutes become permanent walls). Hallow automated 2026-12-30 (218.149-218.151): one cast with the ward and an extra effect, and Hallow (Daylight) /
  Hallow (Darkness) casts for their light (an activity's light can't follow a choice); the area resizable while placed
  (Area up to its size); the ward's Charmed/Frightened as immunity while inside, for a creature that has the condition
  from a ward type (which also hides one from anyone else while it lasts); Silence as Deafened and inaudible; Peaceful
  Rest and Tongues for the GM; possession and the overlap with another Hallow not automated. Open: Wall of Stone's push to one side and a loop closed against other walls, Telekinesis lifting
  and objects. The "Contagion" dialog seen on :30005 (2026-12-26) is Convenient Effects' Contagion chooser, not CPR's: midi applies a same-named Convenient Effect to a rule's save (its tick use is named for the rule's label) when the world's Convenient Effects setting is on, and the tick waits on that dialog (traced and fixed in midi 2026-12-27: the tick's `forceCEOff` flag was set and never read).
- [x] The spells shipped as dnd5e has them, reviewed 2026-12-30 (115): Darkvision 150 feet (218.144), Jump's count by slot
  (218.145), Animal Messenger's duration by slot (218.146), Zone of Truth's save on entering or starting a turn in the zone,
  ending on leaving it (218.147), Prayer of Healing once per creature until a Long Rest (218.148; its Short Rest benefits not
  given). Flame Strike's 40-foot height not set.
- [ ] Not automated: Light, Dancing Lights; Alarm, Expeditious Retreat, Feather Fall, Goodberry; Tiny Hut, Conjure
  Animals (an overlay on the pack's feature, as Flaming Sphere's). Done 2026-12-17: Call Lightning, Plant Growth
  (Overgrowth), Magic Circle (teleport save and the reversed circle's ward not automated), Glyph of Warding's Spell Glyph
  (summons' attacks are the GM's).
- [x] Doable now with existing features, done 2026-12-17: Animal Friendship (Beasts only), Calm Emotions (Humanoids
  only). Arcane Vigor (the `hitDice` action; one activity, the number of dice chosen as cast).
- [x] Checked and done 2026-12-17: Mage Armor ends when armor is equipped (218.79), Daylight on an object (an
  emanation on the creature targeted first, 218.80), Dissonant Whispers' target spends its Reaction to flee (the
  `spend` action, 218.78), Hideous Laughter standing up (218.67), Pass without Trace (218.64), Ice Knife's caster
  within 5 feet of its target (218.24).
- [ ] Partial, needing engine pieces: Command (Approach, Flee, Halt), Fear (dashing away), Entangle, Grease, Sleet
  Storm, Stinking Cloud, Gust of Wind, Heat Metal, Hunter's Mark, Protection from Evil and Good, Calm Emotions,
  Dragon's Breath, Daylight (ending Darkness: no way yet to find another spell's overlapping area). Done since: Entangle,
  Grease, Sleet Storm, Stinking Cloud, Wind Wall (projectiles 12-16; Small flyers and Gaseous Form 12-26, 218.93).
- [ ] Class Features: only the features with overlays; more as overlays are written.

## Sample items (survey of 2026-12-07)

- [ ] Longsword of Sharpness (2014, a broken uncalled macro); Wounding / Life Stealing / Sharpness weapons and
  enchantments that are 2014 under a 2024 label; 6 items marked 2014.
- [ ] The onUseMacroName enchantments (Wounding, Life Stealer) and the real auras.
- [ ] Superseded by overlays but still winning: Swallow ×7, Lesser Restoration, Mass Heal; retire after checking each
  overlay covers it.
- [ ] About 30 macro items rules can replace (Rakish Audacity, Uncanny Dodge, Warding Flare, Goggles of Night,
  Lantern...) and the CAT aura / regeneration family (~17 creatures).
- [ ] Remove samples CPR covers once CPR 2.x is released.
