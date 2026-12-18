// ============================================================================
// js/main.js - 진입점, Web Audio 효과음, v10 UI 렌더링, 모달 및 이벤트 바인딩
// ============================================================================

import {
  MAX_WAVES, START_GOLD, START_POP, MAX_MYTHICS_PER_RUN,
  MAX_MYTHIC_WEAPONS, MAX_MYTHIC_ALLIES, ELEMENT_TAGS,
  calcPopUpgradeCost, getFreeItemDims, TIERS, SYNERGIES, CHARACTERS,
  WEAPONS_LIST, RELICS_LIST, ITEMS_BY_ID, TOTAL_CODEX_ITEMS,
  RECIPES, ENEMY_TYPES, ELITE_CODEX_LIST, evaluateRecipeMatch, findRecipeMaterials
} from './data.js';
import { SpriteEngine, drawSpriteFit } from './sprites.js';
import {
  MAX_FORGE_LV, calcForgeCost, state, bindBagShopHooks, clamp,
  getEquippedWeapons, getUsedPop, getEffectivePopMap,
  getOwnedMythicCount, getOwnedMythicInfo, getShopSlotEffectiveCost, getAllOwnedEntries,
  getCodexItemStage,
  makeItem, buyPopUpgrade, forgeSelectedWeapon, loadSaveData, persistSave, savePrepCheckpoint,
  recalcStats, rollShop, toggleLockShop, buyShopItem,
  craftRecipeFromModal, rotateSelectedItem,
  startDragSession, renderDragGhost, updateDragPreview, finishDragSession
} from './bag-shop.js';
import {
  keys, joy, resetJoy, bindCombatHooks, resizeBattleCanvas, stopBattleLoop, startWaveBattle
} from './combat.js';

const $ = id => document.getElementById(id);

// ============================================================================
// Web Audio 프로시저럴 레트로 효과음
// ============================================================================
let audioCtx = null;
let isMuted = false;
const lastSfxTime = {};

function tone(freq, dur, type = 'square', vol = 0.08, delay = 0) {
  if (isMuted) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t0 = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + dur);
  } catch (_) {}
}

function throttleSfx(key, minGap, fn) {
  const now = performance.now();
  if (now - (lastSfxTime[key] || 0) < minGap) return;
  lastSfxTime[key] = now;
  fn();
}

const sfx = {
  hit:    () => throttleSfx('hit', 45, () => tone(240, 0.05, 'square', 0.05)),
  shoot:  () => throttleSfx('shoot', 55, () => tone(520, 0.06, 'triangle', 0.05)),
  slash:  () => throttleSfx('slash', 65, () => tone(190, 0.08, 'sawtooth', 0.06)),
  coin:   () => throttleSfx('coin', 45, () => { tone(880, 0.06, 'square', 0.06); tone(1320, 0.09, 'square', 0.06, 0.05); }),
  buy:    () => { tone(440, 0.07, 'square', 0.07); tone(660, 0.10, 'square', 0.07, 0.06); },
  merge:  () => { tone(523, 0.08, 'triangle', 0.08); tone(784, 0.12, 'triangle', 0.08, 0.07); },
  evolve: () => { tone(523, 0.08, 'square', 0.08); tone(659, 0.08, 'square', 0.08, 0.07); tone(1046, 0.16, 'square', 0.09, 0.14); },
  hurt:   () => throttleSfx('hurt', 120, () => tone(120, 0.14, 'sawtooth', 0.09)),
  rush:   () => { tone(330, 0.09, 'sawtooth', 0.08); tone(440, 0.12, 'sawtooth', 0.08, 0.08); },
  boss:   () => { tone(110, 0.18, 'sawtooth', 0.10); tone(82, 0.25, 'sawtooth', 0.10, 0.15); },
  snap:   () => throttleSfx('snap', 60, () => tone(740, 0.04, 'triangle', 0.06)),
  boom:   () => throttleSfx('boom', 90, () => { tone(95, 0.18, 'sawtooth', 0.11); tone(60, 0.22, 'square', 0.09, 0.05); }),
  fever:  () => { tone(587, 0.08, 'square', 0.08); tone(784, 0.08, 'square', 0.08, 0.07); tone(1175, 0.18, 'square', 0.09, 0.14); }
};

