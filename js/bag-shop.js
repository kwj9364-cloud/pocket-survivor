// ============================================================================
// js/bag-shop.js - v10.10 자유배치 진형판 · 보류창고 · 상점 · 연마 · 합성/진화 · 생산
// ============================================================================

import {
  START_GOLD, START_POP, SAVE_KEY, SAVE_SCHEMA_VERSION, calcPopUpgradeCost,
  getFreeItemDims, TIERS, SYNERGIES, CHARACTERS, WEAPONS_LIST, RELICS_LIST,
  ITEMS_BY_ID, RECIPES, MERC_MATERIAL_IDS, evaluateRecipeMatch, findRecipeMaterials
} from './data.js';
import { SpriteEngine, drawSpriteFit } from './sprites.js';
import {
  ensureAchievementArchive, getAchievementBonuses,
  trackAchievementStat, markAchievementFlag, checkAllAchievements
} from './achievements.js';
import { ANCIENT_RELICS_BY_ID, hasAncientRelic } from './ancient-relics.js';

const $ = id => document.getElementById(id);

export const MAX_FORGE_LV = 5;
export function calcForgeCost(forgeLv = 0) {
  return 10 + forgeLv * 8;
}

export function calcAltarCost(uses = 0) {
  return 18 + uses * 14;
}

export const state = {
  phase: 'TITLE',
  paused: false,
  selectedCharId: 'adventurer',
  wave: 1,
  gold: START_GOLD,
  rerollCost: 3,
  freeRerolls: 0,
  kills: 0,
  shopPity: 0,
  maxPop: START_POP,
  popUpgradedThisRound: false,
  permDmgBonus: 0,
  permHpBonus: 0,
  permCritBonus: 0,
  permCdrBonus: 0,
  altarUses: 0,
  overdriveMode: false,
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
  runTrack: {
    noHitRun: true,
    altarUsed: false,
    popUpgraded: false,
    relicCoins: 0,
    ancientRelics: []
  },
  wanderingShop: { open: false, offers: [] },
  stats: {},
  player: { x:384, y:235, vx:0, vy:0, hp:105, maxHp:105, spd:106, facing:1, invuln:0, walkT:0, moving:false, hasteT:0, revived:false },
  saveData: {
    schemaVersion: SAVE_SCHEMA_VERSION,
    archive: { bestWave:0, totalKills:0, clears:0, discovered:[], itemStage:{}, usedCounts:{}, charStats:{}, achievements:{ unlocked:[], stats:{} } },
    checkpoint: null
  }
};

let hooks = {
  showToast: () => {},
  triggerGoldFlash: () => {},
  onAchievementUnlock: () => {},
  sfx: { hit:()=>{}, shoot:()=>{}, slash:()=>{}, coin:()=>{}, buy:()=>{}, merge:()=>{}, evolve:()=>{}, hurt:()=>{}, rush:()=>{}, boss:()=>{}, snap:()=>{} },
  renderPrepScreen: () => {},
  renderBuffLinesSvg: () => {}
};
export function bindBagShopHooks(h) { hooks = { ...hooks, ...h }; }

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const getEquippedWeapons = () => state.bagItems.filter(it => ITEMS_BY_ID[it.id]?.type === 'weapon');

// 고대유물 [은둔자의 붉은 인장] 반영 실효 최대 인구수
export function getEffectiveMaxPop() {
  const arIds = state.runTrack?.ancientRelics || [];
  if (hasAncientRelic(arIds, 'ar_hermit_seal')) {
    return Math.max(4, Math.floor(state.maxPop * 0.70));
  }
  return state.maxPop;
}

// 에테르 경량 코어 · 발할라의 군기 · 고대유물(빛과 그림자 / 온실 속 화초) 반영 실효 인구수 계산
export function getEffectivePopMap(itemsList = state.bagItems) {
  const map = new Map();
  const arIds = state.runTrack?.ancientRelics || [];
  const hasValhalla = itemsList.some(it => ITEMS_BY_ID[it.id]?.gimmick === 'valhalla_flag');
  const hasLightShadow = hasAncientRelic(arIds, 'ar_light_shadow');
  const hasGreenhouse = hasAncientRelic(arIds, 'ar_greenhouse_plant');
  const links = computeRelicBuffLinksForList(itemsList);
  const discountedUids = new Set();
  links.forEach(l => {
    const rDef = ITEMS_BY_ID[l.from.id];
    if (rDef && rDef.dirBuff && rDef.dirBuff.popDiscount) {
      discountedUids.add(l.to.uid);
    }
  });

  itemsList.forEach(it => {
    const def = ITEMS_BY_ID[it.id];
    let cost = def?.popCost ?? 1;
    if (hasValhalla && def?.allyType) cost = Math.max(1, cost - 1);
    if (hasGreenhouse && def?.allyType) cost = Math.max(1, cost - 1);
    if (hasLightShadow && (it.xPct ?? 50) >= 50) cost = Math.max(0, cost - 1);
    if (discountedUids.has(it.uid)) cost = Math.max(0, cost - 1);
    map.set(it.uid, cost);
  });
  return map;
}

export const getUsedPop = () => {
  const popMap = getEffectivePopMap(state.bagItems);
  let sum = 0;
  popMap.forEach(v => { sum += v; });
  return sum;
};

export function getIncomingPopCost(def) {
  if (!def) return 1;
  const arIds = state.runTrack?.ancientRelics || [];
  let cost = def.popCost ?? 1;
  const hasValhalla = state.bagItems.some(it => ITEMS_BY_ID[it.id]?.gimmick === 'valhalla_flag');
  if (hasValhalla && def.allyType) cost = Math.max(1, cost - 1);
  if (hasAncientRelic(arIds, 'ar_greenhouse_plant') && def.allyType) cost = Math.max(1, cost - 1);
  return cost;
}

