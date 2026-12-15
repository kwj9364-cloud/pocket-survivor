// ============================================================================
// js/combat.js - 전투 엔진 (768x432 캔버스 · 보스 패턴 · 골드 피버 · 동료 AI)
// ============================================================================

import { MAX_WAVES, ITEMS_BY_ID, ENEMY_TYPES, BIOMES, CHARACTERS, getRotatedCells } from './data.js';
import { SpriteEngine, VFX_SPRITES, drawSpriteFit } from './sprites.js';
import {
  state, clamp, getEquippedWeapons, recalcStats, rollShop,
  savePrepCheckpoint, processWaveEndEconomyAndProducers
} from './bag-shop.js';

const $ = id => document.getElementById(id);

export const INT_W = 768;
export const INT_H = 432;
const ARENA_L = 16, ARENA_R = 752, ARENA_T = 54, ARENA_B = 416;

let bCtx = null;
let battleRaf = null, lastTs = 0, hitStop = 0, shakeT = 0, shakeMag = 0;

export const keys = {};
export const joy = { active:false, id:null, sx:0, sy:0, cx:0, cy:0 };
export function resetJoy() { joy.active = false; joy.id = null; }

let waveState = {
  timer: 20, maxTimer: 20, spawnAcc: 0, waveGold: 0, waveHealGained: 0, waveKills: 0,
  bossSpawned: false, bossClearBonus: 0,
  feverMode: false, feverSpawnAcc: 0,
  hitCounter: 0, stomachDrainAcc: 0,
  damageTaken: 0, weaponKills: new Map(),
  runtimeWeapons: [], allies: [], enemies: [], projectiles: [], slashes: [], hazards: [], drops: [], floats: [],
  spawnQueue: [], rushTimer: 0, shrineSpawned: false, shrine: null, biome: BIOMES[0],
  biomeIdx: 0,
  envState: { windCd: 7.5, windT: 0, windDir: 1, lavaCd: 5.5, portalCd: 7.5, portals: [] }
};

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
  c.width = INT_W; c.height = INT_H;
  bCtx = c.getContext('2d');
  bCtx.imageSmoothingEnabled = false;
}

export function stopBattleLoop() {
  if (battleRaf) { cancelAnimationFrame(battleRaf); battleRaf = null; }
}

function addFloatText(x, y, text, color = '#ffffff', isBig = false) {
  if (waveState.floats.length > 42) waveState.floats.shift();
  waveState.floats.push({ x, y, text, color, isBig, life:0.68, maxLife:0.68 });
}

function recordDamage(wid, dmg, killed = false) {
  if (!wid || dmg <= 0) return;
  const v = Math.round(dmg);
  state.waveDmgMap.set(wid, (state.waveDmgMap.get(wid) || 0) + v);
  state.totalRunDmgMap.set(wid, (state.totalRunDmgMap.get(wid) || 0) + v);
  if (killed) waveState.weaponKills.set(wid, (waveState.weaponKills.get(wid) || 0) + 1);
}

const outlinedWeaponCache = new WeakMap();
function getCombatOutlinedSprite(src) {
  if (!src) return src;
  if (outlinedWeaponCache.has(src)) return outlinedWeaponCache.get(src);
  const w = src.width || 16, h = src.height || 16;
  const out = document.createElement('canvas');
  out.width = w + 2;
  out.height = h + 2;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const sil = document.createElement('canvas');
  sil.width = w; sil.height = h;
  const sctx = sil.getContext('2d');
  sctx.imageSmoothingEnabled = false;
  sctx.drawImage(src, 0, 0);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = '#1a1412';
  sctx.fillRect(0, 0, w, h);

  ctx.drawImage(sil, 0, 1);
  ctx.drawImage(sil, 2, 1);
  ctx.drawImage(sil, 1, 0);
  ctx.drawImage(sil, 1, 2);
  ctx.drawImage(src, 1, 1);
  outlinedWeaponCache.set(src, out);
  return out;
}

function getSafeCutoutSprite(src) {
  if (!src) return src;
  return (SpriteEngine && typeof SpriteEngine.getPaperCutoutSprite === 'function')
    ? SpriteEngine.getPaperCutoutSprite(src)
    : src;
}

function buildWavePlan(wave) {
  const isBoss = wave % 5 === 0;
  const dur = isBoss ? 38 : Math.min(30, 18 + Math.floor(wave * 0.65));
  const total = 18 + wave * 6;
  const mix = [['slime', 0.36]];
  if (wave >= 2) mix.push(['bat', 0.25]);
  if (wave >= 3) mix.push(['boar', 0.22]);
  if (wave >= 4) mix.push(['skeleton', 0.22]);
  if (wave >= 6) mix.push(['goblin', 0.22]);
  return {
    dur,
    total,
    mix,
    boss: isBoss ? 'boss' : null,
    rushAt: wave >= 3 ? dur * 0.45 : 0,
    shrine: wave >= 2
  };
}

function calcBoarWarningEnd(e) {
  const dist = e.chargeDist || 195;
  const dx = Math.cos(e.chargeAng), dy = Math.sin(e.chargeAng);
  let maxT = dist;
  const minX = ARENA_L + e.r, maxX = ARENA_R - e.r;
  const minY = ARENA_T + e.r, maxY = ARENA_B - e.r;
  if (dx > 0.001) maxT = Math.min(maxT, (maxX - e.x) / dx);
  else if (dx < -0.001) maxT = Math.min(maxT, (minX - e.x) / dx);
  if (dy > 0.001) maxT = Math.min(maxT, (maxY - e.y) / dy);
  else if (dy < -0.001) maxT = Math.min(maxT, (minY - e.y) / dy);
  maxT = Math.max(0, maxT);
  return { x: e.x + dx * maxT, y: e.y + dy * maxT };
}

