import {
  GRID_N, START_GOLD, TEMP_SLOTS, MAX_MYTHICS_PER_RUN, TIERS, SYNERGIES,
  CHARACTERS, WEAPONS_LIST, RELICS_LIST, ITEMS_BY_ID, RECIPES,
  getRotatedCells, evaluateRecipeMatch
} from './data.js';
import { SpriteEngine, drawSpriteFit } from './sprites.js';

export const SAVE_KEY = 'pocket_survivor_save_v5';
export const SAVE_VER = 5;

export const state = {
  phase: 'TITLE',
  selectedCharId: 'adventurer',
  paused: false,
  wave: 1,
  gold: START_GOLD,
  rerollCost: 2,
  freeRerolls: 0,
  kills: 0,
  shopPity: 0,
  unlockPoints: 0,
  permDmgBonus: 0,
  uidSeq: 1,
  prepTab: 'syn',
  unlocked: Array.from({ length: GRID_N }, (_, r) => Array.from({ length: GRID_N }, (_, c) => r >= 1 && r <= 4 && c >= 1 && c <= 4)),
  bagItems: [],
  temp: Array(TEMP_SLOTS).fill(null),
  shop: [],
  lastShopIds: [],
  selection: null,
  drag: null,
  waveDmgMap: new Map(),
  totalRunDmgMap: new Map(),
  lastWaveReport: null,
  pendingMilestone: false,
  player: { x:108, y:208, vx:0, vy:0, hp:100, maxHp:100, spd:104, facing:1, invuln:0, walkT:0, moving:false, hasteT:0, revived:false },
  stats: {
    maxHp:100, armor:0, dmgPct:0, meleePct:0, elemDmgPct:0, cdrPct:0,
    crit:0.08, critDmg:1.6, rngPct:0, aoePct:0, spdPct:0, goldPct:0,
    waveHeal:10, bonusProj:0, vamp:0, luck:0, buffDur:8, rerollDisc:0, deathBoom:0, revive:0,
    synCounts:{}, synLevels:{}, slotBuffs:new Map()
  },
  saveData: { ver: SAVE_VER, archive: { bestWave:0, totalKills:0, clears:0, discovered:[], usedCounts:{} }, checkpoint: null }
};

let uiHooks = { showToast: () => {}, triggerGoldFlash: () => {}, sfx: {}, renderPrepScreen: () => {} };
export function bindBagShopHooks(hooks) { uiHooks = { ...uiHooks, ...hooks }; }

export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const getEquippedWeapons = () => state.bagItems.filter(it => ITEMS_BY_ID[it.id]?.type === 'weapon');
export const getActiveTempSlotCount = () => (state.wave >= 5 ? 6 : (state.wave >= 3 ? 3 : 2));
export const getOwnedMythicCount = () => {
  let cnt = 0;
  state.bagItems.forEach(it => { if (ITEMS_BY_ID[it.id]?.tier === 'mythic') cnt++; });
  state.temp.forEach(it => { if (it && ITEMS_BY_ID[it.id]?.tier === 'mythic') cnt++; });
  return cnt;
};

export function discoverItem(id) {
  if (!id || !ITEMS_BY_ID[id]) return;
  if (!state.saveData.archive.discovered.includes(id)) {
    state.saveData.archive.discovered.push(id);
    persistSave();
  }
}

export function incrementUsageCount(id) {
  if (!id || !ITEMS_BY_ID[id]) return;
  const uc = state.saveData.archive.usedCounts;
  uc[id] = (uc[id] || 0) + 1;
}

export function makeItem(id, star = 1, r = 1, c = 1, rot = 0) {
  discoverItem(id);
  return { uid: state.uidSeq++, id, star: clamp(star, 1, 3), r, c, rot, cdLeft: 0, aimA: 0, recoil: 0 };
}

export function persistSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state.saveData)); } catch (_) {}
}

export function loadSaveData() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object' || !p.archive) return;
    state.saveData.archive.bestWave = Math.max(0, Number(p.archive.bestWave) || 0);
    state.saveData.archive.totalKills = Math.max(0, Number(p.archive.totalKills) || 0);
    state.saveData.archive.clears = Math.max(0, Number(p.archive.clears) || 0);
    state.saveData.archive.discovered = Array.isArray(p.archive.discovered) ? p.archive.discovered.filter(id => ITEMS_BY_ID[id]) : [];
    state.saveData.archive.usedCounts = (p.archive.usedCounts && typeof p.archive.usedCounts === 'object') ? p.archive.usedCounts : {};

    const cp = p.checkpoint;
    if (p.ver === SAVE_VER && cp && typeof cp.wave === 'number' &&
        Array.isArray(cp.unlocked) && cp.unlocked.length === GRID_N &&
        cp.unlocked.every(row => Array.isArray(row) && row.length === GRID_N) &&
        Array.isArray(cp.bagItems) && Array.isArray(cp.temp) && Array.isArray(cp.shop)) {
      const cleanUnlocked = cp.unlocked.map(row => row.map(Boolean));
      const occupied = new Set();
      const cleanBag = [];
      for (const rawIt of cp.bagItems) {
        if (!rawIt || !ITEMS_BY_ID[rawIt.id]) continue;
        const def = ITEMS_BY_ID[rawIt.id];
        const r = Number(rawIt.r), c = Number(rawIt.c), rot = ((Number(rawIt.rot) || 0) % 4 + 4) % 4;
        const cells = getRotatedCells(def.shape, rot).map(([dr, dc]) => [r + dr, c + dc]);
        const valid = cells.every(([nr, nc]) => nr >= 0 && nr < GRID_N && nc >= 0 && nc < GRID_N && cleanUnlocked[nr][nc] && !occupied.has(`${nr},${nc}`));
        if (valid) {
          cells.forEach(([nr, nc]) => occupied.add(`${nr},${nc}`));
          cleanBag.push({ id: rawIt.id, star: clamp(Number(rawIt.star) || 1, 1, 3), r, c, rot });
        }
      }
      cp.unlocked = cleanUnlocked;
      cp.bagItems = cleanBag;
      cp.gold = Math.max(0, Number(cp.gold) || START_GOLD);
      cp.permDmgBonus = Math.max(0, Number(cp.permDmgBonus) || 0);
      cp.temp = Array.from({ length: TEMP_SLOTS }, (_, i) => {
        const t = cp.temp[i];
        return (t && ITEMS_BY_ID[t.id]) ? { id: t.id, star: clamp(Number(t.star) || 1, 1, 3), rot: ((Number(t.rot) || 0) % 4 + 4) % 4 } : null;
      });
      cp.shop = cp.shop.filter(s => s && ITEMS_BY_ID[s.id]);
      state.saveData.checkpoint = cp;
    }
  } catch (_) {}
}

