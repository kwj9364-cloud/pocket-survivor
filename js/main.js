import {
  GRID_N, MAX_WAVES, START_GOLD, TEMP_SLOTS, MAX_MYTHICS_PER_RUN,
  TIERS, SYNERGIES, CHARACTERS, WEAPONS_LIST, RELICS_LIST, ITEMS_BY_ID,
  TOTAL_CODEX_ITEMS, RECIPES, ENEMY_TYPES, evaluateRecipeMatch, findRecipeMaterials
} from './data.js';
import { SpriteEngine, drawSpriteFit } from './sprites.js';
import {
  state, bindBagShopHooks, clamp, getEquippedWeapons, getOwnedMythicCount,
  getActiveTempSlotCount, grantItemToBagOrTemp, getAllOwnedEntries, craftRecipeFromModal,
  makeItem, loadSaveData, persistSave, savePrepCheckpoint,
  getItemOccupiedCells, getCellOccupant, canPlaceItem, findPlacementInBag,
  isCellUnlockable, getRelicInfluencedCoords, recalcStats, getShopSlotCount,
  rollShop, buyShopItem, cancelActiveDrag, rotateSelectedItem,
  startDragSession, renderDragGhost, updateDragPreview, finishDragSession,
  handleGridCellClick, handleTempSlotClick
} from './bag-shop.js';
import {
  INT_W, INT_H, keys, joy, resetJoy, bindCombatHooks,
  resizeBattleCanvas, stopBattleLoop, startWaveBattle
} from './combat.js';

const $ = id => document.getElementById(id);

let audioCtx = null, muted = false, lastSfx = 0, activeOsc = 0;
function playTone(freq, dur = 0.06, type = 'triangle', vol = 0.03, slide = 0, force = false) {
  if (muted) return;
  const now = performance.now();
  if (!force && (now - lastSfx < 45 || activeOsc >= 6)) return;
  lastSfx = now;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime;
    o.type = type;
    const f = freq * (force ? 1 : (0.94 + Math.random() * 0.12));
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(audioCtx.destination);
    activeOsc++;
    o.onended = () => { activeOsc = Math.max(0, activeOsc - 1); };
    o.start(t); o.stop(t + dur);
  } catch (_) {}
}
const sfx = {
  hit:    () => playTone(230, 0.04, 'triangle', 0.025, -60),
  shoot:  () => playTone(490, 0.045, 'square', 0.014, -140),
  slash:  () => playTone(295, 0.055, 'sawtooth', 0.018, -100),
  coin:   () => playTone(920, 0.05, 'sine', 0.025, 240),
  buy:    () => { playTone(520, 0.05, 'triangle', 0.035, 0, true); setTimeout(() => playTone(780, 0.06, 'triangle', 0.035, 0, true), 48); },
  merge:  () => [523, 659, 1046].forEach((f, i) => setTimeout(() => playTone(f, 0.08, 'triangle', 0.04, 0, true), i * 55)),
  evolve: () => [440, 554, 659, 880, 1108].forEach((f, i) => setTimeout(() => playTone(f, 0.1, 'triangle', 0.045, 0, true), i * 55)),
  hurt:   () => playTone(135, 0.12, 'sawtooth', 0.045, -55, true),
  rush:   () => { playTone(165, 0.12, 'sawtooth', 0.04, 40, true); setTimeout(() => playTone(220, 0.14, 'sawtooth', 0.04, 40, true), 110); },
  boss:   () => { playTone(110, 0.2, 'sawtooth', 0.05, -20, true); setTimeout(() => playTone(82, 0.25, 'sawtooth', 0.05, -18, true), 180); }
};

let toastTimer = null;
function showToast(msg, ms = 1900) {
  const el = $('globalToast'); el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
}
function triggerGoldFlash(msg) {
  const fl = $('goldFlashOverlay');
  fl.classList.remove('hidden', 'px-flash'); void fl.offsetWidth; fl.classList.add('px-flash');
  setTimeout(() => fl.classList.add('hidden'), 420);
  if (msg) showToast(msg, 2100);
}

function setPhase(nextPhase) {
  cancelActiveDrag();
  state.phase = nextPhase;
  $('screenTitle').classList.toggle('hidden', state.phase !== 'TITLE');
  $('screenBattle').classList.toggle('hidden', state.phase !== 'BATTLE');
  $('screenPrep').classList.toggle('hidden', state.phase !== 'PREP');
  if (state.phase !== 'BATTLE') stopBattleLoop();
  if (state.phase === 'TITLE') renderTitleScreen();
  else if (state.phase === 'PREP') renderPrepScreen();
}

function endGame(victory) {
  stopBattleLoop();
  setPhase('END');
  state.saveData.archive.bestWave = Math.max(state.saveData.archive.bestWave, state.wave);
  if (!victory) state.saveData.checkpoint = null;
  persistSave();

  let mvpName = '없음', mvpDmg = 0;
  for (const [wid, d] of state.totalRunDmgMap.entries()) {
    if (d > mvpDmg && ITEMS_BY_ID[wid]) { mvpDmg = d; mvpName = ITEMS_BY_ID[wid].name; }
  }
  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  $('endBadge').textContent = victory ? 'VICTORY!' : 'GAME OVER';
  $('endBadge').className = `text-xs font-bold ${victory ? 'text-emerald-700' : 'text-rose-700'}`;
  $('endTitle').textContent = victory ? '🏆 20웨이브 정복!' : '💀 모험 종료';
  $('endStats').innerHTML = `
    <div>• 캐릭터: <b>${ch.name}</b></div>
    <div>• 도달: <b>${state.wave}/${MAX_WAVES}W</b> (최고 ${state.saveData.archive.bestWave}W)</div>
    <div>• 처치: <b>${state.kills}마리</b> (누적 ${state.saveData.archive.totalKills})</div>
    <div>• MVP: <b>${mvpName}</b> (${mvpDmg.toLocaleString()})</div>
    <div>• 도감: <b>${state.saveData.archive.discovered.length}/${TOTAL_CODEX_ITEMS}종</b></div>
  `;
  $('endOverlay').classList.remove('hidden');
}

