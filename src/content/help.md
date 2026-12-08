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

In the Talent tab, **Import CSV** and **Export CSV** work with the currently filtered talent list. CSV imports merge by talent ID and validate all rows before applying; imported changes remain drafts until saved.

Mods can declare dependencies and conflicts by mod ID. Dependencies load first; missing or disabled dependencies prevent that mod's patches from loading. For declared conflicts, the higher-priority mod wins (mod ID breaks priority ties). The database health check reports compatibility problems and other warnings before you save.

Mod API version 1 is supported. Keep a backup of your save before changing mods; changes to database content can affect existing runs. Imported changes are drafts until you save them.

## Troubleshooting

- If you see odd behavior after updates, try starting a new run to confirm it isn't save-data related.
- If the UI looks broken, reload the app (or restart the desktop app).
