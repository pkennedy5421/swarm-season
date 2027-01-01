export const W = 390;
export const H = 780;
export const STEP = 1 / 60;
export const SAVE_KEY = "swarm-season-save";
/**
 * Save versions, each migration running once in order:
 * 16 paid ledger and Undo; 17 per-gun levels; 18 tier lines and retired items; 19 seasons and Spring Rematch;
 * 20 Summer and Long Night return; 21 Autumn, Hail Cannon and Summer Villa; 22 Arrange grid and unlimited copies;
 * 23 Winter, Tier IV, Mk IV, Winter Lodge and Drone Controller; 24 Rematch for every season and the weekly boss;
 * 25 player settings (profile, audio, accessibility, gameplay) in one versioned `settings` object;
 * 26 Swarm Seasons Pro in the store ledger (Remove ads tracked apart from Pro);
 * 27 what each purchase granted (`store.grants`), so cloud saves can be merged by transaction.
 * 28 per-mode interstitial counts.
 * 29 checkout IDs for pending Credit-pack quotes (`store.quoteIds`), so a cloud-save choice can
 *    carry an unresolved purchase without mixing two yards' checkouts.
 */
export const SAVE_VERSION = 29;
/** Campaign chapter clear (Lantern Moth). Spring Rematch continues past this. */
export const MAX_WAVE = 50;

export type ElementId = "waxolith" | "chitinium" | "carapacine" | "swarmium" | "queenstone";
export type BugKind =
  | "nibbler"
  | "dart"
  | "pill"
  | "flea"
  | "gnat"
  | "shield"
  | "hauler"
  | "jumbo"
  | "queen"
  | "spit"
  | "stink"
  | "hornet"
  | "rammer"
  | "twins"
  | "sipper"
  | "pop"
  | "tunneler"
  | "pack"
  | "spiderling"
  | "pinch"
  | "jumper"
  | "termite"
  | "moth"
  | "netter"
  | "boots"
  | "chirp"
  | "cicada"
  | "roach"
  | "egg"
  | "airlift"
  | "granny"
  | "rhino"
  | "slime"
  | "nurse"
  | "shard"
  | "hive"
  | "worm"
  | "phase"
  | "crystal"
  | "pouncer"
  | "rumble"
  | "magnet"
  | "spore"
  | "prism"
  | "lantern"
  | "glowDart"
  | "glowHornet"
  | "glowShield"
  | "glowRammer"
  // Summer
  | "sandFlea"
  | "strider"
  | "dung"
  | "cornBorer"
  | "cricket"
  | "katydid"
  | "mosquito"
  | "earwig"
  | "horsefly"
  | "firefly"
  | "sunBeetle"
  | "locust"
  | "duneCrab"
  | "husk"
  | "floatBeetle"
  | "carousel"
  | "stormMantis"
  | "sandQueen"
  | "thunderCicada"
  | "matriarch"
  | "ringmaster"
  | "locustKing"
  // Autumn
  | "weevil"
  | "mite"
  | "acorn"
  | "leafMimic"
  | "woolly"
  | "barkBeetle"
  | "ciderWasp"
  | "ciderSlug"
  | "batMoth"
  | "orbWeaver"
  | "frostGnat"
  | "emberBeetle"
  | "gourdGuard"
  | "leafColossus"
  | "barnOwl"
  | "ciderVat"
  | "frostStag"
  | "gourdGolem"
  | "scarecrowMantis"
  | "batwing"
  | "headlessStag"
  | "frostWidow"
  // Winter
  | "springtail"
  | "iceBorer"
  | "snowMoth"
  | "iceSkater"
  | "frostTick"
  | "glacierBeetle"
  | "aphid"
  | "orchidBee"
  | "silverfish"
  | "cobweb"
  | "hiveDrone"
  | "hiveWorker"
  | "snowplow"
  | "iceMantis"
  | "thornBeetle"
  | "atticRoach"
  | "royalGuard"
  | "yetiWeevil"
  | "pondSkater"
  | "orchidMantis"
  | "dustQueen"
  | "hiveMother";

export type GunId = "pellet" | "salt" | "nailGun" | "soaker" | "spud" | "zap" | "torch" | "firework" | "lance" | "hail" | "drone";
export type FenceMaterial = "picket" | "plank" | "stone" | "steel" | "glowglass";

export const ELEMENTS: Record<ElementId, { name: string; credits: number; color: string }> = {
  waxolith: { name: "Waxolith", credits: 20, color: "#d9c27a" },
  chitinium: { name: "Chitinium", credits: 50, color: "#c9844a" },
  carapacine: { name: "Carapacine", credits: 100, color: "#8ea0b5" },
  swarmium: { name: "Swarmium", credits: 40, color: "#d36b62" },
  queenstone: { name: "Queenstone", credits: 0, color: "#7d5cff" },
};

export interface BugDef {
  name: string;
  element: ElementId;
  queenCredits?: number;
  hp: number;
  speed: number;
  radius: number;
  houseDps: number;
  fenceDps: number;
  flying?: boolean;
  hops?: boolean;
  shell?: boolean;
  spit?: boolean;
  dig?: boolean;
  charge?: boolean;
  pack?: boolean;
  pop?: boolean;
  sip?: boolean;
  leap?: boolean;
  wood?: boolean;
  dust?: boolean;
  web?: boolean;
  segment?: boolean;
  aura?: boolean;
  bury?: boolean;
  eggs?: boolean;
  carry?: boolean;
  bridges?: boolean;
  mound?: boolean;
  slime?: boolean;
  heal?: boolean;
  dash?: boolean;
  hive?: boolean;
  split?: boolean;
  phase?: boolean;
  crystal?: boolean;
  pounce?: boolean;
  rumble?: boolean;
  magnet?: boolean;
  spore?: boolean;
  prism?: boolean;
  lantern?: boolean;
  glow?: boolean;
  trail?: boolean;
  boss?: boolean;
  /** Summer bosses: the bug they call in every few seconds and in a burst at 66% and 33% health. */
  escort?: BugKind;
  color: string;
  accent: string;
}