export function savePrepCheckpoint() {
  state.saveData.checkpoint = {
    charId: state.selectedCharId,
    wave: state.wave,
    gold: Math.max(0, state.gold),
    rerollCost: state.rerollCost,
    freeRerolls: state.freeRerolls,
    kills: state.kills,
    shopPity: state.shopPity,
    unlockPoints: state.unlockPoints,
    permDmgBonus: state.permDmgBonus,
    hp: Math.round(state.player.hp),
    unlocked: state.unlocked.map(row => [...row]),
    bagItems: state.bagItems.map(it => ({ id:it.id, star:clamp(it.star, 1, 3), r:it.r, c:it.c, rot:it.rot || 0 })),
    temp: state.temp.map(it => it ? { id:it.id, star:clamp(it.star, 1, 3), rot:it.rot || 0 } : null),
    shop: state.shop.map(s => ({ ...s }))
  };
  persistSave();
}

export function getItemOccupiedCells(it, r = it.r, c = it.c, rot = it.rot) {
  const def = ITEMS_BY_ID[it.id];
  return getRotatedCells(def ? def.shape : '1x1', rot).map(([dr, dc]) => [r + dr, c + dc]);
}

export function getCellOccupant(r, c, ignoreUids = null) {
  const ignoreSet = ignoreUids instanceof Set ? ignoreUids : (typeof ignoreUids === 'number' && ignoreUids >= 0 ? new Set([ignoreUids]) : null);
  for (const it of state.bagItems) {
    if (ignoreSet && ignoreSet.has(it.uid)) continue;
    for (const [or, oc] of getItemOccupiedCells(it)) if (or === r && oc === c) return it;
  }
  return null;
}

export function getOverlappingItems(id, r, c, rot = 0, ignoreUids = null) {
  const def = ITEMS_BY_ID[id];
  if (!def) return { validBounds: false, overlaps: [] };
  const overlaps = new Set();
  for (const [dr, dc] of getRotatedCells(def.shape, rot)) {
    const nr = r + dr, nc = c + dc;
    if (nr < 0 || nr >= GRID_N || nc < 0 || nc >= GRID_N || !state.unlocked[nr][nc]) {
      return { validBounds: false, overlaps: [] };
    }
    const occ = getCellOccupant(nr, nc, ignoreUids);
    if (occ) overlaps.add(occ);
  }
  return { validBounds: true, overlaps: [...overlaps] };
}

export function canPlaceItem(id, r, c, rot = 0, ignoreUids = null) {
  const res = getOverlappingItems(id, r, c, rot, ignoreUids);
  return res.validBounds && res.overlaps.length === 0;
}

export function findPlacementInBag(id, prefRot = 0, ignoreUids = null) {
  for (let rotStep = 0; rotStep < 4; rotStep++) {
    const rot = (prefRot + rotStep) % 4;
    for (let r = 0; r < GRID_N; r++) for (let c = 0; c < GRID_N; c++) {
      if (canPlaceItem(id, r, c, rot, ignoreUids)) return { r, c, rot };
    }
  }
  return null;
}

export function isCellUnlockable(r, c) {
  if (state.unlockPoints <= 0 || state.unlocked[r][c]) return false;
  return [[-1,0],[1,0],[0,-1],[0,1]].some(([dr, dc]) => {
    const nr = r + dr, nc = c + dc;
    return nr >= 0 && nr < GRID_N && nc >= 0 && nc < GRID_N && state.unlocked[nr][nc];
  });
}

export function getRelicInfluencedCoords(it) {
  const def = ITEMS_BY_ID[it.id];
  if (!def || def.type !== 'relic' || !def.dirType) return [];
  const ownCells = getItemOccupiedCells(it);
  const ownSet = new Set(ownCells.map(([r, c]) => `${r},${c}`));
  const outSet = new Set(), out = [];
  const add = (nr, nc) => {
    if (nr >= 0 && nr < GRID_N && nc >= 0 && nc < GRID_N) {
      const k = `${nr},${nc}`;
      if (!ownSet.has(k) && !outSet.has(k)) { outSet.add(k); out.push([nr, nc]); }
    }
  };
  ownCells.forEach(([r, c]) => {
    const dt = def.dirType;
    if (dt === 'up') add(r - 1, c);
    else if (dt === 'down') add(r + 1, c);
    else if (dt === 'lr') { add(r, c - 1); add(r, c + 1); }
    else if (dt === 'ud') { add(r - 1, c); add(r + 1, c); }
    else if (dt === 'cross') { add(r - 1, c); add(r + 1, c); add(r, c - 1); add(r, c + 1); }
    else if (dt === 'diag') { add(r - 1, c - 1); add(r - 1, c + 1); add(r + 1, c - 1); add(r + 1, c + 1); }
    else if (dt === 'rowR') { for (let nc = c + 1; nc < GRID_N; nc++) add(r, nc); }
    else if (dt === 'rowL') { for (let nc = c - 1; nc >= 0; nc--) add(r, nc); }
    else if (dt === 'ring8') { for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dr || dc) add(r + dr, c + dc); }
  });
  return out;
}

