import {
  GRID_N, START_GOLD, TEMP_SLOTS, SAVE_KEY, MAX_MYTHICS_PER_RUN,
  TIERS, SYNERGIES, CHARACTERS, WEAPONS_LIST, RELICS_LIST, ITEMS_BY_ID,
  RECIPES, getRotatedCells, evaluateRecipeMatch, findRecipeMaterials
} from './data.js';
import { SpriteEngine } from './sprites.js';

const $ = id => document.getElementById(id);

export const state = {
  phase: 'TITLE',
  paused: false,
  selectedCharId: 'adventurer',
  wave: 1,
  gold: START_GOLD,
export function grantItemToBagOrTemp(itemId, star = 1, evoTier = 0) {
  const pos = findPlacementInBag(itemId, 0);
  if (pos) {
    state.bagItems.push(makeItem(itemId, star, pos.r, pos.c, pos.rot, evoTier));
    return true;
  }
  const activeTemp = getActiveTempSlotCount();
  const emptyT = state.temp.findIndex((x, idx) => idx < activeTemp && !x);
  if (emptyT !== -1) {
    state.temp[emptyT] = makeItem(itemId, star, 0, 0, 0, evoTier);
    return true;
  }
  return false;
}

export function getAllOwnedEntries() {
  const entries = [];
  state.bagItems.forEach(it => entries.push({ kind:'bag', uid:it.uid, key:`bag_${it.uid}`, item:it }));
  state.temp.forEach((it, idx) => {
    if (it) entries.push({ kind:'temp', idx, key:`temp_${idx}`, item:it });
  });
  return entries;
}
};

let hooks = {
  showToast: () => {},
export function makeItem(id, star = 1, r = 0, c = 0, rot = 0, evoTier = 0) {
  recordDiscovery(id, true);
  return { uid: state.nextUid++, id, star, r, c, rot, evoTier };
}
};
export function bindBagShopHooks(h) { hooks = { ...hooks, ...h }; }

export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const getEquippedWeapons = () => state.bagItems.filter(it => ITEMS_BY_ID[it.id]?.type === 'weapon');
export const getOwnedMythicCount = () => {
  const bagM = state.bagItems.filter(it => ITEMS_BY_ID[it.id]?.tier === 'mythic').length;
  const tempM = state.temp.filter(it => it && ITEMS_BY_ID[it.id]?.tier === 'mythic').length;
  return bagM + tempM;
};

export function getActiveTempSlotCount() {
  if (state.wave <= 3) return 2;
  if (state.wave <= 7) return 3;
  return 4;
}

export function grantItemToBagOrTemp(itemId, star = 1) {
  const pos = findPlacementInBag(itemId, 0);
  if (pos) {
    state.bagItems.push(makeItem(itemId, star, pos.r, pos.c, pos.rot));
    return true;
  }
  const activeTemp = getActiveTempSlotCount();
  const emptyT = state.temp.findIndex((x, idx) => idx < activeTemp && !x);
  if (emptyT !== -1) {
    state.temp[emptyT] = makeItem(itemId, star, 0, 0, 0);
    return true;
  }
  return false;
}

export function getShapeBounds(shape, rot = 0) {
  const cells = getRotatedCells(shape, rot);
  const maxR = Math.max(...cells.map(p => p[0]));
  const maxC = Math.max(...cells.map(p => p[1]));
  return { w: maxC + 1, h: maxR + 1, cells };
}

export function recordDiscovery(id, isUsed = false) {
  if (!id || !ITEMS_BY_ID[id]) return;
  if (!state.saveData.archive.discovered.includes(id)) state.saveData.archive.discovered.push(id);
  if (isUsed) {
    if (!state.saveData.archive.usedCounts) state.saveData.archive.usedCounts = {};
    state.saveData.archive.usedCounts[id] = (state.saveData.archive.usedCounts[id] || 0) + 1;
  }
}

export function makeItem(id, star = 1, r = 0, c = 0, rot = 0) {
  recordDiscovery(id, true);
  return { uid: state.nextUid++, id, star, r, c, rot };
}

export function loadSaveData() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (p.archive) {
        state.saveData.archive = {
          bestWave: p.archive.bestWave || 0,
          totalKills: p.archive.totalKills || 0,
          clears: p.archive.clears || 0,
          discovered: Array.isArray(p.archive.discovered) ? p.archive.discovered.filter(id => ITEMS_BY_ID[id]) : [],
          usedCounts: p.archive.usedCounts || {}
        };
      }
      if (p.checkpoint && Array.isArray(p.checkpoint.unlocked)) state.saveData.checkpoint = p.checkpoint;
    }
  } catch (_) {}
}

export function persistSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state.saveData)); } catch (_) {}
}

export function savePrepCheckpoint() {
  state.saveData.checkpoint = {
    charId: state.selectedCharId, wave: state.wave, gold: state.gold,
    rerollCost: state.rerollCost, freeRerolls: state.freeRerolls, kills: state.kills,
    shopPity: state.shopPity, unlockPoints: state.unlockPoints, permDmgBonus: state.permDmgBonus,
    hp: state.player.hp, unlocked: state.unlocked.map(row => [...row]),
    bagItems: state.bagItems.map(it => ({ id:it.id, star:it.star, r:it.r, c:it.c, rot:it.rot || 0, evoTier:it.evoTier || 0 })),
    temp: state.temp.map(it => it ? { id:it.id, star:it.star, rot:it.rot || 0, evoTier:it.evoTier || 0 } : null),
    shop: state.shop.map(s => ({ ...s }))
  };
  persistSave();
}

export function getItemOccupiedCells(it) {
  const def = ITEMS_BY_ID[it.id];
  if (!def) return [];
  const rel = getRotatedCells(def.shape, it.rot || 0);
  return rel.map(([dr, dc]) => [it.r + dr, it.c + dc]);
}

export function getCellOccupant(r, c, ignoreUid = -1) {
  for (const it of state.bagItems) {
    if (it.uid === ignoreUid) continue;
    for (const [or, oc] of getItemOccupiedCells(it)) if (or === r && oc === c) return it;
  }
  return null;
}

export function canPlaceItem(id, r, c, rot = 0, ignoreUid = -1) {
  const def = ITEMS_BY_ID[id];
  if (!def) return false;
  const rel = getRotatedCells(def.shape, rot);
  for (const [dr, dc] of rel) {
    const nr = r + dr, nc = c + dc;
    if (nr < 0 || nr >= GRID_N || nc < 0 || nc >= GRID_N) return false;
    if (!state.unlocked[nr][nc]) return false;
    if (getCellOccupant(nr, nc, ignoreUid)) return false;
  }
  return true;
}