export const BUGS: Record<BugKind, BugDef> = {
  nibbler: { name: "Lawn Nibbler", element: "waxolith", hp: 16, speed: 20, radius: 14, houseDps: 6, fenceDps: 5, color: "#5f8a32", accent: "#2f4a18" },
  dart: { name: "Dart Ant", element: "swarmium", hp: 9, speed: 52, radius: 9, houseDps: 4, fenceDps: 2, color: "#a8322a", accent: "#4a1410" },
  pill: { name: "Pill Roller", element: "carapacine", hp: 32, speed: 30, radius: 13, houseDps: 7, fenceDps: 8, color: "#7a7872", accent: "#3a3834" },
  flea: { name: "Pogo Flea", element: "waxolith", hp: 13, speed: 36, radius: 10, houseDps: 5, fenceDps: 3, hops: true, color: "#2e2822", accent: "#6a5a40" },
  gnat: { name: "Gnat Cloud", element: "swarmium", hp: 26, speed: 34, radius: 16, houseDps: 5, fenceDps: 0, flying: true, color: "#8a9096", accent: "#3a4044" },
  shield: { name: "Shield Beetle", element: "carapacine", hp: 44, speed: 26, radius: 15, houseDps: 8, fenceDps: 7, shell: true, color: "#355a3a", accent: "#1a2e1c" },
  hauler: { name: "Hauler Ant", element: "chitinium", hp: 38, speed: 24, radius: 14, houseDps: 7, fenceDps: 6, color: "#7a4228", accent: "#3a2010" },
  jumbo: { name: "Jumbo Nibbler", element: "queenstone", queenCredits: 1500, hp: 200, speed: 18, radius: 28, houseDps: 14, fenceDps: 12, color: "#4a7224", accent: "#203810" },
  queen: { name: "Queen Crumb", element: "queenstone", queenCredits: 5000, hp: 560, speed: 10, radius: 32, houseDps: 16, fenceDps: 10, boss: true, color: "#5a3568", accent: "#2a1834" },
  spit: { name: "Spit Bug", element: "waxolith", hp: 28, speed: 22, radius: 13, houseDps: 5, fenceDps: 3, spit: true, color: "#6a8a4a", accent: "#304020" },
  stink: { name: "Stink Marcher", element: "chitinium", hp: 40, speed: 24, radius: 15, houseDps: 7, fenceDps: 6, color: "#5a7040", accent: "#3a5020" },
  hornet: { name: "Dive Hornet", element: "chitinium", hp: 28, speed: 40, radius: 12, houseDps: 8, fenceDps: 0, flying: true, color: "#c8a020", accent: "#1a1a12" },
  rammer: { name: "Stag Rammer", element: "carapacine", hp: 75, speed: 22, radius: 17, houseDps: 10, fenceDps: 14, charge: true, color: "#4a3a28", accent: "#1a1410" },
  twins: { name: "Battering Twins", element: "queenstone", queenCredits: 1500, hp: 280, speed: 20, radius: 26, houseDps: 14, fenceDps: 16, charge: true, color: "#5a4030", accent: "#201810" },
  sipper: { name: "Sipper", element: "waxolith", hp: 24, speed: 36, radius: 11, houseDps: 4, fenceDps: 5, flying: true, sip: true, color: "#7a6a88", accent: "#2a2030" },
  pop: { name: "Pop Beetle", element: "waxolith", hp: 22, speed: 28, radius: 12, houseDps: 6, fenceDps: 10, pop: true, color: "#c86428", accent: "#502010" },
  tunneler: { name: "Tunneler", element: "chitinium", hp: 42, speed: 30, radius: 14, houseDps: 9, fenceDps: 8, dig: true, color: "#6a5a40", accent: "#2a2418" },
  pack: { name: "Pack Spider", element: "swarmium", hp: 50, speed: 26, radius: 16, houseDps: 8, fenceDps: 6, pack: true, color: "#4a3a48", accent: "#1a1018" },
  spiderling: { name: "Spiderling", element: "swarmium", hp: 8, speed: 48, radius: 7, houseDps: 3, fenceDps: 2, color: "#5a4a58", accent: "#201820" },
  pinch: { name: "Old Pinch", element: "queenstone", queenCredits: 5000, hp: 700, speed: 12, radius: 34, houseDps: 18, fenceDps: 12, boss: true, color: "#3a5a68", accent: "#142028" },
  jumper: { name: "Long Jumper", element: "chitinium", hp: 58, speed: 18, radius: 18, houseDps: 9, fenceDps: 4, leap: true, color: "#6a9a38", accent: "#284818" },
  termite: { name: "Termite Gnawer", element: "chitinium", hp: 38, speed: 28, radius: 13, houseDps: 0, fenceDps: 22, wood: true, color: "#d8c8a0", accent: "#6a5a40" },
  moth: { name: "Moth Duster", element: "chitinium", hp: 36, speed: 30, radius: 16, houseDps: 5, fenceDps: 0, flying: true, dust: true, color: "#e8e0d0", accent: "#7a7060" },
  netter: { name: "Net Caster", element: "chitinium", hp: 42, speed: 24, radius: 15, houseDps: 6, fenceDps: 3, web: true, color: "#5a4a3a", accent: "#2a2018" },
  boots: { name: "Hundred Boots", element: "queenstone", queenCredits: 1500, hp: 340, speed: 22, radius: 30, houseDps: 14, fenceDps: 12, segment: true, color: "#4a6040", accent: "#1a2818" },
  chirp: { name: "Chirp Caller", element: "chitinium", hp: 48, speed: 16, radius: 14, houseDps: 4, fenceDps: 2, aura: true, color: "#8a6a30", accent: "#3a2a10" },
  cicada: { name: "Cicada Sleeper", element: "swarmium", hp: 52, speed: 26, radius: 15, houseDps: 8, fenceDps: 7, bury: true, color: "#6a4a28", accent: "#a02020" },
  roach: { name: "Nest Roach", element: "swarmium", hp: 54, speed: 22, radius: 16, houseDps: 7, fenceDps: 6, eggs: true, color: "#5a3a28", accent: "#2a1810" },
  egg: { name: "Egg Case", element: "swarmium", hp: 16, speed: 0, radius: 10, houseDps: 0, fenceDps: 0, color: "#c8b090", accent: "#6a5a40" },
  airlift: { name: "Airlift Dragonfly", element: "chitinium", hp: 44, speed: 34, radius: 15, houseDps: 6, fenceDps: 0, flying: true, carry: true, color: "#3a6a98", accent: "#142838" },
  granny: { name: "Granny Longlegs", element: "queenstone", queenCredits: 5000, hp: 780, speed: 8, radius: 36, houseDps: 16, fenceDps: 8, bridges: true, boss: true, color: "#7a6a58", accent: "#2a2218" },
  rhino: { name: "Rhino Plow", element: "carapacine", hp: 120, speed: 16, radius: 22, houseDps: 12, fenceDps: 14, mound: true, color: "#5a5040", accent: "#2a2418" },
  slime: { name: "Slime Slug", element: "waxolith", hp: 50, speed: 14, radius: 18, houseDps: 5, fenceDps: 4, slime: true, color: "#d8c040", accent: "#6a5820" },
  nurse: { name: "Nurse Ant", element: "waxolith", hp: 42, speed: 22, radius: 13, houseDps: 3, fenceDps: 2, heal: true, color: "#e8e0d8", accent: "#a05040" },
  shard: { name: "Shard Mantis", element: "chitinium", hp: 75, speed: 28, radius: 16, houseDps: 10, fenceDps: 8, dash: true, color: "#7ad0d8", accent: "#2a5860" },
  hive: { name: "Hive Balloon", element: "queenstone", queenCredits: 1500, hp: 400, speed: 12, radius: 30, houseDps: 6, fenceDps: 0, flying: true, hive: true, color: "#c8a878", accent: "#5a4030" },
  worm: { name: "Split Worm", element: "carapacine", hp: 95, speed: 24, radius: 18, houseDps: 9, fenceDps: 10, split: true, color: "#8a6068", accent: "#3a2030" },
  phase: { name: "Phase Moth", element: "chitinium", hp: 60, speed: 32, radius: 15, houseDps: 7, fenceDps: 0, flying: true, phase: true, color: "#3a2a48", accent: "#7a5aa8" },
  crystal: { name: "Crystal Back", element: "carapacine", hp: 110, speed: 18, radius: 20, houseDps: 11, fenceDps: 10, crystal: true, color: "#6a8ab8", accent: "#d0e8f8" },
  pouncer: { name: "Pouncer", element: "chitinium", hp: 70, speed: 20, radius: 15, houseDps: 8, fenceDps: 6, pounce: true, color: "#4a3a28", accent: "#c8a040" },
  rumble: { name: "Rumblegut", element: "queenstone", queenCredits: 5000, hp: 920, speed: 10, radius: 38, houseDps: 20, fenceDps: 14, rumble: true, dig: true, boss: true, color: "#4a3828", accent: "#1a140e" },
  magnet: { name: "Magnet Scarab", element: "chitinium", hp: 85, speed: 20, radius: 17, houseDps: 8, fenceDps: 7, magnet: true, color: "#2a4a78", accent: "#6ad0e8" },
  spore: { name: "Spore Puffer", element: "swarmium", hp: 75, speed: 16, radius: 20, houseDps: 5, fenceDps: 0, flying: true, spore: true, color: "#90a868", accent: "#3a5020" },
  prism: { name: "Prism Beetle", element: "queenstone", queenCredits: 1500, hp: 450, speed: 14, radius: 32, houseDps: 14, fenceDps: 12, crystal: true, prism: true, color: "#8ab0d8", accent: "#e8f4ff" },
  lantern: { name: "Lantern Moth", element: "queenstone", queenCredits: 5000, hp: 1050, speed: 8, radius: 40, houseDps: 18, fenceDps: 0, flying: true, lantern: true, boss: true, color: "#5a4068", accent: "#c8e090" },
  glowDart: { name: "Glow Dart Ant", element: "swarmium", hp: 20, speed: 54, radius: 10, houseDps: 5, fenceDps: 3, glow: true, trail: true, color: "#c84840", accent: "#6fe0d6" },
  glowHornet: { name: "Glow Dive Hornet", element: "chitinium", hp: 46, speed: 42, radius: 13, houseDps: 10, fenceDps: 0, flying: true, glow: true, color: "#e0c040", accent: "#6fe0d6" },
  glowShield: { name: "Glow Shield Beetle", element: "carapacine", hp: 78, speed: 24, radius: 16, houseDps: 10, fenceDps: 9, shell: true, glow: true, crystal: true, color: "#457a4a", accent: "#6fe0d6" },
  glowRammer: { name: "Glow Stag Rammer", element: "carapacine", hp: 120, speed: 22, radius: 18, houseDps: 12, fenceDps: 16, charge: true, glow: true, color: "#5a4a30", accent: "#6fe0d6" },
  // Summer: each reuses Spring mechanics in a new mix.
  sandFlea: { name: "Sand Flea", element: "waxolith", hp: 26, speed: 42, radius: 10, houseDps: 6, fenceDps: 4, hops: true, dig: true, color: "#d9b872", accent: "#7a6030" },
  strider: { name: "Water Strider", element: "swarmium", hp: 34, speed: 68, radius: 12, houseDps: 6, fenceDps: 5, dash: true, color: "#4a6a8a", accent: "#1a2a3a" },
  dung: { name: "Dung Roller", element: "carapacine", hp: 140, speed: 20, radius: 19, houseDps: 12, fenceDps: 16, charge: true, shell: true, color: "#6a4a2a", accent: "#2a1a0a" },
  cornBorer: { name: "Corn Borer", element: "chitinium", hp: 70, speed: 26, radius: 15, houseDps: 8, fenceDps: 20, dig: true, wood: true, color: "#c8b060", accent: "#5a4a20" },
  cricket: { name: "Cricket Fiddler", element: "chitinium", hp: 80, speed: 18, radius: 15, houseDps: 5, fenceDps: 3, aura: true, color: "#5a7a2a", accent: "#2a3a10" },
  katydid: { name: "Katydid", element: "chitinium", hp: 85, speed: 22, radius: 17, houseDps: 9, fenceDps: 5, leap: true, color: "#4a9a4a", accent: "#1a4a1a" },
  mosquito: { name: "Mosquito Drifter", element: "swarmium", hp: 40, speed: 38, radius: 12, houseDps: 5, fenceDps: 0, flying: true, sip: true, heal: true, color: "#8a6a5a", accent: "#3a2018" },
  earwig: { name: "Earwig", element: "carapacine", hp: 100, speed: 24, radius: 16, houseDps: 10, fenceDps: 12, pounce: true, color: "#7a3a2a", accent: "#2a1008" },
  horsefly: { name: "Horsefly", element: "chitinium", hp: 60, speed: 46, radius: 13, houseDps: 10, fenceDps: 0, flying: true, color: "#3a3a4a", accent: "#8a9aa8" },
  firefly: { name: "Firefly Bomber", element: "chitinium", hp: 45, speed: 32, radius: 13, houseDps: 8, fenceDps: 0, flying: true, pop: true, glow: true, color: "#d8d040", accent: "#6a6010" },
  sunBeetle: { name: "Sun Beetle", element: "carapacine", hp: 130, speed: 18, radius: 19, houseDps: 11, fenceDps: 10, crystal: true, glow: true, color: "#e0a030", accent: "#6a4010" },
  locust: { name: "Locust", element: "chitinium", hp: 70, speed: 34, radius: 14, houseDps: 7, fenceDps: 0, flying: true, split: true, color: "#8a9a3a", accent: "#3a4010" },
  duneCrab: { name: "Dune Crab", element: "queenstone", queenCredits: 2500, hp: 620, speed: 18, radius: 30, houseDps: 16, fenceDps: 18, shell: true, charge: true, color: "#c89a60", accent: "#5a3a18" },
  husk: { name: "Husk Colossus", element: "queenstone", queenCredits: 2500, hp: 720, speed: 16, radius: 32, houseDps: 16, fenceDps: 14, segment: true, color: "#b8a050", accent: "#4a3a10" },
  floatBeetle: { name: "Float Beetle", element: "queenstone", queenCredits: 2500, hp: 680, speed: 12, radius: 30, houseDps: 8, fenceDps: 0, flying: true, hive: true, color: "#e87a9a", accent: "#6a2a3a" },
  carousel: { name: "Carousel Beetle", element: "queenstone", queenCredits: 2500, hp: 780, speed: 14, radius: 32, houseDps: 14, fenceDps: 12, crystal: true, prism: true, color: "#e0b0e8", accent: "#6a3a78" },
  stormMantis: { name: "Storm Mantis", element: "queenstone", queenCredits: 2500, hp: 820, speed: 22, radius: 30, houseDps: 16, fenceDps: 12, dash: true, crystal: true, color: "#6a7aa8", accent: "#d0e0ff" },
  sandQueen: { name: "Sand Queen", element: "queenstone", queenCredits: 8000, hp: 1500, speed: 9, radius: 38, houseDps: 18, fenceDps: 14, boss: true, escort: "sandFlea", color: "#c8a060", accent: "#5a4020" },
  thunderCicada: { name: "Thunder Cicada", element: "queenstone", queenCredits: 8000, hp: 1700, speed: 10, radius: 38, houseDps: 20, fenceDps: 14, boss: true, escort: "katydid", color: "#4a6a3a", accent: "#e0d040" },
  matriarch: { name: "Mosquito Matriarch", element: "queenstone", queenCredits: 8000, hp: 1500, speed: 9, radius: 40, houseDps: 16, fenceDps: 0, flying: true, heal: true, boss: true, escort: "mosquito", color: "#8a5a6a", accent: "#2a1018" },
  ringmaster: { name: "Ringmaster Roach", element: "queenstone", queenCredits: 8000, hp: 1900, speed: 10, radius: 40, houseDps: 20, fenceDps: 16, eggs: true, boss: true, escort: "firefly", color: "#a03a3a", accent: "#e8c040" },
  weevil: { name: "Pumpkin Weevil", element: "carapacine", hp: 160, speed: 18, radius: 18, houseDps: 12, fenceDps: 12, shell: true, color: "#e08030", accent: "#5a2a08" },
  mite: { name: "Harvest Mite", element: "swarmium", hp: 40, speed: 40, radius: 11, houseDps: 6, fenceDps: 5, pack: true, color: "#c83030", accent: "#4a0808" },
  acorn: { name: "Acorn Roller", element: "carapacine", hp: 150, speed: 22, radius: 19, houseDps: 12, fenceDps: 18, charge: true, shell: true, color: "#9a6a30", accent: "#3a2008" },
  leafMimic: { name: "Leaf Mimic", element: "chitinium", hp: 80, speed: 30, radius: 15, houseDps: 8, fenceDps: 0, flying: true, phase: true, color: "#d0702a", accent: "#6a2a08" },
  woolly: { name: "Woolly Bear", element: "carapacine", hp: 140, speed: 20, radius: 18, houseDps: 10, fenceDps: 12, segment: true, color: "#6a3a18", accent: "#e09040" },
  barkBeetle: { name: "Bark Beetle", element: "chitinium", hp: 90, speed: 24, radius: 15, houseDps: 8, fenceDps: 26, wood: true, dig: true, color: "#5a3a20", accent: "#2a1808" },
  ciderWasp: { name: "Cider Wasp", element: "chitinium", hp: 75, speed: 44, radius: 13, houseDps: 12, fenceDps: 0, flying: true, dash: true, color: "#d8a020", accent: "#3a2008" },
  ciderSlug: { name: "Cider Slug", element: "waxolith", hp: 110, speed: 14, radius: 19, houseDps: 7, fenceDps: 6, slime: true, heal: true, color: "#c89030", accent: "#5a3a10" },
  batMoth: { name: "Bat Moth", element: "chitinium", hp: 85, speed: 34, radius: 17, houseDps: 8, fenceDps: 0, flying: true, color: "#3a2a3a", accent: "#8a6a8a" },
  orbWeaver: { name: "Orb Weaver", element: "chitinium", hp: 100, speed: 22, radius: 17, houseDps: 8, fenceDps: 5, web: true, color: "#c8a030", accent: "#2a2008" },
  frostGnat: { name: "Frost Gnat", element: "swarmium", hp: 70, speed: 32, radius: 17, houseDps: 6, fenceDps: 0, flying: true, color: "#b8d8e8", accent: "#3a5a6a" },
  emberBeetle: { name: "Ember Beetle", element: "carapacine", hp: 130, speed: 24, radius: 17, houseDps: 12, fenceDps: 12, shell: true, glow: true, trail: true, color: "#c84020", accent: "#ffa040" },
  gourdGuard: { name: "Gourd Guardian", element: "queenstone", queenCredits: 4000, hp: 900, speed: 16, radius: 32, houseDps: 18, fenceDps: 20, shell: true, charge: true, color: "#e07828", accent: "#4a2008" },
  leafColossus: { name: "Leaf Colossus", element: "queenstone", queenCredits: 4000, hp: 1000, speed: 15, radius: 34, houseDps: 18, fenceDps: 16, segment: true, color: "#c86a20", accent: "#5a2a08" },
  barnOwl: { name: "Barn Owl Moth", element: "queenstone", queenCredits: 4000, hp: 950, speed: 12, radius: 32, houseDps: 10, fenceDps: 0, flying: true, hive: true, color: "#c8a888", accent: "#4a3020" },
  ciderVat: { name: "Cider Vat Beetle", element: "queenstone", queenCredits: 4000, hp: 1100, speed: 13, radius: 34, houseDps: 16, fenceDps: 14, crystal: true, prism: true, color: "#d89838", accent: "#5a3a10" },
  frostStag: { name: "Frost Stag", element: "queenstone", queenCredits: 4000, hp: 1150, speed: 20, radius: 32, houseDps: 18, fenceDps: 20, charge: true, crystal: true, color: "#a8c8e0", accent: "#2a4a6a" },
  gourdGolem: { name: "Gourd Golem", element: "queenstone", queenCredits: 12000, hp: 1500, speed: 8, radius: 42, houseDps: 22, fenceDps: 18, boss: true, escort: "sandFlea", color: "#e07020", accent: "#3a1808" },
  scarecrowMantis: { name: "Scarecrow Mantis", element: "queenstone", queenCredits: 12000, hp: 1600, speed: 10, radius: 40, houseDps: 22, fenceDps: 16, dash: true, boss: true, escort: "mite", color: "#b09050", accent: "#3a2a10" },
  batwing: { name: "Bat-wing Moth", element: "queenstone", queenCredits: 12000, hp: 1200, speed: 9, radius: 42, houseDps: 18, fenceDps: 0, flying: true, phase: true, boss: true, escort: "batMoth", color: "#2a1a2a", accent: "#a080a0" },
  headlessStag: { name: "Headless Stag", element: "queenstone", queenCredits: 12000, hp: 1400, speed: 11, radius: 42, houseDps: 24, fenceDps: 22, boss: true, escort: "mite", color: "#4a3a2a", accent: "#c83020" },
  springtail: { name: "Snow Springtail", element: "waxolith", hp: 40, speed: 44, radius: 11, houseDps: 6, fenceDps: 5, hops: true, split: true, color: "#e8f0f8", accent: "#5a7a9a" },
  iceBorer: { name: "Ice Borer", element: "carapacine", hp: 150, speed: 18, radius: 17, houseDps: 10, fenceDps: 14, dig: true, web: true, color: "#8ab8d8", accent: "#1a3a5a" },
  snowMoth: { name: "Snow Moth", element: "chitinium", hp: 80, speed: 30, radius: 16, houseDps: 7, fenceDps: 0, flying: true, dust: true, color: "#f0f4f8", accent: "#8a9ab0" },
  iceSkater: { name: "Ice Skater", element: "swarmium", hp: 40, speed: 70, radius: 12, houseDps: 6, fenceDps: 5, dash: true, color: "#6a9ac8", accent: "#1a2a4a" },
  frostTick: { name: "Frost Tick", element: "swarmium", hp: 45, speed: 36, radius: 11, houseDps: 6, fenceDps: 4, pack: true, sip: true, color: "#9ab8d0", accent: "#2a3a5a" },
  glacierBeetle: { name: "Glacier Beetle", element: "carapacine", hp: 180, speed: 15, radius: 19, houseDps: 12, fenceDps: 14, shell: true, crystal: true, color: "#a8d8f0", accent: "#2a5a7a" },
  aphid: { name: "Greenhouse Aphid", element: "swarmium", hp: 34, speed: 30, radius: 11, houseDps: 5, fenceDps: 4, split: true, color: "#8ac848", accent: "#2a4a10" },
  orchidBee: { name: "Orchid Bee", element: "chitinium", hp: 70, speed: 40, radius: 13, houseDps: 8, fenceDps: 0, flying: true, spore: true, color: "#d060c0", accent: "#3a1040" },
  silverfish: { name: "Attic Silverfish", element: "chitinium", hp: 70, speed: 48, radius: 13, houseDps: 8, fenceDps: 8, phase: true, dash: true, color: "#b8c0c8", accent: "#3a4048" },
  cobweb: { name: "Cobweb Spider", element: "chitinium", hp: 110, speed: 20, radius: 16, houseDps: 8, fenceDps: 6, web: true, pounce: true, color: "#5a5048", accent: "#d8d0c8" },
  hiveDrone: { name: "Hive Drone", element: "swarmium", hp: 60, speed: 38, radius: 13, houseDps: 7, fenceDps: 0, flying: true, color: "#e8b020", accent: "#2a1a08" },
  hiveWorker: { name: "Hive Worker", element: "carapacine", hp: 170, speed: 18, radius: 18, houseDps: 12, fenceDps: 12, shell: true, heal: true, color: "#d89820", accent: "#3a2008" },
  snowplow: { name: "Snowplow Beetle", element: "queenstone", queenCredits: 6000, hp: 1300, speed: 18, radius: 34, houseDps: 20, fenceDps: 24, charge: true, shell: true, color: "#d8e4f0", accent: "#3a4a6a" },
  iceMantis: { name: "Ice Mantis", element: "queenstone", queenCredits: 6000, hp: 1250, speed: 20, radius: 32, houseDps: 20, fenceDps: 16, dash: true, crystal: true, color: "#98c8e8", accent: "#1a3a5a" },
  thornBeetle: { name: "Thorn Beetle", element: "queenstone", queenCredits: 6000, hp: 1400, speed: 14, radius: 34, houseDps: 18, fenceDps: 18, segment: true, color: "#4a8a3a", accent: "#c83050" },
  atticRoach: { name: "Attic Roach", element: "queenstone", queenCredits: 6000, hp: 1300, speed: 12, radius: 32, houseDps: 16, fenceDps: 14, phase: true, eggs: true, color: "#6a5040", accent: "#c8b098" },
  royalGuard: { name: "Royal Guard", element: "queenstone", queenCredits: 6000, hp: 1500, speed: 12, radius: 34, houseDps: 20, fenceDps: 18, shell: true, heal: true, color: "#c89020", accent: "#2a1808" },
  yetiWeevil: { name: "Yeti Weevil", element: "queenstone", queenCredits: 18000, hp: 1800, speed: 8, radius: 44, houseDps: 24, fenceDps: 20, boss: true, escort: "springtail", color: "#f0f4f8", accent: "#4a5a7a" },
  pondSkater: { name: "Frozen Pond Skater", element: "queenstone", queenCredits: 18000, hp: 1700, speed: 12, radius: 42, houseDps: 22, fenceDps: 16, dash: true, boss: true, escort: "iceSkater", color: "#5a8ab8", accent: "#d8e8f8" },
  orchidMantis: { name: "Orchid Mantis", element: "queenstone", queenCredits: 18000, hp: 1800, speed: 10, radius: 42, houseDps: 22, fenceDps: 16, boss: true, escort: "orchidBee", color: "#e8a0d8", accent: "#4a1a40" },
  dustQueen: { name: "Dust Queen", element: "queenstone", queenCredits: 18000, hp: 1600, speed: 9, radius: 42, houseDps: 20, fenceDps: 0, flying: true, boss: true, escort: "frostTick", color: "#a89888", accent: "#3a3028" },
  hiveMother: { name: "The Hive Mother", element: "queenstone", queenCredits: 40000, hp: 2300, speed: 6, radius: 48, houseDps: 30, fenceDps: 24, eggs: true, heal: true, boss: true, escort: "hiveDrone", color: "#e0a018", accent: "#2a1008" },
  frostWidow: { name: "Frost Widow", element: "queenstone", queenCredits: 12000, hp: 1700, speed: 8, radius: 44, houseDps: 22, fenceDps: 12, web: true, boss: true, escort: "frostGnat", color: "#c8e0f0", accent: "#2a4a6a" },
  locustKing: { name: "Locust King", element: "queenstone", queenCredits: 8000, hp: 2300, speed: 9, radius: 42, houseDps: 22, fenceDps: 0, flying: true, boss: true, escort: "locust", color: "#6a7a20", accent: "#e8d060" },
};