export function recalcStats(preserveHpRatio = true) {
  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  const oldRatio = state.player.maxHp > 0 ? clamp(state.player.hp / state.player.maxHp, 0, 1) : 1;

  const s = {
    maxHp:ch.hp, armor:ch.armor, dmgPct:state.permDmgBonus || 0, meleePct:ch.meleeMult-1, elemDmgPct:0, cdrPct:0,
    crit:0.08+ch.critBonus, critDmg:1.6, rngPct:ch.rangeMult-1, aoePct:0, spdPct:0, goldPct:ch.goldMult-1,
    waveHeal:10, bonusProj:0, vamp:0, luck:0, buffDur:8, rerollDisc:0, deathBoom:0, revive:0,
    synCounts:{}, synLevels:{}, slotBuffs:new Map()
  };

  const synUnique = {}, ampMap = new Map();
  for (const it of state.bagItems) {
    const def = ITEMS_BY_ID[it.id];
    if (def?.type === 'relic' && def.dirBuff?.ampRelic) {
      getRelicInfluencedCoords(it).forEach(([nr, nc]) => {
        const target = getCellOccupant(nr, nc);
        if (target && target.uid !== it.uid && ITEMS_BY_ID[target.id]?.type === 'relic') {
          ampMap.set(target.uid, Math.max(ampMap.get(target.uid) || 1, def.dirBuff.ampRelic));
        }
      });
    }
  }

  const addSlotBuff = (uid, key, val) => {
    if (!s.slotBuffs.has(uid)) s.slotBuffs.set(uid, { dmgPct:0, cdrPct:0, crit:0, bonusProj:0, vamp:0 });
    s.slotBuffs.get(uid)[key] += val;
  };

  for (const it of state.bagItems) {
    const def = ITEMS_BY_ID[it.id]; if (!def) continue;
    if (def.type === 'weapon') {
      [def.cls, def.elem].forEach(tag => {
        if (!tag) return;
        if (!synUnique[tag]) synUnique[tag] = new Set();
        synUnique[tag].add(def.id);
      });
      if (it.star >= 3) {
        if (def.id === 'w_wood_bow' || def.id === 'w_flint_pistol') addSlotBuff(it.uid, 'bonusProj', 1);
        if (def.id === 'iron_sword' || def.id === 'w_fire_staff') s.aoePct += 0.25;
      }
    } else if (def.type === 'relic') {
      const mult = (ampMap.get(it.uid) || 1) * (it.star === 1 ? 1 : it.star === 2 ? 1.35 : 1.8);
      if (def.stat) {
        for (const [k, v] of Object.entries(def.stat)) {
          if (k === 'revive' || k === 'bonusProj' || k === 'rerollDisc') s[k] += v;
          else s[k] += v * mult;
        }
      }
      if (it.star >= 3) {
        if (def.id === 'r_source_of_life') s.waveHeal += 10;
        if (def.id === 'r_guard_shield') s.armor += 2;
      }
      if (def.dirBuff) {
        const buffedWeaponUids = new Set();
        getRelicInfluencedCoords(it).forEach(([nr, nc]) => {
          const target = getCellOccupant(nr, nc);
          if (!target) return;
          const wDef = ITEMS_BY_ID[target.id];
          if (!wDef || wDef.type !== 'weapon') return;
          if (def.dirBuff.onlyRanged && !(wDef.style === 'proj' || wDef.style === 'boom' || wDef.cls === '궁수')) return;
          if (def.dirBuff.onlyMelee && !(wDef.style === 'melee' || wDef.cls === '전사' || wDef.cls === '광전사')) return;
          buffedWeaponUids.add(target.uid);
        });
        buffedWeaponUids.forEach(wUid => {
          if (def.dirBuff.dmgPct) addSlotBuff(wUid, 'dmgPct', def.dirBuff.dmgPct * mult);
          if (def.dirBuff.cdrPct) addSlotBuff(wUid, 'cdrPct', def.dirBuff.cdrPct * mult);
          if (def.dirBuff.crit) addSlotBuff(wUid, 'crit', def.dirBuff.crit * mult);
          if (def.dirBuff.vamp) addSlotBuff(wUid, 'vamp', def.dirBuff.vamp * mult);
          if (def.dirBuff.bonusProj) addSlotBuff(wUid, 'bonusProj', def.dirBuff.bonusProj);
        });
      }
    }
  }

  Object.keys(SYNERGIES).forEach(k => {
    const cnt = synUnique[k] ? synUnique[k].size : 0;
    s.synCounts[k] = cnt;
    const lvl = cnt >= 4 ? 2 : (cnt >= 2 ? 1 : 0);
    s.synLevels[k] = lvl;
    if (!lvl) return;
    if (k === '전사')   { s.maxHp += lvl===2?60:25; s.armor += lvl===2?5:2; s.meleePct += lvl===2?0.30:0.12; }
    if (k === '광전사') { s.vamp += lvl===2?0.12:0.05; }
    if (k === '궁수')   { s.rngPct += lvl===2?0.30:0.15; s.crit += lvl===2?0.18:0.08; }
    if (k === '총잡이') { s.cdrPct += lvl===2?0.30:0.15; s.bonusProj += 1; }
    if (k === '마법사') { s.aoePct += lvl===2?0.35:0.18; s.cdrPct += lvl===2?0.25:0.12; s.elemDmgPct += lvl===2?0.35:0.15; }
    if (k === '암살자') { s.crit += lvl===2?0.30:0.15; s.spdPct += lvl===2?0.20:0.10; if (lvl===2) s.critDmg += 0.50; }
    if (k === '공학자') { s.cdrPct += lvl===2?0.30:0.15; }
    if (k === '신성')   { s.waveHeal += 12; s.dmgPct += lvl===2?0.25:0.10; if (lvl===2) s.vamp += 0.08; }
    if (k === '공허')   { s.dmgPct += lvl===2?0.28:0.12; }
  });

  s.maxHp = Math.max(20, Math.round(s.maxHp));
  s.armor = Math.round(s.armor);
  s.cdrPct = Math.min(1.5, s.cdrPct);
  s.crit = Math.min(0.95, s.crit);
  state.stats = s;
  state.player.maxHp = s.maxHp;
  if (preserveHpRatio) state.player.hp = Math.min(state.player.maxHp, Math.max(1, Math.round(state.player.maxHp * oldRatio)));
  else state.player.hp = Math.min(state.player.hp, state.player.maxHp);
}