function renderTitleScreen() {
  $('titleArchiveText').textContent = `최고 ${state.saveData.archive.bestWave}W · 처치 ${state.saveData.archive.totalKills} · 클리어 ${state.saveData.archive.clears}회 · 도감 ${state.saveData.archive.discovered.length}/${TOTAL_CODEX_ITEMS}`;
  $('continueRunBtn').classList.toggle('hidden', !state.saveData.checkpoint);
  if (state.saveData.checkpoint) $('continueRunBtn').textContent = `▶ 이어하기 (W${state.saveData.checkpoint.wave})`;
  const grid = $('charSelectGrid'); grid.innerHTML = '';
  CHARACTERS.forEach(ch => {
    const active = ch.id === state.selectedCharId;
    const card = document.createElement('div');
    card.className = `border-2 p-2.5 cursor-pointer flex flex-col items-center text-center gap-1 ${active ? 'bg-[#fef3c7] border-[#d97706]' : 'bg-[#f5ecda] border-[#594636]'}`;
    const c = document.createElement('canvas'); c.width = 48; c.height = 48; c.className = 'px w-12 h-12';
    drawSpriteFit(c, SpriteEngine.getCharSprite(ch.spriteKey));
    card.appendChild(c);
    card.insertAdjacentHTML('beforeend', `<div class="text-xs font-bold text-[#1a1412]">${ch.name}</div><div class="text-[10px] font-bold text-[#9c650c]">${ch.sub}</div><div class="text-[10px] text-[#594636]">${ch.desc}</div>`);
    card.onclick = () => { state.selectedCharId = ch.id; renderTitleScreen(); };
    grid.appendChild(card);
  });
}

function setPrepTab(tab) {
  state.prepTab = tab === 'dps' ? 'dps' : 'syn';
  document.querySelectorAll('.ptab-btn').forEach(b => b.classList.toggle('px-btn-gold', b.dataset.ptab === state.prepTab));
  $('drawerSyn').classList.toggle('hidden', state.prepTab !== 'syn');
  $('drawerDps').classList.toggle('hidden', state.prepTab !== 'dps');
}

function getSelectedItemObj() {
  if (!state.selection) return null;
  if (state.selection.kind === 'bag') return state.bagItems.find(x => x.uid === state.selection.uid) || null;
  if (state.selection.kind === 'temp') return state.temp[state.selection.idx] || null;
  if (state.selection.kind === 'shop') {
    const s = state.shop[state.selection.idx];
    return s && !s.sold ? { id:s.id, star:1, isShop:true, cost:s.cost } : null;
  }
  return null;
}

function openWaveClearModal() {
  state.pendingWaveClearModal = false;
  const rep = state.lastWaveReport;
  if (!rep) return;
  sfx.evolve();
  $('waveClearTitle').textContent = `🎉 W${rep.clearedWave} 웨이브 클리어!`;
  $('waveClearBody').innerHTML = `
    <div>• 🪙 클리어 보상 골드: <b class="text-[#9c650c]">+${rep.clearGold}G</b></div>
    <div>• 💰 전투 중 줍기 골드: <b>+${rep.lootGold}G</b></div>
    <div>• ❤️ 체력 회복량: <b class="text-emerald-800">+${rep.healTotal} HP</b></div>
    <div>• 💀 처치 수: <b>${rep.kills}마리</b> (최다 처치: ${rep.topKillName} ${rep.topKillVal}킬)</div>
    <div>• 🔓 가방 확장 포인트: <b class="text-emerald-800">+1칸 개방 가능!</b></div>
    <div class="pt-1 border-t border-[#a89476] font-bold text-[#7a4b1e]">👉 다음 웨이브(W${rep.clearedWave + 1}): ${rep.nextIsBoss ? '⚠️ 보스 출현 구간!' : '일반 투기장'}</div>
  `;
  $('waveClearModal').classList.remove('hidden');
}

function openMilestoneModal() {
  state.pendingMilestone = false;
  $('milestoneTitle').textContent = `🎁 W${state.wave - 1} 돌파 보너스 선택`;
  const box = $('milestoneChoices');
  box.innerHTML = '';
  const commonPool = WEAPONS_LIST.filter(w => w.tier === 'common');
  const rndEquip = commonPool[Math.floor(Math.random() * commonPool.length)] || WEAPONS_LIST[0];

  const options = [
    {
      title: '⚔️ 영구 공격력 +10%',
      desc: '이번 모험 동안 모든 무기 피해량이 10% 증가합니다.',
      apply: () => { state.permDmgBonus += 0.10; recalcStats(true); showToast('⚔️ 영구 공격력 +10% 적용!'); }
    },
    {
      title: '🪙 보너스 골드 +8G',
      desc: '즉시 상점에서 장비를 구매할 수 있는 8G를 획득합니다.',
      apply: () => { state.gold += 8; sfx.coin(); showToast('🪙 보너스 +8G 획득!'); }
    },
    {
      title: `📦 무작위 장비 [${rndEquip.name}]`,
      desc: `${rndEquip.desc}`,
      apply: () => {
        if (grantItemToBagOrTemp(rndEquip.id, 1)) { sfx.buy(); recalcStats(true); showToast(`📦 [${rndEquip.name}] 획득!`); }
        else { state.gold += 6; showToast('공간이 부족해 대신 +6G로 전환되었습니다.'); }
      }
    }
  ];

  options.forEach(opt => {
    const btn = document.createElement('button');
    btn.className = 'px-btn p-2.5 text-left space-y-0.5 w-full';
    btn.innerHTML = `<div class="text-xs font-bold text-[#1a1412]">${opt.title}</div><div class="text-[10px] text-[#594636]">${opt.desc}</div>`;
    btn.onclick = () => {
      opt.apply();
      $('milestoneModal').classList.add('hidden');
      savePrepCheckpoint();
      renderPrepScreen();
    };
    box.appendChild(btn);
  });
  $('milestoneModal').classList.remove('hidden');
}

