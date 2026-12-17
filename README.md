# Midi QOL Content

Sample items, overlays, recipes and sample effects for [Midi QOL](https://github.com/tposney/midi-qol) (midi-next,
14.20.0). Midi QOL does the work; this module holds content. Without it, Midi QOL's engine and your own rules work the
same.

## Requirements

- Foundry VTT 14 (14.369 or later), D&D 5e 6.1.
- Midi QOL 14.20.0 or later.
- Optional: Coven's Automation Toolkit (CAT), to be offered the sample items through its medkit; Midi QOL Editor, to
  attach the recipes.

## Installing

In Foundry, *Install Module* and paste the manifest URL:

    https://github.com/tposney/midi-qol-content/releases/download/latest-next-beta/module.json

It is published on the same beta line as midi-qol 14.20 (`latest-next-beta`): Foundry offers its later releases to
those who installed from this URL.

## What it supplies

The compendiums, in the folder *Midi Samples*:

- **MidiQOL Sample Items**: whole automated items. Those marked as automations are offered through CAT's medkit when
  CAT is installed.
- **MidiQOL SRD Items**: a proof of concept, not a supported item set. SRD spells (so far cantrips to level 3)
  automated with midi's rules only, no macros, to show what rules can do and how; look at them, copy what is useful.
  Spells midi's overlays already automate are dnd5e's as shipped; some spells are only partly automated. Its Class
  Features are dnd5e's 2024 features with this module's class feature overlays made part of them (whole items; the
  overlay is switched off for them).
- **MidiQOL Overlays**: automation added to the items they match (by identifier), without replacing the item: class
  features, feats, species traits, spells, equipment and monster features. Turn this module's overlays off, or change
  which source wins when several match an item, in Midi QOL's Authoring settings. This module's priority is 100,
  below other modules (200), compendiums the GM marked (300) and the world's own overlay items (400).
- **MidiQOL Recipes**: 44 ready-made pieces of automation to attach to an item (most often homebrew) or an overlay from
  Midi QOL Editor's item view, in 11 folders by what they do: areas, damage taken, each turn, ending an effect (a save
  each turn, a check as an action...), on a hit, on a miss or a made save, reactions, rolls, when a save fails, when
  used, while an effect lasts. Each recipe's description says what it needs and its settings. Priority 100, below
  other modules' recipes (200), compendiums the GM marked (300) and the world's own recipe items (400): set in the
  editor's Recipe sources.
- **Midi Active Effects**: sample effects (actor effects, token effects, enchantments).

It also supplies:

- **Multiattack plans** for the creatures of dnd5e's SRD monsters and of the official D&D books' compendiums
  (`data/multiattack/`), given to Midi QOL's Multiattack, which otherwise reads a creature's own Multiattack text. A
  plan is used only for a creature from one of those compendiums.
- **The CAT macros of its sample items** (`scripts/cat/`), registered with CAT under the source `midi-qol-content`
  when CAT is active; they call Midi QOL through its public API (`MidiQOL`). Without CAT nothing is registered.

## Documentation

The [Midi QOL wiki](https://github.com/tposney/midi-qol/wiki):
[Automating items](https://github.com/tposney/midi-qol/wiki/midi-next-Authoring-and-Overlays) (the Overlays compendium, recipes, automated items and CAT) and
[Companion modules](https://github.com/tposney/midi-qol/wiki/midi-next-Companion-Modules).

## Building

`pack-src/` is the source; `packs/` the compiled compendiums.

    npm install
    npm run compilePacks   # pack-src -> packs. Only with every world that uses the module shut down.
    npm run extractPacks   # packs -> pack-src
    npm test

The version in `module.json` and `package.json` is also the version CAT compares automations by: a sample item that
changed since the last release tag gets it when the packs are compiled.


## Releasing

As midi-qol: raise `version` in `package.json` (and `module.json`'s), add the changelog entry, then
`npm run release` (writes `package/module.json` and `package/midi-qol-content-v<version>.zip`), commit `package/`, and
`npm run tag`. The tag starts `.github/workflows/release.yml`: the GitHub release for the version and the
`latest-next-beta` manifest. A line that isn't a beta is also published to foundryvtt.com (the `foundry`
environment's `FOUNDRY_API_TOKEN`).

## Licence

MIT: see [LICENSE](LICENSE).
