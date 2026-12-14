import { MAX_WAVES, ITEMS_BY_ID, ENEMY_TYPES, BIOMES, CHARACTERS, getRotatedCells } from './data.js';
import { SpriteEngine, VFX_SPRITES, drawSpriteFit } from './sprites.js';
import {
  state, clamp, getEquippedWeapons, recalcStats, rollShop,
  savePrepCheckpoint
} from './bag-shop.js';

const $ = id => document.getElementById(id);

export const INT_W = 216;
export const INT_H = 384;
const ARENA_L = 10, ARENA_R = 206, ARENA_T = 48, ARENA_B = 368;

let bCtx = null;
let battleRaf = null, lastTs = 0, hitStop = 0, shakeT = 0, shakeMag = 0;

export const keys = {};
export const joy = { active:false, id:null, sx:0, sy:0, cx:0, cy:0 };
export function resetJoy() { joy.active = false; joy.id = null; }

let waveState = {
  timer: 20, maxTimer: 20, spawnAcc: 0, waveGold: 0,
  bossSpawned: false, bossClearBonus: 0,
  damageTaken: 0, weaponKills: new Map(),
  runtimeWeapons: [], enemies: [], projectiles: [], slashes: [], drops: [], floats: [],
  spawnQueue: [], rushTimer: 0, shrineSpawned: false, biome: BIOMES[0]
};

let hooks = {
  setPhase: () => {},
  showToast: () => {},
  sfx: { hit:()=>{}, shoot:()=>{}, slash:()=>{}, coin:()=>{}, buy:()=>{}, merge:()=>{}, evolve:()=>{}, hurt:()=>{}, rush:()=>{}, boss:()=>{} },
  endGame: () => {}
};
export function bindCombatHooks(h) { hooks = { ...hooks, ...h }; }

export function resizeBattleCanvas() {
  const c = $('gameCanvas');
  c.width = INT_W; c.height = INT_H;
  bCtx = c.getContext('2d');
  bCtx.imageSmoothingEnabled = false;
}

export function stopBattleLoop() {
  if (battleRaf) { cancelAnimationFrame(battleRaf); battleRaf = null; }
}

function addFloatText(x, y, text, color = '#ffffff') {
  if (waveState.floats.length > 42) waveState.floats.shift();
  waveState.floats.push({ x, y, text, color, life:0.65, maxLife:0.65 });
}

function recordDamage(wid, dmg, killed = false) {
  if (!wid || dmg <= 0) return;
  const v = Math.round(dmg);
  state.waveDmgMap.set(wid, (state.waveDmgMap.get(wid) || 0) + v);
  state.totalRunDmgMap.set(wid, (state.totalRunDmgMap.get(wid) || 0) + v);
  if (killed) waveState.weaponKills.set(wid, (waveState.weaponKills.get(wid) || 0) + 1);
}

// 얇은 무기가 전투 캔버스(216x384)에서 실선처럼 보이지 않도록 1px 어두운 외곽선 보정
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

function buildWavePlan(wave) {
  const isBoss = wave % 5 === 0;
  const dur = isBoss ? 35 : Math.min(28, 16 + Math.floor(wave * 0.6));
  const total = 10 + wave * 4;
  const mix = [['slime', 0.4]];
  if (wave >= 2) mix.push(['bat', 0.25]);
  if (wave >= 3) mix.push(['boar', 0.2]);
  if (wave >= 4) mix.push(['skeleton', 0.2]);
  if (wave >= 6) mix.push(['goblin', 0.2]);
  return {
    dur,
    total,
    mix,
    boss: isBoss ? 'boss' : null,
    rushAt: wave >= 3 ? dur * 0.45 : 0,
    shrine: wave >= 2
  };
}