export function startWaveBattle() {
  const weapons = getEquippedWeapons();
  const summonItems = state.bagItems.filter(it => ITEMS_BY_ID[it.id]?.allyType);
  if (!weapons.length && !summonItems.length) {
    hooks.showToast('⚠️ 진형판에 무기나 동료를 1개 이상 배치해야 출격할 수 있습니다!');
    return;
  }

  recalcStats(true);
  state.paused = false;
  state.player.revived = false;
  state.player.hasteT = 0;
  state.player.x = INT_W / 2;
  state.player.y = (ARENA_T + ARENA_B) / 2;
  $('pauseOverlay').classList.add('hidden');
  state.waveDmgMap = new Map();

  const wCfg = buildWavePlan(state.wave);
  const biomeIdx = Math.min(BIOMES.length - 1, Math.floor((state.wave - 1) / 5));
  const biome = BIOMES[biomeIdx];
  const q = [];
  wCfg.mix.forEach(([typeKey, ratio]) => {
    const cnt = Math.max(1, Math.round(wCfg.total * ratio));
    for (let i = 0; i < cnt; i++) q.push(typeKey);
  });
  for (let i = q.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [q[i], q[j]] = [q[j], q[i]];
  }

  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  if ($('hudHeroName')) $('hudHeroName').textContent = ch.name;
  if ($('hudHeroIcon')) drawSpriteFit($('hudHeroIcon'), SpriteEngine.getCharSprite(ch.spriteKey));

  const copiedUids = [];
  (state.stats.buffLinks || []).forEach(l => {
    if (ITEMS_BY_ID[l.from.id]?.gimmick === 'copier') copiedUids.push(l.to.uid);
  });
  const finalWeapons = [...weapons];
  const finalSummons = [...summonItems];
  copiedUids.forEach(uid => {
    const wObj = weapons.find(w => w.uid === uid);
    if (wObj) finalWeapons.push({ ...wObj, uid: wObj.uid + 90000 });
    const sObj = summonItems.find(s => s.uid === uid);
    if (sObj) finalSummons.push({ ...sObj, uid: sObj.uid + 90000 });
  });

  const hasMercBoost = state.stats.gimmicks.has('merc_contract');
  const buildAlly = (it, idx) => {
    const def = ITEMS_BY_ID[it.id];
    const starM = it.star === 1 ? 1.0 : (it.star === 2 ? 1.6 : 2.3);
    const dmgM = starM * (1 + state.stats.dmgPct * 0.65) * (hasMercBoost ? 1.20 : 1.0);
    const aType = def.allyType;
    const cfg = {
      adventurer:     { style:'melee',  dmg:22, cd:0.95, rng:48,  spd:145, col:'#60a5fa' },
      knight:         { style:'melee',  dmg:42, cd:0.85, rng:62,  spd:155, col:'#facc15' },
      grand_archer:   { style:'proj',   dmg:36, cd:0.65, rng:240, spd:135, col:'#38bdf8', cnt:3, pierce:3, vfx:'arrow' },
      apprentice_mage:{ style:'proj',   dmg:24, cd:0.95, rng:200, spd:130, col:'#c084fc', homing:true, vfx:'arcane' },
      archmage:       { style:'proj',   dmg:48, cd:0.85, rng:225, spd:135, col:'#f97316', explode:42, vfx:'fire' },
      necromancer:    { style:'proj',   dmg:34, cd:0.82, rng:215, spd:130, col:'#a855f7', homing:true, vfx:'void', necro:true },
      rogue:          { style:'melee',  dmg:24, cd:0.55, rng:44,  spd:185, col:'#22c55e', elem:'독출혈' },
      assassin:       { style:'melee',  dmg:46, cd:0.42, rng:50,  spd:210, col:'#16a34a', elem:'독출혈', bossBonus:1.45 },
      cleric:         { style:'heal',   dmg:18, cd:4.20, rng:110, spd:135, col:'#fde047', heal:6 },
      paladin:        { style:'heal',   dmg:38, cd:3.40, rng:130, spd:145, col:'#fef08a', heal:10, kb:26 },
      firebird:       { style:'proj',   dmg:26, cd:0.75, rng:195, spd:175, col:'#fb923c', elem:'화염', vfx:'fire' },
      phoenix:        { style:'proj',   dmg:52, cd:0.62, rng:235, spd:190, col:'#ef4444', cnt:3, explode:34, elem:'화염', vfx:'phoenix' }
    }[aType] || { style:'melee', dmg:20, cd:1.0, rng:48, spd:140, col:'#60a5fa' };
    const ang = (Math.PI * 2 / Math.max(1, finalSummons.length)) * idx;
    return {
      uid: it.uid, id: it.id, allyType: aType,
      x: INT_W / 2 + Math.cos(ang) * 34, y: (ARENA_T + ARENA_B) / 2 + Math.sin(ang) * 34,
      cdTimer: 0.3 + idx * 0.15, animT: 0,
      dmg: Math.round(cfg.dmg * dmgM), ...cfg,
      baseDmg: Math.round(cfg.dmg * dmgM)
    };
  };

  waveState = {
    timer: wCfg.dur, maxTimer: wCfg.dur, spawnAcc: 0, waveGold: 0, waveHealGained: 0, waveKills: 0,
    bossSpawned: false, bossClearBonus: wCfg.boss ? (8 + state.wave) : 0,
    feverMode: false, feverSpawnAcc: 0,
    hitCounter: 0, stomachDrainAcc: 0,
    damageTaken: 0, weaponKills: new Map(), biome, biomeIdx,
    envState: { windCd: 7.5, windT: 0, windDir: Math.random() < 0.5 ? 1 : -1, lavaCd: 5.5, portalCd: 7.5, portals: [] },
    allies: finalSummons.map((it, idx) => buildAlly(it, idx)),
    runtimeWeapons: finalWeapons.map((w, idx) => {
      const def = ITEMS_BY_ID[w.id];
      const sb = state.stats.slotBuffs.get(w.uid) || { dmgPct:0, cdrPct:0, crit:0, bonusProj:0 };
      const starMult = w.star === 1 ? 1.0 : (w.star === 2 ? 1.65 : 2.40);
      const evoDmgMult = w.evoTier === 2 ? 1.30 : (w.evoTier === 1 ? 1.15 : 1.0);
      const evoCritBonus = w.evoTier === 2 ? 0.10 : 0;
      const forgeLv = w.forgeLv || 0;
      const forgeDmgMult = 1 + forgeLv * 0.12;
      const forgeCdrBonus = forgeLv * 0.04;
      const classMult = def.style === 'melee' ? (ch.meleeMult || 1) : (ch.rangeMult || 1);
      const cdr = clamp(state.stats.cdrPct + sb.cdrPct + forgeCdrBonus, 0, 0.78);
      const effCd = Math.max(0.14, def.cd * (1 - cdr));
      return {
        uid: w.uid, id: w.id, star: w.star, def,
        cdTimer: (idx * 0.14) % effCd, effCd,
        dmg: def.dmg * starMult * evoDmgMult * forgeDmgMult * classMult * (1 + state.stats.dmgPct + sb.dmgPct),
        crit: clamp(state.stats.crit + (def.crit || 0) + sb.crit + evoCritBonus, 0, 0.92),
        projCount: (def.cnt || 1) + state.stats.bonusProj + sb.bonusProj,
        swingT: 0, swingAngle: 0
      };
    }),
    enemies: [], projectiles: [], slashes: [], hazards: [], drops: [], floats: [],
    spawnQueue: q, rushTimer: wCfg.rushAt || 0, shrineSpawned: false, shrine: null
  };

  if (wCfg.boss) {
    waveState.bossSpawned = true;
    spawnEnemy(wCfg.boss, { isBoss: true });
    hooks.sfx.boss();
    hooks.showToast('👹 보스 출현! 3대 패턴을 피하며 빠르게 처치하면 💰피버 타임 돌입!', 2400);
  }

  hooks.setPhase('BATTLE');
  lastTs = performance.now();
  battleRaf = requestAnimationFrame(battleLoop);
}

function spawnFromWaveQueue() {
  if (!waveState.spawnQueue.length) return;
  const typeKey = waveState.spawnQueue.pop();
  const eliteChance = state.wave >= 4 ? Math.min(0.24, 0.08 + (state.wave - 4) * 0.015) : 0;
  const isElite = Math.random() < eliteChance;
  spawnEnemy(typeKey, { isElite });
}

function spawnEnemy(typeKey, opts = {}) {
  const { isBoss = false, isElite = false, isGolden = false } = opts;
  const et = ENEMY_TYPES[typeKey] || ENEMY_TYPES.slime;
  const wScale = state.wave <= 5
    ? (1 + (state.wave - 1) * 0.26)
    : (2.04 * Math.pow(1.16, state.wave - 5));

  const edge = Math.floor(Math.random() * 4);
  let x = ARENA_L + 10, y = ARENA_T + 10;
  if (edge === 0) { x = ARENA_L + Math.random() * (ARENA_R - ARENA_L); y = ARENA_T + 6; }
  else if (edge === 1) { x = ARENA_L + Math.random() * (ARENA_R - ARENA_L); y = ARENA_B - 6; }
  else if (edge === 2) { x = ARENA_L + 6; y = ARENA_T + Math.random() * (ARENA_B - ARENA_T); }
  else { x = ARENA_R - 6; y = ARENA_T + Math.random() * (ARENA_B - ARENA_T); }

  const hpMult = isBoss ? 1.55 : (isElite ? 2.8 : (isGolden ? 0.42 : 1.0));
  const spdMult = isElite ? 1.12 : (isGolden ? 1.28 : 1.0);
  const dmgMult = isElite ? 1.25 : (isGolden ? 0.5 : 1.0);
  const maxHp = Math.max(12, Math.round(et.hp * wScale * hpMult));

  waveState.enemies.push({
    typeKey, et, isBoss, isElite, isGolden, x, y, vx:0, vy:0,
    hp: maxHp, maxHp,
    spd: et.spd * 1.45 * spdMult * (1 + Math.min(0.38, (state.wave - 1) * 0.018)),
    dmg: Math.max(3, Math.round(et.dmg * (1 + (state.wave - 1) * 0.16) * dmgMult)),
    r: et.r * 1.45 * (isElite ? 1.28 : 1.0),
    gold: isGolden ? Math.max(3, Math.round((et.gold || 2) * 1.6)) : (isElite ? Math.round((et.gold || 2) * 2.5) : (et.gold || 2)),
    hitFlash: 0, animT: Math.random() * 2,
    burnT: 0, burnDps: 0, burnWid: null,
    poisonT: 0, poisonDps: 0, poisonWid: null,
    chillT: 0, shootT: 1.4 + Math.random(),
    chargeState: 'chase', chargeCd: 2.0 + Math.random() * 1.5, chargeT: 0, chargeAng: 0, chargeDist: 195, chargeTraveled: 0,
    phase2: false, bossPatternT: 1.8, patternIdx: 0, spiralOff: 0
  });
}

function findNearestEnemy(x, y, maxRange = 999) {
  let best = null, bestD = maxRange * maxRange;
  for (const e of waveState.enemies) {
    const d2 = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d2 < bestD) { bestD = d2; best = e; }
  }
  return best;
}

function onEnemyKilled(e) {
  state.kills++;
  waveState.waveKills++;
  state.saveData.archive.totalKills++;

  if (e.isBoss && !waveState.feverMode) {
    waveState.feverMode = true;
    waveState.timer = Math.max(waveState.timer, 7.5);
    waveState.hazards = [];
    const bonus = waveState.bossClearBonus || (8 + state.wave);
    state.gold += bonus;
    waveState.waveGold += bonus;
    hooks.sfx.fever();
    addFloatText(e.x, e.y - 20, `보스 격파! +${bonus}G`, '#facc15');
    hooks.showToast(`🎉 보스 토벌! 남은 시간 동안 💰 골드 피버 타임 돌입!`, 2600);
  }

  const dropCoinChance = (e.isElite || e.isGolden || e.isBoss) ? 1.0 : 0.16;
  if (Math.random() < dropCoinChance) {
    const val = Math.max(1, Math.round(e.gold * (1 + state.stats.goldBonus)));
    waveState.drops.push({ kind: 'coin', x: e.x, y: e.y, val, life: 14 });
  }
  if (e.isBoss || Math.random() < 0.025) {
    const healVal = Math.max(10, Math.round(state.player.maxHp * 0.12));
    waveState.drops.push({ kind: 'meat', x: e.x + 8, y: e.y, val: healVal, life: 16 });
  }
}