// ============================================================================
// 글로벌 토스트 & 골드 플래시 & 툴팁
// ============================================================================
let toastTimer = null;
function showToast(msg, duration = 1800) {
  const el = $('globalToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), duration);
}

function triggerGoldFlash(msg) {
  const fl = $('goldFlashOverlay');
  if (fl) {
    fl.classList.remove('hidden', 'px-flash');
    void fl.offsetWidth;
    fl.classList.add('px-flash');
    setTimeout(() => fl.classList.add('hidden'), 430);
  }
  if (msg) showToast(msg, 2200);
}

function showHoverTooltip(clientX, clientY, id) {
  const tip = $('dragPreviewTooltip');
  const def = ITEMS_BY_ID[id];
  if (!tip || !def) return;
  const relRec = RECIPES.find(r => r.mats.includes(id));
  const evoHint = relRec && ITEMS_BY_ID[relRec.res]
    ? `<div class="text-[#fde047] mt-0.5">✨ 조합: ${relRec.mats.map(m => ITEMS_BY_ID[m]?.name).join('+')} → ${ITEMS_BY_ID[relRec.res].name}</div>`
    : '';
  const synInfo = def.cls && SYNERGIES[def.cls] ? `${SYNERGIES[def.cls].icon}${def.cls}` : '';
  const elemInfo = def.elem && ELEMENT_TAGS[def.elem] ? ` · ${ELEMENT_TAGS[def.elem].icon}${def.elem}` : '';
  const tagLine = (synInfo || elemInfo) ? `<div class="text-[8.5px] text-sky-300 mt-0.5">${synInfo}${elemInfo}</div>` : '';
  tip.innerHTML = `<div class="font-bold text-[#f5b942]">${def.name} <span class="text-[8.5px] text-white">[${TIERS[def.tier].name} · 👥${def.popCost}]</span></div>${tagLine}<div class="mt-0.5 leading-tight">${def.desc}</div>${evoHint}`;
  tip.classList.remove('hidden');
  tip.style.left = `${Math.min(window.innerWidth - 230, clientX + 12)}px`;
  tip.style.top = `${Math.min(window.innerHeight - 96, clientY + 12)}px`;
}

function hideHoverTooltip() {
  const tip = $('dragPreviewTooltip');
  if (tip) tip.classList.add('hidden');
}

// ============================================================================
// 화면 전환
// ============================================================================
function setPhase(phase) {
  state.phase = phase;
  hideHoverTooltip();
  $('screenTitle').classList.toggle('hidden', phase !== 'TITLE');
  $('screenBattle').classList.toggle('hidden', phase !== 'BATTLE');
  $('screenPrep').classList.toggle('hidden', phase !== 'PREP');

  if (phase === 'TITLE') {
    stopBattleLoop();
    renderTitleScreen();
  } else if (phase === 'BATTLE') {
    resizeBattleCanvas();
    renderBattleWeaponStrip();
  } else if (phase === 'PREP') {
    renderPrepScreen();
    if (state.pendingWaveClearModal) openWaveClearModal();
    else if (state.pendingMilestone) openMilestoneModal();
  }
}

function renderBattleWeaponStrip() {
  const strip = $('battleWeaponStrip');
  if (!strip) return;
  strip.innerHTML = '';
  getEquippedWeapons().slice(0, 8).forEach(w => {
    const def = ITEMS_BY_ID[w.id];
    if (!def) return;
    const badge = document.createElement('div');
    badge.className = `px-1.5 py-0.5 border border-black ${TIERS[def.tier].cls} flex items-center gap-1 text-[9px] font-bold shrink-0`;
    const c = document.createElement('canvas');
    c.width = 16; c.height = 16; c.className = 'px w-3.5 h-3.5';
    drawSpriteFit(c, SpriteEngine.getItemSprite(w.id));
    badge.appendChild(c);
    badge.insertAdjacentHTML('beforeend', `<span>★${w.star}${w.forgeLv ? `+${w.forgeLv}` : ''}</span>`);
    strip.appendChild(badge);
  });
}

// ============================================================================
// 타이틀 화면 & 런 시작/이어하기
// ============================================================================
function renderTitleScreen() {
  const arc = state.saveData.archive;
  $('titleArchiveText').textContent = `최고 ${arc.bestWave}W · 처치 ${arc.totalKills} · 클리어 ${arc.clears}회 · 도감 ${arc.discovered.length}/${TOTAL_CODEX_ITEMS}`;
  $('continueRunBtn').classList.toggle('hidden', !state.saveData.checkpoint);

  const grid = $('charSelectGrid');
  grid.innerHTML = '';
  CHARACTERS.forEach(ch => {
    const active = state.selectedCharId === ch.id;
    const card = document.createElement('div');
    card.className = `p-2.5 border-2 cursor-pointer transition ${active ? 'bg-[#fffbeb] border-[#d97706] shadow-md' : 'bg-[#f5ecda] border-[#594636] opacity-85 hover:opacity-100'}`;
    card.onclick = () => { state.selectedCharId = ch.id; sfx.hit(); renderTitleScreen(); };

    const top = document.createElement('div');
    top.className = 'flex items-center gap-2';
    const c = document.createElement('canvas');
    c.width = 28; c.height = 28; c.className = 'px w-7 h-7 bg-[#181310] border border-black shrink-0';
    drawSpriteFit(c, SpriteEngine.getCharSprite(ch.spriteKey));
    top.appendChild(c);
    top.insertAdjacentHTML('beforeend', `<div class="min-w-0"><div class="text-xs font-bold ellipsis">${ch.name}</div><div class="text-[9.5px] font-bold text-[#7a4b1e] ellipsis">${ch.sub}</div></div>`);
    card.appendChild(top);
    card.insertAdjacentHTML('beforeend', `<p class="text-[9.5px] text-[#3b2f27] mt-1.5 leading-snug">${ch.desc}</p>`);
    grid.appendChild(card);
  });
}

function startNewRun() {
  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  state.wave = 1;
  state.gold = START_GOLD;
  state.rerollCost = 3;
  state.freeRerolls = 0;
  state.kills = 0;
  state.shopPity = 0;
  state.maxPop = START_POP;
  state.popUpgradedThisRound = false;
  state.permDmgBonus = 0;
  state.bagItems = [];
  state.storageItems = [];
  state.shop = [];
  state.selection = null;
  state.nextUid = 1;
  state.waveDmgMap = new Map();
  state.totalRunDmgMap = new Map();

  ch.startItems.forEach((id, idx) => {
    state.bagItems.push(makeItem(id, 1, 28 + idx * 24, 48, 0));
  });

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
  state.nextUid = 1;
  state.bagItems = (cp.bagItems || []).filter(it => it && ITEMS_BY_ID[it.id]).map(it => makeItem(it.id, it.star || 1, it.xPct ?? 50, it.yPct ?? 50, it.rot || 0, it.evoTier || 0, it.forgeLv || 0, it.savedGold || 0));
  state.storageItems = (cp.storageItems || []).filter(it => it && ITEMS_BY_ID[it.id]).map(it => makeItem(it.id, it.star || 1, it.xPct ?? 50, it.yPct ?? 50, it.rot || 0, it.evoTier || 0, it.forgeLv || 0, it.savedGold || 0));
  state.shop = Array.isArray(cp.shop) ? cp.shop.filter(s => s && ITEMS_BY_ID[s.id]) : [];
  if (!state.shop.length) rollShop(true);
  recalcStats(false);
  if (cp.hp) state.player.hp = clamp(cp.hp, 1, state.player.maxHp);
  sfx.buy();
  setPhase('PREP');
}

// ============================================================================
// 정비 & 상점 화면 렌더링
// ============================================================================
function getSelectedObject() {
  if (!state.selection) return null;
  if (state.selection.kind === 'bag') return state.bagItems.find(x => x.uid === state.selection.uid) || null;
  if (state.selection.kind === 'storage') return state.storageItems.find(x => x.uid === state.selection.uid) || null;
  if (state.selection.kind === 'shop') {
    const slot = state.shop[state.selection.idx];
    return (slot && !slot.sold) ? { id: slot.id, star: 1, isShop: true, idx: state.selection.idx } : null;
  }
  return null;
}

function renderBoardTokens(containerEl, list, boardKind) {
  if (!containerEl) return;
  containerEl.innerHTML = '';
  const mythicInfo = getOwnedMythicInfo();
  const ownedEntries = getAllOwnedEntries();
  const selItem = getSelectedObject();
  const popMap = boardKind === 'bag' ? getEffectivePopMap(list) : null;

  list.forEach(it => {
    const def = ITEMS_BY_ID[it.id];
    if (!def) return;
    const dim = getFreeItemDims(def.shape, it.rot || 0);
    const isSel = state.selection && state.selection.kind === boardKind && state.selection.uid === it.uid;
    const isBuffed = boardKind === 'bag' && state.stats.slotBuffs && state.stats.slotBuffs.has(it.uid) &&
      ((state.stats.slotBuffs.get(it.uid).dmgPct || 0) > 0 || (state.stats.slotBuffs.get(it.uid).cdrPct || 0) > 0 || (state.stats.slotBuffs.get(it.uid).bonusProj || 0) > 0 || state.stats.slotBuffs.get(it.uid).philoAmp);

    let canMerge = false, canEvo = false;
    if (selItem && selItem.uid !== it.uid) {
      if (selItem.id === it.id && (selItem.star || 1) === (it.star || 1) && it.star < 3) canMerge = true;
      if (evaluateRecipeMatch(selItem, it, mythicInfo, ownedEntries)) canEvo = true;
    }

    const tok = document.createElement('div');
    tok.className = `free-token ${def.shape === 'L' ? 'shape-L' : ''} ${isSel ? 'selected' : ''} ${canEvo ? 'can-evo' : (canMerge ? 'can-merge' : '')} ${isBuffed ? 'buffed' : ''}`;
    tok.style.left = `${it.xPct}%`;
    tok.style.top = `${it.yPct}%`;
    tok.style.width = `${dim.w}px`;
    tok.style.height = `${dim.h}px`;

    const body = document.createElement('div');
    body.className = `free-token-body ${TIERS[def.tier].cls} ${it.star === 2 ? 'star-2-glow' : (it.star >= 3 ? 'star-3-glow' : '')}`;

    const rawSpr = SpriteEngine.getItemSprite(it.id);
    const rotSpr = SpriteEngine.getRotatedSprite(rawSpr, it.rot || 0);
    const isHiRes = !!rawSpr._isCustom && (rawSpr.width > 48 || rawSpr.height > 48);
    const c = document.createElement('canvas');
    c.className = `${isHiRes ? '' : 'px '}pointer-events-none`;
    c.style.imageRendering = isHiRes ? 'auto' : 'pixelated';
    c.width = isHiRes ? Math.min(96, rotSpr.width) : rotSpr.width;
    c.height = isHiRes ? Math.min(96, rotSpr.height) : rotSpr.height;
    c.style.width = '84%'; c.style.height = '84%'; c.style.objectFit = 'contain';
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = isHiRes;
    if (isHiRes) g.imageSmoothingQuality = 'high';
    g.drawImage(rotSpr, 0, 0, c.width, c.height);
    body.appendChild(c);

    const effPop = popMap ? popMap.get(it.uid) : def.popCost;
    if ((it.forgeLv || 0) > 0) {
      body.insertAdjacentHTML('beforeend', `<span class="absolute top-0 left-0 bg-amber-600 text-white text-[8px] px-0.5 leading-tight font-bold border-r border-b border-black">+${it.forgeLv}</span>`);
    } else if ((it.savedGold || 0) > 0) {
      body.insertAdjacentHTML('beforeend', `<span class="absolute top-0 left-0 bg-yellow-500 text-black text-[8px] px-0.5 leading-tight font-bold border-r border-b border-black">${it.savedGold}G</span>`);
    } else if (boardKind === 'bag' && effPop < def.popCost) {
      body.insertAdjacentHTML('beforeend', `<span class="absolute top-0 left-0 bg-emerald-600 text-white text-[8px] px-0.5 leading-tight font-bold border-r border-b border-black">👥${effPop}</span>`);
    }

    if (it.star > 1) {
      body.insertAdjacentHTML('beforeend', `<span class="absolute top-0 right-0 bg-black/80 text-[#fde047] text-[8px] px-0.5 leading-tight font-bold">★${it.star}</span>`);
    }

    body.insertAdjacentHTML('beforeend', `<span class="token-name-2line absolute bottom-0 inset-x-0 bg-black/75 text-white text-[7.5px] text-center px-0.5">${def.name}</span>`);
    tok.appendChild(body);

    if (canEvo) {
      tok.insertAdjacentHTML('beforeend', `<span class="match-pill bg-[#7c3aed] text-white border border-black">✨진화</span>`);
    } else if (canMerge) {
      tok.insertAdjacentHTML('beforeend', `<span class="match-pill bg-[#d97706] text-white border border-black">★합성</span>`);
    }

    tok.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      hideHoverTooltip();
      startDragSession(e, boardKind, { uid: it.uid, item: it });
    });
    tok.addEventListener('pointerenter', (e) => {
      if (!state.drag) showHoverTooltip(e.clientX, e.clientY, it.id);
    });
    tok.addEventListener('pointerleave', hideHoverTooltip);
    containerEl.appendChild(tok);
  });
}

