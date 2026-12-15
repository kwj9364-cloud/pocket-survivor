// ============================================================================
// js/bag-shop.js - 자유배치 진형판 · 보류창고 · 상점 · 연마 · 합성/진화 · 생산
// ============================================================================

import {
  START_GOLD, START_POP, SAVE_KEY, MAX_MYTHICS_PER_RUN, calcPopUpgradeCost,
  getFreeItemDims, TIERS, SYNERGIES, CHARACTERS, WEAPONS_LIST, RELICS_LIST,
  ITEMS_BY_ID, RECIPES, MERC_MATERIAL_IDS, evaluateRecipeMatch, findRecipeMaterials
} from './data.js';
import { SpriteEngine } from './sprites.js';

const $ = id => document.getElementById(id);

export const MAX_FORGE_LV = 5;
export function calcForgeCost(forgeLv = 0) {
  return 8 + forgeLv * 6;
}

export const state = {
  phase: 'TITLE',
  paused: false,
  selectedCharId: 'adventurer',
  wave: 1,
  gold: START_GOLD,
  rerollCost: 2,
  freeRerolls: 0,
  kills: 0,
  shopPity: 0,
  maxPop: START_POP,
  popUpgradedThisRound: false,
  permDmgBonus: 0,
  prepTab: 'syn',
  lastWaveReport: null,
  pendingMilestone: false,
  pendingWaveClearModal: false,
  bagItems: [],      // 전투 진형판: { uid, id, star, rot, evoTier, forgeLv, savedGold, xPct, yPct }
  storageItems: [],  // 보류 창고 (무제한): { uid, id, star, rot, evoTier, forgeLv, savedGold, xPct, yPct }
  shop: [],
  selection: null,   // { kind:'bag'|'storage'|'shop', uid?, idx? }
  drag: null,
  nextUid: 1,
  waveDmgMap: new Map(),
  totalRunDmgMap: new Map(),
  stats: {},
  player: { x:384, y:235, vx:0, vy:0, hp:105, maxHp:105, spd:106, facing:1, invuln:0, walkT:0, moving:false, hasteT:0, revived:false },
  saveData: { archive: { bestWave:0, totalKills:0, clears:0, discovered:[], usedCounts:{} }, checkpoint: null }
};

let hooks = {
  showToast: () => {},
  triggerGoldFlash: () => {},
  sfx: { hit:()=>{}, shoot:()=>{}, slash:()=>{}, coin:()=>{}, buy:()=>{}, merge:()=>{}, evolve:()=>{}, hurt:()=>{}, rush:()=>{}, boss:()=>{}, snap:()=>{} },
  renderPrepScreen: () => {},
  renderBuffLinesSvg: () => {}
};
export function bindBagShopHooks(h) { hooks = { ...hooks, ...h }; }
export function computeRelicBuffLinksForList(itemsList) {
  const links = [];
  const arenaEl = $('arenaBoard');
  const rect = arenaEl ? arenaEl.getBoundingClientRect() : null;
  const bw = (rect && rect.width > 40) ? rect.width : 420;
  const bh = (rect && rect.height > 40) ? rect.height : 310;

  itemsList.forEach(relic => {
    const rDef = ITEMS_BY_ID[relic.id];
    if (!rDef || rDef.type !== 'relic' || !rDef.dirBuff) return;
    const rx = (relic.xPct / 100) * bw;
    const ry = (relic.yPct / 100) * bh;
    const rDim = getFreeItemDims(rDef.shape, relic.rot || 0);
    const maxCnt = rDef.maxTargets || 2;
    const candidates = [];

    itemsList.forEach(target => {
      if (target.uid === relic.uid) return;
      const tDef = ITEMS_BY_ID[target.id];
      if (!tDef) return;

      let kind = null;
      if (rDef.dirBuff.copyRight && (tDef.type === 'weapon' || tDef.allyType)) {
        kind = 'amp';
      } else if (rDef.dirBuff.ampRelic && tDef.type === 'relic') {
        kind = 'amp';
      } else if (tDef.type === 'weapon') {
        if (rDef.dirBuff.onlyRanged && tDef.style === 'melee') return;
        if (rDef.dirBuff.onlyMelee && tDef.style !== 'melee') return;
        kind = 'buff';
      } else {
        return;
      }

      const tx = (target.xPct / 100) * bw;
      const ty = (target.yPct / 100) * bh;
      const tDim = getFreeItemDims(tDef.shape, target.rot || 0);
      const dx = tx - rx;
      const dy = ty - ry;
      if (!matchesRelicDirectionPx(rDef.dirType || 'cross', dx, dy, rDim, tDim)) return;

      candidates.push({ from: relic, to: target, kind, dist: Math.hypot(dx, dy) });
    });

    candidates.sort((a, b) => a.dist - b.dist);
    candidates.slice(0, maxCnt).forEach(c => links.push({ from: c.from, to: c.to, kind: c.kind }));
  });
  return links;
}

export function getRelicBuffLinks() {
  return computeRelicBuffLinksForList(state.bagItems);
}

export const getOwnedMythicCount = () => {
  const bagM = state.bagItems.filter(it => ITEMS_BY_ID[it.id]?.tier === 'mythic').length;
  const storM = state.storageItems.filter(it => ITEMS_BY_ID[it.id]?.tier === 'mythic').length;
  return bagM + storM;
};

export function getAllOwnedEntries() {
  const entries = [];
  state.bagItems.forEach(it => entries.push({ kind:'bag', uid:it.uid, key:`bag_${it.uid}`, item:it }));
  state.storageItems.forEach(it => entries.push({ kind:'storage', uid:it.uid, key:`storage_${it.uid}`, item:it }));
  return entries;
}