function damageEnemy(e, rawDmg, critChance, wid, opts = {}) {
  if (!e || e.hp <= 0) return;
  waveState.hitCounter++;
  const hasReaper = state.stats.gimmicks.has('reaper_touch');
  const hasApproved = hasReaper || state.stats.gimmicks.has('approved');
  const isStampHit = hasApproved && (waveState.hitCounter % 10 === 0);

  const isCrit = isStampHit || Math.random() < critChance;
  let dmg = Math.max(1, Math.round(rawDmg * (isStampHit ? 3.0 : (isCrit ? state.stats.critDmg : 1))));

  let executed = false;
  if (isStampHit && hasReaper && !e.isBoss && e.hp / e.maxHp <= 0.25) {
    dmg = Math.max(dmg, Math.ceil(e.hp));
    executed = true;
  }

  e.hp -= dmg; e.hitFlash = 0.09;
  const wasKilled = e.hp <= 0;
  recordDamage(wid, dmg, wasKilled);

  if (opts.kb && !e.isBoss) {
    const ang = Math.atan2(e.y - state.player.y, e.x - state.player.x);
    const kbAmt = (opts.kb * (e.isElite ? 0.14 : 0.28)) * state.stats.knockback;
    e.x = clamp(e.x + Math.cos(ang) * kbAmt, ARENA_L + e.r, ARENA_R - e.r);
    e.y = clamp(e.y + Math.sin(ang) * kbAmt, ARENA_T + e.r, ARENA_B - e.r);
  }
  if (opts.elem === '화염') {
    e.burnT = 2.5;
    e.burnDps = Math.max(e.burnDps, state.stats.synLevels['화염'] >= 2 ? 18 : 8);
    e.burnWid = wid;
  }
  if (opts.elem === '빙결' || opts.slow) {
    e.chillT = Math.max(e.chillT, 2.2);
  }
  if (opts.elem === '독출혈') {
    e.poisonT = 3.0;
    const mult = state.stats.synLevels['독출혈'] >= 2 ? 2 : 1;
    e.poisonDps = Math.max(e.poisonDps, Math.max(4, dmg * 0.22 * mult));
    e.poisonWid = wid;
  }

  if (state.stats.lifesteal > 0 && Math.random() < state.stats.lifesteal * 2.5) {
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + 1);
  }
  if (executed) {
    addFloatText(e.x, e.y - e.r - 6, `💀처형!`, '#f43f5e', true);
  } else if (isStampHit) {
    addFloatText(e.x, e.y - e.r - 4, `결재완료! ${dmg}`, '#ef4444', true);
  } else {
    addFloatText(e.x + (Math.random() * 8 - 4), e.y - e.r, isCrit ? `CRIT ${dmg}!` : `${dmg}`, isCrit ? '#facc15' : '#ffffff', isCrit);
  }

  if (wasKilled) {
    if (opts.necro && waveState.allies.filter(a => a.allyType === 'mini_skel').length < 4) {
      waveState.allies.push({
        uid: 99000 + Math.random(), id: 's_necromancer', allyType: 'mini_skel',
        x: e.x, y: e.y, cdTimer: 0.4, animT: 0,
        style: 'melee', dmg: Math.max(14, Math.round(rawDmg * 0.55)), baseDmg: 14,
        cd: 0.8, rng: 42, spd: 165, col: '#e2e8f0'
      });
    }
    onEnemyKilled(e);
  }
}

function triggerBossPattern(boss, p) {
  const pat = boss.patternIdx % 3;
  boss.patternIdx++;
  const angToP = Math.atan2(p.y - boss.y, p.x - boss.x);

  if (pat === 0) {
    const cnt = boss.phase2 ? 12 : 8;
    boss.spiralOff += 0.35;
    hooks.sfx.shoot();
    for (let i = 0; i < cnt; i++) {
      if (waveState.projectiles.length > 90) break;
      const a = (Math.PI * 2 / cnt) * i + boss.spiralOff;
      const spd = boss.phase2 ? 155 : 130;
      waveState.projectiles.push({
        enemyProj: true, x: boss.x, y: boss.y,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        dmg: boss.dmg, sprite: 'ebullet', life: 3.2, hitSet: new Set()
      });
    }
  } else if (pat === 1) {
    const zones = boss.phase2 ? 5 : 3;
    hooks.sfx.rush();
    for (let z = 0; z < zones; z++) {
      if (waveState.hazards.length > 14) break;
      const hx = z === 0 ? p.x : clamp(p.x + (Math.random() - 0.5) * 200, ARENA_L + 40, ARENA_R - 40);
      const hy = z === 0 ? p.y : clamp(p.y + (Math.random() - 0.5) * 160, ARENA_T + 40, ARENA_B - 40);
      waveState.hazards.push({
        x: hx, y: hy, r: boss.phase2 ? 38 : 34,
        delay: boss.phase2 ? 0.95 : 1.1, maxDelay: boss.phase2 ? 0.95 : 1.1,
        dmg: Math.round(boss.dmg * 1.15), exploded: false, fadeT: 0
      });
    }
  } else {
    const rays = boss.phase2 ? 5 : 3;
    const spread = boss.phase2 ? 0.65 : 0.42;
    hooks.sfx.shoot();
    for (let i = 0; i < rays; i++) {
      if (waveState.projectiles.length > 90) break;
      const off = ((i / (rays - 1)) - 0.5) * spread;
      const a = angToP + off;
      waveState.projectiles.push({
        enemyProj: true, x: boss.x, y: boss.y,
        vx: Math.cos(a) * 175, vy: Math.sin(a) * 175,
        dmg: boss.dmg, sprite: 'ebullet', life: 2.8, hitSet: new Set()
      });
    }
    if (boss.phase2 && waveState.enemies.length < 28) {
      spawnEnemy(state.wave >= 10 ? 'goblin' : 'bat');
      spawnEnemy(state.wave >= 10 ? 'skeleton' : 'slime');
    }
  }
}

function fireWeapon(rw) {
  const def = rw.def;
  const effRange = def.rng * 1.55 * (1 + state.stats.rngPct);
  const target = findNearestEnemy(state.player.x, state.player.y, effRange + 36);
  if (!target && def.style !== 'aoe') return;

  rw.cdTimer = rw.effCd;
  const baseAng = target ? Math.atan2(target.y - state.player.y, target.x - state.player.x) : (state.player.facing >= 0 ? 0 : Math.PI);
  rw.swingT = 0.16; rw.swingAngle = baseAng;

  if (def.style === 'melee') {
    hooks.sfx.slash();
    const isBlunt = def.vfx === 'slam';
    const vfxType = isBlunt ? 'shockwave' : 'slash';
    waveState.slashes.push({
      x: state.player.x + Math.cos(baseAng) * (effRange * 0.45),
      y: state.player.y + Math.sin(baseAng) * (effRange * 0.45),
      ang: baseAng, r: effRange, elem: def.elem,
      vfxType, life: 0.20, maxLife: 0.20
    });
    for (const e of waveState.enemies) {
      if (e.hp <= 0) continue;
      const dx = e.x - state.player.x, dy = e.y - state.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= effRange + e.r) {
        let diff = Math.abs(Math.atan2(dy, dx) - baseAng);
        if (diff > Math.PI) diff = 2 * Math.PI - diff;
        if (diff <= 1.25 || dist < 18) {
          damageEnemy(e, rw.dmg, rw.crit, rw.id, { kb: def.kb || 14, elem: def.elem, slow: def.slow });
        }
      }
    }
  } else if (def.style === 'aoe') {
    hooks.sfx.slash();
    const cnt = Math.max(6, rw.projCount + 4);
    for (let i = 0; i < cnt; i++) {
      if (waveState.projectiles.length > 95) break;
      const a = (Math.PI * 2 / cnt) * i + performance.now() * 0.002;
      waveState.projectiles.push({
        x: state.player.x, y: state.player.y,
        vx: Math.cos(a) * 155, vy: Math.sin(a) * 155,
        dmg: rw.dmg, crit: rw.crit, wid: rw.id, elem: def.elem, slow: def.slow,
        sprite: def.vfx || 'ice', pierce: (def.pierce || 0) + state.stats.pierce,
        life: 0.65, hitSet: new Set()
      });
    }
  } else if (def.style === 'chain') {
    hooks.sfx.shoot();
    let cur = target;
    const hitChain = new Set();
    const maxChains = (def.chains || 3) + (state.stats.synLevels['공학자'] || 0);
    for (let c = 0; c < maxChains && cur; c++) {
      hitChain.add(cur);
      damageEnemy(cur, rw.dmg * Math.pow(0.85, c), rw.crit, rw.id, { elem: def.elem });
      waveState.slashes.push({
        x: cur.x, y: cur.y, ang: 0, r: 34, elem: def.elem,
        vfxType: def.vfx === 'orbital' ? 'orbital' : 'bolt', life: 0.16, maxLife: 0.16
      });
      let nxt = null, bestD = 120 * 120;
      for (const e of waveState.enemies) {
        if (e.hp <= 0 || hitChain.has(e)) continue;
        const d2 = (e.x - cur.x) ** 2 + (e.y - cur.y) ** 2;
        if (d2 < bestD) { bestD = d2; nxt = e; }
      }
      cur = nxt;
    }
  } else {
    hooks.sfx.shoot();
    const cnt = rw.projCount;
    const spread = def.spread || (cnt > 1 ? 0.22 : 0);
    const hasBuldak = state.stats.gimmicks.has('buldak') || state.stats.gimmicks.has('stomach_med');
    const hasOrbit = state.stats.gimmicks.has('broken_compass') || state.stats.gimmicks.has('blackhole');
    for (let i = 0; i < cnt; i++) {
      if (waveState.projectiles.length > 95) break;
      const offset = cnt === 1 ? 0 : ((i / (cnt - 1)) - 0.5) * spread;
      const a = baseAng + offset;
      const spd = (def.spd || 220) * 1.55;
      waveState.projectiles.push({
        x: state.player.x, y: state.player.y,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        dmg: rw.dmg * (hasBuldak ? 1.25 : 1.0), crit: rw.crit, wid: rw.id,
        elem: hasBuldak ? '화염' : def.elem, slow: def.slow,
        homing: def.homing, explode: def.explode ? def.explode * 1.55 : 0,
        sprite: def.vfx || 'arrow',
        pierce: (def.pierce || 0) + state.stats.pierce + (hasOrbit ? 3 : 0),
        orbit: hasOrbit, orbitAng: a, orbitR: 62 + (i % 3) * 14,
        boomerang: !hasOrbit && def.style === 'boom', returnT: 0.42,
        life: hasOrbit ? 2.6 : (def.style === 'boom' ? 1.25 : 1.55), hitSet: new Set()
      });
    }
  }
}