/** `bonus` bugs drop no loot. `ironback` bugs are the silver armored variant. `swarm` bugs are the closing rush. */
/** `hpScale` shrinks or grows one spawn's health (the finale's returning bosses). */
export type Spawn = { at: number; kind: BugKind; x: number; bonus?: boolean; ironback?: boolean; swarm?: boolean; hpScale?: number };

/** Wave clear pay is `clearBase + clearPerWave * wave`, paid only when the wave is held; a lost wave keeps its drops. A bounty crate pays `bountyPerWave * wave` every `bountyEvery` paying kills. */
export const ECONOMY = {
  clearBase: 220,
  clearPerWave: 45,
  bountyEvery: 50,
  bountyPerWave: 85,
  /** Share of the listed Overnight Catch rate that is actually paid. */
  overnight: 0.75,
};

/** Damage from every yard defense, roof mount and tower, against the gun's full damage. */
export const DEFENSE_POWER = 0.8;

/** Every campaign and Spring Rematch wave closes with a dense rush that drops no loot. */
export const FINAL_SWARM = {
  gap: 2.5,
  /** Seconds the whole rush takes to arrive. */
  spread: 3,
  base: 4,
  perWave: 1.2,
  /** Base closing-rush cap before the late intensity ramp. Late waves already carry a mid-wave swarm. */
  cap: 22,
  /** Spring Rematch rushes start here and grow per wave into it. */
  rematchBase: 26,
  rematchPerWave: 0.2,
  rematchCap: 38,
  /** Breather waves (11, 16, 21...) and boss waves close with a smaller rush. */
  light: 0.6,
  /** Seconds before the rush that the SWARM banner shows. */
  warn: 2,
  /**
   * Spring closing-rush count stays at 1× through wave 36, then climbs to 2× at wave 41.
   * From wave 41 the rush bugs also have 2× health, so they reach the front line.
   * Later seasons already use the larger rematch-sized rush, and doubling those broke waves
   * that sharp aim can hold today.
   */
  rampFrom: 36,
  rampTo: 41,
  peak: 2,
};