export function getShopSlotCount() {
  return state.wave >= 5 ? 4 : 3;
}

export function getWaveRarityWeights(w) {
  if (w <= 4)  return { common:82, rare:18, unique:0,  legendary:0,  mythic:0 };
  if (w <= 9)  return { common:61, rare:32, unique:7,  legendary:0,  mythic:0 };
  if (w <= 14) return { common:41, rare:40, unique:15, legendary:4,  mythic:0 };
  if (w <= 17) return { common:25, rare:42, unique:24, legendary:9,  mythic:0 };
  return              { common:16, rare:44, unique:23, legendary:17, mythic:0 };
}

export function getHighestTierForWave(w) {
  const wt = getWaveRarityWeights(w);
  return ['legendary','unique','rare','common'].find(t => wt[t] > 0) || 'rare';
}

export function rollShop(keepLocked = false) {
  const slotCount = getShopSlotCount();
  const weights = getWaveRarityWeights(state.wave);
  const highestTier = getHighestTierForWave(state.wave);
  const ownedIds = new Set(), activeSyns = new Set(), wantedPartners = new Set();

  state.bagItems.forEach(it => {
    ownedIds.add(it.id);
    const d = ITEMS_BY_ID[it.id];
    if (d?.cls) activeSyns.add(d.cls);
    if (d?.elem) activeSyns.add(d.elem);
    RECIPES.forEach(([a, b]) => { if (a === it.id) wantedPartners.add(b); if (b === it.id) wantedPartners.add(a); });
  });

  const allowComplexRelic = state.wave >= 7;
  const shopWeapons = WEAPONS_LIST.filter(w => w.tier !== 'mythic');
  const shopRelics = RELICS_LIST.filter(r => r.tier !== 'mythic' && (allowComplexRelic || (!['diag', 'ring8'].includes(r.dirType) && !r.dirBuff?.ampRelic)));

  const prevSet = new Set(state.lastShopIds);
  const next = [];
  let hitPity = false;

  for (let i = 0; i < slotCount; i++) {
    if (keepLocked && state.shop[i] && state.shop[i].locked && !state.shop[i].sold) {
      next.push(state.shop[i]);
      if (ITEMS_BY_ID[state.shop[i].id]?.tier === highestTier) hitPity = true;
      continue;
    }
    const isWeapon = Math.random() < 0.75;
    const basePool = isWeapon ? shopWeapons : shopRelics;
    let tier = 'common';
    if (i === 0 && state.shopPity >= 4) { tier = highestTier; state.shopPity = 0; hitPity = true; }
    else {
      let r = Math.random() * 100;
      for (const [tk, wv] of Object.entries(weights)) { if (r < wv) { tier = tk; break; } r -= wv; }
      if (tier === highestTier) hitPity = true;
    }
    let pool = basePool.filter(x => x.tier === tier);
    if (!pool.length) pool = [...shopWeapons, ...shopRelics].filter(x => x.tier === tier);
    if (!pool.length) pool = basePool;

    let totalW = 0;
    const wArr = pool.map(it => {
      let boost = (ownedIds.has(it.id) || wantedPartners.has(it.id) || activeSyns.has(it.cls) || activeSyns.has(it.elem)) ? 1.25 : 1.0;
      if (prevSet.has(it.id)) boost *= 0.25;
      totalW += boost;
      return boost;
    });
    let pick = pool[0], rnd = Math.random() * totalW;
    for (let k = 0; k < pool.length; k++) { if (rnd < wArr[k]) { pick = pool[k]; break; } rnd -= wArr[k]; }
    const cost = pick.type === 'weapon' ? TIERS[pick.tier].wCost : TIERS[pick.tier].rCost;
    next.push({ id: pick.id, cost, locked: false, sold: false });
  }
  state.shopPity = hitPity ? 0 : state.shopPity + 1;
  state.lastShopIds = next.map(s => s.id);
  state.shop = next;
}

export function grantItemToBagOrTemp(id, star = 1) {
  if (!ITEMS_BY_ID[id]) return false;
  const pos = findPlacementInBag(id, 0);
  if (pos) {
    state.bagItems.push(makeItem(id, star, pos.r, pos.c, pos.rot));
    return true;
  }
  const activeTemp = getActiveTempSlotCount();
  const tIdx = state.temp.findIndex((x, idx) => idx < activeTemp && !x);
  if (tIdx !== -1) {
    state.temp[tIdx] = makeItem(id, star, 0, 0, 0);
    return true;
  }
  return false;
}

export function buyShopItem(idx) {
  if (state.phase !== 'PREP') return;
  const s = state.shop[idx]; if (!s || s.sold) return;
  if (state.gold < s.cost) { uiHooks.showToast(`골드 부족 (필요 ${s.cost}G)`); return; }

  if (!grantItemToBagOrTemp(s.id, 1)) {
    uiHooks.showToast('빈칸 부족! 상점에서 가방 짝 위로 드래그해 바로 합성/진화하세요.');
    return;
  }
  state.gold -= s.cost; s.sold = true; s.locked = false;
  uiHooks.sfx.buy?.();
  state.selection = null;
  recalcStats(true); savePrepCheckpoint(); uiHooks.renderPrepScreen();
}