function hurtPlayer(rawDmg) {
  if (state.player.invuln > 0) return;
  const dmg = Math.max(1, Math.round(rawDmg - state.stats.armor * 0.65));
  state.player.hp -= dmg;
  waveState.damageTaken += dmg;
  state.player.invuln = 0.65;
  shakeT = 0.16; shakeMag = 2.5;
  hooks.sfx.hurt();
  addFloatText(state.player.x, state.player.y - 10, `-${dmg}`, '#ef4444');

  if (state.player.hp <= 0) {
    if (!state.player.revived && state.stats.gimmicks.has('phoenix_revive')) {
      state.player.revived = true;
      state.player.hp = Math.round(state.player.maxHp * 0.50);
      state.player.invuln = 1.6;
      shakeT = 0.35; shakeMag = 4.5;
      hooks.sfx.evolve();
      waveState.slashes.push({ x: state.player.x, y: state.player.y, ang: 0, r: 140, vfxType: 'shockwave', life: 0.30, maxLife: 0.30 });
      waveState.enemies.forEach(e => {
        if (Math.hypot(e.x - state.player.x, e.y - state.player.y) <= 155) {
          damageEnemy(e, 85, 0.5, 's_phoenix', { elem: '화염', kb: 32 });
        }
      });
      hooks.showToast('🔥 피닉스의 불꽃으로 부활했습니다! (HP 50% 회복)', 2400);
      return;
    }
    state.player.hp = 0;
    hooks.endGame(false);
  }
}

function finishWave() {
  stopBattleLoop();
  const clearedWave = state.wave;
  const clearGold = Math.round((4 + Math.floor(clearedWave * 0.8)) * (1 + state.stats.goldBonus));
  state.gold += clearGold;

  const healAmt = Math.round(state.player.maxHp * 0.05) + (state.stats.waveHeal || 0);
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + healAmt);

  let topKillName = '없음', topKillVal = 0;
  waveState.weaponKills.forEach((cnt, wid) => {
    if (cnt > topKillVal && ITEMS_BY_ID[wid]) {
      topKillVal = cnt;
      topKillName = ITEMS_BY_ID[wid].name;
    }
  });

  if (clearedWave >= MAX_WAVES) {
    hooks.endGame(true);
    return;
  }

  state.wave += 1;
  state.maxPop += 1;
  state.popUpgradedThisRound = false;
  state.rerollCost = Math.max(1, 2 - (state.stats.rerollDisc || 0));
  const nextIsBoss = (state.wave % 5 === 0);
  state.pendingMilestone = (clearedWave % 5 === 0);

  const prodRes = processWaveEndEconomyAndProducers();
  rollShop(true);
  savePrepCheckpoint();

  state.lastWaveReport = {
    clearedWave, clearGold,
    lootGold: waveState.waveGold,
    healTotal: waveState.waveHealGained + healAmt,
    kills: waveState.waveKills,
    damageTaken: waveState.damageTaken,
    topKillName, topKillVal, nextIsBoss,
    producedNames: prodRes.producedNames,
    piggyInterestTotal: prodRes.piggyInterestTotal
  };
  state.pendingWaveClearModal = true;

  hooks.setPhase('PREP');
}

function completeShrineCapture(sh) {
  sh.captured = true;
  hooks.sfx.evolve();
  shakeT = 0.2; shakeMag = 2;
  const bonusG = Math.round((6 + state.wave * 1.5) * (1 + state.stats.goldBonus));
  state.gold += bonusG;
  waveState.waveGold += bonusG;
  state.player.hasteT = 3.5;
  addFloatText(sh.x, sh.y - 16, `성소 보물 +${bonusG}G!`, '#facc15');
  hooks.showToast(`🗿 성소 점령 성공! 보너스 골드 +${bonusG}G & 잠시 가속!`);
}

