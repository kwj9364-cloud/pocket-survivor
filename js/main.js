// ============================================================================
// js/main.js - 진입점, Web Audio 효과음, v10 UI 렌더링, 모달 및 이벤트 바인딩
// ============================================================================

import {
  MAX_WAVES, START_GOLD, START_POP, MAX_MYTHICS_PER_RUN,
  MAX_MYTHIC_WEAPONS, MAX_MYTHIC_ALLIES, ELEMENT_TAGS,
  calcPopUpgradeCost, getFreeItemDims, TIERS, SYNERGIES, CHARACTERS,
  WEAPONS_LIST, RELICS_LIST, ITEMS_BY_ID, TOTAL_CODEX_ITEMS,
  RECIPES, ENEMY_TYPES, evaluateRecipeMatch, findRecipeMaterials
} from './data.js';
import { SpriteEngine, drawSpriteFit } from './sprites.js';
import {
  MAX_FORGE_LV, calcForgeCost, state, bindBagShopHooks, clamp,
  getEquippedWeapons, getUsedPop, getEffectivePopMap,
  getOwnedMythicCount, getOwnedMythicInfo, getShopSlotEffectiveCost, getAllOwnedEntries,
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
    const c = document.createElement('canvas');
    c.className = 'px pointer-events-none';
    c.width = rotSpr.width; c.height = rotSpr.height;
    c.style.width = '84%'; c.style.height = '84%'; c.style.objectFit = 'contain';
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(rotSpr, 0, 0);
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

    body.insertAdjacentHTML('beforeend', `<span class="absolute bottom-0 inset-x-0 bg-black/70 text-white text-[7.5px] text-center leading-tight px-0.5 ellipsis">${def.name}</span>`);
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
  if (!box) return;
  const def = ITEMS_BY_ID[selObj.id];
  if (!def) return;

  const mythicInfo = getOwnedMythicInfo();
  const ownedEntries = getAllOwnedEntries();
  const popMap = state.selection?.kind === 'bag' ? getEffectivePopMap(state.bagItems) : null;
  const effPop = (popMap && selObj.uid && popMap.has(selObj.uid)) ? popMap.get(selObj.uid) : def.popCost;
  const popTxt = effPop < def.popCost ? `${effPop}(할인)` : `${def.popCost}`;

  box.innerHTML = '';
  const iconWrap = document.createElement('div');
  iconWrap.className = `w-11 h-11 border-2 border-black ${TIERS[def.tier].cls} flex items-center justify-center shrink-0`;
  const c = document.createElement('canvas');
  c.width = 28; c.height = 28; c.className = 'px w-8 h-8';
  drawSpriteFit(c, SpriteEngine.getItemSprite(selObj.id));
  iconWrap.appendChild(c);
  box.appendChild(iconWrap);

  let statLine = '';
  if (def.type === 'weapon') {
    const starM = selObj.star === 1 ? 1.0 : (selObj.star === 2 ? 1.65 : 2.40);
    const fLv = selObj.forgeLv || 0;
    const sb = (selObj.uid && state.stats.slotBuffs) ? (state.stats.slotBuffs.get(selObj.uid) || { dmgPct:0, cdrPct:0 }) : { dmgPct:0, cdrPct:0 };
    const finalDmg = Math.round(def.dmg * starM * (1 + fLv * 0.12) * (1 + (state.stats.dmgPct || 0) + (sb.dmgPct || 0)));
    const finalCd = Math.max(0.14, def.cd * (1 - clamp((state.stats.cdrPct || 0) + (sb.cdrPct || 0) + fLv * 0.04, 0, 0.78))).toFixed(2);
    statLine = `👥${popTxt} · ⚔️최종공 ${finalDmg} · ⏱️쿨 ${finalCd}s · ★${selObj.star}${fLv ? ` (+${fLv}연마)` : ''}`;
  } else {
    const rm = selObj.star === 1 ? '1.0x' : (selObj.star === 2 ? '1.65x' : '2.4x');
    const linked = (selObj.uid && state.stats.relicLinkCounts) ? (state.stats.relicLinkCounts.get(selObj.uid) || 0) : 0;
    const capTxt = def.dirBuff ? ` · 연결 ${linked}/${def.maxTargets || 1}개` : '';
    const piggyTxt = selObj.savedGold > 0 ? ` · 🐷적립 ${selObj.savedGold}G` : '';
    const roleTxt = def.allyType ? '동료 소환' : (def.produces ? '자가 생산' : (def.dirBuff ? `석판 ${def.dirSym}${capTxt}` : (def.gimmick ? '기믹 유물' : '패시브')));
    statLine = `👥${popTxt} · ${roleTxt}${piggyTxt} · ★배율 ${rm}`;
  }

  let readyBanner = '';
  for (const entry of ownedEntries) {
    if (selObj.uid && entry.uid === selObj.uid) continue;
    const evo = evaluateRecipeMatch(selObj, entry.item, mythicInfo, ownedEntries);
    if (evo && ITEMS_BY_ID[evo.id]) {
      readyBanner = `<div class="text-[9px] font-bold text-white bg-[#7c3aed] px-1.5 py-0.5 border border-black ellipsis">✨ 지금 [${ITEMS_BY_ID[entry.item.id]?.name}]와 겹쳐서 [${ITEMS_BY_ID[evo.id].name}] 진화 가능!</div>`;
      break;
    }
    if (!readyBanner && entry.item.id === selObj.id && (entry.item.star || 1) === (selObj.star || 1) && (selObj.star || 1) < 3) {
      readyBanner = `<div class="text-[9px] font-bold text-white bg-[#d97706] px-1.5 py-0.5 border border-black ellipsis">★ 지금 같은 아이템과 겹쳐서 ★${(selObj.star || 1) + 1} 합성 가능!</div>`;
    }
  }

  const relRec = RECIPES.find(r => r.mats.includes(selObj.id));
  const evoLine = readyBanner || (relRec && ITEMS_BY_ID[relRec.res]
    ? `<div class="text-[9px] font-bold text-purple-800 ellipsis">✨ 진화: ${relRec.mats.map(m => ITEMS_BY_ID[m]?.name).join(' + ')} → ${ITEMS_BY_ID[relRec.res].name}</div>`
    : '');

  const synBadge = def.cls && SYNERGIES[def.cls]
    ? `<span class="text-[8.5px] px-1 border border-black bg-[#3b2f27] text-[#f5ecda] shrink-0">${SYNERGIES[def.cls].icon}${def.cls}</span>` : '';
  const elemBadge = def.elem && ELEMENT_TAGS[def.elem]
    ? `<span class="text-[8.5px] px-1 border border-black bg-[#1e293b] text-sky-200 shrink-0">${ELEMENT_TAGS[def.elem].icon}${def.elem}</span>` : '';

  box.insertAdjacentHTML('beforeend', `
    <div class="min-w-0 flex-1 space-y-0.5">
      <div class="flex items-center gap-1 flex-wrap">
        <span class="font-bold text-xs ellipsis">${def.name}</span>
        <span class="text-[8.5px] px-1 border border-black ${TIERS[def.tier].badge} shrink-0">${TIERS[def.tier].name}</span>
        ${synBadge}${elemBadge}
      </div>
      <div class="text-[9.5px] font-bold text-[#7a4b1e] ellipsis">${statLine}</div>
      <div class="text-[9.5px] text-[#3b2f27] ellipsis">${def.desc}</div>
      ${evoLine}
    </div>
  `);
}