// Early teach (1-4) stays sparse. From wave 5 the yard ramps: wave 6 wood fences
// leak unless the player upgrades. Later chapters keep denser pressure packs.
export const WAVES: Spawn[][] = [
  // 1–10 Lawn
  // 1: teach aim — 8 nibblers, cannot lose
  wave([
    [0.8, "nibbler", 195], [5, "nibbler", 120], [9.5, "nibbler", 270], [14, "nibbler", 160],
    [19, "nibbler", 230], [24, "nibbler", 90], [29, "nibbler", 300], [34, "nibbler", 195],
  ]),
  // 2: dart lines of 5, spaced so they do not all overlap (was peak ~18)
  merge(dartLine(1, 150, 5), dartLine(16, 240, 5), dartLine(30, 195, 5), wave([[10, "nibbler", 100], [22, "nibbler", 290]])),
  // 3: mix, still teachable — a few bugs should reach the fence
  wave([
    [0.4, "nibbler", 100], [0.4, "nibbler", 290], [1.6, "dart", 180], [1.9, "dart", 200], [2.2, "dart", 220],
    [6.5, "nibbler", 195], [9.5, "nibbler", 140], [9.8, "nibbler", 250], [13, "dart", 160], [13.3, "dart", 190],
    [13.6, "dart", 210], [17, "nibbler", 110], [20, "nibbler", 280], [23, "dart", 195], [26.5, "nibbler", 200],
  ]),
  // 4: Pill Roller intro, still teachable
  wave([
    [0.6, "pill", 195], [4, "nibbler", 110], [4.3, "nibbler", 280], [8, "pill", 140],
    [11, "dart", 200], [11.3, "dart", 220], [14.5, "nibbler", 195], [18, "nibbler", 90],
    [21, "pill", 250], [24, "dart", 180], [27, "nibbler", 160], [30, "pill", 200],
  ]),
  // 5: Jumbo elite — support bugs start chewing while the jumbo soaks shots
  merge(
    wave([
      [0.6, "jumbo", 195], [3.4, "nibbler", 90], [3.7, "nibbler", 300], [6.6, "nibbler", 150],
      [6.9, "nibbler", 240], [10.4, "nibbler", 110], [10.7, "nibbler", 280], [14.2, "nibbler", 195],
      [17.6, "nibbler", 130], [17.9, "nibbler", 260], [21.4, "nibbler", 100], [21.7, "nibbler", 290],
    ]),
    dartLine(5, 180, 5),
    dartLine(9.6, 210, 5),
    dartLine(14.8, 160, 5),
    dartLine(20.2, 230, 5),
    dartLine(24.6, 190, 4),
  ),
  // 6: fence check — fleas hop, walkers chew a basic wood fence through
  merge(
    wave([
      [0.3, "flea", 110], [0.6, "flea", 270], [1.6, "nibbler", 150], [1.9, "nibbler", 240],
      [3.6, "flea", 195], [4.8, "nibbler", 90], [5.1, "nibbler", 300], [6.6, "flea", 80],
      [6.9, "flea", 310], [8.4, "nibbler", 170], [8.7, "nibbler", 220], [10.2, "flea", 130],
      [11.6, "nibbler", 100], [11.9, "nibbler", 290], [13.4, "flea", 200], [14.8, "nibbler", 160],
      [15.1, "nibbler", 250], [16.6, "flea", 90], [16.9, "flea", 300], [18.4, "nibbler", 195],
      [19.8, "nibbler", 120], [20.1, "nibbler", 270], [21.6, "flea", 180], [23, "nibbler", 210],
      [24.4, "nibbler", 140], [24.7, "nibbler", 260], [26.2, "flea", 200],
      [27.6, "nibbler", 110], [27.9, "nibbler", 280], [29.4, "flea", 160],
      [31, "nibbler", 190],
    ]),
    dartLine(5.8, 160, 5),
    dartLine(12.2, 220, 5),
    dartLine(18.8, 140, 5),
    dartLine(25.4, 250, 5),
    dartLine(30.6, 180, 4),
  ),
  // 7: Gnat Cloud intro — fliers plus walkers that keep chewing
  merge(
    wave([
      [0.4, "gnat", 195], [2.6, "nibbler", 120], [2.9, "nibbler", 270], [5.4, "gnat", 110],
      [7.2, "flea", 280], [8.8, "nibbler", 90], [9.1, "nibbler", 300], [11.2, "gnat", 240],
      [13.4, "flea", 150], [15.2, "nibbler", 180], [17.4, "gnat", 200], [19.2, "flea", 90],
      [21.2, "nibbler", 250], [23.4, "gnat", 140], [25.4, "nibbler", 100], [27.2, "flea", 310],
      [29.2, "nibbler", 220], [31.2, "gnat", 180], [33.2, "gnat", 90], [35.2, "nibbler", 260],
    ]),
    dartLine(6.4, 170, 5),
    dartLine(14.2, 230, 5),
    dartLine(22.4, 150, 5),
    dartLine(30.4, 210, 5),
  ),
  // 8: Shield Beetle intro
  merge(
    wave([
      [0.6, "shield", 195], [6, "shield", 120], [10, "nibbler", 270], [14, "gnat", 180],
      [18, "shield", 250], [22, "flea", 150], [26, "dart", 210], [30, "nibbler", 100],
      [34, "gnat", 280], [38, "shield", 160], [42, "dart", 200],
    ]),
    dartLine(8, 170, 4),
    dartLine(28, 220, 4),
  ),
  // 9: Hauler Ant intro, denser lawn close
  merge(
    wave([
      [0.5, "hauler", 195], [8, "hauler", 110], [14, "shield", 270], [20, "gnat", 200],
      [26, "flea", 90], [32, "nibbler", 300], [38, "hauler", 160], [44, "shield", 240],
    ]),
    dartLine(4, 150, 5),
    dartLine(24, 210, 5),
    dartLine(40, 180, 4),
  ),
  // 10: Queen Crumb boss
  merge(
    wave([
      [0.8, "queen", 195], [18, "nibbler", 280], [28, "shield", 150], [40, "gnat", 240],
      [52, "hauler", 120], [64, "flea", 260], [76, "shield", 200],
    ]),
    dartLine(8, 130, 5),
    dartLine(22, 220, 5),
    dartLine(36, 160, 5),
    dartLine(50, 250, 5),
    dartLine(68, 190, 5),
  ),
  // 11–20 Creek
  // 11: breather — Spit Bug intro
  wave([
    [0.6, "spit", 195], [6, "nibbler", 110], [6.5, "nibbler", 280], [12, "dart", 180], [12.5, "dart", 200],
    [20, "spit", 140], [28, "nibbler", 200], [36, "spit", 250], [44, "dart", 160],
  ]),
  // 12: Stink Marcher
  wave([
    [0.5, "stink", 195], [5, "nibbler", 100], [5.5, "nibbler", 290], [12, "stink", 160],
    [18, "flea", 220], [24, "dart", 180], [24.5, "dart", 200], [32, "spit", 140],
    [40, "stink", 250], [48, "nibbler", 120], [52, "dart", 270],
  ]),
  // 13: Dive Hornet
  wave([
    [0.5, "hornet", 195], [5, "hornet", 120], [12, "nibbler", 260], [18, "gnat", 180],
    [24, "hornet", 250], [30, "spit", 140], [36, "stink", 220], [42, "hornet", 100],
    [48, "dart", 200], [48.5, "dart", 230], [54, "gnat", 160],
  ]),
  // 14: Stag Rammer
  merge(
    wave([
      [0.6, "rammer", 195], [8, "stink", 110], [16, "rammer", 160], [24, "hornet", 220],
      [32, "spit", 280], [40, "stink", 140], [48, "rammer", 250], [56, "hornet", 180],
    ]),
    dartLine(12, 240, 4),
    dartLine(36, 170, 4),
  ),
  // 15: Battering Twins elite
  merge(
    wave([
      [0.8, "twins", 195], [10, "nibbler", 90], [10.5, "nibbler", 300], [20, "spit", 150],
      [30, "hornet", 240], [40, "rammer", 180], [50, "stink", 120], [58, "hornet", 260],
    ]),
    dartLine(16, 200, 4),
  ),
  // 16: breather — Sipper intro
  wave([
    [0.5, "sipper", 195], [6, "sipper", 120], [14, "shield", 260], [22, "nibbler", 180],
    [30, "sipper", 250], [38, "stink", 140], [46, "gnat", 220], [54, "sipper", 100],
  ]),
  // 17: Pop Beetle
  wave([
    [0.5, "pop", 195], [4, "pop", 120], [10, "dart", 250], [16, "pop", 180],
    [22, "nibbler", 100], [22.5, "nibbler", 290], [28, "hornet", 220], [34, "pop", 150],
    [40, "sipper", 260], [46, "pop", 200], [52, "dart", 140], [58, "stink", 280],
  ]),
  // 18: Tunneler
  wave([
    [0.6, "tunneler", 195], [8, "tunneler", 120], [16, "flea", 260], [24, "tunneler", 180],
    [32, "spit", 140], [40, "sipper", 250], [48, "tunneler", 100], [56, "pop", 220],
    [64, "hornet", 160], [70, "tunneler", 280],
  ]),
  // 19: Pack Spider
  wave([
    [0.5, "pack", 195], [8, "pack", 140], [16, "tunneler", 250], [24, "hornet", 180],
    [32, "pop", 120], [40, "stink", 280], [48, "pack", 160], [56, "sipper", 240],
    [64, "tunneler", 100], [70, "hornet", 300],
  ]),
  // 20: Old Pinch boss
  merge(
    wave([
      [0.8, "pinch", 195], [20, "tunneler", 250], [36, "pack", 150], [52, "hornet", 220],
      [68, "rammer", 180], [84, "sipper", 120], [100, "pop", 280], [110, "stink", 200],
    ]),
    dartLine(10, 130, 5),
    dartLine(28, 220, 5),
    dartLine(48, 160, 5),
    dartLine(72, 250, 5),
    dartLine(96, 190, 5),
  ),
  // 21–30 Orchard
  // 21: breather — Long Jumper intro
  wave([
    [0.6, "jumper", 195], [8, "nibbler", 110], [8.5, "nibbler", 280], [18, "jumper", 150],
    [28, "flea", 240], [38, "dart", 180], [48, "nibbler", 200], [58, "jumper", 120],
  ]),
  // 22: Termite Gnawer
  wave([
    [0.5, "termite", 195], [8, "termite", 120], [16, "shield", 260], [24, "termite", 180],
    [32, "spit", 140], [40, "nibbler", 300], [48, "termite", 100], [56, "jumper", 240],
    [64, "dart", 160], [64.4, "dart", 190], [70, "shield", 280],
  ]),
  // 23: Moth Duster
  wave([
    [0.5, "moth", 195], [6, "moth", 120], [14, "gnat", 250], [22, "moth", 180],
    [30, "hornet", 140], [38, "jumper", 220], [46, "termite", 100], [54, "moth", 280],
    [62, "gnat", 160], [70, "sipper", 240],
  ]),
  // 24: Net Caster
  wave([
    [0.5, "netter", 195], [8, "netter", 140], [16, "sipper", 250], [24, "moth", 180],
    [32, "termite", 120], [40, "pack", 280], [48, "netter", 160], [56, "jumper", 240],
    [64, "hornet", 100], [72, "moth", 300],
  ]),
  // 25: Hundred Boots elite
  merge(
    wave([
      [0.8, "boots", 195], [16, "jumper", 260], [28, "moth", 180], [40, "termite", 120],
      [52, "netter", 240], [64, "pack", 160],
    ]),
    dartLine(8, 110, 5),
    dartLine(24, 220, 5),
    dartLine(48, 170, 5),
  ),
  // 26: breather — Chirp Caller intro
  wave([
    [0.5, "chirp", 195], [5, "nibbler", 100], [5.5, "nibbler", 290], [12, "dart", 160],
    [12.5, "dart", 180], [13, "dart", 200], [22, "chirp", 140], [34, "rammer", 250],
    [46, "nibbler", 180], [58, "chirp", 220],
  ]),
  // 27: Cicada Sleeper
  wave([
    [0.5, "cicada", 120], [0.5, "cicada", 260], [12, "cicada", 195], [22, "termite", 150],
    [32, "moth", 240], [42, "pack", 180], [52, "cicada", 100], [62, "chirp", 280],
    [72, "jumper", 160], [80, "termite", 240],
  ]),
  // 28: Nest Roach
  wave([
    [0.5, "roach", 195], [8, "roach", 140], [18, "netter", 250], [28, "chirp", 180],
    [38, "jumper", 120], [48, "hornet", 280], [58, "roach", 160], [68, "cicada", 240],
    [78, "moth", 100], [86, "pack", 300],
  ]),
  // 29: Airlift Dragonfly (no recycled elite)
  wave([
    [0.5, "airlift", 195], [6, "airlift", 120], [14, "airlift", 260], [24, "cicada", 140],
    [34, "termite", 240], [44, "roach", 180], [54, "airlift", 100], [64, "chirp", 280],
    [74, "moth", 160], [84, "jumper", 220], [92, "pack", 300],
  ]),
  // 30: Granny Longlegs boss
  merge(
    wave([
      [0.8, "granny", 195], [20, "airlift", 250], [40, "roach", 150], [60, "moth", 220],
      [80, "chirp", 180], [100, "jumper", 280], [120, "cicada", 120], [140, "termite", 240],
    ]),
    dartLine(10, 110, 5),
    dartLine(32, 210, 5),
    dartLine(56, 160, 5),
    dartLine(88, 250, 5),
    dartLine(118, 190, 5),
  ),
  // 31–40 Quarry Road
  // 31: breather — Rhino Plow intro
  wave([
    [0.6, "rhino", 195], [8, "nibbler", 110], [8.5, "nibbler", 280], [18, "rhino", 140],
    [28, "dart", 220], [28.5, "dart", 240], [40, "shield", 180], [52, "nibbler", 200],
    [64, "rhino", 260], [74, "dart", 120],
  ]),
  // 32: Slime Slug
  wave([
    [0.5, "slime", 195], [8, "slime", 120], [18, "nibbler", 260], [18.5, "nibbler", 160],
    [28, "dart", 200], [38, "slime", 250], [48, "spit", 140], [58, "rhino", 180],
    [68, "slime", 100], [78, "dart", 280], [86, "nibbler", 220],
  ]),
  // 33: Nurse Ant
  wave([
    [0.5, "nurse", 195], [5, "nibbler", 100], [5.5, "nibbler", 290], [14, "nurse", 150],
    [24, "rammer", 240], [34, "dart", 180], [44, "nurse", 220], [54, "hornet", 120],
    [64, "slime", 260], [74, "nurse", 160], [84, "rhino", 300],
  ]),
  // 34: Shard Mantis
  wave([
    [0.5, "shard", 195], [8, "shard", 120], [18, "slime", 250], [28, "nurse", 180],
    [38, "rhino", 140], [48, "hornet", 280], [58, "dart", 200], [68, "shard", 100],
    [78, "slime", 240], [88, "nurse", 160], [96, "rammer", 280],
  ]),
  // 35: Hive Balloon elite
  merge(
    wave([
      [0.8, "hive", 195], [16, "hornet", 260], [32, "nurse", 160], [48, "rhino", 220],
      [64, "shard", 140], [80, "slime", 280], [96, "hornet", 120],
    ]),
    dartLine(8, 110, 5),
    dartLine(40, 200, 5),
    dartLine(72, 170, 5),
  ),
  // 36: breather — Split Worm intro
  wave([
    [0.5, "worm", 195], [8, "worm", 120], [18, "nibbler", 260], [28, "slime", 180],
    [38, "dart", 140], [38.5, "dart", 160], [50, "worm", 250], [62, "nibbler", 200],
    [74, "slime", 100], [84, "worm", 280],
  ]),
  // 37: Phase Moth
  wave([
    [0.5, "phase", 195], [6, "phase", 120], [16, "moth", 250], [26, "phase", 180],
    [36, "gnat", 140], [46, "nurse", 280], [56, "worm", 200], [66, "phase", 100],
    [76, "hornet", 240], [86, "slime", 160], [96, "moth", 300],
  ]),
  // 38: Crystal Back
  wave([
    [0.5, "crystal", 195], [10, "crystal", 140], [22, "shard", 250], [34, "phase", 180],
    [46, "rhino", 120], [58, "worm", 280], [70, "crystal", 160], [82, "nurse", 240],
    [92, "shard", 100], [100, "phase", 300],
  ]),
  // 39: Pouncer
  wave([
    [0.5, "pouncer", 195], [6, "pouncer", 120], [16, "crystal", 250], [28, "pouncer", 180],
    [40, "phase", 140], [52, "nurse", 280], [64, "hornet", 200], [76, "pouncer", 100],
    [86, "worm", 240], [96, "crystal", 160], [104, "shard", 300],
  ]),
  // 40: Rumblegut boss
  merge(
    wave([
      [0.8, "rumble", 195], [24, "tunneler", 250], [44, "pouncer", 150], [64, "crystal", 220],
      [84, "worm", 180], [104, "phase", 280], [124, "shard", 120], [140, "nurse", 240],
    ]),
    dartLine(10, 110, 5),
    dartLine(36, 210, 5),
    dartLine(60, 160, 5),
    dartLine(92, 250, 5),
    dartLine(120, 190, 5),
  ),
  // 41–50 The Crater
  // 41: breather — Magnet Scarab intro
  wave([
    [0.5, "magnet", 195], [8, "nibbler", 110], [8.5, "nibbler", 280], [18, "magnet", 140],
    [28, "dart", 200], [28.5, "dart", 220], [40, "crystal", 180], [52, "hornet", 250],
    [64, "magnet", 160], [76, "nibbler", 240], [88, "dart", 120],
  ]),
  // 42: Glow variants + Spore
  merge(
    wave([
      [0.5, "spore", 195], [10, "magnet", 250], [22, "glowShield", 140], [34, "nurse", 280],
      [46, "phase", 180], [58, "spore", 120], [70, "magnet", 260], [82, "glowShield", 200],
      [94, "nurse", 100],
    ]),
    dartLine(4, 130, 5, "glowDart"),
    dartLine(40, 200, 4, "glowDart"),
  ),
  // 43: Spore pressure
  merge(
    wave([
      [0.5, "spore", 195], [6, "spore", 120], [16, "magnet", 260], [26, "glowHornet", 180],
      [38, "worm", 250], [50, "spore", 200], [62, "magnet", 140], [74, "glowHornet", 280],
      [86, "phase", 160], [96, "spore", 240],
    ]),
    dartLine(32, 150, 4, "glowDart"),
    dartLine(70, 210, 4, "glowDart"),
  ),
  // 44: Glow armor mix
  wave([
    [0.5, "glowShield", 195], [8, "glowRammer", 140], [18, "magnet", 250], [28, "spore", 180],
    [38, "crystal", 120], [48, "glowHornet", 280], [58, "phase", 200], [68, "glowShield", 100],
    [78, "glowRammer", 240], [88, "magnet", 160], [98, "spore", 300], [108, "worm", 180],
  ]),
  // 45: Prism Beetle elite
  merge(
    wave([
      [0.8, "prism", 195], [18, "magnet", 260], [34, "spore", 160], [50, "glowRammer", 220],
      [66, "glowHornet", 140], [82, "glowShield", 280], [98, "crystal", 180],
    ]),
    dartLine(8, 110, 5, "glowDart"),
    dartLine(40, 200, 5, "glowDart"),
    dartLine(72, 170, 4, "glowDart"),
  ),
  // 46: breather after Prism
  wave([
    [0.5, "glowHornet", 195], [6, "glowHornet", 120], [16, "magnet", 250], [28, "spore", 180],
    [40, "glowShield", 140], [52, "crystal", 280], [64, "phase", 200], [76, "glowHornet", 100],
    [88, "magnet", 240], [100, "spore", 160],
  ]),
  // 47: escalate without early recycled Prism
  merge(
    wave([
      [0.5, "glowRammer", 195], [10, "magnet", 250], [22, "spore", 180], [34, "glowHornet", 280],
      [46, "nurse", 200], [58, "glowShield", 140], [70, "crystal", 260], [82, "glowRammer", 120],
      [94, "phase", 220], [106, "spore", 100],
    ]),
    dartLine(6, 130, 4, "glowDart"),
    dartLine(50, 200, 4, "glowDart"),
  ),
  // 48: dual spore open
  wave([
    [0.5, "spore", 120], [0.5, "spore", 260], [10, "magnet", 195], [20, "glowShield", 150],
    [32, "glowRammer", 240], [44, "crystal", 180], [56, "glowHornet", 100], [68, "phase", 300],
    [80, "worm", 200], [92, "spore", 140], [104, "magnet", 260], [116, "glowShield", 180],
  ]),
  // 49: pre-boss full mix (one Prism late)
  merge(
    wave([
      [0.5, "magnet", 250], [8, "spore", 120], [18, "glowRammer", 200], [28, "glowHornet", 280],
      [40, "glowShield", 220], [52, "pouncer", 180], [64, "prism", 160], [78, "crystal", 240],
      [90, "phase", 100], [102, "spore", 300], [114, "glowRammer", 150],
    ]),
    dartLine(12, 140, 5, "glowDart"),
    dartLine(56, 200, 4, "glowDart"),
  ),
  // 50: Lantern Moth boss
  merge(
    wave([
      [0.8, "lantern", 195], [18, "glowHornet", 100], [28, "glowHornet", 280], [44, "magnet", 150],
      [60, "spore", 240], [90, "glowRammer", 200], [110, "prism", 180], [130, "glowShield", 260],
      [150, "phase", 120], [170, "crystal", 300],
    ]),
    dartLine(36, 130, 5, "glowDart"),
    dartLine(76, 210, 5, "glowDart"),
    dartLine(120, 170, 5, "glowDart"),
    dartLine(160, 240, 4, "glowDart"),
  ),
].map((plan, index) => withPressure(plan, index + 1));