// 스마트 회전/배치: 지정 위치(r, c) 주변 ±2칸까지 슬라이드하며 배치 가능한 좌표를 자동 탐색
export function findSmartNearbySpot(id, r, c, rot = 0, ignoreUid = -1) {
  if (canPlaceItem(id, r, c, rot, ignoreUid)) return { r, c, rot };
  const offsets = [
    [0, -1], [0, 1], [-1, 0], [1, 0],
    [-1, -1], [-1, 1], [1, -1], [1, 1],
    [0, -2], [0, 2], [-2, 0], [2, 0]
  ];
  for (const [dr, dc] of offsets) {
    if (canPlaceItem(id, r + dr, c + dc, rot, ignoreUid)) {
      return { r: r + dr, c: c + dc, rot };
    }
  }
  return null;
}

// 대기칸->가방 등 이동 시 빈틈 모양에 맞춰 자동으로 90도 회전까지 시도하는 유도리 배치
export function findSmartNearbySpotAnyRot(id, r, c, prefRot = 0, ignoreUid = -1) {
  const def = ITEMS_BY_ID[id];
  if (!def) return null;
  const rots = def.shape === '1x1' ? [0] : [prefRot % 4, (prefRot + 1) % 4, (prefRot + 2) % 4, (prefRot + 3) % 4];
  for (const rot of rots) {
    const spot = findSmartNearbySpot(id, r, c, rot, ignoreUid);
    if (spot) return spot;
  }
  return null;
}

export function findPlacementInBag(id, prefRot = 0, ignoreUid = -1) {
// 가방 내 아이템 A와 B의 자리를 서로 맞바꾸거나, 공간 부족 시 B를 빈 대기칸으로 이동
function trySwapBagItems(itemA, itemB, desiredRotA) {
  if (!itemA || !itemB || itemA.uid === itemB.uid) return { ok: false };
  const oldA = { r: itemA.r, c: itemA.c, rot: itemA.rot || 0 };
  const oldB = { r: itemB.r, c: itemB.c, rot: itemB.rot || 0 };

  const others = state.bagItems.filter(x => x.uid !== itemA.uid && x.uid !== itemB.uid);
  const backup = [...state.bagItems];
  state.bagItems = others;

  const spotA = findSmartNearbySpotAnyRot(itemA.id, oldB.r, oldB.c, desiredRotA);
  if (spotA) {
    const placedA = { ...itemA, r: spotA.r, c: spotA.c, rot: spotA.rot };
    state.bagItems = [...others, placedA];
    const spotB = findSmartNearbySpotAnyRot(itemB.id, oldA.r, oldA.c, oldB.rot)
      || findPlacementInBag(itemB.id, oldB.rot);
    if (spotB) {
      itemA.r = spotA.r; itemA.c = spotA.c; itemA.rot = spotA.rot;
      itemB.r = spotB.r; itemB.c = spotB.c; itemB.rot = spotB.rot;
      state.bagItems = [...others, itemA, itemB];
      return { ok: true, pushedToTemp: false };
    }
    // 가방 내 맞교환이 안 되면 비어 있는 대기칸으로 B를 안전하게 이동
    const activeTemp = getActiveTempSlotCount();
    const emptyT = state.temp.findIndex((x, i) => i < activeTemp && !x);
    if (emptyT !== -1) {
      itemA.r = spotA.r; itemA.c = spotA.c; itemA.rot = spotA.rot;
      state.bagItems = [...others, itemA];
      state.temp[emptyT] = makeItem(itemB.id, itemB.star, 0, 0, itemB.rot || 0, itemB.evoTier || 0);
      return { ok: true, pushedToTemp: true, movedName: ITEMS_BY_ID[itemB.id]?.name };
    }
  }
  state.bagItems = backup;
  return { ok: false };
}
  }
  return null;
}

// 가방 내 아이템 A와 B의 자리를 서로 맞바꿀 수 있는지 검사 및 실행
function trySwapBagItems(itemA, itemB, desiredRotA) {
  if (!itemA || !itemB || itemA.uid === itemB.uid) return false;
  const oldA = { r: itemA.r, c: itemA.c, rot: itemA.rot || 0 };
  const oldB = { r: itemB.r, c: itemB.c, rot: itemB.rot || 0 };

  const others = state.bagItems.filter(x => x.uid !== itemA.uid && x.uid !== itemB.uid);
  const backup = [...state.bagItems];
  state.bagItems = others;

  // 1) A를 B의 위치(또는 주변)에 놓고, B를 A의 원래 위치(또는 가방 빈자리)에 배치
  const spotA = findSmartNearbySpot(itemA.id, oldB.r, oldB.c, desiredRotA);
  if (spotA) {
    const placedA = { ...itemA, r: spotA.r, c: spotA.c, rot: spotA.rot };
    state.bagItems = [...others, placedA];
    const spotB = findSmartNearbySpot(itemB.id, oldA.r, oldA.c, oldB.rot)
      || findPlacementInBag(itemB.id, oldB.rot);
    if (spotB) {
      itemA.r = spotA.r; itemA.c = spotA.c; itemA.rot = spotA.rot;
      itemB.r = spotB.r; itemB.c = spotB.c; itemB.rot = spotB.rot;
      state.bagItems = [...others, itemA, itemB];
      return true;
    }
  }
  state.bagItems = backup;
  return false;
}

export function isCellUnlockable(r, c) {
  if (state.unlocked[r][c]) return false;
  return [[r-1,c],[r+1,c],[r,c-1],[r,c+1]].some(([nr,nc]) => nr>=0 && nr<GRID_N && nc>=0 && nc<GRID_N && state.unlocked[nr][nc]);
}

export function getRelicInfluencedCoords(relicIt) {
  const def = ITEMS_BY_ID[relicIt.id];
  if (!def || def.type !== 'relic' || !def.dirType) return [];
  const occ = getItemOccupiedCells(relicIt);
  const occSet = new Set(occ.map(([r,c]) => `${r},${c}`));
  const targets = new Map();
  const dt = def.dirType;

  occ.forEach(([r, c]) => {
    const checkList = [];
    if (dt === 'cross') checkList.push([r-1,c],[r+1,c],[r,c-1],[r,c+1]);
    else if (dt === 'lr') checkList.push([r,c-1],[r,c+1]);
    else if (dt === 'ud') checkList.push([r-1,c],[r+1,c]);
    else if (dt === 'up') checkList.push([r-1,c]);
    else if (dt === 'down') checkList.push([r+1,c]);
    else if (dt === 'diag') checkList.push([r-1,c-1],[r-1,c+1],[r+1,c-1],[r+1,c+1]);
    else if (dt === 'ring8') checkList.push([r-1,c],[r+1,c],[r,c-1],[r,c+1],[r-1,c-1],[r-1,c+1],[r+1,c-1],[r+1,c+1]);
    else if (dt === 'rowR') { for (let nc = c + 1; nc < GRID_N; nc++) checkList.push([r, nc]); }
    else if (dt === 'rowL') { for (let nc = 0; nc < c; nc++) checkList.push([r, nc]); }

    checkList.forEach(([nr, nc]) => {
      if (nr >= 0 && nr < GRID_N && nc >= 0 && nc < GRID_N && !occSet.has(`${nr},${nc}`)) {
        targets.set(`${nr},${nc}`, [nr, nc]);
      }
    });
  });
  return [...targets.values()];
}