export function computeRelicBuffLinksForList(itemsList) {
  const links = [];
  const arenaEl = $('arenaBoard');
  const rect = arenaEl ? arenaEl.getBoundingClientRect() : null;
  const bw = (rect && rect.width > 40) ? rect.width : 420;
  const bh = (rect && rect.height > 40) ? rect.height : 310;
  const hasBrokenMirror = hasAncientRelic(state.runTrack?.ancientRelics || [], 'ar_broken_mirror');

  itemsList.forEach(relic => {
    const rDef = ITEMS_BY_ID[relic.id];
    if (!rDef || rDef.type !== 'relic' || !rDef.dirBuff) return;
    const rx = (relic.xPct / 100) * bw;
    const ry = (relic.yPct / 100) * bh;
    const rDim = getFreeItemDims(rDef.shape, relic.rot || 0);
    const baseMaxCnt = rDef.maxTargets || 2;
    const maxCnt = hasBrokenMirror ? Math.max(1, Math.floor(baseMaxCnt / 2)) : baseMaxCnt;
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
      } else if (tDef.type === 'weapon' || (rDef.id === 'r_yggdrasil' && tDef.allyType)) {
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

// 신화 상한 분리 계산 (무기 최대 2개 / 동료·성물 최대 2개)
export function getOwnedMythicInfo() {
  const all = [...state.bagItems, ...state.storageItems];
  let weapons = 0, allies = 0;
  all.forEach(it => {
    const def = ITEMS_BY_ID[it.id];
    if (!def || def.tier !== 'mythic') return;
    if (def.type === 'weapon') weapons++;
    else allies++;
  });
  return { weapons, allies, total: weapons + allies };
}

export const getOwnedMythicCount = () => getOwnedMythicInfo().total;

// 도감 2단계 해금: stage 1 = 구매/획득 발견, stage 2 = 직접 조합/합성 마스터(★)
export function recordDiscovery(id, isUsed = false, stage = 1) {
  if (!id || !ITEMS_BY_ID[id]) return;
  const arc = state.saveData.archive;
  if (!arc.itemStage) arc.itemStage = {};
  if (!arc.discovered.includes(id)) arc.discovered.push(id);
  const prev = arc.itemStage[id] || 0;
  if (stage > prev) {
    arc.itemStage[id] = stage;
    if (stage >= 2) checkAllAchievements(arc, hooks.onAchievementUnlock);
  }
  if (isUsed) arc.usedCounts[id] = (arc.usedCounts[id] || 0) + 1;
}

export function getCodexItemStage(id) {
  const arc = state.saveData.archive;
  if (arc.itemStage && arc.itemStage[id]) return arc.itemStage[id];
  return arc.discovered.includes(id) ? 1 : 0;
}

export function makeItem(id, star = 1, xPct = 50, yPct = 50, rot = 0, evoTier = 0, forgeLv = 0, savedGold = 0, codexStage = 1, skipDiscovery = false) {
  if (!skipDiscovery) recordDiscovery(id, true, codexStage);
  return { uid: state.nextUid++, id, star, rot, evoTier, forgeLv, savedGold, xPct, yPct };
}

export function getAllOwnedEntries() {
  return [
    ...state.bagItems.map(item => ({ key: `bag_${item.uid}`, kind: 'bag', uid: item.uid, item })),
    ...state.storageItems.map(item => ({ key: `storage_${item.uid}`, kind: 'storage', uid: item.uid, item }))
  ];
}

export function findFreeBoardSpot(boardKind, itemId, rot = 0) {
  const list = boardKind === 'bag' ? state.bagItems : state.storageItems;
  const cols = boardKind === 'bag' ? [18, 34, 50, 66, 82] : [14, 28, 42, 56, 70, 84];
  const rows = boardKind === 'bag' ? [22, 46, 72] : [28, 68];
  let best = { xPct: 50, yPct: 50, minD: -1 };
  for (const yPct of rows) {
    for (const xPct of cols) {
      let minD = 999;
      for (const other of list) {
        const d = Math.hypot(xPct - (other.xPct ?? 50), yPct - (other.yPct ?? 50));
        if (d < minD) minD = d;
      }
      if (minD >= 15) return { xPct, yPct };
      if (minD > best.minD) best = { xPct, yPct, minD };
    }
  }
  return { xPct: best.xPct, yPct: best.yPct };
}

export function grantItemToBagOrStorage(itemId, star = 1, evoTier = 0, forgeLv = 0) {
  const def = ITEMS_BY_ID[itemId];
  if (!def) return false;
  if (getUsedPop() + getIncomingPopCost(def) <= getEffectiveMaxPop()) {
    const spot = findFreeBoardSpot('bag', itemId, 0);
    state.bagItems.push(makeItem(itemId, star, spot.xPct, spot.yPct, 0, evoTier, forgeLv));
  } else {
    const spot = findFreeBoardSpot('storage', itemId, 0);
    state.storageItems.push(makeItem(itemId, star, spot.xPct, spot.yPct, 0, evoTier, forgeLv));
  }
  return true;
}

// v11.0 방랑상점 고대유물 구매 (리롤 불가 · 인구수 미소모 · 영구 런 버프)
export function buyAncientRelicOffer(idx) {
  if (state.phase !== 'PREP') return false;
  const ws = state.wanderingShop;
  if (!ws || !ws.open || !Array.isArray(ws.offers)) return false;
  const offer = ws.offers[idx];
  if (!offer || offer.sold) return false;
  const def = ANCIENT_RELICS_BY_ID[offer.id];
  if (!def) return false;
  if (!state.runTrack) state.runTrack = { noHitRun: true, altarUsed: false, popUpgraded: false, relicCoins: 0, ancientRelics: [] };
  if ((state.runTrack.relicCoins || 0) < offer.cost) {
    hooks.showToast(`고대 주화 부족! (필요 🏺${offer.cost} · 보유 🏺${state.runTrack.relicCoins || 0})`);
    return false;
  }

  state.runTrack.relicCoins -= offer.cost;
  offer.sold = true;
  if (!Array.isArray(state.runTrack.ancientRelics)) state.runTrack.ancientRelics = [];
  if (!state.runTrack.ancientRelics.includes(offer.id)) {
    state.runTrack.ancientRelics.push(offer.id);
  }
  if (offer.id === 'ar_spendthrift_dice') {
    state.freeRerolls = (state.freeRerolls || 0) + 15;
  }

  hooks.sfx.evolve();
  hooks.triggerGoldFlash(`🏺 고대유물 [${def.name}] 각인 완료!`);
  recalcStats(true);
  savePrepCheckpoint();
  hooks.renderPrepScreen();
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
  if (state.runTrack) state.runTrack.popUpgraded = true;
  hooks.sfx.buy();
  hooks.showToast(`👥 최대 인구수 +1 증가! (현재 ${state.maxPop})`);
  savePrepCheckpoint();
  hooks.renderPrepScreen();
  return true;
}

export function toggleOverdriveMode() {
  if (state.phase !== 'PREP') return false;
  state.overdriveMode = !state.overdriveMode;
  hooks.sfx.hit();
  hooks.showToast(
    state.overdriveMode
      ? '🔥 도발 모드 ON! (적 방어력 +25% · 전투 코인 보상 +35%)'
      : '🛡️ 도발 모드 OFF (기본 난이도)',
    2200
  );
  savePrepCheckpoint();
  hooks.renderPrepScreen();
  return state.overdriveMode;
}

// 웨이브 구간별 보급 등급 메타 (1~5W 고급 → 6~11W 유니크 → 12W+ 전설)
export function getSupplyTierMeta(wave = state.wave) {
  if (wave <= 5) {
    return {
      tier: 'rare',
      label: '고급(희귀)',
      btnTitle: '🌟 고급 보급',
      desc: '무작위 고급(희귀) 무기/유물 1개 즉시 소환 (6W부터 유니크 해금)'
    };
  }
  if (wave <= 11) {
    return {
      tier: 'unique',
      label: '유니크',
      btnTitle: '🌟 유니크 보급',
      desc: '무작위 유니크 무기/유물 1개 즉시 소환 (12W부터 전설 해금)'
    };
  }
  return {
    tier: 'legendary',
    label: '전설',
    btnTitle: '🌟 전설의 기적',
    desc: '무작위 전설 무기/유물 1개 즉시 소환'
  };
}

// 웨이브에 맞는 단계적 보급 아이템 1종 무작위 추첨 (보스 마일스톤 · 황금 제단 공용)
export function pickWaveScaledSupplyItem(wave = state.wave) {
  const meta = getSupplyTierMeta(wave);
  const allBase = [...WEAPONS_LIST, ...RELICS_LIST].filter(x => !x.evoOnly && x.shopPool !== false);
  let pool = allBase.filter(x => x.tier === meta.tier);
  if (!pool.length) pool = allBase.filter(x => x.tier === 'rare');
  if (!pool.length) pool = allBase;
  return pool[Math.floor(Math.random() * pool.length)] || ITEMS_BY_ID['greatbow'];
}

export function prayGoldenAltar(kind) {
  if (state.phase !== 'PREP') return false;
  const cost = calcAltarCost(state.altarUses || 0);
  if (state.gold < cost) {
    hooks.showToast(`골드가 부족합니다! (제단 헌납 ${cost}G)`);
    return false;
  }
  state.gold -= cost;
  state.altarUses = (state.altarUses || 0) + 1;
  if (state.runTrack) state.runTrack.altarUsed = true;

  if (kind === 'dmg') {
    state.permDmgBonus += 0.08;
    hooks.showToast('⛩️ 황금 제단 축복: 모든 공격력 영구 +8%!');
  } else if (kind === 'hp') {
    state.permHpBonus = (state.permHpBonus || 0) + 22;
    hooks.showToast('⛩️ 황금 제단 축복: 최대 체력 영구 +22 & 회복!');
  } else if (kind === 'crit') {
    state.permCritBonus = (state.permCritBonus || 0) + 0.05;
    state.permCdrBonus = (state.permCdrBonus || 0) + 0.04;
    hooks.showToast('⛩️ 황금 제단 축복: 치명타 +5% & 공속 +4% 영구 획득!');
  } else if (kind === 'legend') {
    const meta = getSupplyTierMeta(state.wave);
    const pick = pickWaveScaledSupplyItem(state.wave);
    if (pick) {
      grantItemToBagOrStorage(pick.id, 1);
      hooks.triggerGoldFlash(`🌟 황금 제단 축복! ${meta.label} [${pick.name}] 획득!`);
    }
  }

  hooks.sfx.evolve();
  recalcStats(kind !== 'hp');
  if (kind === 'hp') state.player.hp = Math.min(state.player.maxHp, state.player.hp + 22);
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
  if (!it || !def || def.type !== 'weapon') return false;
  const lv = it.forgeLv || 0;
  if (lv >= MAX_FORGE_LV) {
    hooks.showToast('이미 최대 연마(+5) 단계입니다!');
    return false;
  }
  const cost = calcForgeCost(lv);
  if (state.gold < cost) {
    hooks.showToast(`연마 골드 부족! (필요 ${cost}G)`);
    return false;
  }
  state.gold -= cost;
  it.forgeLv = lv + 1;
  if (it.forgeLv >= MAX_FORGE_LV) {
    trackAchievementStat(state.saveData.archive, 'maxForgeCount', 1, hooks.onAchievementUnlock);
  }
  hooks.sfx.merge();
  hooks.showToast(`🔨 [${def.name}] +${it.forgeLv} 연마! (공 +6%, 공속 +5%, 치명 +3%, 사거리 +5%)`);
  recalcStats(true);
  savePrepCheckpoint();
  hooks.renderPrepScreen();
  return true;
}

export function rotateSelectedItem() {
  if (state.phase !== 'PREP' || !state.selection) return false;
  const list = state.selection.kind === 'bag' ? state.bagItems : (state.selection.kind === 'storage' ? state.storageItems : null);
  if (!list) return false;
  const it = list.find(x => x.uid === state.selection.uid);
  const def = it ? ITEMS_BY_ID[it.id] : null;
  if (!it || !def || def.shape === '1x1') return false;
  it.rot = ((it.rot || 0) + 1) % 4;
  hooks.sfx.hit();
  recalcStats(true);
  savePrepCheckpoint();
  hooks.renderPrepScreen();
  return true;
}

export function cancelActiveDrag() {
  state.drag = null;
  const ghost = $('dragGhost');
  if (ghost) ghost.classList.add('hidden');
  const aGuide = $('arenaSnapGuide');
  if (aGuide) aGuide.classList.add('hidden');
  const sGuide = $('storageSnapGuide');
  if (sGuide) sGuide.classList.add('hidden');
  hooks.renderBuffLinesSvg();
}

function resolveProbResult(defaultId, probRes) {
  if (!Array.isArray(probRes) || !probRes.length) return defaultId;
  let r = Math.random();
  for (const p of probRes) {
    r -= p.chance;
    if (r <= 0 && ITEMS_BY_ID[p.id]) return p.id;
  }
  return defaultId;
}

function executeMerge(srcItem, targetIt) {
  targetIt.star = Math.min(3, (targetIt.star || 1) + 1);
  targetIt.evoTier = Math.max(targetIt.evoTier || 0, srcItem.evoTier || 0);
  targetIt.forgeLv = Math.max(targetIt.forgeLv || 0, srcItem.forgeLv || 0);
  targetIt.savedGold = (targetIt.savedGold || 0) + (srcItem.savedGold || 0);
  recordDiscovery(targetIt.id, true, 2);
  const def = ITEMS_BY_ID[targetIt.id];
  hooks.sfx.merge();
  hooks.showToast(`⭐ [${def?.name || targetIt.id}] ★${targetIt.star} 합성 성공!`);
}

function executeEvolutionOnBoard(targetBoard, targetIt, evo, srcItem) {
  if (evo.thirdEntry) {
    if (evo.thirdEntry.kind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== evo.thirdEntry.uid);
    else state.storageItems = state.storageItems.filter(x => x.uid !== evo.thirdEntry.uid);
  }
  const finalId = resolveProbResult(evo.id, evo.probRes);
  const resDef = ITEMS_BY_ID[finalId];
  const maxForge = Math.max(targetIt.forgeLv || 0, srcItem?.forgeLv || 0, evo.thirdEntry?.item?.forgeLv || 0);
  targetIt.id = finalId;
  targetIt.star = evo.inheritedStar || 1;
  targetIt.evoTier = Math.max(targetIt.evoTier || 0, evo.evoTier || 1);
  targetIt.forgeLv = resDef?.type === 'weapon' ? maxForge : 0;
  targetIt.savedGold = 0;
  targetIt.rot = 0;
  recordDiscovery(finalId, true, 2);
  state.selection = { kind: targetBoard, uid: targetIt.uid };
  hooks.sfx.evolve();
  if (resDef?.tier === 'mythic') {
    trackAchievementStat(state.saveData.archive, 'mythicCraftCount', 1, hooks.onAchievementUnlock);
    hooks.triggerGoldFlash(`🌟 신화 진화 완성! [${resDef.name}] 탄생!`, finalId);
  } else {
    hooks.showToast(`✨ 진화 성공! [${resDef?.name || finalId}] ★${targetIt.star} 완성!`);
  }
}

export function craftRecipeFromModal(rec) {
  const match = findRecipeMaterials(rec, getAllOwnedEntries(), getOwnedMythicInfo());
  if (!match) {
    hooks.showToast('재료가 부족하거나 신화 무기 보유 상한(2개)에 도달했습니다.');
    return false;
  }
  const first = match.used[0];
  const maxForge = Math.max(...match.used.map(u => u.item.forgeLv || 0));
  match.used.forEach(u => {
    if (u.kind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== u.uid);
    else state.storageItems = state.storageItems.filter(x => x.uid !== u.uid);
  });

  const finalId = resolveProbResult(match.id, match.probRes);
  const resDef = ITEMS_BY_ID[finalId];
  const canBag = getUsedPop() + getIncomingPopCost(resDef) <= getEffectiveMaxPop();
  const targetBoard = canBag ? 'bag' : 'storage';
  const spot = (first && first.kind === targetBoard)
    ? { xPct: first.item.xPct ?? 50, yPct: first.item.yPct ?? 50 }
    : findFreeBoardSpot(targetBoard, finalId, 0);

  const created = makeItem(
    finalId,
    match.inheritedStar || 1,
    spot.xPct,
    spot.yPct,
    0,
    match.evoTier || 1,
    resDef?.type === 'weapon' ? maxForge : 0,
    0,
    2
  );
  if (targetBoard === 'bag') state.bagItems.push(created);
  else state.storageItems.push(created);

  state.selection = { kind: targetBoard, uid: created.uid };
  hooks.sfx.evolve();
  if (resDef?.tier === 'mythic') {
    trackAchievementStat(state.saveData.archive, 'mythicCraftCount', 1, hooks.onAchievementUnlock);
    hooks.triggerGoldFlash(`🌟 신화 진화 완성! [${resDef.name}] 탄생!`, finalId);
  } else {
    hooks.showToast(`✨ [${resDef?.name || finalId}] 제작 완료!`);
  }
  recalcStats(true);
  savePrepCheckpoint();
  hooks.renderPrepScreen();
  return true;
}

function safeNum(val, fallback, min = 0, max = Infinity) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return clamp(n, min, max);
}

function sanitizeSavedItems(arr) {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter(it => it && typeof it === 'object' && ITEMS_BY_ID[it.id])
    .map(it => ({
      id: it.id,
      star: Math.round(safeNum(it.star, 1, 1, 3)),
      rot: Math.round(safeNum(it.rot, 0, 0, 3)) % 4,
      evoTier: Math.round(safeNum(it.evoTier, 0, 0, 2)),
      forgeLv: Math.round(safeNum(it.forgeLv, 0, 0, MAX_FORGE_LV)),
      savedGold: Math.round(safeNum(it.savedGold, 0, 0, 9999)),
      xPct: safeNum(it.xPct, 50, 5, 95),
      yPct: safeNum(it.yPct, 50, 5, 95)
    }));
}

export function loadSaveData() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      state.saveData.schemaVersion = SAVE_SCHEMA_VERSION;
      if (p.archive && typeof p.archive === 'object') {
        const discovered = Array.isArray(p.archive.discovered) ? p.archive.discovered.filter(id => ITEMS_BY_ID[id]) : [];
        const itemStage = (p.archive.itemStage && typeof p.archive.itemStage === 'object') ? { ...p.archive.itemStage } : {};
        discovered.forEach(id => { if (!itemStage[id]) itemStage[id] = 1; });
        const charStats = (p.archive.charStats && typeof p.archive.charStats === 'object') ? { ...p.archive.charStats } : {};
        state.saveData.archive = {
          bestWave: Math.round(safeNum(p.archive.bestWave, 0, 0, 999)),
          totalKills: Math.round(safeNum(p.archive.totalKills, 0, 0, 9999999)),
          clears: Math.round(safeNum(p.archive.clears, 0, 0, 9999)),
          discovered,
          itemStage,
          usedCounts: (p.archive.usedCounts && typeof p.archive.usedCounts === 'object') ? p.archive.usedCounts : {},
          charStats,
          achievements: (p.archive.achievements && typeof p.archive.achievements === 'object') ? p.archive.achievements : { unlocked: [], stats: {} }
        };
      }
      ensureAchievementArchive(state.saveData.archive);
      if (p.checkpoint && p.checkpoint.freeMode === true) {
        const cp = p.checkpoint;
        state.saveData.checkpoint = {
          ...cp,
          wave: Math.round(safeNum(cp.wave, 1, 1, 20)),
          gold: Math.round(safeNum(cp.gold, START_GOLD, 0, 99999)),
          rerollCost: Math.round(safeNum(cp.rerollCost, 3, 1, 15)),
          freeRerolls: Math.round(safeNum(cp.freeRerolls, 0, 0, 99)),
          kills: Math.round(safeNum(cp.kills, 0, 0, 999999)),
          shopPity: Math.round(safeNum(cp.shopPity, 0, 0, 4)),
          maxPop: Math.round(safeNum(cp.maxPop, START_POP, START_POP, 99)),
          permDmgBonus: safeNum(cp.permDmgBonus, 0, 0, 10),
          permHpBonus: Math.round(safeNum(cp.permHpBonus, 0, 0, 9999)),
          permCritBonus: safeNum(cp.permCritBonus, 0, 0, 2),
          permCdrBonus: safeNum(cp.permCdrBonus, 0, 0, 2),
          altarUses: Math.round(safeNum(cp.altarUses, 0, 0, 99)),
          overdriveMode: !!cp.overdriveMode,
          hp: safeNum(cp.hp, 100, 1, 99999),
          runTrack: (cp.runTrack && typeof cp.runTrack === 'object') ? {
            noHitRun: cp.runTrack.noHitRun !== false,
            altarUsed: !!cp.runTrack.altarUsed,
            popUpgraded: !!cp.runTrack.popUpgraded,
            relicCoins: Math.round(safeNum(cp.runTrack.relicCoins, 0, 0, 9999)),
            ancientRelics: Array.isArray(cp.runTrack.ancientRelics) ? cp.runTrack.ancientRelics : []
          } : { noHitRun: true, altarUsed: false, popUpgraded: false, relicCoins: 0, ancientRelics: [] },
          wanderingShop: (cp.wanderingShop && typeof cp.wanderingShop === 'object') ? {
            open: !!cp.wanderingShop.open,
            offers: Array.isArray(cp.wanderingShop.offers) ? cp.wanderingShop.offers.filter(o => o && ANCIENT_RELICS_BY_ID[o.id]) : []
          } : { open: false, offers: [] },
          bagItems: sanitizeSavedItems(cp.bagItems),
          storageItems: sanitizeSavedItems(cp.storageItems),
          shop: Array.isArray(cp.shop) ? cp.shop.filter(s => s && ITEMS_BY_ID[s.id]) : []
        };
      } else {
        state.saveData.checkpoint = null;
      }
    }
  } catch (_) {}
}