function renderPrepScreen() {
  $('prepWaveBadge').textContent = `W${state.wave} 정비`;
  $('prepHpBadge').textContent = `❤️${Math.round(state.player.hp)}/${state.player.maxHp}`;
  $('prepGold').textContent = state.gold;

  const unlockBadge = $('prepUnlockBadge');
  if (state.unlockPoints > 0) {
    unlockBadge.classList.remove('hidden');
    unlockBadge.textContent = `🔓+${state.unlockPoints}칸`;
  } else unlockBadge.classList.add('hidden');

  const unlockedCount = state.unlocked.flat().filter(Boolean).length;
  $('bagTitleText').textContent = `🎒 6×6 가방 (${unlockedCount}/36칸 · 신화 ${getOwnedMythicCount()}/${MAX_MYTHICS_PER_RUN})`;
  $('statSummary').textContent = `무기 ${getEquippedWeapons().length} · 공+${Math.round(state.stats.dmgPct*100)}% · 공속+${Math.round(state.stats.cdrPct*100)}%`;

  const synEl = $('synergyList'); synEl.innerHTML = '';
  const sortedSyns = Object.entries(SYNERGIES).sort((a, b) => (state.stats.synCounts[b[0]] || 0) - (state.stats.synCounts[a[0]] || 0));
  const visibleSyns = state.wave <= 4 ? sortedSyns.slice(0, 4) : sortedSyns;
  visibleSyns.forEach(([k, v]) => {
    const cnt = state.stats.synCounts[k] || 0, lvl = state.stats.synLevels[k] || 0;
    const chip = document.createElement('button');
    chip.className = `px-1.5 py-0.5 border text-[9.5px] font-bold ${
      lvl === 2 ? 'bg-[#d97706] text-white border-black'
      : lvl === 1 ? 'bg-[#2a211c] text-[#f5b942] border-black'
      : cnt > 0 ? 'bg-[#f5ecda] text-[#1a1412] border-[#594636]'
      : 'bg-[#cfbe9e] text-[#594636] border-[#8a7259]'
    }`;
    chip.textContent = `${v.icon}${k} ${cnt}/${lvl>=1?4:2}`;
    chip.onclick = () => {
      $('inspectorBox').innerHTML = `<div class="w-full text-[10px] leading-snug"><div class="font-bold text-[#1a1412]">${v.icon} ${k} 시너지 (${cnt}종 · ${lvl===2?'MAX':lvl===1?'1단계':'미발동'})</div><div class="text-[#594636]">(2): ${v.bonus[0]}</div><div class="text-[#7a4b1e]">(4): ${v.bonus[1]}</div></div>`;
    };
    synEl.appendChild(chip);
  });

  const dList = $('dmgMeterList'); dList.innerHTML = '';
  const allEntries = [...state.waveDmgMap.entries()].sort((a, b) => b[1] - a[1]);
  const totalD = allEntries.reduce((acc, e) => acc + e[1], 0);
  $('dmgMeterTotal').textContent = `전체 총 ${totalD.toLocaleString()}`;
  if (state.lastWaveReport) {
    const rep = state.lastWaveReport;
    const repLine = document.createElement('div');
    repLine.className = 'text-[9.5px] font-bold text-[#7a4b1e] bg-[#f5ecda] px-1.5 py-0.5 border border-[#cbb896]';
    repLine.textContent = `W${rep.clearedWave} 결산: +${rep.clearGold + rep.lootGold}G · 피격 ${rep.damageTaken} · 최다처치 ${rep.topKillName}(${rep.topKillVal})`;
    dList.appendChild(repLine);
  }
  const top4 = allEntries.slice(0, 4);
  if (!top4.length) {
    dList.insertAdjacentHTML('beforeend', `<div class="text-[10px] text-[#594636]">전투 후 무기별 딜량이 표시됩니다.</div>`);
  } else {
    const maxD = top4[0][1] || 1;
    top4.forEach(([wid, val]) => {
      const def = ITEMS_BY_ID[wid];
      const row = document.createElement('div'); row.className = 'flex items-center gap-1.5';
      row.innerHTML = `<span class="w-24 font-bold ellipsis">${def ? def.name : wid}</span><div class="flex-1 h-2 bg-[#cbb896] border border-[#594636]"><div class="h-full bg-[#d97706]" style="width:${Math.round(val/maxD*100)}%"></div></div><span class="w-12 text-right font-bold shrink-0">${val.toLocaleString()}</span>`;
      dList.appendChild(row);
    });
  }

  const selObj = getSelectedItemObj();
  const dirSet = new Set(), isAmpRelic = selObj && ITEMS_BY_ID[selObj.id]?.dirBuff?.ampRelic;
  if (state.selection && state.selection.kind === 'bag' && selObj && ITEMS_BY_ID[selObj.id]?.type === 'relic') {
    getRelicInfluencedCoords(selObj).forEach(([nr, nc]) => dirSet.add(`${nr},${nc}`));
  }

  const bg = $('backpackGrid'); bg.innerHTML = '';
  for (let r = 0; r < GRID_N; r++) {
    for (let c = 0; c < GRID_N; c++) {
      const cell = document.createElement('div');
      const isOpen = state.unlocked[r][c], canOpen = isCellUnlockable(r, c);
      cell.className = `grid-cell ${!isOpen ? (canOpen ? 'unlockable' : 'locked') : ''}`;
      if (isOpen && dirSet.has(`${r},${c}`)) cell.classList.add(isAmpRelic ? 'dir-amp' : 'dir-buff');
      if (!isOpen && canOpen) cell.innerHTML = `<span class="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-[#d9f99d]">+</span>`;
      else if (!isOpen) cell.innerHTML = `<span class="absolute inset-0 flex items-center justify-center text-[9px] text-[#594636]">🔒</span>`;

      const occ = isOpen ? getCellOccupant(r, c) : null;
      if (occ) {
        cell.onpointerdown = e => {
          if (e.button && e.button !== 0) return;
          startDragSession(e, 'bag', { uid: occ.uid, item: occ });
        };
      } else {
        cell.onclick = () => handleGridCellClick(r, c);
      }
      bg.appendChild(cell);
    }
  }

  const layer = $('bagItemsLayer'); layer.innerHTML = '';
  const stepPct = 100 / GRID_N;
  const mythicCnt = getOwnedMythicCount();
  const ownedEntries = getAllOwnedEntries();

  state.bagItems.forEach(it => {
    const def = ITEMS_BY_ID[it.id]; if (!def) return;
    const cells = getItemOccupiedCells(it);
    const minR = Math.min(...cells.map(p => p[0])), maxR = Math.max(...cells.map(p => p[0]));
    const minC = Math.min(...cells.map(p => p[1])), maxC = Math.max(...cells.map(p => p[1]));

    const isSelf = state.selection && state.selection.kind === 'bag' && state.selection.uid === it.uid;
    let isMerge = false, isEvo = false;
    if (selObj && !isSelf) {
      if (evaluateRecipeMatch(selObj, it, mythicCnt, ownedEntries)) isEvo = true;
      else if (selObj.id === it.id && selObj.star === it.star && it.star < 3) isMerge = true;
    }

    const hasBagPairEvo = !selObj && state.bagItems.some(other => other.uid !== it.uid && evaluateRecipeMatch(it, other, mythicCnt, ownedEntries));
    const hasBagPairMerge = !selObj && it.star < 3 && state.bagItems.some(other => other.uid !== it.uid && other.id === it.id && other.star === it.star);

    cells.forEach(([cr, cc]) => {
      const tile = document.createElement('div');
      tile.className = `item-tile ${TIERS[def.tier].cls} ${it.star===2?'star-2-glow':it.star===3?'star-3-glow':''} ${isSelf?'item-selected':isEvo?'item-evolve':isMerge?'item-merge':''}`;
      tile.style.left = `calc(${cc * stepPct}% + 1px)`;
      tile.style.top = `calc(${cr * stepPct}% + 1px)`;
      tile.style.width = `calc(${stepPct}% - 2px)`;
      tile.style.height = `calc(${stepPct}% - 2px)`;
      layer.appendChild(tile);
    });

    const wrap = document.createElement('div');
    wrap.className = 'absolute pointer-events-none flex items-center justify-center z-20 p-1';
    wrap.style.left = `${minC * stepPct}%`; wrap.style.top = `${minR * stepPct}%`;
    wrap.style.width = `${(maxC - minC + 1) * stepPct}%`; wrap.style.height = `${(maxR - minR + 1) * stepPct}%`;

    const rawSpr = SpriteEngine.getItemSprite(it.id);
    const rotSpr = SpriteEngine.getRotatedSprite(rawSpr, it.rot || 0);
    const sprCanvas = document.createElement('canvas'); sprCanvas.className = 'px';
    sprCanvas.width = rotSpr.width; sprCanvas.height = rotSpr.height;
    if (def.shape === '1x1') {
      sprCanvas.style.width = '76%'; sprCanvas.style.height = '76%';
    } else {
      sprCanvas.style.width = '88%'; sprCanvas.style.height = '88%';
    }
    sprCanvas.style.objectFit = 'contain';
    const g = sprCanvas.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(rotSpr, 0, 0);
    wrap.appendChild(sprCanvas);

    const st = document.createElement('span');
    st.className = 'absolute top-0.5 left-1 text-[8px] font-bold text-[#b45309] bg-[#f5ecda]/85 px-0.5';
    st.textContent = `${'★'.repeat(it.star)}${it.evoTier === 2 ? '🔥' : (it.evoTier === 1 ? '✨' : '')}`; wrap.appendChild(st);

    if (def.type === 'relic') {
      const db = document.createElement('span');
      db.className = 'absolute bottom-0.5 right-1 text-[8.5px] font-bold text-cyan-900 bg-cyan-200 px-0.5';
      db.textContent = def.dirSym; wrap.appendChild(db);
    }
    if (isEvo || hasBagPairEvo) {
      const eb = document.createElement('span');
      eb.className = 'absolute -top-1 right-0 text-[8px] font-bold bg-[#7c3aed] text-white px-1 blink-badge';
      eb.textContent = '✨진화'; wrap.appendChild(eb);
    } else if (isMerge || hasBagPairMerge) {
      const mb = document.createElement('span');
      mb.className = 'absolute -top-1 right-0 text-[8px] font-bold bg-[#d97706] text-white px-1 blink-badge';
      mb.textContent = '★합성'; wrap.appendChild(mb);
    }
    layer.appendChild(wrap);
  });

  const activeTemp = getActiveTempSlotCount();
  $('tempHeaderLabel').textContent = `📦대기(${activeTemp})`;
  const tg = $('tempGrid'); tg.innerHTML = '';
  for (let i = 0; i < TEMP_SLOTS; i++) {
    const isLockedTemp = i >= activeTemp;
    const tIt = state.temp[i], def = tIt ? ITEMS_BY_ID[tIt.id] : null;
    const slot = document.createElement('div');
    const isSel = state.selection && state.selection.kind === 'temp' && state.selection.idx === i;
    slot.className = `temp-slot ${isLockedTemp ? 'locked-temp' : (tIt && def ? TIERS[def.tier].cls : '')} ${isSel ? 'selected' : ''}`;
    if (isLockedTemp) {
      slot.innerHTML = `<span class="text-[9px] text-[#594636]">🔒</span>`;
      slot.onclick = () => handleTempSlotClick(i);
    } else if (tIt && def) {
      const c = document.createElement('canvas'); c.width = 28; c.height = 28; c.className = 'px w-7 h-7';
      drawSpriteFit(c, SpriteEngine.getItemSprite(tIt.id)); slot.appendChild(c);
      const sh = document.createElement('span'); sh.className = 'absolute bottom-0 right-0 text-[7px] font-bold text-[#1a1412] bg-[#f5ecda]/85 px-0.5';
      sh.textContent = `${def.shape}${tIt.star > 1 ? '★' + tIt.star : ''}`; slot.appendChild(sh);
      slot.onpointerdown = e => {
        if (e.button && e.button !== 0) return;
        startDragSession(e, 'temp', { idx: i, item: tIt });
      };
    } else {
      slot.onclick = () => handleTempSlotClick(i);
    }
    tg.appendChild(slot);
  }

  const rotBtn = $('rotateBtn'), sellBtn = $('sellSelectedBtn');
  const canRot = (state.drag && state.drag.active) || (state.selection && (state.selection.kind === 'bag' || state.selection.kind === 'temp') && selObj && ITEMS_BY_ID[selObj.id]?.shape !== '1x1');
  rotBtn.disabled = !canRot;

  if (selObj && !selObj.isShop && ITEMS_BY_ID[selObj.id]) {
    const def = ITEMS_BY_ID[selObj.id];
    const baseC = def.type === 'weapon' ? TIERS[def.tier].wCost : TIERS[def.tier].rCost;
    const val = Math.max(2, Math.floor(baseC * (selObj.star === 1 ? 0.5 : selObj.star === 2 ? 1.1 : 2.0)));
    sellBtn.disabled = false; sellBtn.textContent = `💰판매 +${val}G`;
    sellBtn.onclick = () => {
      state.gold += val;
      if (state.selection.kind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== state.selection.uid);
      else if (state.selection.kind === 'temp') state.temp[state.selection.idx] = null;
      state.selection = null; sfx.coin(); recalcStats(true); savePrepCheckpoint(); renderPrepScreen();
    };
    renderInspector(selObj);
  } else {
    sellBtn.disabled = true; sellBtn.textContent = '💰판매'; sellBtn.onclick = null;
    if (selObj && selObj.isShop) renderInspector(selObj);
  }

  const slotCnt = getShopSlotCount();
  const sg = $('shopGrid');
  sg.className = `grid ${slotCnt === 3 ? 'grid-cols-3' : 'grid-cols-4'} gap-1.5`;
  $('shopHeaderRule').textContent = `🛒 상점 (${slotCnt}칸) · 신화는 진화 전용(최대 2개)`;
  $('pityBadge').textContent = `천장 ${state.shopPity}/4`;
  sg.innerHTML = '';

  state.shop.slice(0, slotCnt).forEach((s, idx) => {
    const def = ITEMS_BY_ID[s.id]; if (!def) return;
    const tm = TIERS[def.tier], affordable = state.gold >= s.cost;
    const isShopSel = state.selection && state.selection.kind === 'shop' && state.selection.idx === idx;
    const allOwned = [...state.bagItems, ...state.temp.filter(Boolean)];
    const hasPartner = allOwned.some(b => evaluateRecipeMatch({ id: s.id, star: 1 }, b, mythicCnt, ownedEntries));
    const hasSame = allOwned.some(b => b.id === s.id && b.star === 1);

    const card = document.createElement('div');
    card.className = `relative border-2 p-1 flex flex-col items-center gap-0.5 text-center cursor-pointer ${
      s.sold ? 'opacity-30 pointer-events-none bg-stone-400 border-stone-600'
      : isShopSel ? 'bg-[#fef3c7] border-[#2563eb] ring-2 ring-[#2563eb]'
      : !affordable ? 'opacity-65 bg-[#cbb896] border-[#594636]'
      : s.locked ? 'bg-sky-100 border-sky-600' : `bg-[#f5ecda] ${tm.cls}`
    }`;
    const lb = document.createElement('button');
    lb.className = 'absolute top-0.5 right-0.5 text-[9.5px]'; lb.textContent = s.locked ? '🔒' : '🔓';
    lb.onpointerdown = e => e.stopPropagation();
    lb.onclick = e => { e.stopPropagation(); s.locked = !s.locked; renderPrepScreen(); };
    card.appendChild(lb);

    if (!s.sold && (hasPartner || hasSame)) {
      const fb = document.createElement('span');
      fb.className = `absolute top-0.5 left-0.5 text-[8px] font-bold px-0.5 text-white ${hasPartner ? 'bg-purple-700' : 'bg-amber-600'}`;
      fb.textContent = hasPartner ? '🔥진화' : '★합성';
      card.appendChild(fb);
    }

    const c = document.createElement('canvas'); c.width = 32; c.height = 32; c.className = 'px w-8 h-8 mt-1';
    drawSpriteFit(c, SpriteEngine.getItemSprite(s.id)); card.appendChild(c);

    const nm = document.createElement('div'); nm.className = 'text-[9.5px] font-bold text-[#1a1412] w-full ellipsis';
    nm.textContent = def.name; card.appendChild(nm);

    const tag = document.createElement('div'); tag.className = 'text-[8.5px] text-[#594636] ellipsis';
    tag.textContent = def.type === 'weapon' ? `${def.shape}·${def.cls}` : `${def.shape} 석판 ${def.dirSym}`; card.appendChild(tag);

    const bb = document.createElement('button');
    bb.className = `px-btn ${affordable ? 'px-btn-gold' : ''} w-full py-0.5 text-[9.5px] mt-0.5`;
    bb.textContent = s.sold ? '품절' : `🪙${s.cost}G`;
    bb.onpointerdown = e => e.stopPropagation();
    bb.onclick = e => { e.stopPropagation(); buyShopItem(idx); }; card.appendChild(bb);

    if (!s.sold) {
      card.onpointerdown = e => {
        if (e.button && e.button !== 0) return;
        startDragSession(e, 'shop', { idx, item: { id: s.id, star: 1, rot: 0 } });
      };
    }
    sg.appendChild(card);
  });

  const rerollBtn = $('rerollBtn');
  if (state.wave < 4 && state.freeRerolls <= 0) {
    rerollBtn.disabled = true;
    rerollBtn.textContent = '🔒리롤(W4)';
  } else {
    rerollBtn.disabled = false;
    rerollBtn.textContent = state.freeRerolls > 0 ? `🎲무료(${state.freeRerolls})` : `🎲리롤 ${state.rerollCost}G`;
  }
  $('nextWaveBtn').textContent = `⚔️W${state.wave} 출격`;

  if (state.pendingWaveClearModal) openWaveClearModal();
  else if (state.pendingMilestone) openMilestoneModal();
}

function renderInspector(it) {
  const box = $('inspectorBox'); if (!it || !ITEMS_BY_ID[it.id]) return;
  const def = ITEMS_BY_ID[it.id], tm = TIERS[def.tier];
  box.innerHTML = '';
  const iw = document.createElement('div');
  iw.className = `w-10 h-10 border-2 ${tm.cls} flex items-center justify-center shrink-0 bg-[#f5ecda]`;
  const c = document.createElement('canvas'); c.width = 32; c.height = 32; c.className = 'px w-9 h-9';
  drawSpriteFit(c, SpriteEngine.getItemSprite(it.id)); iw.appendChild(c);

  const info = document.createElement('div'); info.className = 'flex-1 min-w-0';
  let statLine = '';
  if (def.type === 'weapon') {
    const sb = it.uid ? state.stats.slotBuffs.get(it.uid) : null;
    const mult = it.star === 1 ? 1.0 : (it.star === 2 ? 1.65 : 2.40);
    const evoMult = it.evoTier === 2 ? 1.30 : (it.evoTier === 1 ? 1.15 : 1.0);
    const baseD = Math.round(def.dmg * mult * evoMult);
    const evoTag = it.evoTier === 2 ? ' <span class="text-rose-700">[🔥대각성+30%/치명+10%]</span>' : (it.evoTier === 1 ? ' <span class="text-purple-700">[✨각성+15%]</span>' : '');
    const buffTxt = sb && (sb.dmgPct || sb.cdrPct || sb.crit || sb.bonusProj)
      ? ` <span class="text-cyan-800">(+${Math.round(sb.dmgPct*100)}%공/+${Math.round(sb.cdrPct*100)}%속)</span>` : '';
    statLine = `[${def.shape}] 공 ${baseD} · 쿨 ${def.cd}s · ${def.cls}${def.elem ? '/' + def.elem : ''}${evoTag}${buffTxt}`;
  } else {
    const rm = it.star === 1 ? '1.0x' : (it.star === 2 ? '1.65x' : '2.4x');
    statLine = `[${def.shape}] 석판 ${def.dirSym} · ★배율 ${rm}`;
  }
  info.innerHTML = `
    <div class="flex items-center gap-1">
      <span class="text-[10.5px] font-bold ellipsis">${def.name} ${it.star ? '★'.repeat(it.star) : ''}</span>
      <span class="text-[8.5px] font-bold px-1 shrink-0 ${tm.badge}">${tm.name}</span>
    </div>
    <div class="text-[9px] font-bold text-[#7a4b1e] ellipsis">${statLine}</div>
    <div class="text-[9.5px] text-[#3b2f27] ellipsis">${def.desc}</div>
  `;
  box.appendChild(iw); box.appendChild(info);
}

function renderRecipeModal() {
  const body = $('recipeBody'); body.innerHTML = '';
  const disc = new Set(state.saveData.archive.discovered);
  const ownedEntries = getAllOwnedEntries();
  const ownedIds = new Set(ownedEntries.map(e => e.item.id));
  const mythicCnt = getOwnedMythicCount();

  RECIPES.forEach((rec, recIdx) => {
    const dR = ITEMS_BY_ID[rec.res];
    if (!dR) return;
    const matDefs = rec.mats.map(id => ITEMS_BY_ID[id]).filter(Boolean);
    if (matDefs.length !== rec.mats.length) return;

    const match = findRecipeMaterials(rec, ownedEntries, mythicCnt);
    const ready = Boolean(match);
    const knownRes = disc.has(rec.res);
    const hasAnyMat = rec.mats.some(id => ownedIds.has(id));
    const revealed = knownRes || hasAnyMat;
    const is3Mat = rec.mats.length >= 3;

    const row = document.createElement('div');
    row.className = `border-2 p-1.5 flex flex-col gap-1.5 ${ready ? 'bg-purple-100 border-purple-700' : 'bg-[#f5ecda] border-[#594636]'}`;

    const topLine = document.createElement('div');
    topLine.className = 'flex items-center justify-between gap-1';

    const mkBox = (def, ok, hidden) => {
      const w = document.createElement('div'); w.className = 'flex flex-col items-center w-14 sm:w-16 text-center shrink-0';
      const c = document.createElement('canvas'); c.width = 24; c.height = 24;
      c.className = `px w-6 h-6 border-2 ${ok ? 'border-emerald-600 bg-emerald-100' : 'border-[#594636] bg-[#e7dbc3]'}`;
      if (!hidden) drawSpriteFit(c, SpriteEngine.getItemSprite(def.id));
      w.appendChild(c);
      const l = document.createElement('div'); l.className = 'text-[8.5px] font-bold w-full ellipsis mt-0.5';
      l.textContent = hidden ? '???' : ((ok ? '✓' : '') + def.name);
      w.appendChild(l);
      return w;
    };

    const matsWrap = document.createElement('div');
    matsWrap.className = 'flex items-center gap-0.5';
    matDefs.forEach((mDef, idx) => {
      if (idx > 0) matsWrap.insertAdjacentHTML('beforeend', '<span class="text-[10px] font-bold">+</span>');
      matsWrap.appendChild(mkBox(mDef, ownedIds.has(mDef.id), !revealed));
    });
    topLine.appendChild(matsWrap);
    topLine.insertAdjacentHTML('beforeend', `<span class="text-[8.5px] font-bold ${is3Mat ? 'text-rose-700' : 'text-purple-700'} text-center shrink-0">→<br>${is3Mat ? '🔥+30%' : '✨+15%'}</span>`);
    topLine.appendChild(mkBox(dR, false, !knownRes && !ready));
    row.appendChild(topLine);

    if (ready) {
      const craftBtn = document.createElement('button');
      craftBtn.className = 'px-btn px-btn-purple w-full py-1 text-[10px]';
      craftBtn.textContent = `✨ 즉시 진화 → ${dR.name} ★${match.inheritedStar} (${is3Mat ? '대각성' : '각성'})`;
      craftBtn.onclick = () => {
        if (craftRecipeFromModal(recIdx)) renderRecipeModal();
      };
      row.appendChild(craftBtn);
    }
    body.appendChild(row);
  });
}

let currentCodexTab = 'weapons', codexTierFilter = 'all';
function renderCodexTab(tab) {
  currentCodexTab = tab;
  document.querySelectorAll('.codex-tab').forEach(b => b.classList.toggle('px-btn-gold', b.dataset.tab === tab));
  const disc = state.saveData.archive.discovered;
  const usedCounts = state.saveData.archive.usedCounts || {};
  $('codexRateText').textContent = `수집률: ${disc.length}/${TOTAL_CODEX_ITEMS} (${Math.round(disc.length / TOTAL_CODEX_ITEMS * 100)}%)`;

  const fb = $('codexFilterBar'); fb.innerHTML = '';
  if (tab === 'weapons' || tab === 'relics') {
    fb.classList.remove('hidden');
    [['all','전체'],['common','일반'],['rare','희귀'],['unique','유니크'],['legendary','전설'],['mythic','신화']].forEach(([k, lbl]) => {
      const b = document.createElement('button');
      b.className = `px-2 py-0.5 font-bold border ${codexTierFilter === k ? 'bg-[#2a211c] text-[#f5b942] border-black' : 'bg-[#f5ecda] text-[#594636] border-[#594636]'}`;
      b.textContent = lbl; b.onclick = () => { codexTierFilter = k; renderCodexTab(tab); }; fb.appendChild(b);
    });
  } else fb.classList.add('hidden');

  const body = $('codexBody'); body.innerHTML = '';
  if (tab === 'weapons' || tab === 'relics') {
    (tab === 'weapons' ? WEAPONS_LIST : RELICS_LIST).filter(x => codexTierFilter === 'all' || x.tier === codexTierFilter).forEach(it => {
      const found = disc.includes(it.id), tm = TIERS[it.tier];
      const used = usedCounts[it.id] || 0;
      const asMat = RECIPES.filter(r => r.mats.includes(it.id)).map(r => ITEMS_BY_ID[r.res]?.name).filter(Boolean);
      const evoFrom = RECIPES.find(r => r.res === it.id);
      const matNames = evoFrom ? evoFrom.mats.map(id => ITEMS_BY_ID[id]?.name).filter(Boolean).join('+') : '';
      const condTxt = it.tier === 'mythic'
        ? (evoFrom ? `3재료 대진화 전용: ${matNames}` : '진화전용')
        : (evoFrom ? `상점 또는 진화(${matNames})` : '상점 획득');
      const card = document.createElement('div');
      card.className = `border-2 ${found ? tm.cls + ' bg-[#f5ecda]' : 'border-stone-500 bg-stone-300 opacity-65'} p-1.5 flex items-center gap-2`;
      const c = document.createElement('canvas'); c.width = 32; c.height = 32; c.className = 'px w-8 h-8 shrink-0';
      drawSpriteFit(c, SpriteEngine.getItemSprite(it.id)); card.appendChild(c);
      card.insertAdjacentHTML('beforeend', `
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1">
            <span class="text-[10.5px] font-bold ellipsis">${found ? it.name : '???'}</span>
            <span class="text-[8.5px] font-bold px-1 shrink-0 ${tm.badge}">${tm.name}</span>
            <span class="text-[8.5px] text-[#594636]">${it.shape} · ${used}회</span>
          </div>
          <div class="text-[9px] text-[#3b2f27] ellipsis">${found ? it.desc : '획득 시 해금'}</div>
          <div class="text-[8.5px] font-bold text-[#7a4b1e] ellipsis">${found ? `${condTxt}${asMat.length ? ' · 진화재료→' + asMat.join(',') : ''}` : condTxt}</div>
        </div>
      `);
      body.appendChild(card);
    });
  } else {
    Object.values(ENEMY_TYPES).forEach(e => {
      const card = document.createElement('div'); card.className = 'border-2 border-[#594636] bg-[#f5ecda] p-2 flex items-center gap-2';
      const c = document.createElement('canvas'); c.width = 32; c.height = 32; c.className = 'px w-8 h-8 shrink-0';
      drawSpriteFit(c, SpriteEngine.getCharSprite(e.frames[0])); card.appendChild(c);
      card.insertAdjacentHTML('beforeend', `<div><div class="text-[11px] font-bold">${e.name} ${e.isBoss ? '👑' : ''}</div><div class="text-[10px] text-[#594636]">HP ${e.hp} · 이속 ${e.spd} · 공 ${e.dmg}</div></div>`);
      body.appendChild(card);
    });
  }
}

function startNewRun() {
  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  state.wave = 1; state.gold = START_GOLD; state.freeRerolls = 0; state.kills = 0;
  state.shopPity = 0; state.unlockPoints = 0; state.permDmgBonus = 0;
  state.waveDmgMap = new Map(); state.totalRunDmgMap = new Map();
  state.lastWaveReport = null; state.pendingMilestone = false; state.pendingWaveClearModal = false;
  state.unlocked = Array.from({ length: GRID_N }, (_, r) => Array.from({ length: GRID_N }, (_, c) => r >= 1 && r <= 4 && c >= 1 && c <= 4));
  state.bagItems = []; state.temp = Array(TEMP_SLOTS).fill(null); state.selection = null;
  state.player = { x:192, y:116, vx:0, vy:0, hp:ch.hp, maxHp:ch.hp, spd:ch.spd, facing:1, invuln:0, walkT:0, moving:false, hasteT:0, revived:false };
  ch.startItems.forEach(id => {
    const pos = findPlacementInBag(id, 0);
    if (pos) state.bagItems.push(makeItem(id, 1, pos.r, pos.c, pos.rot));
  });
  recalcStats(false); state.player.hp = state.player.maxHp;
  state.rerollCost = Math.max(1, 2 - state.stats.rerollDisc);
  rollShop(false);
  $('endOverlay').classList.add('hidden');
  savePrepCheckpoint(); setPhase('PREP');
  showToast('🎒 장비를 배치하고 W1 투기장에 출격하세요!');
}

function continueRun() {
  const cp = state.saveData.checkpoint; if (!cp) return;
  state.selectedCharId = cp.charId || 'adventurer';
  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  state.wave = cp.wave ?? 1; state.gold = cp.gold ?? START_GOLD;
  state.rerollCost = cp.rerollCost ?? 2; state.freeRerolls = cp.freeRerolls ?? 0;
  state.kills = cp.kills ?? 0; state.shopPity = cp.shopPity ?? 0;
  state.unlockPoints = cp.unlockPoints ?? 0; state.permDmgBonus = cp.permDmgBonus ?? 0;
  state.unlocked = cp.unlocked.map(row => [...row]);
  state.bagItems = cp.bagItems.filter(it => it && ITEMS_BY_ID[it.id]).map(it => makeItem(it.id, it.star || 1, it.r, it.c, it.rot || 0, it.evoTier || 0));
  state.temp = Array.from({ length: TEMP_SLOTS }, (_, i) => cp.temp[i] && ITEMS_BY_ID[cp.temp[i].id] ? makeItem(cp.temp[i].id, cp.temp[i].star || 1, 0, 0, cp.temp[i].rot || 0, cp.temp[i].evoTier || 0) : null);
  state.shop = Array.isArray(cp.shop) && cp.shop.length ? cp.shop : [];
  if (!state.shop.length) rollShop(false);
  state.player = { x:192, y:116, vx:0, vy:0, hp:cp.hp ?? ch.hp, maxHp:ch.hp, spd:ch.spd, facing:1, invuln:0, walkT:0, moving:false, hasteT:0, revived:false };
  recalcStats(false); state.player.hp = Math.min(state.player.maxHp, cp.hp ?? state.player.maxHp);
  $('endOverlay').classList.add('hidden'); setPhase('PREP');
  showToast(`💾 W${state.wave} 정비 화면에서 이어합니다!`);
}

bindBagShopHooks({ showToast, triggerGoldFlash, sfx, renderPrepScreen });
bindCombatHooks({ setPhase, showToast, sfx, endGame });

SpriteEngine.onCustomLoad = () => {
  if (state.phase === 'TITLE') renderTitleScreen();
  else if (state.phase === 'PREP') renderPrepScreen();
};

window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (state.phase === 'PREP' && e.code === 'KeyR') rotateSelectedItem();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelActiveDrag();
    resetJoy();
    if (state.phase === 'BATTLE' && !state.paused) {
      state.paused = true;
      $('pauseOverlay').classList.remove('hidden');
    }
  }
});

