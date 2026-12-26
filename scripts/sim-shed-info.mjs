// Every Shed card has a description, and the numbers the descriptions quote still match game.ts.
import { readFileSync } from "node:fs";
import { GUNS } from "../src/data.ts";
import { newGame } from "../src/game.ts";
import { SHED_NUMBERS as N, shedInfo } from "../src/shedInfo.ts";

let failed = false;
function check(label, ok, detail = {}) {
  console.log(JSON.stringify({ label, ok, ...detail }));
  if (!ok) failed = true;
}

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const game = readFileSync(new URL("../src/game.ts", import.meta.url), "utf8");

const ids = new Set(["patch", "repair", "gun", "lance"]);
for (const match of main.matchAll(/\b(?:item|gunItem|copyItem)\(\s*"(\w+)"/g)) ids.add(match[1]);
for (const gun of Object.keys(GUNS)) ids.add(`equip:${gun}`);

const state = newGame();
const missing = [...ids].filter((id) => !shedInfo(state, id));
check("every Shed card has a description", missing.length === 0, { cards: ids.size, missing });

const empty = [...ids].filter((id) => {
  const info = shedInfo(state, id);
  return info && (!info.what || !info.stats.length || info.stats.some((line) => /NaN|undefined/.test(line)));
});
check("descriptions have a sentence and clean stat lines", empty.length === 0, { empty });

const zap = shedInfo(state, "zap");
check("Zap Wand explains its chain", /jumps to the nearest other bugs/.test(zap.what) && /to 2 more within 90/.test(zap.stats[0]), { what: zap.what, stats: zap.stats[0] });

/** `pattern`'s first group, as a number, must equal `expected`. */
function source(label, pattern, expected) {
  const found = game.match(pattern);
  const value = found ? Number(found[1]) : NaN;
  check(`game.ts ${label}`, value === expected, { expected, found: found ? value : "pattern not found" });
}

source("fence row 1 base", /fenceMax = fenceMaxFor\(state\.fenceMaterial, (\d+)\)/, N.fenceBase[0]);
source("fence row 2 base", /fence2Max = fenceMaxFor\(state\.fenceMaterial, (\d+)\)/, N.fenceBase[1]);
source("fence row 3 base", /fence3Max = fenceMaxFor\(state\.fenceMaterial, (\d+)\)/, N.fenceBase[2]);
source("termite on plank", /def\.wood && \(state\.fenceMaterial === "picket" \|\| state\.fenceMaterial === "plank"\)\) dps \*= ([\d.]+)/, N.termiteChew.plank);
source("termite on stone", /def\.wood && state\.fenceMaterial === "stone"\) dps \*= ([\d.]+)/, N.termiteChew.stone);
source("termite on steel", /def\.wood && state\.fenceMaterial === "steel"\) dps \*= ([\d.]+)/, N.termiteChew.steel);
source("termite on glowglass", /def\.wood && state\.fenceMaterial === "glowglass"\) dps \*= ([\d.]+)/, N.termiteChew.glowglass);
source("glue slow", /onGlue\(state, bug\) \? ([\d.]+) : 1/, N.glueSlow);
source("pill on glue", /onGlue\(state, bug\) \? (\d+) : 92/, N.pillOnGlue);
source("sprinkler slow", /onSprinkler\(state, bug\) \? ([\d.]+) : 1/, N.sprinklerSlow);
source("burn slow", /bug\.burnSlow \? ([\d.]+) : 1/, N.burnSlow);
source("salt ring slow", /laneDist\(bug\.x, bug\.y, salt\.x, salt\.y\) < (\d+)\) \? ([\d.]+) : 1/, N.saltRingReach);
source("salt ring slow share", /laneDist\(bug\.x, bug\.y, salt\.x, salt\.y\) < \d+\) \? ([\d.]+) : 1/, N.saltRingSlow);
source("salt ring damage", /bug\.hp -= ([\d.]+) \* DEFENSE_POWER \* dt;\n\s+if \(bug\.hp <= 0\) \{\n\s+killBug\(state, bug\);\n\s+continue;\n\s+\}\n\s+\}\n\s+if \(state\.spikesOwned/, N.saltRingDps);
source("spikes damage", /if \(state\.spikesOwned && !bug\.ironback\) \{\n\s+bug\.hp -= ([\d.]+) \* DEFENSE_POWER/, N.spikesDps);
source("snap hit", /bug\.hp -= ([\d.]+) \* DEFENSE_POWER;\n\s+state\.snapReadys\[trap\] = \d+/, N.snapHit);
source("snap reset", /state\.snapReadys\[trap\] = ((?:0\.|[1-9])[\d.]*);/, N.snapReset);
source("pop pots trigger", /laneDist\(bug\.x, bug\.y, popPots\.x, popPots\.y\) < (\d+)\);/, N.popPotsTrigger);
source("pop pots radius", /laneDist\(bug\.x, bug\.y, popPots\.x, popPots\.y\) < (\d+)\) \{/, N.popPotsRadius);
source("pop pots hit", /popPots\.y\) < \d+\) \{\n\s+bug\.hp -= (\d+) \* DEFENSE_POWER/, N.popPotsHit);
source("thumper reset", /state\.thumperCd = ([\d.]+);\n\s+for/, N.thumperEvery);
source("thumper radius", /laneDist\(bug\.x, bug\.y, thumper\.x, thumper\.y\) < (\d+)/, N.thumperRadius);
source("thumper hit", /thumper\.y\) < \d+\) && !BUGS\[bug\.kind\]\.flying\) \{\n\s+bug\.hp -= (\d+) \* DEFENSE_POWER/, N.thumperHit);
source("sprinkler every", /state\.sprinklerCd = ((?:0\.|[1-9])[\d.]*);/, N.sprinklerEvery);
source("sprinkler hit", /sprinklerRange\(\)\)\) bug\.hp -= ([\d.]+) \* DEFENSE_POWER/, N.sprinklerHit);
source("zap pole every", /state\.zapPoleCds\[i\] = ([\d.]+);/, N.zapPoleEvery);
source("chain reach", /let best = (\d+);\n\s+for \(const bug of state\.bugs\) \{\n\s+if \(!bug\.alive \|\| hit\.has/, N.chainReach);
source("chain falloff", /damage \*= ([\d.]+);\n\s+\}\n\s+return hops;/, N.chainFalloff);
source("gun chain share", /chainHit\(state, bug, shot\.damage \* ([\d.]+), shot\.chain - 1/, N.gunChainShare);
source("gun chain jumps", /chain: gun\.chain \? (\d+) : 0/, N.gunChainJumps + 1);
source("gun splash", /splash: gun\.splash \? \(gun\.seek \? \d+ : (\d+)\) : 0/, N.gunSplash);
source("rocket splash", /splash: gun\.splash \? \(gun\.seek \? (\d+) : \d+\) : 0/, N.rocketSplash);
source("splash share", /other\.hp -= shot\.damage \* ([\d.]+) \*/, N.splashShare);
source("shell share", /shot\.pierce <= 0\) damage \*= ([\d.]+)/, N.shellShare);
source("burn extra", /bug\.hp -= damage \* ([\d.]+);\n\s+bug\.burnSlow = true;/, N.burnExtra);
source("lance growth", /state\.lanceHold \* ([\d.]+)\)/, N.lanceGrowPerSecond);
source("lance cap", /Math\.min\(([\d.]+), state\.lanceHold/, N.lanceGrowCap);
source("lob pot every", /state\.lobPotCds\[copy\] = ([\d.]+);\n\s+state\.shots/, N.lobPotEvery);
source("lob pot hit", /look: "lobPot",[\s\S]*?damage: (\d+),/, N.lobPotHit);
source("lob pot splash", /look: "lobPot",[\s\S]*?splash: (\d+),/, N.lobPotSplash);
source("bee every", /state\.beeBoxCds\[copy\] = ([\d.]+);\n\s+flyer/, N.beeEvery);
source("bee hit", /flyer\.hp -= (\d+) \* DEFENSE_POWER/, N.beeHit);
source("tower every", /state\.towerCds\[copy\] = ((?:0\.|[1-9])[\d.]*);/, N.towerEvery);
source("tower hit", /look: "tower",[\s\S]*?damage: (\d+),/, N.towerHit);
source("burner every", /state\.burnerCd = ((?:0\.|[1-9])[\d.]*);/, N.burnerEvery);
source("burner hit", /vent\.y \+ 30\)\) \{\n\s+bug\.hp -= (\d+) \* DEFENSE_POWER/, N.burnerHit);
source("nail post every", /state\.nailCds\[i\] = ([\d.]+);/, N.nailPostEvery);
source("nail post hit", /look: "nailPost",[\s\S]*?damage: (\d+),/, N.nailPostHit);
source("nail post health", /nailMax: (\d+),/, N.nailPostHp);
source("scarecrow health", /export const SCARECROW_HP = (\d+);/, N.scarecrowHp);
source("bench mend", /state\.fenceHp \+ (\d+) \* dt/, N.benchMend);
source("bell warn", /spotOf\(state, "lookoutBell"\) \? ([\d.]+) : [\d.]+/, N.bellWarn);
source("bell warn without", /spotOf\(state, "lookoutBell"\) \? [\d.]+ : ([\d.]+)/, N.bellWarnWithout);
source("roof every", /state\.roofCd = state\.houseTier >= 6 \? [\d.]+ : ([\d.]+)/, N.roofEvery);
source("roof every homestead", /state\.roofCd = state\.houseTier >= 6 \? ([\d.]+)/, N.roofEveryHomestead);
source("roof share", /state\.houseTier >= 6 \? [\d.]+ : ([\d.]+)\),\n\s+from: "roof"/, N.roofShare);
source("roof share homestead", /state\.houseTier >= 6 \? ([\d.]+) : [\d.]+\),\n\s+from: "roof"/, N.roofShareHomestead);
source("roof 2 every", /state\.roof2Cd = ((?:0\.|[1-9])[\d.]*);/, N.roof2Every);
source("roof 2 share", /gunStats\(state\.gunId, state\.gunLevel\)\.damage \* ([\d.]+),\n\s+from: "roof"/, N.roof2Share);
source("bomb hit", /else bug\.hp -= (\d+);/, N.bombHit);
source("bomb boss hit", /def\.queenCredits\) bug\.hp -= (\d+);/, N.bombBossHit);
source("decoy life", /state\.decoyLife = ((?:0\.|[1-9])[\d.]*);/, N.decoyLife);
for (const [tier, hp] of N.houseHp.entries()) {
  if (tier === 0) source("house health tier 1", /houseMax: (\d+),/, hp);
  else source(`house health tier ${tier + 1}`, new RegExp(`state\\.houseTier = ${tier + 1};\\n\\s+state\\.houseMax = (\\d+);`), hp);
}

// Copies are unlimited: every yard defense card says so and quotes the next copy's price.
const noLimit = ["nail", "snap", "glue", "tower"].map((id) => shedInfo(state, id).stats.at(-1));
check("copy counts read as unlimited", noLimit.every((line) => /^No limit: copies fill free yard spots/.test(line)), { noLimit });
check("no card still quotes a copy cap", ![...ids].some((id) => shedInfo(state, id)?.stats.some((line) => /holds up to|You have all/.test(line))));

if (failed) process.exit(1);