/** Campaign waves past this one get the late ramp. */
export const LATE_AFTER = 15;
export const LATE = {
  /** Spawn times shrink by this much at the first late wave, then a bit more each wave. */
  squeeze: 0.8,
  squeezePerWave: 0.006,
  squeezeFloor: 0.68,
  /** Swarm and Ironbacks start heavier and grow slower, so waves 16-30 bite and 34-39 stop being a wall. */
  swarm: 20,
  swarmPerWave: 0.6,
  ironbacks: 7,
  ironbacksPerWave: 0.9,
  ironbackHp: 2,
  ironbackHpPerWave: 0.05,
  ironbackHpCap: 0.8,
  ironbackCap: 22,
  /** At most one Ironback per this many seconds of wave. */
  ironbackSpacing: 1.2,
  /** The Thunder Lance unlocks at wave 41; waves past it need thicker skins to stay a fight. */
  lanceAfter: 41,
  lanceHpPerWave: 0.22,
  lanceIronbackHpPerWave: 0.3,
  /** The campaign's Ironback cap also grows past wave 41, since the Lance melts single targets. Spring Rematch keeps the base cap. */
  lanceIronbacksPerWave: 1,
  /** Share of the Ironbacks that come along on a boss wave. */
  bossIronbacks: 0.4,
  hpPerWave: 0.02,
  /** With the early ramp's 0.5 on top, late waves top out where they did before the early ramp grew. */
  hpCap: 0.32,
  speed: 0.06,
  speedPerWave: 0.006,
  speedCap: 0.25,
  chewPerWave: 0.04,
  chewCap: 1,
};

