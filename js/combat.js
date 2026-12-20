// ============================================================================
// js/combat.js - v10.9 전투 엔진 (무기 공전 · 3레이어 배경 · 성소 채널링 · 피버 타임)
// ============================================================================

import {
  MAX_WAVES, BIOMES, CHARACTERS, ITEMS_BY_ID, ENEMY_TYPES, getWaveConfig
} from './data.js';
import { SpriteEngine, VFX_SPRITES, drawSpriteFit } from './sprites.js';
import {
  state, clamp, getEquippedWeapons, recalcStats,
  rollShop, savePrepCheckpoint, processWaveEndEconomyAndProducers
} from './bag-shop.js';

const $ = id => document.getElementById(id);

export const INT_W = 768;
export const INT_H = 432;
const ARENA_L = 24;
const ARENA_T = 24;
const ARENA_R = INT_W - 24;
const ARENA_B = INT_H - 24;

const MAX_PLAYER_PROJ = 140;
const MAX_ENEMY_PROJ = 80;
const MAX_PARTICLES = 160;

const BIOME_TILES = ['tile_grass', 'tile_desert', 'tile_volcano', 'tile_abyss'];
const BIOME_PROPS = [
  { outer: ['prop_grass_bush', 'prop_grass_sign', 'prop_grass_stump'], floor: ['prop_grass_flowers'] },
  { outer: ['prop_desert_cactus', 'prop_desert_pillar', 'prop_desert_pot'], floor: ['prop_desert_tumbleweed'] },
  { outer: ['prop_volcano_rock', 'prop_volcano_brazier', 'prop_volcano_magma'], floor: ['prop_volcano_bones'] },
  { outer: ['prop_abyss_obelisk', 'prop_abyss_skulls', 'prop_abyss_candelabra'], floor: ['prop_abyss_rune'] }
];

export const keys = {};
export const joy = { active: false, id: null, sx: 0, sy: 0, cx: 0, cy: 0 };
export function resetJoy() {
  joy.active = false;
  joy.id = null;
}

let bCtx = null;
let battleRaf = null;
let lastTs = 0;
let hitStop = 0;
let shakeT = 0;
let shakeMag = 0;
let waveState = null;

let hooks = {
  setPhase: () => {},
  showToast: () => {},
  sfx: {
    hit: () => {}, shoot: () => {}, slash: () => {}, coin: () => {},
    buy: () => {}, merge: () => {}, evolve: () => {}, hurt: () => {},
    rush: () => {}, boss: () => {}, boom: () => {}, fever: () => {}
  },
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
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (_) {}
}

function addShake(mag, dur = 0.14) {
  if (mag >= shakeMag) {
    shakeMag = mag;
    shakeT = Math.max(shakeT, dur);
  }
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function addFloatText(x, y, text, color = '#ffffff', size = 11, life = 0.72) {
  if (!waveState) return;
  if (waveState.floats.length > 60) waveState.floats.shift();
  waveState.floats.push({ x, y, text, color, size, life, maxLife: life });
}

function addSparkParticles(x, y, color, count = 5, spd = 95) {
  if (!waveState) return;
  for (let i = 0; i < count; i++) {
    if (waveState.particles.length >= MAX_PARTICLES) waveState.particles.shift();
    const a = Math.random() * Math.PI * 2;
    const s = spd * (0.4 + Math.random() * 0.8);
    waveState.particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      color,
      sz: 1.5 + Math.random() * 2,
      life: 0.22 + Math.random() * 0.2,
      maxLife: 0.42
    });
  }
}

function pushProjectile(p) {
  if (!waveState) return;
  if (waveState.projectiles.length >= MAX_PLAYER_PROJ) waveState.projectiles.shift();
  p.trail = [];
  waveState.projectiles.push(p);
}

function pushEnemyBullet(b) {
  if (!waveState) return;
  if (waveState.enemyBullets.length >= MAX_ENEMY_PROJ) waveState.enemyBullets.shift();
  waveState.enemyBullets.push(b);
}

function recordDamage(wid, dmg) {
  if (!wid || dmg <= 0) return;
  state.waveDmgMap.set(wid, (state.waveDmgMap.get(wid) || 0) + dmg);
  state.totalRunDmgMap.set(wid, (state.totalRunDmgMap.get(wid) || 0) + dmg);
}

// ============================================================================
// 1. 바이옴 구조물 · 환경 파티클 초기화
// ============================================================================
function buildBiomeProps(biomeIdx) {
  const cfg = BIOME_PROPS[biomeIdx] || BIOME_PROPS[0];
  const props = [];
  // 외곽 6개 고정 포인트 (시인성을 해치지 않도록 가장자리 배치)
  const outerSpots = [
    { x: ARENA_L + 36, y: ARENA_T + 34 },
    { x: ARENA_R - 36, y: ARENA_T + 34 },
    { x: ARENA_L + 34, y: ARENA_B - 34 },
    { x: ARENA_R - 36, y: ARENA_B - 34 },
    { x: ARENA_L + 28, y: (ARENA_T + ARENA_B) * 0.5 },
    { x: ARENA_R - 28, y: (ARENA_T + ARENA_B) * 0.5 }
  ];
  outerSpots.forEach((sp, i) => {
    const key = cfg.outer[i % cfg.outer.length];
    props.push({
      key,
      x: sp.x + (Math.random() - 0.5) * 10,
      y: sp.y + (Math.random() - 0.5) * 10,
      size: 32,
      flip: i % 2 === 0 ? 1 : -1,
      isFloor: false
    });
  });

  // 바닥 포인트 장식 2개
  const floorSpots = [
    { x: ARENA_L + 165, y: ARENA_T + 105 },
    { x: ARENA_R - 170, y: ARENA_B - 100 }
  ];
  floorSpots.forEach((sp, i) => {
    const key = cfg.floor[i % cfg.floor.length];
    props.push({
      key,
      x: sp.x + (Math.random() - 0.5) * 30,
      y: sp.y + (Math.random() - 0.5) * 24,
      size: 26,
      flip: i % 2 === 0 ? 1 : -1,
      isFloor: true
    });
  });
  return props;
}

function buildAmbientParticles(biomeIdx) {
  const arr = [];
  for (let i = 0; i < 24; i++) {
    arr.push({
      biomeIdx,
      x: ARENA_L + Math.random() * (ARENA_R - ARENA_L),
      y: ARENA_T + Math.random() * (ARENA_B - ARENA_T),
      vx: biomeIdx === 1 ? (24 + Math.random() * 26) : ((Math.random() - 0.5) * 14),
      vy: biomeIdx === 2 ? (-14 - Math.random() * 18) : ((Math.random() - 0.5) * 10),
      sz: 1.4 + Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2
    });
  }
  return arr;
}

// ============================================================================
// 2. 웨이브 전투 시작 (startWaveBattle)
// ============================================================================
export function startWaveBattle() {
  recalcStats(true);
  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  const wCfg = getWaveConfig(state.wave);
  const bm = BIOMES[wCfg.biomeIdx] || BIOMES[0];

  const p = state.player;
  p.x = INT_W / 2;
  p.y = INT_H / 2;
  p.vx = 0;
  p.vy = 0;
  p.invuln = 0.6;
  p.walkT = 0;
  p.moving = false;
  p.hasteT = state.stats.foodStartHaste ? 8.0 : 0;
  p.revived = false;

  // 피의 계약서: 시작 체력 15% 소모
  if (state.stats.gimmicks.has('blood_contract')) {
    p.hp = Math.max(1, Math.round(p.hp * 0.85));
  }

  state.waveDmgMap = new Map();

  // 장착 무기 & 동료 목록 구성 + 복사기(copier) 적용
  const weapons = getEquippedWeapons();
  const summonItems = state.bagItems.filter(it => ITEMS_BY_ID[it.id]?.allyType);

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

  // 런타임 무기 객체 생성
  const runtimeWeapons = finalWeapons.map((w, idx) => {
    const def = ITEMS_BY_ID[w.id];
    const sb = state.stats.slotBuffs.get(w.uid % 90000) || { dmgPct: 0, cdrPct: 0, crit: 0, bonusProj: 0, vamp: 0, pierce: 0, philoAmp: false };
    const starM = w.star === 1 ? 1.0 : (w.star === 2 ? 1.65 : 2.40);
    const forgeLv = w.forgeLv || 0;
    const forgeDmgMult = 1 + forgeLv * 0.12;
    const forgeCdrBonus = forgeLv * 0.04;
    const copyMult = w.isCopy ? (w.copyMult || 0.70) : 1.0;
    const classMult = def.style === 'melee' ? (ch.meleeMult || 1) : (ch.rangeMult || 1);
    const elemMult = def.elem && def.elem !== 'none' ? (1 + (state.stats.elemDmgPct || 0)) : 1.0;

    const totalDmg = Math.max(
      1,
      Math.round(def.dmg * starM * forgeDmgMult * copyMult * classMult * elemMult * (1 + (state.stats.dmgPct || 0) + (sb.dmgPct || 0)))
    );
    const totalCdr = clamp((state.stats.cdrPct || 0) + (sb.cdrPct || 0) + forgeCdrBonus, 0, 0.72);
    const effCd = Math.max(0.16, def.cd * (1 - totalCdr));
    const effRng = Math.round(def.rng * (1 + (def.style === 'melee' ? (state.stats.aoePct || 0) * 0.5 : (state.stats.rngPct || 0))));
    const effCrit = clamp((state.stats.crit || 0.05) + (def.critBonus || 0) + (sb.crit || 0), 0, 0.98);

    return {
      uid: w.uid,
      id: w.id,
      def,
      star: w.star || 1,
      evoTier: w.evoTier || 0,
      dmg: totalDmg,
      cd: effCd,
      t: Math.random() * Math.min(0.35, effCd),
      rng: effRng,
      crit: effCrit,
      vamp: (state.stats.lifesteal || 0) + (def.vamp || 0) + (sb.vamp || 0),
      pierce: (def.pierce || 0) + (state.stats.pierce || 0) + (sb.pierce || 0),
      bonusProj: (state.stats.bonusProj || 0) + (sb.bonusProj || 0),
      philoAmp: !!sb.philoAmp,
      orbitAng: (Math.PI * 2 / Math.max(1, finalWeapons.length)) * idx
    };
  });

  // 런타임 동료 객체 생성
  const allyCdr = clamp((state.stats.allyCdrPct || 0) + (state.stats.cdrPct || 0) * 0.5, 0, 0.65);
  const allies = finalSummons.map((it, idx) => {
    const def = ITEMS_BY_ID[it.id];
    const starM = it.star === 1 ? 1.0 : (it.star === 2 ? 1.65 : 2.40);
    const copyM = it.isCopy ? (it.copyMult || 0.70) : 1.0;
    const ang = (Math.PI * 2 / Math.max(1, finalSummons.length)) * idx;
    return {
      uid: it.uid,
      id: it.id,
      def,
      x: p.x + Math.cos(ang) * 44,
      y: p.y + Math.sin(ang) * 44,
      orbitAng: ang,
      dmg: Math.max(4, Math.round((def.allyDmg || 20) * starM * copyM * (1 + (state.stats.allyDmgPct || 0)))),
      cd: Math.max(0.24, (def.allyCd || 0.9) * (1 - allyCdr)),
      t: Math.random() * 0.4,
      rng: def.allyRng || 150,
      facing: 1,
      necroT: 2.2
    };
  });

  // 고장난 나침반(2/3/4발) / 블랙홀(4/5/6발) 독립 위성 초기화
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

  waveState = {
    wCfg,
    biome: bm,
    biomeIdx: wCfg.biomeIdx,
    timer: wCfg.duration,
    maxTimer: wCfg.duration,
    spawnT: 0.4,
    rushDone: false,
    shrineSpawned: false,
    shrine: null,
    bossSpawned: false,
    bossBannerT: 0,
    bossBannerText: '',
    phase2PulseT: 0,
    feverMode: false,
    feverSpawnT: 0,
    hitCounter: 0,
    throwShotCount: 0,
    gunShotCount: 0,
    turretT: 2.5,
    waveKills: 0,
    waveGold: 0,
    waveDmgTaken: 0,
    waveHealGained: 0,
    killByWid: new Map(),
    runtimeWeapons,
    allies,
    miniSkels: [],
    orbs: initOrbs,
    enemies: [],
    projectiles: [],
    enemyBullets: [],
    slashes: [],
    arcs: [],
    hazards: [],
    drops: [],
    floats: [],
    particles: [],
    biomeProps: buildBiomeProps(wCfg.biomeIdx),
    ambientParticles: buildAmbientParticles(wCfg.biomeIdx),
    bhPulseT: 0
  };

  if ($('hudHeroName')) $('hudHeroName').textContent = ch.name;
  if ($('hudHeroIcon')) drawSpriteFit($('hudHeroIcon'), SpriteEngine.getCharSprite(ch.spriteKey));

  // 보스 웨이브면 보스 즉시 출현
  if (wCfg.bossId) {
    spawnEnemy(wCfg.bossId, false);
    waveState.bossSpawned = true;
    const bEt = ENEMY_TYPES[wCfg.bossId];
    waveState.bossBannerT = 2.2;
    waveState.bossBannerText = `⚠️ BOSS: ${bEt?.name || bm.bossName} 출현!`;
    hooks.sfx.boss();
    addShake(6, 0.35);
    vibrate(80);
  }

  state.paused = false;
  hooks.setPhase('BATTLE');
  lastTs = performance.now();
  stopBattleLoop();
  battleRaf = requestAnimationFrame(battleLoop);
}