export function renderPrepScreen() {
  recalcStats(true);
  const usedPop = getUsedPop();
  const mythicInfo = getOwnedMythicInfo();

  if ($('prepWaveBadge')) $('prepWaveBadge').textContent = `W${state.wave} 정비`;
  if ($('prepHpBadge')) $('prepHpBadge').textContent = `❤️${Math.round(state.player.hp)}/${state.player.maxHp}`;
  if ($('prepPopBadge')) $('prepPopBadge').textContent = `👥 ${usedPop}/${state.maxPop}`;
  if ($('prepGold')) $('prepGold').textContent = state.gold;

  const wCnt = getEquippedWeapons().length;
  const aCnt = state.bagItems.filter(it => ITEMS_BY_ID[it.id]?.allyType).length;
  const dmgPctTxt = Math.round((state.stats.dmgPct || 0) * 100);
  const cdrPctTxt = Math.round((state.stats.cdrPct || 0) * 100);
  if ($('statSummary')) $('statSummary').textContent = `무기 ${wCnt} · 동료 ${aCnt} · 공+${dmgPctTxt}% · 공속+${cdrPctTxt}%`;

  if ($('bagTitleText')) $('bagTitleText').textContent = `⚔️ 진형판 (👥${usedPop}/${state.maxPop} · 신화 ⚔️${mythicInfo.weapons}/${MAX_MYTHIC_WEAPONS} 🤝${mythicInfo.allies}/${MAX_MYTHIC_ALLIES})`;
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
        card.insertAdjacentHTML('beforeend', `<span class="absolute top-0.5 left-0.5 text-[8px] px-1 bg-[#7c3aed] text-white font-bold border border-black">✨진화</span>`);
      } else if (shopCanMerge) {
        card.insertAdjacentHTML('beforeend', `<span class="absolute top-0.5 left-0.5 text-[8px] px-1 bg-[#d97706] text-white font-bold border border-black">★합성</span>`);
      } else {
        const catTag = catLabels[slot.slotCat] || (idx < 3 ? '⚔️무기' : (idx < 5 ? '🪨석판' : '✨스페셜'));
        card.insertAdjacentHTML('beforeend', `<span class="absolute top-0.5 left-0.5 text-[7.5px] px-1 bg-black/75 text-[#f5b942] font-bold">${catTag}·👥${def.popCost}</span>`);
      }

      const c = document.createElement('canvas');
      c.width = 24; c.height = 24; c.className = 'px w-6 h-6 mt-2.5';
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
    const baseVal = def.sellPrice ? def.sellPrice : Math.max(2, Math.floor(baseC * (selObj.star === 1 ? 0.5 : selObj.star === 2 ? 1.1 : 2.0)));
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

