import { MAX_WAVES, BIOMES, CHARACTERS, ITEMS_BY_ID, ENEMY_TYPES, TIERS } from './data.js';
import { SpriteEngine, VFX_SPRITES, drawSpriteFit } from './sprites.js';
import {
  state, clamp, getEquippedWeapons, recalcStats, rollShop,
  grantItemToBagOrTemp, savePrepCheckpoint, persistSave, incrementUsageCount
} from './bag-shop.js';

export const INT_W = 216, INT_H = 384;
export const ARENA = { left: 14, right: 202, top: 44, bottom: 370 };
const CHAIN_DECAY = [1.0, 0.72, 0.55, 0.42, 0.35, 0.30];

let rafId = null, lastT = 0, clearingWave = false, bannerTimer = null, lastHudTick = 0;
let waveTimer = 0, spawnTimer = 0, hitstopT = 0, shakeT = 0, shakeAmp = 0;
let rush15Done = false, rush7Done = false;
let riskZone = null, riskZoneSpawned = false;
let waveDamageTaken = 0;
let waveKillMap = new Map();

let enemies = [], projs = [], eBullets = [], drops = [], floats = [], vfxs = [], particles = [];
export const keys = {};
export let joy = { active:false, id:null, sx:0, sy:0, cx:0, cy:0 };

let hooks = { setPhase: () => {}, showToast: () => {}, sfx: {}, endGame: () => {} };
export function bindCombatHooks(h) { hooks = { ...hooks, ...h }; }
export function resetJoy() { joy.active = false; joy.id = null; }

const $ = id => document.getElementById(id);

export function resizeBattleCanvas() {
  const canvas = $('gameCanvas');
  if (!canvas) return;
  const vw = window.innerWidth || 390, vh = window.innerHeight || 844;
  const scale = Math.min(vw / INT_W, vh / INT_H);
  canvas.style.width = `${Math.floor(INT_W * scale)}px`;
  canvas.style.height = `${Math.floor(INT_H * scale)}px`;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
}

export function stopBattleLoop() {
  if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
}

function startBattleLoop() {
  stopBattleLoop();
  lastT = performance.now();
  const step = (now) => {
    if (state.phase !== 'BATTLE') { rafId = null; return; }
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (!state.paused) updateCombat(dt);
    renderArena();
    rafId = requestAnimationFrame(step);
  };
  rafId = requestAnimationFrame(step);
}

function showBattleBanner(sub, title, ms = 1200) {
  $('battleBannerSub').textContent = sub;
  $('battleBannerTitle').textContent = title;
  $('battleBanner').classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => $('battleBanner').classList.add('hidden'), ms);
}

function renderBattleWeaponStrip() {
  const strip = $('battleWeaponStrip'); strip.innerHTML = '';
  getEquippedWeapons().forEach(it => {
    const def = ITEMS_BY_ID[it.id];
    const box = document.createElement('div');
    box.className = `w-7 h-7 border-2 ${TIERS[def.tier].cls} bg-[#181310] flex items-center justify-center relative shrink-0`;
    const c = document.createElement('canvas'); c.width = 24; c.height = 24; c.className = 'px w-6 h-6';
    drawSpriteFit(c, SpriteEngine.getItemSprite(it.id)); box.appendChild(c);
    if (it.star > 1) {
      const s = document.createElement('span');
      s.className = 'absolute bottom-0 right-0.5 text-[7.5px] font-bold text-[#fde047]';
      s.textContent = `★${it.star}`; box.appendChild(s);
    }
    strip.appendChild(box);
  });
}

export function startWaveBattle() {
  recalcStats(true);
  hooks.setPhase('BATTLE');
  resizeBattleCanvas();
  state.paused = false;
  $('pauseOverlay').classList.add('hidden');
  clearingWave = false;

  waveTimer = state.wave <= 2 ? 15 : (state.wave <= 4 ? 19 : (state.wave === 5 ? 28 : 22 + Math.min(state.wave, 8)));
  spawnTimer = 0.25;
  state.player.revived = false;
  rush15Done = false; rush7Done = false;
  state.player.x = INT_W / 2; state.player.y = (ARENA.top + ARENA.bottom) / 2;
  state.player.vx = 0; state.player.vy = 0;
  riskZone = null; riskZoneSpawned = false;
  waveDamageTaken = 0;
  waveKillMap = new Map();
  state.waveDmgMap = new Map();

  enemies = []; projs = []; eBullets = []; drops = []; floats = []; vfxs = []; particles = [];
  state.bagItems.forEach(it => {
    it.cdLeft = 0; it.recoil = 0;
    incrementUsageCount(it.id);
  });

  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  drawSpriteFit($('hudHeroIcon'), SpriteEngine.getCharSprite(ch.spriteKey));
  renderBattleWeaponStrip();
  updateCombatHUD(null, true);
  startBattleLoop();

  if (state.wave % 5 === 0) {
    showBattleBanner('WARNING', `⚠️ WAVE ${state.wave} 보스!`, 1300);
    setTimeout(() => { if (state.phase === 'BATTLE') spawnEnemy('boss'); }, 900);
  } else {
    showBattleBanner(BIOMES[Math.min(3, Math.floor((state.wave - 1) / 5))].name, `⚔️ WAVE ${state.wave} 시작`, 900);
  }
}