// ============================================================================
// 3. 적 스폰 · 피해 · 상태이상 · 처치 처리
// ============================================================================
function spawnEnemy(typeId, forceElite = false, customPos = null) {
  if (!waveState) return null;
  const et = ENEMY_TYPES[typeId] || ENEMY_TYPES.slime;
  const w = state.wave;
  const isBoss = !!et.isBoss;
  const isElite = !isBoss && (forceElite || Math.random() < (waveState.wCfg.eliteChance || 0));

  let hpScale = w <= 5 ? (1 + (w - 1) * 0.24) : (2.0 * Math.pow(1.23, w - 5));
  if (isBoss) hpScale = 1 + (w - 5) * 0.08;
  const eliteMult = isElite ? 2.5 : 1.0;
  const maxHp = Math.round(et.hp * hpScale * eliteMult);
  const dmg = Math.round(et.dmg * (1 + (w - 1) * 0.075) * (isElite ? 1.35 : 1.0));

  let x, y;
  if (customPos) {
    x = clamp(customPos.x, ARENA_L + 16, ARENA_R - 16);
    y = clamp(customPos.y, ARENA_T + 16, ARENA_B - 16);
  } else {
    const side = Math.floor(Math.random() * 4);
    if (side === 0) { x = ARENA_L + Math.random() * (ARENA_R - ARENA_L); y = ARENA_T + 10; }
    else if (side === 1) { x = ARENA_L + Math.random() * (ARENA_R - ARENA_L); y = ARENA_B - 10; }
    else if (side === 2) { x = ARENA_L + 10; y = ARENA_T + Math.random() * (ARENA_B - ARENA_T); }
    else { x = ARENA_R - 10; y = ARENA_T + Math.random() * (ARENA_B - ARENA_T); }
  }

  const enemy = {
    typeId,
    et,
    isBoss,
    isElite,
    x, y,
    hp: maxHp,
    maxHp,
    dmg,
    spd: et.spd * (isElite ? 1.08 : 1.0),
    r: isBoss ? 24 : (isElite ? 16 : 12),
    facing: 1,
    animT: Math.random() * 4,
    hitFlash: 0,
    orbitDir: Math.random() < 0.5 ? 1 : -1,
    coinTrailT: 1.4,
    isFeverMob: false,
    shootT: (et.shootCd || 2.0) * (0.6 + Math.random() * 0.6),
    patternT: 2.6,
    patternIdx: 0,
    phase2: false,
    burnT: 0, burnDps: 0, burnWid: null,
    poisonT: 0, poisonDps: 0, poisonWid: null,
    bleedT: 0, bleedDps: 0, bleedWid: null,
    chillT: 0,
    dotTickT: 0
  };
  waveState.enemies.push(enemy);
  return enemy;
}

function findNearestEnemy(x, y, maxRange, excludeSet = null) {
  let best = null;
  let bestD2 = maxRange * maxRange;
  for (let i = 0; i < waveState.enemies.length; i++) {
    const e = waveState.enemies[i];
    if (e.hp <= 0) continue;
    if (excludeSet && excludeSet.has(e)) continue;
    const d2 = dist2(x, y, e.x, e.y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = e;
    }
  }
  return best;
}

function applyElementStatus(e, elem, baseDmg, wid, philoAmp = false) {
  if (!e || e.hp <= 0 || !elem || elem === 'none') return;
  const amp = philoAmp ? 2.0 : 1.0;
  if (elem === '화염') {
    e.burnT = Math.max(e.burnT, 3.0 * amp);
    e.burnDps = Math.max(e.burnDps, baseDmg * 0.28 * amp);
    e.burnWid = wid;
  } else if (elem === '빙결') {
    e.chillT = Math.max(e.chillT, 2.5 * amp);
  } else if (elem === '독') {
    e.poisonT = Math.max(e.poisonT, 3.2 * amp);
    e.poisonDps = Math.max(e.poisonDps, baseDmg * 0.24 * amp);
    e.poisonWid = wid;
  } else if (elem === '출혈') {
    e.bleedT = Math.max(e.bleedT, 3.0 * amp);
    e.bleedDps = Math.max(e.bleedDps, baseDmg * 0.26 * amp);
    e.bleedWid = wid;
  }
}

function triggerElementalExplosion(x, y, radius, dmg, wid, elem) {
  const effR = radius * (1 + (state.stats.aoePct || 0));
  const r2 = effR * effR;
  waveState.slashes.push({
    x, y, r: effR, ang: 0, sprite: 'shockwave',
    life: 0.22, maxLife: 0.22, isRing: true,
    ringColor: elem === '화염' ? '#f97316' : (elem === '빙결' ? '#38bdf8' : (elem === '공허' ? '#a855f7' : '#facc15'))
  });
  addSparkParticles(x, y, elem === '화염' ? '#fb923c' : '#fde047', 6, 110);
  for (let i = 0; i < waveState.enemies.length; i++) {
    const e = waveState.enemies[i];
    if (e.hp <= 0) continue;
    if (dist2(x, y, e.x, e.y) <= r2) {
      damageEnemy(e, dmg, 0.05, wid, { elem, skipStamp: true, skipMageChain: true });
    }
  }
}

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

  const effCritChance = clamp(critChance + (e.bleedT > 0 ? 0.15 : 0), 0, 0.98);
  const isCrit = opts.forceCrit || isStampHit || Math.random() < effCritChance;

  let dmgMult = 1.0;
  if (state.stats.synLevels['광전사'] >= 2) {
    const missingRatio = clamp(1 - (state.player.hp / Math.max(1, state.player.maxHp)), 0, 1);
    dmgMult += missingRatio * 0.60;
  }
  if (e.poisonT > 0) dmgMult *= 1.10;
  if (state.stats.gimmicks.has('contract_kill') && (e.isBoss || e.isElite)) {
    const cs = getGimmickStar('contract_kill');
    dmgMult *= (cs === 1 ? 1.35 : (cs === 2 ? 1.55 : 1.80));
  }
  if (state.stats.gimmicks.has('fafnir_scale') && opts.elem === '화염') {
    const fs = getGimmickStar('fafnir_scale');
    dmgMult *= (fs === 1 ? 1.35 : (fs === 2 ? 1.55 : 1.80));
  }
  if (state.overdriveMode) dmgMult *= 0.80;

  let critMult = state.stats.critDmg || 1.75;
  if (e.chillT > 0 && opts.chillCritBonus) critMult += opts.chillCritBonus;
  if (isStampHit) critMult = Math.max(critMult, 3.0);

  const finalDmg = Math.max(1, Math.round(rawDmg * dmgMult * (isCrit ? critMult : 1.0)));
  e.hp -= finalDmg;
  e.hitFlash = 0.09;
  recordDamage(wid, finalDmg);

  const vamp = opts.vamp || state.stats.lifesteal || 0;
  if (vamp > 0 && Math.random() < 0.35) {
    const heal = Math.max(1, Math.round(finalDmg * vamp));
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + heal);
    waveState.waveHealGained += heal;
  }

  if (opts.elem && opts.elem !== 'none') {
    applyElementStatus(e, opts.elem, finalDmg, wid, !!opts.philoAmp);
    if (!opts.skipMageChain && state.stats.synLevels['마법사'] >= 2 && Math.random() < 0.25) {
      triggerElementalExplosion(e.x, e.y, 44, finalDmg * 0.45, wid, opts.elem);
    }
  }

  if (isStampHit) {
    waveState.slashes.push({
      x: e.x, y: e.y, r: 28, ang: 0, isStamp: true,
      life: 0.36, maxLife: 0.36
    });
    addFloatText(e.x, e.y - 20, `💮결재완료! ${finalDmg}`, '#fb7185', 13, 0.9);
    hooks.sfx.boom();
    addShake(4, 0.16);
    if (hasReaper && !e.isBoss && e.hp > 0 && (e.hp / e.maxHp) <= 0.25) {
      e.hp = 0;
      addFloatText(e.x, e.y - 32, '💀즉시처형!', '#c084fc', 12, 0.85);
    }
    if (hasDecree) {
      for (let i = 0; i < waveState.enemies.length; i++) {
        const other = waveState.enemies[i];
        if (other !== e && other.hp > 0) {
          damageEnemy(other, rawDmg * 2.2, 0, 'r_decree', { forceCrit: true, skipStamp: true });
        }
      }
    }
  } else {
    addFloatText(
      e.x + (Math.random() - 0.5) * 10,
      e.y - 12,
      isCrit ? `${finalDmg}!` : `${finalDmg}`,
      isCrit ? '#facc15' : '#ffffff',
      isCrit ? 12 : 10,
      0.55
    );
  }

  if (e.isBoss && !e.phase2 && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
    e.phase2 = true;
    e.spd *= 1.18;
    waveState.phase2PulseT = 0.65;
    waveState.bossBannerT = 1.6;
    waveState.bossBannerText = `🔥 ${e.et.name} 2페이즈 각성!`;
    hooks.sfx.boss();
    addShake(7, 0.3);
    vibrate(90);
  }

  if (e.hp <= 0) {
    onEnemyKilled(e, wid);
  }
}