export function recalcStats(keepHpRatio = true) {
  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  const prevRatio = state.player.maxHp > 0 ? clamp(state.player.hp / state.player.maxHp, 0, 1) : 1;

  const st = {
    maxHp: ch.hp, spd: ch.spd, armor: ch.armor || 0, waveHeal: 0, dmgPct: state.permDmgBonus, cdrPct: 0,
    crit: 0.05 + (ch.critBonus || 0), critDmg: 1.75, lifesteal: 0, goldBonus: (ch.goldMult || 1) - 1, luck: 0, rerollDisc: 0,
    rngPct: 0, aoePct: 0, elemDmgPct: 0, spdPct: 0, buffDur: 0,
    bonusProj: 0, pierce: 0, knockback: 1.0,
    synCounts: {}, synLevels: {}, slotBuffs: new Map()
  };
  Object.keys(SYNERGIES).forEach(k => { st.synCounts[k] = 0; st.synLevels[k] = 0; });

  const uniqueSynIds = new Map();
  state.bagItems.forEach(it => {
    const def = ITEMS_BY_ID[it.id];
    if (!def) return;
    st.slotBuffs.set(it.uid, { dmgPct:0, cdrPct:0, crit:0, bonusProj:0, vamp:0 });
    const tags = def.type === 'weapon' ? [def.cls, def.elem].filter(Boolean) : [];
    tags.forEach(t => {
      if (st.synCounts[t] !== undefined) {
        if (!uniqueSynIds.has(t)) uniqueSynIds.set(t, new Set());
        uniqueSynIds.get(t).add(it.id);
      }
    });

    if (def.type === 'relic' && def.stat) {
      const m = it.star === 1 ? 1.0 : (it.star === 2 ? 1.65 : 2.40);
      Object.entries(def.stat).forEach(([k, v]) => {
        if (k === 'maxHp' || k === 'armor' || k === 'waveHeal' || k === 'rerollDisc' || k === 'buffDur') st[k] += Math.round(v * m);
        else if (k === 'vamp') st.lifesteal += v * m;
        else if (k === 'goldPct') st.goldBonus += v * m;
        else if (st[k] !== undefined) st[k] += v * m;
      });
    }
  });

  Object.keys(SYNERGIES).forEach(k => {
    const c = uniqueSynIds.get(k) ? uniqueSynIds.get(k).size : 0;
    st.synCounts[k] = c;
    st.synLevels[k] = c >= 4 ? 2 : (c >= 2 ? 1 : 0);
  });

  if (st.synLevels['전사'] >= 1) { st.maxHp += 25; st.armor += 2; st.dmgPct += 0.12; }
  if (st.synLevels['전사'] >= 2) { st.maxHp += 35; st.armor += 3; st.dmgPct += 0.18; }
  if (st.synLevels['광전사'] >= 1) { st.dmgPct += 0.15; st.cdrPct += 0.12; st.lifesteal += 0.05; }
  if (st.synLevels['광전사'] >= 2) { st.dmgPct += 0.25; st.cdrPct += 0.18; st.lifesteal += 0.07; }
  if (st.synLevels['궁수'] >= 1) { st.rngPct += 0.15; st.pierce += 1; st.crit += 0.08; }
  if (st.synLevels['궁수'] >= 2) { st.rngPct += 0.15; st.pierce += 1; st.crit += 0.10; }
  if (st.synLevels['총잡이'] >= 1) { st.cdrPct += 0.15; st.bonusProj += 1; }
  if (st.synLevels['총잡이'] >= 2) { st.cdrPct += 0.15; st.dmgPct += 0.15; }
  if (st.synLevels['마법사'] >= 1) { st.aoePct += 0.18; st.cdrPct += 0.12; st.elemDmgPct += 0.15; }
  if (st.synLevels['마법사'] >= 2) { st.aoePct += 0.17; st.cdrPct += 0.13; st.elemDmgPct += 0.20; }
  if (st.synLevels['암살자'] >= 1) { st.crit += 0.15; st.spdPct += 0.10; }
  if (st.synLevels['암살자'] >= 2) { st.crit += 0.15; st.critDmg += 0.50; st.spdPct += 0.10; }
  if (st.synLevels['공학자'] >= 1) { st.cdrPct += 0.15; st.dmgPct += 0.10; }
  if (st.synLevels['공학자'] >= 2) { st.cdrPct += 0.15; st.dmgPct += 0.20; }
  if (st.synLevels['신성'] >= 1) { st.waveHeal += 12; st.dmgPct += 0.10; }
  if (st.synLevels['신성'] >= 2) { st.dmgPct += 0.15; st.lifesteal += 0.04; }
  if (st.synLevels['공허'] >= 1) { st.dmgPct += 0.12; }
  if (st.synLevels['공허'] >= 2) { st.dmgPct += 0.16; }

  const relicAmpMap = new Map();
  state.bagItems.forEach(it => {
    const def = ITEMS_BY_ID[it.id];
    if (!def || def.type !== 'relic' || !def.dirBuff?.ampRelic) return;
    const m = it.star === 1 ? 1.0 : (it.star === 2 ? 1.45 : 2.0);
    getRelicInfluencedCoords(it).forEach(([nr, nc]) => {
      const target = getCellOccupant(nr, nc, it.uid);
      if (target && ITEMS_BY_ID[target.id]?.type === 'relic') {
        relicAmpMap.set(target.uid, (relicAmpMap.get(target.uid) || 1) + (def.dirBuff.ampRelic - 1) * m);
      }
    });
  });

  state.bagItems.forEach(it => {
    const def = ITEMS_BY_ID[it.id];
    if (!def || def.type !== 'relic' || !def.dirBuff) return;
    const starM = it.star === 1 ? 1.0 : (it.star === 2 ? 1.65 : 2.40);
    const ampM = relicAmpMap.get(it.uid) || 1.0;
    const touchedUids = new Set();

    getRelicInfluencedCoords(it).forEach(([nr, nc]) => {
      const target = getCellOccupant(nr, nc, it.uid);
      const tDef = target ? ITEMS_BY_ID[target.id] : null;
      if (tDef && tDef.type === 'weapon' && !touchedUids.has(target.uid)) {
        if (def.dirBuff.onlyRanged && tDef.style === 'melee') return;
        if (def.dirBuff.onlyMelee && tDef.style !== 'melee') return;
        touchedUids.add(target.uid);
        const sb = st.slotBuffs.get(target.uid);
        if (def.dirBuff.dmgPct) sb.dmgPct += def.dirBuff.dmgPct * starM * ampM;
        if (def.dirBuff.cdrPct) sb.cdrPct += def.dirBuff.cdrPct * starM * ampM;
        if (def.dirBuff.crit)   sb.crit += def.dirBuff.crit * starM * ampM;
        if (def.dirBuff.vamp)   sb.vamp += def.dirBuff.vamp * starM * ampM;
        if (def.dirBuff.bonusProj) sb.bonusProj += def.dirBuff.bonusProj;
      }
    });
  });

  state.stats = st;
  state.player.maxHp = Math.max(40, Math.round(st.maxHp));
  state.player.spd = Math.round(st.spd * (1 + st.spdPct));
  state.player.hp = keepHpRatio ? clamp(Math.round(state.player.maxHp * prevRatio), 1, state.player.maxHp) : state.player.maxHp;
}