/**
 * Waves 34-41 come before the Lance and were a wall for anyone not aiming hard; wave 48 opens on two
 * Spore Puffers. Their swarm and Ironbacks shrink by these shares so the climb stays smooth. Wave 29 grows instead:
 * with the Repair Bench and Lookout Bell built in, the Credits they cost buy enough to make it a walkover.
 */
export const LATE_EASE: Record<number, number> = { 29: 1.1, 34: 0.92, 35: 0.9, 36: 0.85, 37: 0.78, 38: 0.88, 39: 0.88, 41: 0.92, 48: 0.8 };
/** The same for Spring Rematch, by the campaign wave it remixes: Phase Moths (87) and the Prism Beetle elite (95). */
export const REMATCH_EASE: Record<number, number> = { 37: 0.8, 45: 0.75 };

/** From wave 8 a few Ironbacks join before the late ramp, so leaning on the yard stops working early. */
export const EARLY_IRONBACKS = { from: 8, every: 2 };

/** What the campaign spawns. Spring Rematch keeps remixing `WAVES`. */
export const CAMPAIGN_WAVES: Spawn[][] = WAVES.map((plan, index) =>
  withFinalSwarm(withLateRamp(withEarlyIronbacks(plan, index + 1), index + 1), index + 1, finalSwarmSize(index + 1)),
);