function onEnemyKilled(e, wid) {
  state.kills++;
  state.saveData.archive.totalKills++;
  waveState.waveKills++;
  if (wid) waveState.killByWid.set(wid, (waveState.killByWid.get(wid) || 0) + 1);

  if (state.stats.synLevels['암살자'] >= 2) {
    state.player.hasteT = Math.max(state.player.hasteT, 2.0);
  }

  addSparkParticles(e.x, e.y, e.isBoss ? '#facc15' : '#fda4af', e.isBoss ? 18 : 6, e.isBoss ? 150 : 85);

  const luckBonus = (state.stats.luck || 0) + (state.stats.gimmicks.has('loaded_dice') ? 0.25 : 0);
  const coinChance = (e.isBoss || e.isElite || e.isFeverMob) ? 1.0 : clamp(0.42 + luckBonus * 0.45, 0.42, 0.85);
  if (Math.random() < coinChance) {
    const rawGold = (e.et.gold || 2) * (e.isElite ? 2.2 : 1.0);
    const val = Math.max(1, Math.min(45, Math.round(rawGold * (1 + (state.stats.goldBonus || 0)))));
    waveState.drops.push({ kind: 'coin', x: e.x, y: e.y, val, life: 16 });
  }
  const meatChance = e.isBoss ? 1.0 : clamp(0.04 + luckBonus * 0.08, 0.04, 0.16);
  if (Math.random() < meatChance) {
    waveState.drops.push({ kind: 'meat', x: e.x + 8, y: e.y, val: e.isBoss ? 30 : 12, life: 16 });
  }

  if (e.isBoss) {
    hitStop = 0.08;
    addShake(9, 0.4);
    vibrate(120);
    hooks.sfx.fever();
    addFloatText(e.x, e.y - 24, '🏆 BOSS 격파!', '#facc15', 15, 1.4);
    if (!waveState.feverMode) {
      waveState.feverMode = true;
      waveState.timer = 6.0;
      waveState.feverSpawnT = 0.1;
      for (let g = 0; g < 2; g++) {
        const gg = spawnEnemy('gold_goblin', false, {
          x: INT_W / 2 + (g === 0 ? -130 : 130),
          y: INT_H / 2 + (Math.random() - 0.5) * 90
        });
        if (gg) {
          gg.isFeverMob = true;
          gg.dmg = 0;
          gg.hp = Math.max(20, Math.round(gg.maxHp * 0.55));
          gg.maxHp = gg.hp;
        }
      }
      hooks.showToast('🏆 보스 격파! 6초 피버 타임 — 코인 몹들을 쓸어담으세요!', 2400);
    }
  }
}

// ============================================================================
// 4. 무기 발사 (근접 · 원거리 · 연쇄 번개 아크)
// ============================================================================
function fireWeapon(rw) {
  const p = state.player;
  const def = rw.def;
  const target = findNearestEnemy(p.x, p.y, rw.rng);
  if (!target) return false;

  const baseAng = Math.atan2(target.y - p.y, target.x - p.x);
  const auraTier = def.tier === 'mythic' ? 2 : (rw.evoTier >= 2 ? 1 : 0);

  // 1) 연쇄(chain) 무기 — 실제 지그재그 번개 아크 연결
  if (def.style === 'chain') {
    const maxJumps = (def.chainCount || 3) + (rw.star >= 3 ? 1 : 0);
    const hitSet = new Set();
    let curX = p.x, curY = p.y;
    let curTarget = target;
    const arcCol = def.elem === '번개' ? '#facc15' : (def.elem === '신성' ? '#fde047' : '#c084fc');

    for (let j = 0; j < maxJumps && curTarget; j++) {
      hitSet.add(curTarget);
      waveState.arcs.push({
        x1: curX, y1: curY, x2: curTarget.x, y2: curTarget.y,
        color: arcCol, life: 0.20, maxLife: 0.20
      });
      damageEnemy(curTarget, rw.dmg * (j === 0 ? 1.0 : 0.85), rw.crit, rw.id, {
        elem: def.elem, vamp: rw.vamp, philoAmp: rw.philoAmp
      });
      addSparkParticles(curTarget.x, curTarget.y, arcCol, 3, 75);
      curX = curTarget.x;
      curY = curTarget.y;
      curTarget = findNearestEnemy(curX, curY, 135, hitSet);
    }
    hooks.sfx.shoot();
    return true;
  }

  // 2) 근접(melee) 무기
  if (def.style === 'melee') {
    const reach = rw.rng;
    const reach2 = reach * reach;
    waveState.slashes.push({
      x: p.x + Math.cos(baseAng) * (reach * 0.42),
      y: p.y + Math.sin(baseAng) * (reach * 0.42),
      r: reach * 0.78,
      ang: baseAng,
      sprite: def.sprite || 'slash',
      auraTier,
      life: 0.18,
      maxLife: 0.18
    });
    for (let i = 0; i < waveState.enemies.length; i++) {
      const e = waveState.enemies[i];
      if (e.hp <= 0) continue;
      if (dist2(p.x, p.y, e.x, e.y) <= reach2) {
        const angToE = Math.atan2(e.y - p.y, e.x - p.x);
        let diff = Math.abs(angToE - baseAng);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff <= 1.25) {
          damageEnemy(e, rw.dmg, rw.crit, rw.id, {
            elem: def.elem, vamp: rw.vamp, philoAmp: rw.philoAmp, chillCritBonus: def.chillCritBonus
          });
          if (def.explode) {
            triggerElementalExplosion(e.x, e.y, def.explode, rw.dmg * 0.55, rw.id, def.elem);
          }
          if (!e.isBoss && def.knock) {
            const ka = Math.atan2(e.y - p.y, e.x - p.x);
            e.x = clamp(e.x + Math.cos(ka) * 14 * def.knock, ARENA_L + 10, ARENA_R - 10);
            e.y = clamp(e.y + Math.sin(ka) * 14 * def.knock, ARENA_T + 10, ARENA_B - 10);
          }
        }
      }
    }
    hooks.sfx.slash();
    return true;
  }

  // 3) 원거리 / 투척 / 총잡이 / 마법사 투사체
  let cnt = (def.projCount || 1) + (rw.bonusProj || 0);
  let forceCrit = false;

  if (def.cls === '총잡이') {
    waveState.gunShotCount++;
    if (state.stats.synLevels['총잡이'] >= 2 && waveState.gunShotCount % 4 === 0) {
      forceCrit = true;
    }
  }
  if (def.cls === '투척') {
    waveState.throwShotCount++;
    if (state.stats.synLevels['투척'] >= 2 && Math.random() < 0.30) cnt += 1;
    if (state.stats.gimmicks.has('bomb_pouch')) {
      const bpStar = getGimmickStar('bomb_pouch');
      const bpEvery = bpStar >= 3 ? 1 : (bpStar === 2 ? 2 : 3);
      if (waveState.throwShotCount % bpEvery === 0) {
        pushProjectile({
          x: p.x, y: p.y,
          vx: Math.cos(baseAng) * 260, vy: Math.sin(baseAng) * 260,
          dmg: rw.dmg * 1.15, crit: rw.crit, wid: 'r_bomb_pouch', elem: '화염',
          explode: 46, sprite: 'fire', pierce: 0, life: 1.2, hitSet: new Set(), rw
        });
      }
    }
  }

  const hasBuldak = state.stats.gimmicks.has('buldak');
  const buldakMult = hasBuldak ? (getGimmickStar('buldak') === 1 ? 1.25 : (getGimmickStar('buldak') === 2 ? 1.40 : 1.60)) : 1.0;
  const spdMult = 1.25 * (1 + (state.stats.projSpdPct || 0));
  const spread = Math.min(0.65, 0.16 * (cnt - 1));

  for (let i = 0; i < cnt; i++) {
    const offset = cnt === 1 ? 0 : ((i / (cnt - 1)) - 0.5) * spread;
    const a = baseAng + offset;
    const spd = (def.spd || 240) * spdMult;
    pushProjectile({
      x: p.x, y: p.y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      dmg: rw.dmg * buldakMult,
      crit: rw.crit,
      forceCrit,
      wid: rw.id,
      auraTier,
      elem: hasBuldak ? '화염' : def.elem,
      explode: def.explode || 0,
      sprite: def.sprite || 'arrow',
      pierce: rw.pierce,
      life: Math.max(0.65, (rw.rng / Math.max(120, spd)) * 1.25),
      hitSet: new Set(),
      rw
    });
  }

  if (def.cls === '궁수' && state.stats.synLevels['궁수'] >= 2 && Math.random() < 0.35) {
    const spd = 340;
    pushProjectile({
      x: p.x, y: p.y,
      vx: Math.cos(baseAng) * spd, vy: Math.sin(baseAng) * spd,
      dmg: rw.dmg * 0.75, crit: rw.crit, wid: rw.id, elem: def.elem,
      sprite: 'arrow', pierce: 1, life: 1.0, hitSet: new Set(), rw
    });
  }

  hooks.sfx.shoot();
  return true;
}