export function tryMergeOrEvolveOnBagItem(srcItem, dstItem, consumeSrcFn, preCost = 0) {
  const mythicCnt = getOwnedMythicCount();
  const evo = evaluateRecipeMatch(srcItem, dstItem, mythicCnt);
  if (evo && ITEMS_BY_ID[evo.id]) {
    if (preCost > 0 && state.gold < preCost) {
      uiHooks.showToast(`골드 부족 (필요 ${preCost}G)`);
      return false;
    }
    const ignoreUids = new Set([dstItem.uid, srcItem.uid ?? -1]);
    let pos = canPlaceItem(evo.id, dstItem.r, dstItem.c, 0, ignoreUids)
      ? { r: dstItem.r, c: dstItem.c, rot: 0 }
      : findPlacementInBag(evo.id, 0, ignoreUids);
    const activeTemp = getActiveTempSlotCount();
    const freeT = state.temp.findIndex((x, idx) => idx < activeTemp && !x);
    if (!pos && freeT === -1) {
      uiHooks.showToast('진화 결과물을 놓을 가방/대기칸 공간이 부족합니다!');
      return false;
    }
    if (preCost > 0) state.gold -= preCost;
    state.bagItems = state.bagItems.filter(x => x.uid !== dstItem.uid);
    consumeSrcFn();
    const evoIt = makeItem(evo.id, 1, pos ? pos.r : 0, pos ? pos.c : 0, pos ? pos.rot : 0);
    if (pos) state.bagItems.push(evoIt);
    else state.temp[freeT] = evoIt;

    uiHooks.sfx.evolve?.();
    uiHooks.triggerGoldFlash(`✨ 진화! [${ITEMS_BY_ID[evo.id].name} ★1] 완성!`);
    state.selection = null;
    recalcStats(true); savePrepCheckpoint(); uiHooks.renderPrepScreen();
    return true;
  }

  if (dstItem.id === srcItem.id && dstItem.star === srcItem.star && srcItem.star < 3) {
    if (preCost > 0 && state.gold < preCost) {
      uiHooks.showToast(`골드 부족 (필요 ${preCost}G)`);
      return false;
    }
    if (preCost > 0) state.gold -= preCost;
    dstItem.star += 1;
    consumeSrcFn();
    uiHooks.sfx.merge?.();
    if (dstItem.star === 3) uiHooks.triggerGoldFlash(`👑 [${ITEMS_BY_ID[dstItem.id].name}] ★3 각성!`);
    else uiHooks.showToast(`⭐ [${ITEMS_BY_ID[dstItem.id].name}] ★${dstItem.star} 합성!`);
    state.selection = null;
    recalcStats(true); savePrepCheckpoint(); uiHooks.renderPrepScreen();
    return true;
  }
  return false;
}

export function cancelActiveDrag() {
  if (!state.drag) return;
  state.drag = null;
  const ghost = document.getElementById('dragGhost');
  const tip = document.getElementById('dragPreviewTooltip');
  const pLayer = document.getElementById('bagPreviewLayer');
  if (ghost) ghost.classList.add('hidden');
  if (tip) tip.classList.add('hidden');
  if (pLayer) pLayer.innerHTML = '';
  document.querySelectorAll('.temp-slot').forEach(el => el.classList.remove('drag-over'));
}

export function rotateSelectedItem() {
  if (state.drag && state.drag.active) {
    state.drag.rot = (state.drag.rot + 1) % 4;
    uiHooks.sfx.hit?.();
    renderDragGhost();
    updateDragPreview();
    return;
  }
  if (!state.selection) return;
  if (state.selection.kind === 'bag') {
    const it = state.bagItems.find(x => x.uid === state.selection.uid);
    if (!it) return;
    const nextRot = (it.rot + 1) % 4;
    if (canPlaceItem(it.id, it.r, it.c, nextRot, it.uid)) {
      it.rot = nextRot; uiHooks.sfx.hit?.(); recalcStats(true); savePrepCheckpoint(); uiHooks.renderPrepScreen();
    } else {
      for (const [dr, dc] of [[0,-1],[-1,0],[0,1],[1,0],[-1,-1]]) {
        if (canPlaceItem(it.id, it.r + dr, it.c + dc, nextRot, it.uid)) {
          it.r += dr; it.c += dc; it.rot = nextRot;
          uiHooks.sfx.hit?.(); recalcStats(true); savePrepCheckpoint(); uiHooks.renderPrepScreen();
          return;
        }
      }
      uiHooks.showToast('주변 공간이 부족해 회전할 수 없습니다!');
    }
  } else if (state.selection.kind === 'temp') {
    const it = state.temp[state.selection.idx];
    if (!it) return;
    it.rot = ((it.rot || 0) + 1) % 4;
    uiHooks.sfx.hit?.(); uiHooks.renderPrepScreen();
  }
}

export function startDragSession(e, kind, opts) {
  if (state.phase !== 'PREP') return;
  state.drag = {
    kind, uid: opts.uid ?? -1, idx: opts.idx ?? -1, item: opts.item, rot: opts.item.rot || 0,
    pointerId: e.pointerId, isTouch: e.pointerType === 'touch',
    startX: e.clientX, startY: e.clientY, curX: e.clientX, curY: e.clientY,
    active: false, hoverCell: null, hoverTemp: -1
  };
}

export function getDragTargetCoords() {
  if (!state.drag) return { x: 0, y: 0 };
  return { x: state.drag.curX, y: state.drag.curY - (state.drag.isTouch ? 28 : 0) };
}

export function renderDragGhost() {
  const ghost = document.getElementById('dragGhost');
  if (!ghost || !state.drag || !state.drag.active) { if (ghost) ghost.classList.add('hidden'); return; }
  const def = ITEMS_BY_ID[state.drag.item.id];
  const cells = getRotatedCells(def.shape, state.drag.rot);
  const rows = Math.max(...cells.map(p => p[0])) + 1, cols = Math.max(...cells.map(p => p[1])) + 1;
  const cellPx = 38;

  ghost.innerHTML = '';
  ghost.style.width = `${cols * cellPx}px`;
  ghost.style.height = `${rows * cellPx}px`;

  cells.forEach(([r, c]) => {
    const t = document.createElement('div');
    t.className = `absolute border-2 ${TIERS[def.tier].cls} opacity-85`;
    t.style.left = `${c * cellPx}px`; t.style.top = `${r * cellPx}px`;
    t.style.width = `${cellPx - 2}px`; t.style.height = `${cellPx - 2}px`;
    ghost.appendChild(t);
  });

  const cnv = document.createElement('canvas'); cnv.className = 'px absolute inset-0 m-auto';
  const rawSpr = SpriteEngine.getItemSprite(state.drag.item.id);
  if (state.drag.item.id === 'greatbow' || state.drag.item.id === 'iron_sword') {
    const rotSpr = SpriteEngine.getRotatedSprite(rawSpr, state.drag.rot);
    cnv.width = rotSpr.width; cnv.height = rotSpr.height;
    cnv.style.width = '100%'; cnv.style.height = '100%'; cnv.style.objectFit = 'contain';
    const g = cnv.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(rotSpr, 0, 0);
  } else {
    cnv.width = 32; cnv.height = 32; cnv.style.width = '32px'; cnv.style.height = '32px';
    drawSpriteFit(cnv, rawSpr);
  }
  ghost.appendChild(cnv);

  const pos = getDragTargetCoords();
  ghost.style.left = `${pos.x}px`; ghost.style.top = `${pos.y}px`;
  ghost.classList.remove('hidden');
}