export function persistSave() {
  state.saveData.schemaVersion = SAVE_SCHEMA_VERSION;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state.saveData)); } catch (_) {}
}

export function savePrepCheckpoint() {
  state.saveData.checkpoint = {
    freeMode: true,
    charId: state.selectedCharId, wave: state.wave, gold: state.gold,
    rerollCost: state.rerollCost, freeRerolls: state.freeRerolls, kills: state.kills,
    shopPity: state.shopPity, maxPop: state.maxPop,
    popUpgradedThisRound: state.popUpgradedThisRound,
    permDmgBonus: state.permDmgBonus,
    permHpBonus: state.permHpBonus || 0,
    permCritBonus: state.permCritBonus || 0,
    permCdrBonus: state.permCdrBonus || 0,
    altarUses: state.altarUses || 0,
    overdriveMode: !!state.overdriveMode,
    hp: state.player.hp,
    runTrack: { ...(state.runTrack || { noHitRun: true, altarUsed: false, popUpgraded: false, relicCoins: 0, ancientRelics: [] }) },
    wanderingShop: state.wanderingShop ? {
      open: !!state.wanderingShop.open,
      offers: Array.isArray(state.wanderingShop.offers) ? state.wanderingShop.offers.map(o => ({ ...o })) : []
    } : { open: false, offers: [] },
    bagItems: state.bagItems.map(({ id, star, rot, evoTier, forgeLv, savedGold, xPct, yPct }) => ({ id, star, rot, evoTier, forgeLv, savedGold, xPct, yPct })),
    storageItems: state.storageItems.map(({ id, star, rot, evoTier, forgeLv, savedGold, xPct, yPct }) => ({ id, star, rot, evoTier, forgeLv, savedGold, xPct, yPct })),
    shop: state.shop.map(s => ({ ...s }))
  };
  persistSave();
}