export function getShopSlotCount() {
  return state.wave <= 4 ? 3 : 4;
}

function getTierWeights(wave, luck = 0) {
  const lk = Math.min(0.25, luck);
  if (wave <= 2) return { common: 0.80 - lk*0.3, rare: 0.19 + lk*0.25, unique: 0.01 + lk*0.05, legendary: 0 };
  if (wave <= 5) return { common: 0.60 - lk*0.4, rare: 0.34 + lk*0.3, unique: 0.06 + lk*0.1, legendary: 0 };
  if (wave <= 7) return { common: 0.44 - lk*0.3, rare: 0.42, unique: 0.14 + lk*0.3, legendary: 0 };
  if (wave <= 11) return { common: 0.32 - lk*0.2, rare: 0.42, unique: 0.245 + lk*0.15, legendary: 0.015 + lk*0.05 };
  if (wave <= 15) return { common: 0.24 - lk*0.1, rare: 0.40, unique: 0.32 + lk*0.05, legendary: 0.04 + lk*0.05 };
  return { common: 0.18, rare: 0.37, unique: 0.38, legendary: 0.07 + lk*0.05 };
}

function pickShopPoolItem(forceRarePlus = false) {
  const w = getTierWeights(state.wave, state.stats.luck);
  if (forceRarePlus) { w.rare += w.common; w.common = 0; }
  const r = Math.random();
  let tier = 'common';
  if (r < w.common) tier = 'common';
  else if (r < w.common + w.rare) tier = 'rare';
  else if (r < w.common + w.rare + w.unique) tier = 'unique';
  else tier = 'legendary';

  const wantRelic = Math.random() < 0.34;
  let pool = (wantRelic ? RELICS_LIST : WEAPONS_LIST).filter(x => x.tier === tier);
  if (!pool.length) pool = [...WEAPONS_LIST, ...RELICS_LIST].filter(x => x.tier === tier);
  if (!pool.length) pool = WEAPONS_LIST.filter(x => x.tier === 'common');

  const ownedIds = new Set(state.bagItems.map(x => x.id));
  state.temp.forEach(t => { if (t) ownedIds.add(t.id); });
  const weighted = pool.map(it => ({ it, weight: ownedIds.has(it.id) ? 2.1 : 1.0 }));
  const sumW = weighted.reduce((a, b) => a + b.weight, 0);
  let pick = Math.random() * sumW;
  for (const entry of weighted) { pick -= entry.weight; if (pick <= 0) return entry.it; }
  return weighted[0].it;
}

export function rollShop(countPity = true) {
  const slotCnt = getShopSlotCount();
  if (countPity) state.shopPity++;
  const forcePity = state.shopPity >= 4;
  if (forcePity) state.shopPity = 0;

  const next = [];
  for (let i = 0; i < slotCnt; i++) {
    if (state.shop[i] && state.shop[i].locked && !state.shop[i].sold) {
      next.push({ ...state.shop[i] });
    } else {
      const picked = pickShopPoolItem(forcePity && i === 0);
      const baseCost = picked.type === 'weapon' ? TIERS[picked.tier].wCost : TIERS[picked.tier].rCost;
      next.push({ id: picked.id, cost: baseCost, locked: false, sold: false });
    }
  }
  state.shop = next;
}

export function buyShopItem(idx) {
  const slot = state.shop[idx];
  if (!slot || slot.sold) return false;
  if (state.gold < slot.cost) { hooks.showToast('골드가 부족합니다!'); return false; }

  const activeTemp = getActiveTempSlotCount();
  const emptyT = state.temp.findIndex((x, i) => i < activeTemp && !x);
  const pos = findPlacementInBag(slot.id, 0);

  // 가방과 대기칸이 모두 가득 찼을 때: 보유 중인 ★1 동일 아이템이 있으면 즉시 자동 합성!
  if (emptyT === -1 && !pos) {
    const mergeTarget = state.bagItems.find(it => it.id === slot.id && it.star === 1)
      || state.temp.find((it, i) => i < activeTemp && it && it.id === slot.id && it.star === 1);
    if (mergeTarget) {
      state.gold -= slot.cost;
      slot.sold = true;
      slot.locked = false;
      executeMerge({ id: slot.id, star: 1, evoTier: 0 }, mergeTarget);
      recalcStats(true);
      savePrepCheckpoint();
      hooks.renderPrepScreen();
      hooks.showToast(`⭐ 공간이 가득 차 [${ITEMS_BY_ID[slot.id].name}] 자동 합성!`);
      return true;
    }
    hooks.showToast(`가방과 대기칸(${activeTemp}칸)이 모두 가득 찼습니다!`);
    return false;
  }

  state.gold -= slot.cost;
  slot.sold = true;
  slot.locked = false;

  if (pos) state.bagItems.push(makeItem(slot.id, 1, pos.r, pos.c, pos.rot));
  else state.temp[emptyT] = makeItem(slot.id, 1, 0, 0, 0);

  hooks.sfx.buy();
  recalcStats(true);
  savePrepCheckpoint();
  hooks.renderPrepScreen();
  return true;
}

export function executeMerge(sourceItem, targetItem) {
  const def = ITEMS_BY_ID[targetItem.id];
  targetItem.star += 1;
  targetItem.evoTier = Math.max(targetItem.evoTier || 0, sourceItem?.evoTier || 0);
  hooks.sfx.merge();
  hooks.triggerGoldFlash(`⭐ ${def.name} ★${targetItem.star} 등급업!`);
}