// ============================================================================
// 5. 4대 보스 고유 패턴 차별화
// ============================================================================
function triggerBossPattern(b) {
  const p = state.player;
  const baseAng = Math.atan2(p.y - b.y, p.x - b.x);
  const p2 = b.phase2;
  b.patternIdx = (b.patternIdx + 1) % 3;

  if (b.typeId === 'boss_slime') {
    if (b.patternIdx === 0) {
      waveState.hazards.push({ x: p.x, y: p.y, r: p2 ? 56 : 44, t: 0.85, maxT: 0.85, dmg: b.dmg * 1.2, color: '#22c55e', kind: 'slam' });
    } else if (b.patternIdx === 1) {
      const cnt = p2 ? 3 : 2;
      for (let i = 0; i < cnt; i++) {
        if (waveState.enemies.length < 48) {
          spawnEnemy('slime', false, { x: b.x + (Math.random() - 0.5) * 44, y: b.y + (Math.random() - 0.5) * 44 });
        }
      }
      addFloatText(b.x, b.y - 26, '🟢 분열!', '#4ade80', 11, 0.8);
    } else {
      const bullets = p2 ? 12 : 8;
      for (let i = 0; i < bullets; i++) {
        const a = (Math.PI * 2 / bullets) * i;
        pushEnemyBullet({ x: b.x, y: b.y, vx: Math.cos(a) * 145, vy: Math.sin(a) * 145, dmg: b.dmg * 0.85, life: 3.2 });
      }
    }
  } else if (b.typeId === 'boss_anubis') {
    if (b.patternIdx === 0) {
      for (let i = 0; i < (p2 ? 3 : 2); i++) {
        waveState.hazards.push({
          x: clamp(p.x + (Math.random() - 0.5) * 130, ARENA_L + 40, ARENA_R - 40),
          y: clamp(p.y + (Math.random() - 0.5) * 110, ARENA_T + 40, ARENA_B - 40),
          r: 46, t: 0.95, maxT: 0.95, dmg: b.dmg * 1.15, color: '#f59e0b', kind: 'sand'
        });
      }
    } else {
      const cnt = p2 ? 7 : 5;
      for (let i = 0; i < cnt; i++) {
        const a = baseAng + ((i / (cnt - 1)) - 0.5) * 0.95;
        pushEnemyBullet({ x: b.x, y: b.y, vx: Math.cos(a) * 185, vy: Math.sin(a) * 185, dmg: b.dmg, life: 3.0 });
      }
    }
  } else if (b.typeId === 'boss_ifrit') {
    if (b.patternIdx === 0) {
      for (let i = 0; i < (p2 ? 4 : 3); i++) {
        const a = (Math.PI * 2 / (p2 ? 4 : 3)) * i + Math.random() * 0.4;
        waveState.hazards.push({
          x: clamp(p.x + Math.cos(a) * 72, ARENA_L + 36, ARENA_R - 36),
          y: clamp(p.y + Math.sin(a) * 72, ARENA_T + 36, ARENA_B - 36),
          r: 48, t: 0.85, maxT: 0.85, dmg: b.dmg * 1.25, color: '#ef4444', kind: 'lava'
        });
      }
    } else {
      const bullets = p2 ? 14 : 10;
      for (let i = 0; i < bullets; i++) {
        const a = baseAng + (Math.PI * 2 / bullets) * i;
        pushEnemyBullet({ x: b.x, y: b.y, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, dmg: b.dmg, life: 3.4 });
      }
    }
  } else {
    if (b.patternIdx === 0) {
      b.x = clamp(INT_W - p.x + (Math.random() - 0.5) * 90, ARENA_L + 60, ARENA_R - 60);
      b.y = clamp(INT_H - p.y + (Math.random() - 0.5) * 70, ARENA_T + 50, ARENA_B - 50);
      addFloatText(b.x, b.y - 26, '🌀 점멸!', '#c084fc', 12, 0.9);
      const bullets = p2 ? 16 : 12;
      for (let i = 0; i < bullets; i++) {
        const a = (Math.PI * 2 / bullets) * i;
        pushEnemyBullet({ x: b.x, y: b.y, vx: Math.cos(a) * 175, vy: Math.sin(a) * 175, dmg: b.dmg, life: 3.6 });
      }
    } else {
      for (let i = 0; i < (p2 ? 4 : 3); i++) {
        waveState.hazards.push({
          x: clamp(p.x + (Math.random() - 0.5) * 120, ARENA_L + 40, ARENA_R - 40),
          y: clamp(p.y + (Math.random() - 0.5) * 100, ARENA_T + 40, ARENA_B - 40),
          r: 50, t: 0.82, maxT: 0.82, dmg: b.dmg * 1.3, color: '#a855f7', kind: 'void'
        });
      }
    }
  }
}

// ============================================================================
// 6. 플레이어 피격 처리
// ============================================================================
function damagePlayer(rawDmg) {
  const p = state.player;
  if (p.invuln > 0) return;
  const reduced = Math.max(1, Math.round(rawDmg - (state.stats.armor || 0)));
  p.hp -= reduced;
  p.invuln = 0.55;
  waveState.waveDmgTaken += reduced;
  hooks.sfx.hurt();
  addShake(5, 0.18);
  vibrate(45);
  addFloatText(p.x, p.y - 18, `-${reduced}`, '#fb7185', 12, 0.8);

  if (state.stats.synLevels['전사'] >= 2) {
    triggerElementalExplosion(p.x, p.y, 92, 42 * (1 + (state.stats.dmgPct || 0)), 'iron_sword', '신성');
  }

  if (p.hp <= 0) {
    p.hp = 0;
    hooks.endGame(false);
  }
}