function withEarlyIronbacks(plan: Spawn[], waveNumber: number): Spawn[] {
  if (waveNumber < EARLY_IRONBACKS.from || waveNumber > LATE_AFTER) return plan;
  const count = 1 + Math.floor((waveNumber - EARLY_IRONBACKS.from) / EARLY_IRONBACKS.every);
  const lastAt = plan.reduce((max, spawn) => Math.max(max, spawn.at), 0);
  const ironbacks: Spawn[] = Array.from({ length: count }, (_, i) => ({
    at: Number((6 + ((i + 0.5) / count) * (lastAt - 10)).toFixed(2)),
    kind: "nibbler",
    x: [120, 270, 195, 90, 300][(i + waveNumber) % 5],
    bonus: true,
    ironback: true,
  }));
  return merge(plan, ironbacks);
}

/** Breathers (11, 16, 21...) and boss waves, by their 1-50 chapter wave. */
export function lightWave(waveNumber: number): boolean {
  const chapter = ((waveNumber - 1) % MAX_WAVE) + 1;
  return chapter % 10 === 0 || (chapter > 10 && chapter % 5 === 1);
}

/** Count stays 1× through wave 36, then climbs to 2× at wave 41 and holds through wave 50. Health doubles only from wave 41. Summer and later keep today's closing rush. */
export function swarmIntensity(waveNumber: number): number {
  if (waveNumber <= FINAL_SWARM.rampFrom || waveNumber > MAX_WAVE) return 1;
  if (waveNumber >= FINAL_SWARM.rampTo) return FINAL_SWARM.peak;
  const span = FINAL_SWARM.rampTo - FINAL_SWARM.rampFrom;
  return 1 + ((waveNumber - FINAL_SWARM.rampFrom) / span) * (FINAL_SWARM.peak - 1);
}

/** How many bugs close this wave. */
export function finalSwarmSize(waveNumber: number): number {
  const full =
    waveNumber > MAX_WAVE
      ? Math.min(FINAL_SWARM.rematchCap, FINAL_SWARM.rematchBase + (waveNumber - MAX_WAVE) * FINAL_SWARM.rematchPerWave)
      : Math.min(FINAL_SWARM.cap, FINAL_SWARM.base + waveNumber * FINAL_SWARM.perWave);
  const sized = full * (lightWave(waveNumber) ? FINAL_SWARM.light : 1) * swarmIntensity(waveNumber);
  return Math.round(sized);
}

/** The closing rush: the wave's own light bugs, plus quick fodder, all arriving within a few seconds. */
export function withFinalSwarm(plan: Spawn[], waveNumber: number, size: number): Spawn[] {
  if (size <= 0) return plan;
  const lastAt = plan.reduce((max, spawn) => Math.max(max, spawn.at), 0);
  const own = [...new Set(plan.filter((spawn) => !spawn.ironback && BUGS[spawn.kind].hp <= 30 && !BUGS[spawn.kind].queenCredits).map((spawn) => spawn.kind))];
  const quick: BugKind = waveNumber >= 42 ? "glowDart" : "dart";
  const kinds: BugKind[] = waveNumber <= 2 ? ["nibbler"] : [...own.filter((kind) => kind !== "egg"), quick, quick];
  const start = lastAt + FINAL_SWARM.gap;
  const xs = [80, 310, 140, 250, 195, 110, 280, 60, 330, 170, 220];
  const intensity = swarmIntensity(waveNumber);
  const rush: Spawn[] = Array.from({ length: size }, (_, i) => ({
    at: Number((start + (i / size) * FINAL_SWARM.spread).toFixed(2)),
    // Through wave 36, and after Spring, the old stride stays. From wave 37 to 50 that stride
    // often landed on one kind (wave 41 was all slow nibblers), so the rush cycles instead.
    kind: kinds[(waveNumber > FINAL_SWARM.rampFrom && waveNumber <= MAX_WAVE ? i : i * 5 + waveNumber) % kinds.length],
    x: xs[(i + waveNumber) % xs.length] + ((i * 13) % 17) - 8,
    bonus: true,
    swarm: true,
    // From wave 41 the rush also has thicker skins, or the front line deletes it before it arrives.
    ...(waveNumber >= FINAL_SWARM.rampTo && intensity > 1 ? { hpScale: intensity } : {}),
  }));
  return merge(plan, rush);
}

/** When the closing rush starts, or Infinity if this plan has none. */
export function swarmStart(plan: Spawn[]): number {
  return plan.find((spawn) => spawn.swarm)?.at ?? Infinity;
}

function wave(rows: [number, BugKind, number][]): Spawn[] {
  return rows.map(([at, kind, x]) => ({ at, kind, x }));
}

export function merge(...parts: Spawn[][]): Spawn[] {
  return parts.flat().sort((a, b) => a.at - b.at || a.x - b.x);
}

/* ---------- swarm patterns (Summer) ---------- */

/** Two columns up the far edges at once, so a yard built down the middle leaks at both sides. */
export function pincer(at: number, kind: BugKind, count = 6): Spawn[] {
  return Array.from({ length: count }, (_, i) => ({ at: Number((at + Math.floor(i / 2) * 0.35).toFixed(2)), kind, x: i % 2 === 0 ? 48 : 342 }));
}

/** An armored lead with soft bugs in single file behind it: piercing shots clear the line. */
export function shieldColumn(at: number, x: number, lead: BugKind, follower: BugKind, count = 8): Spawn[] {
  return [{ at, kind: lead, x }, ...Array.from({ length: count }, (_, i) => ({ at: Number((at + 0.6 + i * 0.32).toFixed(2)), kind: follower, x }))];
}

/** Pulses of bugs across the whole lane a few seconds apart, so splash and burst weapons get their turn. */
export function tide(at: number, kinds: BugKind[], pulses = 3, size = 8, gap = 6): Spawn[] {
  const spawns: Spawn[] = [];
  for (let p = 0; p < pulses; p++) {
    for (let i = 0; i < size; i++) {
      spawns.push({ at: Number((at + p * gap + i * 0.08).toFixed(2)), kind: kinds[(i + p) % kinds.length], x: 60 + Math.round((i / Math.max(1, size - 1)) * 270) });
    }
  }
  return spawns;
}

/** A tight run of fast bugs down one lane, testing one fence stretch. */
export function stampede(at: number, x: number, kind: BugKind, count = 14): Spawn[] {
  return Array.from({ length: count }, (_, i) => ({ at: Number((at + i * 0.14).toFixed(2)), kind, x: x + ((i % 3) - 1) * 10 }));
}

function dartLine(at: number, x: number, count = 5, kind: BugKind = "dart"): Spawn[] {
  return Array.from({ length: count }, (_, i) => ({
    at: at + i * 0.28,
    kind,
    x: x + (i % 2 === 0 ? -6 : 6),
  }));
}