function consumeOwnedEntry(entry) {
  if (!entry) return;
  if (entry.kind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== entry.uid);
  else if (entry.kind === 'temp') state.temp[entry.idx] = null;
}

export function executeEvolutionToBag(targetBagItem, evo) {
  const resDef = ITEMS_BY_ID[evo.id];
  const oldR = targetBagItem.r, oldC = targetBagItem.c, oldRot = targetBagItem.rot || 0;
  state.bagItems = state.bagItems.filter(x => x.uid !== targetBagItem.uid);
  if (evo.thirdEntry) consumeOwnedEntry(evo.thirdEntry);

  const star = evo.inheritedStar || 1;
  const evoTier = evo.evoTier || 1;
  let pos = findSmartNearbySpotAnyRot(evo.id, oldR, oldC, oldRot) || findPlacementInBag(evo.id, oldRot);
  if (pos) {
    state.bagItems.push(makeItem(evo.id, star, pos.r, pos.c, pos.rot, evoTier));
  } else {
    const activeTemp = getActiveTempSlotCount();
    const emptyT = state.temp.findIndex((x, idx) => idx < activeTemp && !x);
    if (emptyT !== -1) state.temp[emptyT] = makeItem(evo.id, star, 0, 0, 0, evoTier);
    else state.bagItems.push(makeItem(evo.id, star, oldR, oldC, oldRot, evoTier));
  }
  hooks.sfx.evolve();
  const prefix = resDef.tier === 'mythic' ? '🔥 신화 대각성!' : (evoTier >= 2 ? '🔥 3재료 대진화!' : '✨ 장비 진화!');
  hooks.triggerGoldFlash(`${prefix} [${resDef.name} ★${star}] 완성!`);
}

// 조합표 모달에서 [✨ 즉시 진화] 버튼 클릭 시 2재료/3재료 원클릭 제작
export function craftRecipeFromModal(recipeIdx) {
  const rec = RECIPES[recipeIdx];
  if (!rec) return false;
  const match = findRecipeMaterials(rec, getAllOwnedEntries(), getOwnedMythicCount());
  if (!match) {
    hooks.showToast('재료가 부족하거나 신화 보유 한도(2개)에 도달했습니다.');
    return false;
  }
  let anchorPos = null;
  match.used.forEach(u => {
    if (!anchorPos && u.kind === 'bag') anchorPos = { r: u.item.r, c: u.item.c, rot: u.item.rot || 0 };
    consumeOwnedEntry(u);
  });

  const pos = (anchorPos && findSmartNearbySpotAnyRot(match.id, anchorPos.r, anchorPos.c, anchorPos.rot))
    || findPlacementInBag(match.id, 0);
  if (pos) {
    state.bagItems.push(makeItem(match.id, match.inheritedStar, pos.r, pos.c, pos.rot, match.evoTier));
  } else {
    const activeTemp = getActiveTempSlotCount();
    const emptyT = state.temp.findIndex((x, idx) => idx < activeTemp && !x);
    if (emptyT !== -1) state.temp[emptyT] = makeItem(match.id, match.inheritedStar, 0, 0, 0, match.evoTier);
    else state.bagItems.push(makeItem(match.id, match.inheritedStar, 1, 1, 0, match.evoTier));
  }

  const resDef = ITEMS_BY_ID[match.id];
  hooks.sfx.evolve();
  const prefix = match.isMythic ? '🔥 신화 대각성!' : (match.evoTier >= 2 ? '🔥 3재료 대진화!' : '✨ 장비 진화!');
  hooks.triggerGoldFlash(`${prefix} [${resDef.name} ★${match.inheritedStar}] 완성!`);
  state.selection = null;
  recalcStats(true);
  savePrepCheckpoint();
  hooks.renderPrepScreen();
  return true;
}

export function executeMerge(sourceItem, targetItem) {
  const def = ITEMS_BY_ID[targetItem.id];
  targetItem.star += 1;
  hooks.sfx.merge();
  hooks.triggerGoldFlash(`⭐ ${def.name} ★${targetItem.star} 등급업!`);
}

export function executeEvolutionToBag(targetBagItem, resId) {
  const resDef = ITEMS_BY_ID[resId];
  const oldR = targetBagItem.r, oldC = targetBagItem.c, oldRot = targetBagItem.rot || 0;
  state.bagItems = state.bagItems.filter(x => x.uid !== targetBagItem.uid);

  let pos = findSmartNearbySpot(resId, oldR, oldC, oldRot) || findPlacementInBag(resId, oldRot);
  if (pos) {
    state.bagItems.push(makeItem(resId, 1, pos.r, pos.c, pos.rot));
  } else {
    const activeTemp = getActiveTempSlotCount();
    const emptyT = state.temp.findIndex((x, idx) => idx < activeTemp && !x);
    if (emptyT !== -1) state.temp[emptyT] = makeItem(resId, 1, 0, 0, 0);
    else state.bagItems.push(makeItem(resId, 1, oldR, oldC, oldRot));
  }
  hooks.sfx.evolve();
  const prefix = resDef.tier === 'mythic' ? '🔥 신화 각성!' : '✨ 장비 진화!';
  hooks.triggerGoldFlash(`${prefix} [${resDef.name}] 완성!`);
}

export function cancelActiveDrag() {
  state.drag = null;
  $('dragGhost').classList.add('hidden');
  const pLayer = $('bagPreviewLayer') || $('previewLayer');
  if (pLayer) pLayer.innerHTML = '';
  document.querySelectorAll('.temp-slot').forEach(el => el.classList.remove('drag-over'));
}