function renderBuffLinesSvg() {
  const svg = $('buffLinesSvg');
  const arenaEl = $('arenaBoard');
  if (!svg || !arenaEl) return;
  svg.innerHTML = '';
  const rect = arenaEl.getBoundingClientRect();
  const bw = rect.width || 420;
  const bh = rect.height || 310;

  const isPreview = !!(state.drag && state.drag.active && state.drag.hoverBoard === 'bag' && Array.isArray(state.drag.previewLinks));
  const links = isPreview ? state.drag.previewLinks : (state.stats.buffLinks || []);

  // 석판 선택 또는 드래그 시 유효 버프 범위 가이드 원 표시
  const activeRelic = isPreview
    ? (ITEMS_BY_ID[state.drag.item.id]?.dirBuff ? { ...state.drag.item, xPct: state.drag.snapResult.xPct, yPct: state.drag.snapResult.yPct } : null)
    : (state.selection?.kind === 'bag' ? state.bagItems.find(x => x.uid === state.selection.uid && ITEMS_BY_ID[x.id]?.dirBuff) : null);

  if (activeRelic) {
    const rx = (activeRelic.xPct / 100) * bw;
    const ry = (activeRelic.yPct / 100) * bh;
    const rDef = ITEMS_BY_ID[activeRelic.id];
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', rx);
    circle.setAttribute('cy', ry);
    circle.setAttribute('r', (rDef.dirType === 'rowR' || rDef.dirType === 'rowL') ? 76 : 56);
    circle.setAttribute('fill', 'rgba(2, 132, 199, 0.08)');
    circle.setAttribute('stroke', '#0284c7');
    circle.setAttribute('stroke-width', '1.5');
    circle.setAttribute('stroke-dasharray', '4 3');
    svg.appendChild(circle);
  }

  links.forEach(l => {
    const x1 = (l.from.xPct / 100) * bw;
    const y1 = (l.from.yPct / 100) * bh;
    const x2 = (l.to.xPct / 100) * bw;
    const y2 = (l.to.yPct / 100) * bh;
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1); line.setAttribute('y1', y1);
    line.setAttribute('x2', x2); line.setAttribute('y2', y2);
    line.setAttribute('stroke', l.kind === 'amp' ? '#f59e0b' : '#0284c7');
    line.setAttribute('stroke-width', isPreview ? '3' : '2.5');
    if (l.kind === 'amp' || isPreview) line.setAttribute('stroke-dasharray', '5 3');
    svg.appendChild(line);
  });
}

function renderInspector(selObj) {
  const box = $('inspectorBox');
  if (!box || !selObj) return;
  const def = ITEMS_BY_ID[selObj.id];
  if (!def) return;

  box.innerHTML = '';
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  c.className = `w-11 h-11 border-2 border-black shrink-0 ${TIERS[def.tier].cls}`;
  drawSpriteFit(c, SpriteEngine.getItemSprite(selObj.id));
  box.appendChild(c);

  const star = selObj.star || 1;
  const forgeLv = selObj.forgeLv || 0;
  let statLine = `👥인구 ${def.popCost}`;
  if (def.type === 'weapon') {
    const sb = (!selObj.isShop && state.stats.slotBuffs) ? state.stats.slotBuffs.get(selObj.uid) : null;
    const starM = star === 1 ? 1.0 : (star === 2 ? 1.65 : 2.40);
    const dmgVal = Math.round(def.dmg * starM * (1 + forgeLv * 0.12) * (1 + (sb?.dmgPct || 0)));
    statLine = `★${star}${forgeLv ? ` +${forgeLv}` : ''} · 👥${def.popCost} · ⚔️${dmgVal} · ⏱️${def.cd}s · 📏${def.rng}`;
  } else {
    statLine = `★${star} · 👥${def.popCost} · ${def.allyType ? '🤝소환 동료' : (def.produces ? '🌱생산 유물' : (def.dirBuff ? `🪨석판(${def.dirSym})` : '✨특수 유물'))}`;
  }

  // 해당 아이템이 재료로 포함되는 모든 조합식 출력 (즉시 제작 가능 항목 우선 정렬)
  const mythicInfo = getOwnedMythicInfo();
  const ownedEntries = getAllOwnedEntries();
  const relRecs = RECIPES
    .filter(r => r.mats.includes(selObj.id) && ITEMS_BY_ID[r.res])
    .map(r => ({
      rec: r,
      ready: !selObj.isShop && !!findRecipeMaterials(r, ownedEntries, mythicInfo)
    }))
    .sort((a, b) => Number(b.ready) - Number(a.ready));

  const evoLinesHtml = relRecs.map(({ rec, ready }) => {
    const matsTxt = rec.mats.map(m => ITEMS_BY_ID[m]?.name || m).join(' + ');
    const resName = ITEMS_BY_ID[rec.res].name;
    return ready
      ? `<div class="text-[9px] font-bold text-emerald-800 leading-tight">✅ 제작 가능: ${matsTxt} → ${resName}</div>`
      : `<div class="text-[9px] font-bold text-purple-800 leading-tight">✨ 진화: ${matsTxt} → ${resName}</div>`;
  }).join('');

  const synBadge = def.cls && SYNERGIES[def.cls]
    ? `<span class="text-[8.5px] px-1 border border-black bg-[#3b2f27] text-[#f5ecda] shrink-0">${SYNERGIES[def.cls].icon}${def.cls}</span>` : '';
  const elemBadge = def.elem && ELEMENT_TAGS[def.elem]
    ? `<button type="button" data-elem="${def.elem}" class="elem-info-btn text-[8.5px] px-1 border border-black bg-[#1e293b] hover:bg-[#334155] text-sky-200 shrink-0 cursor-pointer" title="클릭해 원소 효과 보기">${ELEMENT_TAGS[def.elem].icon}${def.elem} ⓘ</button>` : '';

  box.insertAdjacentHTML('beforeend', `
    <div class="min-w-0 flex-1 space-y-0.5">
      <div class="flex items-center gap-1 flex-wrap">
        <span class="font-bold text-xs text-[#241810]">${def.name}</span>
        <span class="text-[8.5px] px-1 border border-black ${TIERS[def.tier].badge} shrink-0">${TIERS[def.tier].name}</span>
        ${synBadge}${elemBadge}
      </div>
      <div id="inspectorElemTip" class="hidden text-[9px] bg-sky-100 border border-sky-700 text-sky-950 px-1.5 py-0.5 leading-snug"></div>
      <div class="text-[9.5px] font-bold text-[#7a4b1e]">${statLine}</div>
      <div class="text-[9.5px] text-[#3b2f27] leading-snug">${def.desc}</div>
      ${evoLinesHtml}
    </div>
  `);

  const elemBtn = box.querySelector('.elem-info-btn');
  if (elemBtn) {
    elemBtn.onclick = (e) => {
      e.stopPropagation();
      const ek = elemBtn.dataset.elem;
      const tipEl = $('inspectorElemTip');
      const info = ELEMENT_TAGS[ek];
      if (!tipEl || !info) return;
      const willShow = tipEl.classList.contains('hidden');
      tipEl.classList.toggle('hidden', !willShow);
      tipEl.innerHTML = `<b>${info.icon} ${ek} 원소:</b> ${info.desc}`;
      sfx.hit();
    };
  }
}