function finishWave() {
  if (clearingWave) return;
  clearingWave = true;
  const isBossWave = state.wave % 5 === 0;
  const boss = isBossWave ? (enemies.find(e => e.isBoss) || null) : null;
  enemies = []; projs = []; eBullets = []; riskZone = null;
  drops.forEach(d => collectDrop(d, true, false)); drops = [];
  state.saveData.archive.bestWave = Math.max(state.saveData.archive.bestWave, state.wave);
  showBattleBanner(`WAVE ${state.wave}`, '🎉 WAVE CLEAR!', 950);
  hooks.sfx.merge?.();

  setTimeout(() => {
    clearingWave = false;
    if (state.wave >= MAX_WAVES) {
      state.saveData.archive.clears++;
      state.saveData.checkpoint = null;
      persistSave();
      hooks.endGame(true);
      return;
    }

    let topDmgId = null, topDmgVal = 0;
    for (const [wid, val] of state.waveDmgMap.entries()) if (val > topDmgVal) { topDmgVal = val; topDmgId = wid; }
    let topKillId = null, topKillVal = 0;
    for (const [wid, val] of waveKillMap.entries()) if (val > topKillVal) { topKillVal = val; topKillId = wid; }
    const activeSyns = Object.entries(state.stats.synLevels).filter(([, lv]) => lv > 0).map(([k, lv]) => `${k}(${lv}단)`);

    const clearedW = state.wave;
    const baseBonus = clearedW <= 3 ? (3 + clearedW) : (5 + Math.floor(clearedW * 0.85));
    const bonusGold = Math.round(baseBonus * (1 + state.stats.goldPct));
    state.gold += bonusGold;
    const heal = Math.round(state.stats.waveHeal);
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + heal);

    const gainPts = (isBossWave && boss !== undefined) ? 2 : (clearedW >= 3 ? 1 : 0);
    state.unlockPoints += gainPts;
    state.wave++;
    state.rerollCost = Math.max(1, 2 + Math.floor(state.wave / 6) - state.stats.rerollDisc);

    let bonusMsg = '';
    if (clearedW === 2) {
      const candidate = state.bagItems.find(it => it.star === 1) || state.bagItems[0];
      if (candidate && grantItemToBagOrTemp(candidate.id, 1)) {
        bonusMsg = ` · ⭐합성용 [${ITEMS_BY_ID[candidate.id].name}] 지급!`;
      }
    }

    if (clearedW % 3 === 0) state.pendingMilestone = true;

    state.lastWaveReport = {
      clearedWave: clearedW,
      topDmgName: topDmgId && ITEMS_BY_ID[topDmgId] ? ITEMS_BY_ID[topDmgId].name : '없음',
      topDmgVal,
      topKillName: topKillId && ITEMS_BY_ID[topKillId] ? ITEMS_BY_ID[topKillId].name : '없음',
      topKillVal,
      damageTaken: waveDamageTaken,
      activeSyns,
      bonusGold,
      nextIsBoss: state.wave % 5 === 0
    };

    rollShop(true);
    savePrepCheckpoint();
    hooks.setPhase('PREP');
    hooks.showToast(`🎉 W${clearedW} 결산: +${bonusGold}G · 피격 ${waveDamageTaken}${bonusMsg}`);
  }, 1000);
}

function spawnParticles(x, y, col, cnt = 5, isShell = false) {
  for (let i = 0; i < cnt; i++) {
    if (particles.length >= 90) particles.shift();
    const a = isShell ? (-Math.PI / 2 + (Math.random() - 0.5) * 1.1) : Math.random() * Math.PI * 2;
    const sp = isShell ? (35 + Math.random() * 25) : (25 + Math.random() * 65);
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, col, sz: 2, life: 0.28 + Math.random() * 0.16, grav: isShell ? 140 : 0 });
  }
}

function getPerimeterSpawnPos(edgeIdx = -1) {
  const edge = edgeIdx >= 0 ? (edgeIdx % 4) : Math.floor(Math.random() * 4);
  if (edge === 0) return { x: ARENA.left + 8 + Math.random() * (ARENA.right - ARENA.left - 16), y: ARENA.top + 6 };
  if (edge === 1) return { x: ARENA.left + 8 + Math.random() * (ARENA.right - ARENA.left - 16), y: ARENA.bottom - 6 };
  if (edge === 2) return { x: ARENA.left + 6, y: ARENA.top + 8 + Math.random() * (ARENA.bottom - ARENA.top - 16) };
  return { x: ARENA.right - 6, y: ARENA.top + 8 + Math.random() * (ARENA.bottom - ARENA.top - 16) };
}

function spawnEnemy(forcedType = null, nearX = null, nearY = null, edgeIdx = -1) {
  if (enemies.length >= 110 && forcedType !== 'boss') return;
  let type = forcedType;
  if (!type) {
    const r = Math.random();
    if (state.wave >= 6 && r < 0.22) type = 'goblin';
    else if (state.wave >= 4 && r < 0.44) type = 'bat';
    else if (state.wave >= 3 && r < 0.64) type = 'skeleton';
    else if (state.wave >= 2 && r < 0.82) type = 'boar';
    else type = 'slime';
  }
  const tpl = ENEMY_TYPES[type];
  const sc = 1 + (state.wave - 1) * 0.28 + Math.pow(Math.max(0, state.wave - 5), 1.28) * 0.1;
  const hp = Math.round(tpl.hp * sc);
  const pos = (nearX !== null && nearY !== null)
    ? { x: clamp(nearX, ARENA.left + 8, ARENA.right - 8), y: clamp(nearY, ARENA.top + 8, ARENA.bottom - 8) }
    : getPerimeterSpawnPos(edgeIdx);
  enemies.push({
    type, x: pos.x, y: pos.y,
    kbVx: 0, kbVy: 0, hp, maxHp: hp, dead: false,
    spd: tpl.spd * (1 + Math.min(0.4, (state.wave - 1) * 0.02)),
    dmg: Math.round(tpl.dmg * (1 + (state.wave - 1) * 0.08)), r: tpl.r, isBoss: !!tpl.isBoss,
    phase2: false, dashT: 3.4, dashDur: 0, dashVx: 0, dashVy: 0,
    boarCd: 2.2 + Math.random() * 1.5, boarWindup: 0, boarTx: 0, boarTy: 0,
    flash: 0, slowT: 0, burnT: 0, poisonStacks: 0, poisonT: 0, dotTick: 0.5,
    animT: Math.random() * 5, shootT: 1.7
  });
  if (tpl.isBoss) { hooks.sfx.boss?.(); shakeT = 0.2; shakeAmp = 3; }
}

function triggerEncirclementRush(label) {
  const cnt = Math.min(12, 7 + Math.floor(state.wave / 4));
  for (let i = 0; i < cnt; i++) spawnEnemy(null, null, null, i % 4);
  hooks.sfx.rush?.(); shakeT = 0.12; shakeAmp = 2;
  hooks.showToast(`⚠️ ${label} — 사방에서 ${cnt}마리 포위 러시!`, 1800);
}

function addFloat(x, y, txt, col = '#ffffff', sz = 8) {
  if (floats.length >= 40) floats.shift();
  floats.push({ x, y, txt, col, sz, life: 0.48 });
}
function pushVfx(obj) { if (vfxs.length >= 45) vfxs.shift(); vfxs.push(obj); }
function pushDrop(obj) { if (drops.length >= 55) drops.shift(); drops.push(obj); }

function recordDamage(weaponId, dmg) {
  if (!weaponId) return;
  state.waveDmgMap.set(weaponId, (state.waveDmgMap.get(weaponId) || 0) + dmg);
  state.totalRunDmgMap.set(weaponId, (state.totalRunDmgMap.get(weaponId) || 0) + dmg);
}

