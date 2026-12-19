// ... existing code ...
let bCtx = null;
let battleRaf = null, lastTs = 0, hitStop = 0, shakeT = 0, shakeMag = 0;

let hooks = {
  setPhase: () => {},
  showToast: () => {},
  sfx: { hit:()=>{}, shoot:()=>{}, slash:()=>{}, coin:()=>{}, buy:()=>{}, merge:()=>{}, evolve:()=>{}, hurt:()=>{}, rush:()=>{}, boss:()=>{}, boom:()=>{}, fever:()=>{} },
  endGame: () => {}
};
export function bindCombatHooks(h) { hooks = { ...hooks, ...h }; }

export function resizeBattleCanvas() {
  const c = $('gameCanvas');
  if (!c) return;
  c.width = INT_W;
  c.height = INT_H;
  bCtx = c.getContext('2d');
  if (bCtx) bCtx.imageSmoothingEnabled = false;
}

export function stopBattleLoop() {
  if (battleRaf !== null) {
    cancelAnimationFrame(battleRaf);
    battleRaf = null;
  }
}

export function setBattlePaused(paused) {
  state.paused = !!paused;
  if (state.paused) {
    stopBattleLoop();
  } else if (state.phase === 'BATTLE' && battleRaf === null) {
    lastTs = performance.now();
    battleRaf = requestAnimationFrame(battleLoop);
  }
}

function getGimmickStar(key) {
  return (state.stats.gimmickStars && state.stats.gimmickStars.get(key)) || 1;
}

