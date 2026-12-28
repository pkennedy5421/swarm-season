# Swarm Season prototype

Spring (waves 1–50: Lawn, Creek, Orchard, Quarry Road, and The Crater), Summer (51–100: Beach Dunes, Cornfield, Pool Deck, Fairground, and Storm Front), Autumn (101–150: Pumpkin Patch, Leaf Pile, Cider Mill, Haunted Barn, and First Frost), and Winter (151–200: Snow Drift, Frozen Pond, Greenhouse, Attic, and Hive Core, ending with The Hive Mother), plus a Rematch of each cleared season, The Long Night (endless, unlocks after wave 20), and a weekly boss. Hand-painted PNG sprites for every bug family (including glow variants and bosses), house tiers, fences/forts, and Shed/HUD accents, with procedural paint as fallback if a sprite fails to load.

## Play

```bash
npm install
npm run dev
```

Open the local URL. On a wide desktop window the yard and Seed Shed use the extra width; a phone keeps the tall 390-wide layout. On a computer, the gun follows the mouse and fires by itself. On a phone, hold and drag to aim; the gun fires only while you are touching. Space pauses. Keys 1 to 9 switch owned guns. During a wave, tap the owned-gun buttons stacked up from the bottom left (Pellet, Salt, Nail, Soaker, and so on). The Live Yard chips sit under the house on a tall screen, and beside the yard on a wide one. Press B for a Bug Bomb, P for a Patch Kit, O for a Picnic Decoy. On a phone, tap Bomb, Kit, or Decoy, stacked up from the bottom right, during a wave. The wave info (wave, Credits, drops, held gun) is hidden by default, leaving a small strip with house health, bug count and pause; tap the strip (or press I) to show or hide it, and the choice is kept in the save. Zap Pole still zaps nearby bugs on its own, with a lightning arc from the pole.

Kills drop elements. The result card turns them into Credits. Between waves, the result card and Seed Shed suggest one useful purchase or upgrade, with a reason, its price and a button that shows the item in the Shed; the player decides whether to buy it. `npx tsx scripts/sim-suggestions.mjs` checks these suggestions. Seed Shed has Offense, Defense, Repairs, and Helpers tabs. The **Purchasable only** checkbox, off by default, filters every tab to items the player can currently buy. Every yard defense can be bought again and again; each copy costs more than the last, and copies past the yard's free spots wait in the shed. The yard is a grid: 3 rows of 8 above the wall and 9 spots (3 columns by 3 rows) on each side of the house. **Arrange yard** in the Shed moves, removes or puts back any owned defense: tap or click it, then tap a green spot to move it or an amber one to swap, or drag it there. Any piece fits any spot (shrunk to fit beside the house); the Glue Patch and Salt Ring lie flat on the lawn under the other pieces. Every piece works from wherever it stands: a Snap Trap springs on bugs chewing a fence in its column. **Undo** takes back purchases in full, newest first, until the next wave starts (or an Overnight Catch pays out for them). **Sell** gives back 60% of what the newest unit cost, between waves only and after a confirm: one copy, the top gun level, the newest fence rebuild, a gun, a defense or an unused helper. Arrange yard can sell the picked copy. Houses and repairs can only be undone, the Pellet Popper stays, the first fence waits until its rebuilds and add-ons are sold, and damaged pieces must be mended first. Items from saves made before the Shed kept receipts count at half of today's price, since prices have risen since. `npx tsx scripts/sim-sell.mjs` checks refunds, that no buy/sell/undo loop makes Credits, and the save round trip. House tiers go through Cabin, Cottage, Farmhouse, Brick House, Walled Homestead, Stronghold, Fortress, Summer Villa, and Winter Lodge.

From campaign wave 16 the yard can't hold on its own. More and faster bugs arrive, and silver, plated **Ironbacks** (tagged "Gun only") ignore every defense except fences: only your gun and Bug Bombs hurt them. `npx tsx scripts/sim-late-defense.mjs` checks that a fully built yard loses with nobody shooting, or with the mouse left parked, while a shooting player can still win.

Every 5 to 7 waves, in every season and every Rematch, comes a **night attack** (never on a boss wave): the yard goes dark and bugs stay hidden until they reach the outermost fence. You can't see them, and turrets, roof guns and homing shots can't aim at them, though a shot fired into the dark still hits. A held night pays 50% more clear bonus, and the result card and Shed warn of the next one. Once the house is a Cabin, a **Flood Light** can be bolted onto it: two mounts, one light each, and each lights its own half of the lawn nearly to the far edge. Yard Lamps light a small pool around themselves at night. `npx tsx scripts/sim-night.mjs` checks the schedule, what the dark hides and the lights reveal, and win rates by day, in the dark and with two Flood Lights.

The **Field Guide** unlocks bug pages as you fight them (stamps and family bonuses). **Overnight Catch** pays Credits from your fortifications while you are away (up to 8 hours). A light **Daily** set of three goals refreshes each day.

After wave 50, **Summer**, **Autumn** and **Winter** continue the campaign with the same house, forts, guns, and Field Guide. Clearing a season opens its **Rematch** on the Seasons screen: Spring Rematch replays Spring under remixed glow pressure, and Summer, Autumn and Winter Rematch replay their season's waves with extra packs on skins that climb by 10% over 50 waves. **The Long Night** opens after wave 20 for personal bests; from night 26, 31 and 36 it mixes in Summer's, Autumn's and Winter's bugs once you've reached that season, and each cleared season's elites and bosses join its rotation. The **weekly boss** opens once Spring is cleared: each week (Monday to Sunday, UTC) one of the five bosses of your furthest cleared season comes back much tougher. The first win of the week pays three times a normal clear and a blueprint, which halves the price of your next Tier or Mk step. `npx tsx scripts/sim-endgame.mjs` checks the Rematches, the Long Night pools, the weekly boss and loading older saves. **Live Yard** is forced in every Rematch, The Long Night and the weekly boss (optional from the Cottage in the campaign) so you can place or pull owned defenses mid-wave. Owned guns can be switched mid-wave from the gun buttons even when Live Yard is off.

Progress saves on this device, including a wave in progress.

Android and iOS store builds wrap this web build with Capacitor (`android/`, `ios/`); see `docs/mobile-release.md`. `npm run android:build` makes a debug APK. The apps add a Store tab in Seed Shed (Credit packs, Remove ads, rewarded ads) that the web build hides; see `docs/monetization.md`, and `npx tsx scripts/sim-monetization.mjs` for its checks.

The yard grid lives in `src/layout.ts` and Arrange yard's rules in `src/arrange.ts`; `npx tsx scripts/sim-layout.mjs` fails if any grid cell, holding any piece it takes, reaches a fence, the house or the HUD, or if pieces in different cells could overlap. `npx tsx scripts/sim-arrange.mjs` checks moving, storing and the saved layout. `npx tsx scripts/debug-everything-save.mjs` prints a save with everything bought.

Every Shed card has an (i) that opens what it does, its numbers and the bugs it suits; the descriptions live in `src/shedInfo.ts`. `npx tsx scripts/sim-shed-info.mjs` fails if a card has none or if a number they quote no longer matches `src/game.ts`.

## Deploy (AWS)

The dev environment runs at https://dev.swarmseasons.com on S3 and CloudFront. With an AWS CLI session, deploy the current checkout with:

```bash
npm ci
npm run infra:install
npm run infra:deploy:dev
```

See `infra/README.md` for details.
