# Studio Magnate — Help

## Quick start

- Quick Start starts a default studio and immediately begins the game.
- Custom Studio lets you set your studio name, choose up to 3 specialty genres, and pick a difficulty.

## Saving & loading

- Use the in-game Save option to save your current run.
- From the main menu, use Load Saved Game to continue.
- Desktop builds store saves as files on your computer (see the in-game Saves… dialog to view the exact folder).

## Online League (beta)

Online League is an optional online mode powered by your own Supabase project.

Setup (host does this once):

1. Create a Supabase project.
2. Enable Anonymous sign-ins (Supabase Dashboard → Authentication → Providers).
3. Run the Online League schema in Supabase (Dashboard → SQL Editor → New query).
   - In-game: main menu → Online League → Configure… → Copy Online League SQL
4. Copy the Supabase Project URL + anon key (Dashboard → Settings → API).
5. In-game: main menu → Online League → Configure… → paste URL + anon key.

Notes:
- Everyone in the same league must use the same Supabase project.
- Only the anon key is needed. Do not share your service role key.

## Difficulty

- Easy: more starting budget and a more forgiving market.
- Normal: balanced experience.
- Hard: tighter budget and more competition.
- Magnate: the toughest start.

## Tips

- Specialize early: aligning your projects with your specialties helps you build momentum.
- Cash flow matters: keep enough budget buffer for marketing, talent, and overruns.
- Talent relationships compound over time—invest in people you want to keep.

## Mods (if enabled)

Use the database editor's **Export selected mod** and **Install package** actions to share individual mods without replacing the rest of the active database. **Import database** and **Export database** transfer the complete database.

The **Real-World Film Industry (Gift)** is included as its own selectable database. Its talent, franchises, studios, awards, providers, media sources, and festivals use the real-world catalog instead of the default catalog. You can edit and save this database like other writable databases; use **Clear** to restore the bundled version. Existing saved edits are preserved when the bundled database is updated.

In the Talent tab, **Import CSV** and **Export CSV** work with the currently filtered talent list, including demographics, optional source URLs, and actor/director skill ratings. CSV imports merge by talent ID and validate all rows before applying; imported changes remain drafts until saved.

The Franchises tab also supports CSV import/export for core franchise details. Imports merge by franchise ID and validate all rows before applying.

The Studio Profiles tab supports CSV import/export for competitor profiles. Imports merge by studio name; new profiles must include all required fields, and all rows are validated before applying.

The Award Shows tab supports CSV import/export, with one row per category and `|`-separated eligibility lists. Imports replace matching show definitions by ID and validate all rows before staging.

The Networks & Streaming tab supports CSV import/export for the selected provider type. Imports merge by provider ID and validate numeric ranges and genres before staging.

The Media Templates tab uses one row per template (`type`, `key`, `order`, `text`). Imports replace only the template groups included in the CSV; blank order and text cells represent an empty list.

The Franchise Characters tab supports CSV import/export for the selected franchise key. Use **Add franchise key** to create a custom key for this mod, then add or import character rows and apply the changes. Imports replace that key's character rows and validate age ranges and role fields before staging.

The Parody Names tab supports CSV import/export for `byCharacterId` and `byTemplateId` maps. Use **Add parody source key** to create a custom key for this mod. Imported map types replace only those included in the file; blank key/value rows clear that mapping set.

The Franchise Roles tab supports CSV import/export for the selected parody source, including role ordering, age ranges, traits, and relationships. Use **Add parody source key** to create a custom key for this mod, then add or import role rows and apply the changes. Existing roles retain fields not represented by CSV when matched by role ID.

Mods can declare dependencies and conflicts by mod ID. Dependencies load first; missing or disabled dependencies prevent that mod's patches from loading. For declared conflicts, the higher-priority mod wins (mod ID breaks priority ties). The database health check reports compatibility problems and other warnings before you save.

Mod API version 1 is supported. Keep a backup of your save before changing mods; changes to database content can affect existing runs. Imported changes are drafts until you save them.

## Troubleshooting

- If you see odd behavior after updates, try starting a new run to confirm it isn't save-data related.
- If the UI looks broken, reload the app (or restart the desktop app).