export function renderPrepScreen() {
  recalcStats(true);
  const usedPop = getUsedPop();
  const mythicInfo = getOwnedMythicInfo();

  if ($('prepWaveBadge')) $('prepWaveBadge').textContent = `W${state.wave} 정비`;
  if ($('prepHpBadge')) $('prepHpBadge').textContent = `❤️${Math.round(state.player.hp)}/${state.player.maxHp}`;
  if ($('prepPopBadge')) $('prepPopBadge').textContent = `👥 ${usedPop}/${state.maxPop}`;
  if ($('prepGold')) $('prepGold').textContent = state.gold;

  if ($('bagTitleText')) {
    const wFull = mythicInfo.weapons >= MAX_MYTHIC_WEAPONS;
    $('bagTitleText').innerHTML = `⚔️ 진형판 (👥${usedPop}/${state.maxPop} · 신화무기 <span class="${wFull ? 'text-rose-700 font-extrabold' : ''}">⚔️${mythicInfo.weapons}/${MAX_MYTHIC_WEAPONS}</span> · 소환 무제한)`;
  }
  if ($('shopHeaderRule')) $('shopHeaderRule').textContent = `🛒 6칸 스마트 상점 (무기3 · 석판2 · 스페셜1)`;
  const popCost = calcPopUpgradeCost(state.wave);
  const expBtn = $('expandPopBtn');
  if (expBtn) {
    expBtn.disabled = state.popUpgradedThisRound || state.gold < popCost;
    expBtn.textContent = state.popUpgradedThisRound ? '👥 이번 턴 증설 완료' : `👥 인구수 +1 (${popCost}G)`;
  }
  if ($('storageHeaderLabel')) $('storageHeaderLabel').textContent = `🎒 보류 창고 (${state.storageItems.length}개 보관)`;

  renderBoardTokens($('arenaTokens'), state.bagItems, 'bag');
  renderBoardTokens($('storageTokens'), state.storageItems, 'storage');
  renderBuffLinesSvg();

  // v10 상점 6칸(2×3) 스마트 슬롯 렌더링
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
    const ringCls = isSel ? 'ring-2 ring-sky-500' : (shopCanEvo ? 'ring-2 ring-purple-500' : (shopCanMerge ? 'ring-2 ring-amber-500' : ''));
    const card = document.createElement('div');
    card.className = `p-1.5 border-2 relative flex flex-col items-center text-center cursor-pointer ${slot.sold ? 'bg-[#2a211c] border-[#594636] opacity-50' : `${TIERS[def.tier].cls} ${ringCls}`}`;

    if (!slot.sold) {
      const lockBtn = document.createElement('button');
      lockBtn.className = 'absolute top-0.5 right-0.5 text-[9px] px-1 bg-black/70 text-white border border-black';
      lockBtn.textContent = slot.locked ? '🔒' : '🔓';
      lockBtn.onclick = (e) => { e.stopPropagation(); toggleLockShop(idx); };
      card.appendChild(lockBtn);

      if (shopCanEvo) {
        card.insertAdjacentHTML('beforeend', `<span class="absolute top-0.5 left-0.5 text-[8px] px-1 bg-[#7c3aed] text-white font-bold">✨진화</span>`);
      } else if (shopCanMerge) {
        card.insertAdjacentHTML('beforeend', `<span class="absolute top-0.5 left-0.5 text-[8px] px-1 bg-[#d97706] text-white font-bold">★합성</span>`);
      } else {
        const catTag = catLabels[slot.slotCat] || (idx < 3 ? '⚔️무기' : (idx < 5 ? '🪨석판' : '✨스페셜'));
        card.insertAdjacentHTML('beforeend', `<span class="absolute top-0.5 left-0.5 text-[7.5px] px-1 bg-black/75 text-[#f5b942] font-bold">${catTag}·👥${def.popCost}</span>`);
      }

      const c = document.createElement('canvas');
      c.width = 56; c.height = 56; c.className = 'w-9 h-9 mt-2.5';
      drawSpriteFit(c, SpriteEngine.getItemSprite(slot.id));
      card.appendChild(c);

      card.insertAdjacentHTML('beforeend', `<div class="text-[9.5px] font-bold w-full ellipsis mt-0.5">${def.name}</div>`);

      const buyBtn = document.createElement('button');
      const priceColor = effCost < slot.cost ? 'text-emerald-900' : (effCost > slot.cost ? 'text-rose-900' : '');
      buyBtn.className = `px-btn px-btn-gold w-full py-0.5 text-[9.5px] mt-1 ${priceColor}`;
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
      card.innerHTML = `<div class="h-[74px] flex items-center justify-center text-[10px] font-bold text-[#a89476]">SOLD OUT</div>`;
    }
    shopGrid.appendChild(card);
  });

  $('rerollBtn').textContent = state.freeRerolls > 0 ? `🎲리롤 (무료 ${state.freeRerolls})` : `🎲리롤 (${state.rerollCost}G)`;
  $('rerollBtn').disabled = state.freeRerolls <= 0 && state.gold < state.rerollCost;
  $('nextWaveBtn').textContent = `⚔️W${state.wave} 출격`;

  const readyCnt = RECIPES.filter(r => findRecipeMaterials(r, getAllOwnedEntries(), mythicInfo)).length;
  $('prepRecipeBtn').textContent = readyCnt > 0 ? `📜조합표 (${readyCnt}✨)` : '📜조합표';

  const selObj = getSelectedObject();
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
    sellBtn.disabled = true; sellBtn.textContent = '💰판매';
    forgeBtn.disabled = true; forgeBtn.textContent = '🔨연마';
    rotBtn.disabled = true;
    if (selObj && selObj.isShop) {
      renderInspector(selObj);
    } else {
      $('inspectorBox').innerHTML = `<div class="text-[10px] text-[#594636] mx-auto text-center">아이템을 클릭하거나 드래그하세요 · 무기 선택 시 <b>🔨연마</b>로 영구 강화 가능!</div>`;
    }
  }

  renderSynergyAndDpsDrawer();
}

let selectedSynergyKey = null;

function renderSynergyAndDpsDrawer() {
  const isSyn = state.prepTab === 'syn';
  if ($('drawerSyn')) $('drawerSyn').classList.toggle('hidden', !isSyn);
  if ($('drawerDps')) $('drawerDps').classList.toggle('hidden', isSyn);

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
        btn.className = `px-1.5 py-0.5 text-[10px] font-bold border border-black cursor-pointer ${
          lv >= 2 ? 'bg-amber-400 text-[#1b120c]' : (lv >= 1 ? 'bg-emerald-600 text-white' : 'bg-[#efe2c6] text-[#3b2f27]')
        } ${isSel ? 'ring-2 ring-sky-500' : ''}`;
        btn.textContent = `${info.icon}${k} ${cnt}/4`;
        btn.onclick = () => {
          selectedSynergyKey = (selectedSynergyKey === k) ? null : k;
          sfx.hit();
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
  }

  const totalEl = $('dmgMeterTotal');
  const listEl = $('dmgMeterList');
  if (totalEl && listEl) {
    const rows = [...(state.waveDmgMap || new Map()).entries()]
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1]);
    const total = rows.reduce((acc, [, v]) => acc + v, 0);
    totalEl.textContent = `직전 웨이브 총 피해량: ${total.toLocaleString()}`;
    listEl.innerHTML = '';
    if (!rows.length) {
      listEl.innerHTML = `<div class="text-[#594636]">전투를 마치면 무기·유물별 피해량이 표시됩니다.</div>`;
    } else {
      rows.slice(0, 10).forEach(([wid, dmg]) => {
        const name = ITEMS_BY_ID[wid]?.name || wid;
        const pct = total > 0 ? Math.round((dmg / total) * 100) : 0;
        listEl.insertAdjacentHTML('beforeend', `
          <div class="flex items-center justify-between gap-2 bg-[#f5ecda] border border-[#cbb896] px-1.5 py-0.5">
            <span class="font-bold ellipsis">${name}</span>
            <span class="text-[#7a4b1e] font-bold shrink-0">${dmg.toLocaleString()} (${pct}%)</span>
          </div>
        `);
      });
    }
  }
}

// ============================================================================
// 모달 (웨이브 결산 · 마일스톤 · 조합표 · 도감 · 게임오버)
// ============================================================================
function openWaveClearModal() {
  state.pendingWaveClearModal = false;
  const rep = state.lastWaveReport;
  if (!rep) return;
  sfx.evolve();
  const prodLine = rep.producedNames && rep.producedNames.length
    ? `<div>• 🌱 보류 창고 생산품 도착: <b class="text-emerald-800">${rep.producedNames.join(', ')}</b></div>` : '';
  const piggyLine = rep.piggyInterestTotal > 0
    ? `<div>• 🐷 배부른 저금통 복리 이자 적립: <b class="text-[#9c650c]">+${rep.piggyInterestTotal}G</b></div>` : '';
  const mercIntLine = rep.merchantInterest > 0
    ? `<div>• 💰 상인 4시너지 보유 골드 10% 이자: <b class="text-[#9c650c]">+${rep.merchantInterest}G</b></div>` : '';
  $('waveClearTitle').textContent = `🎉 W${rep.clearedWave} 웨이브 클리어!`;
  $('waveClearBody').innerHTML = `
    <div>• 🪙 클리어 보상 골드: <b class="text-[#9c650c]">+${rep.clearGold}G</b></div>
    <div>• 💰 전투 중 줍기/보너스 골드: <b>+${rep.lootGold}G</b></div>
    ${mercIntLine}
    ${piggyLine}
    ${prodLine}
    <div>• ❤️ 체력 회복량: <b class="text-emerald-800">+${rep.healTotal} HP</b></div>
    <div>• 💀 처치 수: <b>${rep.kills}마리</b> (최다 처치: ${rep.topKillName} ${rep.topKillVal}킬)</div>
    <div>• 👥 최대 인구수 자동 증가: <b class="text-emerald-800">+1 (현재 최대 ${state.maxPop})</b></div>
    <div class="pt-1 border-t border-[#a89476] font-bold text-[#7a4b1e]">👉 다음 웨이브(W${rep.clearedWave + 1}): ${rep.nextIsBoss ? '⚠️ 보스 출현 구간! (패턴 주의)' : '일반 투기장'}</div>
  `;
  $('waveClearModal').classList.remove('hidden');
}

