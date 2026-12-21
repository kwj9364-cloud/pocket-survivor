// ============================================================================
// js/main.js - v10.6 메인 컨트롤러 (UI · 오디오 · 정비 · 도감책 · 조합표 · 결산)
// ============================================================================

import {
  MAX_WAVES, START_GOLD, START_POP, MAX_MYTHIC_WEAPONS,
  ELEMENT_TAGS, BIOMES, calcPopUpgradeCost, getFreeItemDims,
  TIERS, SYNERGIES, CHARACTERS, WEAPONS_LIST, RELICS_LIST,
  ITEMS_BY_ID, TOTAL_CODEX_ITEMS, RECIPES, ENEMY_TYPES, ELITE_CODEX_LIST,
  getItemObtainText, evaluateRecipeMatch, findRecipeMaterials
} from './data.js';
import { SpriteEngine, drawSpriteFit } from './sprites.js';
import {
  MAX_FORGE_LV, calcForgeCost, calcAltarCost, state, bindBagShopHooks, clamp,
  getEquippedWeapons, getUsedPop, getEffectivePopMap,
  getOwnedMythicInfo, getShopSlotEffectiveCost, getAllOwnedEntries,
  getCodexItemStage, makeItem, buyPopUpgrade, toggleOverdriveMode,
  getSupplyTierMeta, pickWaveScaledSupplyItem, prayGoldenAltar, forgeSelectedWeapon,
  loadSaveData, persistSave, savePrepCheckpoint, recalcStats,
  rollShop, toggleLockShop, buyShopItem, craftRecipeFromModal,
  rotateSelectedItem, quickTransferItem, sortStorageItems,
  canShopItemCombineWithOwned, grantItemToBagOrStorage,
  startDragSession, renderDragGhost, updateDragPreview, finishDragSession, cancelActiveDrag
} from './bag-shop.js';
import {
  INT_W, INT_H, keys, joy, resetJoy, bindCombatHooks,
  resizeBattleCanvas, stopBattleLoop, startWaveBattle, setBattlePaused
} from './combat.js';
import {
  ACHIEVEMENT_CATEGORIES, ACHIEVEMENTS_LIST, ensureAchievementArchive,
  getAchievementBonuses, getAchievementSummary, checkAllAchievements
} from './achievements.js';

const $ = id => document.getElementById(id);

// ============================================================================
// 1. Web Audio 신디사이저 효과음 (스로틀링 & 음소거 지원)
// ============================================================================
let audioCtx = null;
let isMuted = false;
const sfxLastTime = {};