export function rotateSelectedItem() {
  if (state.drag && state.drag.active) {
    const def = ITEMS_BY_ID[state.drag.item.id];
    if (def && def.shape !== '1x1') {
      state.drag.rot = ((state.drag.rot || 0) + 1) % 4;
      hooks.sfx.hit();
      renderDragGhost();
      updateDragPreview();
    }
    return;
  }
  if (!state.selection) return;
  if (state.selection.kind === 'bag') {
    const it = state.bagItems.find(x => x.uid === state.selection.uid);
    const def = it ? ITEMS_BY_ID[it.id] : null;
    if (!it || !def || def.shape === '1x1') return;
    const nextRot = ((it.rot || 0) + 1) % 4;
    const smart = findSmartNearbySpot(it.id, it.r, it.c, nextRot, it.uid);
    if (smart) {
      it.r = smart.r; it.c = smart.c; it.rot = smart.rot;
      hooks.sfx.hit();
      recalcStats(true);
      savePrepCheckpoint();
      hooks.renderPrepScreen();
      return;
    }
    // 주변에 바로 못 돌릴 때: 겹치는 아이템 1개와 맞교환하거나 빈 대기칸으로 잠시 밀어내고 회전!
    const rel = getRotatedCells(def.shape, nextRot);
    const blockerUids = new Set();
    let outOfBounds = false;
    for (const [dr, dc] of rel) {
      const nr = it.r + dr, nc = it.c + dc;
      if (nr < 0 || nr >= GRID_N || nc < 0 || nc >= GRID_N || !state.unlocked[nr][nc]) { outOfBounds = true; break; }
      const occ = getCellOccupant(nr, nc, it.uid);
      if (occ) blockerUids.add(occ.uid);
    }
    if (!outOfBounds && blockerUids.size === 1) {
      const blocker = state.bagItems.find(x => x.uid === [...blockerUids][0]);
      const res = trySwapBagItems(it, blocker, nextRot);
      if (res.ok) {
        hooks.sfx.hit();
        recalcStats(true);
        savePrepCheckpoint();
        hooks.renderPrepScreen();
        if (res.pushedToTemp) hooks.showToast(`↻ 회전 완료! [${res.movedName}]을(를) 대기칸으로 이동했습니다.`);
        return;
      }
    }
    hooks.showToast('주변에 회전할 가방 공간이 부족합니다!');
  } else if (state.selection.kind === 'temp') {
    const it = state.temp[state.selection.idx];
    const def = it ? ITEMS_BY_ID[it.id] : null;
    if (!it || !def || def.shape === '1x1') return;
    it.rot = ((it.rot || 0) + 1) % 4;
    hooks.sfx.hit();
    hooks.renderPrepScreen();
  }
}

export function startDragSession(e, sourceKind, payload) {
  if (state.phase !== 'PREP') return;
  if (sourceKind === 'shop') {
    const slot = state.shop[payload.idx];
    if (!slot || slot.sold) return;
    if (state.gold < slot.cost) {
      state.selection = { kind:'shop', idx:payload.idx };
      hooks.renderPrepScreen();
      hooks.showToast(`골드 부족 (필요 ${slot.cost}G)`);
      return;
    }
  }
  state.drag = {
    pointerId: e.pointerId, sourceKind,
    uid: payload.uid ?? null, idx: payload.idx ?? null,
    item: { ...payload.item }, rot: payload.item.rot || 0,
    startX: e.clientX, startY: e.clientY, curX: e.clientX, curY: e.clientY,
    active: false, targetCell: null, targetTempIdx: null
  };
}

export function renderDragGhost() {
  const ghost = $('dragGhost');
  if (!state.drag || !state.drag.active) { ghost.classList.add('hidden'); return; }
  const def = ITEMS_BY_ID[state.drag.item.id]; if (!def) return;
  const rawSpr = SpriteEngine.getItemSprite(state.drag.item.id);
  const rotSpr = SpriteEngine.getRotatedSprite(rawSpr, state.drag.rot || 0);
  const { w, h } = getShapeBounds(def.shape, state.drag.rot || 0);

  ghost.innerHTML = ''; ghost.classList.remove('hidden');
  ghost.style.left = `${state.drag.curX}px`;
  ghost.style.top = `${state.drag.curY}px`;
  ghost.style.width = `${w * 38}px`;
  ghost.style.height = `${h * 38}px`;

  const box = document.createElement('div');
  box.className = `w-full h-full border-2 ${TIERS[def.tier].cls} flex items-center justify-center opacity-90 shadow-lg p-1`;
  const c = document.createElement('canvas'); c.className = 'px';
  c.width = rotSpr.width; c.height = rotSpr.height;
  c.style.width = '88%'; c.style.height = '88%'; c.style.objectFit = 'contain';
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(rotSpr, 0, 0);
  box.appendChild(c); ghost.appendChild(box);
}

export function updateDragPreview() {
  const pLayer = $('bagPreviewLayer') || $('previewLayer');
  if (!pLayer) return;
  pLayer.innerHTML = '';
  document.querySelectorAll('.temp-slot').forEach(el => el.classList.remove('drag-over'));
  if (!state.drag || !state.drag.active) return;

  state.drag.targetCell = null; state.drag.targetTempIdx = null;
  const def = ITEMS_BY_ID[state.drag.item.id]; if (!def) return;
  const { w, h, cells } = getShapeBounds(def.shape, state.drag.rot);
  const ignoreUid = state.drag.sourceKind === 'bag' ? state.drag.uid : -1;

  const bgRect = $('backpackGrid').getBoundingClientRect();
  if (state.drag.curX >= bgRect.left && state.drag.curX <= bgRect.right && state.drag.curY >= bgRect.top && state.drag.curY <= bgRect.bottom) {
    const cellW = bgRect.width / GRID_N, cellH = bgRect.height / GRID_N;
    const rawC = Math.floor((state.drag.curX - bgRect.left) / cellW - (w - 1) * 0.5);
    const rawR = Math.floor((state.drag.curY - bgRect.top) / cellH - (h - 1) * 0.5);
    const r = clamp(rawR, 0, GRID_N - h), c = clamp(rawC, 0, GRID_N - w);
    state.drag.targetCell = { r, c };

    const centerR = clamp(Math.floor((state.drag.curY - bgRect.top) / cellH), 0, GRID_N - 1);
    const centerC = clamp(Math.floor((state.drag.curX - bgRect.left) / cellW), 0, GRID_N - 1);
    const hoveredOcc = getCellOccupant(centerR, centerC, ignoreUid);
    const mythicCnt = getOwnedMythicCount();

    let mode = 'bad';
    if (hoveredOcc) {
      const evo = evaluateRecipeMatch(state.drag.item, hoveredOcc, mythicCnt, getAllOwnedEntries());
      if (evo) mode = evo.isMythic ? 'evolve-mythic' : 'evolve';
      else if (hoveredOcc.id === state.drag.item.id && hoveredOcc.star === state.drag.item.star && hoveredOcc.star < 3) mode = 'merge';
      else if (state.drag.sourceKind === 'bag') mode = 'valid';
    }
    if (mode === 'bad' && findSmartNearbySpotAnyRot(state.drag.item.id, r, c, state.drag.rot, ignoreUid)) mode = 'valid';

    const stepPct = 100 / GRID_N;
    cells.forEach(([dr, dc]) => {
      const box = document.createElement('div');
      box.className = `absolute pointer-events-none preview-${mode}`;
      box.style.left = `calc(${(c + dc) * stepPct}% + 1px)`;
      box.style.top = `calc(${(r + dr) * stepPct}% + 1px)`;
      box.style.width = `calc(${stepPct}% - 2px)`;
      box.style.height = `calc(${stepPct}% - 2px)`;
      pLayer.appendChild(box);
    });
    return;
  }

  const activeTemp = getActiveTempSlotCount();
  const tempEls = document.querySelectorAll('#tempGrid .temp-slot');
  tempEls.forEach((el, idx) => {
    if (idx >= activeTemp) return;
    const rect = el.getBoundingClientRect();
    if (state.drag.curX >= rect.left && state.drag.curX <= rect.right && state.drag.curY >= rect.top && state.drag.curY <= rect.bottom) {
      el.classList.add('drag-over');
      state.drag.targetTempIdx = idx;
    }
  });
}