function updateBattle(dt) {
  if (hitStop > 0) { hitStop -= dt; return; }
  if (shakeT > 0) shakeT -= dt;

  waveState.timer -= dt;
  if (waveState.timer <= 0) { finishWave(); return; }

  const p = state.player;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.hasteT > 0) p.hasteT -= dt;

  let mx = 0, my = 0;
  if (keys['KeyW'] || keys['ArrowUp']) my -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) my += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
  if (joy.active) {
    const jdx = joy.cx - joy.sx, jdy = joy.cy - joy.sy;
    if (Math.hypot(jdx, jdy) > 6) {
      mx = jdx; my = jdy;
    }
  }
  const mLen = Math.hypot(mx, my);
  if (mLen > 0.01) {
    mx /= mLen; my /= mLen;
    const moveSpd = p.spd * 1.35 * (p.hasteT > 0 ? 1.25 : 1.0);
    p.x = clamp(p.x + mx * moveSpd * dt, ARENA_L + 12, ARENA_R - 12);
    p.y = clamp(p.y + my * moveSpd * dt, ARENA_T + 12, ARENA_B - 12);
    if (Math.abs(mx) > 0.1) p.facing = mx >= 0 ? 1 : -1;
    p.moving = true;
    p.walkT += dt * 11;
  } else {
    p.moving = false;
  }

  const wCfg = buildWavePlan(state.wave);
  if (waveState.feverMode) {
    waveState.feverSpawnAcc += dt;
    while (waveState.feverSpawnAcc >= 0.42 && waveState.enemies.length < 28) {
      waveState.feverSpawnAcc -= 0.42;
      spawnEnemy(Math.random() < 0.55 ? 'goblin' : 'slime', { isGolden: true });
    }
  } else {
    if (waveState.rushTimer > 0) {
      waveState.rushTimer -= dt;
      if (waveState.rushTimer <= 0) {
        const rushCnt = Math.min(6, waveState.spawnQueue.length);
        for (let i = 0; i < rushCnt; i++) spawnFromWaveQueue();
        if (rushCnt > 0) {
          hooks.sfx.rush();
          hooks.showToast('⚡ 적 증원 러시!');
        }
      }
    }

    if (!waveState.shrineSpawned && wCfg.shrine && waveState.timer <= waveState.maxTimer * 0.65) {
      waveState.shrineSpawned = true;
      waveState.shrine = {
        x: clamp(INT_W * (0.25 + Math.random() * 0.50), ARENA_L + 60, ARENA_R - 60),
        y: clamp((ARENA_T + ARENA_B) * 0.5 + (Math.random() - 0.5) * 140, ARENA_T + 50, ARENA_B - 50),
        r: 36, progress: 0, reqTime: 2.5, captured: false
      };
      hooks.showToast('🗿 투기장에 고대 성소가 출현! 원 안에서 2.5초 버티면 보상!');
    }

    const spawnInterval = Math.max(0.22, (waveState.timer / Math.max(1, waveState.spawnQueue.length + 1)));
    waveState.spawnAcc += dt;
    while (waveState.spawnAcc >= spawnInterval && waveState.spawnQueue.length > 0 && waveState.enemies.length < 36) {
      waveState.spawnAcc -= spawnInterval;
      spawnFromWaveQueue();
    }
  }

  if (waveState.shrine && !waveState.shrine.captured) {
    const sh = waveState.shrine;
    if (Math.hypot(p.x - sh.x, p.y - sh.y) <= sh.r + 8) {
      sh.progress += dt;
      if (sh.progress >= sh.reqTime) completeShrineCapture(sh);
    } else {
      sh.progress = Math.max(0, sh.progress - dt * 0.35);
    }
  }

  for (let i = waveState.hazards.length - 1; i >= 0; i--) {
    const hz = waveState.hazards[i];
    if (!hz.exploded) {
      hz.delay -= dt;
      if (hz.delay <= 0) {
        hz.exploded = true;
        hz.fadeT = 0.24;
        shakeT = 0.18; shakeMag = 2.6;
        hooks.sfx.boom();
        if (Math.hypot(p.x - hz.x, p.y - hz.y) <= hz.r) hurtPlayer(hz.dmg);
        // 화산 용암 균열은 적에게도 화염 피해와 화상 적용
        if (hz.friendlyFire) {
          waveState.enemies.forEach(e => {
            if (e.hp > 0 && Math.hypot(e.x - hz.x, e.y - hz.y) <= hz.r + e.r) {
              damageEnemy(e, hz.dmg * 1.4, 0, null, { elem: '화염' });
            }
          });
        }
      }
    } else {
      hz.fadeT -= dt;
      if (hz.fadeT <= 0) waveState.hazards.splice(i, 1);
    }
  }

  // 4개 바이옴 환경 기믹 업데이트 (사막 모래바람 / 화산 용암 균열 / 심연 포탈)
  if (!waveState.feverMode && waveState.envState) {
    const env = waveState.envState;
    if (waveState.biomeIdx === 1) {
      // 사막 유적(6~10W): 주기적 모래바람 (플레이어와 적을 한쪽으로 살짝 밀어냄)
      if (env.windT > 0) {
        env.windT -= dt;
        const pushX = env.windDir * 44 * dt;
        p.x = clamp(p.x + pushX, ARENA_L + 12, ARENA_R - 12);
        waveState.enemies.forEach(e => {
          if (!e.isBoss) e.x = clamp(e.x + pushX * 0.85, ARENA_L + e.r, ARENA_R - e.r);
        });
      } else {
        env.windCd -= dt;
        if (env.windCd <= 0) {
          env.windT = 2.6;
          env.windCd = 8.5;
          env.windDir = Math.random() < 0.5 ? 1 : -1;
          hooks.sfx.rush();
          hooks.showToast(env.windDir > 0 ? '🏜️ 사막 모래바람! (오른쪽으로 밀립니다)' : '🏜️ 사막 모래바람! (왼쪽으로 밀립니다)', 1500);
        }
      }
    } else if (waveState.biomeIdx === 2) {
      // 화산 분지(11~15W): 주기적 용암 균열 분출
      env.lavaCd -= dt;
      if (env.lavaCd <= 0 && waveState.hazards.length < 14) {
        env.lavaCd = 5.8;
        for (let k = 0; k < 2; k++) {
          const lx = clamp(ARENA_L + 60 + Math.random() * (ARENA_R - ARENA_L - 120), ARENA_L + 50, ARENA_R - 50);
          const ly = clamp(ARENA_T + 50 + Math.random() * (ARENA_B - ARENA_T - 100), ARENA_T + 45, ARENA_B - 45);
          waveState.hazards.push({
            x: lx, y: ly, r: 34, delay: 1.15, maxDelay: 1.15,
            dmg: Math.max(8, Math.round(7 + state.wave * 0.9)),
            exploded: false, fadeT: 0, friendlyFire: true
          });
        }
      }
    } else if (waveState.biomeIdx === 3) {
      // 심연 성채(16~20W): 주기적 심연 포탈 출현 및 탄막 방출
      env.portalCd -= dt;
      if (env.portalCd <= 0 && env.portals.length < 2) {
        env.portalCd = 7.8;
        const px = clamp(ARENA_L + 70 + Math.random() * (ARENA_R - ARENA_L - 140), ARENA_L + 60, ARENA_R - 60);
        const py = clamp(ARENA_T + 60 + Math.random() * (ARENA_B - ARENA_T - 120), ARENA_T + 50, ARENA_B - 50);
        env.portals.push({ x: px, y: py, life: 3.4, fireT: 1.1 });
        hooks.sfx.rush();
      }
      for (let i = env.portals.length - 1; i >= 0; i--) {
        const pt = env.portals[i];
        pt.life -= dt;
        pt.fireT -= dt;
        if (pt.fireT <= 0) {
          pt.fireT = 1.4;
          const baseA = performance.now() * 0.002;
          for (let k = 0; k < 4; k++) {
            if (waveState.projectiles.length > 90) break;
            const a = baseA + (Math.PI / 2) * k;
            waveState.projectiles.push({
              enemyProj: true, x: pt.x, y: pt.y,
              vx: Math.cos(a) * 140, vy: Math.sin(a) * 140,
              dmg: Math.max(10, Math.round(8 + state.wave * 0.8)),
              sprite: 'ebullet', life: 2.6, hitSet: new Set()
            });
          }
        }
        if (pt.life <= 0) env.portals.splice(i, 1);
      }
    }
  }

  if (state.stats.gimmicks.has('stomach_med')) {
    waveState.stomachDrainAcc += dt;
    if (waveState.stomachDrainAcc >= 1.0) {
      waveState.stomachDrainAcc -= 1.0;
      if (p.hp > 1) p.hp -= 1;
    }
  }
  const hasDeathHaste = state.stats.gimmicks.has('death_sentence') || state.stats.gimmicks.has('reaper_touch');
  const lowHpMult = hasDeathHaste ? (1 + (1 - clamp(p.hp / p.maxHp, 0, 1)) * 0.65) : 1.0;

  waveState.runtimeWeapons.forEach(rw => {
    if (rw.swingT > 0) rw.swingT -= dt;
    rw.cdTimer -= dt * (p.hasteT > 0 ? 1.30 : 1.0) * lowHpMult;
    if (rw.cdTimer <= 0) fireWeapon(rw);
  });

  waveState.allies.forEach((al, idx) => {
    al.animT += dt * 7;
    al.cdTimer -= dt;
    const target = findNearestEnemy(al.x, al.y, 290);
    if (al.style === 'heal') {
      const followAng = performance.now() * 0.0014 + idx * 1.7;
      const gx = p.x + Math.cos(followAng) * 34, gy = p.y + Math.sin(followAng) * 34;
      const da = Math.atan2(gy - al.y, gx - al.x);
      if (Math.hypot(gx - al.x, gy - al.y) > 8) {
        al.x = clamp(al.x + Math.cos(da) * al.spd * dt, ARENA_L + 12, ARENA_R - 12);
        al.y = clamp(al.y + Math.sin(da) * al.spd * dt, ARENA_T + 12, ARENA_B - 12);
      }
      if (al.cdTimer <= 0) {
        al.cdTimer = al.cd;
        p.hp = Math.min(p.maxHp, p.hp + al.heal);
        waveState.waveHealGained += al.heal;
        addFloatText(p.x, p.y - 18, `+${al.heal}`, '#4ade80');
        waveState.slashes.push({ x: al.x, y: al.y, ang: 0, r: al.rng * 0.7, vfxType: 'shockwave', life: 0.22, maxLife: 0.22 });
        waveState.enemies.forEach(e => {
          if (e.hp > 0 && Math.hypot(e.x - al.x, e.y - al.y) <= al.rng) {
            damageEnemy(e, al.dmg, 0.1, al.id, { kb: al.kb || 14 });
          }
        });
      }
    } else if (target) {
      const dist = Math.hypot(target.x - al.x, target.y - al.y);
      const ang = Math.atan2(target.y - al.y, target.x - al.x);
      const wantDist = al.style === 'melee' ? (al.rng * 0.65) : (al.rng * 0.72);
      if (dist > wantDist) {
        al.x = clamp(al.x + Math.cos(ang) * al.spd * dt, ARENA_L + 12, ARENA_R - 12);
        al.y = clamp(al.y + Math.sin(ang) * al.spd * dt, ARENA_T + 12, ARENA_B - 12);
      }
      if (al.cdTimer <= 0 && dist <= al.rng + target.r + 14) {
        al.cdTimer = al.cd;
        if (al.style === 'melee') {
          hooks.sfx.slash();
          const finalD = (al.bossBonus && target.isBoss) ? al.dmg * al.bossBonus : al.dmg;
          waveState.slashes.push({ x: target.x, y: target.y, ang, r: al.rng, vfxType: 'slash', life: 0.16, maxLife: 0.16 });
          damageEnemy(target, finalD, 0.18, al.id, { kb: 10, elem: al.elem });
        } else {
          hooks.sfx.shoot();
          const cnt = al.cnt || 1;
          for (let k = 0; k < cnt; k++) {
            if (waveState.projectiles.length > 95) break;
            const off = cnt === 1 ? 0 : ((k / (cnt - 1)) - 0.5) * 0.28;
            const a = ang + off;
            waveState.projectiles.push({
              x: al.x, y: al.y, vx: Math.cos(a) * 290, vy: Math.sin(a) * 290,
              dmg: al.dmg, crit: 0.16, wid: al.id, elem: al.elem,
              homing: al.homing, explode: al.explode || 0, necro: al.necro,
              sprite: al.vfx || 'arrow', pierce: al.pierce || 0,
              life: 1.4, hitSet: new Set()
            });
          }
        }
      }
    } else {
      const followAng = performance.now() * 0.0012 + idx * 1.3;
      const gx = p.x + Math.cos(followAng) * 44, gy = p.y + Math.sin(followAng) * 44;
      const da = Math.atan2(gy - al.y, gx - al.x);
      if (Math.hypot(gx - al.x, gy - al.y) > 10) {
        al.x = clamp(al.x + Math.cos(da) * al.spd * dt, ARENA_L + 12, ARENA_R - 12);
        al.y = clamp(al.y + Math.sin(da) * al.spd * dt, ARENA_T + 12, ARENA_B - 12);
      }
    }
  });

  const hasBlackhole = state.stats.gimmicks.has('blackhole');
  let bossRef = null;

  for (let i = waveState.enemies.length - 1; i >= 0; i--) {
    const e = waveState.enemies[i];
    if (e.hp <= 0) { waveState.enemies.splice(i, 1); continue; }
    if (e.isBoss) bossRef = e;
    e.animT += dt * 6;
    if (e.hitFlash > 0) e.hitFlash -= dt;
    if (e.chillT > 0) e.chillT -= dt;
    if (e.burnT > 0) {
      e.burnT -= dt; e.hp -= e.burnDps * dt;
      recordDamage(e.burnWid, e.burnDps * dt, e.hp <= 0);
      if (e.hp <= 0) { onEnemyKilled(e); waveState.enemies.splice(i, 1); continue; }
    }
    if (e.poisonT > 0) {
      e.poisonT -= dt; e.hp -= e.poisonDps * dt;
      recordDamage(e.poisonWid, e.poisonDps * dt, e.hp <= 0);
      if (e.hp <= 0) { onEnemyKilled(e); waveState.enemies.splice(i, 1); continue; }
    }

    const ang = Math.atan2(p.y - e.y, p.x - e.x);
    const spdMult = e.chillT > 0 ? 0.58 : 1.0;
    const dist = Math.hypot(p.x - e.x, p.y - e.y);

    if (hasBlackhole && !e.isBoss && dist > 62 && dist < 170) {
      e.x = clamp(e.x + Math.cos(ang) * 42 * dt, ARENA_L + e.r, ARENA_R - e.r);
      e.y = clamp(e.y + Math.sin(ang) * 42 * dt, ARENA_T + e.r, ARENA_B - e.r);
    }

    if (e.isBoss) {
      if (!e.phase2 && e.hp <= e.maxHp * 0.5) {
        e.phase2 = true;
        e.spd *= 1.25;
        e.bossPatternT = 0.8;
        shakeT = 0.25; shakeMag = 3.5;
        hooks.sfx.boss();
        hooks.showToast('🔥 보스 2페이즈 각성! 패턴이 빨라지고 증원이 출현합니다!', 2200);
        for (let m = 0; m < 3 && waveState.enemies.length < 30; m++) {
          spawnEnemy(state.wave >= 10 ? 'goblin' : 'bat');
        }
      }
      const moveFactor = dist > 110 ? 1.0 : 0.45;
      e.x = clamp(e.x + Math.cos(ang) * e.spd * spdMult * moveFactor * dt, ARENA_L + e.r, ARENA_R - e.r);
      e.y = clamp(e.y + Math.sin(ang) * e.spd * spdMult * moveFactor * dt, ARENA_T + e.r, ARENA_B - e.r);

      e.bossPatternT -= dt;
      if (e.bossPatternT <= 0) {
        triggerBossPattern(e, p);
        e.bossPatternT = e.phase2 ? 2.1 : 3.0;
      }
    } else if (e.typeKey === 'boar' && !e.isGolden) {
      if (e.chargeState === 'chase') {
        e.chargeCd -= dt;
        e.x = clamp(e.x + Math.cos(ang) * e.spd * spdMult * dt, ARENA_L + e.r, ARENA_R - e.r);
        e.y = clamp(e.y + Math.sin(ang) * e.spd * spdMult * dt, ARENA_T + e.r, ARENA_B - e.r);
        if (e.chargeCd <= 0 && dist < 210 && dist > 32) {
          e.chargeState = 'windup';
          e.chargeT = 0.65;
          e.chargeAng = ang;
          e.chargeDist = 195;
          e.chargeTraveled = 0;
          hooks.sfx.hit();
        }
      } else if (e.chargeState === 'windup') {
        e.chargeT -= dt;
        if (e.chargeT <= 0) {
          e.chargeState = 'dash';
          e.chargeTraveled = 0;
          hooks.sfx.rush();
        }
      } else if (e.chargeState === 'dash') {
        const dashSpd = Math.max(360, e.spd * 5.2) * spdMult;
        const step = Math.min(dashSpd * dt, Math.max(0, (e.chargeDist || 195) - e.chargeTraveled));
        const nx = e.x + Math.cos(e.chargeAng) * step;
        const ny = e.y + Math.sin(e.chargeAng) * step;
        const hitWall = (nx <= ARENA_L + e.r || nx >= ARENA_R - e.r || ny <= ARENA_T + e.r || ny >= ARENA_B - e.r);
        e.x = clamp(nx, ARENA_L + e.r, ARENA_R - e.r);
        e.y = clamp(ny, ARENA_T + e.r, ARENA_B - e.r);
        e.chargeTraveled += step;
        if (hitWall || e.chargeTraveled >= (e.chargeDist || 195) - 0.5) {
          e.chargeState = 'recover';
          e.chargeT = 0.72;
        }
      } else if (e.chargeState === 'recover') {
        e.chargeT -= dt;
        if (e.chargeT <= 0) {
          e.chargeState = 'chase';
          e.chargeCd = 4.2;
        }
      }
    } else if (e.et.ranged && dist < 165 && !e.isGolden) {
      e.shootT -= dt;
      if (e.shootT <= 0) {
        e.shootT = e.isElite ? 1.7 : 2.3;
        waveState.projectiles.push({
          enemyProj: true, x: e.x, y: e.y,
          vx: Math.cos(ang) * 165, vy: Math.sin(ang) * 165,
          dmg: e.dmg, sprite: 'ebullet', life: 2.4, hitSet: new Set()
        });
      }
    } else {
      e.x = clamp(e.x + Math.cos(ang) * e.spd * spdMult * dt, ARENA_L + e.r, ARENA_R - e.r);
      e.y = clamp(e.y + Math.sin(ang) * e.spd * spdMult * dt, ARENA_T + e.r, ARENA_B - e.r);
    }

    if (dist < e.r + 10) hurtPlayer(e.dmg);
  }

  for (let i = waveState.projectiles.length - 1; i >= 0; i--) {
    const pr = waveState.projectiles[i];
    pr.life -= dt;
    if (pr.life <= 0) { waveState.projectiles.splice(i, 1); continue; }

    if (pr.orbit && !pr.enemyProj) {
      pr.orbitAng += 5.0 * dt;
      pr.x = p.x + Math.cos(pr.orbitAng) * (pr.orbitR || 68);
      pr.y = p.y + Math.sin(pr.orbitAng) * (pr.orbitR || 68);
      pr.vx = -Math.sin(pr.orbitAng) * 200;
      pr.vy = Math.cos(pr.orbitAng) * 200;
    } else {
      if (pr.homing && !pr.enemyProj) {
        const hm = findNearestEnemy(pr.x, pr.y, 150);
        if (hm) {
          const spd = Math.hypot(pr.vx, pr.vy);
          const ta = Math.atan2(hm.y - pr.y, hm.x - pr.x);
          pr.vx = pr.vx * 0.88 + Math.cos(ta) * spd * 0.12;
          pr.vy = pr.vy * 0.88 + Math.sin(ta) * spd * 0.12;
        }
      }
      if (pr.boomerang) {
        pr.returnT -= dt;
        if (pr.returnT <= 0) {
          const ang = Math.atan2(p.y - pr.y, p.x - pr.x);
          pr.vx = Math.cos(ang) * 290; pr.vy = Math.sin(ang) * 290;
          if (Math.hypot(p.x - pr.x, p.y - pr.y) < 16) { waveState.projectiles.splice(i, 1); continue; }
        }
      }
      pr.x += pr.vx * dt; pr.y += pr.vy * dt;
      if (pr.x < ARENA_L - 18 || pr.x > ARENA_R + 18 || pr.y < ARENA_T - 18 || pr.y > ARENA_B + 18) {
        if (!pr.boomerang) { waveState.projectiles.splice(i, 1); continue; }
      }
    }

    if (pr.enemyProj) {
      if (Math.hypot(p.x - pr.x, p.y - pr.y) < 11) {
        hurtPlayer(pr.dmg);
        waveState.projectiles.splice(i, 1);
      }
      continue;
    }

    for (const e of waveState.enemies) {
      if (e.hp <= 0 || pr.hitSet.has(e)) continue;
      if (Math.hypot(e.x - pr.x, e.y - pr.y) <= e.r + 8) {
        pr.hitSet.add(e);
        damageEnemy(e, pr.dmg, pr.crit, pr.wid, { kb: 3, elem: pr.elem, slow: pr.slow, necro: pr.necro });
        if (pr.explode) {
          waveState.slashes.push({ x: pr.x, y: pr.y, ang: 0, r: pr.explode, vfxType: 'shockwave', life: 0.18, maxLife: 0.18 });
          for (const ae of waveState.enemies) {
            if (ae !== e && ae.hp > 0 && Math.hypot(ae.x - pr.x, ae.y - pr.y) <= pr.explode) {
              damageEnemy(ae, pr.dmg * 0.55, 0, pr.wid, { elem: pr.elem });
            }
          }
        }
        if (pr.pierce > 0) pr.pierce--;
        else { waveState.projectiles.splice(i, 1); break; }
      }
    }
  }

  for (let i = waveState.slashes.length - 1; i >= 0; i--) {
    waveState.slashes[i].life -= dt;
    if (waveState.slashes[i].life <= 0) waveState.slashes.splice(i, 1);
  }

  const magnetRange = (waveState.feverMode ? 120 : 76) + (state.stats.gimmicks.has('magnet') ? 45 : 0);
  for (let i = waveState.drops.length - 1; i >= 0; i--) {
    const dr = waveState.drops[i];
    dr.life -= dt;
    if (dr.life <= 0) { waveState.drops.splice(i, 1); continue; }
    const dist = Math.hypot(p.x - dr.x, p.y - dr.y);
    if (dist < magnetRange) {
      const pull = Math.min(260, 140 + (magnetRange - dist) * 2.2);
      const a = Math.atan2(p.y - dr.y, p.x - dr.x);
      dr.x += Math.cos(a) * pull * dt;
      dr.y += Math.sin(a) * pull * dt;
    }
    if (dist < 16) {
      if (dr.kind === 'coin') {
        state.gold += dr.val;
        waveState.waveGold += dr.val;
        hooks.sfx.coin();
        addFloatText(dr.x, dr.y - 8, `+${dr.val}G`, '#facc15');
      } else if (dr.kind === 'meat') {
        const before = p.hp;
        p.hp = Math.min(p.maxHp, p.hp + dr.val);
        const healed = Math.max(0, Math.round(p.hp - before));
        waveState.waveHealGained += healed;
        hooks.sfx.buy();
        addFloatText(dr.x, dr.y - 8, `+${healed || dr.val} HP`, '#4ade80');
      }
      waveState.drops.splice(i, 1);
    }
  }

  for (let i = waveState.floats.length - 1; i >= 0; i--) {
    const fl = waveState.floats[i];
    fl.y -= 24 * dt;
    fl.life -= dt;
    if (fl.life <= 0) waveState.floats.splice(i, 1);
  }

  // 상단 전투 HUD & 웨이브 타임라인 바 갱신
  if ($('hudHpText')) $('hudHpText').textContent = `${Math.max(0, Math.round(p.hp))}/${p.maxHp}`;
  if ($('hudHpBar')) $('hudHpBar').style.width = `${clamp((p.hp / Math.max(1, p.maxHp)) * 100, 0, 100)}%`;
  if ($('hudBuffBadge')) $('hudBuffBadge').classList.toggle('hidden', p.hasteT <= 0);
  if ($('hudWave')) $('hudWave').textContent = waveState.feverMode ? `W${state.wave} 💰피버` : `W${state.wave}/${MAX_WAVES}`;
  if ($('hudTimer')) $('hudTimer').textContent = `${Math.max(0, Math.ceil(waveState.timer))}s · ${waveState.biome.name}`;
  if ($('hudGold')) $('hudGold').textContent = state.gold;

  const progressPct = clamp(((waveState.maxTimer - waveState.timer) / Math.max(1, waveState.maxTimer)) * 100, 0, 100);
  if ($('hudWaveProgress')) $('hudWaveProgress').style.width = `${progressPct}%`;
  if ($('hudShrineMarker')) $('hudShrineMarker').classList.toggle('hidden', !wCfg.shrine || waveState.feverMode);
  if ($('hudRushMarker')) $('hudRushMarker').classList.toggle('hidden', !wCfg.rushAt || waveState.feverMode);

  const bossWrap = $('bossBarWrap');
  if (bossWrap) {
    if (bossRef && bossRef.hp > 0) {
      bossWrap.classList.remove('hidden');
      if ($('bossNameText')) $('bossNameText').textContent = bossRef.phase2 ? `🔥 ${bossRef.et.name} (2페이즈)` : bossRef.et.name;
      if ($('bossHpText')) $('bossHpText').textContent = `${Math.max(0, Math.ceil(bossRef.hp))}/${bossRef.maxHp}`;
      if ($('bossHpBar')) $('bossHpBar').style.width = `${clamp((bossRef.hp / Math.max(1, bossRef.maxHp)) * 100, 0, 100)}%`;
    } else {
      bossWrap.classList.add('hidden');
    }
  }
}