function vibrate(ms) {
// ... existing code ...
  // 복사기: 바로 오른쪽 무기/동료 1개를 원본 70/90/115% 위력으로 복제 출격
  const copiedMap = new Map();
  (state.stats.buffLinks || []).forEach(l => {
    if (ITEMS_BY_ID[l.from.id]?.gimmick === 'copier') {
      const cStar = l.from.star || 1;
      const mult = cStar === 1 ? 0.70 : (cStar === 2 ? 0.90 : 1.15);
      copiedMap.set(l.to.uid, Math.max(copiedMap.get(l.to.uid) || 0, mult));
    }
  });
  const finalWeapons = [...weapons];
  const finalSummons = [...summonItems];
  copiedMap.forEach((copyMult, uid) => {
    const wObj = weapons.find(w => w.uid === uid);
    if (wObj) finalWeapons.push({ ...wObj, uid: wObj.uid + 90000, isCopy: true, copyMult });
    const sObj = summonItems.find(s => s.uid === uid);
    if (sObj) finalSummons.push({ ...sObj, uid: sObj.uid + 90000, isCopy: true, copyMult });
  });

  // v10 용병 후반 스케일링 (용병 시너지 + 플레이어 공속 50% + 복사기 배율 반영)
  const allyCdr = clamp((state.stats.allyCdrPct || 0) + (state.stats.cdrPct || 0) * 0.5, 0, 0.65);
  const buildAlly = (it, idx) => {
    const def = ITEMS_BY_ID[it.id];
    const starM = it.star === 1 ? 1.0 : (it.star === 2 ? 1.65 : 2.40);
    const copyM = it.isCopy ? (it.copyMult || 0.70) : 1.0;
// ... existing code ...
  // 고장난 나침반(2/3/4발) / 블랙홀(4/5/6발) 독립 위성 탄막 초기화
  const initOrbs = [];
  const hasBlackhole = state.stats.gimmicks.has('blackhole');
  const hasCompass = state.stats.gimmicks.has('broken_compass');
  const orbStar = hasBlackhole ? getGimmickStar('blackhole') : (hasCompass ? getGimmickStar('broken_compass') : 1);
  const orbCount = hasBlackhole ? (3 + orbStar) : (hasCompass ? (1 + orbStar) : 0);
  for (let o = 0; o < orbCount; o++) {
    initOrbs.push({
      ang: (Math.PI * 2 / orbCount) * o,
      r: hasBlackhole ? 68 : 58,
      dmg: Math.round((hasBlackhole ? 34 : 20) * (1 + (orbStar - 1) * 0.35) * (1 + (state.stats.dmgPct || 0) + (state.stats.elemDmgPct || 0))),
      wid: hasBlackhole ? 'r_blackhole' : 'r_broken_compass',
      hitCdMap: new Map()
    });
  }
// ... existing code ...
      const forgeDmgMult = 1 + forgeLv * 0.12;
      const forgeCdrBonus = forgeLv * 0.04;
      const copyMult = w.isCopy ? (w.copyMult || 0.70) : 1.0;
      const classMult = def.style === 'melee' ? (ch.meleeMult || 1) : (ch.rangeMult || 1);
// ... existing code ...
function damageEnemy(e, rawDmg, critChance, wid, opts = {}) {
  if (!e || e.hp <= 0) return;
  waveState.hitCounter++;
  const hasDecree = state.stats.gimmicks.has('decree');
  const hasReaper = state.stats.gimmicks.has('reaper_touch');
  const hasApproved = hasDecree || hasReaper || state.stats.gimmicks.has('approved');
  const stampStar = Math.max(
    hasDecree ? getGimmickStar('decree') : 0,
    hasReaper ? getGimmickStar('reaper_touch') : 0,
    state.stats.gimmicks.has('approved') ? getGimmickStar('approved') : 0
  ) || 1;
  const stampEvery = stampStar >= 3 ? 6 : (stampStar === 2 ? 8 : 10);
  const isStampHit = !opts.skipStamp && hasApproved && (waveState.hitCounter % stampEvery === 0);

  // 출혈 적 대상 치명타 확률 +15% 보정
  const effCritChance = clamp(critChance + (e.bleedT > 0 ? 0.15 : 0), 0, 0.98);
  const isCrit = opts.forceCrit || isStampHit || Math.random() < effCritChance;

  // 광전사 4시너지: 잃은 체력 1%당 공격력 +0.6% 증폭
  let dmgMult = 1.0;
  if (state.stats.synLevels['광전사'] >= 2) {
    const missingRatio = clamp(1 - (state.player.hp / Math.max(1, state.player.maxHp)), 0, 1);
    dmgMult += missingRatio * 0.60;
  }
  // 중독 적 받는 모든 피해 +10% 증가
  if (e.poisonT > 0) dmgMult *= 1.10;
  // 암살의뢰서: 보스/엘리트 추가 피해 +35/55/80%
  if (state.stats.gimmicks.has('contract_kill') && (e.isBoss || e.isElite)) {
    const cs = getGimmickStar('contract_kill');
    dmgMult *= (cs === 1 ? 1.35 : (cs === 2 ? 1.55 : 1.80));
  }
  // 파프니르의 역린: 화염/치명타 피해 +35/55/80%
  const hasFafnir = state.stats.gimmicks.has('fafnir_scale');
  const fafBonus = hasFafnir ? (getGimmickStar('fafnir_scale') === 1 ? 0.35 : (getGimmickStar('fafnir_scale') === 2 ? 0.55 : 0.80)) : 0;
  if (hasFafnir && opts.elem === '화염') dmgMult *= (1 + fafBonus);
  // 도발(Overdrive) 모드 ON: 적이 25% 더 단단함 (받는 피해 20% 감소)
  if (state.overdriveMode) dmgMult *= 0.80;
  if (e.chillT > 0 && opts.chillCritBonus) critMult += opts.chillCritBonus;
// ... existing code ...
    if (state.stats.gimmicks.has('bomb_pouch')) {
      const bpStar = getGimmickStar('bomb_pouch');
      const bpEvery = bpStar >= 3 ? 1 : (bpStar === 2 ? 2 : 3);
      if (waveState.throwShotCount % bpEvery === 0) {
        pushProjectile({
          x: state.player.x, y: state.player.y,
          vx: Math.cos(baseAng) * 260, vy: Math.sin(baseAng) * 260,
          dmg: rw.dmg * 1.15, crit: rw.crit, wid: 'r_bomb_pouch', elem: '화염',
          explode: 46, sprite: 'fire', pierce: 0, life: 1.2, hitSet: new Set(), rw
        });
      }
    }
  }
// ... existing code ...
    const hasBuldak = state.stats.gimmicks.has('buldak');
    const buldakMult = hasBuldak ? (getGimmickStar('buldak') === 1 ? 1.25 : (getGimmickStar('buldak') === 2 ? 1.40 : 1.60)) : 1.0;
    const spdMult = 1.55 * (1 + (state.stats.projSpdPct || 0));
    for (let i = 0; i < cnt; i++) {
      const offset = cnt === 1 ? 0 : ((i / (cnt - 1)) - 0.5) * spread;
      const a = baseAng + offset;
      const spd = (def.spd || 220) * spdMult;
      pushProjectile({
        x: state.player.x, y: state.player.y,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        dmg: rw.dmg * buldakMult, crit: rw.crit, wid: rw.id, auraTier,
// ... existing code ...
  const hasDeathHaste = state.stats.gimmicks.has('death_sentence') || state.stats.gimmicks.has('reaper_touch');
  const deathStar = Math.max(
    state.stats.gimmicks.has('death_sentence') ? getGimmickStar('death_sentence') : 0,
    state.stats.gimmicks.has('reaper_touch') ? getGimmickStar('reaper_touch') : 0
  ) || 1;
  const deathMaxBonus = deathStar >= 3 ? 1.05 : (deathStar === 2 ? 0.85 : 0.65);
  const lowHpMult = hasDeathHaste ? (1 + (1 - clamp(p.hp / p.maxHp, 0, 1)) * deathMaxBonus) : 1.0;
// ... existing code ...
  // 드랍 아이템 흡수 & 플로팅 텍스트 업데이트
  const hasMagnet = state.stats.gimmicks.has('magnet');
  const magStar = hasMagnet ? getGimmickStar('magnet') : 0;
  const magRange = 54 + (magStar === 1 ? 45 : (magStar === 2 ? 75 : (magStar >= 3 ? 115 : 0)));
  for (let i = waveState.drops.length - 1; i >= 0; i--) {
    const dr = waveState.drops[i];
    dr.life -= dt;
    if (dr.life <= 0) { waveState.drops.splice(i, 1); continue; }
    const dist = Math.hypot(p.x - dr.x, p.y - dr.y);
    if (dist < magRange) {
      const a = Math.atan2(p.y - dr.y, p.x - dr.x);
      dr.x += Math.cos(a) * 240 * dt;
      dr.y += Math.sin(a) * 240 * dt;
    }
    if (dist < 16) {
      if (dr.kind === 'coin') {
        const gain = state.overdriveMode ? Math.max(dr.val + 1, Math.round(dr.val * 1.35)) : dr.val;
        state.gold += gain;
        waveState.waveGold += gain;
        hooks.sfx.coin();
        addFloatText(p.x, p.y - 16, `+${gain}G`, '#facc15');
      } else if (dr.kind === 'meat') {
        p.hp = Math.min(p.maxHp, p.hp + dr.val);
        waveState.waveHealGained += dr.val;
        hooks.sfx.coin();
        addFloatText(p.x, p.y - 16, `+${dr.val} HP`, '#4ade80');
      }
      waveState.drops.splice(i, 1);
    }
  }

  for (let i = waveState.floats.length - 1; i >= 0; i--) {
    const fl = waveState.floats[i];
    fl.y -= 26 * dt;
    fl.life -= dt;
    if (fl.life <= 0) waveState.floats.splice(i, 1);
  }

  // 전투 HUD 갱신
  if ($('hudHpBar')) $('hudHpBar').style.width = `${clamp((p.hp / Math.max(1, p.maxHp)) * 100, 0, 100)}%`;
  if ($('hudHpText')) $('hudHpText').textContent = `${Math.max(0, Math.round(p.hp))}/${p.maxHp}`;
  if ($('hudBuffBadge')) $('hudBuffBadge').classList.toggle('hidden', p.hasteT <= 0);
  if ($('hudWave')) $('hudWave').textContent = `${state.overdriveMode ? '🔥' : ''}W${state.wave}/${MAX_WAVES}`;
  if ($('hudTimer')) $('hudTimer').textContent = waveState.feverMode
    ? `💰피버 ${Math.ceil(waveState.timer)}s`
    : `${Math.ceil(waveState.timer)}s · ${waveState.biome.name}`;
  if ($('hudGold')) $('hudGold').textContent = state.gold;
  if ($('hudWaveProgress')) {
    const prog = clamp((1 - waveState.timer / Math.max(1, waveState.maxTimer)) * 100, 0, 100);
    $('hudWaveProgress').style.width = `${prog}%`;
  }
  if ($('hudShrineMarker')) $('hudShrineMarker').classList.toggle('hidden', !wCfg.shrine || waveState.feverMode);
  if ($('hudRushMarker')) $('hudRushMarker').classList.toggle('hidden', !wCfg.rushAt || waveState.feverMode);

  if ($('bossBarWrap')) {
    const showBoss = !!(bossRef && bossRef.hp > 0);
    $('bossBarWrap').classList.toggle('hidden', !showBoss);
    if (showBoss) {
      if ($('bossNameText')) $('bossNameText').textContent = `👹 ${bossRef.et.name}${bossRef.phase2 ? ' (2페이즈 각성!)' : ''}`;
      if ($('bossHpText')) $('bossHpText').textContent = `${Math.max(0, Math.round(bossRef.hp))}/${bossRef.maxHp}`;
      if ($('bossHpBar')) $('bossHpBar').style.width = `${clamp((bossRef.hp / Math.max(1, bossRef.maxHp)) * 100, 0, 100)}%`;
    }
  }
}

function renderBoardFloor(g, bm, biomeIdx) {
  g.fillStyle = bm.wallLo || '#1c1511';
  g.fillRect(0, 0, INT_W, INT_H);

  g.save();
  g.beginPath();
  g.rect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);
  g.clip();

  // 레이어 1: 바닥 타일 또는 단색 폴백
  const tileKey = BIOME_TILES[biomeIdx] || BIOME_TILES[0];
  const tileSpr = SpriteEngine.getCustomOnly(tileKey);
  if (tileSpr) {
    const step = 64;
    g.imageSmoothingEnabled = false;
    for (let y = ARENA_T; y < ARENA_B; y += step) {
      for (let x = ARENA_L; x < ARENA_R; x += step) {
        g.drawImage(tileSpr, x, y, step, step);
      }
    }
  } else {
    g.fillStyle = bm.g1 || '#354d2b';
    g.fillRect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);
  }

  // 레이어 2: 바닥 시인성 톤 다운 + 중앙 스포트라이트 / 외곽 비네팅
  g.fillStyle = biomeIdx === 1 ? 'rgba(32, 22, 10, 0.16)' : 'rgba(10, 12, 16, 0.18)';
  g.fillRect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);

  const cx = (ARENA_L + ARENA_R) / 2;
  const cy = (ARENA_T + ARENA_B) / 2;
  const vig = g.createRadialGradient(cx, cy, 90, cx, cy, 430);
  vig.addColorStop(0, 'rgba(255, 248, 220, 0.08)');
  vig.addColorStop(0.62, 'rgba(0, 0, 0, 0.04)');
  vig.addColorStop(1, 'rgba(8, 6, 12, 0.48)');
  g.fillStyle = vig;
  g.fillRect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);

  // 레이어 3: 미세한 대형 얼룩 패턴으로 격자 반복감 완화
  g.fillStyle = 'rgba(0, 0, 0, 0.07)';
  g.beginPath(); g.ellipse(ARENA_L + 170, ARENA_T + 115, 74, 34, 0.2, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(ARENA_R - 190, ARENA_B - 95, 86, 38, -0.18, 0, Math.PI * 2); g.fill();
  g.restore();

  g.strokeStyle = waveState.feverMode ? '#facc15' : bm.wall;
  g.lineWidth = waveState.feverMode ? 4 : 2;
  g.strokeRect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);
}