function ensureAudio() {
  if (isMuted) return null;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(key, freq, endFreq, dur, type = 'square', vol = 0.06, throttleMs = 45) {
  const nowMs = performance.now();
  if (throttleMs > 0 && nowMs - (sfxLastTime[key] || 0) < throttleMs) return;
  sfxLastTime[key] = nowMs;
  const ctx = ensureAudio();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch (_) {}
}

const sfx = {
  hit:    () => playTone('hit',    420, 260, 0.05, 'triangle', 0.05, 35),
  snap:   () => playTone('snap',   660, 880, 0.04, 'sine',     0.05, 40),
  shoot:  () => playTone('shoot',  540, 220, 0.06, 'square',   0.035, 55),
  slash:  () => playTone('slash',  320, 140, 0.08, 'sawtooth', 0.04, 60),
  coin:   () => playTone('coin',   880, 1320, 0.09, 'sine',    0.055, 45),
  buy:    () => playTone('buy',    520, 780, 0.11, 'triangle', 0.06, 40),
  merge:  () => { playTone('m1', 520, 780, 0.10, 'triangle', 0.07, 0); setTimeout(() => playTone('m2', 780, 1170, 0.14, 'sine', 0.07, 0), 80); },
  evolve: () => { playTone('e1', 440, 660, 0.10, 'triangle', 0.07, 0); setTimeout(() => playTone('e2', 660, 990, 0.12, 'triangle', 0.07, 0), 85); setTimeout(() => playTone('e3', 990, 1320, 0.18, 'sine', 0.08, 0), 170); },
  hurt:   () => playTone('hurt',   180, 75,  0.14, 'sawtooth', 0.08, 90),
  rush:   () => playTone('rush',   260, 520, 0.18, 'sawtooth', 0.06, 120),
  boss:   () => playTone('boss',   140, 62,  0.32, 'sawtooth', 0.09, 200),
  boom:   () => playTone('boom',   130, 40,  0.22, 'sawtooth', 0.08, 90),
  fever:  () => { playTone('f1', 660, 990, 0.12, 'sine', 0.07, 0); setTimeout(() => playTone('f2', 990, 1480, 0.22, 'sine', 0.08, 0), 110); },
  mythic: () => {
    playTone('my1', 523, 523, 0.14, 'triangle', 0.08, 0);
    setTimeout(() => playTone('my2', 659, 659, 0.14, 'triangle', 0.08, 0), 90);
    setTimeout(() => playTone('my3', 784, 784, 0.16, 'triangle', 0.08, 0), 180);
    setTimeout(() => playTone('my4', 1046, 1175, 0.32, 'sine', 0.09, 0), 270);
  }
};

function updateMuteButtons() {
  const icon = isMuted ? '🔇' : '🔊';
  if ($('muteBtn')) $('muteBtn').textContent = icon;
  if ($('prepMuteBtn')) $('prepMuteBtn').textContent = icon;
}

function toggleMute() {
  isMuted = !isMuted;
  updateMuteButtons();
  showToast(isMuted ? '🔇 효과음 꺼짐' : '🔊 효과음 켜짐', 1400);
}

let toastTimer = null;
function showToast(msg, dur = 1900) {
  const el = $('globalToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), dur);
}

const achBannerQueue = [];
let achBannerActive = false;
function pumpAchBannerQueue() {
  if (achBannerActive || !achBannerQueue.length) return;
  const def = achBannerQueue.shift();
  const el = $('achToastBanner');
  if (!el || !def) return;
  achBannerActive = true;
  if ($('achToastTitle')) $('achToastTitle').textContent = `🏆 도전과제 달성! [${def.name}]`;
  if ($('achToastSub')) $('achToastSub').textContent = `${def.secretGoal} · ${def.rewardText}`;
  el.classList.remove('hidden');
  sfx.mythic();
  setTimeout(() => {
    el.classList.add('hidden');
    achBannerActive = false;
    setTimeout(pumpAchBannerQueue, 180);
  }, 3100);
}

function onAchievementUnlock(def) {
  if (!def) return;
  persistSave();
  achBannerQueue.push(def);
  pumpAchBannerQueue();
}

let mythicCutinTimer = null;
function triggerGoldFlash(msg, mythicId = null) {
  const ov = $('goldFlashOverlay');
  if (ov) {
    ov.classList.remove('hidden', 'px-flash');
    void ov.offsetWidth;
    ov.classList.add('px-flash');
    setTimeout(() => ov.classList.add('hidden'), 430);
  }
  if (mythicId && ITEMS_BY_ID[mythicId]) {
    const cutin = $('mythicCutinOverlay');
    const box = $('mythicCutinBox');
    const cv = $('mythicCutinCanvas');
    const nameEl = $('mythicCutinName');
    const def = ITEMS_BY_ID[mythicId];
    if (cutin && box && cv && nameEl) {
      nameEl.textContent = def.name;
      drawSpriteFit(cv, SpriteEngine.getItemSprite(mythicId), { diagonal: def.type === 'weapon' });
      cutin.classList.remove('hidden');
      box.classList.remove('mythic-cutin-anim');
      void box.offsetWidth;
      box.classList.add('mythic-cutin-anim');
      sfx.mythic();
      clearTimeout(mythicCutinTimer);
      mythicCutinTimer = setTimeout(() => cutin.classList.add('hidden'), 1160);
    }
  }
  if (msg) showToast(msg, 2400);
}

function showHoverTooltip(clientX, clientY, itemId) {
  const tip = $('dragPreviewTooltip');
  const def = ITEMS_BY_ID[itemId];
  if (!tip || !def) return;
  const tier = TIERS[def.tier] || TIERS.common;
  const elemBadge = def.elem && ELEMENT_TAGS[def.elem] ? ` · ${ELEMENT_TAGS[def.elem].icon}${def.elem}` : '';
  const synBadge = def.cls && SYNERGIES[def.cls] ? `${SYNERGIES[def.cls].icon}${def.cls}` : '';
  const statLine = def.type === 'weapon'
    ? `⚔️${def.dmg} · ⏱️${def.cd}s · 📏${def.rng}`
    : (def.dirSym ? `방향 ${def.dirSym} · 👥${def.popCost}` : `👥${def.popCost}`);

  tip.innerHTML = `
    <div class="font-bold text-[#fde047]">${def.name} <span class="text-[9px] font-normal text-[#cfbe9e]">[${tier.name}]</span></div>
    <div class="text-[9px] text-amber-200">${synBadge}${elemBadge} · ${statLine}</div>
    <div class="text-[9.5px] text-[#f5ecda] mt-0.5 leading-snug">${def.desc || ''}</div>
  `;
  tip.classList.remove('hidden');
  const left = clamp(clientX + 14, 8, window.innerWidth - 235);
  const top = clamp(clientY + 14, 8, window.innerHeight - 105);
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

function hideHoverTooltip() {
  const tip = $('dragPreviewTooltip');
  if (tip) tip.classList.add('hidden');
}

// ============================================================================
// 3. 화면 전환 · 타이틀 · 런 시작 & 이어하기
// ============================================================================
function setPhase(nextPhase) {
  state.phase = nextPhase;
  hideHoverTooltip();
  cancelActiveDrag();

  $('screenTitle').classList.toggle('hidden', nextPhase !== 'TITLE');
  $('screenBattle').classList.toggle('hidden', nextPhase !== 'BATTLE');
  $('screenPrep').classList.toggle('hidden', nextPhase !== 'PREP');

  if (nextPhase === 'TITLE') {
    stopBattleLoop();
    $('endOverlay').classList.add('hidden');
    $('pauseOverlay').classList.add('hidden');
    renderTitleScreen();
  } else if (nextPhase === 'BATTLE') {
    resizeBattleCanvas();
    renderBattleWeaponStrip();
  } else if (nextPhase === 'PREP') {
    stopBattleLoop();
    renderPrepScreen();
    if (state.pendingWaveClearModal && state.lastWaveReport) {
      state.pendingWaveClearModal = false;
      openWaveClearModal();
    }
  }
}

function renderTitleScreen() {
  const arc = state.saveData.archive;
  const achSum = getAchievementSummary(arc);
  $('titleArchiveText').textContent = `최고 ${arc.bestWave}W · 처치 ${arc.totalKills} · 클리어 ${arc.clears}회 · 도감 ${arc.discovered.length}/${TOTAL_CODEX_ITEMS} · 업적 ${achSum.unlocked}/${achSum.total}`;
  if ($('titleAchBtn')) $('titleAchBtn').textContent = `🏆 도전과제 (${achSum.pct}%)`;
  $('continueRunBtn').classList.toggle('hidden', !state.saveData.checkpoint);

  const grid = $('charSelectGrid');
  grid.innerHTML = '';
  CHARACTERS.forEach(ch => {
    const active = state.selectedCharId === ch.id;
    const cs = (arc.charStats && arc.charStats[ch.id]) || { bestWave: 0, clears: 0 };
    const card = document.createElement('div');
    card.className = `p-2.5 border-2 cursor-pointer transition ${active ? 'bg-[#fffbeb] border-[#d97706] shadow-md' : 'bg-[#f5ecda] border-[#594636] opacity-85 hover:opacity-100'}`;
    card.onclick = () => { state.selectedCharId = ch.id; sfx.hit(); renderTitleScreen(); };

    const top = document.createElement('div');
    top.className = 'flex items-center gap-2';
    const c = document.createElement('canvas');
    c.width = 40; c.height = 40; c.className = 'w-9 h-9 bg-[#181310] border border-black shrink-0';
    drawSpriteFit(c, SpriteEngine.getCharSprite(ch.spriteKey));
    top.appendChild(c);
    top.insertAdjacentHTML('beforeend', `<div class="min-w-0"><div class="text-xs font-bold ellipsis">${ch.name}</div><div class="text-[9.5px] font-bold text-[#7a4b1e] ellipsis">${ch.sub}</div></div>`);
    card.appendChild(top);
    card.insertAdjacentHTML('beforeend', `<p class="text-[9.5px] text-[#3b2f27] mt-1.5 leading-snug">${ch.desc}</p>`);
    card.insertAdjacentHTML('beforeend', `<div class="text-[9px] font-bold text-[#6b421a] mt-1.5 pt-1 border-t border-[#d8c7a8]">🏆 최고 ${cs.bestWave || 0}W · 클리어 ${cs.clears || 0}회</div>`);
    grid.appendChild(card);
  });
}

function startNewRun() {
  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  const achBonus = getAchievementBonuses(state.saveData.archive);
  state.wave = 1;
  state.gold = START_GOLD;
  state.rerollCost = 3;
  state.freeRerolls = 0;
  state.kills = 0;
  state.shopPity = 0;
  state.maxPop = START_POP + (achBonus.startPop || 0);
  state.popUpgradedThisRound = false;
  state.permDmgBonus = 0;
  state.permHpBonus = 0;
  state.permCritBonus = 0;
  state.permCdrBonus = 0;
  state.altarUses = 0;
  state.overdriveMode = false;
  state.prepTab = 'syn';
  state.lastWaveReport = null;
  state.pendingMilestone = false;
  state.pendingWaveClearModal = false;
  state.nextUid = 1;
  state.bagItems = [];
  state.storageItems = [];
  state.shop = [];
  state.selection = null;
  state.waveDmgMap = new Map();
  state.totalRunDmgMap = new Map();
  state.runTrack = {
    noHitRun: true,
    altarUsed: false,
    popUpgraded: false,
    relicCoins: achBonus.startRelicCoins || 0,
    ancientRelics: []
  };

  (ch.startItems || []).forEach((id, idx) => {
    if (!ITEMS_BY_ID[id]) return;
    const xPct = idx === 0 ? 44 : 58;
    const yPct = 48;
    state.bagItems.push(makeItem(id, 1, xPct, yPct, 0));
  });

  if (achBonus.startLegendWeapon) {
    const legWeapons = WEAPONS_LIST.filter(w => w.tier === 'legendary');
    if (legWeapons.length) {
      const pick = legWeapons[Math.floor(Math.random() * legWeapons.length)];
      grantItemToBagOrStorage(pick.id, 1);
    }
  }

  recalcStats(false);
  rollShop(true);
  savePrepCheckpoint();
  sfx.buy();
  setPhase('PREP');
}

function continueSavedRun() {
  const cp = state.saveData.checkpoint;
  if (!cp) return;
  state.selectedCharId = cp.charId || 'adventurer';
  state.wave = cp.wave || 1;
  state.gold = cp.gold ?? START_GOLD;
  state.rerollCost = cp.rerollCost || 3;
  state.freeRerolls = cp.freeRerolls || 0;
  state.kills = cp.kills || 0;
  state.shopPity = cp.shopPity || 0;
  state.maxPop = cp.maxPop || START_POP;
  state.popUpgradedThisRound = !!cp.popUpgradedThisRound;
  state.permDmgBonus = cp.permDmgBonus || 0;
  state.permHpBonus = cp.permHpBonus || 0;
  state.permCritBonus = cp.permCritBonus || 0;
  state.permCdrBonus = cp.permCdrBonus || 0;
  state.altarUses = cp.altarUses || 0;
  state.overdriveMode = !!cp.overdriveMode;
  state.nextUid = 1;
  state.bagItems = (cp.bagItems || []).filter(it => it && ITEMS_BY_ID[it.id]).map(it => makeItem(it.id, it.star || 1, it.xPct ?? 50, it.yPct ?? 50, it.rot || 0, it.evoTier || 0, it.forgeLv || 0, it.savedGold || 0, 1, true));
  state.storageItems = (cp.storageItems || []).filter(it => it && ITEMS_BY_ID[it.id]).map(it => makeItem(it.id, it.star || 1, it.xPct ?? 50, it.yPct ?? 50, it.rot || 0, it.evoTier || 0, it.forgeLv || 0, it.savedGold || 0, 1, true));
  state.shop = Array.isArray(cp.shop) ? cp.shop.filter(s => s && ITEMS_BY_ID[s.id]) : [];
  if (!state.shop.length) rollShop(true);
  state.selection = null;
  state.waveDmgMap = new Map();
  state.totalRunDmgMap = new Map();
  recalcStats(false);
  if (cp.hp) state.player.hp = clamp(cp.hp, 1, state.player.maxHp);
  sfx.buy();
  setPhase('PREP');
}

function renderBattleWeaponStrip() {
  const strip = $('battleWeaponStrip');
  if (!strip) return;
  strip.innerHTML = '';
  const items = state.bagItems.filter(it => {
    const d = ITEMS_BY_ID[it.id];
    return d && (d.type === 'weapon' || d.allyType);
  });
  items.forEach(it => {
    const def = ITEMS_BY_ID[it.id];
    const pill = document.createElement('div');
    pill.className = `px-panel px-1.5 py-0.5 flex items-center gap-1 shrink-0 text-[10px] ${TIERS[def.tier].cls}`;
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32; c.className = 'w-5 h-5 shrink-0';
    drawSpriteFit(c, SpriteEngine.getItemSprite(it.id));
    pill.appendChild(c);
    const lvTxt = it.forgeLv ? ` +${it.forgeLv}` : '';
    pill.insertAdjacentHTML('beforeend', `<span class="font-bold">${def.name}${lvTxt}</span><span class="text-amber-700 font-bold">★${it.star}</span>`);
    strip.appendChild(pill);
  });
}

// ============================================================================
// 4. 정비 화면 (진형판 · 보류 창고 · 버프선 · 인스펙터 · 6칸 상점 · 시너지/DPS)
// ============================================================================
let selectedSynergyKey = null;

function getSelectedObject() {
  if (!state.selection) return null;
  if (state.selection.kind === 'bag') {
    const it = state.bagItems.find(x => x.uid === state.selection.uid);
    return it ? { ...it, isShop: false } : null;
  }
  if (state.selection.kind === 'storage') {
    const it = state.storageItems.find(x => x.uid === state.selection.uid);
    return it ? { ...it, isShop: false } : null;
  }
  if (state.selection.kind === 'shop') {
    const slot = state.shop[state.selection.idx];
    return (slot && !slot.sold) ? { id: slot.id, star: 1, rot: 0, isShop: true, cost: getShopSlotEffectiveCost(slot) } : null;
  }
  return null;
}

export function renderBuffLinesSvg() {
  const svg = $('buffLinesSvg');
  const board = $('arenaBoard');
  if (!svg || !board) return;
  const rect = board.getBoundingClientRect();
  const bw = rect.width || 420;
  const bh = rect.height || 280;
  const links = (state.drag && state.drag.active && state.drag.previewLinks)
    ? state.drag.previewLinks
    : (state.stats.buffLinks || []);

  let html = '';
  links.forEach(l => {
    const x1 = ((l.from.xPct ?? 50) / 100) * bw;
    const y1 = ((l.from.yPct ?? 50) / 100) * bh;
    const x2 = ((l.to.xPct ?? 50) / 100) * bw;
    const y2 = ((l.to.yPct ?? 50) / 100) * bh;
    const col = l.kind === 'amp' ? '#f59e0b' : '#0284c7';
    html += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="2.5" stroke-dasharray="5 3" stroke-opacity="0.82" />`;
    html += `<circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="3.5" fill="${col}" />`;
  });
  svg.innerHTML = html;
}

function renderBoardTokens(containerEl, list, boardKind) {
  if (!containerEl) return;
  containerEl.innerHTML = '';

  const selObj = getSelectedObject();
  const mythicInfo = getOwnedMythicInfo();
  const ownedEntries = getAllOwnedEntries();
  const popMap = boardKind === 'bag' ? getEffectivePopMap(list) : null;
  const buffedUids = new Set((state.stats.buffLinks || []).map(l => l.to.uid));

  list.forEach(it => {
    const def = ITEMS_BY_ID[it.id];
    if (!def) return;
    const dim = getFreeItemDims(def.shape, it.rot || 0);
    const isSel = state.selection && state.selection.kind === boardKind && state.selection.uid === it.uid;
    const isBuffed = boardKind === 'bag' && buffedUids.has(it.uid);

    let canMerge = false, canEvo = false;
    if (selObj && (!selObj.uid || selObj.uid !== it.uid)) {
      if (selObj.id === it.id && (selObj.star || 1) === (it.star || 1) && (it.star || 1) < 3) canMerge = true;
      if (evaluateRecipeMatch(selObj, it, mythicInfo, ownedEntries)) canEvo = true;
    }

    const tok = document.createElement('div');
    const isSynHi = boardKind === 'bag' && selectedSynergyKey && def.cls === selectedSynergyKey;
    tok.className = `free-token ${def.shape === 'L' ? 'shape-L' : ''} ${isSel ? 'selected' : ''} ${isSynHi ? 'syn-highlight' : ''} ${canEvo ? 'can-evo' : (canMerge ? 'can-merge' : '')} ${isBuffed ? 'buffed' : ''}`;
    if (def.cls) tok.dataset.cls = def.cls;
    tok.style.left = `${it.xPct ?? 50}%`;
    tok.style.top = `${it.yPct ?? 50}%`;
    tok.style.width = `${dim.w}px`;
    tok.style.height = `${dim.h}px`;

    const starGlow = it.star >= 3 ? 'star-3-glow' : (it.star === 2 ? 'star-2-glow' : '');
    const body = document.createElement('div');
    body.className = `free-token-body ${TIERS[def.tier].cls} ${starGlow} flex-col p-0.5`;

    const rawSpr = SpriteEngine.getItemSprite(it.id);
    const rotSpr = SpriteEngine.getRotatedSprite(rawSpr, it.rot || 0);
    const c = document.createElement('canvas');
    const cw = Math.max(36, Math.round(dim.w * 1.4));
    const ch = Math.max(36, Math.round(dim.h * 1.1));
    c.width = cw; c.height = ch;
    c.style.width = '88%';
    c.style.height = dim.h <= 46 ? '64%' : '70%';
    c.style.objectFit = 'contain';
    drawSpriteFit(c, rotSpr);
    body.appendChild(c);

    // 2줄 허용 토큰 이름 라벨 (고양이 방울 등 잘림 해결)
    const lbl = document.createElement('div');
    lbl.className = 'token-name-2line w-full text-center text-[7.5px] font-bold bg-black/70 text-[#fef3c7] px-0.5 mt-auto';
    lbl.textContent = def.name;
    body.appendChild(lbl);

    // 좌상단 별 / 연마 / 저금통 배지
    const badges = [];
    if (it.star > 1) badges.push(`★${it.star}`);
    if (it.forgeLv > 0) badges.push(`+${it.forgeLv}`);
    if (it.savedGold > 0) badges.push(`+${it.savedGold}G`);
    if (badges.length) {
      body.insertAdjacentHTML('beforeend', `<span class="absolute top-0 left-0 bg-black/80 text-[#fde047] text-[7.5px] font-bold px-0.5 leading-tight">${badges.join(' ')}</span>`);
    }

    // 우상단 실효 인구수 할인 표시 (할인 중이면 초록 강조)
    if (boardKind === 'bag' && popMap) {
      const effPop = popMap.get(it.uid) ?? def.popCost;
      if (effPop < def.popCost) {
        body.insertAdjacentHTML('beforeend', `<span class="absolute top-0 right-0 bg-emerald-700 text-white text-[7px] font-bold px-0.5 leading-tight">${effPop}</span>`);
      }
    }

    tok.appendChild(body);

    if (canEvo) {
      tok.insertAdjacentHTML('beforeend', `<span class="match-pill bg-[#7c3aed] text-white font-bold border border-black">✨진화</span>`);
    } else if (canMerge) {
      tok.insertAdjacentHTML('beforeend', `<span class="match-pill bg-[#d97706] text-white font-bold border border-black">★합성</span>`);
    }

    tok.addEventListener('pointerdown', (e) => {
      if (e.button === 2) return;
      e.stopPropagation();
      hideHoverTooltip();
      startDragSession(e, boardKind, { uid: it.uid, item: it });
    });
    tok.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      quickTransferItem(boardKind, it.uid);
    });
    tok.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      quickTransferItem(boardKind, it.uid);
    });
    tok.addEventListener('pointerenter', (e) => {
      if (!state.drag) showHoverTooltip(e.clientX, e.clientY, it.id);
    });
    tok.addEventListener('pointerleave', hideHoverTooltip);

    containerEl.appendChild(tok);
  });
}

function buildStarUpgradePreview(def, curStar = 1) {
  if (!def || curStar >= 3) return '';
  const nextStar = curStar + 1;
  const curM = curStar === 1 ? 1.0 : 1.65;
  const nextM = nextStar === 2 ? 1.65 : 2.40;
  if (def.type === 'weapon') {
    const curDmg = Math.round(def.dmg * curM);
    const nextDmg = Math.round(def.dmg * nextM);
    return `★${curStar}→★${nextStar} 합성 시: 기본 피해 ${curDmg} → ${nextDmg} (+${Math.round((nextM / curM - 1) * 100)}%)`;
  }
  const parts = [];
  if (def.dirBuff) {
    if (def.dirBuff.dmgPct) parts.push(`공+${Math.round(def.dirBuff.dmgPct * 100 * curM)}%→+${Math.round(def.dirBuff.dmgPct * 100 * nextM)}%`);
    if (def.dirBuff.cdrPct) parts.push(`공속+${Math.round(def.dirBuff.cdrPct * 100 * curM)}%→+${Math.round(def.dirBuff.cdrPct * 100 * nextM)}%`);
    if (def.dirBuff.crit) parts.push(`치명+${Math.round(def.dirBuff.crit * 100 * curM)}%→+${Math.round(def.dirBuff.crit * 100 * nextM)}%`);
    if (def.dirBuff.vamp) parts.push(`흡혈+${Math.round(def.dirBuff.vamp * 100 * curM)}%→+${Math.round(def.dirBuff.vamp * 100 * nextM)}%`);
    if (def.dirBuff.copyRight) parts.push(`복제위력 ${curStar === 1 ? '70%→90%' : '90%→115%'}`);
  }
  if (def.stat) {
    if (def.stat.dmgPct) parts.push(`공+${Math.round(def.stat.dmgPct * 100 * curM)}%→+${Math.round(def.stat.dmgPct * 100 * nextM)}%`);
    if (def.stat.maxHp) parts.push(`HP+${Math.round(def.stat.maxHp * curM)}→+${Math.round(def.stat.maxHp * nextM)}`);
    if (def.stat.crit) parts.push(`치명+${Math.round(def.stat.crit * 100 * curM)}%→+${Math.round(def.stat.crit * 100 * nextM)}%`);
    if (def.stat.cdrPct) parts.push(`공속+${Math.round(def.stat.cdrPct * 100 * curM)}%→+${Math.round(def.stat.cdrPct * 100 * nextM)}%`);
    if (def.stat.goldPct) parts.push(`골드+${Math.round(def.stat.goldPct * 100 * curM)}%→+${Math.round(def.stat.goldPct * 100 * nextM)}%`);
  }
  if (def.gimmick && !parts.length) {
    parts.push('고유 기믹 효과 대폭 강화');
  }
  if (Array.isArray(def.produces) && def.produces.length) {
    parts.push(nextStar === 2 ? '35% 확률 추가 생산' : '확정 +1 추가 생산');
  }
  return parts.length ? `★${curStar}→★${nextStar} 합성 시: ${parts.slice(0, 3).join(' · ')}` : '';
}

function renderInspector(obj) {
  const box = $('inspectorBox');
  if (!box || !obj || !ITEMS_BY_ID[obj.id]) return;
  const def = ITEMS_BY_ID[obj.id];
  const tier = TIERS[def.tier] || TIERS.common;
  const synInfo = def.cls ? SYNERGIES[def.cls] : null;
  const elemInfo = def.elem ? ELEMENT_TAGS[def.elem] : null;
  const ownedEntries = getAllOwnedEntries();
  const mythicInfo = getOwnedMythicInfo();

  box.innerHTML = '';

  const iconWrap = document.createElement('div');
  iconWrap.className = `w-14 h-14 shrink-0 border-2 flex items-center justify-center ${tier.cls}`;
  const cv = document.createElement('canvas');
  cv.width = 56; cv.height = 56; cv.className = 'w-12 h-12';
  drawSpriteFit(cv, SpriteEngine.getItemSprite(obj.id), { diagonal: def.type === 'weapon' });
  iconWrap.appendChild(cv);
  box.appendChild(iconWrap);

  const info = document.createElement('div');
  info.className = 'flex-1 min-w-0 space-y-0.5 text-[10px] leading-snug';

  const forgeTag = obj.forgeLv > 0 ? ` <span class="text-amber-700 font-bold">+${obj.forgeLv}</span>` : '';
  const synTag = synInfo ? `<span class="px-1 bg-[#3b2f27] text-[#fef3c7] font-bold text-[9px]">${synInfo.icon}${def.cls}</span>` : '';
  const elemBtnHtml = elemInfo
    ? `<button type="button" data-elem="${def.elem}" class="elem-info-btn px-1 bg-sky-700 text-white font-bold text-[9px] cursor-pointer hover:brightness-110">${elemInfo.icon}${def.elem}?</button>`
    : '';

  const statLine = def.type === 'weapon'
    ? `★${obj.star || 1} · 👥${def.popCost} · ⚔️${def.dmg} · ⏱️${def.cd}s · 📏${def.rng}`
    : `★${obj.star || 1} · 👥${def.popCost}${def.dirSym ? ` · 방향(${def.dirSym})` : ''}${obj.savedGold ? ` · 🐷적립 +${obj.savedGold}G` : ''}`;
  const starPreview = buildStarUpgradePreview(def, obj.star || 1);

  info.innerHTML = `
    <div class="flex flex-wrap items-center gap-1">
      <b class="text-[11.5px] text-[#241810]">${def.name}${forgeTag}</b>
      <span class="px-1 text-[8.5px] font-bold ${tier.badge}">${tier.name}</span>
      ${synTag}
      ${elemBtnHtml}
    </div>
    <div class="text-[9.5px] font-bold text-[#6b421a]">${statLine}</div>
    <div class="text-[9.5px] text-[#3b2f27]">${def.desc || ''}</div>
    ${starPreview ? `<div class="text-[9px] font-bold text-amber-800 bg-amber-100/80 px-1 py-0.5 border border-amber-400/60">⭐ ${starPreview}</div>` : ''}
  `;

  // 관련 조합식 전부 표시 (즉시 제작 가능 항목은 초록색 강조)
  const relRecipes = RECIPES.filter(r => r.mats.includes(obj.id) || r.res === obj.id);
  if (relRecipes.length) {
    const recWrap = document.createElement('div');
    recWrap.className = 'pt-0.5 space-y-0.5';
    relRecipes.forEach(r => {
      const ready = !!findRecipeMaterials(r, ownedEntries, mythicInfo);
      const matsTxt = r.mats.map(m => ITEMS_BY_ID[m]?.name || m).join(' + ');
      const resName = ITEMS_BY_ID[r.res]?.name || r.res;
      const line = document.createElement('div');
      line.className = `text-[9px] font-bold ${ready ? 'text-emerald-700' : 'text-[#581c87]'}`;
      line.textContent = `${ready ? '✅조합가능' : '✨진화'}: ${matsTxt} → ${resName}`;
      recWrap.appendChild(line);
    });
    info.appendChild(recWrap);
  }

  info.querySelectorAll('.elem-info-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const el = ELEMENT_TAGS[btn.dataset.elem];
      if (el) showToast(`${el.icon} ${btn.dataset.elem}: ${el.desc}`, 2600);
    };
  });

  box.appendChild(info);
}

export function renderPrepScreen() {
  recalcStats(true);
  const usedPop = getUsedPop();
  const mythicInfo = getOwnedMythicInfo();

  if ($('prepWaveBadge')) $('prepWaveBadge').textContent = `W${state.wave} 정비`;
  if ($('prepNextWaveBadge')) {
    const bmIdx = Math.min(BIOMES.length - 1, Math.floor((state.wave - 1) / 5));
    const bm = BIOMES[bmIdx] || BIOMES[0];
    const isBossW = state.wave % 5 === 0;
    const badge = $('prepNextWaveBadge');
    badge.textContent = isBossW
      ? `⚠️ ${bm.icon} ${bm.bossName} 보스전`
      : `${bm.icon} ${bm.name} · ${bm.gimmick}`;
    badge.className = isBossW
      ? 'px-2 py-0.5 bg-rose-600 text-white border border-black text-[10.5px] font-bold'
      : 'px-2 py-0.5 bg-emerald-100 text-emerald-950 border border-black text-[10.5px]';
  }
  if ($('prepHpBadge')) $('prepHpBadge').textContent = `❤️${Math.round(state.player.hp)}/${state.player.maxHp}`;
  if ($('prepPopBadge')) $('prepPopBadge').textContent = `👥 ${usedPop}/${state.maxPop}`;
  if ($('prepGold')) $('prepGold').textContent = state.gold;

  if ($('bagTitleText')) {
    const wFull = mythicInfo.weapons >= MAX_MYTHIC_WEAPONS;
    $('bagTitleText').innerHTML = `⚔️ 진형판 · 신화 <span class="${wFull ? 'text-rose-700 font-extrabold' : ''}">⚔️${mythicInfo.weapons}/${MAX_MYTHIC_WEAPONS}</span>`;
  }
  if ($('shopHeaderRule')) $('shopHeaderRule').textContent = `🛒 6칸 스마트 상점`;

  const popCost = calcPopUpgradeCost(state.wave);
  const expBtn = $('expandPopBtn');
  if (expBtn) {
    expBtn.disabled = state.popUpgradedThisRound || state.gold < popCost;
    expBtn.textContent = state.popUpgradedThisRound ? '👥 이번 턴 증설 완료' : `👥 인구수 +1 (${popCost}G)`;
  }
  if ($('storageHeaderLabel')) $('storageHeaderLabel').textContent = `🎒 보류 창고 (${state.storageItems.length})`;

  renderBoardTokens($('arenaTokens'), state.bagItems, 'bag');
  renderBoardTokens($('storageTokens'), state.storageItems, 'storage');
  renderBuffLinesSvg();

  // 6칸 스마트 상점 렌더링
  const shopGrid = $('shopGrid');
  shopGrid.innerHTML = '';
  $('pityBadge').textContent = `천장 ${state.shopPity || 0}/4`;
  const selObjForShop = getSelectedObject();
  const ownedEntriesForShop = getAllOwnedEntries();
  const catLabels = { weapon: '⚔️무기', slab: '🪨석판', special: '✨스페셜' };

  state.shop.forEach((slot, idx) => {
    const def = ITEMS_BY_ID[slot.id];
    if (!def) return;
    const effCost = getShopSlotEffectiveCost(slot);
    const isSel = state.selection && state.selection.kind === 'shop' && state.selection.idx === idx;
    let shopCanMerge = false, shopCanEvo = false;
    if (!slot.sold && selObjForShop && !selObjForShop.isShop) {
      if (selObjForShop.id === slot.id && (selObjForShop.star || 1) === 1) shopCanMerge = true;
      if (evaluateRecipeMatch(selObjForShop, { id: slot.id, star: 1 }, mythicInfo, ownedEntriesForShop)) shopCanEvo = true;
    }
    const shopCanAnyCombine = !slot.sold && !shopCanEvo && !shopCanMerge && canShopItemCombineWithOwned(slot.id);
    const ringCls = isSel
      ? 'ring-2 ring-sky-500'
      : (shopCanEvo ? 'ring-2 ring-purple-500' : (shopCanMerge ? 'ring-2 ring-amber-500' : (shopCanAnyCombine ? 'ring-2 ring-emerald-500' : '')));

    const card = document.createElement('div');
    // 모든 상점 카드(판매 완료 포함)를 h-full로 고정해 구매·리롤 시 레이아웃 흔들림 방지
    card.className = `h-full p-1 border-2 relative flex flex-col items-center text-center overflow-hidden cursor-pointer ${slot.sold ? 'bg-[#2a211c] border-[#594636] opacity-50' : `${TIERS[def.tier].cls} ${ringCls}`}`;

    if (!slot.sold) {
      const lockBtn = document.createElement('button');
      lockBtn.type = 'button';
      lockBtn.setAttribute('aria-label', slot.locked ? '상점 슬롯 잠금 해제' : '상점 슬롯 잠금');
      lockBtn.className = 'touch-target absolute top-0 right-0 text-[10px] bg-black/75 text-white border-l border-b border-black';
      lockBtn.textContent = slot.locked ? '🔒' : '🔓';
      lockBtn.onclick = (e) => { e.stopPropagation(); toggleLockShop(idx); };
      card.appendChild(lockBtn);

      if (shopCanEvo) {
        card.insertAdjacentHTML('beforeend', `<span class="absolute top-0.5 left-0.5 text-[8px] px-1 bg-[#7c3aed] text-white font-bold">✨진화</span>`);
      } else if (shopCanMerge) {
        card.insertAdjacentHTML('beforeend', `<span class="absolute top-0.5 left-0.5 text-[8px] px-1 bg-[#d97706] text-white font-bold">★합성</span>`);
      } else if (shopCanAnyCombine) {
        card.insertAdjacentHTML('beforeend', `<span class="absolute top-0.5 left-0.5 text-[8px] px-1 bg-emerald-600 text-white font-bold">✨조합</span>`);
      } else {
        const catTag = catLabels[slot.slotCat] || (idx < 3 ? '⚔️무기' : (idx < 5 ? '🪨석판' : '✨스페셜'));
        card.insertAdjacentHTML('beforeend', `<span class="absolute top-0.5 left-0.5 text-[7.5px] px-1 bg-black/75 text-[#f5b942] font-bold">${catTag}·👥${def.popCost}</span>`);
      }

      const c = document.createElement('canvas');
      c.width = 56; c.height = 56; c.className = 'w-9 h-9 mt-2 shrink-0';
      drawSpriteFit(c, SpriteEngine.getItemSprite(slot.id), { diagonal: def.type === 'weapon' });
      card.appendChild(c);

      card.insertAdjacentHTML('beforeend', `<div class="text-[9.5px] leading-tight font-bold w-full ellipsis mt-0.5">${def.name}</div>`);

      const buyBtn = document.createElement('button');
      const priceColor = effCost < slot.cost ? 'text-emerald-900' : (effCost > slot.cost ? 'text-rose-900' : '');
      buyBtn.className = `px-btn px-btn-gold w-full py-0.5 text-[9.5px] leading-tight mt-auto shrink-0 whitespace-nowrap overflow-hidden text-ellipsis ${priceColor}`;
      buyBtn.textContent = effCost !== slot.cost ? `🪙 ${effCost}G (${slot.cost})` : `🪙 ${effCost}G`;
      buyBtn.disabled = state.gold < effCost;
      buyBtn.onclick = (e) => { e.stopPropagation(); buyShopItem(idx); };
      card.appendChild(buyBtn);

      card.addEventListener('pointerdown', (e) => {
        if (e.target.tagName === 'BUTTON') return;
        hideHoverTooltip();
        startDragSession(e, 'shop', { idx, item: { id: slot.id, star: 1, rot: 0 } });
      });
      card.addEventListener('pointerenter', (e) => {
        if (!state.drag) showHoverTooltip(e.clientX, e.clientY, slot.id);
      });
      card.addEventListener('pointerleave', hideHoverTooltip);
    } else {
      card.innerHTML = `<div class="h-full w-full flex items-center justify-center text-[10px] font-bold text-[#a89476]">SOLD OUT</div>`;
    }
    shopGrid.appendChild(card);
  });

  $('rerollBtn').textContent = state.freeRerolls > 0 ? `🎲리롤 (무료 ${state.freeRerolls})` : `🎲리롤 (${state.rerollCost}G)`;
  $('rerollBtn').disabled = state.freeRerolls <= 0 && state.gold < state.rerollCost;
  $('nextWaveBtn').textContent = `${state.overdriveMode ? '🔥' : '⚔️'}W${state.wave} 출격`;

  const odBtn = $('overdriveBtn');
  if (odBtn) {
    odBtn.textContent = state.overdriveMode ? '🔥도발 ON' : '🔥도발 OFF';
    odBtn.className = state.overdriveMode
      ? 'px-btn px-btn-red px-2 py-1 text-xs font-bold'
      : 'px-btn px-2 py-1 text-xs';
  }
  const altarBtn = $('prepAltarBtn');
  if (altarBtn) {
    const aCost = calcAltarCost(state.altarUses || 0);
    altarBtn.textContent = `⛩️제단(${aCost}G)`;
  }

  const readyCnt = RECIPES.filter(r => findRecipeMaterials(r, ownedEntriesForShop, mythicInfo)).length;
  $('prepRecipeBtn').textContent = readyCnt > 0 ? `📜조합표 (${readyCnt}✨)` : '📜조합표';

  // 인스펙터 & 액션 버튼 갱신
  const selObj = getSelectedObject();
  const quickBtn = $('quickMoveBtn');
  const sellBtn = $('sellSelectedBtn');
  const forgeBtn = $('forgeWeaponBtn');
  const rotBtn = $('rotateBtn');

  if (selObj && !selObj.isShop && ITEMS_BY_ID[selObj.id]) {
    const def = ITEMS_BY_ID[selObj.id];
    const baseC = def.type === 'weapon' ? TIERS[def.tier].wCost : TIERS[def.tier].rCost;
    const rawVal = def.sellPrice ? def.sellPrice : Math.max(2, Math.floor(baseC * (selObj.star === 1 ? 0.5 : selObj.star === 2 ? 1.1 : 2.0)));
    const prodMult = def.isProduct ? (1 + (state.stats.prodSellBonus || 0)) : 1.0;
    const baseVal = Math.round(rawVal * prodMult);
    const piggyBonus = selObj.savedGold || 0;
    const val = baseVal + piggyBonus;

    if (quickBtn) {
      quickBtn.disabled = false;
      const inBag = state.selection.kind === 'bag';
      quickBtn.textContent = inBag ? '📥창고로' : '📤진형판';
      quickBtn.onclick = () => quickTransferItem(state.selection.kind, state.selection.uid);
    }

    sellBtn.disabled = false;
    sellBtn.textContent = piggyBonus > 0 ? `💥깨뜨리기 +${val}G` : `💰판매 +${val}G`;
    sellBtn.onclick = () => {
      state.gold += val;
      if (piggyBonus > 0) triggerGoldFlash(`💥 돼지저금통 대폭발! 적립 이자 포함 +${val}G 획득!`);
      if (state.selection.kind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== state.selection.uid);
      else if (state.selection.kind === 'storage') state.storageItems = state.storageItems.filter(x => x.uid !== state.selection.uid);
      state.selection = null;
      sfx.coin();
      recalcStats(true);
      savePrepCheckpoint();
      renderPrepScreen();
    };

    if (def.type === 'weapon') {
      const lv = selObj.forgeLv || 0;
      const fCost = calcForgeCost(lv);
      forgeBtn.disabled = lv >= MAX_FORGE_LV || state.gold < fCost;
      forgeBtn.textContent = lv >= MAX_FORGE_LV ? '🔨MAX' : `🔨연마 ${fCost}G`;
    } else {
      forgeBtn.disabled = true;
      forgeBtn.textContent = '🔨연마';
    }

    rotBtn.disabled = def.shape === '1x1';
    renderInspector(selObj);
  } else {
    if (quickBtn) { quickBtn.disabled = true; quickBtn.textContent = '📥창고로'; quickBtn.onclick = null; }
    sellBtn.disabled = true; sellBtn.textContent = '💰판매';
    forgeBtn.disabled = true; forgeBtn.textContent = '🔨연마';
    rotBtn.disabled = true;
    if (selObj && selObj.isShop) {
      renderInspector(selObj);
    } else {
      $('inspectorBox').innerHTML = `<div class="text-[10px] text-[#594636] mx-auto my-auto text-center">아이템 클릭·드래그 · <b>더블클릭/우클릭</b>으로 진형판↔창고 즉시 이동 · 무기 선택 시 <b>🔨연마</b>!</div>`;
    }
  }

  renderSynergyAndDpsDrawer();
}

function updateSynergyHighlights(hoverKey = null) {
  const activeKey = hoverKey || selectedSynergyKey;
  const arena = $('arenaTokens');
  if (!arena) return;
  arena.querySelectorAll('.free-token').forEach(tok => {
    tok.classList.toggle('syn-highlight', !!activeKey && tok.dataset.cls === activeKey);
  });
}

function renderSynergyAndDpsDrawer() {
  const isSyn = state.prepTab === 'syn';
  if ($('drawerSyn')) $('drawerSyn').classList.toggle('hidden', !isSyn);
  if ($('drawerDps')) $('drawerDps').classList.toggle('hidden', isSyn);

  document.querySelectorAll('.ptab-btn').forEach(btn => {
    const active = btn.dataset.ptab === state.prepTab;
    btn.classList.toggle('px-btn-gold', active);
  });

  const synList = $('synergyList');
  const synDetail = $('synergyDetailBox');
  if (synList) {
    synList.innerHTML = '';
    const entries = Object.entries(state.stats.synCounts || {})
      .filter(([, cnt]) => cnt > 0)
      .sort((a, b) => b[1] - a[1]);

    if (!entries.length) {
      selectedSynergyKey = null;
      if (synDetail) synDetail.classList.add('hidden');
      synList.innerHTML = `<span class="text-[10px] text-[#594636]">진형판에 무기·석판·유물·동료를 배치하면 12대 시너지가 활성화됩니다.</span>`;
    } else {
      if (selectedSynergyKey && !entries.some(([k]) => k === selectedSynergyKey)) {
        selectedSynergyKey = null;
      }
      entries.forEach(([k, cnt]) => {
        const info = SYNERGIES[k];
        if (!info) return;
        const lv = state.stats.synLevels?.[k] || 0;
        const isSel = selectedSynergyKey === k;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `px-1.5 py-0.5 leading-none text-[9.5px] font-bold border border-black cursor-pointer ${
          lv >= 2 ? 'bg-amber-400 text-[#1b120c]' : (lv >= 1 ? 'bg-emerald-600 text-white' : 'bg-[#efe2c6] text-[#3b2f27]')
        } ${isSel ? 'ring-2 ring-sky-500' : ''}`;
        btn.textContent = `${info.icon}${k} ${cnt}/4`;
        btn.onmouseenter = () => updateSynergyHighlights(k);
        btn.onmouseleave = () => updateSynergyHighlights(null);
        btn.onclick = () => {
          selectedSynergyKey = (selectedSynergyKey === k) ? null : k;
          sfx.hit();
          updateSynergyHighlights(null);
          renderSynergyAndDpsDrawer();
        };
        synList.appendChild(btn);
      });

      if (synDetail) {
        if (selectedSynergyKey && SYNERGIES[selectedSynergyKey]) {
          const info = SYNERGIES[selectedSynergyKey];
          const cnt = state.stats.synCounts?.[selectedSynergyKey] || 0;
          const lv = state.stats.synLevels?.[selectedSynergyKey] || 0;
          synDetail.classList.remove('hidden');
          synDetail.innerHTML = `
            <div class="font-bold text-[#7a4b1e]">${info.icon} ${selectedSynergyKey} 시너지 (${cnt}/4)</div>
            <div class="${lv >= 1 ? 'font-bold text-emerald-800' : 'text-[#594636]'}">• (2) ${info.bonus[0]}</div>
            <div class="${lv >= 2 ? 'font-bold text-amber-800' : 'text-[#594636]'}">• (4) ${info.bonus[1]}</div>
          `;
        } else {
          synDetail.classList.add('hidden');
        }
      }
    }
    updateSynergyHighlights(null);
  }

  // 직전 웨이브 피해량 미터
  const listEl = $('dmgMeterList');
  const totEl = $('dmgMeterTotal');
  if (listEl && totEl) {
    const arr = [...(state.waveDmgMap || new Map()).entries()]
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1]);
    const total = arr.reduce((s, [, v]) => s + v, 0);
    totEl.textContent = `직전 웨이브 총 피해: ${Math.round(total).toLocaleString()}`;
    listEl.innerHTML = '';
    if (!arr.length) {
      listEl.innerHTML = `<div class="text-[#594636]">전투를 마치면 무기별 피해량이 기록됩니다.</div>`;
    } else {
      arr.slice(0, 8).forEach(([wid, dmg]) => {
        const pct = total > 0 ? Math.round((dmg / total) * 100) : 0;
        const name = ITEMS_BY_ID[wid]?.name || wid;
        listEl.insertAdjacentHTML('beforeend', `
          <div class="flex items-center gap-1.5">
            <span class="w-24 ellipsis font-bold">${name}</span>
            <div class="flex-1 h-2.5 bg-[#d8c7a8] border border-[#594636] overflow-hidden">
              <div class="h-full bg-amber-600" style="width:${pct}%"></div>
            </div>
            <span class="w-16 text-right font-bold">${Math.round(dmg).toLocaleString()}</span>
          </div>
        `);
      });
    }
  }
}

// ============================================================================
// 5. 웨이브 결산 · 보스 마일스톤 · 조합표 모달
// ============================================================================
function openWaveClearModal() {
  const rep = state.lastWaveReport;
  if (!rep) return;
  $('waveClearTitle').textContent = `🎉 W${rep.clearedWave} 클리어!`;
  const prodHtml = rep.producedNames?.length
    ? `<div>• 🌾 생산 산출물: <b>${rep.producedNames.join(', ')}</b> (보류 창고)</div>` : '';
  const piggyHtml = rep.piggyInterestTotal > 0
    ? `<div>• 🐖 배부른 돼지저금통 적립: <b>+${rep.piggyInterestTotal}G</b></div>` : '';
  const merchHtml = rep.merchantInterest > 0
    ? `<div>• 💰 상인 시너지 이자: <b>+${rep.merchantInterest}G</b></div>` : '';
  const bossWarn = rep.nextIsBoss
    ? `<div class="mt-1 p-1.5 bg-rose-100 border border-rose-700 text-rose-900 font-bold">⚠️ 다음 웨이브(W${state.wave})는 보스전입니다!</div>` : '';

  $('waveClearBody').innerHTML = `
    <div>• 클리어 보상: <b>+${rep.clearGold}G</b> · 전리품/경제: <b>+${rep.lootGold}G</b></div>
    <div>• 처치 수: <b>${rep.kills}마리</b> · 받은 피해: <b>${rep.damageTaken}</b> · 회복: <b>+${rep.healTotal} HP</b></div>
    <div>• MVP 처치: <b>${rep.topKillName}</b> (${rep.topKillVal}킬)</div>
    <div>• 최대 인구수 자동 확장: <b>👥 +1 (현재 ${state.maxPop})</b></div>
    ${prodHtml}${piggyHtml}${merchHtml}${bossWarn}
  `;
  $('waveClearModal').classList.remove('hidden');
}

function openMilestoneModal() {
  state.pendingMilestone = false;
  const clearedWave = Math.max(1, state.wave - 1);
  $('milestoneTitle').textContent = `🎁 W${clearedWave} 보스 돌파 마일스톤 보상 (택 1)`;
  const box = $('milestoneChoices');
  box.innerHTML = '';

  const supplyMeta = getSupplyTierMeta(clearedWave);
  const randSupply = pickWaveScaledSupplyItem(clearedWave);

  const choices = [
    {
      title: '👥 진형 대확장 + 군자금',
      desc: '최대 인구수 +1 & 보너스 골드 +12G 즉시 획득',
      apply: () => { state.maxPop += 1; state.gold += 12; showToast('👥 인구수 +1 & +12G 획득!'); }
    },
    {
      title: '⚔️ 영구 각성 + 완전 회복',
      desc: '모든 공격력 영구 +15% & 체력 100% 회복',
      apply: () => { state.permDmgBonus += 0.15; recalcStats(false); state.player.hp = state.player.maxHp; showToast('⚔️ 공격력 영구 +15% & 체력 완전 회복!'); }
    },
    {
      title: `🌟 ${supplyMeta.label} 보급: ${randSupply?.name || '보급 장비'}`,
      desc: `[${randSupply?.name || '보급 장비'}] 지급 & 무료 리롤 +2회`,
      apply: () => {
        if (randSupply) grantItemToBagOrStorage(randSupply.id, 1);
        state.freeRerolls += 2;
        showToast(`🌟 ${supplyMeta.label} [${randSupply?.name}] & 무료 리롤 +2회 획득!`);
      }
    }
  ];

  choices.forEach(ch => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'px-btn w-full p-2.5 text-left space-y-0.5';
    btn.innerHTML = `<div class="text-xs font-bold text-[#3a2312]">${ch.title}</div><div class="text-[10px] font-normal text-[#594636]">${ch.desc}</div>`;
    btn.onclick = () => {
      ch.apply();
      sfx.evolve();
      $('milestoneModal').classList.add('hidden');
      recalcStats(true);
      savePrepCheckpoint();
      renderPrepScreen();
    };
    box.appendChild(btn);
  });

  $('milestoneModal').classList.remove('hidden');
}

function openAltarModal() {
  const cost = calcAltarCost(state.altarUses || 0);
  const supplyMeta = getSupplyTierMeta(state.wave);
  $('altarInfoText').innerHTML = `현재 헌납 비용: <b class="text-amber-800">${cost}G</b> (보유 <b>${state.gold}G</b> · 누적 축복 ${state.altarUses || 0}회)<br>영구 보너스: 공 +${Math.round((state.permDmgBonus || 0) * 100)}% · 체력 +${state.permHpBonus || 0} · 치명 +${Math.round((state.permCritBonus || 0) * 100)}% · 공속 +${Math.round((state.permCdrBonus || 0) * 100)}%`;
  const box = $('altarChoices');
  box.innerHTML = '';

  const opts = [
    { key: 'dmg',    title: '⚔️ 전쟁의 축복', desc: '모든 공격력 영구 +8% 증가' },
    { key: 'hp',     title: '❤️ 생명의 축복', desc: '최대 체력 영구 +22 & 즉시 22 회복' },
    { key: 'crit',   title: '⚡ 신속의 축복', desc: '치명타 확률 +5% & 공격속도 +4% 영구 증가' },
    { key: 'legend', title: supplyMeta.btnTitle, desc: supplyMeta.desc }
  ];

  opts.forEach(o => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.disabled = state.gold < cost;
    btn.className = 'px-btn w-full p-2.5 text-left flex items-center justify-between gap-2';
    btn.innerHTML = `
      <div>
        <div class="text-xs font-bold text-[#3a2312]">${o.title}</div>
        <div class="text-[10px] font-normal text-[#594636]">${o.desc}</div>
      </div>
      <span class="px-2 py-0.5 bg-amber-200 border border-black text-[10px] font-bold text-amber-950 shrink-0">🪙 ${cost}G</span>
    `;
    btn.onclick = () => {
      if (prayGoldenAltar(o.key)) openAltarModal();
    };
    box.appendChild(btn);
  });

  $('altarModal').classList.remove('hidden');
}

function openRecipeModal() {
  $('recipeModalTitle').textContent = `📜 전체 진화 조합표 (${RECIPES.length}종)`;
  const body = $('recipeBody');
  body.innerHTML = '';

  const owned = getAllOwnedEntries();
  const mythicInfo = getOwnedMythicInfo();
  const sorted = [...RECIPES].map(r => ({
    r,
    ready: !!findRecipeMaterials(r, owned, mythicInfo)
  })).sort((a, b) => Number(b.ready) - Number(a.ready));

  sorted.forEach(({ r, ready }) => {
    const resDef = ITEMS_BY_ID[r.res];
    if (!resDef) return;
    const card = document.createElement('div');
    card.className = `p-2 border-2 flex items-center justify-between gap-2 ${ready ? 'bg-emerald-50 border-emerald-600' : 'bg-[#f5ecda] border-[#8c7350]'}`;

    const left = document.createElement('div');
    left.className = 'flex-1 min-w-0 space-y-1';
    const matsText = r.mats.map(m => ITEMS_BY_ID[m]?.name || m).join(' + ');
    left.innerHTML = `
      <div class="text-[10px] text-[#594636] leading-snug">${matsText}</div>
      <div class="text-xs font-bold text-[#241810] flex items-center gap-1">
        <span>→ ${resDef.name}</span>
        <span class="px-1 text-[8.5px] ${TIERS[resDef.tier].badge}">${TIERS[resDef.tier].name}</span>
      </div>
    `;
    card.appendChild(left);

    const right = document.createElement('div');
    right.className = 'flex items-center gap-1.5 shrink-0';
    const c = document.createElement('canvas');
    c.width = 48; c.height = 48; c.className = 'w-9 h-9 bg-[#ede8dc] border border-black';
    drawSpriteFit(c, SpriteEngine.getItemSprite(r.res));
    right.appendChild(c);

    if (ready && state.phase === 'PREP') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'px-btn px-btn-purple px-2 py-1 text-[10px]';
      btn.textContent = '✨조합';
      btn.onclick = () => {
        if (craftRecipeFromModal(r)) openRecipeModal();
      };
      right.appendChild(btn);
    }
    card.appendChild(right);
    body.appendChild(card);
  });

  $('recipeModal').classList.remove('hidden');
}

// ============================================================================
// 6. 13중 레이어 도감책 모달 (2단계 해금 · 몬스터 3분류 · 원소 사전 · 하이퍼링크 점프)
// ============================================================================
const CODEX_TABS = ['무기 도감', '석판 도감', '유물 도감', '몬스터 도감'];
let codexTabIdx = 0;
let codexTierFilter = 'all';
let codexOnlyFound = false;
let codexShowElemGuide = false;
const codexSelectedIdx = [0, 0, 0, 0];
const codexScrollMemory = [0, 0, 0, 0];
let codexPulseTimer = null;

function drawCodexFallbackBook() {
  const c = $('codexBookCanvas');
  if (!c) return;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, 255, 144);
  g.fillStyle = '#24150d'; g.fillRect(6, 6, 243, 132);
  g.fillStyle = '#5c3319'; g.fillRect(8, 8, 239, 128);
  g.fillStyle = '#f2e4c4'; g.fillRect(16, 12, 110, 120);
  g.fillStyle = '#ebd9b3'; g.fillRect(129, 12, 110, 120);
  g.fillStyle = '#7c5229'; g.fillRect(126, 10, 3, 124);
}

function fitCodexStage() {
  const st = $('codexBookStage');
  if (!st) return;
  const scale = Math.min((window.innerWidth - 20) / 765, (window.innerHeight - 20) / 432, 1.32);
  st.style.transform = `scale(${Math.max(0.42, scale)})`;
}

function getCodexTabEntries(tabIdx) {
  if (tabIdx === 0) {
    return WEAPONS_LIST.map(it => {
      const stage = getCodexItemStage(it.id);
      return { kind: 'item', id: it.id, name: it.name, tier: it.tier, found: stage >= 1, stage, def: it };
    });
  }
  if (tabIdx === 1) {
    return RELICS_LIST.filter(it => it.shopCat === 'slab').map(it => {
      const stage = getCodexItemStage(it.id);
      return { kind: 'item', id: it.id, name: it.name, tier: it.tier, found: stage >= 1, stage, def: it };
    });
  }
  if (tabIdx === 2) {
    return RELICS_LIST.filter(it => it.shopCat !== 'slab').map(it => {
      const stage = getCodexItemStage(it.id);
      return { kind: 'item', id: it.id, name: it.name, tier: it.tier, found: stage >= 1, stage, def: it };
    });
  }
  // 몬스터 탭: 일반 / 엘리트 / 보스 3분류
  const normals = Object.entries(ENEMY_TYPES)
    .filter(([, et]) => !et.isBoss)
    .map(([id, et]) => ({ kind: 'monster', monRank: 'normal', id, frame: et.frames[0], name: et.name, found: true, et }));
  const elites = ELITE_CODEX_LIST.map(el => ({
    kind: 'monster', monRank: 'elite', id: el.id, frame: el.id, name: el.name, found: true,
    et: ENEMY_TYPES[el.base] || ENEMY_TYPES.slime, customDesc: el.desc
  }));
  const bosses = Object.entries(ENEMY_TYPES)
    .filter(([, et]) => et.isBoss)
    .map(([id, et]) => ({ kind: 'monster', monRank: 'boss', id, frame: et.frames[0], name: et.name, found: true, et }));
  return [...normals, ...elites, ...bosses];
}

function renderCodexBook(restoreScroll = true) {
  const allEntries = getCodexTabEntries(codexTabIdx);
  const filtered = allEntries.filter(e => {
    if (codexOnlyFound && !e.found) return false;
    if (codexTierFilter !== 'all') {
      if (e.kind === 'monster' && e.monRank !== codexTierFilter) return false;
      if (e.kind === 'item' && e.tier !== codexTierFilter) return false;
    }
    return true;
  });

  document.querySelectorAll('.cb-bookmark').forEach(btn => {
    btn.classList.toggle('active', Number(btn.dataset.tab) === codexTabIdx);
  });

  $('codexTabTitle').textContent = CODEX_TABS[codexTabIdx];
  const discAll = state.saveData.archive.discovered.length;
  const pct = Math.round((discAll / Math.max(1, TOTAL_CODEX_ITEMS)) * 100);
  $('codexRateText').textContent = `수집률 ${pct}% (${discAll}/${TOTAL_CODEX_ITEMS})`;
  $('codexOnlyFoundBtn').textContent = codexOnlyFound ? '발견만' : '전체 보기';

  // 필터 바
  const fBar = $('codexFilterBar');
  fBar.innerHTML = '';
  const filters = codexTabIdx === 3
    ? [['all', '전체'], ['normal', '일반'], ['elite', '엘리트'], ['boss', '보스']]
    : [['all', '전체'], ['common', '일반'], ['rare', '희귀'], ['unique', '유니크'], ['legendary', '전설'], ['mythic', '신화']];

  filters.forEach(([key, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `px-1.5 py-0.5 border border-black font-bold cursor-pointer shrink-0 ${codexTierFilter === key ? 'bg-[#facc15] text-[#1b120c]' : 'bg-[#efe2c6] text-[#3b2f27]'}`;
    b.textContent = label;
    b.onclick = () => {
      codexTierFilter = key;
      codexSelectedIdx[codexTabIdx] = 0;
      sfx.hit();
      renderCodexBook(false);
    };
    fBar.appendChild(b);
  });

  // 좌측 30칸+ 겹침 슬롯 그리드
  const grid = $('codexSlotGrid');
  grid.innerHTML = '';
  const cols = 6;
  const rows = Math.max(5, Math.ceil(filtered.length / cols));
  grid.style.height = `${rows * 45 + 6}px`;

  if (codexSelectedIdx[codexTabIdx] >= filtered.length) {
    codexSelectedIdx[codexTabIdx] = Math.max(0, filtered.length - 1);
  }
  const selIdx = codexSelectedIdx[codexTabIdx];

  filtered.forEach((entry, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const slot = document.createElement('button');
    slot.type = 'button';
    const clsRank = entry.kind === 'monster' ? `mon-${entry.monRank}` : `tier-${entry.tier}`;
    slot.className = `cb-slot ${clsRank} ${entry.found ? '' : 'undiscovered'} ${idx === selIdx ? 'selected' : ''}`;
    slot.style.left = `${col * 45}px`;
    slot.style.top = `${row * 45}px`;
    slot.style.zIndex = idx === selIdx ? 6 : (1 + row);

    const cv = document.createElement('canvas');
    cv.width = 48; cv.height = 48;
    const raw = entry.kind === 'monster'
      ? SpriteEngine.getCharSprite(entry.frame)
      : SpriteEngine.getItemSprite(entry.id);
    drawSpriteFit(cv, entry.found ? raw : SpriteEngine.getDarkSilhouette(raw, '#261c15'));
    slot.appendChild(cv);

    if (entry.kind === 'item' && entry.stage >= 2) {
      slot.insertAdjacentHTML('beforeend', `<span class="cb-master-star" title="2단계 마스터">★</span>`);
    }

    slot.onclick = () => {
      codexSelectedIdx[codexTabIdx] = idx;
      codexShowElemGuide = false;
      sfx.hit();
      renderCodexBook(false);
    };
    grid.appendChild(slot);
  });

  const cursor = $('codexCornerCursor');
  if (filtered.length > 0) {
    cursor.classList.remove('hidden');
    cursor.style.left = `${(selIdx % cols) * 45}px`;
    cursor.style.top = `${Math.floor(selIdx / cols) * 45}px`;
  } else {
    cursor.classList.add('hidden');
  }

  const foundInTab = allEntries.filter(e => e.found).length;
  $('codexGridStatus').textContent = `발견 ${foundInTab} / ${allEntries.length}개`;

  const vp = $('codexGridViewport');
  if (vp && restoreScroll) vp.scrollTop = codexScrollMemory[codexTabIdx] || 0;

  renderCodexDetail(filtered[selIdx] || null);
}

function renderCodexDetail(entry) {
  const mag = $('codexMagCanvas');
  const nameEl = $('codexDetailName');
  const badgesEl = $('codexDetailBadges');
  const statsEl = $('codexDetailStats');
  const descEl = $('codexDetailDesc');
  const recEl = $('codexDetailRecipes');

  if (codexShowElemGuide) {
    mag.getContext('2d').clearRect(0, 0, mag.width, mag.height);
    nameEl.textContent = '🔥 7대 원소 속성 사전';
    badgesEl.innerHTML = `<span class="px-1.5 py-0.5 bg-amber-600 text-white text-[9px] font-bold">전투 상태이상 가이드</span>`;
    statsEl.textContent = '원소 무기는 적중 시 고유 상태이상을 부여합니다.';
    descEl.innerHTML = Object.entries(ELEMENT_TAGS)
      .map(([k, v]) => `<div class="mb-1"><b>${v.icon} ${k}</b>: ${v.desc}</div>`)
      .join('');
    recEl.innerHTML = '';
    return;
  }

  if (!entry) {
    mag.getContext('2d').clearRect(0, 0, mag.width, mag.height);
    nameEl.textContent = '항목 없음';
    badgesEl.innerHTML = '';
    statsEl.textContent = '-';
    descEl.textContent = '표시할 항목이 없습니다.';
    recEl.innerHTML = '';
    return;
  }

  const rawSpr = entry.kind === 'monster'
    ? SpriteEngine.getCharSprite(entry.frame)
    : SpriteEngine.getItemSprite(entry.id);
  drawSpriteFit(mag, entry.found ? rawSpr : SpriteEngine.getDarkSilhouette(rawSpr, '#261c15'), { diagonal: entry.kind === 'item' && entry.def?.type === 'weapon' });

  if (entry.kind === 'monster') {
    const rankMeta = {
      normal: { label: '일반', cls: 'bg-stone-600 text-white' },
      elite:  { label: '엘리트', cls: 'bg-purple-700 text-white' },
      boss:   { label: '보스', cls: 'bg-rose-600 text-white' }
    }[entry.monRank] || { label: '일반', cls: 'bg-stone-600 text-white' };

    nameEl.textContent = entry.name;
    badgesEl.innerHTML = `<span class="px-1.5 py-0.5 text-[9px] font-bold ${rankMeta.cls}">${rankMeta.label}</span>`;
    statsEl.textContent = `체력 ${entry.et.hp} · 공격 ${entry.et.dmg} · 속도 ${entry.et.spd} · 보상 ${entry.et.gold}G`;
    descEl.textContent = entry.customDesc || (entry.et.isBoss
      ? '각 바이옴의 5웨이브마다 출현하는 강력한 보스입니다. 체력 50% 이하에서 2페이즈로 각성합니다.'
      : (entry.et.ranged ? '원거리 투사체를 발사하며 진형을 압박하는 몬스터입니다.' : '플레이어에게 빠르게 접근해 근접 공격을 가하는 몬스터입니다.'));
    recEl.innerHTML = '';
    return;
  }

  const def = entry.def;
  const tier = TIERS[def.tier] || TIERS.common;
  nameEl.textContent = entry.found ? entry.name : '??? (미발견)';

  let badgeHtml = `<span class="px-1.5 py-0.5 text-[9px] font-bold ${tier.badge}">${tier.name}</span>`;
  if (entry.found && def.cls && SYNERGIES[def.cls]) {
    badgeHtml += `<span class="px-1.5 py-0.5 text-[9px] font-bold bg-[#3b2f27] text-[#fef3c7]">${SYNERGIES[def.cls].icon}${def.cls}</span>`;
  }
  if (entry.found && def.elem && ELEMENT_TAGS[def.elem]) {
    badgeHtml += `<button type="button" data-elem="${def.elem}" class="codex-elem-btn px-1.5 py-0.5 text-[9px] font-bold bg-sky-700 text-white cursor-pointer">${ELEMENT_TAGS[def.elem].icon}${def.elem}?</button>`;
  }
  if (entry.stage >= 2) {
    badgeHtml += `<span class="px-1.5 py-0.5 text-[9px] font-bold bg-amber-500 text-[#1b120c]">★마스터</span>`;
  } else if (entry.stage === 1) {
    badgeHtml += `<span class="px-1.5 py-0.5 text-[9px] font-bold bg-emerald-700 text-white">1단계 발견</span>`;
  }
  badgesEl.innerHTML = badgeHtml;
  badgesEl.querySelectorAll('.codex-elem-btn').forEach(btn => {
    btn.onclick = () => {
      const el = ELEMENT_TAGS[btn.dataset.elem];
      if (el) showToast(`${el.icon} ${btn.dataset.elem}: ${el.desc}`, 2600);
    };
  });

  if (!entry.found) {
    const obtainTxt = getItemObtainText(entry.id);
    statsEl.textContent = obtainTxt ? `📍 획득처: ${obtainTxt}` : '상점 구매 또는 진화 조합으로 발견하세요.';
    descEl.textContent = '아직 기록되지 않은 미발견 항목입니다.';
  } else {
    const obtainTxt = getItemObtainText(entry.id);
    statsEl.textContent = def.type === 'weapon'
      ? `공격 ${def.dmg} · 쿨 ${def.cd}s · 사거리 ${def.rng} · 👥${def.popCost}`
      : `👥${def.popCost}${def.dirSym ? ` · 방향(${def.dirSym})` : ''} · 사용 ${state.saveData.archive.usedCounts?.[entry.id] || 0}회`;
    descEl.innerHTML = `
      <div>${def.desc || ''}</div>
      ${obtainTxt ? `<div class="mt-1 text-[9.5px] font-bold text-sky-900">📍 획득처: ${obtainTxt}</div>` : ''}
    `;
  }

  // 관련 조합식 (제작법 & 재료 활용처 · 클릭 시 해당 도감 항목으로 즉시 점프)
  recEl.innerHTML = '';
  const madeBy = RECIPES.filter(r => r.res === entry.id);
  const usedIn = RECIPES.filter(r => r.mats.includes(entry.id));

  const mkLinkBtn = (id, label) =>
    `<button type="button" data-jump-id="${id}" class="codex-jump-btn underline decoration-dotted font-bold text-[#5c2c0e] hover:text-amber-700 cursor-pointer">${label}</button>`;

  if (madeBy.length) {
    recEl.insertAdjacentHTML('beforeend', `<div class="text-[10px] font-bold text-[#7c2d12] border-t border-[#cbb896] pt-1.5">🔨 제작 공식 (클릭해 이동)</div>`);
    madeBy.forEach(r => {
      const txt = r.mats.map(m => mkLinkBtn(m, ITEMS_BY_ID[m]?.name || m)).join(' + ');
      recEl.insertAdjacentHTML('beforeend', `<div class="text-[10px] bg-[#efe1c2] border border-[#b3996b] px-1.5 py-0.5">${txt} → <b>${entry.found ? entry.name : '???'}</b></div>`);
    });
  }
  if (usedIn.length) {
    recEl.insertAdjacentHTML('beforeend', `<div class="text-[10px] font-bold text-[#581c87] border-t border-[#cbb896] pt-1.5">✨ 상위 진화 재료 (클릭해 이동)</div>`);
    usedIn.slice(0, 6).forEach(r => {
      const resDef = ITEMS_BY_ID[r.res];
      const resKnown = getCodexItemStage(r.res) >= 1;
      const txt = r.mats.map(m => mkLinkBtn(m, ITEMS_BY_ID[m]?.name || m)).join(' + ');
      const resLabel = resKnown && resDef ? mkLinkBtn(r.res, resDef.name) : '<b>???</b>';
      recEl.insertAdjacentHTML('beforeend', `<div class="text-[10px] bg-[#efe1c2] border border-[#b3996b] px-1.5 py-0.5">${txt} → ${resLabel}</div>`);
    });
  }

  recEl.querySelectorAll('.codex-jump-btn').forEach(btn => {
    btn.onclick = () => jumpToCodexItem(btn.dataset.jumpId);
  });
}

function jumpToCodexItem(id) {
  const def = ITEMS_BY_ID[id];
  if (!def) return;
  const targetTab = def.type === 'weapon' ? 0 : (def.shopCat === 'slab' ? 1 : 2);
  codexTabIdx = targetTab;
  codexTierFilter = 'all';
  codexOnlyFound = false;
  codexShowElemGuide = false;
  const entries = getCodexTabEntries(targetTab);
  const idx = entries.findIndex(e => e.id === id);
  if (idx !== -1) {
    codexSelectedIdx[targetTab] = idx;
    const row = Math.floor(idx / 6);
    codexScrollMemory[targetTab] = Math.max(0, row * 45 - 60);
  }
  sfx.hit();
  renderCodexBook(true);
}

function openCodexModal() {
  drawCodexFallbackBook();
  fitCodexStage();
  codexShowElemGuide = false;
  $('codexModal').classList.remove('hidden');
  renderCodexBook(true);
  clearInterval(codexPulseTimer);
  codexPulseTimer = setInterval(() => {
    const cur = $('codexCornerCursor');
    if (cur) cur.classList.toggle('pulse');
  }, 330);
}

function closeCodexModal() {
  $('codexModal').classList.add('hidden');
  clearInterval(codexPulseTimer);
  codexPulseTimer = null;
}

// ============================================================================
// 6-B. 🏆 비밀 도전과제 모달 (이름만 공개 · 미달성 목표는 ???로 비공개)
// ============================================================================
let achCatFilter = 'all';

function renderAchievementModal() {
  const arc = state.saveData.archive;
  const ac = ensureAchievementArchive(arc);
  const unlockedSet = new Set(ac?.unlocked || []);
  const sum = getAchievementSummary(arc);
  const bonus = getAchievementBonuses(arc);

  if ($('achSummaryText')) $('achSummaryText').textContent = `${sum.unlocked} / ${sum.total} (${sum.pct}%)`;
  if ($('achBonusBar')) {
    const parts = [];
    if (bonus.startRelicCoins > 0) parts.push(`🪙 방랑상점 초기 재화 +${bonus.startRelicCoins}`);
    if (bonus.startPop > 0) parts.push(`👥 시작 인구수 +${bonus.startPop}`);
    if (bonus.permCrit > 0) parts.push(`🎯 영구 치명타 +${Math.round(bonus.permCrit * 100)}%`);
    if (bonus.permSpd > 0) parts.push(`👟 영구 이속 +${Math.round(bonus.permSpd * 100)}%`);
    if (bonus.bonusProj > 0) parts.push(`🏹 기본 투사체 +${bonus.bonusProj}`);
    if (bonus.extraAttack > 0) parts.push(`⚔️ 기본 공격 횟수 +${bonus.extraAttack}`);
    if (bonus.unlockedItems.size > 0) parts.push(`🔓 해금 보상 ${bonus.unlockedItems.size}종`);
    $('achBonusBar').innerHTML = parts.length
      ? `<b class="text-[#7a4b1e]">✨ 적용 중인 영구 보상:</b> ${parts.join(' · ')}`
      : `<span class="text-[#594636]">도전과제는 이름만 공개되며 목표는 비밀(<b>???</b>)입니다. 달성하면 목표와 영구 보상이 해금됩니다!</span>`;
  }

  document.querySelectorAll('.ach-cat-btn').forEach(btn => {
    btn.classList.toggle('px-btn-gold', btn.dataset.achcat === achCatFilter);
  });

  const grid = $('achListGrid');
  if (!grid) return;
  grid.innerHTML = '';

  const list = ACHIEVEMENTS_LIST.filter(a => achCatFilter === 'all' || a.cat === achCatFilter);
  list.forEach(def => {
    const done = unlockedSet.has(def.id);
    const catInfo = ACHIEVEMENT_CATEGORIES[def.cat] || { label: def.cat, icon: '🏆' };
    const card = document.createElement('div');
    card.className = `p-2.5 border-2 rounded space-y-1 ${
      done ? 'bg-amber-50 border-amber-600 shadow-sm' : 'bg-[#efe2c6] border-[#8c7350] opacity-90'
    }`;
    card.innerHTML = `
      <div class="flex items-center justify-between gap-1.5">
        <div class="text-xs font-bold ${done ? 'text-[#7c2d12]' : 'text-[#241810]'}">
          ${done ? '✅' : '🔒'} ${def.name}
        </div>
        <span class="px-1.5 py-0.5 text-[9px] font-bold rounded ${done ? 'bg-emerald-600 text-white' : 'bg-[#3b2f27] text-[#fef3c7]'}">
          ${done ? '달성' : catInfo.icon}
        </span>
      </div>
      <div class="text-[10.5px] ${done ? 'text-[#241810] font-bold' : 'text-[#7a644b] italic'}">
        ${done ? `목표: ${def.secretGoal}` : '목표: ??? (비밀 조건)'}
      </div>
      <div class="text-[10px] font-bold ${done ? 'text-emerald-800' : 'text-[#7a4b1e]'} pt-0.5 border-t border-[#d8c7a8]">
        ${def.rewardText}
      </div>
    `;
    grid.appendChild(card);
  });
}

function openAchievementModal() {
  checkAllAchievements(state.saveData.archive, onAchievementUnlock);
  renderAchievementModal();
  $('achModal').classList.remove('hidden');
}

function closeAchievementModal() {
  $('achModal').classList.add('hidden');
}

// ============================================================================
// 7. 일시정지 빌드 요약 & 게임 종료 MVP 결산 리포트
// ============================================================================
let lastEndCopyText = '';

function renderPauseBuildSummary() {
  const box = $('pauseBuildSummary');
  if (!box) return;
  const activeSyns = Object.entries(state.stats.synLevels || {})
    .filter(([, lv]) => lv > 0)
    .map(([k, lv]) => `${SYNERGIES[k]?.icon || ''}${k}(${lv >= 2 ? 4 : 2})`);
  const topDps = [...(state.waveDmgMap || new Map()).entries()]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  const synHtml = activeSyns.length
    ? `<div class="font-bold text-[#7a4b1e]">🎯 활성 시너지</div><div class="text-[#3b2f27]">${activeSyns.join(' · ')}</div>`
    : `<div class="text-[#594636]">활성 시너지 없음</div>`;

  const dpsHtml = topDps.length
    ? `<div class="font-bold text-[#7a4b1e] pt-1 border-t border-[#d8c7a8]">⚔️ 현재 웨이브 피해량 TOP</div>` +
      topDps.map(([wid, dmg]) => `<div class="flex justify-between"><span>${ITEMS_BY_ID[wid]?.name || wid}</span><b>${Math.round(dmg).toLocaleString()}</b></div>`).join('')
    : `<div class="text-[#594636] pt-1 border-t border-[#d8c7a8]">아직 기록된 피해량이 없습니다.</div>`;

  box.innerHTML = `${synHtml}${dpsHtml}`;
}

function setPausedUi(paused) {
  if (state.phase !== 'BATTLE') return;
  setBattlePaused(paused);
  if (paused) {
    Object.keys(keys).forEach(k => { keys[k] = false; });
    resetJoy();
    renderPauseBuildSummary();
  }
  $('pauseOverlay').classList.toggle('hidden', !paused);
}

function endGame(victory) {
  stopBattleLoop();
  const arc = state.saveData.archive;
  arc.bestWave = Math.max(arc.bestWave, state.wave);
  if (victory) arc.clears += 1;
  if (!arc.charStats) arc.charStats = {};
  const chId = state.selectedCharId || 'adventurer';
  const prevCs = arc.charStats[chId] || { bestWave: 0, clears: 0, runs: 0 };
  arc.charStats[chId] = {
    bestWave: Math.max(prevCs.bestWave || 0, state.wave),
    clears: (prevCs.clears || 0) + (victory ? 1 : 0),
    runs: (prevCs.runs || 0) + 1
  };

  if (victory) {
    const ac = ensureAchievementArchive(arc);
    if (ac) {
      const st = state.stats || {};
      const bag = state.bagItems || [];
      const shieldIds = new Set(['r_wood_shield', 'r_iron_shield', 'r_mirror_shield']);
      const hasShield = bag.some(it => shieldIds.has(it.id));
      const mercCount = bag.filter(it => ITEMS_BY_ID[it.id]?.allyType).length;
      const weapons = bag.filter(it => ITEMS_BY_ID[it.id]?.type === 'weapon');
      const hasUniquePlusWeapon = weapons.some(it => ['unique', 'legendary', 'mythic'].includes(ITEMS_BY_ID[it.id]?.tier));
      const hasMelee = weapons.some(it => ITEMS_BY_ID[it.id]?.style === 'melee');
      const hasMagic = weapons.some(it => {
        const d = ITEMS_BY_ID[it.id];
        return d && d.style !== 'melee' && (d.cls === '마법사' || (d.elem && d.elem !== 'none'));
      });
      const hasRanged = weapons.some(it => {
        const d = ITEMS_BY_ID[it.id];
        return d && d.style !== 'melee' && d.cls !== '마법사' && (!d.elem || d.elem === 'none');
      });

      if ((st.armor || 0) <= 0 && !hasShield) ac.stats.flags.noArmorClear = true;
      if (mercCount === 0) ac.stats.flags.soloClear = true;
      if (mercCount >= 6) ac.stats.flags.sixMercClear = true;
      if (weapons.length <= 2) ac.stats.flags.maxTwoWeaponsClear = true;
      if (st.gimmicks?.has('rps') && hasMelee && hasRanged && hasMagic) ac.stats.flags.rpsClear = true;
      if (!hasUniquePlusWeapon) ac.stats.flags.noUniqueWeaponClear = true;
      if (state.overdriveMode) ac.stats.overdriveClears[chId] = true;
      if (!state.runTrack?.altarUsed && !state.runTrack?.popUpgraded) ac.stats.flags.asceticClear = true;
      if (state.runTrack?.noHitRun) ac.stats.flags.flawlessRun = true;

      checkAllAchievements(arc, onAchievementUnlock);
    }
  }

  state.saveData.checkpoint = null;
  persistSave();

  const chName = (CHARACTERS.find(c => c.id === chId) || CHARACTERS[0]).name;
  const topRun = [...(state.totalRunDmgMap || new Map()).entries()]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const activeSyns = Object.entries(state.stats.synLevels || {})
    .filter(([, lv]) => lv > 0)
    .map(([k, lv]) => `${SYNERGIES[k]?.icon || ''}${k}(${lv >= 2 ? 4 : 2})`);

  const mvpHtml = topRun.length
    ? `<div class="pt-1 border-t border-[#cbb896]"><div class="font-bold text-[#7a4b1e]">🏅 MVP 무기 TOP 3</div>` +
      topRun.map(([wid, dmg], i) => `<div class="flex justify-between"><span>${i + 1}. ${ITEMS_BY_ID[wid]?.name || wid}</span><b>${Math.round(dmg).toLocaleString()}</b></div>`).join('') +
      `</div>`
    : '';
  const synHtml = activeSyns.length
    ? `<div class="pt-1 border-t border-[#cbb896]">🎯 달성 시너지: <b>${activeSyns.join(' · ')}</b></div>`
    : '';

  const mvpSummary = topRun.length ? `${ITEMS_BY_ID[topRun[0][0]]?.name || topRun[0][0]}(${Math.round(topRun[0][1]).toLocaleString()})` : '없음';
  lastEndCopyText = `[포켓 서바이버] ${victory ? '🏆클리어!' : `W${state.wave}/${MAX_WAVES}`} · ${chName} · 처치 ${state.kills} · MVP ${mvpSummary}${activeSyns.length ? ` · 시너지 ${activeSyns.join('/')}` : ''}`;

  $('endBadge').textContent = victory ? '🏆 VICTORY!' : '💀 GAME OVER';
  $('endBadge').className = `text-xs font-bold ${victory ? 'text-emerald-700' : 'text-rose-700'}`;
  $('endTitle').textContent = victory ? '20웨이브 완전 정복!' : `W${state.wave}에서 쓰러졌습니다`;
  $('endStats').innerHTML = `
    <div>• 캐릭터: <b>${chName}</b> · 도달 <b>W${state.wave}/${MAX_WAVES}</b></div>
    <div>• 총 처치: <b>${state.kills}마리</b> · 보유 골드: <b>${state.gold}G</b></div>
    <div>• 최종 진형: <b>${state.bagItems.length}개 배치</b> · 도감 <b>${arc.discovered.length}/${TOTAL_CODEX_ITEMS}</b></div>
    ${synHtml}
    ${mvpHtml}
  `;
  $('endOverlay').classList.remove('hidden');
}

// ============================================================================
// 8. 이벤트 바인딩 & 초기화
// ============================================================================
function bindEvents() {
  // 타이틀
  $('startRunBtn').onclick = startNewRun;
  $('continueRunBtn').onclick = continueSavedRun;
  $('titleCodexBtn').onclick = openCodexModal;
  if ($('titleAchBtn')) $('titleAchBtn').onclick = openAchievementModal;

  // 정비 화면
  if ($('prepAltarBtn')) $('prepAltarBtn').onclick = openAltarModal;
  if ($('closeAltarBtn')) $('closeAltarBtn').onclick = () => $('altarModal').classList.add('hidden');
  if ($('overdriveBtn')) $('overdriveBtn').onclick = toggleOverdriveMode;
  $('prepRecipeBtn').onclick = openRecipeModal;
  $('prepCodexBtn').onclick = openCodexModal;
  if ($('prepAchBtn')) $('prepAchBtn').onclick = openAchievementModal;
  if ($('closeAchBtn')) $('closeAchBtn').onclick = closeAchievementModal;
  document.querySelectorAll('.ach-cat-btn').forEach(btn => {
    btn.onclick = () => {
      achCatFilter = btn.dataset.achcat || 'all';
      sfx.hit();
      renderAchievementModal();
    };
  });
  $('prepMuteBtn').onclick = toggleMute;
  $('muteBtn').onclick = toggleMute;
  $('expandPopBtn').onclick = buyPopUpgrade;
  $('forgeWeaponBtn').onclick = forgeSelectedWeapon;
  $('rotateBtn').onclick = rotateSelectedItem;
  $('rerollBtn').onclick = () => rollShop(false);
  $('nextWaveBtn').onclick = startWaveBattle;
  if ($('sortStorageTierBtn')) $('sortStorageTierBtn').onclick = () => sortStorageItems('tier');
  if ($('sortStorageNameBtn')) $('sortStorageNameBtn').onclick = () => sortStorageItems('name');

  document.querySelectorAll('.ptab-btn').forEach(btn => {
    btn.onclick = () => {
      state.prepTab = btn.dataset.ptab;
      sfx.hit();
      renderSynergyAndDpsDrawer();
    };
  });

  // 진형판/창고 빈 공간 클릭 시 선택 해제
  ['arenaBoard', 'storageBoard'].forEach(id => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      if (e.target === el || e.target.id === 'arenaTokens' || e.target.id === 'storageTokens') {
        state.selection = null;
        renderPrepScreen();
      }
    });
  });

  // 모달 닫기
  $('closeRecipeBtn').onclick = () => $('recipeModal').classList.add('hidden');
  $('closeWaveClearBtn').onclick = () => {
    $('waveClearModal').classList.add('hidden');
    if (state.pendingMilestone) openMilestoneModal();
  };
  $('closeCodexBtn').onclick = closeCodexModal;
  $('codexOnlyFoundBtn').onclick = () => {
    codexOnlyFound = !codexOnlyFound;
    codexSelectedIdx[codexTabIdx] = 0;
    sfx.hit();
    renderCodexBook(false);
  };
  $('codexElemGuideBtn').onclick = () => {
    codexShowElemGuide = !codexShowElemGuide;
    sfx.hit();
    renderCodexBook(false);
  };
  document.querySelectorAll('.cb-bookmark').forEach(btn => {
    btn.onclick = () => {
      const vp = $('codexGridViewport');
      if (vp) codexScrollMemory[codexTabIdx] = vp.scrollTop;
      codexTabIdx = Number(btn.dataset.tab);
      codexTierFilter = 'all';
      codexShowElemGuide = false;
      sfx.hit();
      renderCodexBook(true);
    };
  });

  // 일시정지 & 결산
  $('pauseBtn').onclick = () => setPausedUi(true);
  $('resumeBtn').onclick = () => setPausedUi(false);
  $('restartBtn').onclick = () => setPhase('TITLE');

  const autoPauseOnHide = () => {
    Object.keys(keys).forEach(k => { keys[k] = false; });
    resetJoy();
    if (state.phase === 'BATTLE' && !state.paused) setPausedUi(true);
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) autoPauseOnHide(); });
  window.addEventListener('blur', autoPauseOnHide);

  $('copyResultBtn').onclick = () => {
    const txt = lastEndCopyText || `[포켓 서바이버] W${state.wave}/${MAX_WAVES} · 처치 ${state.kills} · 골드 ${state.gold}G`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(txt).then(
        () => showToast('📋 전투 결과 요약이 클립보드에 복사되었습니다!'),
        () => showToast('복사에 실패했습니다.')
      );
    } else {
      showToast(txt, 3000);
    }
  };

  // 정비 화면 드래그 & 드롭 글로벌 포인터
  window.addEventListener('pointermove', (e) => {
    if (!state.drag || e.pointerId !== state.drag.pointerId) return;
    state.drag.curX = e.clientX;
    state.drag.curY = e.clientY;
    if (!state.drag.active && Math.hypot(e.clientX - state.drag.startX, e.clientY - state.drag.startY) >= 6) {
      state.drag.active = true;
      hideHoverTooltip();
    }
    if (state.drag.active) {
      renderDragGhost();
      updateDragPreview();
    }
  });
  window.addEventListener('pointerup', (e) => {
    if (state.drag && e.pointerId === state.drag.pointerId) finishDragSession();
  });
  window.addEventListener('pointercancel', (e) => {
    if (state.drag && e.pointerId === state.drag.pointerId) cancelActiveDrag();
  });

  // 전투 캔버스 터치/마우스 가상 조이스틱
  const gc = $('gameCanvas');
  if (gc) {
    const toCanvasPt = (e) => {
      const r = gc.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / Math.max(1, r.width)) * INT_W,
        y: ((e.clientY - r.top) / Math.max(1, r.height)) * INT_H
      };
    };
    gc.addEventListener('pointerdown', (e) => {
      if (state.phase !== 'BATTLE' || state.paused) return;
      const pt = toCanvasPt(e);
      joy.active = true; joy.id = e.pointerId;
      joy.sx = pt.x; joy.sy = pt.y; joy.cx = pt.x; joy.cy = pt.y;
      gc.setPointerCapture?.(e.pointerId);
    });
    gc.addEventListener('pointermove', (e) => {
      if (!joy.active || e.pointerId !== joy.id) return;
      const pt = toCanvasPt(e);
      joy.cx = pt.x; joy.cy = pt.y;
    });
    const endJoy = (e) => { if (joy.active && e.pointerId === joy.id) resetJoy(); };
    gc.addEventListener('pointerup', endJoy);
    gc.addEventListener('pointercancel', endJoy);
  }

  // 키보드 단축키
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (state.phase === 'PREP' && e.code === 'KeyR') {
      rotateSelectedItem();
    }
    if (e.code === 'Escape') {
      if ($('achModal') && !$('achModal').classList.contains('hidden')) {
        closeAchievementModal();
        return;
      }
      if ($('codexModal') && !$('codexModal').classList.contains('hidden')) {
        closeCodexModal();
        return;
      }
      if ($('recipeModal') && !$('recipeModal').classList.contains('hidden')) {
        $('recipeModal').classList.add('hidden');
        return;
      }
      if ($('altarModal') && !$('altarModal').classList.contains('hidden')) {
        $('altarModal').classList.add('hidden');
        return;
      }
      if ($('waveClearModal') && !$('waveClearModal').classList.contains('hidden')) {
        $('waveClearModal').classList.add('hidden');
        if (state.pendingMilestone) openMilestoneModal();
        return;
      }
    }
    if (state.phase === 'BATTLE' && (e.code === 'Escape' || e.code === 'KeyP')) {
      setPausedUi(!state.paused);
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  window.addEventListener('resize', () => {
    if (state.phase === 'PREP') renderBuffLinesSvg();
    if (!$('codexModal').classList.contains('hidden')) fitCodexStage();
  });
}

// 커스텀 PNG 지연 로드 완료 시 현재 화면 자동 갱신
let spriteRedrawTimer = null;
SpriteEngine.onCustomLoad = () => {
  clearTimeout(spriteRedrawTimer);
  spriteRedrawTimer = setTimeout(() => {
    if (state.phase === 'TITLE') renderTitleScreen();
    else if (state.phase === 'PREP') renderPrepScreen();
    if (!$('codexModal').classList.contains('hidden')) renderCodexBook(false);
  }, 120);
};

// ============================================================================
// 9. 앱 부팅
// ============================================================================
bindBagShopHooks({
  showToast,
  triggerGoldFlash,
  onAchievementUnlock,
  sfx,
  renderPrepScreen,
  renderBuffLinesSvg
});

bindCombatHooks({
  setPhase,
  showToast,
  onAchievementUnlock,
  sfx,
  endGame
});

loadSaveData();
bindEvents();
updateMuteButtons();
setPhase('TITLE');