export function processWaveEndEconomyAndProducers() {
  const producedNames = [];
  let piggyInterestTotal = 0;
  let gamblerGold = 0;
  let gamblerWinCount = 0;
  let eggsCount = 0;
  let merchantInterest = 0;
  const fixedWaveGold = state.stats.waveGold || 0;
  if (fixedWaveGold > 0) state.gold += fixedWaveGold;

  // 상인 4시너지: 보유 골드 10% 추가 이자 (인플레이션 방지 상한 +12G)
  if (state.stats.merchantInterest > 0 && state.gold > 0) {
    merchantInterest = Math.min(12, Math.max(1, Math.round(state.gold * state.stats.merchantInterest)));
    state.gold += merchantInterest;
  }

  const extraProdChance = state.stats.extraProdChance || 0;

  state.bagItems.forEach(it => {
    const def = ITEMS_BY_ID[it.id];
    if (!def) return;
    const star = it.star || 1;

    if (def.gimmick === 'fat_piggy') {
      const cap = star === 1 ? 15 : (star === 2 ? 20 : 28);
      const interest = Math.min(cap, Math.max(2, Math.round(state.gold * 0.15)));
      it.savedGold = (it.savedGold || 0) + interest;
      piggyInterestTotal += interest;
    }

    if (def.gimmick === 'gambler_coin') {
      if (Math.random() < 0.5) {
        const gGain = star === 1 ? 8 : (star === 2 ? 13 : 20);
        state.gold += gGain;
        state.freeRerolls += 1;
        gamblerGold += gGain;
        gamblerWinCount++;
      }
    }

    if (Array.isArray(def.produces) && def.produces.length) {
      const starBonusCount = star >= 3 ? 1 : (star === 2 && Math.random() < 0.35 ? 1 : 0);
      const bonusCount = (extraProdChance > 0 && Math.random() < extraProdChance) ? 1 : 0;
      const count = (def.prodCount || 1) + bonusCount + starBonusCount;
      for (let c = 0; c < count; c++) {
        if (state.storageItems.length >= 36) break;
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
          if (pickId === 'r_egg') eggsCount++;
        }
      }
    }
  });

  const arc = state.saveData.archive;
  if (piggyInterestTotal > 0) trackAchievementStat(arc, 'piggyInterest', piggyInterestTotal, hooks.onAchievementUnlock);
  if (gamblerWinCount > 0) trackAchievementStat(arc, 'gamblerWins', gamblerWinCount, hooks.onAchievementUnlock);
  if (eggsCount > 0) trackAchievementStat(arc, 'eggsProduced', eggsCount, hooks.onAchievementUnlock);
  const econGold = fixedWaveGold + merchantInterest + gamblerGold;
  if (econGold > 0) trackAchievementStat(arc, 'totalGoldEarned', econGold, hooks.onAchievementUnlock);

  return { producedNames, piggyInterestTotal, gamblerGold, fixedWaveGold, merchantInterest };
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