function renderBiomeProps(g, onlyFloor = false) {
  if (!Array.isArray(waveState.biomeProps)) return;
  waveState.biomeProps.forEach(pr => {
    if (!!pr.isFloor !== onlyFloor) return;
    const spr = SpriteEngine.getCustomOnly(pr.key);
    if (!spr) return;
    g.save();
    g.globalAlpha = pr.isFloor ? 0.62 : 0.80;
    if (!pr.isFloor) {
      g.fillStyle = 'rgba(0, 0, 0, 0.24)';
      g.beginPath();
      g.ellipse(pr.x, pr.y + pr.size * 0.36, pr.size * 0.34, pr.size * 0.12, 0, 0, Math.PI * 2);
      g.fill();
    }
    drawAspectSprite(g, spr, pr.x, pr.y, pr.size, pr.flip || 1, 1);
    g.restore();
  });
}

function renderBattle() {
// ... existing code ...
      } else {
        g.rotate(sl.ang + (progress - 0.5) * 0.7);
        const sz = Math.round(sl.r * (0.95 + progress * 0.45));
        g.drawImage(vfxImg, -Math.round(sz / 2), -Math.round(sz / 2), sz, sz);
      }
    }
    g.restore();
  });

  // 적 몬스터 렌더링
  waveState.enemies.forEach(e => {
    if (e.hp <= 0) return;
    const frames = e.et.frames || ['slime_1'];
    const animIdx = Math.floor(e.animT) % frames.length;
    const frameKey = e.isElite && e.et.eliteFrame ? e.et.eliteFrame : (frames.length > 1 ? frames[animIdx] : (e.skinKey || frames[0]));
    let spr = SpriteEngine.getCharSprite(frameKey);
    if (e.hitFlash > 0) spr = SpriteEngine.getWhiteSilhouette(spr);
    else spr = getSafeCutoutSprite(spr);
    const sz = e.isBoss ? 52 : (e.isElite ? 34 : 26);
// ... existing code ...
  // 바이옴별 동적 환경 파티클 렌더링 (꽃가루 · 모래먼지 · 불티 · 공허 입자)
  (waveState.ambientParticles || []).forEach(pt => {
    const pulse = 0.35 + Math.abs(Math.sin(pt.phase)) * 0.45;
    g.save();
    g.globalAlpha = pulse;
    g.fillStyle = pt.biomeIdx === 0 ? '#fef08a'
      : (pt.biomeIdx === 1 ? '#fde68a'
      : (pt.biomeIdx === 2 ? '#fb923c' : '#c084fc'));
    g.beginPath();
    g.arc(pt.x, pt.y, pt.sz, 0, Math.PI * 2);
    g.fill();
    g.restore();
  });

  // 고장난 나침반 / 블랙홀 독립 위성 렌더링
// ... existing code ...