export function recordDiscovery(id, isUsed = false) {
  if (!id || !ITEMS_BY_ID[id]) return;
  if (!state.saveData.archive.discovered.includes(id)) state.saveData.archive.discovered.push(id);
  if (isUsed) {
    if (!state.saveData.archive.usedCounts) state.saveData.archive.usedCounts = {};
    state.saveData.archive.usedCounts[id] = (state.saveData.archive.usedCounts[id] || 0) + 1;
  }
}

export function findFreeBoardSpot(boardKind = 'bag', itemId = 'iron_sword', rot = 0) {
  const list = boardKind === 'bag' ? state.bagItems : state.storageItems;
  const cols = [16, 30, 44, 58, 72, 85];
  const rows = boardKind === 'bag' ? [22, 49, 76] : [28, 72];
  for (const y of rows) {
    for (const x of cols) {
      const occupied = list.some(it => Math.abs(it.xPct - x) < 11 && Math.abs(it.yPct - y) < 16);
      if (!occupied) return { xPct: x, yPct: y };
    }
  }
  return {
    xPct: clamp(18 + ((list.length * 17) % 66), 14, 86),
    yPct: clamp(24 + ((list.length * 23) % 54), 20, 80)
  };
}

export function makeItem(id, star = 1, xPct = 50, yPct = 50, rot = 0, evoTier = 0, forgeLv = 0, savedGold = 0) {
  recordDiscovery(id, true);
  return {
    uid: state.nextUid++, id, star, rot, evoTier,
    forgeLv: Math.max(0, Math.min(MAX_FORGE_LV, forgeLv || 0)),
    savedGold: Math.max(0, savedGold || 0),
    xPct, yPct
  };
}

export function grantItemToBagOrStorage(itemId, star = 1, evoTier = 0, forgeLv = 0) {
  const def = ITEMS_BY_ID[itemId];
  if (!def) return false;
  if (getUsedPop() + (def.popCost || 1) <= state.maxPop) {
    const spot = findFreeBoardSpot('bag', itemId, 0);
    state.bagItems.push(makeItem(itemId, star, spot.xPct, spot.yPct, 0, evoTier, forgeLv));
  } else {
    const spot = findFreeBoardSpot('storage', itemId, 0);
    state.storageItems.push(makeItem(itemId, star, spot.xPct, spot.yPct, 0, evoTier, forgeLv));
  }
  return true;
}

export function buyPopUpgrade() {
  if (state.phase !== 'PREP') return false;
  if (state.popUpgradedThisRound) {
    hooks.showToast('이번 라운드 인구수 증설을 이미 완료했습니다!');
    return false;
  }
  const cost = calcPopUpgradeCost(state.wave);
  if (state.gold < cost) {
    hooks.showToast(`골드 부족! (필요 ${cost}G · 돈템 빌드로 골드를 모아보세요)`);
    return false;
  }
  state.gold -= cost;
  state.maxPop += 1;
  state.popUpgradedThisRound = true;
  hooks.sfx.evolve();
  hooks.triggerGoldFlash(`👥 최대 인구수 +1 증설! (현재 최대 ${state.maxPop})`);
  savePrepCheckpoint();
  hooks.renderPrepScreen();
  return true;
}

export function forgeSelectedWeapon() {
  if (state.phase !== 'PREP' || !state.selection) return false;
  const list = state.selection.kind === 'bag' ? state.bagItems : (state.selection.kind === 'storage' ? state.storageItems : null);
  if (!list) return false;
  const it = list.find(x => x.uid === state.selection.uid);
  const def = it ? ITEMS_BY_ID[it.id] : null;
  if (!it || !def || def.type !== 'weapon') {
    hooks.showToast('🔨 무기만 대장간 연마가 가능합니다!');
    return false;
  }
  const curLv = it.forgeLv || 0;
  if (curLv >= MAX_FORGE_LV) {
    hooks.showToast(`🔨 [${def.name}]은(는) 이미 최고 연마(+${MAX_FORGE_LV}) 상태입니다!`);
    return false;
  }
  const cost = calcForgeCost(curLv);
  if (state.gold < cost) {
    hooks.showToast(`골드 부족! (연마 비용 ${cost}G)`);
    return false;
  }
  state.gold -= cost;
  it.forgeLv = curLv + 1;
  hooks.sfx.evolve();
  hooks.triggerGoldFlash(`🔨 [${def.name} +${it.forgeLv}] 연마 성공! (공 +12% · 공속 +4%)`);
  recalcStats(true);
  savePrepCheckpoint();
  hooks.renderPrepScreen();
  return true;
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
      if (p.checkpoint && p.checkpoint.freeMode === true) {
        state.saveData.checkpoint = p.checkpoint;
      } else {
        state.saveData.checkpoint = null;
      }
    }
  } catch (_) {}
}

export function persistSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state.saveData)); } catch (_) {}
}

export function savePrepCheckpoint() {
  state.saveData.checkpoint = {
    freeMode: true,
    charId: state.selectedCharId, wave: state.wave, gold: state.gold,
    rerollCost: state.rerollCost, freeRerolls: state.freeRerolls, kills: state.kills,
    shopPity: state.shopPity, maxPop: state.maxPop,
    popUpgradedThisRound: state.popUpgradedThisRound,
    permDmgBonus: state.permDmgBonus, hp: state.player.hp,
    bagItems: state.bagItems.map(it => ({ id:it.id, star:it.star, rot:it.rot || 0, evoTier:it.evoTier || 0, forgeLv:it.forgeLv || 0, savedGold:it.savedGold || 0, xPct:it.xPct, yPct:it.yPct })),
    storageItems: state.storageItems.map(it => ({ id:it.id, star:it.star, rot:it.rot || 0, evoTier:it.evoTier || 0, forgeLv:it.forgeLv || 0, savedGold:it.savedGold || 0, xPct:it.xPct, yPct:it.yPct })),
    shop: state.shop.map(s => ({ ...s }))
  };
  persistSave();
}