window.addEventListener('pointermove', e => {
  if (state.drag && state.drag.pointerId === e.pointerId) {
    state.drag.curX = e.clientX; state.drag.curY = e.clientY;
    if (!state.drag.active && Math.hypot(state.drag.curX - state.drag.startX, state.drag.curY - state.drag.startY) > 6) {
      state.drag.active = true;
      $('rotateBtn').disabled = false;
    }
    if (state.drag.active) { renderDragGhost(); updateDragPreview(); }
  }
  if (joy.active && e.pointerId === joy.id) {
    const rect = $('gameCanvas').getBoundingClientRect();
    joy.cx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * INT_W;
    joy.cy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * INT_H;
  }
});

window.addEventListener('pointerup', e => {
  if (state.drag && state.drag.pointerId === e.pointerId) finishDragSession();
  if (joy.active && e.pointerId === joy.id) resetJoy();
});

window.addEventListener('pointercancel', e => {
  if (state.drag && state.drag.pointerId === e.pointerId) {
    cancelActiveDrag();
    renderPrepScreen();
  }
  if (joy.active && e.pointerId === joy.id) resetJoy();
});

$('gameCanvas').addEventListener('pointerdown', e => {
  if (state.phase !== 'BATTLE' || state.paused) return;
  const rect = $('gameCanvas').getBoundingClientRect();
  const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * INT_W;
  const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * INT_H;
  joy.active = true; joy.id = e.pointerId; joy.sx = x; joy.sy = y; joy.cx = x; joy.cy = y;
});