/** Squeezes the plan and adds a loot-free swarm plus Ironbacks. Spring Rematch passes its own depth. */
export function withLateRamp(plan: Spawn[], waveNumber: number, depth = waveNumber - LATE_AFTER, easeOverride?: number): Spawn[] {
  if (depth <= 0) return plan;

  const squeeze = Math.max(LATE.squeezeFloor, LATE.squeeze - depth * LATE.squeezePerWave);
  const base = plan.map((spawn) => ({ ...spawn, at: Number((spawn.at * squeeze).toFixed(2)) }));
  const lastAt = base.reduce((max, spawn) => Math.max(max, spawn.at), 0);
  const xs = [90, 270, 150, 330, 60, 210, 120, 300, 180, 240];

  // Breathers and boss waves get a thinner swarm; Ironbacks keep coming.
  const light = lightWave(waveNumber);
  const ease = easeOverride ?? (waveNumber <= MAX_WAVE ? LATE_EASE[waveNumber] : REMATCH_EASE[((waveNumber - 1) % MAX_WAVE) + 1]) ?? 1;
  const swarmSize = Math.round((LATE.swarm + depth * LATE.swarmPerWave) * (light ? 0.6 : 1) * ease);
  const pool = plan.filter((spawn) => !BUGS[spawn.kind].boss && !BUGS[spawn.kind].queenCredits);
  const packs = Math.ceil(swarmSize / 5);
  const swarm: Spawn[] = Array.from({ length: swarmSize }, (_, i) => {
    const pack = Math.floor(i / 5);
    return {
      at: Number((5 + (pack / packs) * (lastAt - 7) + (i % 5) * 0.22).toFixed(2)),
      kind: pool[(i * 7 + waveNumber) % pool.length].kind,
      x: xs[(i + waveNumber) % xs.length],
      bonus: true,
    };
  });

  const armored: BugKind[] = ["nibbler"];
  if (waveNumber >= 21) armored.push("hauler");
  if (waveNumber >= 26) armored.push("hornet");
  const bossShare = waveNumber % 10 === 0 && waveNumber % MAX_WAVE !== 0 ? LATE.bossIronbacks : 1;
  const lanceWaves = waveNumber > MAX_WAVE ? 0 : Math.max(0, waveNumber - LATE.lanceAfter);
  const cap = LATE.ironbackCap + lanceWaves * LATE.lanceIronbacksPerWave;
  // Short waves (Spring Rematch's remix of wave 1) would pack every Ironback into a few seconds.
  const count = Math.round(Math.min(cap, lastAt / LATE.ironbackSpacing, LATE.ironbacks + depth * LATE.ironbacksPerWave) * bossShare * ease);
  const ironbacks: Spawn[] = Array.from({ length: count }, (_, i) => ({
    at: Number((3 + (Math.floor(i / 2) / Math.ceil(count / 2)) * lastAt * 0.85 + (i % 2) * 0.6).toFixed(2)),
    kind: armored[i % armored.length],
    x: xs[(i * 3 + waveNumber) % xs.length],
    bonus: true,
    ironback: true,
  }));

  return merge(base, swarm, ironbacks);
}

/** Extra staggered fodder so mid/late waves approach design concurrent targets. Breathers stay light. */
function withPressure(plan: Spawn[], waveNumber: number): Spawn[] {
  const breathers = new Set([11, 16, 21, 26, 31, 36, 41, 46]);
  if (waveNumber <= 4 || breathers.has(waveNumber)) return plan;

  let packSize = 2;
  let every = 12;
  let fodder: BugKind[] = ["nibbler", "dart"];
  if (waveNumber >= 42) {
    packSize = 5;
    every = 9;
    fodder = ["glowDart", "nibbler", "spore", "dart"];
  } else if (waveNumber >= 32) {
    packSize = 4;
    every = 10;
    fodder = ["nibbler", "dart", "hornet", "slime"];
  } else if (waveNumber >= 22) {
    packSize = 4;
    every = 10;
    fodder = ["nibbler", "dart", "flea", "pill"];
  } else if (waveNumber >= 12) {
    packSize = 4;
    every = 10;
    fodder = ["nibbler", "dart", "pill", "flea"];
  } else if (waveNumber >= 8) {
    packSize = 4;
    every = 7;
    fodder = ["nibbler", "dart", "pill", "flea"];
  } else if (waveNumber >= 5) {
    // Wave 6 is the fence check: a plank rebuild alone has to hold it.
    packSize = 2;
    every = 10;
    fodder = ["nibbler", "dart"];
  }

  // Boss waves already carry dart lines; lighter pressure only.
  if ([10, 20, 30, 40, 50].includes(waveNumber)) {
    packSize = Math.max(2, packSize - 1);
    every += 4;
  }

  const lastAt = plan.reduce((max, spawn) => Math.max(max, spawn.at), 0);
  const extra: Spawn[] = [];
  const xs = [90, 150, 210, 270, 120, 240, 180];
  for (let t = every; t < lastAt - 2; t += every) {
    for (let i = 0; i < packSize; i++) {
      extra.push({
        at: Number((t + i * 0.22).toFixed(2)),
        kind: fodder[i % fodder.length],
        x: xs[(i + Math.floor(t)) % xs.length],
      });
    }
  }
  return merge(plan, extra);
}

export const GUNS: Record<
  GunId,
  { name: string; unlockWave: number; price: number; damage: number; interval: number; spread?: number; pierce?: boolean; slow?: boolean; splash?: boolean; chain?: boolean; burn?: boolean; seek?: boolean }
> = {
  pellet: { name: "Pellet Popper", unlockWave: 1, price: 0, damage: 8, interval: 0.32 },
  salt: { name: "Salt Scatter", unlockWave: 5, price: 2400, damage: 5, interval: 0.38, spread: 0.28 },
  nailGun: { name: "Nail Driver", unlockWave: 7, price: 3600, damage: 11, interval: 0.42, pierce: true },
  soaker: { name: "Garden Soaker", unlockWave: 12, price: 6000, damage: 4, interval: 0.12, slow: true },
  spud: { name: "Spud Lobber", unlockWave: 16, price: 8400, damage: 18, interval: 0.7, splash: true },
  zap: { name: "Zap Wand", unlockWave: 22, price: 12000, damage: 10, interval: 0.36, chain: true },
  torch: { name: "Weed Torch", unlockWave: 27, price: 16500, damage: 7, interval: 0.2, burn: true, spread: 0.22 },
  firework: { name: "Firework Rack", unlockWave: 33, price: 22500, damage: 42, interval: 0.72, splash: true, seek: true },
  lance: { name: "Glow Lance", unlockWave: 41, price: 36000, damage: 6, interval: 0.08 },
  hail: { name: "Hail Cannon", unlockWave: 61, price: 48000, damage: 10, interval: 0.46, spread: 0.3, slow: true },
  drone: { name: "Drone Controller", unlockWave: 151, price: 500000, damage: 18, interval: 0.22, pierce: true, seek: true },
};

/** Every gun levels on its own, up to this. */
export const MAX_GUN_LEVEL = 12;
/** A newly bought gun starts at this share of the best level among the guns already owned, rounded up. */
export const NEW_GUN_LEVEL_SHARE = 0.5;

/** Each extra copy of a defense costs this much more of the base price than the one before. */
export const COPY_PRICE_STEP = 0.5;
/** Burner Vents climb faster: each one burns a whole column of the lawn. */
export const BURNER_COPY_STEP = 1;
/** Copies sold at the gentle step above: what the yard used to hold of each (plus the Homestead's free Watchtower). Pieces not listed had one. */
export const LINEAR_COPIES: Record<string, number> = { nail: 8, zapPole: 3, sprinkler: 3, burnerVent: 3, tower: 2, floodLight: 2 };
/** The first copy past those costs this many times its stepped price, and each one after `COPY_PRICE_GROWTH` times more again. */
export const COPY_PAST_CAP_JUMP = 4;
export const COPY_PRICE_GROWTH = 1.6;

export const PRICES = {
  fence: 900,
  fence2: 2250,
  fence3: 3900,
  glue: 1200,
  spikes: 1050,
  tallNet: 1350,
  snap: 1950,
  popPots: 3000,
  thumper: 3600,
  sprinkler: 2550,
  zapPole: 3900,
  lobPot: 4950,
  deepFoot: 2700,
  yardLamp: 2250,
  scarecrow: 2400,
  beeBox: 5400,
  repairBench: 6000,
  lookoutBell: 4350,
  burnerVent: 7200,
  saltRing: 6600,
  /** One per house mount: a second lights the other half of the lane. */
  floodLight: 1500,
  /** Each Watchtower past the one the Walled Homestead brings. */
  tower: 12000,
  nail: 1650,
  plank: 2250,
  stone: 4800,
  steel: 9600,
  glowglass: 18600,
  bugBomb: 1200,
  patchKit: 1050,
  picnicDecoy: 900,
  gunLevel: (level: number) => Math.round(Math.round(200 * Math.pow(1.15, level - 1)) * 1.5) * 2,
  cabin: 3600,
  cottage: 7500,
  farmhouse: 14400,
  brick: 24000,
  homestead: 37500,
  stronghold: 57000,
  fortress: 84000,
  villa: 300000,
  /** Buyable from Autumn leftover, and still leaves enough after the Drone for Nail Tier IV on wave 162. */
  lodge: 760000,
  fenceRepair: 105,
  pieceRepair: 68,
  houseRepair: 165,
};

export function gunStats(gun: GunId, level: number): { damage: number; interval: number } {
  const base = GUNS[gun];
  return {
    damage: base.damage * (1 + 0.08 * (level - 1)),
    interval: Math.max(0.1, base.interval - (level - 1) * 0.01),
  };
}

export function fenceMaxFor(material: FenceMaterial, base: number): number {
  if (material === "plank") return Math.round(base * 1.9);
  if (material === "stone") return Math.round(base * 2.4);
  if (material === "steel") return Math.round(base * 3.0);
  if (material === "glowglass") return Math.round(base * 3.6);
  return base;
}