function openMilestoneModal() {
  state.pendingMilestone = false;
  const choices = [
    { title:'❤️ 강인한 생명력', desc:'최대 체력 +25 영구 증가 및 체력 100% 완전 회복', apply: () => { state.player.maxHp += 25; state.player.hp = state.player.maxHp; } },
    { title:'⚔️ 전투의 광기', desc:'모든 무기·동료 피해량 영구 +12% 증가', apply: () => { state.permDmgBonus += 0.12; } },
    { title:'💰 황금 보급품', desc:'즉시 +12G 획득 및 무료 상점 리롤 +2회', apply: () => { state.gold += 12; state.freeRerolls += 2; } }
  ];
  $('milestoneTitle').textContent = `🎁 W${state.wave - 1} 돌파 마일스톤 보상`;
  const box = $('milestoneChoices');
  box.innerHTML = '';
  choices.forEach(ch => {
    const btn = document.createElement('button');
    btn.className = 'px-btn p-2.5 text-left w-full space-y-0.5';
    btn.innerHTML = `<div class="text-xs font-bold text-[#7a4b1e]">${ch.title}</div><div class="text-[10px] text-[#3b2f27]">${ch.desc}</div>`;
    btn.onclick = () => {
      ch.apply();
      sfx.evolve();
      recalcStats(true);
      savePrepCheckpoint();
      $('milestoneModal').classList.add('hidden');
      renderPrepScreen();
    };
    box.appendChild(btn);
  });
  $('milestoneModal').classList.remove('hidden');
}

function openRecipeModal() {
  if ($('recipeModalTitle')) $('recipeModalTitle').textContent = `📜 전체 진화 조합표 (${RECIPES.length}종)`;
  const body = $('recipeBody');
  body.innerHTML = '';
  const ownedEntries = getAllOwnedEntries();
  const ownedIds = ownedEntries.map(e => e.item.id);
  const mythicInfo = getOwnedMythicInfo();

  RECIPES.forEach((rec, idx) => {
    const dR = ITEMS_BY_ID[rec.res];
    if (!dR) return;
    const match = findRecipeMaterials(rec, ownedEntries, mythicInfo);
    const ready = !!match;
    const is3Mat = rec.mats.length >= 3;
    const knownRes = state.saveData.archive.discovered.includes(rec.res);

    const row = document.createElement('div');
    row.className = `p-2 border-2 ${ready ? 'bg-[#fef9c3] border-[#d97706]' : 'bg-[#f5ecda] border-[#594636]'} flex flex-col justify-between gap-1.5`;

    const mkBox = (def, owned, mystery = false) => {
      const wrap = document.createElement('div');
      wrap.className = `flex flex-col items-center w-14 text-center ${owned ? '' : 'opacity-55'}`;
      const c = document.createElement('canvas');
      c.width = 48; c.height = 48; c.className = `w-7 h-7 border border-black ${TIERS[def.tier].cls}`;
      drawSpriteFit(c, SpriteEngine.getItemSprite(def.id));
      wrap.appendChild(c);
      wrap.insertAdjacentHTML('beforeend', `<span class="text-[8.5px] font-bold w-full ellipsis mt-0.5">${mystery ? '???' : def.name}</span>`);
      return wrap;
    };

    const topLine = document.createElement('div');
    topLine.className = 'flex items-center justify-between gap-1';
    const matsWrap = document.createElement('div');
    matsWrap.className = 'flex items-center gap-1';

    const tempPool = [...ownedIds];
    rec.mats.forEach((mId, mIdx) => {
      const dM = ITEMS_BY_ID[mId];
      if (!dM) return;
      const foundI = tempPool.indexOf(mId);
      const hasIt = foundI !== -1;
      if (hasIt) tempPool.splice(foundI, 1);
      if (mIdx > 0) matsWrap.insertAdjacentHTML('beforeend', `<span class="text-xs font-bold">+</span>`);
      matsWrap.appendChild(mkBox(dM, hasIt, false));
    });

    topLine.appendChild(matsWrap);
    topLine.insertAdjacentHTML('beforeend', `<span class="text-[8.5px] font-bold ${is3Mat ? 'text-rose-700' : 'text-purple-700'} text-center shrink-0">→<br>${rec.probRes ? '🎲20%/80%' : (is3Mat ? '👑명작+30%' : '🔨걸작+15%')}</span>`);
    topLine.appendChild(mkBox(dR, false, !knownRes && !ready));
    row.appendChild(topLine);

    row.insertAdjacentHTML('beforeend', `<div class="text-[9px] text-[#3b2f27] ellipsis">${dR.desc}</div>`);

    if (ready) {
      const btn = document.createElement('button');
      btn.className = 'px-btn px-btn-purple w-full py-1 text-[10px]';
      btn.textContent = `✨ 즉시 제작 (${dR.name})`;
      btn.onclick = () => {
        if (craftRecipeFromModal(idx)) openRecipeModal();
      };
      row.appendChild(btn);
    }
    body.appendChild(row);
  });

  $('recipeModal').classList.remove('hidden');
}

// ============================================================================
// 13중 레이어 도감책 (4개 책갈피 · 30칸 겹침 슬롯 · 0.33초 커서 · 2단계 해금)
// ============================================================================
const CODEX_TAB_META = [
  { title: '⚔️ 무기 도감',      cover: '#5c2422', pageL: '#f2e4c4', pageR: '#ebd9b3', edge: '#c9b082', accent: '#a8322d' },
  { title: '🪨 석판 도감',      cover: '#234263', pageL: '#efe8d5', pageR: '#e7ddc6', edge: '#b5a485', accent: '#2d6296' },
  { title: '✨ 유물·용병 도감', cover: '#265232', pageL: '#f0ead4', pageR: '#e6dec4', edge: '#b0a686', accent: '#3b7d48' },
  { title: '👾 몬스터 도감',    cover: '#4a2b5c', pageL: '#f2e6d3', pageR: '#e8d8c0', edge: '#bca382', accent: '#733e8c' }
];

const MONSTER_RANK_META = {
  normal: { name:'일반',   cls:'mon-normal', badge:'bg-stone-600 text-white' },
  elite:  { name:'엘리트', cls:'mon-elite',  badge:'bg-purple-700 text-white' },
  boss:   { name:'보스',   cls:'mon-boss',   badge:'bg-rose-700 text-white' }
};

let codexTabIdx = 0;
let codexTierFilter = 'all';
let codexOnlyFound = false;
let codexShowElemGuide = false;
const codexSelectedIdx = [0, 0, 0, 0];
const codexScrollMemory = [0, 0, 0, 0];
let codexCursorTimer = null;
let codexImgLoaded = false;

function drawCodexFallbackBook(tabIdx) {
  const c = $('codexBookCanvas');
  if (!c) return;
  const th = CODEX_TAB_META[tabIdx] || CODEX_TAB_META[0];
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, 255, 144);

  g.fillStyle = '#1b110b';
  g.fillRect(16, 8, 223, 128);
  g.fillStyle = th.cover;
  g.fillRect(18, 10, 219, 124);

  g.fillStyle = th.edge;
  g.fillRect(24, 15, 102, 114);
  g.fillRect(129, 15, 102, 114);

  g.fillStyle = th.pageL;
  g.fillRect(25, 14, 101, 112);
  g.fillStyle = th.pageR;
  g.fillRect(129, 14, 101, 112);

  g.fillStyle = '#6e5235';
  g.fillRect(126, 12, 3, 120);
  g.fillStyle = th.accent;
  g.fillRect(127, 12, 1, 120);
}