export function evaluateDropAt(r, c, rot) {
  if (!state.drag) return { status: 'bad', rot };
  const ignoreUid = state.drag.kind === 'bag' ? state.drag.uid : -1;
  const srcItem = { id: state.drag.item.id, star: state.drag.item.star || 1, uid: ignoreUid };
  const mythicCnt = getOwnedMythicCount();
  const activeTemp = getActiveTempSlotCount();

  const directOcc = (r >= 0 && r < GRID_N && c >= 0 && c < GRID_N) ? getCellOccupant(r, c, ignoreUid) : null;
  if (directOcc) {
    const evo = evaluateRecipeMatch(srcItem, directOcc, mythicCnt);
    if (evo) return { status: evo.isMythic ? 'evolve-mythic' : 'evolve', target: directOcc, rot, resultId: evo.id };
    if (directOcc.id === srcItem.id && directOcc.star === srcItem.star && srcItem.star < 3) {
      return { status: 'merge', target: directOcc, rot };
    }
  }

  const check = getOverlappingItems(srcItem.id, r, c, rot, ignoreUid);
  if (check.validBounds && check.overlaps.length === 0) return { status: 'valid', rot };
  if (check.validBounds && check.overlaps.length === 1) {
    const ov = check.overlaps[0];
    const evo = evaluateRecipeMatch(srcItem, ov, mythicCnt);
    if (evo) return { status: evo.isMythic ? 'evolve-mythic' : 'evolve', target: ov, rot, resultId: evo.id };
    if (ov.id === srcItem.id && ov.star === srcItem.star && srcItem.star < 3) {
      return { status: 'merge', target: ov, rot };
    }
    if (state.temp.some((t, idx) => idx < activeTemp && !t)) return { status: 'valid', swapTarget: ov, rot };
  }

  const altRot = (rot + 1) % 4;
  const altCheck = getOverlappingItems(srcItem.id, r, c, altRot, ignoreUid);
  if (altCheck.validBounds && altCheck.overlaps.length === 0) return { status: 'valid', rot: altRot, autoRotated: true };

  return { status: 'bad', rot };
}

export function updateDragPreview() {
  const pLayer = document.getElementById('bagPreviewLayer');
  const tip = document.getElementById('dragPreviewTooltip');
  if (!pLayer) return;
  pLayer.innerHTML = '';
  if (tip) tip.classList.add('hidden');
  document.querySelectorAll('.temp-slot').forEach(el => el.classList.remove('drag-over'));
  if (!state.drag || !state.drag.active) return;

  const pos = getDragTargetCoords();
  const wrapRect = document.getElementById('backpackWrap').getBoundingClientRect();
  state.drag.hoverCell = null; state.drag.hoverTemp = -1;

  if (pos.x >= wrapRect.left && pos.x <= wrapRect.right && pos.y >= wrapRect.top && pos.y <= wrapRect.bottom) {
    const c = clamp(Math.floor(((pos.x - wrapRect.left) / wrapRect.width) * GRID_N), 0, GRID_N - 1);
    const r = clamp(Math.floor(((pos.y - wrapRect.top) / wrapRect.height) * GRID_N), 0, GRID_N - 1);
    state.drag.hoverCell = { r, c };

    const evalRes = evaluateDropAt(r, c, state.drag.rot);
    const stepPct = 100 / GRID_N;
    const cells = getRotatedCells(ITEMS_BY_ID[state.drag.item.id].shape, evalRes.rot);
    const cls = evalRes.status === 'evolve-mythic' ? 'preview-evolve-mythic'
              : evalRes.status === 'evolve' ? 'preview-evolve'
              : evalRes.status === 'merge' ? 'preview-merge'
              : evalRes.status === 'valid' ? 'preview-valid' : 'preview-bad';

    cells.forEach(([dr, dc]) => {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= GRID_N || nc < 0 || nc >= GRID_N) return;
      const box = document.createElement('div');
      box.className = `absolute pointer-events-none ${cls}`;
      box.style.left = `calc(${nc * stepPct}% + 1px)`;
      box.style.top = `calc(${nr * stepPct}% + 1px)`;
      box.style.width = `calc(${stepPct}% - 2px)`;
      box.style.height = `calc(${stepPct}% - 2px)`;
      pLayer.appendChild(box);
    });

    // 합성·진화 시 결과 아이템 이름 및 예상 스탯 실시간 툴팁 표시
    if (tip && (evalRes.status === 'evolve' || evalRes.status === 'evolve-mythic' || evalRes.status === 'merge')) {
      const resDef = evalRes.status === 'merge' ? ITEMS_BY_ID[state.drag.item.id] : ITEMS_BY_ID[evalRes.resultId];
      if (resDef) {
        const nextStar = evalRes.status === 'merge' ? (state.drag.item.star || 1) + 1 : 1;
        const mult = nextStar === 1 ? 1.0 : (nextStar === 2 ? 1.35 : 1.80);
        const statTxt = resDef.type === 'weapon' ? `피해 ${Math.round(resDef.dmg * mult)} · ${resDef.shape}` : `석판 ${resDef.dirSym} · ★${nextStar}`;
        tip.innerHTML = `<div class="font-bold text-[#fde047]">${evalRes.status === 'merge' ? '⭐ 합성 결과' : '✨ 진화 결과'}</div><div>${resDef.name} ★${nextStar} (${statTxt})</div>`;
        tip.style.left = `${clamp(pos.x, 110, window.innerWidth - 110)}px`;
        tip.style.top = `${Math.max(12, pos.y - 54)}px`;
        tip.style.transform = 'translate(-50%, -100%)';
        tip.classList.remove('hidden');
      }
    }
    return;
  }

  const activeTemp = getActiveTempSlotCount();
  const tempSlots = document.getElementById('tempGrid').children;
  for (let i = 0; i < Math.min(activeTemp, tempSlots.length); i++) {
    const tr = tempSlots[i].getBoundingClientRect();
    if (pos.x >= tr.left && pos.x <= tr.right && pos.y >= tr.top && pos.y <= tr.bottom) {
      state.drag.hoverTemp = i; tempSlots[i].classList.add('drag-over'); break;
    }
  }
}