export function finishDragSession() {
  const d = state.drag;
  cancelActiveDrag();
  if (!d) return;

  if (!d.active) {
    if (d.sourceKind === 'bag') state.selection = (state.selection?.kind === 'bag' && state.selection.uid === d.uid) ? null : { kind:'bag', uid:d.uid };
    else if (d.sourceKind === 'temp') state.selection = (state.selection?.kind === 'temp' && state.selection.idx === d.idx) ? null : { kind:'temp', idx:d.idx };
    else if (d.sourceKind === 'shop') state.selection = (state.selection?.kind === 'shop' && state.selection.idx === d.idx) ? null : { kind:'shop', idx:d.idx };
    hooks.renderPrepScreen();
    return;
  }

  const ignoreUid = d.sourceKind === 'bag' ? d.uid : -1;
  const mythicCnt = getOwnedMythicCount();

  // 1) 가방 영역에 드롭
  if (d.targetCell) {
    const { r, c } = d.targetCell;
    const bgRect = $('backpackGrid').getBoundingClientRect();
    const centerR = clamp(Math.floor((d.curY - bgRect.top) / (bgRect.height / GRID_N)), 0, GRID_N - 1);
    const centerC = clamp(Math.floor((d.curX - bgRect.left) / (bgRect.width / GRID_N)), 0, GRID_N - 1);
    const hoveredOcc = getCellOccupant(centerR, centerC, ignoreUid);

    if (hoveredOcc) {
      // A. 진화 체크 (2재료 및 3재료 자동 인식)
      const evo = evaluateRecipeMatch(d.item, hoveredOcc, mythicCnt, getAllOwnedEntries());
      if (evo) {
        if (d.sourceKind === 'shop') {
          const slot = state.shop[d.idx];
          if (state.gold < slot.cost) { hooks.showToast('골드 부족!'); hooks.renderPrepScreen(); return; }
          state.gold -= slot.cost; slot.sold = true; slot.locked = false;
        } else if (d.sourceKind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== d.uid);
        else if (d.sourceKind === 'temp') state.temp[d.idx] = null;

        executeEvolutionToBag(hoveredOcc, evo);
        state.selection = null; recalcStats(true); savePrepCheckpoint(); hooks.renderPrepScreen();
        return;
      }

      // B. 합성(★업) 체크
      if (hoveredOcc.id === d.item.id && hoveredOcc.star === d.item.star && hoveredOcc.star < 3) {
        if (d.sourceKind === 'shop') {
          const slot = state.shop[d.idx];
          if (state.gold < slot.cost) { hooks.showToast('골드 부족!'); hooks.renderPrepScreen(); return; }
          state.gold -= slot.cost; slot.sold = true; slot.locked = false;
        } else if (d.sourceKind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== d.uid);
        else if (d.sourceKind === 'temp') state.temp[d.idx] = null;

        executeMerge(d.item, hoveredOcc);
        state.selection = { kind:'bag', uid:hoveredOcc.uid }; recalcStats(true); savePrepCheckpoint(); hooks.renderPrepScreen();
        return;
      }

      // C. 가방 내 다른 아이템 위에 놓으면 자리 교체(Swap) 또는 대기칸 밀어내기 시도!
      if (d.sourceKind === 'bag') {
        const orig = state.bagItems.find(x => x.uid === d.uid);
        const swapRes = orig ? trySwapBagItems(orig, hoveredOcc, d.rot) : { ok: false };
        if (swapRes.ok) {
          state.selection = { kind:'bag', uid:orig.uid };
          hooks.sfx.hit();
          recalcStats(true); savePrepCheckpoint(); hooks.renderPrepScreen();
          hooks.showToast(swapRes.pushedToTemp ? `🔄 [${swapRes.movedName}]을(를) 대기칸으로 옮기고 배치했습니다!` : '🔄 장비 위치를 교체했습니다!');
          return;
        }
      }
    }

    // D. 빈 칸(또는 빈틈 모양에 맞춘 자동 회전 유도리 위치)에 배치
    const spot = findSmartNearbySpotAnyRot(d.item.id, r, c, d.rot, ignoreUid);
    if (spot) {
      if (d.sourceKind === 'shop') {
        const slot = state.shop[d.idx];
        if (state.gold < slot.cost) { hooks.showToast('골드 부족!'); hooks.renderPrepScreen(); return; }
        state.gold -= slot.cost; slot.sold = true; slot.locked = false;
        const created = makeItem(d.item.id, 1, spot.r, spot.c, spot.rot);
        state.bagItems.push(created); state.selection = { kind:'bag', uid:created.uid }; hooks.sfx.buy();
      } else if (d.sourceKind === 'bag') {
        const orig = state.bagItems.find(x => x.uid === d.uid);
        if (orig) { orig.r = spot.r; orig.c = spot.c; orig.rot = spot.rot; state.selection = { kind:'bag', uid:orig.uid }; hooks.sfx.hit(); }
      } else if (d.sourceKind === 'temp') {
        const created = makeItem(d.item.id, d.item.star, spot.r, spot.c, spot.rot, d.item.evoTier || 0);
        state.bagItems.push(created); state.temp[d.idx] = null; state.selection = { kind:'bag', uid:created.uid }; hooks.sfx.hit();
      }
      recalcStats(true); savePrepCheckpoint(); hooks.renderPrepScreen();
      return;
    }
    hooks.showToast('배치할 수 없는 위치입니다!');
  }

  // 2) 대기칸(여분칸) 영역에 드롭 -> 자기 자신 칸 드롭 시 3성 복사 버그 차단!
  else if (d.targetTempIdx !== null) {
    const tIdx = d.targetTempIdx;
    const isSameTempSlot = d.sourceKind === 'temp' && d.idx === tIdx;
    if (isSameTempSlot) {
      state.selection = { kind:'temp', idx:tIdx };
      hooks.renderPrepScreen();
      return;
    }

    const targetTempItem = state.temp[tIdx];
    if (targetTempItem) {
      // 대기칸 진화 (2재료 및 3재료)
      const evo = evaluateRecipeMatch(d.item, targetTempItem, mythicCnt, getAllOwnedEntries());
      if (evo) {
        if (d.sourceKind === 'shop') {
          const slot = state.shop[d.idx];
          if (state.gold < slot.cost) { hooks.showToast('골드 부족!'); hooks.renderPrepScreen(); return; }
          state.gold -= slot.cost; slot.sold = true; slot.locked = false;
        } else if (d.sourceKind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== d.uid);
        else if (d.sourceKind === 'temp') state.temp[d.idx] = null;
        if (evo.thirdEntry) consumeOwnedEntry(evo.thirdEntry);

        state.temp[tIdx] = makeItem(evo.id, evo.inheritedStar || 1, 0, 0, 0, evo.evoTier || 1);
        state.selection = { kind:'temp', idx:tIdx };
        hooks.sfx.evolve();
        hooks.triggerGoldFlash(`✨ 대기칸 진화! [${ITEMS_BY_ID[evo.id].name} ★${evo.inheritedStar || 1}] 완성!`);
        recalcStats(true); savePrepCheckpoint(); hooks.renderPrepScreen();
        return;
      }

      // 대기칸 합성(★업)
      if (targetTempItem.id === d.item.id && targetTempItem.star === d.item.star && targetTempItem.star < 3) {
        if (d.sourceKind === 'shop') {
          const slot = state.shop[d.idx];
          if (state.gold < slot.cost) { hooks.showToast('골드 부족!'); hooks.renderPrepScreen(); return; }
          state.gold -= slot.cost; slot.sold = true; slot.locked = false;
        } else if (d.sourceKind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== d.uid);
        else if (d.sourceKind === 'temp') state.temp[d.idx] = null;

        executeMerge(d.item, targetTempItem);
        state.selection = { kind:'temp', idx:tIdx };
        recalcStats(true); savePrepCheckpoint(); hooks.renderPrepScreen();
        return;
      }
    }

    if (d.sourceKind === 'shop') {
      if (targetTempItem) { hooks.showToast('이미 다른 아이템이 있는 대기칸입니다!'); hooks.renderPrepScreen(); return; }
      const slot = state.shop[d.idx];
      if (state.gold < slot.cost) { hooks.showToast('골드 부족!'); hooks.renderPrepScreen(); return; }
      state.gold -= slot.cost; slot.sold = true; slot.locked = false;
      state.temp[tIdx] = makeItem(d.item.id, 1, 0, 0, d.rot);
      state.selection = { kind:'temp', idx:tIdx }; hooks.sfx.buy();
    } else if (d.sourceKind === 'bag') {
      const orig = state.bagItems.find(x => x.uid === d.uid);
      if (orig) {
        if (targetTempItem) {
          const oldR = orig.r, oldC = orig.c;
          state.bagItems = state.bagItems.filter(x => x.uid !== d.uid);
          const spot = findSmartNearbySpotAnyRot(targetTempItem.id, oldR, oldC, targetTempItem.rot || 0)
            || findPlacementInBag(targetTempItem.id, targetTempItem.rot || 0);
          if (!spot) {
            state.bagItems.push(orig);
            hooks.showToast('교체할 가방 공간이 부족합니다!');
            hooks.renderPrepScreen();
            return;
          }
          state.bagItems.push(makeItem(targetTempItem.id, targetTempItem.star, spot.r, spot.c, spot.rot, targetTempItem.evoTier || 0));
        } else {
          state.bagItems = state.bagItems.filter(x => x.uid !== d.uid);
        }
        state.temp[tIdx] = makeItem(orig.id, orig.star, 0, 0, d.rot, orig.evoTier || 0);
        state.selection = { kind:'temp', idx:tIdx }; hooks.sfx.hit();
      }
    } else if (d.sourceKind === 'temp') {
      const tmp = state.temp[tIdx];
      state.temp[tIdx] = state.temp[d.idx];
      state.temp[d.idx] = tmp;
      if (state.temp[tIdx]) state.temp[tIdx].rot = d.rot;
      state.selection = { kind:'temp', idx:tIdx }; hooks.sfx.hit();
    }
    recalcStats(true); savePrepCheckpoint();
  }
  hooks.renderPrepScreen();
}