function damageEnemy(e, rawDmg, isCrit = false, sourceWeaponId = null, kb = 0, kbA = 0, triggerProcs = true, extraVamp = 0) {
  if (!e || e.dead || e.hp <= 0) return;
  let dmg = Math.max(1, Math.round(rawDmg));
  if (e.slowT > 0 && state.stats.synLevels['빙결'] >= 2) dmg = Math.round(dmg * 1.15);

  e.hp -= dmg; e.flash = 0.09;
  recordDamage(sourceWeaponId, dmg);

  if (kb > 0 && !e.isBoss) { e.kbVx += Math.cos(kbA) * kb * 2.4; e.kbVy += Math.sin(kbA) * kb * 2.4; }

  const def = sourceWeaponId ? ITEMS_BY_ID[sourceWeaponId] : null;
  if (triggerProcs && def) {
    if (def.elem === '화염' && state.stats.synLevels['화염'] >= 1) e.burnT = 3.0;
    if ((def.elem === '빙결' && state.stats.synLevels['빙결'] >= 1) || def.slow) e.slowT = 2.4;
    if (def.elem === '독출혈' && state.stats.synLevels['독출혈'] >= 1) { e.poisonStacks = Math.min(6, e.poisonStacks + 1); e.poisonT = 3.5; }
    if (def.elem === '번개' && state.stats.synLevels['번개'] >= 1) {
      const chance = state.stats.synLevels['번개'] >= 2 ? 0.45 : 0.25;
      if (Math.random() < chance) {
        const o = enemies.find(x => x !== e && !x.dead && x.hp > 0 && Math.hypot(x.x - e.x, x.y - e.y) < 80);
        if (o) {
          pushVfx({ type:'bolt', x:o.x, y:o.y, col:'#facc15', life:0.14, max:0.14 });
          damageEnemy(o, Math.round(dmg * 0.45), false, sourceWeaponId, 0, 0, false);
        }
      }
    }
  }

  const voidLvl = state.stats.synLevels['공허'] || 0;
  if (!e.isBoss && voidLvl >= 1 && e.hp > 0 && e.hp / e.maxHp <= (voidLvl >= 2 ? 0.25 : 0.15)) {
    e.hp = 0; addFloat(e.x, e.y - 12, '처형!', '#c084fc', 9);
  }

  hooks.sfx.hit?.();
  if (isCrit || e.isBoss) {
    hitstopT = 0.02; shakeT = 0.06; shakeAmp = e.isBoss ? 2.5 : 1.5;
    spawnParticles(e.x, e.y, isCrit ? '#fde047' : '#c084fc', 4);
  }
  addFloat(e.x + (Math.random() - 0.5) * 6, e.y - e.r, isCrit ? `${dmg}!` : `${dmg}`, isCrit ? '#fde047' : '#ffffff', isCrit ? 10 : 7);

  if (e.isBoss && !e.phase2 && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
    e.phase2 = true; e.spd *= 1.25; shakeT = 0.2; shakeAmp = 3; hooks.sfx.boss?.();
    spawnParticles(e.x, e.y, '#ef4444', 12);
    hooks.showToast('🔥 보스 2페이즈 각성!', 2000);
  }

  if (e.hp <= 0 && !e.dead) handleEnemyDeath(e, sourceWeaponId, extraVamp);
}

function handleEnemyDeath(e, sourceWeaponId = null, extraVamp = 0) {
  if (e.dead) return;
  e.dead = true;
  state.kills++; state.saveData.archive.totalKills++;
  if (sourceWeaponId) waveKillMap.set(sourceWeaponId, (waveKillMap.get(sourceWeaponId) || 0) + 1);
  spawnParticles(e.x, e.y, e.isBoss ? '#c084fc' : '#e7dbc3', e.isBoss ? 14 : 5);
  const totalVamp = state.stats.vamp + extraVamp;
  if (totalVamp > 0 && Math.random() < totalVamp) state.player.hp = Math.min(state.player.maxHp, state.player.hp + 2);
  if (e.burnT > 0 && state.stats.synLevels['화염'] >= 2) {
    pushVfx({ type:'ring', x:e.x, y:e.y, r:32, col:'#f97316', life:0.2, max:0.2 });
    enemies.forEach(o => { if (o !== e && !o.dead && Math.hypot(o.x - e.x, o.y - e.y) < 32) damageEnemy(o, 18, false, 'w_fire_staff', 0, 0, false); });
  }
  const dr = Math.random(), lb = 1 + state.stats.luck;
  const coinRate = state.wave <= 3 ? 0.16 : 0.20;
  if (e.isBoss) {
    pushDrop({ type:'drop_chest', x:e.x, y:e.y });
    for (let k = 0; k < 4; k++) pushDrop({ type:'drop_coin', x:clamp(e.x + (Math.random()-0.5)*24, ARENA.left+8, ARENA.right-8), y:clamp(e.y + (Math.random()-0.5)*24, ARENA.top+8, ARENA.bottom-8) });
  } else if (dr < 0.008 * lb) pushDrop({ type:'drop_shrine', x:e.x, y:e.y });
  else if (dr < 0.022 * lb) pushDrop({ type: Math.random() < 0.55 ? 'drop_red_potion' : 'drop_blue_potion', x:e.x, y:e.y });
  else if (dr < 0.048 * lb) pushDrop({ type:'drop_meat', x:e.x, y:e.y });
  else if (dr < coinRate * lb) pushDrop({ type:'drop_coin', x:e.x, y:e.y });
}