function fitCodexBookStage() {
  const stage = $('codexBookStage');
  if (!stage) return;
  const sx = (window.innerWidth - 20) / 765;
  const sy = (window.innerHeight - 20) / 432;
  const scale = Math.max(0.42, Math.min(sx, sy, 1.28));
  stage.style.transform = `scale(${scale})`;
}

function getCodexTabEntries(tabIdx) {
  if (tabIdx === 3) {
    const normals = Object.entries(ENEMY_TYPES)
      .filter(([, et]) => !et.isBoss)
      .map(([key, et]) => ({
        kind: 'enemy',
        id: key,
        name: et.name,
        monRank: 'normal',
        stage: 2,
        found: true,
        sprite: SpriteEngine.getCharSprite(et.frames[0]),
        stats: `❤️기본 HP ${et.hp} · ⚔️공격 ${et.dmg} · 🪙${et.gold}G · ${et.ranged ? '원거리' : '근접'}`,
        desc: '투기장에 출현하는 일반 몬스터입니다. 웨이브가 오를수록 체력과 공격력이 강화됩니다.',
        def: null
      }));

    const elites = ELITE_CODEX_LIST.map(el => {
      const base = ENEMY_TYPES[el.base] || ENEMY_TYPES.slime;
      return {
        kind: 'enemy',
        id: el.id,
        name: el.name,
        monRank: 'elite',
        stage: 2,
        found: true,
        sprite: SpriteEngine.getCharSprite(el.id),
        stats: `❤️HP ×2.8 (${Math.round(base.hp * 2.8)}) · ⚔️공격 ×1.25 · 🪙${Math.round(base.gold * 2.5)}G 확정`,
        desc: el.desc,
        def: null
      };
    });

    const bosses = Object.entries(ENEMY_TYPES)
      .filter(([, et]) => et.isBoss)
      .map(([key, et]) => ({
        kind: 'enemy',
        id: key,
        name: et.name,
        monRank: 'boss',
        stage: 2,
        found: true,
        sprite: SpriteEngine.getCharSprite(et.frames[0]),
        stats: `❤️기본 HP ${et.hp} · ⚔️공격 ${et.dmg} · 🪙보상 ${et.gold}G+ · 👑바이옴 보스`,
        desc: '바이옴을 지배하는 5웨이브 단위 보스 몬스터입니다. 체력 50% 이하 2페이즈 각성 시 패턴이 강화되며, 처치 시 골드 피버 타임이 발동합니다.',
        def: null
      }));

    const allMonsters = [...normals, ...elites, ...bosses];
    return allMonsters.filter(m => codexTierFilter === 'all' || m.monRank === codexTierFilter);
  }

  let list = [];
  if (tabIdx === 0) list = WEAPONS_LIST;
  else if (tabIdx === 1) list = RELICS_LIST.filter(r => r.shopCat === 'slab');
  else list = RELICS_LIST.filter(r => r.shopCat !== 'slab');

  return list
    .filter(def => codexTierFilter === 'all' || def.tier === codexTierFilter)
    .filter(def => !codexOnlyFound || getCodexItemStage(def.id) >= 1)
    .map(def => {
      const stage = getCodexItemStage(def.id);
      return {
        kind: 'item',
        id: def.id,
        name: def.name,
        tier: def.tier,
        stage,
        found: stage >= 1,
        sprite: SpriteEngine.getItemSprite(def.id),
        stats: def.type === 'weapon'
          ? `👥인구 ${def.popCost} · ⚔️공 ${def.dmg} · ⏱️쿨 ${def.cd}s · 📏사거리 ${def.rng}`
          : `👥인구 ${def.popCost} · ${def.allyType ? '🤝소환 동료' : (def.produces ? '🌱자가 생산' : (def.dirBuff ? `🪨방향 석판 (${def.dirSym})` : '✨특수 유물'))}`,
        desc: def.desc,
        def
      };
    });
}

function renderCodexDetail(entry) {
  const mag = $('codexMagCanvas');
  const nameEl = $('codexDetailName');
  const badgesEl = $('codexDetailBadges');
  const statsEl = $('codexDetailStats');
  const descEl = $('codexDetailDesc');
  const recEl = $('codexDetailRecipes');

  if (codexShowElemGuide) {
    if (mag) mag.getContext('2d').clearRect(0, 0, mag.width, mag.height);
    nameEl.textContent = '🔥 7대 원소 효과 사전';
    badgesEl.innerHTML = `<span class="text-[9px] px-1.5 py-0.5 border border-black bg-[#1e293b] text-sky-200 font-bold">상태이상 안내</span>`;
    statsEl.textContent = '무기·유물의 원소 뱃지를 클릭해도 바로 확인할 수 있습니다.';
    descEl.innerHTML = Object.entries(ELEMENT_TAGS).map(([ek, info]) =>
      `<div class="py-0.5 border-b border-[#d5c3a1]"><b>${info.icon} ${ek}</b>: ${info.desc}</div>`
    ).join('');
    recEl.innerHTML = '';
    return;
  }

  if (!entry) {
    if (mag) mag.getContext('2d').clearRect(0, 0, mag.width, mag.height);
    nameEl.textContent = '표시할 항목 없음';
    badgesEl.innerHTML = '';
    statsEl.textContent = '필터 조건을 변경해 보세요.';
    descEl.textContent = '';
    recEl.innerHTML = '';
    return;
  }

  const drawSrc = entry.found ? entry.sprite : SpriteEngine.getDarkSilhouette(entry.sprite, '#2d2118');
  drawSpriteFit(mag, drawSrc);

  nameEl.textContent = entry.found ? entry.name : '??? (미발견)';

  let badgeHtml = '';
  if (entry.kind === 'enemy') {
    const rInfo = MONSTER_RANK_META[entry.monRank] || MONSTER_RANK_META.normal;
    badgeHtml = `<span class="text-[9px] px-1.5 py-0.5 border border-black font-bold ${rInfo.badge}">${rInfo.name}</span>`;
  } else {
    const tierInfo = TIERS[entry.tier] || TIERS.common;
    badgeHtml = `<span class="text-[9px] px-1.5 py-0.5 border border-black font-bold ${tierInfo.badge}">${tierInfo.name}</span>`;
    if (entry.stage >= 2) {
      badgeHtml += `<span class="text-[9px] px-1.5 py-0.5 border border-black bg-amber-400 text-[#1b120c] font-bold">★2단계 마스터</span>`;
    } else if (entry.stage === 1) {
      badgeHtml += `<span class="text-[9px] px-1.5 py-0.5 border border-black bg-stone-200 text-[#241810] font-bold">1단계 발견</span>`;
    }
    if (entry.found && entry.def) {
      if (entry.def.cls && SYNERGIES[entry.def.cls]) {
        badgeHtml += `<span class="text-[9px] px-1.5 py-0.5 border border-black bg-[#3b2f27] text-[#f5ecda]">${SYNERGIES[entry.def.cls].icon}${entry.def.cls}</span>`;
      }
      if (entry.def.elem && ELEMENT_TAGS[entry.def.elem]) {
        badgeHtml += `<button type="button" data-elem="${entry.def.elem}" class="codex-elem-btn text-[9px] px-1.5 py-0.5 border border-black bg-[#1e293b] hover:bg-[#334155] text-sky-200 cursor-pointer" title="클릭해 원소 효과 보기">${ELEMENT_TAGS[entry.def.elem].icon}${entry.def.elem} ⓘ</button>`;
      }
    }
  }
  badgesEl.innerHTML = badgeHtml;

  const codexElemBtn = badgesEl.querySelector('.codex-elem-btn');
  if (codexElemBtn) {
    codexElemBtn.onclick = () => {
      const ek = codexElemBtn.dataset.elem;
      const info = ELEMENT_TAGS[ek];
      if (!info) return;
      sfx.hit();
      showToast(`${info.icon} [${ek}] ${info.desc}`, 2600);
    };
  }

  statsEl.textContent = entry.found ? entry.stats : '상점 구매 또는 직접 제작으로 발견하세요.';

  if (!entry.found) {
    descEl.textContent = '아직 기록되지 않은 미발견 항목입니다. (구매 시 1단계 발견 / 직접 제작·합성 시 ★2단계 마스터)';
  } else if (entry.kind === 'item' && entry.stage === 1) {
    descEl.innerHTML = `${entry.desc}<div class="mt-1.5 px-1.5 py-1 bg-amber-100/80 border border-amber-600 text-[9.5px] text-amber-950 font-bold">🔒 1단계(발견) 상태입니다. 직접 조합 제작하거나 ★합성하면 [★2단계 마스터]가 해금됩니다!</div>`;
  } else {
    descEl.textContent = entry.desc;
  }

  // 관련 조합식 (제작법 & 재료 활용처) 표시
  recEl.innerHTML = '';
  if (entry.kind === 'item') {
    const madeBy = RECIPES.filter(r => r.res === entry.id);
    const usedIn = RECIPES.filter(r => r.mats.includes(entry.id));

    if (madeBy.length) {
      recEl.insertAdjacentHTML('beforeend', `<div class="text-[10px] font-bold text-[#7c2d12] border-t border-[#cbb896] pt-1.5">🔨 제작 공식</div>`);
      madeBy.forEach(r => {
        const txt = r.mats.map(m => ITEMS_BY_ID[m]?.name || m).join(' + ');
        recEl.insertAdjacentHTML('beforeend', `<div class="text-[10px] bg-[#efe1c2] border border-[#b3996b] px-1.5 py-0.5">${txt} → <b>${entry.found ? entry.name : '???'}</b></div>`);
      });
    }
    if (usedIn.length) {
      recEl.insertAdjacentHTML('beforeend', `<div class="text-[10px] font-bold text-[#581c87] border-t border-[#cbb896] pt-1.5">✨ 상위 진화 재료</div>`);
      usedIn.slice(0, 5).forEach(r => {
        const resDef = ITEMS_BY_ID[r.res];
        const resKnown = getCodexItemStage(r.res) >= 1;
        const txt = r.mats.map(m => ITEMS_BY_ID[m]?.name || m).join(' + ');
        recEl.insertAdjacentHTML('beforeend', `<div class="text-[10px] bg-[#efe1c2] border border-[#b3996b] px-1.5 py-0.5">${txt} → <b>${resKnown && resDef ? resDef.name : '???'}</b></div>`);
      });
    }
  }
}

