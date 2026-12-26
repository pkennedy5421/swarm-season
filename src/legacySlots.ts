/**
 * Where the slots of saves before the yard grid (v15 and older) stood on the phone yard, with one fence row:
 * x, and either the ground line measured from the line just clear of the outer fence (`near`) or the home-yard
 * ground (`home`). Only the v16 migration reads this, to move each piece to the nearest grid cell.
 */
export const LEGACY_SLOTS: Record<string, { x: number; near?: number; home?: number }> = {
  glue: { x: 195, near: -76 },
  saltRing: { x: 195, near: 6 },
  snap: { x: 120, near: 2 },
  popPots: { x: 82, near: 2 },
  thumper: { x: 272, near: 2 },
  sprinkler: { x: 311, near: 0 },
  burnerVent: { x: 352, near: 0 },
  zapPole: { x: 78, home: 633 },
  lobPot: { x: 344, near: -74 },
  lookoutBell: { x: 40, near: -90 },
  repairBench: { x: 40, near: -144 },
  nail: { x: 351, home: 626 },
  tower: { x: 312, home: 650 },
  scarecrow: { x: 314, home: 712 },
  yardLamp: { x: 78, home: 690 },
  beeBox: { x: 78, home: 731 },
  nail2: { x: 85, near: -146 },
  nail3: { x: 301, near: -146 },
  nail4: { x: 132, near: -146 },
  nail5: { x: 217, near: -146 },
  nail6: { x: 349, near: -146 },
  nail7: { x: 86, near: -48 },
  nail8: { x: 298, near: -72 },
  zapPole2: { x: 175, near: -147 },
  zapPole3: { x: 259, near: -147 },
  sprinkler2: { x: 38, near: -32 },
  sprinkler3: { x: 86, near: -102 },
  burnerVent2: { x: 38, near: 0 },
  burnerVent3: { x: 86, near: -40 },
  open1: { x: 138, near: -76 },
  open2: { x: 176, near: -76 },
  open3: { x: 214, near: -76 },
  open4: { x: 252, near: -76 },
  open5: { x: 168, near: -2 },
  open6: { x: 222, near: -2 },
  open7: { x: 272, near: -4 },
  open8: { x: 311, near: -4 },
  open9: { x: 352, near: -4 },
};

/** The slot each copy stood in by default before the grid, when a save never wrote one down. */
export function legacyDefaultSlot(piece: string, copy: number): string | null {
  const slot = copy === 0 ? piece : `${piece}${copy + 1}`;
  return slot in LEGACY_SLOTS ? slot : null;
}