function renderBoardFloor(g, bm, biomeIdx) {
  const palettes = [
    { t1: '#4d7c3f', t2: '#426b36', bevel: '#315227', accent: '#65a34e', border: '#27401f' }, // 초원 보드
    { t1: '#c4a46c', t2: '#b5945c', bevel: '#8c7042', accent: '#d9bc86', border: '#6e542e' }, // 사막 보드
    { t1: '#59332e', t2: '#4a2925', bevel: '#331a18', accent: '#ea580c', border: '#291210' }, // 화산 보드
    { t1: '#372c4d', t2: '#2d2340', bevel: '#1e162e', accent: '#7c3aed', border: '#171024' }  // 심연 보드
  ];
  const pal = palettes[biomeIdx] || palettes[0];
  const TILE = 32;

  g.fillStyle = bm.wallLo;
  g.fillRect(0, 0, INT_W, INT_H);

  // 보드판 외곽 입체 테두리
  g.fillStyle = pal.border;
  g.fillRect(ARENA_L - 4, ARENA_T - 4, (ARENA_R - ARENA_L) + 8, (ARENA_B - ARENA_T) + 10);

  g.save();
  g.beginPath();
  g.rect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);
  g.clip();

  const cols = Math.ceil((ARENA_R - ARENA_L) / TILE);
  const rows = Math.ceil((ARENA_B - ARENA_T) / TILE);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tx = ARENA_L + c * TILE;
      const ty = ARENA_T + r * TILE;
      const isAlt = (r + c) % 2 === 1;
      g.fillStyle = isAlt ? pal.t2 : pal.t1;
      g.fillRect(tx, ty, TILE, TILE);

      // 타일 하단 입체 베벨 & 격자선
      g.fillStyle = pal.bevel;
      g.fillRect(tx, ty + TILE - 2, TILE, 2);
      g.fillStyle = 'rgba(0,0,0,0.08)';
      g.fillRect(tx + TILE - 1, ty, 1, TILE);

      // 결정론적 도트 소품 (프레임 드랍 없는 디오라마 디테일)
      const h = ((c * 37 + r * 73 + biomeIdx * 19) % 17);
      if (h === 1) {
        g.fillStyle = pal.accent;
        g.fillRect(tx + 8, ty + 10, 4, 2);
        g.fillRect(tx + 10, ty + 8, 2, 6);
      } else if (h === 5) {
        g.fillStyle = biomeIdx === 2 ? '#fb923c' : pal.accent;
        g.fillRect(tx + 18, ty + 18, 4, 4);
      } else if (h === 11 && biomeIdx === 0) {
        g.fillStyle = '#fef08a';
        g.fillRect(tx + 12, ty + 14, 3, 3);
      }
    }
  }
  g.restore();

  g.strokeStyle = waveState.feverMode ? '#facc15' : bm.wall;
  g.lineWidth = waveState.feverMode ? 4 : 2;
  g.strokeRect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);
}