// ============================================================================
// 7. 메인 전투 업데이트 (updateBattle)
// ============================================================================
function updateBattle(dt) {
  if (!waveState) return;
  const p = state.player;
  const wCfg = waveState.wCfg;

  waveState.timer -= dt;
  if (waveState.timer <= 0) {
    finishWaveBattle();
    return;
  }

  if (waveState.bossBannerT > 0) waveState.bossBannerT -= dt;
  if (waveState.phase2PulseT > 0) waveState.phase2PulseT -= dt;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.hasteT > 0) p.hasteT -= dt;

  // 플레이어 이동 (키보드 + 가상 조이스틱)
  let mx = 0, my = 0;
  if (keys.KeyW || keys.ArrowUp) my -= 1;
  if (keys.KeyS || keys.ArrowDown) my += 1;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1;
  if (keys.KeyD || keys.ArrowRight) mx += 1;
  if (joy.active) {
    const dx = joy.cx - joy.sx;
    const dy = joy.cy - joy.sy;
    const len = Math.hypot(dx, dy);
    if (len > 8) { mx = dx / len; my = dy / len; }
  }
  const mLen = Math.hypot(mx, my);
  if (mLen > 0) {
    const hasteMult = p.hasteT > 0 ? 1.22 : 1.0;
    p.vx = (mx / mLen) * p.spd * hasteMult;
    p.vy = (my / mLen) * p.spd * hasteMult;
    p.x = clamp(p.x + p.vx * dt, ARENA_L + 14, ARENA_R - 14);
    p.y = clamp(p.y + p.vy * dt, ARENA_T + 14, ARENA_B - 14);
    if (Math.abs(mx) > 0.1) p.facing = mx > 0 ? 1 : -1;
    p.moving = true;
    p.walkT += dt * 10;
  } else {
    p.vx = 0; p.vy = 0; p.moving = false;
  }

  // 환경 파티클 업데이트
  waveState.ambientParticles.forEach(pt => {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.phase += dt * 2.4;
    if (pt.x > ARENA_R) pt.x = ARENA_L;
    if (pt.x < ARENA_L) pt.x = ARENA_R;
    if (pt.y < ARENA_T) pt.y = ARENA_B;
    if (pt.y > ARENA_B) pt.y = ARENA_T;
  });

  // 웨이브 몬스터 스폰 · 러시 · 성소 · 보스 피버 타임
  const elapsedRatio = 1 - (waveState.timer / Math.max(1, waveState.maxTimer));
  if (!waveState.feverMode) {
    waveState.spawnT -= dt;
    if (waveState.spawnT <= 0 && waveState.enemies.length < wCfg.maxEnemies) {
      waveState.spawnT = wCfg.spawnInt;
      const pickId = Math.random() < 0.035
        ? 'gold_goblin'
        : wCfg.pool[Math.floor(Math.random() * wCfg.pool.length)];
      spawnEnemy(pickId, false);
    }

    if (wCfg.rushAt > 0 && !waveState.rushDone && elapsedRatio >= wCfg.rushAt) {
      waveState.rushDone = true;
      hooks.sfx.rush();
      hooks.showToast('⚠️ 적 증원 러시 출현!', 1800);
      for (let i = 0; i < 6; i++) {
        const pickId = wCfg.pool[Math.floor(Math.random() * wCfg.pool.length)];
        spawnEnemy(pickId, i === 0);
      }
    }

    if (wCfg.shrine && !waveState.shrineSpawned && elapsedRatio >= 0.35) {
      waveState.shrineSpawned = true;
      waveState.shrine = {
        x: ARENA_L + 110 + Math.random() * (ARENA_R - ARENA_L - 220),
        y: ARENA_T + 80 + Math.random() * (ARENA_B - ARENA_T - 160),
        active: true,
        channel: 0,
        maxChannel: 1.2,
        isChanneling: false
      };
      hooks.showToast('✨ 고대 성소가 나타났습니다! 원 안에서 1.2초 버텨 축복을 받으세요!', 2200);
    }
  } else {
    waveState.feverSpawnT -= dt;
    if (waveState.feverSpawnT <= 0 && waveState.enemies.length < 26) {
      waveState.feverSpawnT = 0.34;
      const fm = spawnEnemy('slime', false);
      if (fm) {
        fm.isFeverMob = true;
        fm.dmg = 0;
        fm.hp = Math.max(12, Math.round(24 * (1 + state.wave * 0.10)));
        fm.maxHp = fm.hp;
        fm.spd = 52;
      }
    }
  }

  // 고대 성소 1.2초 채널링 판정 (반경 38px · 채널링 중 공속 +30% 버프)
  let shrineHasteMult = 1.0;
  if (waveState.shrine && waveState.shrine.active) {
    const sh = waveState.shrine;
    if (dist2(p.x, p.y, sh.x, sh.y) < 38 * 38) {
      sh.isChanneling = true;
      shrineHasteMult = 1.30;
      sh.channel += dt;
      if (sh.channel >= sh.maxChannel) {
        sh.active = false;
        sh.isChanneling = false;
        p.hasteT = Math.max(p.hasteT, 7.0);
        const heal = Math.round(p.maxHp * 0.25);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        waveState.waveHealGained += heal;
        state.gold += 8;
        waveState.waveGold += 8;
        addSparkParticles(sh.x, sh.y, '#38bdf8', 14, 125);
        hooks.sfx.fever();
        addFloatText(p.x, p.y - 22, `✨성소 축복! +${heal}HP +8G`, '#38bdf8', 12, 1.2);
      }
    } else {
      sh.isChanneling = false;
      sh.channel = Math.max(0, sh.channel - dt * 0.55);
    }
  }

  // 무기 쿨타임 가속 & 발사 + 공전 각도 갱신
  const hasDeathHaste = state.stats.gimmicks.has('death_sentence') || state.stats.gimmicks.has('reaper_touch');
  const deathStar = Math.max(
    state.stats.gimmicks.has('death_sentence') ? getGimmickStar('death_sentence') : 0,
    state.stats.gimmicks.has('reaper_touch') ? getGimmickStar('reaper_touch') : 0
  ) || 1;
  const deathMaxBonus = deathStar >= 3 ? 1.05 : (deathStar === 2 ? 0.85 : 0.65);
  const lowHpMult = hasDeathHaste ? (1 + (1 - clamp(p.hp / Math.max(1, p.maxHp), 0, 1)) * deathMaxBonus) : 1.0;
  const cdRate = lowHpMult * (p.hasteT > 0 ? 1.28 : 1.0) * shrineHasteMult;

  waveState.runtimeWeapons.forEach(rw => {
    rw.orbitAng += dt * 1.45;
    rw.t -= dt * cdRate;
    if (rw.t <= 0) {
      if (fireWeapon(rw)) rw.t = rw.cd;
      else rw.t = 0.12;
    }
  });

  // 공학자 4시너지: 주기적 자동 포탑 레이저
  if (state.stats.synLevels['공학자'] >= 2) {
    waveState.turretT -= dt;
    if (waveState.turretT <= 0) {
      const target = findNearestEnemy(p.x, p.y, 290);
      if (target) {
        waveState.turretT = 1.9;
        const a = Math.atan2(target.y - p.y, target.x - p.x);
        pushProjectile({
          x: p.x, y: p.y, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380,
          dmg: Math.round(32 * (1 + (state.stats.dmgPct || 0))),
          crit: state.stats.crit || 0.1, wid: 'r_mana_battery', elem: '번개',
          sprite: 'beam', pierce: 3, life: 0.9, hitSet: new Set()
        });
        hooks.sfx.shoot();
      } else {
        waveState.turretT = 0.25;
      }
    }
  }

  // 독립 위성 (나침반 / 블랙홀) & 중력 끌어당김
  const hasBlackhole = state.stats.gimmicks.has('blackhole');
  if (hasBlackhole) waveState.bhPulseT += dt;
  waveState.orbs.forEach(orb => {
    orb.ang += dt * 3.1;
    const ox = p.x + Math.cos(orb.ang) * orb.r;
    const oy = p.y + Math.sin(orb.ang) * orb.r;
    orb.hitCdMap.forEach((v, k) => {
      if (v - dt <= 0) orb.hitCdMap.delete(k);
      else orb.hitCdMap.set(k, v - dt);
    });
    for (let i = 0; i < waveState.enemies.length; i++) {
      const e = waveState.enemies[i];
      if (e.hp <= 0) continue;
      if (hasBlackhole && !e.isBoss && dist2(p.x, p.y, e.x, e.y) < 135 * 135) {
        const pullAng = Math.atan2(p.y - e.y, p.x - e.x);
        e.x += Math.cos(pullAng) * 34 * dt;
        e.y += Math.sin(pullAng) * 34 * dt;
      }
      if (!orb.hitCdMap.has(e) && dist2(ox, oy, e.x, e.y) <= (e.r + 12) * (e.r + 12)) {
        orb.hitCdMap.set(e, 0.45);
        damageEnemy(e, orb.dmg, state.stats.crit || 0.1, orb.wid, { elem: hasBlackhole ? '공허' : 'none' });
      }
    }
  });

  // 동료(용병) AI & 공격
  waveState.allies.forEach(al => {
    al.orbitAng += dt * 0.9;
    const tx = p.x + Math.cos(al.orbitAng) * 46;
    const ty = p.y + Math.sin(al.orbitAng) * 46;
    al.x += (tx - al.x) * Math.min(1, dt * 6);
    al.y += (ty - al.y) * Math.min(1, dt * 6);
    al.t -= dt;

    if (al.def.allyType === 'necro') {
      al.necroT -= dt;
      if (al.necroT <= 0 && waveState.miniSkels.length < 18) {
        al.necroT = 3.2;
        waveState.miniSkels.push({
          x: al.x, y: al.y, dmg: Math.round(al.dmg * 0.65),
          life: 12.0, hitT: 0, wid: al.id
        });
      }
    }

    if (al.t <= 0) {
      const target = findNearestEnemy(al.x, al.y, al.rng);
      if (target) {
        al.t = al.cd;
        al.facing = target.x >= al.x ? 1 : -1;
        if (al.def.allyType === 'healer' && al.def.allyHeal) {
          p.hp = Math.min(p.maxHp, p.hp + al.def.allyHeal);
          waveState.waveHealGained += al.def.allyHeal;
          addFloatText(p.x, p.y - 16, `+${al.def.allyHeal}`, '#4ade80', 10, 0.55);
        }
        if (al.def.allyType === 'melee') {
          const ang = Math.atan2(target.y - al.y, target.x - al.x);
          waveState.slashes.push({ x: target.x, y: target.y, r: 34, ang, sprite: 'slash', life: 0.16, maxLife: 0.16 });
          damageEnemy(target, al.dmg, state.stats.allyCrit || 0.12, al.id, { vamp: state.stats.allyVamp || 0 });
        } else {
          const a = Math.atan2(target.y - al.y, target.x - al.x);
          pushProjectile({
            x: al.x, y: al.y, vx: Math.cos(a) * 280, vy: Math.sin(a) * 280,
            dmg: al.dmg, crit: state.stats.allyCrit || 0.12, wid: al.id,
            elem: 'none', sprite: al.def.allySprite || 'arcane', pierce: 0, life: 1.0, hitSet: new Set()
          });
        }
        if (state.stats.synLevels['용병'] >= 2) {
          triggerElementalExplosion(target.x, target.y, 44, al.dmg * 0.5, al.id, '신성');
        }
      } else {
        al.t = 0.15;
      }
    }
  });

  // 네크로멘서 미니 해골 업데이트
  for (let i = waveState.miniSkels.length - 1; i >= 0; i--) {
    const sk = waveState.miniSkels[i];
    sk.life -= dt;
    if (sk.hitT > 0) sk.hitT -= dt;
    if (sk.life <= 0) { waveState.miniSkels.splice(i, 1); continue; }
    const target = findNearestEnemy(sk.x, sk.y, 260);
    if (target) {
      const a = Math.atan2(target.y - sk.y, target.x - sk.x);
      sk.x += Math.cos(a) * 118 * dt;
      sk.y += Math.sin(a) * 118 * dt;
      if (sk.hitT <= 0 && dist2(sk.x, sk.y, target.x, target.y) <= (target.r + 10) * (target.r + 10)) {
        sk.hitT = 0.55;
        damageEnemy(target, sk.dmg, 0.1, sk.wid);
      }
    }
  }

  // 플레이어 투사체 업데이트 & 충돌
  for (let i = waveState.projectiles.length - 1; i >= 0; i--) {
    const pr = waveState.projectiles[i];
    pr.trail.push({ x: pr.x, y: pr.y });
    if (pr.trail.length > 5) pr.trail.shift();
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.life -= dt;
    if (pr.life <= 0 || pr.x < ARENA_L - 20 || pr.x > ARENA_R + 20 || pr.y < ARENA_T - 20 || pr.y > ARENA_B + 20) {
      waveState.projectiles.splice(i, 1);
      continue;
    }
    let removed = false;
    for (let j = 0; j < waveState.enemies.length; j++) {
      const e = waveState.enemies[j];
      if (e.hp <= 0 || pr.hitSet.has(e)) continue;
      const hitR = e.r + 9;
      if (dist2(pr.x, pr.y, e.x, e.y) <= hitR * hitR) {
        pr.hitSet.add(e);
        damageEnemy(e, pr.dmg, pr.crit, pr.wid, {
          elem: pr.elem, forceCrit: pr.forceCrit, vamp: pr.rw?.vamp, philoAmp: pr.rw?.philoAmp
        });
        addSparkParticles(pr.x, pr.y, pr.elem === '화염' ? '#fb923c' : (pr.elem === '빙결' ? '#38bdf8' : '#fef08a'), 3, 75);
        if (pr.explode) {
          triggerElementalExplosion(pr.x, pr.y, pr.explode, pr.dmg * 0.55, pr.wid, pr.elem);
        }
        if (pr.pierce > 0) {
          pr.pierce--;
        } else {
          waveState.projectiles.splice(i, 1);
          removed = true;
          break;
        }
      }
    }
    if (removed) continue;
  }

  // 적 업데이트 (이동 · DoT · 사격 · 보스 패턴)
  let bossRef = null;
  for (let i = waveState.enemies.length - 1; i >= 0; i--) {
    const e = waveState.enemies[i];
    if (e.hp <= 0) {
      waveState.enemies.splice(i, 1);
      continue;
    }
    if (e.isBoss) bossRef = e;

    e.animT += dt * 4.5;
    if (e.hitFlash > 0) e.hitFlash -= dt;

    // 상태이상 지속시간 & DoT 틱
    if (e.chillT > 0) e.chillT -= dt;
    if (e.burnT > 0) e.burnT -= dt;
    if (e.poisonT > 0) e.poisonT -= dt;
    if (e.bleedT > 0) e.bleedT -= dt;

    e.dotTickT += dt;
    if (e.dotTickT >= 0.5) {
      e.dotTickT -= 0.5;
      if (e.burnT > 0 && e.hp > 0) damageEnemy(e, e.burnDps * 0.5, 0, e.burnWid, { skipStamp: true, skipMageChain: true });
      if (e.poisonT > 0 && e.hp > 0) damageEnemy(e, e.poisonDps * 0.5, 0, e.poisonWid, { skipStamp: true, skipMageChain: true });
      if (e.bleedT > 0 && e.hp > 0) damageEnemy(e, e.bleedDps * 0.5, 0, e.bleedWid, { skipStamp: true, skipMageChain: true });
      if (e.hp <= 0) {
        waveState.enemies.splice(i, 1);
        continue;
      }
    }

    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const slowMult = e.chillT > 0 ? 0.65 : 1.0;
    if (Math.abs(dx) > 2) e.facing = dx >= 0 ? 1 : -1;

    // 황금 고블린: 벽 반발 + 아레나 내부 회전 도주 + 코인 흘리기
    if (e.typeId === 'gold_goblin') {
      let fx = -dx / d;
      let fy = -dy / d;
      const tx = (-dy / d) * (e.orbitDir || 1);
      const ty = (dx / d) * (e.orbitDir || 1);
      fx = fx * 0.65 + tx * 0.55;
      fy = fy * 0.65 + ty * 0.55;
      const margin = 68;
      if (e.x < ARENA_L + margin) fx += ((ARENA_L + margin - e.x) / margin) * 1.4;
      if (e.x > ARENA_R - margin) fx -= ((e.x - (ARENA_R - margin)) / margin) * 1.4;
      if (e.y < ARENA_T + margin) fy += ((ARENA_T + margin - e.y) / margin) * 1.4;
      if (e.y > ARENA_B - margin) fy -= ((e.y - (ARENA_B - margin)) / margin) * 1.4;
      const fLen = Math.hypot(fx, fy) || 1;
      e.x = clamp(e.x + (fx / fLen) * e.spd * slowMult * dt, ARENA_L + 16, ARENA_R - 16);
      e.y = clamp(e.y + (fy / fLen) * e.spd * slowMult * dt, ARENA_T + 16, ARENA_B - 16);
      e.facing = fx >= 0 ? 1 : -1;

      e.coinTrailT -= dt;
      if (e.coinTrailT <= 0) {
        e.coinTrailT = 1.9;
        waveState.drops.push({ kind: 'coin', x: e.x, y: e.y, val: 1, life: 10 });
      }
    } else if (!e.et.ranged || d > 145) {
      e.x = clamp(e.x + (dx / d) * e.spd * slowMult * dt, ARENA_L + 12, ARENA_R - 12);
      e.y = clamp(e.y + (dy / d) * e.spd * slowMult * dt, ARENA_T + 12, ARENA_B - 12);
    }

    if (e.et.ranged && !e.isBoss) {
      e.shootT -= dt;
      if (e.shootT <= 0 && d < 320) {
        e.shootT = e.et.shootCd || 2.1;
        const a = Math.atan2(dy, dx);
        pushEnemyBullet({ x: e.x, y: e.y, vx: Math.cos(a) * 155, vy: Math.sin(a) * 155, dmg: e.dmg, life: 2.8 });
      }
    }

    if (e.isBoss) {
      e.patternT -= dt;
      if (e.patternT <= 0) {
        e.patternT = e.phase2 ? 2.1 : 2.9;
        triggerBossPattern(e);
      }
    }

    const touchR = e.r + 10;
    if (!e.isFeverMob && e.dmg > 0 && dist2(p.x, p.y, e.x, e.y) <= touchR * touchR) {
      damagePlayer(e.dmg);
    }
  }

  // 적 탄막 업데이트
  for (let i = waveState.enemyBullets.length - 1; i >= 0; i--) {
    const b = waveState.enemyBullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < ARENA_L - 10 || b.x > ARENA_R + 10 || b.y < ARENA_T - 10 || b.y > ARENA_B + 10) {
      waveState.enemyBullets.splice(i, 1);
      continue;
    }
    if (dist2(p.x, p.y, b.x, b.y) <= 13 * 13) {
      damagePlayer(b.dmg);
      waveState.enemyBullets.splice(i, 1);
    }
  }

  // 보스 장판(Hazards) 업데이트
  for (let i = waveState.hazards.length - 1; i >= 0; i--) {
    const hz = waveState.hazards[i];
    hz.t -= dt;
    if (hz.t <= 0) {
      if (dist2(p.x, p.y, hz.x, hz.y) <= hz.r * hz.r) {
        damagePlayer(hz.dmg);
      }
      addSparkParticles(hz.x, hz.y, hz.color, 10, 120);
      hooks.sfx.boom();
      waveState.hazards.splice(i, 1);
    }
  }

  // 슬래시 · 번개 아크 · 파티클 수명 갱신
  for (let i = waveState.slashes.length - 1; i >= 0; i--) {
    waveState.slashes[i].life -= dt;
    if (waveState.slashes[i].life <= 0) waveState.slashes.splice(i, 1);
  }
  for (let i = waveState.arcs.length - 1; i >= 0; i--) {
    waveState.arcs[i].life -= dt;
    if (waveState.arcs[i].life <= 0) waveState.arcs.splice(i, 1);
  }
  for (let i = waveState.particles.length - 1; i >= 0; i--) {
    const pt = waveState.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) waveState.particles.splice(i, 1);
  }

  // 드랍 아이템 흡수 & 플로팅 텍스트
  const hasMagnet = state.stats.gimmicks.has('magnet');
  const magStar = hasMagnet ? getGimmickStar('magnet') : 0;
  const magRange = 54 + (magStar === 1 ? 45 : (magStar === 2 ? 75 : (magStar >= 3 ? 115 : 0)));
  const magRange2 = magRange * magRange;

  for (let i = waveState.drops.length - 1; i >= 0; i--) {
    const dr = waveState.drops[i];
    dr.life -= dt;
    if (dr.life <= 0) { waveState.drops.splice(i, 1); continue; }
    const d2 = dist2(p.x, p.y, dr.x, dr.y);
    if (d2 < magRange2) {
      const a = Math.atan2(p.y - dr.y, p.x - dr.x);
      dr.x += Math.cos(a) * 240 * dt;
      dr.y += Math.sin(a) * 240 * dt;
    }
    if (d2 < 16 * 16) {
      if (dr.kind === 'coin') {
        const gain = state.overdriveMode ? Math.max(dr.val + 1, Math.round(dr.val * 1.35)) : dr.val;
        state.gold += gain;
        waveState.waveGold += gain;
        hooks.sfx.coin();
        addFloatText(p.x, p.y - 16, `+${gain}G`, '#facc15', 11, 0.65);
      } else if (dr.kind === 'meat') {
        p.hp = Math.min(p.maxHp, p.hp + dr.val);
        waveState.waveHealGained += dr.val;
        hooks.sfx.coin();
        addFloatText(p.x, p.y - 16, `+${dr.val} HP`, '#4ade80', 11, 0.65);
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
  if ($('hudTimer')) {
    $('hudTimer').textContent = waveState.feverMode
      ? `💰피버 ${Math.ceil(waveState.timer)}s`
      : `${Math.ceil(waveState.timer)}s · ${waveState.biome.name}`;
  }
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

// ============================================================================
// 8. 웨이브 클리어 처리 (finishWaveBattle)
// ============================================================================
function finishWaveBattle() {
  stopBattleLoop();
  const clearedWave = state.wave;
  const clearGold = Math.round((7 + clearedWave * 2) * (state.overdriveMode ? 1.35 : 1.0));
  state.gold += clearGold;

  if (state.stats.waveHeal > 0) {
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + state.stats.waveHeal);
  }

  const econ = processWaveEndEconomyAndProducers();

  let topKillId = null, topKillVal = 0;
  waveState.killByWid.forEach((v, k) => {
    if (v > topKillVal) { topKillVal = v; topKillId = k; }
  });

  if (clearedWave >= MAX_WAVES) {
    hooks.endGame(true);
    return;
  }

  state.wave += 1;
  state.maxPop += 1;
  state.popUpgradedThisRound = false;
  state.rerollCost = Math.max(1, 3 - (state.stats.rerollDisc || 0));
  state.saveData.archive.bestWave = Math.max(state.saveData.archive.bestWave, clearedWave);

  state.lastWaveReport = {
    clearedWave,
    clearGold,
    lootGold: (waveState.waveGold || 0) + (econ.fixedWaveGold || 0) + (econ.gamblerGold || 0),
    kills: waveState.waveKills || 0,
    damageTaken: waveState.waveDmgTaken || 0,
    healTotal: (waveState.waveHealGained || 0) + (state.stats.waveHeal || 0),
    topKillName: topKillId ? (ITEMS_BY_ID[topKillId]?.name || topKillId) : '없음',
    topKillVal,
    producedNames: econ.producedNames,
    piggyInterestTotal: econ.piggyInterestTotal,
    merchantInterest: econ.merchantInterest,
    nextIsBoss: state.wave % 5 === 0
  };
  state.pendingMilestone = (clearedWave % 5 === 0);
  state.pendingWaveClearModal = true;

  rollShop(true);
  savePrepCheckpoint();
  hooks.sfx.evolve();
  hooks.setPhase('PREP');
}

// ============================================================================
// 9. 전투 렌더링 (3레이어 배경 · Mipmap 스프라이트 · 무기 공전 · 번개 아크)
// ============================================================================
function getSafeCutoutSprite(spr) {
  if (!spr || spr._isCustom) return spr;
  return SpriteEngine.getPaperCutoutSprite(spr);
}

function drawAspectSprite(g, spr, cx, cy, targetSize, flipX = 1, scaleY = 1, fitMode = 'max') {
  if (!spr) return;
  const sw = spr.width || 16;
  const sh = spr.height || 16;
  const scale = fitMode === 'height'
    ? (targetSize / Math.max(1, sh))
    : (targetSize / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale * scaleY));
  const isHiRes = !!spr._isCustom && (sw > 48 || sh > 48);
  const drawSrc = isHiRes ? SpriteEngine.getBattleSprite(spr, dw, dh) : spr;

  g.save();
  g.translate(Math.round(cx), Math.round(cy));
  if (flipX < 0) g.scale(-1, 1);
  g.imageSmoothingEnabled = isHiRes;
  if (isHiRes) g.imageSmoothingQuality = 'high';
  g.drawImage(drawSrc, -Math.round(dw / 2), -Math.round(dh / 2), dw, dh);
  g.restore();
}

function drawOrbitWeapons(g, p) {
  if (!waveState || !waveState.runtimeWeapons.length) return;
  const count = waveState.runtimeWeapons.length;
  const orbitR = count > 4 ? 27 : 23;

  waveState.runtimeWeapons.forEach(rw => {
    const spr = SpriteEngine.getItemSprite(rw.id);
    if (!spr) return;
    const sw = spr.width || 16;
    const sh = spr.height || 16;
    const targetSz = rw.def.tier === 'mythic' ? 22 : (rw.def.tier === 'legendary' ? 20 : 18);
    const scale = targetSz / Math.max(sw, sh);
    const dw = Math.max(1, Math.round(sw * scale));
    const dh = Math.max(1, Math.round(sh * scale));
    const isHiRes = !!spr._isCustom && (sw > 48 || sh > 48);
    const drawSrc = isHiRes ? SpriteEngine.getBattleSprite(spr, dw, dh) : spr;

    const wx = p.x + Math.cos(rw.orbitAng) * orbitR;
    const wy = p.y + Math.sin(rw.orbitAng) * (orbitR * 0.82);

    g.save();
    g.translate(Math.round(wx), Math.round(wy));
    g.rotate(rw.orbitAng + Math.PI * 0.25);
    g.imageSmoothingEnabled = isHiRes;
    if (isHiRes) g.imageSmoothingQuality = 'high';
    if (rw.def.tier === 'mythic') {
      g.shadowColor = '#f43f5e';
      g.shadowBlur = 6;
    }
    g.drawImage(drawSrc, -Math.round(dw / 2), -Math.round(dh / 2), dw, dh);
    g.restore();
  });
}

function renderBoardFloor(g, bm, biomeIdx) {
  g.fillStyle = bm.wallLo || '#1c1511';
  g.fillRect(0, 0, INT_W, INT_H);

  g.save();
  g.beginPath();
  g.rect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);
  g.clip();

  // 레이어 1: 바닥 타일 또는 체커 폴백
  const tileKey = BIOME_TILES[biomeIdx] || BIOME_TILES[0];
  const tileSpr = SpriteEngine.getCustomOnly(tileKey);
  if (tileSpr) {
    const tSz = 64;
    const drawTile = SpriteEngine.getBattleSprite(tileSpr, tSz, tSz);
    for (let y = ARENA_T; y < ARENA_B; y += tSz) {
      for (let x = ARENA_L; x < ARENA_R; x += tSz) {
        g.drawImage(drawTile, x, y, tSz, tSz);
      }
    }
    // 레이어 2: 캐릭터 시인성을 위한 미세 톤 다운
    g.fillStyle = 'rgba(18, 12, 8, 0.22)';
    g.fillRect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);
  } else {
    const tSz = 48;
    for (let y = ARENA_T, r = 0; y < ARENA_B; y += tSz, r++) {
      for (let x = ARENA_L, c = 0; x < ARENA_R; x += tSz, c++) {
        g.fillStyle = (r + c) % 2 === 0 ? (bm.g1 || '#354d2b') : (bm.g2 || '#2d4224');
        g.fillRect(x, y, tSz, tSz);
      }
    }
  }

  // 레이어 3: 중앙 스포트라이트 & 외곽 비네팅
  const vig = g.createRadialGradient(INT_W / 2, INT_H / 2, 70, INT_W / 2, INT_H / 2, INT_W * 0.56);
  vig.addColorStop(0, 'rgba(255, 248, 220, 0.08)');
  vig.addColorStop(0.62, 'rgba(0, 0, 0, 0.04)');
  vig.addColorStop(1, 'rgba(10, 6, 4, 0.42)');
  g.fillStyle = vig;
  g.fillRect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);
  g.restore();

  // 아레나 외곽 테두리
  g.strokeStyle = bm.wall || '#5c4632';
  g.lineWidth = 4;
  g.strokeRect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);
}