export function finishDragSession() {
  if (!state.drag) return;
  const d = state.drag;
  cancelActiveDrag();

  if (!d.active) {
    if (d.kind === 'bag') handleGridCellClick(d.item.r, d.item.c);
    else if (d.kind === 'temp') handleTempSlotClick(d.idx);
    else if (d.kind === 'shop') {
      const isSame = state.selection && state.selection.kind === 'shop' && state.selection.idx === d.idx;
      state.selection = isSame ? null : { kind: 'shop', idx: d.idx };
      uiHooks.renderPrepScreen();
    }
    return;
  }

  if (d.hoverTemp >= 0 && d.hoverTemp < getActiveTempSlotCount()) {
    const ti = d.hoverTemp;
    if (d.kind === 'bag') {
      const src = state.bagItems.find(x => x.uid === d.uid);
      if (src && !state.temp[ti]) {
        state.bagItems = state.bagItems.filter(x => x.uid !== d.uid);
        src.rot = d.rot; state.temp[ti] = src;
        uiHooks.sfx.hit?.(); state.selection = null; recalcStats(true); savePrepCheckpoint(); uiHooks.renderPrepScreen();
        return;
      }
    } else if (d.kind === 'temp') {
      if (ti !== d.idx) {
        const tmp = state.temp[ti]; state.temp[ti] = state.temp[d.idx]; state.temp[d.idx] = tmp;
        if (state.temp[ti]) state.temp[ti].rot = d.rot;
        uiHooks.sfx.hit?.(); state.selection = null; savePrepCheckpoint(); uiHooks.renderPrepScreen();
        return;
      }
    } else if (d.kind === 'shop') {
      const s = state.shop[d.idx];
      if (s && !s.sold && !state.temp[ti]) {
        if (state.gold < s.cost) { uiHooks.showToast(`골드 부족 (필요 ${s.cost}G)`); uiHooks.renderPrepScreen(); return; }
        state.gold -= s.cost; s.sold = true; s.locked = false;
        state.temp[ti] = makeItem(s.id, 1, 0, 0, d.rot);
        uiHooks.sfx.buy?.(); state.selection = null; recalcStats(true); savePrepCheckpoint(); uiHooks.renderPrepScreen();
        return;
      }
    }
    uiHooks.renderPrepScreen(); return;
  }

  if (d.hoverCell) {
    const { r, c } = d.hoverCell;
    const evalRes = evaluateDropAt(r, c, d.rot);

    if (evalRes.status === 'evolve' || evalRes.status === 'evolve-mythic' || evalRes.status === 'merge') {
      if (d.kind === 'shop') {
        const s = state.shop[d.idx];
        if (!s || s.sold) { uiHooks.renderPrepScreen(); return; }
        tryMergeOrEvolveOnBagItem({ id: s.id, star: 1 }, evalRes.target, () => { s.sold = true; s.locked = false; }, s.cost);
        return;
      } else if (d.kind === 'bag') {
        const src = state.bagItems.find(x => x.uid === d.uid);
        if (src) tryMergeOrEvolveOnBagItem(src, evalRes.target, () => { state.bagItems = state.bagItems.filter(x => x.uid !== src.uid); });
        return;
      } else if (d.kind === 'temp') {
        const src = state.temp[d.idx];
        if (src) tryMergeOrEvolveOnBagItem(src, evalRes.target, () => { state.temp[d.idx] = null; });
        return;
      }
    }

    if (evalRes.status === 'valid') {
      const finalRot = evalRes.rot;
      if (evalRes.swapTarget) {
        const activeTemp = getActiveTempSlotCount();
        const freeT = state.temp.findIndex((x, idx) => idx < activeTemp && !x);
        if (freeT === -1) { uiHooks.showToast('대기칸이 가득 차서 교체할 수 없습니다!'); uiHooks.renderPrepScreen(); return; }
        state.bagItems = state.bagItems.filter(x => x.uid !== evalRes.swapTarget.uid);
        state.temp[freeT] = evalRes.swapTarget;
      }

      if (d.kind === 'bag') {
        const src = state.bagItems.find(x => x.uid === d.uid);
        if (src) { src.r = r; src.c = c; src.rot = finalRot; }
        uiHooks.sfx.hit?.();
        if (evalRes.autoRotated) uiHooks.showToast('↻ 빈칸에 맞춰 자동 회전 배치!');
      } else if (d.kind === 'temp') {
        const src = state.temp[d.idx];
        if (src) { src.r = r; src.c = c; src.rot = finalRot; state.bagItems.push(src); state.temp[d.idx] = null; }
        uiHooks.sfx.hit?.();
      } else if (d.kind === 'shop') {
        const s = state.shop[d.idx];
        if (s && !s.sold) {
          if (state.gold < s.cost) { uiHooks.showToast(`골드 부족 (필요 ${s.cost}G)`); uiHooks.renderPrepScreen(); return; }
          state.gold -= s.cost; s.sold = true; s.locked = false;
          state.bagItems.push(makeItem(s.id, 1, r, c, finalRot));
          uiHooks.sfx.buy?.();
        }
      }
      state.selection = null; recalcStats(true); savePrepCheckpoint(); uiHooks.renderPrepScreen();
      return;
    }
  }
  uiHooks.renderPrepScreen();
}