$('startRunBtn').onclick = startNewRun;
$('continueRunBtn').onclick = continueRun;
$('restartBtn').onclick = () => { $('endOverlay').classList.add('hidden'); setPhase('TITLE'); };
$('nextWaveBtn').onclick = startWaveBattle;
$('rotateBtn').onclick = rotateSelectedItem;
$('closeWaveClearBtn').onclick = () => {
  $('waveClearModal').classList.add('hidden');
  if (state.pendingMilestone) openMilestoneModal();
};
$('pauseBtn').onclick = () => {
  if (state.phase !== 'BATTLE') return;
  cancelActiveDrag(); resetJoy();
  state.paused = !state.paused;
  $('pauseOverlay').classList.toggle('hidden', !state.paused);
};
$('resumeBtn').onclick = () => { state.paused = false; $('pauseOverlay').classList.add('hidden'); };

const toggleMute = () => {
  muted = !muted;
  $('muteBtn').textContent = muted ? '🔇' : '🔊';
  $('prepMuteBtn').textContent = muted ? '🔇' : '🔊';
};
$('muteBtn').onclick = toggleMute;
$('prepMuteBtn').onclick = toggleMute;

document.querySelectorAll('.ptab-btn').forEach(b => b.onclick = () => setPrepTab(b.dataset.ptab));