export function recalcStats(keepHpRatio = true) {
  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  const prevRatio = state.player.maxHp > 0 ? clamp(state.player.hp / state.player.maxHp, 0, 1) : 1;
  const achBonus = getAchievementBonuses(state.saveData.archive);

  const st = {
    maxHp: ch.hp + (state.permHpBonus || 0), spd: ch.spd, armor: ch.armor || 0, waveHeal: 0, waveGold: 0,
    dmgPct: state.permDmgBonus || 0, cdrPct: state.permCdrBonus || 0,
    crit: 0.05 + (ch.critBonus || 0) + (state.permCritBonus || 0) + (achBonus.permCrit || 0), critDmg: 1.75, lifesteal: 0,
    goldBonus: (ch.goldMult || 1) - 1, luck: 0, rerollDisc: 0,
    rngPct: 0, aoePct: 0, elemDmgPct: 0, spdPct: achBonus.permSpd || 0, projSpdPct: 0, buffDur: 0,
    bonusProj: achBonus.bonusProj || 0, extraAttack: achBonus.extraAttack || 0, pierce: 0, knockback: 1.0,
    allyDmgPct: 0, allyCdrPct: 0, allyCrit: 0.12, allyVamp: 0,
    prodSellBonus: 0, extraProdChance: 0, foodStartHaste: false, merchantInterest: 0,
    gimmicks: new Set(), gimmickStars: new Map(),
    synCounts: {}, synLevels: {}, slotBuffs: new Map(), buffLinks: [], relicLinkCounts: new Map()
  };
  Object.keys(SYNERGIES).forEach(k => { st.synCounts[k] = 0; st.synLevels[k] = 0; });

  const uniqueSynIds = new Map();
  let hasMelee = false, hasRanged = false, hasMagic = false;

  state.bagItems.forEach(it => {
    const def = ITEMS_BY_ID[it.id];
    if (!def) return;
    const star = it.star || 1;
    if (def.type === 'weapon') {
      if (def.style === 'melee') hasMelee = true;
      else if (def.cls === '마법사' || def.elem !== 'none') hasMagic = true;
      else hasRanged = true;
    }
    if (def.gimmick) {
      st.gimmicks.add(def.gimmick);
      st.gimmickStars.set(def.gimmick, Math.max(st.gimmickStars.get(def.gimmick) || 0, star));
    }
    if (def.gimmick === 'archer_mark') {
      st.pierce += (star === 1 ? 2 : (star === 2 ? 3 : 4));
      st.critDmg += (star === 1 ? 0.45 : (star === 2 ? 0.70 : 1.00));
    }
    if (def.gimmick === 'merc_contract') {
      st.allyDmgPct += (star === 1 ? 0.25 : (star === 2 ? 0.40 : 0.60));
    }
    if (def.gimmick === 'blood_contract') {
      st.allyDmgPct += (star === 1 ? 0.40 : (star === 2 ? 0.60 : 0.85));
      st.allyVamp += (star === 1 ? 0.08 : (star === 2 ? 0.12 : 0.16));
    }
    if (def.gimmick === 'guild_master') {
      const rate = star === 1 ? 0.06 : (star === 2 ? 0.09 : 0.13);
      st.allyDmgPct += Math.min(1.8, Math.floor(state.gold / 10) * rate);
    }

    st.slotBuffs.set(it.uid, { dmgPct:0, cdrPct:0, crit:0, bonusProj:0, vamp:0, pierce:0, philoAmp:false });

    if (def.cls && st.synCounts[def.cls] !== undefined) {
      if (!uniqueSynIds.has(def.cls)) uniqueSynIds.set(def.cls, new Set());
      uniqueSynIds.get(def.cls).add(it.id);
    }

    if (def.type === 'relic' && def.stat) {
      const m = it.star === 1 ? 1.0 : (it.star === 2 ? 1.65 : 2.40);
      Object.entries(def.stat).forEach(([k, v]) => {
        if (k === 'maxHp' || k === 'armor' || k === 'waveHeal' || k === 'waveGold' || k === 'rerollDisc' || k === 'buffDur') st[k] += Math.round(v * m);
        else if (k === 'vamp') st.lifesteal += v * m;
        else if (k === 'goldPct') st.goldBonus += v * m;
        else if (st[k] !== undefined) st[k] += v * m;
      });
    }
  });

  // 가위바위보(삼위일체) & 탐욕왕(보유 아이템 비례 + v10.10 최대 상한 Cap)
  if (st.gimmicks.has('rps') && hasMelee && hasRanged && hasMagic) {
    const rs = st.gimmickStars.get('rps') || 1;
    st.dmgPct += (rs === 1 ? 0.45 : (rs === 2 ? 0.70 : 1.00));
  }
  if (st.gimmicks.has('greed_king')) {
    const gs = st.gimmickStars.get('greed_king') || 1;
    const perItem = gs === 1 ? 0.08 : (gs === 2 ? 0.12 : 0.17);
    const cap = gs === 1 ? 1.00 : (gs === 2 ? 1.40 : 1.80);
    st.dmgPct += Math.min(cap, state.bagItems.length * perItem);
  }

  Object.keys(SYNERGIES).forEach(k => {
    const c = uniqueSynIds.get(k) ? uniqueSynIds.get(k).size : 0;
    st.synCounts[k] = c;
    st.synLevels[k] = c >= 4 ? 2 : (c >= 2 ? 1 : 0);
  });

  if (st.synLevels['전사'] >= 1)   { st.maxHp += 30; st.armor += 2; st.dmgPct += 0.12; }
  if (st.synLevels['전사'] >= 2)   { st.maxHp += 40; st.armor += 3; }
  if (st.synLevels['광전사'] >= 1) { st.dmgPct += 0.15; st.lifesteal += 0.05; }
  if (st.synLevels['광전사'] >= 2) { st.dmgPct += 0.20; st.lifesteal += 0.05; }
  if (st.synLevels['궁수'] >= 1)   { st.rngPct += 0.15; st.pierce += 1; }
  if (st.synLevels['궁수'] >= 2)   { st.rngPct += 0.15; st.pierce += 1; }
  if (st.synLevels['투척'] >= 1)   { st.cdrPct += 0.15; st.projSpdPct += 0.20; }
  if (st.synLevels['투척'] >= 2)   { st.cdrPct += 0.15; }
  if (st.synLevels['총잡이'] >= 1) { st.cdrPct += 0.15; st.bonusProj += 1; }
  if (st.synLevels['총잡이'] >= 2) { st.cdrPct += 0.15; }
  if (st.synLevels['마법사'] >= 1) { st.aoePct += 0.20; st.elemDmgPct += 0.18; }
  if (st.synLevels['마법사'] >= 2) { st.aoePct += 0.20; st.elemDmgPct += 0.22; }
  if (st.synLevels['암살자'] >= 1) { st.crit += 0.15; st.spdPct += 0.12; }
  if (st.synLevels['암살자'] >= 2) { st.crit += 0.15; st.critDmg += 0.50; }
  if (st.synLevels['공학자'] >= 1) { st.cdrPct += 0.15; st.aoePct += 0.15; }
  if (st.synLevels['공학자'] >= 2) { st.cdrPct += 0.15; }
  if (st.synLevels['용병'] >= 1)   { st.allyDmgPct += 0.20; st.allyCdrPct += 0.15; }
  if (st.synLevels['용병'] >= 2)   { st.allyDmgPct += 0.25; st.allyCrit += 0.15; }
  if (st.synLevels['생산'] >= 1)   { st.prodSellBonus += 0.25; st.maxHp += 20; }
  if (st.synLevels['생산'] >= 2)   { st.prodSellBonus += 0.25; st.extraProdChance += 0.35; }
  if (st.synLevels['음식'] >= 1)   { st.maxHp += 25; st.waveHeal += 10; }
  if (st.synLevels['음식'] >= 2)   { st.maxHp += 30; st.waveHeal += 10; st.foodStartHaste = true; }
  if (st.synLevels['상인'] >= 1)   { st.goldBonus += 0.15; st.rerollDisc += 1; }
  if (st.synLevels['상인'] >= 2)   { st.goldBonus += 0.15; st.merchantInterest = 0.10; }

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
    const mirrorM = hasAncientRelic(state.runTrack?.ancientRelics || [], 'ar_broken_mirror') ? 1.8 : 1.0;
    const mult = starM * ampM * mirrorM;
    const sb = st.slotBuffs.get(l.to.uid);
    if (!sb) return;
    if (rDef.dirBuff.dmgPct) sb.dmgPct += rDef.dirBuff.dmgPct * mult;
    if (rDef.dirBuff.cdrPct) sb.cdrPct += rDef.dirBuff.cdrPct * mult;
    if (rDef.dirBuff.crit)   sb.crit += rDef.dirBuff.crit * mult;
    if (rDef.dirBuff.vamp)   sb.vamp += rDef.dirBuff.vamp * mult;
    if (rDef.dirBuff.pierce) sb.pierce += rDef.dirBuff.pierce;
    if (rDef.dirBuff.bonusProj) sb.bonusProj += rDef.dirBuff.bonusProj;
    if (rDef.dirBuff.philoAmp) sb.philoAmp = true;
  });

  // v11.0 고대유물 18선 전역 스탯 반영
  const arIds = state.runTrack?.ancientRelics || [];
  const hasAR = (id) => hasAncientRelic(arIds, id);
  if (hasAR('ar_no_more')) { st.dmgPct += 0.50; }
  if (hasAR('ar_thin_ice')) { st.crit += 0.35; st.critDmg += 0.80; }
  if (hasAR('ar_hermit_seal')) { st.dmgPct += 0.45; st.cdrPct += 0.20; }
  if (hasAR('ar_lead_crown')) { st.armor += 8; st.aoePct += 0.40; }
  if (hasAR('ar_greenhouse_plant')) { st.allyDmgPct += 0.80; }
  if (hasAR('ar_brass_key')) {
    st.dmgPct += Math.min(0.60, state.storageItems.length * 0.05);
  }
  if (hasAR('ar_cracked_metronome')) {
    const anySynActive = Object.values(st.synLevels).some(lv => lv >= 1);
    if (!anySynActive) {
      st.dmgPct += 0.40;
      st.cdrPct += 0.35;
    }
  }

  // 도전과제 체크: 진형의 설계자(무기 1개에 석판 9개 동시 적용) & 쌍둥이 신화
  const buffCntByTarget = new Map();
  links.filter(l => l.kind === 'buff').forEach(l => {
    buffCntByTarget.set(l.to.uid, (buffCntByTarget.get(l.to.uid) || 0) + 1);
  });
  for (const [uid, cnt] of buffCntByTarget.entries()) {
    if (cnt >= 9) {
      const targetIt = state.bagItems.find(x => x.uid === uid);
      if (targetIt && ITEMS_BY_ID[targetIt.id]?.type === 'weapon') {
        markAchievementFlag(state.saveData.archive, 'nineSlabsOnOne', hooks.onAchievementUnlock);
        break;
      }
    }
  }
  const mInfo = getOwnedMythicInfo();
  if (mInfo.weapons >= 2 && mInfo.allies >= 2) {
    markAchievementFlag(state.saveData.archive, 'twinMythics', hooks.onAchievementUnlock);
  }

  st.goldBonus = clamp(st.goldBonus, 0, 1.0);

  state.stats = st;
  let finalMaxHp = Math.max(40, Math.round(st.maxHp));
  if (hasAR('ar_no_more')) finalMaxHp = Math.max(10, Math.round(finalMaxHp * 0.25));
  if (hasAR('ar_thin_ice')) finalMaxHp = 3;
  state.player.maxHp = finalMaxHp;

  let finalSpd = Math.round(st.spd * (1 + st.spdPct));
  if (hasAR('ar_lead_crown')) finalSpd = Math.max(40, Math.round(finalSpd * 0.50));
  state.player.spd = finalSpd;

  state.player.hp = keepHpRatio ? clamp(Math.round(state.player.maxHp * prevRatio), 1, state.player.maxHp) : state.player.maxHp;
}