export function processWaveEndEconomyAndProducers() {
  const producedNames = [];
  let piggyInterestTotal = 0;

  state.bagItems.forEach(it => {
    const def = ITEMS_BY_ID[it.id];
    if (!def) return;

    if (def.gimmick === 'fat_piggy') {
      const interest = Math.max(2, Math.round(state.gold * 0.25));
      it.savedGold = (it.savedGold || 0) + interest;
      piggyInterestTotal += interest;
    }

    if (Array.isArray(def.produces) && def.produces.length && state.storageItems.length < 32) {
      let pickId = def.produces[Math.floor(Math.random() * def.produces.length)];
      if (Array.isArray(def.prodWeights) && def.prodWeights.length === def.produces.length) {
        const sum = def.prodWeights.reduce((a, b) => a + b, 0);
        let r = Math.random() * sum;
        for (let i = 0; i < def.produces.length; i++) {
          r -= def.prodWeights[i];
          if (r <= 0) { pickId = def.produces[i]; break; }
        }
      }
      const pDef = ITEMS_BY_ID[pickId];
      if (pDef) {
        const spot = findFreeBoardSpot('storage', pickId, 0);
        state.storageItems.push(makeItem(pickId, 1, spot.xPct, spot.yPct, 0));
        producedNames.push(pDef.name);
      }
    }
  });

  return { producedNames, piggyInterestTotal };
}

function matchesRelicDirectionPx(dirType, dx, dy, rDim, tDim) {
  if (dirType === 'rowR') return dx > 6 && Math.abs(dy) <= Math.max(rDim.h, tDim.h) * 0.65;
  if (dirType === 'rowL') return dx < -6 && Math.abs(dy) <= Math.max(rDim.h, tDim.h) * 0.65;

  const gapX = Math.max(0, Math.abs(dx) - (rDim.w + tDim.w) / 2);
  const gapY = Math.max(0, Math.abs(dy) - (rDim.h + tDim.h) / 2);
  const edgeDist = Math.hypot(gapX, gapY);
  if (edgeDist > 14) return false;

  const halfSumW = (rDim.w + tDim.w) * 0.45;
  const halfSumH = (rDim.h + tDim.h) * 0.45;
  if (dirType === 'ring8') return true;
  if (dirType === 'up') return dy < -4 && Math.abs(dx) <= halfSumW;
  if (dirType === 'down') return dy > 4 && Math.abs(dx) <= halfSumW;
  if (dirType === 'lr') return Math.abs(dx) > 4 && Math.abs(dy) <= halfSumH;
  if (dirType === 'ud') return Math.abs(dy) > 4 && Math.abs(dx) <= halfSumW;
  if (dirType === 'cross') return Math.abs(dx) <= halfSumW || Math.abs(dy) <= halfSumH;
  if (dirType === 'diag') return Math.abs(dx) > (rDim.w + tDim.w) * 0.25 && Math.abs(dy) > (rDim.h + tDim.h) * 0.25;
  return true;
}

export function getRelicBuffLinks() {
  const links = [];
  const arenaEl = $('arenaBoard');
  const rect = arenaEl ? arenaEl.getBoundingClientRect() : null;
  const bw = (rect && rect.width > 40) ? rect.width : 420;
  const bh = (rect && rect.height > 40) ? rect.height : 310;

  state.bagItems.forEach(relic => {
    const rDef = ITEMS_BY_ID[relic.id];
    if (!rDef || rDef.type !== 'relic' || !rDef.dirBuff) return;
    const rx = (relic.xPct / 100) * bw;
    const ry = (relic.yPct / 100) * bh;
    const rDim = getFreeItemDims(rDef.shape, relic.rot || 0);
    const maxCnt = rDef.maxTargets || 2;
    const candidates = [];

    state.bagItems.forEach(target => {
      if (target.uid === relic.uid) return;
      const tDef = ITEMS_BY_ID[target.id];
      if (!tDef) return;

      let kind = null;
      if (rDef.dirBuff.copyRight && (tDef.type === 'weapon' || tDef.allyType)) {
        kind = 'amp';
      } else if (rDef.dirBuff.ampRelic && tDef.type === 'relic') {
        kind = 'amp';
      } else if (tDef.type === 'weapon') {
        if (rDef.dirBuff.onlyRanged && tDef.style === 'melee') return;
        if (rDef.dirBuff.onlyMelee && tDef.style !== 'melee') return;
        kind = 'buff';
      } else {
        return;
      }

      const tx = (target.xPct / 100) * bw;
      const ty = (target.yPct / 100) * bh;
      const tDim = getFreeItemDims(tDef.shape, target.rot || 0);
      const dx = tx - rx;
      const dy = ty - ry;
      if (!matchesRelicDirectionPx(rDef.dirType || 'cross', dx, dy, rDim, tDim)) return;

      candidates.push({ from: relic, to: target, kind, dist: Math.hypot(dx, dy) });
    });

    candidates.sort((a, b) => a.dist - b.dist);
    candidates.slice(0, maxCnt).forEach(c => links.push({ from: c.from, to: c.to, kind: c.kind }));
  });
  return links;
}