function collectDrop(d, silent = false, isManual = true) {
  if (!d) return;
  if (d.type === 'drop_coin') {
    const baseG = state.wave <= 3 ? 1 : (1 + Math.floor(Math.random() * 2));
    const g = Math.max(1, Math.round(baseG * (isManual ? 1.5 : 1.0) * (1 + state.stats.goldPct)));
    state.gold += g;
    if (!silent) {
      hooks.sfx.coin?.();
      if (isManual) spawnParticles(state.player.x, state.player.y - 6, '#fde047', 4);
      addFloat(state.player.x, state.player.y - 12, isManual ? `+${g}G!` : `+${g}G`, '#fde047', 9);
    }
  } else if (d.type === 'drop_meat') {
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + 20);
    if (!silent) { hooks.sfx.buy?.(); addFloat(state.player.x, state.player.y - 12, '+20HP', '#4ade80', 8); }
  } else if (d.type === 'drop_red_potion') {
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + 45);
    if (!silent) { hooks.sfx.buy?.(); addFloat(state.player.x, state.player.y - 12, '+45HP', '#f87171', 9); }
  } else if (d.type === 'drop_blue_potion') {
    state.player.hasteT = state.stats.buffDur;
    if (!silent) { hooks.sfx.merge?.(); hooks.showToast(`⚡ 푸른 포션! ${state.stats.buffDur}초 공속+45%`); }
  } else if (d.type === 'drop_chest') {
    const g = Math.round(14 * (1 + state.stats.goldPct)); state.gold += g; state.freeRerolls++;
    if (!silent) { hooks.sfx.merge?.(); hooks.showToast(`🎁 보물상자! +${g}G & 무료 리롤+1`); }
  } else if (d.type === 'drop_shrine') {
    if (Math.random() < 0.5) { state.player.hp = Math.min(state.player.maxHp, state.player.hp + 30); if (!silent) { hooks.sfx.merge?.(); hooks.showToast('🏛️ 제단: HP +30 회복!'); } }
    else { state.player.hasteT = state.stats.buffDur + 2; if (!silent) { hooks.sfx.merge?.(); hooks.showToast('🏛️ 제단: 신속 가속!'); } }
  }
}

function fireWeapon(it, ox, oy) {
  const def = ITEMS_BY_ID[it.id]; if (!def) return;
  const sb = state.stats.slotBuffs.get(it.uid) || { dmgPct:0, cdrPct:0, crit:0, bonusProj:0, vamp:0 };
  const starMult = it.star === 1 ? 1.0 : (it.star === 2 ? 1.35 : 1.80);
  const missingHpRatio = clamp(1 - state.player.hp / Math.max(1, state.player.maxHp), 0, 1);
  const berserkBonus = state.stats.synLevels['광전사'] ? missingHpRatio * (state.stats.synLevels['광전사'] >= 2 ? 0.55 : 0.25) : 0;
  const synBonus = (def.style === 'melee' ? state.stats.meleePct : 0) + (def.cls === '마법사' ? state.stats.elemDmgPct : 0) + berserkBonus;
  const baseDmg = Math.round(def.dmg * starMult * (1 + state.stats.dmgPct + sb.dmgPct + synBonus));
  const rng = Math.round(def.rng * (1 + state.stats.rngPct));

  const hitR = def.style === 'melee' ? (rng * (1 + state.stats.aoePct * 0.5) + 8) : (rng + 20);
  let target = null, bestD = hitR;
  for (const e of enemies) {
    if (e.dead || e.hp <= 0) continue;
    const d = Math.hypot(e.x - ox, e.y - oy);
    if (d <= bestD) { bestD = d; target = e; }
  }
  if (!target) return;

  const ang = Math.atan2(target.y - oy, target.x - ox);
  it.aimA = ang; it.recoil = 1.0;
  const critChance = Math.min(0.95, state.stats.crit + sb.crit + (def.crit || 0));

  if (def.style === 'melee') {
    hooks.sfx.slash?.();
    pushVfx({ type:def.vfx, x:ox + Math.cos(ang)*14, y:oy + Math.sin(ang)*14, r:rng, a:ang, col:def.col, life:0.16, max:0.16 });
    const kbMult = (it.star >= 3 && def.id === 'w_hand_axe') ? 1.5 : 1;
    enemies.forEach(e => {
      if (!e.dead && Math.hypot(e.x - ox, e.y - oy) <= hitR) {
        const isC = Math.random() < critChance;
        damageEnemy(e, baseDmg * (isC ? state.stats.critDmg : 1), isC, def.id, (def.kb || 16) * kbMult, ang, true, sb.vamp || 0);
      }
    });
  } else if (def.style === 'aoe') {
    hooks.sfx.slash?.();
    const rad = rng * (1 + state.stats.aoePct);
    pushVfx({ type:'ring', x:ox, y:oy, r:rad, col:def.col, life:0.22, max:0.22 });
    enemies.forEach(e => {
      if (!e.dead && Math.hypot(e.x - ox, e.y - oy) <= rad) {
        const isC = Math.random() < critChance;
        damageEnemy(e, baseDmg * (isC ? state.stats.critDmg : 1), isC, def.id, def.kb || 20, Math.atan2(e.y - oy, e.x - ox), true, sb.vamp || 0);
      }
    });
  } else if (def.style === 'chain') {
    hooks.sfx.shoot?.();
    let cur = target; const seen = new Set([cur]);
    const starChain = (it.star >= 3 && def.id === 'w_lightning_ring') ? 1 : 0;
    const maxCh = (def.chains || 4) + starChain + (state.stats.synLevels['공학자'] >= 2 ? 2 : state.stats.synLevels['공학자'] >= 1 ? 1 : 0);
    for (let k = 0; k < maxCh && cur; k++) {
      const decay = CHAIN_DECAY[Math.min(k, CHAIN_DECAY.length - 1)];
      const isC = Math.random() < critChance;
      pushVfx({ type: def.vfx === 'orbital' ? 'orbital' : 'bolt', x:cur.x, y:cur.y, col:def.col, life:0.16, max:0.16 });
      damageEnemy(cur, baseDmg * decay * (isC ? state.stats.critDmg : 1), isC, def.id, 8, ang, true, sb.vamp || 0);
      cur = enemies.find(o => !o.dead && o.hp > 0 && !seen.has(o) && Math.hypot(o.x - cur.x, o.y - cur.y) < 90);
      if (cur) seen.add(cur);
    }
  } else {
    hooks.sfx.shoot?.();
    if (def.vfx === 'bullet') spawnParticles(ox, oy, '#fde047', 2, true);
    const cnt = (def.cnt || 1) + (def.style === 'proj' ? (state.stats.bonusProj + sb.bonusProj) : 0);
    const spread = def.spread || 0.16, spd = def.spd || 230;
    const archerPierce = state.stats.synLevels['궁수'] >= 2 ? 2 : (state.stats.synLevels['궁수'] >= 1 ? 1 : 0);
    for (let k = 0; k < cnt; k++) {
      if (projs.length >= 120) projs.shift();
      const a = ang + (cnt === 1 ? 0 : (k - (cnt - 1) / 2) * spread);
      projs.push({
        x:ox, y:oy, vx:Math.cos(a)*spd, vy:Math.sin(a)*spd, r:5, dmg:baseDmg, col:def.col, vfx:def.vfx, wid:def.id, critChance,
        pierce:(def.pierce||0) + archerPierce, homing:!!def.homing, isBoom:def.style==='boom', extraVamp: sb.vamp || 0,
        explode:(def.explode || (def.cls==='총잡이' && state.stats.synLevels['총잡이']>=2 ? 26 : 0)) * (1 + state.stats.aoePct),
        target, life:1.15, rot:0, hitSet:new Set()
      });
    }
  }
}