$('rerollBtn').onclick = () => {
  if (state.phase !== 'PREP') return;
  if (state.freeRerolls > 0) { state.freeRerolls--; rollShop(true); sfx.hit(); savePrepCheckpoint(); renderPrepScreen(); return; }
  if (state.wave < 4) { showToast('🔒 웨이브 4부터 리롤이 해금됩니다!'); return; }
  if (state.gold < state.rerollCost) { showToast(`골드 부족 (필요 ${state.rerollCost}G)`); return; }
  state.gold -= state.rerollCost;
  // 리롤 비용 상한 해제: 한 웨이브 내 리롤할수록 계속 증가 (다음 웨이브 시작 시 2G로 초기화)
  state.rerollCost += (state.rerollCost < 4 ? 1 : 2);
  rollShop(true); sfx.hit(); savePrepCheckpoint(); renderPrepScreen();
};

$('prepRecipeBtn').onclick = () => { renderRecipeModal(); $('recipeModal').classList.remove('hidden'); };
$('closeRecipeBtn').onclick = () => $('recipeModal').classList.add('hidden');

$('copyResultBtn').onclick = () => {
  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  let mvpName = '없음', mvpDmg = 0;
  for (const [wid, d] of state.totalRunDmgMap.entries()) if (d > mvpDmg && ITEMS_BY_ID[wid]) { mvpDmg = d; mvpName = ITEMS_BY_ID[wid].name; }
  const txt = `[포켓 서바이버: 백팩 에볼루션] ${ch.name} | ${state.wave}/${MAX_WAVES}W | 처치 ${state.kills} | MVP: ${mvpName} (${mvpDmg.toLocaleString()})`;
  const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); showToast('📋 결과가 복사되었습니다!'); } catch (_) {}
  document.body.removeChild(ta);
};

const openCodex = () => { renderCodexTab('weapons'); $('codexModal').classList.remove('hidden'); };
$('titleCodexBtn').onclick = openCodex;
$('prepCodexBtn').onclick = openCodex;
$('closeCodexBtn').onclick = () => $('codexModal').classList.add('hidden');
document.querySelectorAll('.codex-tab').forEach(b => b.onclick = () => renderCodexTab(b.dataset.tab));

window.onload = () => {
  loadSaveData();
  SpriteEngine.preloadKeys([
    ...CHARACTERS.map(c => c.spriteKey),
    ...Object.keys(ITEMS_BY_ID)
  ]);
  resizeBattleCanvas();
  setPrepTab('syn');
  setPhase('TITLE');
};