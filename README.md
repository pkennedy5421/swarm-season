# Swarm Season prototype

Waves 1 to 50 (Lawn, Creek, Orchard, Quarry Road, and The Crater), then Year Two (51–100 remixed glow pressure) and The Long Night (endless, unlocks after wave 20). Hand-painted PNG sprites for every bug family (including glow variants and bosses), house tiers, fences/forts, and Shed/HUD accents, with procedural paint as fallback if a sprite fails to load.

## Play

```bash
npm install
npm run dev
```

Open the local URL. On a wide desktop window the yard and Dot's Shed use the extra width; a phone keeps the tall 390-wide layout. On a computer, the gun follows the mouse and fires by itself. On a phone, hold and drag to aim; the gun fires only while you are touching. Space pauses. Keys 1 to 9 switch owned guns. During a wave, tap the owned-gun buttons stacked up from the bottom left (Pellet, Salt, Nail, Soaker, and so on). The Live Yard chips sit under the house on a tall screen, and beside the yard on a wide one. Press B for a Bug Bomb, P for a Patch Kit, O for a Picnic Decoy. On a phone, tap Bomb, Kit, or Decoy, stacked up from the bottom right, during a wave. The wave HUD starts collapsed to a small strip with house health, bug count and pause; tap the strip to show or hide the full boxes, and the choice is remembered. Zap Pole still zaps nearby bugs on its own, with a lightning arc from the pole.

Kills drop elements. The result card turns them into Credits. Dot's Shed has Offense, Defense, Repairs, and Helpers tabs. House tiers go through Cabin, Cottage, Farmhouse, Brick House, Walled Homestead, Stronghold, and Fortress.

From campaign wave 16 the yard can't hold on its own. More and faster bugs arrive, and armored **Ironbacks** (tagged "Gun only") ignore every defense except fences: only your gun and Bug Bombs hurt them. `npx tsx scripts/sim-late-defense.mjs` checks that a fully built yard loses with nobody shooting, or with the mouse left parked, while a shooting player can still win.

The **Field Guide** unlocks bug pages as you fight them (stamps and family bonuses). **Overnight Catch** pays Credits from your fortifications while you are away (up to 8 hours). A light **Daily** set of three goals refreshes each day.

After wave 50, **Year Two** keeps the house, forts, guns, and Field Guide under remixed threats. **The Long Night** opens after wave 20 for personal bests. **Live Yard** is forced in Year Two and The Long Night (optional from the Cottage in the campaign) so you can place or pull owned defenses mid-wave. Owned guns can be switched mid-wave from the gun buttons even when Live Yard is off.

Progress saves on this device, including a wave in progress.

Yard positions live in `src/layout.ts`; `npx tsx scripts/sim-layout.mjs` fails on any overlap. `npx tsx scripts/debug-everything-save.mjs` prints a save with everything bought.