function renderSynergyAndDpsDrawer() {
  $('drawerSyn').classList.toggle('hidden', state.prepTab !== 'syn');
  $('drawerDps').classList.toggle('hidden', state.prepTab !== 'dps');

  const synList = $('synergyList');
  synList.innerHTML = '';
  const entries = Object.entries(state.stats.synCounts || {}).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]);
  if (!entries.length) {
    synList.innerHTML = `<span class="text-[10px] text-[#594636]">진형판에 무기·석판·동료를 배치하면 9대 직업 시너지가 활성화됩니다.</span>`;
  } else {
    entries.forEach(([k, cnt]) => {
      const lv = state.stats.synLevels[k] || 0;
      const info = SYNERGIES[k];
      if (!info) return;
      const cls = lv >= 2 ? 'bg-amber-500 text-black font-bold' : (lv === 1 ? 'bg-emerald-700 text-white font-bold' : 'bg-[#cfbe9e] text-[#3b2f27]');
      const tipTxt = `(2) ${info.bonus[0]} | (4) ${info.bonus[1]}`;
      synList.insertAdjacentHTML('beforeend', `<span class="px-1.5 py-0.5 border border-black text-[9.5px] ${cls}" title="${tipTxt}">${info.icon}${k} ${cnt}/4</span>`);
    });
  }

  const dpsList = $('dmgMeterList');
  dpsList.innerHTML = '';
  let totalDmg = 0;
  state.waveDmgMap.forEach(v => { totalDmg += v; });
  $('dmgMeterTotal').textContent = `직전 총 ${totalDmg.toLocaleString()}`;
  const sorted = [...state.waveDmgMap.entries()].sort((a, b) => b[1] - a[1]);
  if (!sorted.length) {
    dpsList.innerHTML = `<div class="text-[#594636]">전투를 완료하면 무기·동료별 피해량 통계가 표시됩니다.</div>`;
  } else {
    sorted.forEach(([wid, dmg]) => {
      const name = ITEMS_BY_ID[wid]?.name || wid;
      const pct = totalDmg > 0 ? Math.round((dmg / totalDmg) * 100) : 0;
      dpsList.insertAdjacentHTML('beforeend', `<div class="flex justify-between"><span>${name}</span><b>${dmg.toLocaleString()} (${pct}%)</b></div>`);
    });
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
  $('waveClearTitle').textContent = `🎉 W${rep.clearedWave} 웨이브 클리어!`;
  $('waveClearBody').innerHTML = `
    <div>• 🪙 클리어 보상 골드: <b class="text-[#9c650c]">+${rep.clearGold}G</b></div>
    <div>• 💰 전투 중 줍기/보너스 골드: <b>+${rep.lootGold}G</b></div>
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
      c.width = 22; c.height = 22; c.className = `px w-6 h-6 border border-black ${TIERS[def.tier].cls}`;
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

let codexTab = 'weapons';
let codexTierFilter = 'all';

function openCodexModal() {
  const arc = state.saveData.archive;
  const pct = Math.round((arc.discovered.length / TOTAL_CODEX_ITEMS) * 100);
  $('codexRateText').textContent = `수집률 ${pct}% (${arc.discovered.length}/${TOTAL_CODEX_ITEMS})`;

  document.querySelectorAll('.codex-tab').forEach(btn => {
    btn.classList.toggle('px-btn-gold', btn.dataset.tab === codexTab);
  });

  const fBar = $('codexFilterBar');
  fBar.innerHTML = '';
  if (codexTab !== 'enemies') {
    [['all','전체'], ['common','일반'], ['rare','희귀'], ['unique','유니크'], ['legendary','전설'], ['mythic','신화']].forEach(([tk, label]) => {
      const b = document.createElement('button');
      b.className = `px-btn px-2 py-0.5 ${codexTierFilter === tk ? 'px-btn-gold' : ''}`;
      b.textContent = label;
      b.onclick = () => { codexTierFilter = tk; openCodexModal(); };
      fBar.appendChild(b);
    });
  }

  const body = $('codexBody');
  body.innerHTML = '';
  if (codexTab === 'enemies') {
    Object.entries(ENEMY_TYPES).forEach(([k, et]) => {
      const card = document.createElement('div');
      card.className = 'p-2 border-2 border-[#594636] bg-[#f5ecda] flex items-center gap-2';
      const c = document.createElement('canvas');
      c.width = 28; c.height = 28; c.className = 'px w-8 h-8 bg-[#181310] border border-black shrink-0';
      drawSpriteFit(c, SpriteEngine.getCharSprite(et.frames[0]));
      card.appendChild(c);
      card.insertAdjacentHTML('beforeend', `<div class="min-w-0"><div class="text-xs font-bold">${et.name}</div><div class="text-[9.5px] text-[#594636]">기본 HP ${et.hp} · 공 ${et.dmg} · 골드 ${et.gold}G</div></div>`);
      body.appendChild(card);
    });
  } else {
    const srcList = codexTab === 'weapons' ? WEAPONS_LIST : RELICS_LIST;
    srcList.filter(it => codexTierFilter === 'all' || it.tier === codexTierFilter).forEach(def => {
      const found = arc.discovered.includes(def.id);
      const card = document.createElement('div');
      card.className = `p-2 border-2 ${found ? TIERS[def.tier].cls : 'bg-[#cfbe9e] border-[#78716c] opacity-65'} flex items-center gap-2`;
      const c = document.createElement('canvas');
      c.width = 26; c.height = 26; c.className = 'px w-7 h-7 border border-black bg-black/10 shrink-0';
      drawSpriteFit(c, SpriteEngine.getItemSprite(def.id));
      card.appendChild(c);
      card.insertAdjacentHTML('beforeend', `<div class="min-w-0 flex-1"><div class="text-[10.5px] font-bold ellipsis">${found ? def.name : '??? (미발견)'}</div><div class="text-[9px] text-[#3b2f27] leading-tight">${found ? def.desc : '상점이나 진화 조합을 통해 해금하세요.'}</div></div>`);
      body.appendChild(card);
    });
  }

  $('codexModal').classList.remove('hidden');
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
  $('closeCodexBtn').onclick = () => $('codexModal').classList.add('hidden');
  document.querySelectorAll('.codex-tab').forEach(b => {
    b.onclick = () => { codexTab = b.dataset.tab; codexTierFilter = 'all'; openCodexModal(); };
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
    navigator.clipboard?.writeText(txt);
    showToast('📋 결과가 클립보드에 복사되었습니다!');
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
};

bindBagShopHooks({ showToast, triggerGoldFlash, sfx, renderPrepScreen, renderBuffLinesSvg });
bindCombatHooks({ setPhase, showToast, sfx, endGame });

loadSaveData();
initEvents();
setPhase('TITLE');