function hurtPlayer(rawDmg) {
  const dmg = Math.max(1, rawDmg - state.stats.armor);
  waveDamageTaken += dmg;
  state.player.hp -= dmg; state.player.invuln = 0.55; shakeT = 0.14; shakeAmp = 3; hooks.sfx.hurt?.();
  addFloat(state.player.x, state.player.y - 12, `-${dmg}`, '#fb7185', 9);
  if (state.player.hp <= 0) { state.player.hp = 0; hooks.endGame(false); }
}

function updateCombat(dt) {
  if (clearingWave) return;
  if (hitstopT > 0) { hitstopT -= dt; return; }
  if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
  if (state.player.invuln > 0) state.player.invuln -= dt;
  if (state.player.hasteT > 0) state.player.hasteT = Math.max(0, state.player.hasteT - dt);

  let ix = 0, iy = 0;
  if (keys['KeyW'] || keys['ArrowUp']) iy -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) iy += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) ix += 1;
  if (joy.active) {
    const dx = joy.cx - joy.sx, dy = joy.cy - joy.sy, d = Math.hypot(dx, dy);
    if (d > 4) { ix = dx / d; iy = dy / d; }
  } else if (ix && iy) { ix *= 0.7071; iy *= 0.7071; }

  const maxSpd = state.player.spd * (1 + state.stats.spdPct);
  const accel = (ix || iy) ? 14 : 11;
  state.player.vx += (ix * maxSpd - state.player.vx) * Math.min(1, dt * accel);
  state.player.vy += (iy * maxSpd - state.player.vy) * Math.min(1, dt * accel);
  state.player.x = clamp(state.player.x + state.player.vx * dt, ARENA.left + 8, ARENA.right - 8);
  state.player.y = clamp(state.player.y + state.player.vy * dt, ARENA.top + 8, ARENA.bottom - 8);

  const curSpd = Math.hypot(state.player.vx, state.player.vy);
  state.player.moving = curSpd > 8;
  if (state.player.moving) {
    state.player.walkT += dt * (7 + curSpd * 0.04);
    if (Math.abs(state.player.vx) > 5) state.player.facing = state.player.vx > 0 ? 1 : -1;
  }

  const isBossWave = state.wave % 5 === 0;
  const boss = isBossWave ? (enemies.find(e => e.isBoss && !e.dead && e.hp > 0) || null) : null;
  if (waveTimer > 0) waveTimer = Math.max(0, waveTimer - dt);

  if (!rush15Done && waveTimer <= 13 && waveTimer > 8 && state.wave >= 3) { rush15Done = true; triggerEncirclementRush('1차 포위 경보'); }
  if (!rush7Done && waveTimer <= 6 && waveTimer > 2 && state.wave >= 4) { rush7Done = true; triggerEncirclementRush('최후 포위 경보'); }

  if (!riskZoneSpawned && state.wave >= 3 && waveTimer < 15 && waveTimer > 5) {
    riskZoneSpawned = true;
    const rx = ARENA.left + 32 + Math.random() * (ARENA.right - ARENA.left - 64);
    const ry = ARENA.top + 40 + Math.random() * (ARENA.bottom - ARENA.top - 80);
    riskZone = { x: rx, y: ry, r: 22, prog: 0, maxProg: 2.2 };
    spawnEnemy('goblin', rx + 16, ry);
    spawnEnemy('boar', rx - 16, ry);
    hooks.showToast('📦 위험 보물 구역 출현! 2.2초 점령 시 상자 획득!', 1900);
  }
  if (riskZone) {
    if (Math.hypot(state.player.x - riskZone.x, state.player.y - riskZone.y) <= riskZone.r) {
      riskZone.prog += dt;
      if (riskZone.prog >= riskZone.maxProg) {
        const rx = riskZone.x, ry = riskZone.y; riskZone = null;
        pushDrop({ type:'drop_chest', x:rx, y:ry });
        pushDrop({ type:'drop_blue_potion', x:clamp(rx + 12, ARENA.left+8, ARENA.right-8), y:ry });
        spawnParticles(rx, ry, '#f5b942', 10); hooks.sfx.evolve?.();
        addFloat(rx, ry - 14, '보물 해금!', '#fde047', 9);
      }
    } else riskZone.prog = Math.max(0, riskZone.prog - dt * 0.4);
  }

  spawnTimer -= dt;
  if (spawnTimer <= 0 && waveTimer > 0) {
    spawnEnemy();
    spawnTimer = Math.max(0.14, 0.47 - state.wave * 0.016);
  }
  if (waveTimer <= 0 && !boss) { finishWave(); return; }

  const eqW = getEquippedWeapons(), orbitN = eqW.length, tNow = performance.now() * 0.0015;
  const hasteMult = state.player.hasteT > 0 ? 1.45 : 1;
  const berserkAs = state.stats.synLevels['광전사'] ? clamp(1 - state.player.hp / Math.max(1, state.player.maxHp), 0, 1) * (state.stats.synLevels['광전사'] >= 2 ? 0.55 : 0.25) : 0;
  eqW.forEach((it, idx) => {
    const def = ITEMS_BY_ID[it.id]; if (!def) return;
    if (it.recoil > 0) it.recoil = Math.max(0, it.recoil - dt * 8);
    const sb = state.stats.slotBuffs.get(it.uid) || { cdrPct: 0 };
    const effCd = Math.max(0.16, def.cd / ((1 + state.stats.cdrPct + sb.cdrPct + berserkAs) * hasteMult));
    it.cdLeft -= dt;
    const oa = tNow + (idx * Math.PI * 2 / Math.max(1, orbitN));
    const ox = state.player.x + Math.cos(oa) * 18, oy = state.player.y + Math.sin(oa) * 18;
    if (it.cdLeft <= 0) { it.cdLeft = effCd; fireWeapon(it, ox, oy); }
  });

  for (let i = projs.length - 1; i >= 0; i--) {
    const p = projs[i]; p.life -= dt; p.rot += dt * 15;
    if (p.homing) {
      if (!p.target || p.target.dead) p.target = enemies.find(e => !e.dead && !p.hitSet.has(e));
      if (p.target) {
        const a = Math.atan2(p.target.y - p.y, p.target.x - p.x), spd = Math.hypot(p.vx, p.vy);
        p.vx += (Math.cos(a) * spd - p.vx) * Math.min(1, dt * 7);
        p.vy += (Math.sin(a) * spd - p.vy) * Math.min(1, dt * 7);
      }
    }
    if (p.isBoom && p.life < 0.58) {
      const a = Math.atan2(state.player.y - p.y, state.player.x - p.x), spd = Math.hypot(p.vx, p.vy);
      p.vx = Math.cos(a) * spd; p.vy = Math.sin(a) * spd;
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.vfx === 'fire' && Math.random() < 0.25) spawnParticles(p.x, p.y, '#f97316', 1);
    for (const e of enemies) {
      if (e.dead || p.hitSet.has(e)) continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r) {
        p.hitSet.add(e);
        const isC = Math.random() < p.critChance;
        damageEnemy(e, p.dmg * (isC ? state.stats.critDmg : 1), isC, p.wid, 12, Math.atan2(p.vy, p.vx), true, p.extraVamp || 0);
        if (p.explode > 0) {
          pushVfx({ type:'ring', x:p.x, y:p.y, r:p.explode, col:'#f97316', life:0.2, max:0.2 });
          enemies.forEach(o => { if (o !== e && !o.dead && Math.hypot(o.x - p.x, o.y - p.y) < p.explode) damageEnemy(o, Math.round(p.dmg * 0.6), false, p.wid, 10, 0, false); });
        }
        if (p.pierce > 0) p.pierce--; else { p.life = 0; break; }
      }
    }
    if (p.life <= 0) projs.splice(i, 1);
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i]; if (!e || e.dead || e.hp <= 0) { enemies.splice(i, 1); continue; }
    e.animT += dt * 6; if (e.flash > 0) e.flash -= dt; if (e.slowT > 0) e.slowT -= dt;

    if (e.burnT > 0 || e.poisonT > 0) {
      e.dotTick -= dt;
      if (e.dotTick <= 0) {
        e.dotTick = 0.5;
        if (e.burnT > 0) { e.burnT -= 0.5; damageEnemy(e, state.stats.synLevels['화염'] >= 2 ? 9 : 4, false, 'w_fire_staff', 0, 0, false); }
        if (!e.dead && e.poisonT > 0) { e.poisonT -= 0.5; damageEnemy(e, e.poisonStacks * (state.stats.synLevels['독출혈'] >= 2 ? 4 : 2), false, 'w_viper_dagger', 0, 0, false); }
        if (e.dead) { enemies.splice(i, 1); continue; }
      }
    }

    let sepX = 0, sepY = 0;
    for (let j = 0; j < enemies.length; j++) {
      if (i === j) continue;
      const o = enemies[j], dx = e.x - o.x, dy = e.y - o.y, d = Math.hypot(dx, dy), minD = e.r + o.r + 2;
      if (d > 0 && d < minD) { const push = (minD - d) / minD; sepX += (dx / d) * push * 48; sepY += (dy / d) * push * 48; }
    }

    const a = Math.atan2(state.player.y - e.y, state.player.x - e.x);
    if (e.type === 'boar') {
      if (e.dashDur > 0) { e.dashDur -= dt; e.x += e.dashVx * dt; e.y += e.dashVy * dt; }
      else if (e.boarWindup > 0) {
        e.boarWindup -= dt;
        if (e.boarWindup <= 0) {
          const ba = Math.atan2(e.boarTy - e.y, e.boarTx - e.x);
          e.dashDur = 0.38; e.dashVx = Math.cos(ba) * 165; e.dashVy = Math.sin(ba) * 165;
          e.boarCd = 2.8 + Math.random() * 1.2;
        }
      } else {
        e.boarCd -= dt;
        const distP = Math.hypot(state.player.x - e.x, state.player.y - e.y);
        if (e.boarCd <= 0 && distP < 110 && distP > 28) { e.boarWindup = 0.55; e.boarTx = state.player.x; e.boarTy = state.player.y; }
        else {
          const sp = e.spd * (e.slowT > 0 ? (state.stats.synLevels['빙결'] >= 2 ? 0.5 : 0.7) : 1);
          e.x += (Math.cos(a) * sp + sepX + e.kbVx) * dt;
          e.y += (Math.sin(a) * sp + sepY + e.kbVy) * dt;
        }
      }
    } else if (e.isBoss && e.phase2 && e.dashDur > 0) {
      e.dashDur -= dt; e.x += e.dashVx * dt; e.y += e.dashVy * dt;
    } else {
      const sp = e.spd * (e.slowT > 0 ? (state.stats.synLevels['빙결'] >= 2 ? 0.5 : 0.7) : 1);
      e.x += (Math.cos(a) * sp + sepX + e.kbVx) * dt;
      e.y += (Math.sin(a) * sp + sepY + e.kbVy) * dt;
    }

    e.x = clamp(e.x, ARENA.left + 4, ARENA.right - 4);
    e.y = clamp(e.y, ARENA.top + 4, ARENA.bottom - 4);
    e.kbVx *= Math.pow(0.08, dt); e.kbVy *= Math.pow(0.08, dt);

    if (e.isBoss) {
      e.shootT -= dt;
      if (e.shootT <= 0) {
        e.shootT = e.phase2 ? 1.25 : 1.75;
        for (let k = 0; k < 8; k++) {
          if (eBullets.length >= 80) eBullets.shift();
          const ba = a + k * (Math.PI / 4) + (e.phase2 ? 0.2 : 0);
          eBullets.push({ x:e.x, y:e.y, vx:Math.cos(ba)*(e.phase2?130:105), vy:Math.sin(ba)*(e.phase2?130:105), r:4, dmg:e.dmg, life:2.5 });
        }
      }
      if (e.phase2) {
        e.dashT -= dt;
        if (e.dashT <= 0) {
          e.dashT = 3.4; e.dashDur = 0.42; e.dashVx = Math.cos(a) * 165; e.dashVy = Math.sin(a) * 165;
          spawnParticles(e.x, e.y, '#ef4444', 6);
        }
      }
    }
    if (state.player.invuln <= 0 && Math.hypot(e.x - state.player.x, e.y - state.player.y) < e.r + 6) hurtPlayer(e.dmg);
  }

  for (let i = eBullets.length - 1; i >= 0; i--) {
    const b = eBullets[i]; b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (state.player.invuln <= 0 && Math.hypot(b.x - state.player.x, b.y - state.player.y) < b.r + 6) { hurtPlayer(b.dmg); b.life = 0; }
    if (b.life <= 0) eBullets.splice(i, 1);
  }
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i], dist = Math.hypot(state.player.x - d.x, state.player.y - d.y);
    if (dist < 42) { d.x += ((state.player.x - d.x) / (dist || 1)) * 185 * dt; d.y += ((state.player.y - d.y) / (dist || 1)) * 185 * dt; }
    if (dist < 12) { collectDrop(d, false, true); drops.splice(i, 1); }
  }
  for (let i = floats.length - 1; i >= 0; i--) { floats[i].life -= dt; floats[i].y -= 18 * dt; if (floats[i].life <= 0) floats.splice(i, 1); }
  for (let i = vfxs.length - 1; i >= 0; i--) { vfxs[i].life -= dt; if (vfxs[i].life <= 0) vfxs.splice(i, 1); }
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i]; pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; if (pt.grav) pt.vy += pt.grav * dt;
    if (pt.life <= 0) particles.splice(i, 1);
  }
  updateCombatHUD(boss, false);
}