export function startWaveBattle() {
  const weapons = getEquippedWeapons();
  if (!weapons.length) { hooks.showToast('⚠️ 가방에 무기를 1개 이상 배치해야 출격할 수 있습니다!'); return; }

  recalcStats(true);
  state.paused = false;
  $('pauseOverlay').classList.add('hidden');
  state.waveDmgMap = new Map();

  const wCfg = buildWavePlan(state.wave);
  const biome = BIOMES[Math.min(BIOMES.length - 1, Math.floor((state.wave - 1) / 5))];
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

  waveState = {
    timer: wCfg.dur, maxTimer: wCfg.dur, spawnAcc: 0, waveGold: 0,
    bossSpawned: false, bossClearBonus: wCfg.boss ? (10 + state.wave) : 0,
    damageTaken: 0, weaponKills: new Map(), biome,
    runtimeWeapons: weapons.map((w, idx) => {
      const def = ITEMS_BY_ID[w.id];
      const sb = state.stats.slotBuffs.get(w.uid) || { dmgPct:0, cdrPct:0, crit:0, bonusProj:0 };
      const starMult = w.star === 1 ? 1.0 : (w.star === 2 ? 1.35 : 1.80);
      const classMult = def.style === 'melee' ? (ch.meleeMult || 1) : (ch.rangeMult || 1);
      const cdr = clamp(state.stats.cdrPct + sb.cdrPct, 0, 0.72);
      const effCd = Math.max(0.18, def.cd * (1 - cdr));
      return {
        uid: w.uid, id: w.id, star: w.star, def,
        cdTimer: (idx * 0.14) % effCd, effCd,
        dmg: def.dmg * starMult * classMult * (1 + state.stats.dmgPct + sb.dmgPct),
        crit: clamp(state.stats.crit + (def.crit || 0) + sb.crit, 0, 0.90),
        projCount: (def.cnt || 1) + state.stats.bonusProj + sb.bonusProj,
        swingT: 0, swingAngle: 0
      };
    }),
    enemies: [], projectiles: [], slashes: [], drops: [], floats: [],
    spawnQueue: q, rushTimer: wCfg.rushAt || 0, shrineSpawned: false
  };

  state.player.x = INT_W / 2; state.player.y = 208;
  state.player.invuln = 0.6; state.player.hasteT = 0; state.player.revived = false;
  resetJoy();

  const bossBar = $('bossBarWrap');
  if (bossBar) bossBar.classList.add('hidden');

  if (wCfg.boss) {
    spawnEnemy(wCfg.boss, true);
    waveState.bossSpawned = true;
    hooks.sfx.boss();
    hooks.showToast(`⚠️ W${state.wave} 보스 출현! 처치 시 웨이브 즉시 클리어!`);
  } else {
    for (let i = 0; i < Math.min(3, waveState.spawnQueue.length); i++) spawnFromWaveQueue();
  }

  hooks.setPhase('BATTLE');
  lastTs = performance.now();
  battleRaf = requestAnimationFrame(battleLoop);
}

function spawnFromWaveQueue() {
  if (!waveState.spawnQueue.length) return;
  const typeKey = waveState.spawnQueue.pop();
  spawnEnemy(typeKey, false);
}

