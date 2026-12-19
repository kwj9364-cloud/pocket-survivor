// ... existing code ...
import {
  MAX_WAVES, START_GOLD, START_POP, MAX_MYTHICS_PER_RUN,
  MAX_MYTHIC_WEAPONS, MAX_MYTHIC_ALLIES, ELEMENT_TAGS, BIOMES,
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
  quickTransferItem, sortStorageItems, canShopItemCombineWithOwned,
  startDragSession, renderDragGhost, updateDragPreview, finishDragSession
} from './bag-shop.js';
import {
  keys, joy, resetJoy, bindCombatHooks, resizeBattleCanvas, stopBattleLoop, startWaveBattle, setBattlePaused
} from './combat.js';

const $ = id => document.getElementById(id);
// ... existing code ...
function renderTitleScreen() {
  const arc = state.saveData.archive;
  $('titleArchiveText').textContent = `최고 ${arc.bestWave}W · 처치 ${arc.totalKills} · 클리어 ${arc.clears}회 · 도감 ${arc.discovered.length}/${TOTAL_CODEX_ITEMS}`;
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
    c.width = 28; c.height = 28; c.className = 'px w-7 h-7 bg-[#181310] border border-black shrink-0';
    drawSpriteFit(c, SpriteEngine.getCharSprite(ch.spriteKey));
    top.appendChild(c);
    top.insertAdjacentHTML('beforeend', `<div class="min-w-0"><div class="text-xs font-bold ellipsis">${ch.name}</div><div class="text-[9.5px] font-bold text-[#7a4b1e] ellipsis">${ch.sub}</div></div>`);
    card.appendChild(top);
    card.insertAdjacentHTML('beforeend', `<p class="text-[9.5px] text-[#3b2f27] mt-1.5 leading-snug">${ch.desc}</p>`);
    card.insertAdjacentHTML('beforeend', `<div class="text-[9px] font-bold text-[#6b421a] mt-1.5 pt-1 border-t border-[#d8c7a8]">🏆 최고 ${cs.bestWave || 0}W · 클리어 ${cs.clears || 0}회</div>`);
    grid.appendChild(card);
  });
}
// ... existing code ...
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
  state.bagItems = (cp.bagItems || []).filter(it => it && ITEMS_BY_ID[it.id]).map(it => makeItem(it.id, it.star || 1, it.xPct ?? 50, it.yPct ?? 50, it.rot || 0, it.evoTier || 0, it.forgeLv || 0, it.savedGold || 0, 1, true));
  state.storageItems = (cp.storageItems || []).filter(it => it && ITEMS_BY_ID[it.id]).map(it => makeItem(it.id, it.star || 1, it.xPct ?? 50, it.yPct ?? 50, it.rot || 0, it.evoTier || 0, it.forgeLv || 0, it.savedGold || 0, 1, true));
  state.shop = Array.isArray(cp.shop) ? cp.shop.filter(s => s && ITEMS_BY_ID[s.id]) : [];
  if (!state.shop.length) rollShop(true);
  recalcStats(false);
  if (cp.hp) state.player.hp = clamp(cp.hp, 1, state.player.maxHp);
  sfx.buy();
  setPhase('PREP');
}
// ... existing code ...
    const tok = document.createElement('div');
    const isSynHi = boardKind === 'bag' && selectedSynergyKey && def.cls === selectedSynergyKey;
    tok.className = `free-token ${def.shape === 'L' ? 'shape-L' : ''} ${isSel ? 'selected' : ''} ${isSynHi ? 'syn-highlight' : ''} ${canEvo ? 'can-evo' : (canMerge ? 'can-merge' : '')} ${isBuffed ? 'buffed' : ''}`;
    if (def.cls) tok.dataset.cls = def.cls;
    tok.style.left = `${it.xPct}%`;
    tok.style.top = `${it.yPct}%`;
    tok.style.width = `${dim.w}px`;
    tok.style.height = `${dim.h}px`;
