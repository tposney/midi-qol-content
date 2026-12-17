# Midi QOL Content

Sample items, overlays and sample effects for [midi-qol](https://github.com/tposney/midi-qol) 15 (Foundry 14,
dnd5e 6.1). midi-qol does the work.

- **MidiQOL Sample Items**: whole items. Those marked as automations are offered through CAT's medkit when CAT is
  installed.
- **MidiQOL SRD Items**: a proof of concept, not a supported item set. SRD spells (so far cantrips to level 3)
  automated with midi's rules only, no macros, to show what rules can do and how; look at them, copy what is useful.
  Spells midi's overlays already automate are dnd5e's as shipped; some spells are only partly automated. Its Class
  Features are dnd5e's 2024 features with this module's class feature overlays made part of them (whole items; the
  overlay is switched off for them).
- **MidiQOL Overlays**: automation added to the items they match (by identifier), without replacing the item. Turn
  this module's overlays off, or change which source wins when several match an item, in midi-qol's Authoring
  settings. This module's priority is 100, below other modules (200), compendiums the GM marked (300) and the world's
  own overlay items (400).
- **MidiQOL Recipes**: ready-made pieces of automation (a save each turn that ends an effect, a push on a failed save,
  a condition cured) to attach to a homebrew item from Midi QOL Editor's item view. In folders by what they do; each
  recipe's description says what it needs and its settings. Priority 100, below other modules' recipes (200),
  compendiums the GM marked (300) and the world's own recipe items (400): set in the editor's Recipe sources.
- **Midi Active Effects**: sample effects.

The module also carries the CAT macros of its sample items (`scripts/cat/`), registered with CAT under the source
`midi-qol-content` when CAT is active; they call midi-qol through its public API (`MidiQOL`). Without CAT nothing is
registered.

## Building

`pack-src/` is the source; `packs/` the compiled compendiums.

    npm install
    npm run compilePacks   # pack-src -> packs. Only with every world that uses the module shut down.
    npm run extractPacks   # packs -> pack-src
    npm test

The version in `module.json` and `package.json` is also the version CAT compares automations by: a sample item that
changed since the last release tag gets it when the packs are compiled.