function renderBattle() {
  if (!bCtx) return;
  const g = bCtx;
  const bm = waveState.biome || BIOMES[0];
  g.save();
  if (shakeT > 0) g.translate((Math.random() - 0.5) * shakeMag * 2, (Math.random() - 0.5) * shakeMag * 2);

  renderBoardFloor(g, bm, waveState.biomeIdx || 0);

  if (waveState.feverMode) {
    g.fillStyle = 'rgba(250, 204, 21, 0.10)';
    g.fillRect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);
  }

  // 심연 포탈 렌더링 (심연 바이옴 기믹)
  if (waveState.envState && waveState.envState.portals.length) {
    const t = performance.now() * 0.006;
    waveState.envState.portals.forEach(pt => {
      g.save();
      g.beginPath();
      g.arc(pt.x, pt.y, 18 + Math.sin(t) * 2.5, 0, Math.PI * 2);
      g.fillStyle = 'rgba(124, 58, 237, 0.35)';
      g.fill();
      g.lineWidth = 2.5;
      g.strokeStyle = '#c084fc';
      g.stroke();
      g.beginPath();
      g.arc(pt.x, pt.y, 8, 0, Math.PI * 2);
      g.fillStyle = '#1e1b4b';
      g.fill();
      g.restore();
    });
  }

  waveState.hazards.forEach(hz => {
    g.save();
    if (!hz.exploded) {
      const prog = 1 - clamp(hz.delay / hz.maxDelay, 0, 1);
      g.beginPath();
      g.arc(hz.x, hz.y, hz.r, 0, Math.PI * 2);
      g.fillStyle = `rgba(225, 29, 72, ${0.14 + prog * 0.28})`;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = '#f43f5e';
      g.stroke();

      g.beginPath();
      g.arc(hz.x, hz.y, Math.max(2, hz.r * prog), 0, Math.PI * 2);
      g.strokeStyle = '#fde047';
      g.lineWidth = 1.5;
      g.stroke();
    } else {
      const alpha = clamp(hz.fadeT / 0.24, 0, 1);
      g.beginPath();
      g.arc(hz.x, hz.y, hz.r * 1.08, 0, Math.PI * 2);
      g.fillStyle = `rgba(251, 146, 60, ${alpha * 0.75})`;
      g.fill();
    }
    g.restore();
  });

  if (waveState.shrine && !waveState.shrine.captured) {
    const sh = waveState.shrine;
    const ratio = clamp(sh.progress / sh.reqTime, 0, 1);
    g.save();
    g.beginPath();
    g.arc(sh.x, sh.y, sh.r, 0, Math.PI * 2);
    g.fillStyle = ratio > 0 ? 'rgba(56, 189, 248, 0.22)' : 'rgba(250, 204, 21, 0.14)';
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = ratio > 0 ? '#38bdf8' : '#facc15';
    g.stroke();

    if (ratio > 0) {
      g.beginPath();
      g.moveTo(sh.x, sh.y);
      g.arc(sh.x, sh.y, sh.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      g.closePath();
      g.fillStyle = 'rgba(56, 189, 248, 0.35)';
      g.fill();
    }
    const shSpr = SpriteEngine.getCharSprite('drop_shrine');
    g.drawImage(shSpr, Math.round(sh.x - 12), Math.round(sh.y - 12), 24, 24);
    g.restore();
  }

  waveState.drops.forEach(dr => {
    const key = dr.kind === 'coin' ? 'drop_coin' : dr.kind === 'meat' ? 'drop_meat' : 'drop_chest';
    const spr = SpriteEngine.getCharSprite(key);
    g.drawImage(spr, Math.round(dr.x - 10), Math.round(dr.y - 10), 20, 20);
  });

  waveState.slashes.forEach(sl => {
    const progress = 1 - (sl.life / sl.maxLife);
    const alpha = clamp(sl.life / sl.maxLife, 0, 1);
    const vfxImg = VFX_SPRITES[sl.vfxType] || VFX_SPRITES.slash;

    g.save();
    g.globalAlpha = alpha * 0.92;
    g.translate(Math.round(sl.x), Math.round(sl.y));

    if (sl.vfxType === 'shockwave') {
      const sz = Math.round(sl.r * (0.75 + progress * 1.15));
      g.drawImage(vfxImg, -Math.round(sz / 2), -Math.round(sz / 2), sz, sz);
    } else {
      g.rotate(sl.ang + (progress - 0.5) * 0.7);
      const sz = Math.round(sl.r * (0.95 + progress * 0.45));
      g.drawImage(vfxImg, -Math.round(sz / 2), -Math.round(sz / 2), sz, sz);
    }
    g.restore();
  });

  waveState.enemies.forEach(e => {
    const frameKey = e.et.frames[Math.floor(e.animT) % e.et.frames.length];
    let spr = SpriteEngine.getCharSprite(frameKey);
    if (e.hitFlash > 0) spr = SpriteEngine.getWhiteSilhouette(spr);
    else spr = getSafeCutoutSprite(spr);
    const sz = e.isBoss ? 50 : (e.isElite ? 32 : 24);

    // 페이퍼 미니어처 바닥 그림자
    g.fillStyle = 'rgba(0, 0, 0, 0.32)';
    g.beginPath();
    g.ellipse(e.x, e.y + sz * 0.42, sz * 0.38, sz * 0.16, 0, 0, Math.PI * 2);
    g.fill();

    if (e.isElite || e.isGolden || (e.isBoss && e.phase2)) {
      g.save();
      g.beginPath();
      g.arc(e.x, e.y, sz * 0.58, 0, Math.PI * 2);
      g.strokeStyle = e.isGolden ? '#facc15' : '#ef4444';
      g.lineWidth = e.isBoss ? 3 : 2;
      g.stroke();
      g.restore();
    }

    if (e.typeKey === 'boar' && e.chargeState === 'windup') {
      const endPt = calcBoarWarningEnd(e);
      g.save();
      g.strokeStyle = 'rgba(239, 68, 68, 0.78)';
      g.lineWidth = 4;
      g.setLineDash([8, 5]);
      g.beginPath();
      g.moveTo(e.x, e.y);
      g.lineTo(endPt.x, endPt.y);
      g.stroke();
      g.fillStyle = '#ef4444';
      g.beginPath();
      g.arc(endPt.x, endPt.y, 4, 0, Math.PI * 2);
      g.fill();
      g.restore();
    } else if (e.typeKey === 'boar' && e.chargeState === 'dash') {
      for (let t = 1; t <= 2; t++) {
        g.save();
        g.globalAlpha = 0.35 / t;
        g.drawImage(spr, Math.round(e.x - Math.cos(e.chargeAng) * t * 14 - sz / 2), Math.round(e.y - Math.sin(e.chargeAng) * t * 14 - sz / 2), sz, sz);
        g.restore();
      }
    }

    const jx = (e.typeKey === 'boar' && e.chargeState === 'windup') ? (Math.sin(performance.now() * 0.08) * 2.2) : 0;
    const jy = (e.typeKey === 'boar' && e.chargeState === 'windup') ? (Math.cos(performance.now() * 0.09) * 1.5) : 0;
    g.drawImage(spr, Math.round(e.x + jx - sz / 2), Math.round(e.y + jy - sz / 2), sz, sz);

    if (e.typeKey === 'boar' && e.chargeState === 'windup') {
      g.font = 'bold 14px monospace';
      g.textAlign = 'center';
      g.fillStyle = '#1a1412';
      g.fillText('!', Math.round(e.x) + 1, Math.round(e.y - sz / 2 - 7));
      g.fillStyle = '#fde047';
      g.fillText('!', Math.round(e.x), Math.round(e.y - sz / 2 - 8));
    }

    if (!e.isBoss && (e.isElite || e.hp < e.maxHp)) {
      const bw = e.isElite ? 28 : 20;
      g.fillStyle = '#120d0b';
      g.fillRect(Math.round(e.x - bw / 2), Math.round(e.y + sz / 2 + 2), bw, 3);
      g.fillStyle = e.isElite ? '#f59e0b' : '#ef4444';
      g.fillRect(Math.round(e.x - bw / 2), Math.round(e.y + sz / 2 + 2), Math.max(1, Math.round(bw * clamp(e.hp / e.maxHp, 0, 1))), 3);
    }
  });

  waveState.allies.forEach(al => {
    const spr = getSafeCutoutSprite(SpriteEngine.getItemSprite(al.id));
    const bob = Math.sin(al.animT) * 1.8;
    const sz = al.allyType === 'mini_skel' ? 18 : 24;
    g.save();
    g.fillStyle = 'rgba(0, 0, 0, 0.30)';
    g.beginPath();
    g.ellipse(al.x, al.y + sz * 0.40, sz * 0.36, sz * 0.14, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(al.x, al.y + sz * 0.35, sz * 0.45, 0, Math.PI * 2);
    g.strokeStyle = al.col || '#38bdf8';
    g.lineWidth = 2;
    g.stroke();
    g.drawImage(spr, Math.round(al.x - sz / 2), Math.round(al.y + bob - sz / 2), sz, sz);
    g.restore();
  });

  const p = state.player;
  if (!(p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0)) {
    const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
    const spr = getSafeCutoutSprite(SpriteEngine.getCharSprite(ch.spriteKey));
    const bob = p.moving ? Math.sin(p.walkT) * 2 : 0;
    g.fillStyle = 'rgba(0, 0, 0, 0.35)';
    g.beginPath();
    g.ellipse(p.x, p.y + 11, 10, 4, 0, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.translate(Math.round(p.x), Math.round(p.y + bob));
    if (p.facing < 0) g.scale(-1, 1);
    g.drawImage(spr, -13, -13, 26, 26);
    g.restore();
  }

  waveState.runtimeWeapons.slice(0, 6).forEach((rw, idx) => {
    const a = (Math.PI * 2 / Math.max(1, Math.min(6, waveState.runtimeWeapons.length))) * idx;
    const wx = p.x + Math.cos(a) * 20;
    const wy = p.y + Math.sin(a) * 20;
    const rawW = SpriteEngine.getItemSprite(rw.id);
    const wSpr = getCombatOutlinedSprite(rawW);

    const cells = getRotatedCells(rw.def?.shape || '1x1', 0);
    const maxCells = Math.max(
      Math.max(...cells.map(c => c[0])) + 1,
      Math.max(...cells.map(c => c[1])) + 1
    );
    const longSide = maxCells >= 3 ? 42 : (maxCells === 2 ? 34 : 24);
    const aspect = (wSpr.width || 16) / Math.max(1, wSpr.height || 16);
    const dw = aspect >= 1 ? longSide : Math.max(14, Math.round(longSide * aspect));
    const dh = aspect >= 1 ? Math.max(14, Math.round(longSide / aspect)) : longSide;

    g.save();
    g.translate(Math.round(wx), Math.round(wy));
    if (rw.swingT > 0) g.rotate(rw.swingAngle + Math.PI / 4);
    g.drawImage(wSpr, -Math.round(dw / 2), -Math.round(dh / 2), dw, dh);
    g.restore();
  });

  // 투사체 렌더링
  waveState.projectiles.forEach(pr => {
    const spr = VFX_SPRITES[pr.sprite] || VFX_SPRITES.arrow;
    const sz = pr.enemyProj ? 14 : (pr.sprite === 'beam' ? 22 : 16);
    g.save();
    g.translate(Math.round(pr.x), Math.round(pr.y));
    if (pr.sprite === 'spin' || pr.boomerang) g.rotate(performance.now() * 0.015);
    else g.rotate(Math.atan2(pr.vy, pr.vx));
    g.drawImage(spr, -Math.round(sz / 2), -Math.round(sz / 2), sz, sz);
    g.restore();
  });

  // 사막 모래바람 시각 이펙트
  if (waveState.biomeIdx === 1 && waveState.envState && waveState.envState.windT > 0) {
    const t = performance.now() * 0.45 * waveState.envState.windDir;
    g.save();
    g.strokeStyle = 'rgba(254, 240, 138, 0.42)';
    g.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      const sx = ARENA_L + ((((i * 97 + t) % (ARENA_R - ARENA_L)) + (ARENA_R - ARENA_L)) % (ARENA_R - ARENA_L));
      const sy = ARENA_T + ((i * 53) % (ARENA_B - ARENA_T));
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx + waveState.envState.windDir * 24, sy);
      g.stroke();
    }
    g.restore();
  }

  // 만화풍 굵은 외곽선 타격 팝업
  g.textAlign = 'center';
  waveState.floats.forEach(fl => {
    g.font = fl.isBig ? 'bold 13px Galmuri11, monospace' : 'bold 11px Galmuri11, monospace';
    g.lineWidth = fl.isBig ? 3.5 : 2.5;
    g.strokeStyle = '#1a1412';
    g.strokeText(fl.text, Math.round(fl.x), Math.round(fl.y));
    g.fillStyle = fl.color;
    g.fillText(fl.text, Math.round(fl.x), Math.round(fl.y));
  });

  if (joy.active) {
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 2;
    g.beginPath(); g.arc(joy.sx, joy.sy, 28, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath(); g.arc(joy.cx, joy.cy, 11, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

function battleLoop(ts) {
  if (state.phase !== 'BATTLE') return;
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (!state.paused) {
    updateBattle(dt);
    renderBattle();
  }
  battleRaf = requestAnimationFrame(battleLoop);
}