export function recalcStats(keepHpRatio = true) {
  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  const prevRatio = state.player.maxHp > 0 ? clamp(state.player.hp / state.player.maxHp, 0, 1) : 1;

  const st = {
    maxHp: ch.hp, spd: ch.spd, armor: ch.armor || 0, waveHeal: 0, dmgPct: state.permDmgBonus, cdrPct: 0,
    crit: 0.05 + (ch.critBonus || 0), critDmg: 1.75, lifesteal: 0, goldBonus: (ch.goldMult || 1) - 1, luck: 0, rerollDisc: 0,
    rngPct: 0, aoePct: 0, elemDmgPct: 0, spdPct: 0, buffDur: 0,
    bonusProj: 0, pierce: 0, knockback: 1.0,
    gimmicks: new Set(),
    synCounts: {}, synLevels: {}, slotBuffs: new Map(), buffLinks: [], relicLinkCounts: new Map()
  };
  Object.keys(SYNERGIES).forEach(k => { st.synCounts[k] = 0; st.synLevels[k] = 0; });

  const uniqueSynIds = new Map();
  state.bagItems.forEach(it => {
    const def = ITEMS_BY_ID[it.id];
    if (!def) return;
    if (def.gimmick) st.gimmicks.add(def.gimmick);
    if (def.gimmick === 'archer_mark') { st.pierce += 2; st.critDmg += 0.45; }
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

  const links = getRelicBuffLinks();
  st.buffLinks = links;
  links.forEach(l => {
    st.relicLinkCounts.set(l.from.uid, (st.relicLinkCounts.get(l.from.uid) || 0) + 1);
  });

  const relicAmpMap = new Map();
  links.filter(l => l.kind === 'amp').forEach(l => {
    const rDef = ITEMS_BY_ID[l.from.id];
    if (!rDef || !rDef.dirBuff || !rDef.dirBuff.ampRelic) return;
    const m = l.from.star === 1 ? 1.0 : (l.from.star === 2 ? 1.45 : 2.0);
    relicAmpMap.set(l.to.uid, (relicAmpMap.get(l.to.uid) || 1) + (rDef.dirBuff.ampRelic - 1) * m);
  });

  links.filter(l => l.kind === 'buff').forEach(l => {
    const rDef = ITEMS_BY_ID[l.from.id];
    const starM = l.from.star === 1 ? 1.0 : (l.from.star === 2 ? 1.65 : 2.40);
    const ampM = relicAmpMap.get(l.from.uid) || 1.0;
    const sb = st.slotBuffs.get(l.to.uid);
    if (!sb) return;
    if (rDef.dirBuff.dmgPct) sb.dmgPct += rDef.dirBuff.dmgPct * starM * ampM;
    if (rDef.dirBuff.cdrPct) sb.cdrPct += rDef.dirBuff.cdrPct * starM * ampM;
    if (rDef.dirBuff.crit)   sb.crit += rDef.dirBuff.crit * starM * ampM;
    if (rDef.dirBuff.vamp)   sb.vamp += rDef.dirBuff.vamp * starM * ampM;
    if (rDef.dirBuff.bonusProj) sb.bonusProj += rDef.dirBuff.bonusProj;
  });

  state.stats = st;
  state.player.maxHp = Math.max(40, Math.round(st.maxHp));
  state.player.spd = Math.round(st.spd * (1 + st.spdPct));
  state.player.hp = keepHpRatio ? clamp(Math.round(state.player.maxHp * prevRatio), 1, state.player.maxHp) : state.player.maxHp;
}

// ============================================================================
// 상점 시스템
// ============================================================================
export function getShopSlotCount() {
  return 3;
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
  const hasMerc = [...state.bagItems, ...state.storageItems].some(x => x.id === 'r_merc_contract');
  if (hasMerc && Math.random() < 0.55) {
    const mercPool = [...WEAPONS_LIST, ...RELICS_LIST].filter(x =>
      MERC_MATERIAL_IDS.has(x.id) && x.shopPool !== false && !x.evoOnly && (state.wave >= 8 || x.tier !== 'legendary')
    );
    if (mercPool.length) return mercPool[Math.floor(Math.random() * mercPool.length)];
  }

  const w = getTierWeights(state.wave, state.stats.luck || 0);
  if (forceRarePlus) { w.rare += w.common; w.common = 0; }
  const r = Math.random();
  let tier = 'common';
  if (r < w.common) tier = 'common';
  else if (r < w.common + w.rare) tier = 'rare';
  else if (r < w.common + w.rare + w.unique) tier = 'unique';
  else tier = 'legendary';

  const wantRelic = Math.random() < 0.40;
  const shopFilter = x => x.tier === tier && x.shopPool !== false && !x.evoOnly;
  let pool = (wantRelic ? RELICS_LIST : WEAPONS_LIST).filter(shopFilter);
  if (!pool.length) pool = [...WEAPONS_LIST, ...RELICS_LIST].filter(shopFilter);
  if (!pool.length) pool = WEAPONS_LIST.filter(x => x.tier === 'common');

  const ownedIds = new Set([...state.bagItems, ...state.storageItems].map(x => x.id));
  const weighted = pool.map(it => ({ it, weight: ownedIds.has(it.id) ? 2.1 : 1.0 }));
  const sumW = weighted.reduce((a, b) => a + b.weight, 0);
  let pick = Math.random() * sumW;
  for (const entry of weighted) { pick -= entry.weight; if (pick <= 0) return entry.it; }
  return weighted[0].it;
}

export function rollShop(isFree = false) {
  if (!isFree) {
    if (state.freeRerolls > 0) {
      state.freeRerolls--;
    } else {
      if (state.gold < state.rerollCost) {
        hooks.showToast(`골드가 부족합니다! (리롤 ${state.rerollCost}G)`);
        return false;
      }
      state.gold -= state.rerollCost;
      state.rerollCost = Math.min(12, state.rerollCost + 1);
    }
    hooks.sfx.hit();
  }

  const cnt = getShopSlotCount();
  const nextShop = [];
  for (let i = 0; i < cnt; i++) {
    const prev = state.shop[i];
    if (prev && prev.locked && !prev.sold && ITEMS_BY_ID[prev.id]) {
      nextShop.push({ ...prev });
      continue;
    }
    state.shopPity = (state.shopPity || 0) + 1;
    const forceRare = state.shopPity >= 4;
    if (forceRare) state.shopPity = 0;
    const picked = pickShopPoolItem(forceRare);
    if (picked.tier !== 'common') state.shopPity = 0;
    recordDiscovery(picked.id, false);
    const baseCost = picked.type === 'weapon' ? TIERS[picked.tier].wCost : TIERS[picked.tier].rCost;
    nextShop.push({ id: picked.id, cost: baseCost, sold: false, locked: false });
  }
  state.shop = nextShop;

  if (!isFree) {
    savePrepCheckpoint();
    hooks.renderPrepScreen();
  }
  return true;
}

export function toggleLockShop(idx) {
  const slot = state.shop[idx];
  if (!slot || slot.sold) return;
  slot.locked = !slot.locked;
  hooks.sfx.hit();
  savePrepCheckpoint();
  hooks.renderPrepScreen();
}

function checkVendingFishRefund(cost) {
  const hasFish = state.bagItems.some(it => ITEMS_BY_ID[it.id]?.gimmick === 'vending_fish');
  if (hasFish && Math.random() < 0.25) {
    state.gold += cost;
    hooks.sfx.coin();
    hooks.showToast(`🧲 자판기 낚시 성공! +${cost}G 전액 환급!`);
  }
}

export function buyShopItem(idx) {
  const slot = state.shop[idx];
  if (!slot || slot.sold) return false;
  if (state.gold < slot.cost) { hooks.showToast('골드가 부족합니다!'); return false; }

  const def = ITEMS_BY_ID[slot.id];
  state.gold -= slot.cost;
  slot.sold = true;
  slot.locked = false;

  if (getUsedPop() + (def.popCost || 1) <= state.maxPop) {
    const spot = findFreeBoardSpot('bag', slot.id, 0);
    const created = makeItem(slot.id, 1, spot.xPct, spot.yPct, 0);
    state.bagItems.push(created);
    state.selection = { kind:'bag', uid:created.uid };
  } else {
    const spot = findFreeBoardSpot('storage', slot.id, 0);
    const created = makeItem(slot.id, 1, spot.xPct, spot.yPct, 0);
    state.storageItems.push(created);
    state.selection = { kind:'storage', uid:created.uid };
    hooks.showToast(`🎒 인구수가 가득 차 [${def.name}]을(를) 보류 창고로 보냈습니다!`);
  }

  hooks.sfx.buy();
  checkVendingFishRefund(slot.cost);
  recalcStats(true);
  savePrepCheckpoint();
  hooks.renderPrepScreen();
  return true;
}

function resolveProbResult(evo) {
  if (!Array.isArray(evo.probRes) || !evo.probRes.length) return { id: evo.id, lucky: false };
  let r = Math.random();
  for (const entry of evo.probRes) {
    r -= entry.chance;
    if (r <= 0) return { id: entry.id, lucky: entry.chance <= 0.20 };
  }
  return { id: evo.probRes[evo.probRes.length - 1].id, lucky: false };
}

export function executeMerge(sourceItem, targetItem) {
  const def = ITEMS_BY_ID[targetItem.id];
  targetItem.star += 1;
  targetItem.evoTier = Math.max(targetItem.evoTier || 0, sourceItem?.evoTier || 0);
  targetItem.forgeLv = Math.max(targetItem.forgeLv || 0, sourceItem?.forgeLv || 0);
  hooks.sfx.merge();
  hooks.triggerGoldFlash(`⭐ ${def.name} ★${targetItem.star} 등급업!`);
}

function consumeOwnedEntry(entry) {
  if (!entry) return;
  if (entry.kind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== entry.uid);
  else if (entry.kind === 'storage') state.storageItems = state.storageItems.filter(x => x.uid !== entry.uid);
}

export function executeEvolutionOnBoard(targetBoardKind, targetItem, evo, sourceItem = null) {
  const resolved = resolveProbResult(evo);
  const resDef = ITEMS_BY_ID[resolved.id];
  const oldX = targetItem.xPct, oldY = targetItem.yPct, oldRot = targetItem.rot || 0;
  const inheritedForge = Math.max(
    targetItem.forgeLv || 0,
    sourceItem?.forgeLv || 0,
    evo.thirdEntry?.item?.forgeLv || 0
  );

  if (targetBoardKind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== targetItem.uid);
  else state.storageItems = state.storageItems.filter(x => x.uid !== targetItem.uid);
  if (evo.thirdEntry) consumeOwnedEntry(evo.thirdEntry);

  const star = evo.inheritedStar || 1;
  const evoTier = evo.evoTier || 1;
  const created = makeItem(resolved.id, star, oldX, oldY, oldRot, evoTier, resDef.type === 'weapon' ? inheritedForge : 0);

  if (targetBoardKind === 'bag' && getUsedPop() + (resDef.popCost || 1) <= state.maxPop) {
    state.bagItems.push(created);
    state.selection = { kind:'bag', uid:created.uid };
  } else {
    const spot = findFreeBoardSpot('storage', resolved.id, oldRot);
    created.xPct = spot.xPct; created.yPct = spot.yPct;
    state.storageItems.push(created);
    state.selection = { kind:'storage', uid:created.uid };
  }

  hooks.sfx.evolve();
  const prefix = resolved.lucky ? '🔥 10% 대박 부화!' : (resDef.tier === 'mythic' ? '👑 신화 명작!' : (evoTier >= 2 ? '👑 3재료 명작!' : '🔨 2재료 걸작!'));
  hooks.triggerGoldFlash(`${prefix} [${resDef.name} ★${star}${created.forgeLv ? ` +${created.forgeLv}` : ''}] 완성!`);
}

export function craftRecipeFromModal(recipeIdx) {
  const rec = RECIPES[recipeIdx];
  if (!rec) return false;
  const match = findRecipeMaterials(rec, getAllOwnedEntries(), getOwnedMythicCount());
  if (!match) {
    hooks.showToast('재료가 부족하거나 신화 보유 한도(2개)에 도달했습니다.');
    return false;
  }
  let anchor = null;
  let inheritedForge = 0;
  match.used.forEach(u => {
    if (!anchor && u.kind === 'bag') anchor = { xPct: u.item.xPct, yPct: u.item.yPct, rot: u.item.rot || 0 };
    inheritedForge = Math.max(inheritedForge, u.item.forgeLv || 0);
    consumeOwnedEntry(u);
  });

  const resolved = resolveProbResult(match);
  const resDef = ITEMS_BY_ID[resolved.id];
  const fLv = resDef.type === 'weapon' ? inheritedForge : 0;
  if (getUsedPop() + (resDef.popCost || 1) <= state.maxPop) {
    const pos = anchor || findFreeBoardSpot('bag', resolved.id, 0);
    const created = makeItem(resolved.id, match.inheritedStar, pos.xPct, pos.yPct, pos.rot || 0, match.evoTier, fLv);
    state.bagItems.push(created);
    state.selection = { kind:'bag', uid:created.uid };
  } else {
    const pos = findFreeBoardSpot('storage', resolved.id, 0);
    const created = makeItem(resolved.id, match.inheritedStar, pos.xPct, pos.yPct, 0, match.evoTier, fLv);
    state.storageItems.push(created);
    state.selection = { kind:'storage', uid:created.uid };
  }

  hooks.sfx.evolve();
  const prefix = resolved.lucky ? '🔥 10% 대박 부화!' : (match.isMythic ? '👑 신화 명작!' : (match.evoTier >= 2 ? '👑 3재료 명작!' : '🔨 2재료 걸작!'));
  hooks.triggerGoldFlash(`${prefix} [${resDef.name} ★${match.inheritedStar}${fLv ? ` +${fLv}` : ''}] 완성!`);
  recalcStats(true);
  savePrepCheckpoint();
  hooks.renderPrepScreen();
  return true;
}

// ============================================================================
// 자유 드래그 · 회전 · 자석 밀착 스냅 엔진
// ============================================================================
export function cancelActiveDrag() {
  state.drag = null;
  if ($('dragGhost')) $('dragGhost').classList.add('hidden');
  if ($('arenaSnapGuide')) $('arenaSnapGuide').classList.add('hidden');
  if ($('storageSnapGuide')) $('storageSnapGuide').classList.add('hidden');
  hooks.renderBuffLinesSvg();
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
  const list = state.selection.kind === 'bag' ? state.bagItems : (state.selection.kind === 'storage' ? state.storageItems : null);
  if (!list) return;
  const it = list.find(x => x.uid === state.selection.uid);
  const def = it ? ITEMS_BY_ID[it.id] : null;
  if (!it || !def || def.shape === '1x1') return;
  it.rot = ((it.rot || 0) + 1) % 4;
  hooks.sfx.hit();
  savePrepCheckpoint();
  hooks.renderPrepScreen();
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
    active: false, hoverBoard: null, snapResult: null, wasSnapped: false, previewLinks: null
  };
}

export function renderDragGhost() {
  const ghost = $('dragGhost');
  if (!ghost || !state.drag || !state.drag.active) {
    if (ghost) ghost.classList.add('hidden');
    return;
  }
  const def = ITEMS_BY_ID[state.drag.item.id];
  if (!def) return;
  const dim = getFreeItemDims(def.shape, state.drag.rot || 0);
  const rawSpr = SpriteEngine.getItemSprite(state.drag.item.id);
  const rotSpr = SpriteEngine.getRotatedSprite(rawSpr, state.drag.rot || 0);

  ghost.innerHTML = '';
  ghost.classList.remove('hidden');
  ghost.style.left = `${state.drag.curX}px`;
  ghost.style.top = `${state.drag.curY}px`;
  ghost.style.width = `${dim.w}px`;
  ghost.style.height = `${dim.h}px`;

  const box = document.createElement('div');
  box.className = `free-token-body ${TIERS[def.tier].cls} opacity-90 shadow-lg p-1`;
  if (def.shape === 'L') box.style.clipPath = 'polygon(0 0, 54% 0, 54% 52%, 100% 52%, 100% 100%, 0 100%)';

  const c = document.createElement('canvas');
  c.className = 'px';
  c.width = rotSpr.width; c.height = rotSpr.height;
  c.style.width = '88%'; c.style.height = '88%'; c.style.objectFit = 'contain';
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(rotSpr, 0, 0);
  box.appendChild(c);
  ghost.appendChild(box);
}

function computeBoardSnap(boardEl, list, clientX, clientY, item, rot, ignoreUid) {
  const rect = boardEl.getBoundingClientRect();
  const def = ITEMS_BY_ID[item.id];
  const dim = getFreeItemDims(def.shape, rot);
  const halfW = dim.w / 2, halfH = dim.h / 2;

  let x = clamp(clientX - rect.left, halfW + 4, rect.width - halfW - 4);
  let y = clamp(clientY - rect.top, halfH + 4, rect.height - halfH - 4);

  let overlapTarget = null;
  let bestOverlapDist = Infinity;
  for (const other of list) {
    if (other.uid === ignoreUid) continue;
    const ox = (other.xPct / 100) * rect.width;
    const oy = (other.yPct / 100) * rect.height;
    const oDef = ITEMS_BY_ID[other.id];
    const oDim = getFreeItemDims(oDef.shape, other.rot || 0);
    if (Math.abs(x - ox) < oDim.w * 0.45 && Math.abs(y - oy) < oDim.h * 0.45) {
      const d = Math.hypot(x - ox, y - oy);
      if (d < bestOverlapDist) { bestOverlapDist = d; overlapTarget = other; }
    }
  }

  let snapped = false;
  if (!overlapTarget) {
    const SNAP_GAP = 2;
    const SNAP_THRESHOLD = 22;
    let bestSnapDist = SNAP_THRESHOLD;
    let snapX = x, snapY = y;

    for (const other of list) {
      if (other.uid === ignoreUid) continue;
      const ox = (other.xPct / 100) * rect.width;
      const oy = (other.yPct / 100) * rect.height;
      const oDef = ITEMS_BY_ID[other.id];
      const oDim = getFreeItemDims(oDef.shape, other.rot || 0);

      const candidates = [
        { cx: ox + oDim.w / 2 + halfW + SNAP_GAP, cy: oy },
        { cx: ox - oDim.w / 2 - halfW - SNAP_GAP, cy: oy },
        { cx: ox, cy: oy + oDim.h / 2 + halfH + SNAP_GAP },
        { cx: ox, cy: oy - oDim.h / 2 - halfH - SNAP_GAP },
        { cx: ox + oDim.w / 2 + halfW + SNAP_GAP, cy: oy + oDim.h / 2 + halfH + SNAP_GAP },
        { cx: ox - oDim.w / 2 - halfW - SNAP_GAP, cy: oy + oDim.h / 2 + halfH + SNAP_GAP },
        { cx: ox + oDim.w / 2 + halfW + SNAP_GAP, cy: oy - oDim.h / 2 - halfH - SNAP_GAP },
        { cx: ox - oDim.w / 2 - halfW - SNAP_GAP, cy: oy - oDim.h / 2 - halfH - SNAP_GAP }
      ];
      for (const cand of candidates) {
        if (cand.cx < halfW + 4 || cand.cx > rect.width - halfW - 4 || cand.cy < halfH + 4 || cand.cy > rect.height - halfH - 4) continue;
        const d = Math.hypot(x - cand.cx, y - cand.cy);
        if (d < bestSnapDist) {
          bestSnapDist = d;
          snapX = cand.cx;
          snapY = cand.cy;
          snapped = true;
        }
      }
    }
    if (snapped) { x = snapX; y = snapY; }
  }

  return {
    x, y, w: dim.w, h: dim.h,
    xPct: (x / Math.max(1, rect.width)) * 100,
    yPct: (y / Math.max(1, rect.height)) * 100,
    snapped,
    overlapTarget
  };
}

export function updateDragPreview() {
  const aGuide = $('arenaSnapGuide');
  const sGuide = $('storageSnapGuide');
  if (aGuide) aGuide.classList.add('hidden');
  if (sGuide) sGuide.classList.add('hidden');
  if (!state.drag || !state.drag.active) return;

  state.drag.hoverBoard = null;
  state.drag.snapResult = null;
  state.drag.previewLinks = null;

  const arenaEl = $('arenaBoard');
  const storageEl = $('storageBoard');
  const aRect = arenaEl?.getBoundingClientRect();
  const sRect = storageEl?.getBoundingClientRect();

  const inside = (rect) => rect && state.drag.curX >= rect.left && state.drag.curX <= rect.right && state.drag.curY >= rect.top && state.drag.curY <= rect.bottom;

  let boardKind = null, boardEl = null, guideEl = null, list = null;
  if (inside(aRect)) { boardKind = 'bag'; boardEl = arenaEl; guideEl = aGuide; list = state.bagItems; }
  else if (inside(sRect)) { boardKind = 'storage'; boardEl = storageEl; guideEl = sGuide; list = state.storageItems; }
  if (!boardKind) {
    state.drag.wasSnapped = false;
    hooks.renderBuffLinesSvg();
    return;
  }

  const ignoreUid = state.drag.sourceKind === boardKind ? state.drag.uid : -1;
  const res = computeBoardSnap(boardEl, list, state.drag.curX, state.drag.curY, state.drag.item, state.drag.rot, ignoreUid);
  state.drag.hoverBoard = boardKind;
  state.drag.snapResult = res;

  // 자석 스냅 순간에만 경쾌한 찰칵 효과음 재생
  if (res.snapped && !state.drag.wasSnapped) {
    hooks.sfx.snap();
  }
  state.drag.wasSnapped = !!res.snapped;

  // 진형판 위 드래그 중 실시간 버프선 미리보기 계산
  if (boardKind === 'bag' && !res.overlapTarget) {
    const virtualItem = {
      ...state.drag.item,
      uid: state.drag.uid ?? -999,
      rot: state.drag.rot || 0,
      xPct: res.xPct,
      yPct: res.yPct
    };
    const virtualList = state.bagItems.filter(x => x.uid !== ignoreUid);
    virtualList.push(virtualItem);
    state.drag.previewLinks = computeRelicBuffLinksForList(virtualList);
  }
  hooks.renderBuffLinesSvg();

  if (guideEl) {
    guideEl.classList.remove('hidden');
    guideEl.style.left = `${res.x}px`;
    guideEl.style.top = `${res.y}px`;
    guideEl.style.width = `${res.w}px`;
    guideEl.style.height = `${res.h}px`;

    let borderCls = 'border-emerald-600 bg-emerald-400/25';
    if (res.overlapTarget) {
      const evo = evaluateRecipeMatch(state.drag.item, res.overlapTarget, getOwnedMythicCount(), getAllOwnedEntries());
      if (evo) borderCls = 'border-purple-600 bg-purple-400/35';
      else if (res.overlapTarget.id === state.drag.item.id && res.overlapTarget.star === state.drag.item.star && res.overlapTarget.star < 3) {
        borderCls = 'border-amber-500 bg-amber-300/35';
      } else {
        borderCls = 'border-sky-600 bg-sky-300/25';
      }
    } else if (boardKind === 'bag' && state.drag.sourceKind !== 'bag') {
      const def = ITEMS_BY_ID[state.drag.item.id];
      if (getUsedPop() + (def?.popCost || 1) > state.maxPop) {
        borderCls = 'border-rose-600 bg-rose-400/35';
      }
    }
    guideEl.className = `absolute pointer-events-none border-2 border-dashed z-30 -translate-x-1/2 -translate-y-1/2 ${borderCls}`;
  }
}

export function finishDragSession() {
  const d = state.drag;
  cancelActiveDrag();
  if (!d) return;

  if (!d.active) {
    if (d.sourceKind === 'bag') state.selection = (state.selection?.kind === 'bag' && state.selection.uid === d.uid) ? null : { kind:'bag', uid:d.uid };
    else if (d.sourceKind === 'storage') state.selection = (state.selection?.kind === 'storage' && state.selection.uid === d.uid) ? null : { kind:'storage', uid:d.uid };
    else if (d.sourceKind === 'shop') state.selection = (state.selection?.kind === 'shop' && state.selection.idx === d.idx) ? null : { kind:'shop', idx:d.idx };
    hooks.renderPrepScreen();
    return;
  }

  if (!d.hoverBoard || !d.snapResult) {
    hooks.renderPrepScreen();
    return;
  }

  const targetBoard = d.hoverBoard;
  const res = d.snapResult;
  const def = ITEMS_BY_ID[d.item.id];
  const mythicCnt = getOwnedMythicCount();

  if (res.overlapTarget) {
    const targetIt = res.overlapTarget;
    const evo = evaluateRecipeMatch(d.item, targetIt, mythicCnt, getAllOwnedEntries());
    if (evo) {
      if (d.sourceKind === 'shop') {
        const slot = state.shop[d.idx];
        if (state.gold < slot.cost) { hooks.showToast('골드 부족!'); hooks.renderPrepScreen(); return; }
        state.gold -= slot.cost; slot.sold = true; slot.locked = false;
      } else if (d.sourceKind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== d.uid);
      else if (d.sourceKind === 'storage') state.storageItems = state.storageItems.filter(x => x.uid !== d.uid);

      executeEvolutionOnBoard(targetBoard, targetIt, evo, d.item);
      recalcStats(true); savePrepCheckpoint(); hooks.renderPrepScreen();
      return;
    }

    if (targetIt.id === d.item.id && targetIt.star === d.item.star && targetIt.star < 3) {
      if (d.sourceKind === 'shop') {
        const slot = state.shop[d.idx];
        if (state.gold < slot.cost) { hooks.showToast('골드 부족!'); hooks.renderPrepScreen(); return; }
        state.gold -= slot.cost; slot.sold = true; slot.locked = false;
      } else if (d.sourceKind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== d.uid);
      else if (d.sourceKind === 'storage') state.storageItems = state.storageItems.filter(x => x.uid !== d.uid);

      executeMerge(d.item, targetIt);
      state.selection = { kind: targetBoard, uid: targetIt.uid };
      recalcStats(true); savePrepCheckpoint(); hooks.renderPrepScreen();
      return;
    }
  }

  if (targetBoard === 'bag' && d.sourceKind !== 'bag') {
    const needPop = def?.popCost || 1;
    if (getUsedPop() + needPop > state.maxPop) {
      hooks.showToast(`👥 인구수 부족! (${getUsedPop()}/${state.maxPop} · 필요 ${needPop}) 보류 창고에 보관하세요.`);
      hooks.renderPrepScreen();
      return;
    }
  }

  if (d.sourceKind === 'shop') {
    const slot = state.shop[d.idx];
    if (state.gold < slot.cost) { hooks.showToast('골드 부족!'); hooks.renderPrepScreen(); return; }
    state.gold -= slot.cost; slot.sold = true; slot.locked = false;
    const created = makeItem(d.item.id, 1, res.xPct, res.yPct, d.rot);
    if (targetBoard === 'bag') state.bagItems.push(created);
    else state.storageItems.push(created);
    state.selection = { kind: targetBoard, uid: created.uid };
    hooks.sfx.buy();
    checkVendingFishRefund(slot.cost);
  } else if (d.sourceKind === targetBoard) {
    const list = targetBoard === 'bag' ? state.bagItems : state.storageItems;
    const orig = list.find(x => x.uid === d.uid);
    if (orig) {
      orig.xPct = res.xPct; orig.yPct = res.yPct; orig.rot = d.rot;
      state.selection = { kind: targetBoard, uid: orig.uid };
      hooks.sfx.hit();
    }
  } else {
    const fromList = d.sourceKind === 'bag' ? state.bagItems : state.storageItems;
    const orig = fromList.find(x => x.uid === d.uid);
    if (orig) {
      if (d.sourceKind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== d.uid);
      else state.storageItems = state.storageItems.filter(x => x.uid !== d.uid);
      orig.xPct = res.xPct; orig.yPct = res.yPct; orig.rot = d.rot;
      if (targetBoard === 'bag') state.bagItems.push(orig);
      else state.storageItems.push(orig);
      state.selection = { kind: targetBoard, uid: orig.uid };
      hooks.sfx.hit();
    }
  }

  recalcStats(true);
  savePrepCheckpoint();
  hooks.renderPrepScreen();
}