export function handleGridCellClick(r, c) {
  if (!state.unlocked[r][c]) {
    if (state.unlockPoints > 0 && isCellUnlockable(r, c)) {
      state.unlocked[r][c] = true;
      state.unlockPoints--;
      hooks.sfx.buy();
      savePrepCheckpoint();
      hooks.renderPrepScreen();
      hooks.showToast('🔓 가방 칸을 확장했습니다!');
    } else if (isCellUnlockable(r, c)) {
      hooks.showToast('웨이브 클리어 시 획득하는 확장 포인트가 필요합니다.');
    }
    return;
  }
  if (!state.selection) return;
  if (state.selection.kind === 'bag') {
    const it = state.bagItems.find(x => x.uid === state.selection.uid);
    if (it) {
      const spot = findSmartNearbySpotAnyRot(it.id, r, c, it.rot || 0, it.uid);
      if (spot) {
        it.r = spot.r; it.c = spot.c; it.rot = spot.rot; hooks.sfx.hit(); recalcStats(true); savePrepCheckpoint(); hooks.renderPrepScreen();
      }
    }
  } else if (state.selection.kind === 'temp') {
    const it = state.temp[state.selection.idx];
    if (it) {
      const spot = findSmartNearbySpotAnyRot(it.id, r, c, it.rot || 0);
      if (spot) {
        const created = makeItem(it.id, it.star, spot.r, spot.c, spot.rot, it.evoTier || 0);
        state.bagItems.push(created); state.temp[state.selection.idx] = null;
        state.selection = { kind:'bag', uid:created.uid }; hooks.sfx.hit(); recalcStats(true); savePrepCheckpoint(); hooks.renderPrepScreen();
      }
    }
  }
}

export function handleTempSlotClick(idx) {
  const activeTemp = getActiveTempSlotCount();
  if (idx >= activeTemp) {
    hooks.showToast(`🔒 웨이브 ${idx === 2 ? 4 : 8}부터 대기칸이 추가 개방됩니다!`);
    return;
  }
  if (!state.selection) return;
  if (state.selection.kind === 'bag' && !state.temp[idx]) {
    const it = state.bagItems.find(x => x.uid === state.selection.uid);
    if (it) {
      state.bagItems = state.bagItems.filter(x => x.uid !== it.uid);
      state.temp[idx] = makeItem(it.id, it.star, 0, 0, it.rot || 0, it.evoTier || 0);
      state.selection = { kind:'temp', idx }; hooks.sfx.hit(); recalcStats(true); savePrepCheckpoint(); hooks.renderPrepScreen();
    }
  }
}