// ============================================================================
// 상점 시스템 (6칸 2×3 스마트 슬롯)
// ============================================================================
export function getShopSlotCount() {
  return 6;
}

export function getShopSlotEffectiveCost(slot) {
  if (!slot) return 0;
  let cost = slot.cost || 0;
  const def = ITEMS_BY_ID[slot.id];
  const arIds = state.runTrack?.ancientRelics || [];
  const hasGreed = state.bagItems.some(it => ITEMS_BY_ID[it.id]?.gimmick === 'greed_king');
  const masterKeyStar = state.bagItems.reduce((mx, it) => ITEMS_BY_ID[it.id]?.gimmick === 'master_key' ? Math.max(mx, it.star || 1) : mx, 0);
  if (hasGreed) cost = Math.round(cost * 1.2);
  if (hasAncientRelic(arIds, 'ar_brass_key') && def && (def.tier === 'common' || def.tier === 'rare')) {
    cost = Math.round(cost * 1.5);
  }
  if (masterKeyStar > 0 && slot.locked) {
    const disc = masterKeyStar === 1 ? 2 : (masterKeyStar === 2 ? 3 : 5);
    cost = Math.max(1, cost - disc);
  }
  return cost;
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

function pickShopPoolItem(forceRarePlus = false, slotIdx = 0) {
  const hasMerc = [...state.bagItems, ...state.storageItems].some(x => x.id === 'r_merc_contract');
  if (slotIdx === 5 && hasMerc && Math.random() < 0.55) {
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

  const shopFilter = x => x.shopPool !== false && !x.evoOnly;
  let baseList = WEAPONS_LIST;
  if (slotIdx >= 3 && slotIdx <= 4) {
    baseList = RELICS_LIST.filter(x => x.shopCat === 'slab');
  } else if (slotIdx === 5) {
    baseList = RELICS_LIST.filter(x => x.shopCat === 'special');
  }

  let pool = baseList.filter(x => x.tier === tier && shopFilter(x));
  if (!pool.length) pool = baseList.filter(x => shopFilter(x) && (state.wave >= 8 || x.tier !== 'legendary'));
  if (!pool.length) pool = [...WEAPONS_LIST, ...RELICS_LIST].filter(x => x.tier === tier && shopFilter(x));
  if (!pool.length) pool = WEAPONS_LIST.filter(x => x.tier === 'common');

  const ownedIds = new Set([...state.bagItems, ...state.storageItems].map(x => x.id));
  const partnerIds = new Set();
  RECIPES.forEach(rec => {
    if (rec.mats.some(m => ownedIds.has(m))) {
      rec.mats.forEach(m => { if (!ownedIds.has(m)) partnerIds.add(m); });
    }
  });
  const weighted = pool.map(it => ({
    it,
    weight: ownedIds.has(it.id) ? 2.1 : (partnerIds.has(it.id) ? 1.6 : 1.0)
  }));
  const sumW = weighted.reduce((a, b) => a + b.weight, 0);
  let pick = Math.random() * sumW;
  for (const entry of weighted) { pick -= entry.weight; if (pick <= 0) return entry.it; }
  return weighted[0].it;
}

export function canShopItemCombineWithOwned(itemId) {
  const def = ITEMS_BY_ID[itemId];
  if (!def) return false;
  const ownedEntries = getAllOwnedEntries();
  if (!ownedEntries.length) return false;
  const mythicInfo = getOwnedMythicInfo();
  const virtualItem = { id: itemId, star: 1, uid: -777 };
  return ownedEntries.some(e => !!evaluateRecipeMatch(virtualItem, e.item, mythicInfo, ownedEntries));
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
      state.rerollCost = Math.min(25, state.rerollCost + 2);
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
    const picked = pickShopPoolItem(forceRare, i);
    if (picked.tier !== 'common') state.shopPity = 0;
    const baseCost = picked.type === 'weapon' ? TIERS[picked.tier].wCost : TIERS[picked.tier].rCost;
    nextShop.push({ id: picked.id, cost: baseCost, sold: false, locked: false, slotCat: i < 3 ? 'weapon' : (i < 5 ? 'slab' : 'special') });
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
  const fishStar = state.bagItems.reduce((mx, it) => ITEMS_BY_ID[it.id]?.gimmick === 'vending_fish' ? Math.max(mx, it.star || 1) : mx, 0);
  if (fishStar > 0) {
    const chance = fishStar === 1 ? 0.25 : (fishStar === 2 ? 0.35 : 0.48);
    if (Math.random() < chance) {
      state.gold += cost;
      trackAchievementStat(state.saveData.archive, 'vendingRefund', cost, hooks.onAchievementUnlock);
      hooks.sfx.coin();
      hooks.showToast(`🧲 자판기 낚시(★${fishStar}) 성공! +${cost}G 전액 환급!`);
    }
  }
}

function chargeShopSlot(idx) {
  const slot = state.shop[idx];
  if (!slot || slot.sold) return { ok: false };
  const effCost = getShopSlotEffectiveCost(slot);
  if (state.gold < effCost) {
    hooks.showToast(`골드가 부족합니다! (필요 ${effCost}G)`);
    return { ok: false };
  }
  state.gold -= effCost;
  slot.sold = true;
  slot.locked = false;
  checkVendingFishRefund(effCost);
  return { ok: true, slot, effCost };
}

export function buyShopItem(idx) {
  const charge = chargeShopSlot(idx);
  if (!charge.ok) return false;
  const slot = charge.slot;
  const def = ITEMS_BY_ID[slot.id];

  if (getUsedPop() + getIncomingPopCost(def) <= getEffectiveMaxPop()) {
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
  recalcStats(true);
  savePrepCheckpoint();
  hooks.renderPrepScreen();
  return true;
}

export function quickTransferItem(boardKind, uid) {
  if (state.phase !== 'PREP') return false;
  if (boardKind === 'bag') {
    const it = state.bagItems.find(x => x.uid === uid);
    if (!it) return false;
    state.bagItems = state.bagItems.filter(x => x.uid !== uid);
    const spot = findFreeBoardSpot('storage', it.id, it.rot || 0);
    it.xPct = spot.xPct; it.yPct = spot.yPct;
    state.storageItems.push(it);
    state.selection = { kind: 'storage', uid: it.uid };
    hooks.sfx.snap();
  } else if (boardKind === 'storage') {
    const it = state.storageItems.find(x => x.uid === uid);
    const def = it ? ITEMS_BY_ID[it.id] : null;
    if (!it || !def) return false;
    const needPop = getIncomingPopCost(def);
    const effMax = getEffectiveMaxPop();
    if (getUsedPop() + needPop > effMax) {
      hooks.showToast(`👥 인구수 부족! (${getUsedPop()}/${effMax} · 필요 ${needPop})`);
      return false;
    }
    state.storageItems = state.storageItems.filter(x => x.uid !== uid);
    const spot = findFreeBoardSpot('bag', it.id, it.rot || 0);
    it.xPct = spot.xPct; it.yPct = spot.yPct;
    state.bagItems.push(it);
    state.selection = { kind: 'bag', uid: it.uid };
    hooks.sfx.snap();
  } else {
    return false;
  }
  recalcStats(true);
  savePrepCheckpoint();
  hooks.renderPrepScreen();
  return true;
}

export function sortStorageItems(mode = 'tier') {
  if (!state.storageItems.length) return;
  state.storageItems.sort((a, b) => {
    const dA = ITEMS_BY_ID[a.id], dB = ITEMS_BY_ID[b.id];
    if (!dA || !dB) return 0;
    if (mode === 'name') {
      return dA.name.localeCompare(dB.name, 'ko');
    }
    const rDiff = (TIERS[dB.tier]?.rank || 0) - (TIERS[dA.tier]?.rank || 0);
    if (rDiff !== 0) return rDiff;
    const sDiff = (b.star || 1) - (a.star || 1);
    if (sDiff !== 0) return sDiff;
    return dA.name.localeCompare(dB.name, 'ko');
  });

  const cols = 8;
  state.storageItems.forEach((it, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    it.xPct = 8 + col * 12;
    it.yPct = row === 0 ? 28 : (row === 1 ? 72 : Math.min(88, 28 + row * 22));
  });
  hooks.sfx.hit();
  savePrepCheckpoint();
  hooks.renderPrepScreen();
}

export function startDragSession(e, sourceKind, payload) {
  if (state.phase !== 'PREP') return;
  if (sourceKind === 'shop') {
    const slot = state.shop[payload.idx];
    if (!slot || slot.sold) return;
    const effCost = getShopSlotEffectiveCost(slot);
    if (state.gold < effCost) {
      state.selection = { kind:'shop', idx:payload.idx };
      hooks.renderPrepScreen();
      hooks.showToast(`골드 부족 (필요 ${effCost}G)`);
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
  c.width = Math.max(40, Math.round(dim.w * 1.4));
  c.height = Math.max(40, Math.round(dim.h * 1.4));
  c.style.width = '88%'; c.style.height = '88%'; c.style.objectFit = 'contain';
  drawSpriteFit(c, rotSpr);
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

  if (res.snapped && !state.drag.wasSnapped) {
    hooks.sfx.snap();
  }
  state.drag.wasSnapped = !!res.snapped;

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
      const evo = evaluateRecipeMatch(state.drag.item, res.overlapTarget, getOwnedMythicInfo(), getAllOwnedEntries());
      if (evo) borderCls = 'border-purple-600 bg-purple-400/35';
      else if (res.overlapTarget.id === state.drag.item.id && res.overlapTarget.star === state.drag.item.star && res.overlapTarget.star < 3) {
        borderCls = 'border-amber-500 bg-amber-300/35';
      } else {
        borderCls = 'border-sky-600 bg-sky-300/25';
      }
    } else if (boardKind === 'bag' && state.drag.sourceKind !== 'bag') {
      const def = ITEMS_BY_ID[state.drag.item.id];
      if (getUsedPop() + getIncomingPopCost(def) > getEffectiveMaxPop()) {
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
  const mythicInfo = getOwnedMythicInfo();

  if (res.overlapTarget) {
    const targetIt = res.overlapTarget;
    const evo = evaluateRecipeMatch(d.item, targetIt, mythicInfo, getAllOwnedEntries());
    if (evo) {
      if (d.sourceKind === 'shop') {
        if (!chargeShopSlot(d.idx).ok) { hooks.renderPrepScreen(); return; }
      } else if (d.sourceKind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== d.uid);
      else if (d.sourceKind === 'storage') state.storageItems = state.storageItems.filter(x => x.uid !== d.uid);

      executeEvolutionOnBoard(targetBoard, targetIt, evo, d.item);
      recalcStats(true); savePrepCheckpoint(); hooks.renderPrepScreen();
      return;
    }

    if (targetIt.id === d.item.id && targetIt.star === d.item.star && targetIt.star < 3) {
      if (d.sourceKind === 'shop') {
        if (!chargeShopSlot(d.idx).ok) { hooks.renderPrepScreen(); return; }
      } else if (d.sourceKind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== d.uid);
      else if (d.sourceKind === 'storage') state.storageItems = state.storageItems.filter(x => x.uid !== d.uid);

      executeMerge(d.item, targetIt);
      state.selection = { kind: targetBoard, uid: targetIt.uid };
      recalcStats(true); savePrepCheckpoint(); hooks.renderPrepScreen();
      return;
    }

    if (d.sourceKind === 'bag' || d.sourceKind === 'storage') {
      const fromList = d.sourceKind === 'bag' ? state.bagItems : state.storageItems;
      const orig = fromList.find(x => x.uid === d.uid);
      if (orig && orig.uid !== targetIt.uid) {
        if (d.sourceKind === targetBoard) {
          const tmpX = orig.xPct, tmpY = orig.yPct;
          orig.xPct = targetIt.xPct; orig.yPct = targetIt.yPct; orig.rot = d.rot;
          targetIt.xPct = tmpX; targetIt.yPct = tmpY;
          state.selection = { kind: targetBoard, uid: orig.uid };
          hooks.sfx.snap();
          recalcStats(true); savePrepCheckpoint(); hooks.renderPrepScreen();
          return;
        } else {
          const popMap = getEffectivePopMap(state.bagItems);
          const bagOutPop = targetBoard === 'bag' ? (popMap.get(targetIt.uid) ?? 1) : (popMap.get(orig.uid) ?? 1);
          const bagInDef = targetBoard === 'bag' ? ITEMS_BY_ID[orig.id] : ITEMS_BY_ID[targetIt.id];
          const nextPop = getUsedPop() - bagOutPop + getIncomingPopCost(bagInDef);
          const effMax = getEffectiveMaxPop();
          if (nextPop > effMax) {
            hooks.showToast(`👥 교체 후 인구수 초과! (${nextPop}/${effMax})`);
            hooks.renderPrepScreen();
            return;
          }
          const origX = orig.xPct, origY = orig.yPct;
          orig.xPct = targetIt.xPct; orig.yPct = targetIt.yPct; orig.rot = d.rot;
          targetIt.xPct = origX; targetIt.yPct = origY;
          if (d.sourceKind === 'bag') {
            state.bagItems = state.bagItems.filter(x => x.uid !== orig.uid);
            state.storageItems = state.storageItems.filter(x => x.uid !== targetIt.uid);
            state.storageItems.push(orig);
            state.bagItems.push(targetIt);
          } else {
            state.storageItems = state.storageItems.filter(x => x.uid !== orig.uid);
            state.bagItems = state.bagItems.filter(x => x.uid !== targetIt.uid);
            state.bagItems.push(orig);
            state.storageItems.push(targetIt);
          }
          state.selection = { kind: targetBoard, uid: orig.uid };
          hooks.sfx.snap();
          recalcStats(true); savePrepCheckpoint(); hooks.renderPrepScreen();
          return;
        }
      }
    }
  }

  if (targetBoard === 'bag' && d.sourceKind !== 'bag') {
    const needPop = getIncomingPopCost(def);
    const effMax = getEffectiveMaxPop();
    if (getUsedPop() + needPop > effMax) {
      hooks.showToast(`👥 인구수 부족! (${getUsedPop()}/${effMax} · 필요 ${needPop}) 보류 창고에 보관하세요.`);
      hooks.renderPrepScreen();
      return;
    }
  }

  if (d.sourceKind === 'shop') {
    if (!chargeShopSlot(d.idx).ok) { hooks.renderPrepScreen(); return; }
    const created = makeItem(d.item.id, 1, res.xPct, res.yPct, d.rot);
    if (targetBoard === 'bag') state.bagItems.push(created);
    else state.storageItems.push(created);
    state.selection = { kind: targetBoard, uid: created.uid };
    hooks.sfx.buy();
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