function updateCombatHUD(boss = null, force = false) {
  const now = performance.now();
  if (!force && now - lastHudTick < 80) return;
  lastHudTick = now;
  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  $('hudHeroName').textContent = ch.name;
  $('hudHpText').textContent = `${Math.max(0, Math.round(state.player.hp))}/${state.player.maxHp}`;
  $('hudHpBar').style.width = `${clamp((state.player.hp / state.player.maxHp) * 100, 0, 100)}%`;
  $('hudGold').textContent = state.gold;
  $('hudWave').textContent = `W${state.wave}/${MAX_WAVES}`;
  const bm = BIOMES[Math.min(3, Math.floor((state.wave - 1) / 5))];
  $('hudTimer').textContent = boss && waveTimer <= 0 ? 'BOSS!' : `${waveTimer.toFixed(1)}s · ${bm.name}`;
  $('hudBuffBadge').classList.toggle('hidden', state.player.hasteT <= 0);
  if (boss && !boss.dead && boss.hp > 0) {
    $('bossBarWrap').classList.remove('hidden');
    $('bossNameText').textContent = boss.phase2 ? '🔥 각성 다크 메이지' : '심연의 다크 메이지';
    $('bossHpText').textContent = `${Math.max(0, Math.round(boss.hp))}/${boss.maxHp}`;
    const bpct = clamp((boss.hp / boss.maxHp) * 100, 0, 100);
    $('bossHpBar').style.width = `${bpct}%`;
    $('bossHpBar').style.background = boss.phase2 ? '#f97316' : '#e11d48';
  } else $('bossBarWrap').classList.add('hidden');
}