export function handleGridCellClick(r, c) {
  if (!state.unlocked[r][c]) {
    if (isCellUnlockable(r, c)) {
      state.unlocked[r][c] = true; state.unlockPoints--;
      uiHooks.sfx.buy?.(); uiHooks.showToast(`🔓 가방 칸 개방! (남은 포인트 ${state.unlockPoints})`);
      savePrepCheckpoint(); uiHooks.renderPrepScreen();
    } else {
      uiHooks.showToast('🔒 W4부터 웨이브/보스 클리어 시 확장 포인트로 개방됩니다.');
    }
    return;
  }
  const occ = getCellOccupant(r, c);
  const mythicCnt = getOwnedMythicCount();

  if (state.selection && state.selection.kind === 'shop') {
    const s = state.shop[state.selection.idx];
    if (!s || s.sold) { state.selection = null; uiHooks.renderPrepScreen(); return; }
    if (occ) {
      const evo = evaluateRecipeMatch({ id: s.id, star: 1 }, occ, mythicCnt);
      if (evo || (occ.id === s.id && occ.star === 1)) {
        tryMergeOrEvolveOnBagItem({ id: s.id, star: 1 }, occ, () => { s.sold = true; s.locked = false; }, s.cost);
        return;
      }
    } else if (canPlaceItem(s.id, r, c, 0)) {
      if (state.gold < s.cost) { uiHooks.showToast(`골드 부족 (필요 ${s.cost}G)`); return; }
      state.gold -= s.cost; s.sold = true; s.locked = false;
      state.bagItems.push(makeItem(s.id, 1, r, c, 0));
      uiHooks.sfx.buy?.(); state.selection = null; recalcStats(true); savePrepCheckpoint(); uiHooks.renderPrepScreen();
      return;
    }
    state.selection = occ ? { kind:'bag', uid: occ.uid } : null;
    uiHooks.renderPrepScreen(); return;
  }

  if (state.selection && state.selection.kind === 'bag') {
    const src = state.bagItems.find(x => x.uid === state.selection.uid);
    if (!src) { state.selection = null; uiHooks.renderPrepScreen(); return; }
    if (occ && occ.uid === src.uid) { rotateSelectedItem(); return; }
    if (occ) {
      if (tryMergeOrEvolveOnBagItem(src, occ, () => { state.bagItems = state.bagItems.filter(x => x.uid !== src.uid); })) return;
      state.selection = { kind:'bag', uid: occ.uid }; uiHooks.renderPrepScreen(); return;
    }
    if (canPlaceItem(src.id, r, c, src.rot, src.uid)) {
      src.r = r; src.c = c; uiHooks.sfx.hit?.();
      state.selection = null; recalcStats(true); savePrepCheckpoint(); uiHooks.renderPrepScreen();
    } else if (canPlaceItem(src.id, r, c, (src.rot + 1) % 4, src.uid)) {
      src.r = r; src.c = c; src.rot = (src.rot + 1) % 4; uiHooks.sfx.hit?.();
      uiHooks.showToast('↻ 빈칸에 맞춰 자동 회전 배치!');
      state.selection = null; recalcStats(true); savePrepCheckpoint(); uiHooks.renderPrepScreen();
    } else uiHooks.showToast('여기에 놓을 수 없습니다.');
    return;
  }

  if (state.selection && state.selection.kind === 'temp') {
    const src = state.temp[state.selection.idx];
    if (!src) { state.selection = null; uiHooks.renderPrepScreen(); return; }
    if (occ) {
      if (tryMergeOrEvolveOnBagItem(src, occ, () => { state.temp[state.selection.idx] = null; })) return;
      state.selection = { kind:'bag', uid: occ.uid }; uiHooks.renderPrepScreen(); return;
    }
    if (canPlaceItem(src.id, r, c, src.rot || 0)) {
      src.r = r; src.c = c; state.bagItems.push(src); state.temp[state.selection.idx] = null;
      uiHooks.sfx.hit?.(); state.selection = null; recalcStats(true); savePrepCheckpoint(); uiHooks.renderPrepScreen();
    } else if (canPlaceItem(src.id, r, c, ((src.rot || 0) + 1) % 4)) {
      src.r = r; src.c = c; src.rot = ((src.rot || 0) + 1) % 4; state.bagItems.push(src); state.temp[state.selection.idx] = null;
      uiHooks.sfx.hit?.(); state.selection = null; recalcStats(true); savePrepCheckpoint(); uiHooks.renderPrepScreen();
    } else uiHooks.showToast('공간이 부족합니다!');
    return;
  }

  if (occ) { state.selection = { kind:'bag', uid: occ.uid }; uiHooks.renderPrepScreen(); }
}

export function handleTempSlotClick(idx) {
  if (idx >= getActiveTempSlotCount()) {
    uiHooks.showToast('🔒 웨이브가 진행되면 추가 대기칸이 개방됩니다.');
    return;
  }
  const occ = state.temp[idx];
  if (state.selection && state.selection.kind === 'bag') {
    const src = state.bagItems.find(x => x.uid === state.selection.uid);
    if (src && !occ) {
      state.bagItems = state.bagItems.filter(x => x.uid !== src.uid);
      state.temp[idx] = src; uiHooks.sfx.hit?.();
      state.selection = null; recalcStats(true); savePrepCheckpoint(); uiHooks.renderPrepScreen();
      return;
    }
  }
  if (state.selection && state.selection.kind === 'temp' && state.selection.idx === idx) { rotateSelectedItem(); return; }
  if (occ) { state.selection = { kind:'temp', idx }; uiHooks.renderPrepScreen(); }
  else { state.selection = null; uiHooks.renderPrepScreen(); }
}