function renderBiomeProps(g, floorOnly) {
  if (!waveState || !waveState.biomeProps) return;
  waveState.biomeProps.forEach(pr => {
    if (pr.isFloor !== floorOnly) return;
    const spr = SpriteEngine.getCustomOnly(pr.key);
    if (!spr) return;
    g.save();
    g.globalAlpha = floorOnly ? 0.65 : 0.82;
    drawAspectSprite(g, spr, pr.x, pr.y, pr.size, pr.flip, 1);
    g.restore();
  });
}

function drawZigzagArc(g, x1, y1, x2, y2, color, alpha) {
  const segs = 5;
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineWidth = 3;
  g.shadowColor = color;
  g.shadowBlur = 8;
  g.beginPath();
  g.moveTo(x1, y1);
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const lx = x1 + (x2 - x1) * t + (Math.random() - 0.5) * 14;
    const ly = y1 + (y2 - y1) * t + (Math.random() - 0.5) * 14;
    g.lineTo(lx, ly);
  }
  g.lineTo(x2, y2);
  g.stroke();

  g.strokeStyle = '#ffffff';
  g.lineWidth = 1.2;
  g.stroke();
  g.restore();
}

function renderBattle() {
  if (!bCtx || !waveState) return;
  const g = bCtx;
  const p = state.player;
  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];

  g.save();
  if (shakeT > 0) {
    const sx = (Math.random() - 0.5) * shakeMag * 2;
    const sy = (Math.random() - 0.5) * shakeMag * 2;
    g.translate(sx, sy);
  }

  // 1) 바닥 & 바닥 장식
  renderBoardFloor(g, waveState.biome, waveState.biomeIdx);
  renderBiomeProps(g, true);

  // 2) 보스 위험 장판(Hazards)
  waveState.hazards.forEach(hz => {
    const prog = clamp(1 - (hz.t / Math.max(0.01, hz.maxT)), 0, 1);
    g.save();
    g.fillStyle = hz.color || '#ef4444';
    g.globalAlpha = 0.16 + prog * 0.24;
    g.beginPath(); g.arc(hz.x, hz.y, hz.r, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 0.8;
    g.strokeStyle = hz.color || '#ef4444';
    g.lineWidth = 2;
    g.beginPath(); g.arc(hz.x, hz.y, hz.r, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(hz.x, hz.y, Math.max(2, hz.r * prog), 0, Math.PI * 2); g.stroke();
    g.restore();
  });

  // 3) 고대 성소 (반경 38px 영역 + 1.2초 채널링 원형 게이지)
  if (waveState.shrine && waveState.shrine.active) {
    const sh = waveState.shrine;
    const prog = clamp(sh.channel / Math.max(0.01, sh.maxChannel), 0, 1);
    g.save();
    g.strokeStyle = sh.isChanneling ? '#fde047' : 'rgba(56, 189, 248, 0.72)';
    g.lineWidth = 2;
    g.setLineDash([5, 4]);
    g.beginPath(); g.arc(sh.x, sh.y, 38, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    if (prog > 0) {
      g.strokeStyle = '#38bdf8';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(sh.x, sh.y, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
      g.stroke();
    }
    drawAspectSprite(g, SpriteEngine.getCharSprite('drop_shrine'), sh.x, sh.y, 28, 1, 1);
    g.restore();
  }

  // 4) 드랍 아이템 (코인 / 고기)
  waveState.drops.forEach(dr => {
    const spr = SpriteEngine.getCharSprite(dr.kind === 'coin' ? 'drop_coin' : 'drop_meat');
    const bob = Math.sin(performance.now() * 0.008 + dr.x) * 2;
    drawAspectSprite(g, spr, dr.x, dr.y + bob, 16, 1, 1);
  });

  // 5) 외곽 구조물
  renderBiomeProps(g, false);

  // 6) 블랙홀 중력 파동 & 회전 비전 링
  if (state.stats.gimmicks.has('blackhole')) {
    const pulseR = 26 + ((waveState.bhPulseT * 55) % 95);
    g.save();
    g.strokeStyle = '#a855f7';
    g.globalAlpha = Math.max(0, 0.45 * (1 - pulseR / 125));
    g.lineWidth = 2;
    g.beginPath(); g.arc(p.x, p.y, pulseR, 0, Math.PI * 2); g.stroke();
    g.restore();
  }
  const hasArcanaRing = waveState.runtimeWeapons.some(w => w.id === 'w_arcana_ring');
  if (hasArcanaRing) {
    g.save();
    g.translate(p.x, p.y);
    g.rotate(performance.now() * 0.0025);
    g.strokeStyle = 'rgba(192, 132, 252, 0.55)';
    g.lineWidth = 2;
    g.setLineDash([8, 6]);
    g.beginPath(); g.arc(0, 0, 32, 0, Math.PI * 2); g.stroke();
    g.restore();
  }

  // 7) 동료 & 미니 해골
  waveState.allies.forEach(al => {
    g.fillStyle = 'rgba(0,0,0,0.32)';
    g.beginPath(); g.ellipse(al.x, al.y + 11, 9, 4, 0, 0, Math.PI * 2); g.fill();
    drawAspectSprite(g, getSafeCutoutSprite(SpriteEngine.getItemSprite(al.id)), al.x, al.y, 24, al.facing, 1);
  });
  waveState.miniSkels.forEach(sk => {
    drawAspectSprite(g, SpriteEngine.getCharSprite('skeleton_1'), sk.x, sk.y, 17, 1, 1);
  });

  // 8) 플레이어 & 공전 무기 렌더링
  g.fillStyle = 'rgba(0,0,0,0.38)';
  g.beginPath(); g.ellipse(p.x, p.y + 13, 11, 4.5, 0, 0, Math.PI * 2); g.fill();
  const heroSpr = p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0
    ? SpriteEngine.getWhiteSilhouette(SpriteEngine.getCharSprite(ch.spriteKey))
    : getSafeCutoutSprite(SpriteEngine.getCharSprite(ch.spriteKey));
  const walkBob = p.moving ? Math.sin(p.walkT) * 2 : 0;
  drawAspectSprite(g, heroSpr, p.x, p.y + walkBob, 30, p.facing, 1);
  drawOrbitWeapons(g, p);

  // 9) 근접 슬래시 / 폭발 링 / 붉은 도장 이펙트
  waveState.slashes.forEach(sl => {
    const progress = 1 - (sl.life / Math.max(0.01, sl.maxLife));
    g.save();
    g.translate(sl.x, sl.y);
    g.globalAlpha = Math.max(0, 1 - progress);
    if (sl.isStamp) {
      const sc = 1.4 - progress * 0.4;
      g.scale(sc, sc);
      g.strokeStyle = '#e11d48';
      g.lineWidth = 3;
      g.strokeRect(-18, -11, 36, 22);
      g.fillStyle = 'rgba(225, 29, 72, 0.25)';
      g.fillRect(-18, -11, 36, 22);
      g.fillStyle = '#ffe4e6';
      g.font = 'bold 10px Galmuri9, monospace';
      g.textAlign = 'center';
      g.fillText('결재완료', 0, 4);
    } else if (sl.isRing) {
      g.strokeStyle = sl.ringColor || '#facc15';
      g.lineWidth = 3;
      g.beginPath(); g.arc(0, 0, sl.r * (0.4 + progress * 0.6), 0, Math.PI * 2); g.stroke();
    } else {
      const vfxImg = VFX_SPRITES[sl.sprite] || VFX_SPRITES.slash;
      const sz = Math.max(24, sl.r * 1.15);
      g.rotate(sl.ang || 0);
      if (sl.auraTier >= 2) { g.shadowColor = '#f43f5e'; g.shadowBlur = 10; }
      else if (sl.auraTier === 1) { g.shadowColor = '#facc15'; g.shadowBlur = 6; }
      g.drawImage(vfxImg, -sz / 2, -sz / 2, sz, sz);
    }
    g.restore();
  });

  // 10) 적 몬스터 렌더링 (박쥐 세로 높이 고정 · 지상 몹 통통 바운스)
  waveState.enemies.forEach(e => {
    if (e.hp <= 0) return;
    const frames = e.et.frames || ['slime_1'];
    const animIdx = Math.floor(e.animT) % frames.length;
    const frameKey = e.isElite && e.et.eliteFrame ? e.et.eliteFrame : frames[animIdx];
    let spr = SpriteEngine.getCharSprite(frameKey);
    if (e.hitFlash > 0) spr = SpriteEngine.getWhiteSilhouette(spr);
    else spr = getSafeCutoutSprite(spr);
    const fitMode = e.et.fitMode || 'max';
    const sz = e.isBoss ? 52 : (e.isElite ? 34 : (fitMode === 'height' ? 20 : 26));
    const isFlying = fitMode === 'height';
    const hopY = isFlying
      ? Math.sin(e.animT * 1.8) * 3
      : -Math.abs(Math.sin(e.animT * 1.4)) * (e.isBoss ? 3.5 : 2.6);
    const squashY = isFlying ? 1 : (1 + Math.sin(e.animT * 2.8) * 0.06);

    g.fillStyle = 'rgba(0,0,0,0.34)';
    g.beginPath(); g.ellipse(e.x, e.y + sz * 0.42, sz * 0.36, sz * 0.13, 0, 0, Math.PI * 2); g.fill();
    drawAspectSprite(g, spr, e.x, e.y + hopY, sz, e.facing, squashY, fitMode);

    if (e.isFeverMob) {
      g.strokeStyle = '#facc15';
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(e.x, e.y + hopY, e.r + 3, 0, Math.PI * 2); g.stroke();
    }
    if (e.chillT > 0 || e.burnT > 0 || e.poisonT > 0) {
      g.strokeStyle = e.chillT > 0 ? '#38bdf8' : (e.burnT > 0 ? '#f97316' : '#22c55e');
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(e.x, e.y, e.r + 2, 0, Math.PI * 2); g.stroke();
    }
    if (!e.isBoss && e.hp < e.maxHp) {
      const bw = e.isElite ? 28 : 20;
      g.fillStyle = '#181310';
      g.fillRect(e.x - bw / 2, e.y - sz * 0.55 - 4, bw, 3);
      g.fillStyle = e.isElite ? '#c084fc' : '#ef4444';
      g.fillRect(e.x - bw / 2, e.y - sz * 0.55 - 4, Math.max(1, bw * (e.hp / e.maxHp)), 3);
    }
  });

  // 11) 번개/비전 체인 아크 선 렌더링
  waveState.arcs.forEach(arc => {
    const alpha = clamp(arc.life / Math.max(0.01, arc.maxLife), 0, 1);
    drawZigzagArc(g, arc.x1, arc.y1, arc.x2, arc.y2, arc.color, alpha);
  });

  // 12) 플레이어 투사체 (잔상 Trail + 본체)
  waveState.projectiles.forEach(pr => {
    if (pr.trail && pr.trail.length > 1) {
      g.save();
      g.strokeStyle = pr.elem === '화염' ? '#fb923c'
        : (pr.elem === '빙결' ? '#38bdf8'
        : (pr.elem === '공허' ? '#c084fc'
        : (pr.auraTier >= 2 ? '#f43f5e' : '#fef08a')));
      g.lineWidth = pr.auraTier >= 1 ? 3.2 : 2.2;
      g.globalAlpha = 0.55;
      g.beginPath();
      g.moveTo(pr.trail[0].x, pr.trail[0].y);
      for (let t = 1; t < pr.trail.length; t++) g.lineTo(pr.trail[t].x, pr.trail[t].y);
      g.lineTo(pr.x, pr.y);
      g.stroke();
      g.restore();
    }
    const vfxImg = VFX_SPRITES[pr.sprite] || VFX_SPRITES.arrow;
    const ang = Math.atan2(pr.vy, pr.vx);
    g.save();
    g.translate(pr.x, pr.y);
    g.rotate(ang);
    g.drawImage(vfxImg, -8, -8, 16, 16);
    g.restore();
  });

  // 13) 고대비 적 탄막
  waveState.enemyBullets.forEach(b => {
    g.save();
    g.fillStyle = '#e11d48';
    g.beginPath(); g.arc(b.x, b.y, 5.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff1f2';
    g.beginPath(); g.arc(b.x, b.y, 2.5, 0, Math.PI * 2); g.fill();
    g.restore();
  });

  // 14) 스파크 & 바이옴 환경 파티클
  waveState.particles.forEach(pt => {
    g.save();
    g.globalAlpha = clamp(pt.life / Math.max(0.01, pt.maxLife), 0, 1);
    g.fillStyle = pt.color;
    g.fillRect(pt.x - pt.sz / 2, pt.y - pt.sz / 2, pt.sz, pt.sz);
    g.restore();
  });
  waveState.ambientParticles.forEach(pt => {
    const pulse = 0.35 + Math.abs(Math.sin(pt.phase)) * 0.45;
    g.save();
    g.globalAlpha = pulse;
    g.fillStyle = pt.biomeIdx === 0 ? '#fef08a'
      : (pt.biomeIdx === 1 ? '#fde68a'
      : (pt.biomeIdx === 2 ? '#fb923c' : '#c084fc'));
    g.beginPath(); g.arc(pt.x, pt.y, pt.sz, 0, Math.PI * 2); g.fill();
    g.restore();
  });

  // 15) 독립 위성 (고장난 나침반 / 블랙홀)
  waveState.orbs.forEach(orb => {
    const ox = p.x + Math.cos(orb.ang) * orb.r;
    const oy = p.y + Math.sin(orb.ang) * orb.r;
    const spr = orb.wid === 'r_blackhole' ? VFX_SPRITES.void : VFX_SPRITES.orbital;
    g.drawImage(spr, ox - 8, oy - 8, 16, 16);
  });

  // 16) 플로팅 텍스트
  waveState.floats.forEach(fl => {
    g.save();
    g.globalAlpha = clamp(fl.life / Math.max(0.01, fl.maxLife), 0, 1);
    g.font = `bold ${fl.size}px Galmuri9, monospace`;
    g.textAlign = 'center';
    g.lineWidth = 3;
    g.strokeStyle = '#181310';
    g.strokeText(fl.text, fl.x, fl.y);
    g.fillStyle = fl.color;
    g.fillText(fl.text, fl.x, fl.y);
    g.restore();
  });

  // 17) 보스 2페이즈 각성 펄스 & 보스 출현 배너
  if (waveState.phase2PulseT > 0) {
    g.save();
    g.fillStyle = `rgba(225, 29, 72, ${(waveState.phase2PulseT / 0.65) * 0.28})`;
    g.fillRect(0, 0, INT_W, INT_H);
    g.restore();
  }
  if (waveState.bossBannerT > 0) {
    g.save();
    g.globalAlpha = Math.min(1, waveState.bossBannerT);
    g.fillStyle = 'rgba(24, 15, 12, 0.84)';
    g.fillRect(INT_W / 2 - 190, 52, 380, 34);
    g.strokeStyle = '#e11d48';
    g.lineWidth = 2;
    g.strokeRect(INT_W / 2 - 190, 52, 380, 34);
    g.fillStyle = '#fde047';
    g.font = 'bold 14px Galmuri9, monospace';
    g.textAlign = 'center';
    g.fillText(waveState.bossBannerText, INT_W / 2, 74);
    g.restore();
  }

  // 18) 모바일 가상 조이스틱 시각화
  if (joy.active) {
    g.save();
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 2;
    g.beginPath(); g.arc(joy.sx, joy.sy, 28, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(250,204,21,0.55)';
    g.beginPath(); g.arc(joy.cx, joy.cy, 12, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  g.restore();
}

// ============================================================================
// 10. 60fps 메인 루프 (일시정지 절전 & 히트스톱 지원)
// ============================================================================
function battleLoop(ts) {
  if (state.phase !== 'BATTLE' || state.paused) {
    battleRaf = null;
    return;
  }
  const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  lastTs = ts;

  if (shakeT > 0) {
    shakeT -= rawDt;
    if (shakeT <= 0) shakeMag = 0;
  }

  if (hitStop > 0) {
    hitStop -= rawDt;
  } else {
    updateBattle(rawDt);
  }

  renderBattle();
  if (state.phase === 'BATTLE' && !state.paused) {
    battleRaf = requestAnimationFrame(battleLoop);
  } else {
    battleRaf = null;
  }
}