const tileCache = new Map();
function getFloorTile(bIdx, v) {
  const k = `${bIdx}_${v}`; if (tileCache.has(k)) return tileCache.get(k);
  const bm = BIOMES[bIdx], c = document.createElement('canvas'); c.width = 16; c.height = 16;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  g.fillStyle = v % 2 === 0 ? bm.g1 : bm.g2; g.fillRect(0, 0, 16, 16);
  g.fillStyle = bm.gHi; g.fillRect(2, 3, 2, 1); g.fillRect(10, 9, 2, 1);
  g.fillStyle = bm.gSh; g.fillRect(6, 12, 2, 1); g.fillRect(12, 4, 1, 1);
  tileCache.set(k, c); return c;
}

function drawPixelRing(ctx, cx, cy, r, col, step = 2) {
  ctx.fillStyle = col;
  const n = Math.max(12, Math.floor((2 * Math.PI * r) / (step * 1.4)));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), step, step);
  }
}

function renderArena() {
  const canvas = $('gameCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const bIdx = Math.min(3, Math.floor((state.wave - 1) / 5)), bm = BIOMES[bIdx];
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = bm.wallLo; ctx.fillRect(0, 0, INT_W, INT_H);

  const sx = shakeT > 0 ? Math.round((Math.random() - 0.5) * shakeAmp * 2) : 0;
  const sy = shakeT > 0 ? Math.round((Math.random() - 0.5) * shakeAmp * 2) : 0;

  ctx.save();
  ctx.translate(sx, sy);

  for (let tx = 0; tx < Math.ceil(INT_W / 16); tx++) {
    for (let ty = 2; ty < Math.ceil(INT_H / 16); ty++) {
      ctx.drawImage(getFloorTile(bIdx, Math.abs((tx * 7 + ty * 13) % 4)), tx * 16, ty * 16, 16, 16);
    }
  }

  const drawWallRect = (x, y, w, h) => {
    ctx.fillStyle = bm.wallLo; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = bm.wall; ctx.fillRect(x + 2, y + 2, Math.max(0, w - 4), Math.max(0, h - 4));
    ctx.fillStyle = bm.wallHi; ctx.fillRect(x + 2, y + 2, Math.max(0, w - 4), 2);
  };
  drawWallRect(0, 32, INT_W, 12);
  drawWallRect(0, ARENA.bottom, INT_W, INT_H - ARENA.bottom);
  drawWallRect(0, 32, ARENA.left, INT_H - 32);
  drawWallRect(ARENA.right, 32, INT_W - ARENA.right, INT_H - 32);

  if (riskZone) {
    drawPixelRing(ctx, riskZone.x, riskZone.y, riskZone.r, riskZone.prog > 0 ? '#fde047' : '#f59e0b', 2);
    ctx.drawImage(SpriteEngine.getCharSprite('drop_chest'), Math.round(riskZone.x - 8), Math.round(riskZone.y - 8), 16, 16);
    const bw = 28, pct = clamp(riskZone.prog / riskZone.maxProg, 0, 1);
    ctx.fillStyle = '#1a1412'; ctx.fillRect(Math.round(riskZone.x - bw / 2), Math.round(riskZone.y + 11), bw, 4);
    ctx.fillStyle = '#fde047'; ctx.fillRect(Math.round(riskZone.x - bw / 2 + 1), Math.round(riskZone.y + 12), Math.round((bw - 2) * pct), 2);
  }

  drops.forEach(d => {
    const spr = SpriteEngine.getCharSprite(d.type), bob = Math.round(Math.sin(performance.now() * 0.006 + d.x) * 1.5);
    ctx.fillStyle = '#14100d'; ctx.fillRect(Math.round(d.x - 4), Math.round(d.y + 5), 8, 2);
    ctx.drawImage(spr, Math.round(d.x - 8), Math.round(d.y - 8 + bob), 16, 16);
  });

  enemies.forEach(e => {
    if (e.type === 'boar' && e.boarWindup > 0) {
      const dx = e.boarTx - e.x, dy = e.boarTy - e.y, dist = Math.hypot(dx, dy) || 1;
      ctx.fillStyle = Math.floor(performance.now() / 60) % 2 === 0 ? '#ef4444' : '#fca5a5';
      for (let s = 1; s <= 12; s++) {
        const px = e.x + (dx / dist) * (s * 8), py = e.y + (dy / dist) * (s * 8);
        if (px > ARENA.left && px < ARENA.right && py > ARENA.top && py < ARENA.bottom) ctx.fillRect(Math.round(px - 1), Math.round(py - 1), 2, 2);
      }
    }
  });

  enemies.forEach(e => {
    const tpl = ENEMY_TYPES[e.type], spr = SpriteEngine.getCharSprite(tpl.frames[Math.floor(e.animT) % tpl.frames.length]);
    const sz = e.isBoss ? 24 : 16;
    const bounce = Math.round(Math.abs(Math.sin(e.animT * 1.2)) * (e.isBoss ? 2 : 1.5));
    if (e.isBoss && e.phase2) drawPixelRing(ctx, e.x, e.y, 18, '#ef4444', 2);
    ctx.fillStyle = '#14100d'; ctx.fillRect(Math.round(e.x - sz * 0.3), Math.round(e.y + sz * 0.38), Math.round(sz * 0.6), 2);
    ctx.save();
    ctx.translate(Math.round(e.x), Math.round(e.y - bounce));
    ctx.scale(e.x > state.player.x ? -1 : 1, 1);
    ctx.drawImage(e.flash > 0 ? SpriteEngine.getWhiteSilhouette(spr) : spr, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
    if (e.slowT > 0) drawPixelRing(ctx, e.x, e.y, e.r + 2, '#38bdf8', 1);
  });

  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  const pBounce = state.player.moving ? Math.round(Math.abs(Math.sin(state.player.walkT)) * 2) : 0;
  ctx.fillStyle = '#14100d'; ctx.fillRect(Math.round(state.player.x - 6), Math.round(state.player.y + 7), 12, 2);
  if (!(state.player.invuln > 0 && Math.floor(state.player.invuln * 18) % 2 === 0)) {
    ctx.save();
    ctx.translate(Math.round(state.player.x), Math.round(state.player.y - pBounce));
    ctx.scale(state.player.facing, 1);
    ctx.drawImage(SpriteEngine.getCharSprite(ch.spriteKey), -8, -8, 16, 16);
    ctx.restore();
  }

  const eqW = getEquippedWeapons(), tNow = performance.now() * 0.0015;
  eqW.forEach((it, idx) => {
    const oa = tNow + (idx * Math.PI * 2 / Math.max(1, eqW.length));
    const recoilOffset = it.recoil > 0.5 ? -3 : (it.recoil > 0 ? 4 : 0);
    const wx = Math.round(state.player.x + Math.cos(oa) * 18 + Math.cos(it.aimA) * recoilOffset);
    const wy = Math.round(state.player.y + Math.sin(oa) * 18 + Math.sin(it.aimA) * recoilOffset);
    const spr = SpriteEngine.getItemSprite(it.id);
    ctx.save(); ctx.translate(wx, wy); ctx.rotate(it.aimA + 1.57);
    const aspect = spr.height / spr.width;
    const dw = aspect > 1.5 ? 6 : 12, dh = aspect > 1.5 ? Math.min(20, Math.round(dw * aspect)) : 12;
    ctx.drawImage(spr, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  });

  projs.forEach(p => {
    ctx.save(); ctx.translate(Math.round(p.x), Math.round(p.y));
    ctx.rotate(p.vfx === 'spin' ? p.rot : Math.atan2(p.vy, p.vx));
    ctx.drawImage(VFX_SPRITES[p.vfx] || VFX_SPRITES.arcane, -6, -6, 12, 12);
    ctx.restore();
  });

  vfxs.forEach(v => {
    if (VFX_SPRITES[v.type]) {
      ctx.save(); ctx.translate(Math.round(v.x), Math.round(v.y));
      if (v.a) ctx.rotate(v.a);
      const sz = (v.type === 'void' || v.type === 'phoenix') ? 28 : 20;
      ctx.drawImage(VFX_SPRITES[v.type], -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    } else if (v.type === 'slam' || v.type === 'ring') {
      const prog = 1 - clamp(v.life / v.max, 0, 1);
      drawPixelRing(ctx, v.x, v.y, Math.max(4, Math.round(v.r * prog)), v.col, 2);
    } else if (v.type === 'bolt' || v.type === 'orbital') {
      ctx.fillStyle = v.type === 'orbital' ? '#bae6fd' : v.col;
      const bw = v.type === 'orbital' ? 3 : 2;
      for (let s = 0; s < 8; s++) ctx.fillRect(Math.round(v.x + (s % 2 ? 2 : -2) - bw / 2), Math.round(v.y - 64 + s * 8), bw, 8);
    }
  });

  particles.forEach(pt => { ctx.fillStyle = pt.col; ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.sz, pt.sz); });
  eBullets.forEach(b => { ctx.drawImage(VFX_SPRITES.ebullet, Math.round(b.x - 5), Math.round(b.y - 5), 10, 10); });

  floats.forEach(f => {
    ctx.font = `700 ${f.sz}px Galmuri11, monospace`; ctx.textAlign = 'center';
    ctx.fillStyle = '#1a1412'; ctx.fillText(f.txt, Math.round(f.x + 1), Math.round(f.y + 1));
    ctx.fillStyle = f.col; ctx.fillText(f.txt, Math.round(f.x), Math.round(f.y));
  });
  ctx.restore();

  if (joy.active && state.phase === 'BATTLE') {
    drawPixelRing(ctx, joy.sx, joy.sy, 22, 'rgba(255,255,255,0.55)', 2);
    const dx = joy.cx - joy.sx, dy = joy.cy - joy.sy, d = Math.hypot(dx, dy);
    const kx = d > 22 ? joy.sx + (dx / d) * 22 : joy.cx, ky = d > 22 ? joy.sy + (dy / d) * 22 : joy.cy;
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(Math.round(kx - 5), Math.round(ky - 5), 10, 10);
  }
}