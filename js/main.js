// ... existing code ...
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
    <div>• 💰 전투 중 줍기 골드: <b>+${rep.lootGold}G</b></div>
    ${piggyLine}
    ${prodLine}
    <div>• ❤️ 체력 회복량: <b class="text-emerald-800">+${rep.healTotal} HP</b></div>
    <div>• 💀 처치 수: <b>${rep.kills}마리</b> (최다 처치: ${rep.topKillName} ${rep.topKillVal}킬)</div>
    <div>• 👥 최대 인구수 자동 증가: <b class="text-emerald-800">+1 (현재 최대 ${state.maxPop})</b></div>
    <div class="pt-1 border-t border-[#a89476] font-bold text-[#7a4b1e]">👉 다음 웨이브(W${rep.clearedWave + 1}): ${rep.nextIsBoss ? '⚠️ 보스 출현 구간! (패턴 주의)' : '일반 투기장'}</div>
  `;
  $('waveClearModal').classList.remove('hidden');
}
// ... existing code ...
  if (selObj && !selObj.isShop && ITEMS_BY_ID[selObj.id]) {
    const def = ITEMS_BY_ID[selObj.id];
    const baseC = def.type === 'weapon' ? TIERS[def.tier].wCost : TIERS[def.tier].rCost;
    const baseVal = def.sellPrice ? def.sellPrice : Math.max(2, Math.floor(baseC * (selObj.star === 1 ? 0.5 : selObj.star === 2 ? 1.1 : 2.0)));
    const piggyBonus = selObj.savedGold || 0;
    const val = baseVal + piggyBonus;
    sellBtn.disabled = false; sellBtn.textContent = piggyBonus > 0 ? `💥깨뜨리기 +${val}G` : `💰판매 +${val}G`;
    sellBtn.onclick = () => {
      state.gold += val;
      if (piggyBonus > 0) triggerGoldFlash(`💥 돼지저금통 대폭발! 적립 이자 포함 +${val}G 획득!`);
      if (state.selection.kind === 'bag') state.bagItems = state.bagItems.filter(x => x.uid !== state.selection.uid);
      else if (state.selection.kind === 'storage') state.storageItems = state.storageItems.filter(x => x.uid !== state.selection.uid);
      state.selection = null; sfx.coin(); recalcStats(true); savePrepCheckpoint(); renderPrepScreen();
    };
    renderInspector(selObj);
  } else {
// ... existing code ...
  } else {
    const rm = it.star === 1 ? '1.0x' : (it.star === 2 ? '1.65x' : '2.4x');
    const linked = (it.uid && state.stats.relicLinkCounts) ? (state.stats.relicLinkCounts.get(it.uid) || 0) : 0;
    const capTxt = def.dirBuff ? ` · 연결 ${linked}/${def.maxTargets || 1}개` : '';
    const piggyTxt = it.savedGold > 0 ? ` · 🐷적립 ${it.savedGold}G` : '';
    const roleTxt = def.allyType ? '동료 소환' : (def.produces ? '자가 생산' : `석판 ${def.dirSym}${capTxt}`);
    statLine = `👥인구수 ${def.popCost} · ${roleTxt}${piggyTxt} · ★배율 ${rm}`;
  }
// ... existing code ...
    topLine.appendChild(matsWrap);
    topLine.insertAdjacentHTML('beforeend', `<span class="text-[8.5px] font-bold ${is3Mat ? 'text-rose-700' : 'text-purple-700'} text-center shrink-0">→<br>${rec.probRes ? '🎲90%/10%' : (is3Mat ? '👑명작+30%' : '🔨걸작+15%')}</span>`);
    topLine.appendChild(mkBox(dR, false, !knownRes && !ready));
    row.appendChild(topLine);
// ... existing code ...
  state.bagItems = (cp.bagItems || []).filter(it => it && ITEMS_BY_ID[it.id]).map(it => makeItem(it.id, it.star || 1, it.xPct ?? 50, it.yPct ?? 50, it.rot || 0, it.evoTier || 0, it.forgeLv || 0, it.savedGold || 0));
  state.storageItems = (cp.storageItems || []).filter(it => it && ITEMS_BY_ID[it.id]).map(it => makeItem(it.id, it.star || 1, it.xPct ?? 50, it.yPct ?? 50, it.rot || 0, it.evoTier || 0, it.forgeLv || 0, it.savedGold || 0));
// ... existing code ...