function renderCodexBook(restoreScroll = true) {
  const arc = state.saveData.archive;
  const masterCnt = Object.values(arc.itemStage || {}).filter(v => v >= 2).length;
  const pct = Math.round((arc.discovered.length / TOTAL_CODEX_ITEMS) * 100);
  $('codexRateText').textContent = `발견 ${pct}% (${arc.discovered.length}/${TOTAL_CODEX_ITEMS}) · ★${masterCnt}`;
  $('codexTabTitle').textContent = CODEX_TAB_META[codexTabIdx].title;
  $('codexOnlyFoundBtn').textContent = codexOnlyFound ? '발견만 보기 ✓' : '전체 보기';
  $('codexOnlyFoundBtn').classList.toggle('px-btn-gold', codexOnlyFound);
  if ($('codexElemGuideBtn')) $('codexElemGuideBtn').classList.toggle('px-btn-gold', codexShowElemGuide);

  document.querySelectorAll('.cb-bookmark').forEach(btn => {
    btn.classList.toggle('active', Number(btn.dataset.tab) === codexTabIdx);
  });

  if (!codexImgLoaded) drawCodexFallbackBook(codexTabIdx);

  // 필터 바 (아이템 탭: 등급 5분류 / 몬스터 탭: 일반·엘리트·보스 3분류)
  const fBar = $('codexFilterBar');
  fBar.innerHTML = '';
  const filterPairs = codexTabIdx === 3
    ? [['all','전체'], ['normal','일반'], ['elite','엘리트'], ['boss','보스']]
    : [['all','전체'], ['common','일반'], ['rare','희귀'], ['unique','유니크'], ['legendary','전설'], ['mythic','신화']];

  filterPairs.forEach(([tk, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `px-btn px-1.5 py-0.5 shrink-0 ${codexTierFilter === tk ? 'px-btn-gold' : ''}`;
    b.textContent = label;
    b.onclick = () => {
      codexTierFilter = tk;
      codexShowElemGuide = false;
      codexSelectedIdx[codexTabIdx] = 0;
      codexScrollMemory[codexTabIdx] = 0;
      renderCodexBook(false);
    };
    fBar.appendChild(b);
  });

  // 30칸 이상 겹침 그리드 렌더링 (48px 칸을 45px 간격 배치)
  const entries = getCodexTabEntries(codexTabIdx);
  const grid = $('codexSlotGrid');
  const vp = $('codexGridViewport');
  const cursor = $('codexCornerCursor');
  grid.innerHTML = '';

  const cols = 6;
  const totalSlots = Math.max(30, Math.ceil(entries.length / cols) * cols);
  const rows = Math.ceil(totalSlots / cols);
  grid.style.height = `${(rows - 1) * 45 + 48}px`;

  if (codexSelectedIdx[codexTabIdx] >= entries.length) {
    codexSelectedIdx[codexTabIdx] = Math.max(0, entries.length - 1);
  }
  const selIdx = codexSelectedIdx[codexTabIdx];

  for (let i = 0; i < totalSlots; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const entry = entries[i] || null;

    const slot = document.createElement('button');
    slot.type = 'button';
    const borderCls = !entry ? '' : (entry.kind === 'enemy' ? `mon-${entry.monRank}` : `tier-${entry.tier}`);
    const stateCls = !entry ? 'undiscovered opacity-35 cursor-default' : (!entry.found ? 'undiscovered' : '');
    const selCls = (entry && i === selIdx) ? 'selected' : '';
    slot.className = `cb-slot ${borderCls} ${stateCls} ${selCls}`;
    slot.style.left = `${col * 45}px`;
    slot.style.top = `${row * 45}px`;
    slot.style.zIndex = (entry && i === selIdx) ? 6 : 1 + row;

    if (entry) {
      const cv = document.createElement('canvas');
      cv.width = 48; cv.height = 48;
      const src = entry.found ? entry.sprite : SpriteEngine.getDarkSilhouette(entry.sprite, '#2d2118');
      drawSpriteFit(cv, src);
      slot.appendChild(cv);
      if (entry.kind === 'item' && entry.stage >= 2) {
        slot.insertAdjacentHTML('beforeend', `<span class="cb-master-star" title="2단계 마스터">★</span>`);
      }
      slot.onclick = () => {
        codexShowElemGuide = false;
        codexSelectedIdx[codexTabIdx] = i;
        sfx.hit();
        renderCodexBook(false);
      };
    }
    grid.appendChild(slot);
  }

  if (entries.length > 0) {
    cursor.classList.remove('hidden');
    cursor.style.left = `${(selIdx % cols) * 45}px`;
    cursor.style.top = `${Math.floor(selIdx / cols) * 45}px`;
  } else {
    cursor.classList.add('hidden');
  }

  const foundInTab = entries.filter(e => e.found).length;
  const masterInTab = entries.filter(e => e.kind === 'item' && e.stage >= 2).length;
  $('codexGridStatus').textContent = codexTabIdx === 3
    ? `몬스터 ${entries.length}종`
    : `발견 ${foundInTab}/${entries.length} · ★마스터 ${masterInTab}`;
  renderCodexDetail(entries[selIdx] || null);

  if (restoreScroll && vp) {
    requestAnimationFrame(() => { vp.scrollTop = codexScrollMemory[codexTabIdx] || 0; });
  }
}

function openCodexModal() {
  $('codexModal').classList.remove('hidden');
  fitCodexBookStage();
  renderCodexBook(true);
  if (!codexCursorTimer) {
    codexCursorTimer = setInterval(() => {
      const cur = $('codexCornerCursor');
      if (cur && !$('codexModal').classList.contains('hidden')) {
        cur.classList.toggle('pulse');
      }
    }, 330);
  }
}

function closeCodexModal() {
  const vp = $('codexGridViewport');
  if (vp) codexScrollMemory[codexTabIdx] = vp.scrollTop;
  $('codexModal').classList.add('hidden');
}

function endGame(victory) {
  stopBattleLoop();
  const arc = state.saveData.archive;
  arc.bestWave = Math.max(arc.bestWave, state.wave);
  if (victory) arc.clears += 1;
  state.saveData.checkpoint = null;
  persistSave();

  $('endBadge').textContent = victory ? '🏆 VICTORY!' : '💀 GAME OVER';
  $('endBadge').className = `text-xs font-bold ${victory ? 'text-emerald-700' : 'text-rose-700'}`;
  $('endTitle').textContent = victory ? '20웨이브 완전 정복!' : `W${state.wave}에서 쓰러졌습니다`;
  $('endStats').innerHTML = `
    <div>• 도달 웨이브: <b>W${state.wave} / ${MAX_WAVES}</b></div>
    <div>• 총 처치 수: <b>${state.kills}마리</b></div>
    <div>• 보유 골드: <b>${state.gold}G</b></div>
    <div>• 도감 수집률: <b>${arc.discovered.length} / ${TOTAL_CODEX_ITEMS}</b></div>
  `;
  $('endOverlay').classList.remove('hidden');
}

// ============================================================================
// 이벤트 바인딩 & 초기화
// ============================================================================
function initEvents() {
  $('startRunBtn').onclick = startNewRun;
  $('continueRunBtn').onclick = continueSavedRun;
  $('titleCodexBtn').onclick = openCodexModal;
  $('prepCodexBtn').onclick = openCodexModal;
  $('closeCodexBtn').onclick = closeCodexModal;
  $('codexModal').addEventListener('click', (e) => {
    if (e.target === $('codexModal')) closeCodexModal();
  });
  $('codexOnlyFoundBtn').onclick = () => {
    codexOnlyFound = !codexOnlyFound;
    codexShowElemGuide = false;
    codexSelectedIdx[codexTabIdx] = 0;
    codexScrollMemory[codexTabIdx] = 0;
    sfx.hit();
    renderCodexBook(false);
  };
  if ($('codexElemGuideBtn')) {
    $('codexElemGuideBtn').onclick = () => {
      codexShowElemGuide = !codexShowElemGuide;
      sfx.hit();
      renderCodexBook(false);
    };
  }
  document.querySelectorAll('.cb-bookmark').forEach(b => {
    b.onclick = () => {
      const vp = $('codexGridViewport');
      if (vp) codexScrollMemory[codexTabIdx] = vp.scrollTop;
      codexTabIdx = Number(b.dataset.tab);
      codexTierFilter = 'all';
      codexShowElemGuide = false;
      sfx.hit();
      renderCodexBook(true);
    };
  });
  const codexVp = $('codexGridViewport');
  if (codexVp) {
    codexVp.addEventListener('scroll', () => {
      codexScrollMemory[codexTabIdx] = codexVp.scrollTop;
    });
  }
  const bookImg = $('codexBookImg');
  if (bookImg) {
    bookImg.onload = () => {
      codexImgLoaded = true;
      bookImg.classList.remove('hidden');
      if ($('codexBookCanvas')) $('codexBookCanvas').classList.add('hidden');
    };
    bookImg.onerror = () => {
      codexImgLoaded = false;
      bookImg.classList.add('hidden');
      if ($('codexBookCanvas')) $('codexBookCanvas').classList.remove('hidden');
    };
    if (bookImg.complete && bookImg.naturalWidth > 0) bookImg.onload();
    else if (bookImg.complete) bookImg.onerror();
  }
  window.addEventListener('resize', () => {
    if ($('codexModal') && !$('codexModal').classList.contains('hidden')) fitCodexBookStage();
  });

  $('prepRecipeBtn').onclick = openRecipeModal;
  $('closeRecipeBtn').onclick = () => $('recipeModal').classList.add('hidden');
  $('closeWaveClearBtn').onclick = () => {
    $('waveClearModal').classList.add('hidden');
    if (state.pendingMilestone) openMilestoneModal();
  };

  $('expandPopBtn').onclick = buyPopUpgrade;
  $('forgeWeaponBtn').onclick = forgeSelectedWeapon;
  $('rotateBtn').onclick = rotateSelectedItem;
  $('rerollBtn').onclick = () => rollShop(false);
  $('nextWaveBtn').onclick = startWaveBattle;

  document.querySelectorAll('.ptab-btn').forEach(btn => {
    btn.onclick = () => {
      state.prepTab = btn.dataset.ptab;
      document.querySelectorAll('.ptab-btn').forEach(b => b.classList.toggle('px-btn-gold', b.dataset.ptab === state.prepTab));
      renderSynergyAndDpsDrawer();
    };
  });

  const toggleMute = () => {
    isMuted = !isMuted;
    const icon = isMuted ? '🔇' : '🔊';
    if ($('muteBtn')) $('muteBtn').textContent = icon;
    if ($('prepMuteBtn')) $('prepMuteBtn').textContent = icon;
  };
  $('muteBtn').onclick = toggleMute;
  $('prepMuteBtn').onclick = toggleMute;

  $('pauseBtn').onclick = () => {
    if (state.phase !== 'BATTLE') return;
    state.paused = true;
    $('pauseOverlay').classList.remove('hidden');
  };
  $('resumeBtn').onclick = () => {
    state.paused = false;
    $('pauseOverlay').classList.add('hidden');
  };

  $('copyResultBtn').onclick = () => {
    const txt = `[포켓 서바이버] W${state.wave}/${MAX_WAVES} · 처치 ${state.kills} · 골드 ${state.gold}G`;
    const copyFallback = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = txt;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        return true;
      } catch (_) {
        return false;
      }
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(txt).then(
        () => showToast('📋 결과가 클립보드에 복사되었습니다!'),
        () => showToast(copyFallback() ? '📋 결과가 클립보드에 복사되었습니다!' : '복사에 실패했습니다.')
      );
    } else {
      showToast(copyFallback() ? '📋 결과가 클립보드에 복사되었습니다!' : '복사에 실패했습니다.');
    }
  };
  $('restartBtn').onclick = () => {
    $('endOverlay').classList.add('hidden');
    setPhase('TITLE');
  };

  $('arenaBoard').addEventListener('pointerdown', (e) => {
    if (e.target === $('arenaBoard') || e.target === $('arenaTokens')) {
      state.selection = null;
      renderPrepScreen();
    }
  });
  $('storageBoard').addEventListener('pointerdown', (e) => {
    if (e.target === $('storageBoard') || e.target === $('storageTokens')) {
      state.selection = null;
      renderPrepScreen();
    }
  });

  const gameCanvas = $('gameCanvas');
  gameCanvas.addEventListener('pointerdown', (e) => {
    if (state.phase !== 'BATTLE' || state.paused) return;
    const rect = gameCanvas.getBoundingClientRect();
    const scaleX = 768 / Math.max(1, rect.width);
    const scaleY = 432 / Math.max(1, rect.height);
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    joy.active = true;
    joy.id = e.pointerId;
    joy.sx = x; joy.sy = y; joy.cx = x; joy.cy = y;
  });

  window.addEventListener('pointermove', (e) => {
    if (state.phase === 'PREP' && state.drag && state.drag.pointerId === e.pointerId) {
      state.drag.curX = e.clientX;
      state.drag.curY = e.clientY;
      if (!state.drag.active && Math.hypot(e.clientX - state.drag.startX, e.clientY - state.drag.startY) > 6) {
        state.drag.active = true;
      }
      if (state.drag.active) {
        renderDragGhost();
        updateDragPreview();
      }
    } else if (state.phase === 'BATTLE' && joy.active && joy.id === e.pointerId) {
      const rect = gameCanvas.getBoundingClientRect();
      const scaleX = 768 / Math.max(1, rect.width);
      const scaleY = 432 / Math.max(1, rect.height);
      joy.cx = (e.clientX - rect.left) * scaleX;
      joy.cy = (e.clientY - rect.top) * scaleY;
    }
  });

  const onPointerEnd = (e) => {
    if (state.phase === 'PREP' && state.drag && state.drag.pointerId === e.pointerId) {
      finishDragSession();
    }
    if (joy.active && joy.id === e.pointerId) {
      resetJoy();
    }
  };
  window.addEventListener('pointerup', onPointerEnd);
  window.addEventListener('pointercancel', onPointerEnd);

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (state.phase === 'PREP' && e.code === 'KeyR') {
      rotateSelectedItem();
    }
    if (state.phase === 'BATTLE' && (e.code === 'Escape' || e.code === 'KeyP')) {
      state.paused = !state.paused;
      $('pauseOverlay').classList.toggle('hidden', !state.paused);
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
}

SpriteEngine.onCustomLoad = () => {
  if (state.phase === 'TITLE') renderTitleScreen();
  else if (state.phase === 'PREP') renderPrepScreen();
  if ($('codexModal') && !$('codexModal').classList.contains('hidden')) renderCodexBook(false);
};

// ============================================================================
// 앱 초기화 및 모듈 훅 바인딩
// ============================================================================
bindBagShopHooks({
  showToast,
  triggerGoldFlash,
  sfx,
  renderPrepScreen,
  renderBuffLinesSvg
});

bindCombatHooks({
  setPhase,
  showToast,
  sfx,
  endGame
});

loadSaveData();
initEvents();
setPhase('TITLE');