// ... existing code ...
    tok.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      hideHoverTooltip();
      if (e.button === 2) return;
      startDragSession(e, boardKind, { uid: it.uid, item: it });
    });
    tok.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      hideHoverTooltip();
      quickTransferItem(boardKind, it.uid);
    });
    tok.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      hideHoverTooltip();
      quickTransferItem(boardKind, it.uid);
    });
    tok.addEventListener('pointerenter', (e) => {
      if (!state.drag) showHoverTooltip(e.clientX, e.clientY, it.id);
    });
    tok.addEventListener('pointerleave', hideHoverTooltip);
    containerEl.appendChild(tok);
  });
}
// ... existing code ...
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
    const shopCanAnyCombine = !slot.sold && !shopCanEvo && !shopCanMerge && canShopItemCombineWithOwned(slot.id);
    const ringCls = isSel
      ? 'ring-2 ring-sky-500'
      : (shopCanEvo ? 'ring-2 ring-purple-500' : (shopCanMerge ? 'ring-2 ring-amber-500' : (shopCanAnyCombine ? 'ring-2 ring-emerald-500' : '')));
    const card = document.createElement('div');
    card.className = `p-1.5 border-2 relative flex flex-col items-center text-center cursor-pointer ${slot.sold ? 'bg-[#2a211c] border-[#594636] opacity-50' : `${TIERS[def.tier].cls} ${ringCls}`}`;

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
      $('inspectorBox').innerHTML = `<div class="text-[10px] text-[#594636] mx-auto text-center">아이템 클릭·드래그 · <b>더블클릭/우클릭</b>으로 진형판↔창고 즉시 이동 · 무기 선택 시 <b>🔨연마</b>!</div>`;
    }
  }

  renderSynergyAndDpsDrawer();
}

let selectedSynergyKey = null;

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
// ... existing code ...
  // 관련 조합식 (제작법 & 재료 활용처 · 클릭 시 해당 도감 항목으로 즉시 점프)
  recEl.innerHTML = '';
  if (entry.kind === 'item') {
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
// ... existing code ...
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
// ... existing code ...
  $('expandPopBtn').onclick = buyPopUpgrade;
  $('forgeWeaponBtn').onclick = forgeSelectedWeapon;
  $('rotateBtn').onclick = rotateSelectedItem;
  $('rerollBtn').onclick = () => rollShop(false);
  $('nextWaveBtn').onclick = startWaveBattle;
  if ($('sortStorageTierBtn')) $('sortStorageTierBtn').onclick = () => sortStorageItems('tier');
  if ($('sortStorageNameBtn')) $('sortStorageNameBtn').onclick = () => sortStorageItems('name');
// ... existing code ...
  $('pauseBtn').onclick = () => setPausedUi(true);
  $('resumeBtn').onclick = () => setPausedUi(false);

  // 창 전환 / 백그라운드 시 자동 일시정지 & 키 입력 초기화
  const autoPauseOnHide = () => {
    Object.keys(keys).forEach(k => { keys[k] = false; });
    resetJoy();
    if (state.phase === 'BATTLE' && !state.paused) setPausedUi(true);
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) autoPauseOnHide(); });
  window.addEventListener('blur', autoPauseOnHide);

  $('copyResultBtn').onclick = () => {
    const txt = lastEndCopyText || `[포켓 서바이버] W${state.wave}/${MAX_WAVES} · 처치 ${state.kills} · 골드 ${state.gold}G`;
// ... existing code ...
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (state.phase === 'PREP' && e.code === 'KeyR') {
      rotateSelectedItem();
    }
    if (e.code === 'Escape') {
      if ($('codexModal') && !$('codexModal').classList.contains('hidden')) {
        closeCodexModal();
        return;
      }
      if ($('recipeModal') && !$('recipeModal').classList.contains('hidden')) {
        $('recipeModal').classList.add('hidden');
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
}
// ... existing code ...