function spawnEnemy(typeKey, isBoss = false) {
  const et = ENEMY_TYPES[typeKey] || ENEMY_TYPES.slime;
  const wScale = 1 + (state.wave - 1) * 0.19;
  const edge = Math.floor(Math.random() * 4);
  let x = ARENA_L + 10, y = ARENA_T + 10;
  if (edge === 0) { x = ARENA_L + Math.random() * (ARENA_R - ARENA_L); y = ARENA_T + 6; }
  else if (edge === 1) { x = ARENA_L + Math.random() * (ARENA_R - ARENA_L); y = ARENA_B - 6; }
  else if (edge === 2) { x = ARENA_L + 6; y = ARENA_T + Math.random() * (ARENA_B - ARENA_T); }
  else { x = ARENA_R - 6; y = ARENA_T + Math.random() * (ARENA_B - ARENA_T); }

  const maxHp = Math.round(et.hp * wScale * (isBoss ? 1.15 : 1));
  waveState.enemies.push({
    typeKey, et, isBoss, x, y, vx:0, vy:0,
    hp: maxHp, maxHp, spd: et.spd * (1 + Math.min(0.32, (state.wave - 1) * 0.015)),
    dmg: Math.round(et.dmg * (1 + (state.wave - 1) * 0.12)),
    r: et.r, gold: et.gold || 2, hitFlash: 0, animT: Math.random() * 2,
    burnT: 0, burnDps: 0, burnWid: null,
    poisonT: 0, poisonDps: 0, poisonWid: null,
    chillT: 0, shootT: 1.5 + Math.random()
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

function damageEnemy(e, rawDmg, critChance, wid, opts = {}) {
  if (!e || e.hp <= 0) return;
  const isCrit = Math.random() < critChance;
  const dmg = Math.max(1, Math.round(rawDmg * (isCrit ? state.stats.critDmg : 1)));
  e.hp -= dmg; e.hitFlash = 0.09;
  const wasKilled = e.hp <= 0;
  recordDamage(wid, dmg, wasKilled);

  if (opts.kb && !e.isBoss) {
    const ang = Math.atan2(e.y - state.player.y, e.x - state.player.x);
    const kbAmt = (opts.kb * 0.28) * state.stats.knockback;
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
  addFloatText(e.x + (Math.random() * 8 - 4), e.y - e.r, isCrit ? `${dmg}!` : `${dmg}`, isCrit ? '#facc15' : '#ffffff');

  if (wasKilled) onEnemyKilled(e);
}

function onEnemyKilled(e) {
  state.kills++;
  const goldAmt = Math.max(1, Math.round(e.gold * (1 + state.stats.goldBonus)));
  waveState.drops.push({ kind:'coin', x:e.x, y:e.y, val:goldAmt, life:16 });
  if (Math.random() < 0.08 + state.stats.luck * 0.05) {
    waveState.drops.push({ kind:'meat', x:e.x + 5, y:e.y, val:Math.round(state.player.maxHp * 0.14), life:16 });
  }
  if (e.isBoss) {
    waveState.drops.push({ kind:'chest', x:e.x, y:e.y - 6, val:12 + state.wave, life:25 });
    shakeT = 0.28; shakeMag = 3.5; hitStop = 0.05;
    if (waveState.bossClearBonus > 0) {
      waveState.waveGold += waveState.bossClearBonus;
      state.gold += waveState.bossClearBonus;
      hooks.showToast(`🏆 보스 처치! 보너스 +${waveState.bossClearBonus}G & 웨이브 즉시 클리어!`);
      waveState.bossClearBonus = 0;
    }
    waveState.timer = 0;
  }
}

function fireWeapon(rw) {
  const def = rw.def;
  const effRange = def.rng * (1 + state.stats.rngPct);
  const target = findNearestEnemy(state.player.x, state.player.y, effRange + 28);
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
        x: cur.x, y: cur.y, ang: 0, r: 22, elem: def.elem,
        vfxType: def.vfx === 'orbital' ? 'orbital' : 'bolt', life: 0.16, maxLife: 0.16
      });
      let nxt = null, bestD = 75 * 75;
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
    for (let i = 0; i < cnt; i++) {
      const offset = cnt === 1 ? 0 : ((i / (cnt - 1)) - 0.5) * spread;
      const a = baseAng + offset;
      const spd = (def.spd || 220);
      waveState.projectiles.push({
        x: state.player.x, y: state.player.y,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        dmg: rw.dmg, crit: rw.crit, wid: rw.id, elem: def.elem, slow: def.slow,
        homing: def.homing, explode: def.explode,
        sprite: def.vfx || 'arrow',
        pierce: (def.pierce || 0) + state.stats.pierce,
        boomerang: def.style === 'boom', returnT: 0.38,
        life: def.style === 'boom' ? 1.15 : 1.35, hitSet: new Set()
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
    state.player.hp = 0;
    hooks.endGame(false);
  }
}

function finishWave() {
  stopBattleLoop();
  const clearGold = Math.round((7 + state.wave * 2) * (1 + state.stats.goldBonus));
  state.gold += clearGold;
  state.unlockPoints += 1;

  let topKillName = '없음', topKillVal = 0;
  for (const [wid, cnt] of waveState.weaponKills.entries()) {
    if (cnt > topKillVal && ITEMS_BY_ID[wid]) { topKillVal = cnt; topKillName = ITEMS_BY_ID[wid].name; }
  }
  const clearedWave = state.wave;
  const nextIsBoss = (clearedWave + 1) <= MAX_WAVES && ((clearedWave + 1) % 5 === 0);
  state.lastWaveReport = {
    clearedWave, clearGold, damageTaken: waveState.damageTaken,
    topKillName, topKillVal, nextIsBoss
  };

  if (state.wave >= MAX_WAVES) {
    state.saveData.archive.clears++;
    state.saveData.archive.totalKills += state.kills;
    hooks.endGame(true);
    return;
  }

  state.saveData.archive.bestWave = Math.max(state.saveData.archive.bestWave, state.wave);
  state.saveData.archive.totalKills += state.kills;
  state.wave++;
  if (clearedWave === 5 || clearedWave === 10 || clearedWave === 15) state.pendingMilestone = true;

  recalcStats(true);
  const healAmt = Math.round(state.player.maxHp * 0.22) + (state.stats.waveHeal || 0);
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + healAmt);
  rollShop(true);
  savePrepCheckpoint();
  hooks.setPhase('PREP');
  hooks.showToast(`🎉 W${clearedWave} 클리어! +${clearGold}G & 가방 확장 +1칸!`);
}

function updateBattle(dt) {
  if (hitStop > 0) { hitStop -= dt; return; }
  if (shakeT > 0) shakeT -= dt;

  waveState.timer -= dt;
  if (waveState.timer <= 0) { finishWave(); return; }

  const wCfg = buildWavePlan(state.wave);
  if (waveState.rushTimer > 0) {
    waveState.rushTimer -= dt;
    if (waveState.rushTimer <= 0) {
      const rushCnt = Math.min(4, waveState.spawnQueue.length);
      for (let i = 0; i < rushCnt; i++) spawnFromWaveQueue();
      if (rushCnt > 0) {
        hooks.sfx.rush();
        hooks.showToast('⚡ 적 증원 러시!');
      }
    }
  }

  if (!waveState.shrineSpawned && wCfg.shrine && waveState.timer <= waveState.maxTimer * 0.52) {
    waveState.shrineSpawned = true;
    waveState.drops.push({
      kind: 'shrine',
      x: clamp(state.player.x + (Math.random() > 0.5 ? 42 : -42), ARENA_L + 18, ARENA_R - 18),
      y: clamp(state.player.y + (Math.random() > 0.5 ? 36 : -36), ARENA_T + 18, ARENA_B - 18),
      val: 0, life: 18
    });
    hooks.showToast('🗿 투기장에 가속 성소가 나타났습니다!');
  }

  const spawnInterval = Math.max(0.28, (waveState.timer / Math.max(1, waveState.spawnQueue.length + 1)));
  waveState.spawnAcc += dt;
  while (waveState.spawnAcc >= spawnInterval && waveState.spawnQueue.length > 0 && waveState.enemies.length < 32) {
    waveState.spawnAcc -= spawnInterval;
    spawnFromWaveQueue();
  }

  const p = state.player;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.hasteT > 0) p.hasteT -= dt;

  let mx = 0, my = 0;
  if (keys['KeyW'] || keys['ArrowUp']) my -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) my += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
  if (joy.active) {
    const jdx = joy.cx - joy.sx, jdy = joy.cy - joy.sy, jl = Math.hypot(jdx, jdy);
    if (jl > 4) { mx = jdx / jl; my = jdy / jl; }
  } else if (mx !== 0 || my !== 0) {
    const l = Math.hypot(mx, my); mx /= l; my /= l;
  }

  const moveSpd = p.spd * (p.hasteT > 0 ? 1.38 : 1.0);
  p.x = clamp(p.x + mx * moveSpd * dt, ARENA_L + 6, ARENA_R - 6);
  p.y = clamp(p.y + my * moveSpd * dt, ARENA_T + 6, ARENA_B - 6);
  p.moving = (mx !== 0 || my !== 0);
  if (mx < -0.1) p.facing = -1;
  else if (mx > 0.1) p.facing = 1;
  if (p.moving) p.walkT += dt * 10;

  waveState.runtimeWeapons.forEach(rw => {
    if (rw.swingT > 0) rw.swingT -= dt;
    rw.cdTimer -= dt * (p.hasteT > 0 ? 1.30 : 1.0);
    if (rw.cdTimer <= 0) fireWeapon(rw);
  });

  let bossRef = null;
  for (let i = waveState.enemies.length - 1; i >= 0; i--) {
    const e = waveState.enemies[i];
    if (e.hp <= 0) { waveState.enemies.splice(i, 1); continue; }
    if (e.isBoss) bossRef = e;
    e.animT += dt * 6;
    if (e.hitFlash > 0) e.hitFlash -= dt;
    if (e.chillT > 0) e.chillT -= dt;
    if (e.burnT > 0) { e.burnT -= dt; e.hp -= e.burnDps * dt; recordDamage(e.burnWid, e.burnDps * dt, e.hp <= 0); if (e.hp <= 0) { onEnemyKilled(e); waveState.enemies.splice(i, 1); continue; } }
    if (e.poisonT > 0) { e.poisonT -= dt; e.hp -= e.poisonDps * dt; recordDamage(e.poisonWid, e.poisonDps * dt, e.hp <= 0); if (e.hp <= 0) { onEnemyKilled(e); waveState.enemies.splice(i, 1); continue; } }

    const ang = Math.atan2(p.y - e.y, p.x - e.x);
    const spdMult = e.chillT > 0 ? (state.stats.synLevels['빙결'] >= 2 ? 0.50 : 0.70) : 1.0;
    const dist = Math.hypot(p.x - e.x, p.y - e.y);

    if (e.et.ranged && dist < 85 && !e.isBoss) {
      e.shootT -= dt;
      if (e.shootT <= 0) {
        e.shootT = 2.3;
        waveState.projectiles.push({
          enemyProj: true, x: e.x, y: e.y,
          vx: Math.cos(ang) * 95, vy: Math.sin(ang) * 95,
          dmg: e.dmg, sprite: 'ebullet', life: 2.2, hitSet: new Set()
        });
      }
    } else {
      e.x = clamp(e.x + Math.cos(ang) * e.spd * spdMult * dt, ARENA_L + e.r, ARENA_R - e.r);
      e.y = clamp(e.y + Math.sin(ang) * e.spd * spdMult * dt, ARENA_T + e.r, ARENA_B - e.r);
    }

    if (dist < e.r + 6) hurtPlayer(e.dmg);
  }

  for (let i = waveState.projectiles.length - 1; i >= 0; i--) {
    const pr = waveState.projectiles[i];
    pr.life -= dt;
    if (pr.life <= 0) { waveState.projectiles.splice(i, 1); continue; }
    if (pr.homing && !pr.enemyProj) {
      const hm = findNearestEnemy(pr.x, pr.y, 90);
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
        pr.vx = Math.cos(ang) * 185; pr.vy = Math.sin(ang) * 185;
        if (Math.hypot(p.x - pr.x, p.y - pr.y) < 10) { waveState.projectiles.splice(i, 1); continue; }
      }
    }
    pr.x += pr.vx * dt; pr.y += pr.vy * dt;
    if (pr.x < ARENA_L - 12 || pr.x > ARENA_R + 12 || pr.y < ARENA_T - 12 || pr.y > ARENA_B + 12) {
      if (!pr.boomerang) { waveState.projectiles.splice(i, 1); continue; }
    }

    if (pr.enemyProj) {
      if (Math.hypot(p.x - pr.x, p.y - pr.y) < 7) {
        hurtPlayer(pr.dmg);
        waveState.projectiles.splice(i, 1);
      }
      continue;
    }

    for (const e of waveState.enemies) {
      if (e.hp <= 0 || pr.hitSet.has(e)) continue;
      if (Math.hypot(e.x - pr.x, e.y - pr.y) <= e.r + 5) {
        pr.hitSet.add(e);
        damageEnemy(e, pr.dmg, pr.crit, pr.wid, { kb: 3, elem: pr.elem, slow: pr.slow });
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

  for (let i = waveState.drops.length - 1; i >= 0; i--) {
    const dr = waveState.drops[i];
    dr.life -= dt;
    if (dr.life <= 0) { waveState.drops.splice(i, 1); continue; }
    const dist = Math.hypot(p.x - dr.x, p.y - dr.y);
    if (dist < 42) {
      const a = Math.atan2(p.y - dr.y, p.x - dr.x);
      dr.x += Math.cos(a) * 125 * dt; dr.y += Math.sin(a) * 125 * dt;
    }
    if (dist < 10) {
      if (dr.kind === 'coin') { state.gold += dr.val; waveState.waveGold += dr.val; hooks.sfx.coin(); addFloatText(p.x, p.y - 12, `+${dr.val}G`, '#facc15'); }
      else if (dr.kind === 'meat') { p.hp = Math.min(p.maxHp, p.hp + dr.val); hooks.sfx.coin(); addFloatText(p.x, p.y - 12, `+${dr.val}`, '#4ade80'); }
      else if (dr.kind === 'chest') { state.gold += dr.val; hooks.sfx.evolve(); addFloatText(p.x, p.y - 14, `보물상자 +${dr.val}G!`, '#fde047'); }
      else if (dr.kind === 'shrine') { p.hasteT = 5.0; hooks.sfx.evolve(); hooks.showToast('⚡ 가속 성소 발동! 5초간 이동·공격 속도 대폭 상승!'); }
      waveState.drops.splice(i, 1);
    }
  }

  for (let i = waveState.floats.length - 1; i >= 0; i--) {
    const fl = waveState.floats[i];
    fl.life -= dt; fl.y -= 18 * dt;
    if (fl.life <= 0) waveState.floats.splice(i, 1);
  }

  if ($('hudWave')) $('hudWave').textContent = `W${state.wave}/${MAX_WAVES}`;
  if ($('hudTimer')) $('hudTimer').textContent = `${Math.max(0, Math.ceil(waveState.timer))}s · ${waveState.biome.name.slice(0,2)}`;
  if ($('hudGold')) $('hudGold').textContent = state.gold;
  if ($('hudHpBar')) $('hudHpBar').style.width = `${clamp(p.hp / p.maxHp * 100, 0, 100)}%`;
  if ($('hudHpText')) $('hudHpText').textContent = `${Math.round(p.hp)}/${p.maxHp}`;

  const bossBar = $('bossBarWrap');
  if (bossBar) {
    if (bossRef) {
      bossBar.classList.remove('hidden');
      if ($('bossNameText')) $('bossNameText').textContent = bossRef.et.name;
      if ($('bossHpText')) $('bossHpText').textContent = `${Math.max(0, Math.round(bossRef.hp))}/${bossRef.maxHp}`;
      if ($('bossHpBar')) $('bossHpBar').style.width = `${clamp(bossRef.hp / bossRef.maxHp * 100, 0, 100)}%`;
    } else {
      bossBar.classList.add('hidden');
    }
  }
}

function renderBattle() {
  if (!bCtx) return;
  const g = bCtx;
  const bm = waveState.biome || BIOMES[0];
  g.save();
  if (shakeT > 0) g.translate((Math.random() - 0.5) * shakeMag * 2, (Math.random() - 0.5) * shakeMag * 2);

  g.fillStyle = bm.wallLo;
  g.fillRect(0, 0, INT_W, INT_H);
  g.fillStyle = bm.g1;
  g.fillRect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);
  g.strokeStyle = bm.wall;
  g.lineWidth = 2;
  g.strokeRect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);

  waveState.drops.forEach(dr => {
    const key = dr.kind === 'coin' ? 'drop_coin' : dr.kind === 'meat' ? 'drop_meat' : dr.kind === 'chest' ? 'drop_chest' : 'drop_shrine';
    const spr = SpriteEngine.getCharSprite(key);
    g.drawImage(spr, Math.round(dr.x - 8), Math.round(dr.y - 8));
  });

  // 검기(slash) 및 둔기 충격파(shockwave) 커스텀 VFX 확대·퍼짐 연출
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
    const sz = e.isBoss ? 28 : 16;
    g.drawImage(spr, Math.round(e.x - sz / 2), Math.round(e.y - sz / 2), sz, sz);
    if (e.hp < e.maxHp && !e.isBoss) {
      const bw = 14;
      g.fillStyle = '#1a1412'; g.fillRect(Math.round(e.x - bw / 2), Math.round(e.y - sz / 2 - 4), bw, 3);
      g.fillStyle = '#ef4444';
      g.fillRect(Math.round(e.x - bw / 2), Math.round(e.y - sz / 2 - 4), Math.round(bw * clamp(e.hp / e.maxHp, 0, 1)), 3);
    }
  });

  const p = state.player;
  if (!(p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0)) {
    const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
    const spr = SpriteEngine.getCharSprite(ch.spriteKey);
    const bob = p.moving ? Math.sin(p.walkT) * 1.5 : 0;
    g.save();
    g.translate(Math.round(p.x), Math.round(p.y + bob));
    if (p.facing < 0) g.scale(-1, 1);
    g.drawImage(spr, -8, -8, 16, 16);
    g.restore();
  }

  // 장착 무기 렌더링: 얇은 무기가 실선처럼 보이지 않도록 외곽선 보정 및 길이 비례 확대
  waveState.runtimeWeapons.slice(0, 6).forEach((rw, idx) => {
    const a = (Math.PI * 2 / Math.max(1, Math.min(6, waveState.runtimeWeapons.length))) * idx;
    const wx = p.x + Math.cos(a) * 13;
    const wy = p.y + Math.sin(a) * 13;
    const rawW = SpriteEngine.getItemSprite(rw.id);
    const wSpr = getCombatOutlinedSprite(rawW);

    const cells = getRotatedCells(rw.def?.shape || '1x1', 0);
    const maxCells = Math.max(
      Math.max(...cells.map(c => c[0])) + 1,
      Math.max(...cells.map(c => c[1])) + 1
    );
    const longSide = maxCells >= 3 ? 28 : (maxCells === 2 ? 23 : 17);
    const aspect = (wSpr.width || 16) / Math.max(1, wSpr.height || 16);
    const dw = aspect >= 1 ? longSide : Math.max(10, Math.round(longSide * aspect));
    const dh = aspect >= 1 ? Math.max(10, Math.round(longSide / aspect)) : longSide;

    g.save();
    g.translate(Math.round(wx), Math.round(wy));
    if (rw.swingT > 0) g.rotate(rw.swingAngle + Math.PI / 4);
    g.drawImage(wSpr, -Math.round(dw / 2), -Math.round(dh / 2), dw, dh);
    g.restore();
  });

  waveState.projectiles.forEach(pr => {
    const spr = VFX_SPRITES[pr.sprite] || VFX_SPRITES.arrow;
    const ang = Math.atan2(pr.vy, pr.vx);
    const sz = Math.max(12, Math.min(20, Math.max(spr.width || 16, spr.height || 16)));
    g.save();
    g.translate(Math.round(pr.x), Math.round(pr.y));
    if (pr.boomerang || pr.sprite === 'spin') g.rotate(performance.now() * 0.02);
    else g.rotate(ang);
    g.drawImage(spr, -Math.round(sz / 2), -Math.round(sz / 2), sz, sz);
    g.restore();
  });

  g.font = 'bold 7px monospace';
  g.textAlign = 'center';
  waveState.floats.forEach(fl => {
    g.fillStyle = '#1a1412';
    g.fillText(fl.text, Math.round(fl.x) + 1, Math.round(fl.y) + 1);
    g.fillStyle = fl.color;
    g.fillText(fl.text, Math.round(fl.x), Math.round(fl.y));
  });

  if (joy.active) {
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.beginPath(); g.arc(joy.sx, joy.sy, 18, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath(); g.arc(joy.cx, joy.cy, 7, 0, Math.PI * 2); g.fill();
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