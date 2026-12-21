// ============================================================================
// js/combat.js - v11.0 전투 엔진 (투사체 비율 · 황금고블린 부드러운 이동 · 고대유물 18선)
// ============================================================================

import {
  MAX_WAVES, BIOMES, CHARACTERS, ITEMS_BY_ID, ENEMY_TYPES, ELITE_AURAS, getWaveConfig
} from './data.js';
import { SpriteEngine, VFX_SPRITES } from './sprites.js';
import {
  state, clamp, recalcStats, rollShop, savePrepCheckpoint,
  processWaveEndEconomyAndProducers, getEquippedWeapons, getRelicBuffLinks
} from './bag-shop.js';
import {
  ensureAchievementArchive, trackAchievementStat, markAchievementFlag, checkAllAchievements
} from './achievements.js';
import { hasAncientRelic, rollWanderingShopOffers } from './ancient-relics.js';

const $ = id => document.getElementById(id);

export const INT_W = 768;
export const INT_H = 432;
const ARENA_L = 34;
const ARENA_R = INT_W - 34;
const ARENA_T = 36;
const ARENA_B = INT_H - 34;

const MAX_PLAYER_PROJ = 140;
const MAX_ENEMY_BULLETS = 80;
const MAX_PARTICLES = 160;
const MAX_FLOATS = 60;

export const keys = {};
export const joy = { active: false, id: null, sx: 0, sy: 0, cx: 0, cy: 0 };
export function resetJoy() {
  joy.active = false;
  joy.id = null;
  joy.sx = 0; joy.sy = 0; joy.cx = 0; joy.cy = 0;
}

let hooks = {
  setPhase: () => {},
  showToast: () => {},
  onAchievementUnlock: () => {},
  sfx: {
    hit:()=>{}, snap:()=>{}, shoot:()=>{}, slash:()=>{}, coin:()=>{},
    buy:()=>{}, merge:()=>{}, evolve:()=>{}, hurt:()=>{}, rush:()=>{},
    boss:()=>{}, boom:()=>{}, fever:()=>{}, mythic:()=>{}
  },
  endGame: () => {}
};
export function bindCombatHooks(h) { hooks = { ...hooks, ...h }; }

let rafId = null;
let lastTs = 0;
let waveState = null;

// ============================================================================
// 1. 캔버스 크기 조정 & 루프 제어
// ============================================================================
export function resizeBattleCanvas() {
  const c = $('gameCanvas');
  if (!c) return;
  if (c.width !== INT_W || c.height !== INT_H) {
    c.width = INT_W;
    c.height = INT_H;
  }
}

export function stopBattleLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

export function setBattlePaused(paused) {
  state.paused = !!paused;
  if (state.paused) {
    stopBattleLoop();
  } else if (state.phase === 'BATTLE' && waveState) {
    lastTs = performance.now();
    if (rafId === null) rafId = requestAnimationFrame(battleLoop);
  }
}

// ============================================================================
// 2. 유틸리티 · 파티클 · 팝업 VFX · 플로팅 텍스트 · 배너
// ============================================================================
function getSafeCutoutSprite(spr) {
  if (!spr) return null;
  return spr._isCustom ? spr : SpriteEngine.getPaperCutoutSprite(spr);
}

function addSparkParticles(x, y, color = '#fde047', count = 3, speed = 75) {
  if (!waveState) return;
  for (let i = 0; i < count; i++) {
    if (waveState.particles.length >= MAX_PARTICLES) waveState.particles.shift();
    const ang = Math.random() * Math.PI * 2;
    const spd = speed * (0.35 + Math.random() * 0.75);
    waveState.particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      color,
      size: 2 + Math.random() * 2,
      life: 0.18 + Math.random() * 0.22,
      maxLife: 0.40
    });
  }
}

function addPopVfx(x, y, sprite, size = 28, life = 0.16, ang = Math.random() * Math.PI * 2, tintColor = null) {
  if (!waveState) return;
  waveState.slashes.push({
    x, y, r: size, ang,
    sprite,
    isPop: true,
    tintColor,
    life,
    maxLife: life
  });
}

function addFloatText(x, y, text, color = '#ffffff', size = 11) {
  if (!waveState) return;
  if (waveState.floats.length >= MAX_FLOATS) waveState.floats.shift();
  waveState.floats.push({
    x: x + (Math.random() - 0.5) * 10,
    y: y - 6,
    text,
    color,
    size,
    life: 0.62,
    maxLife: 0.62
  });
}

function showWaveBanner(text, dur = 1.6) {
  const el = $('waveEventBanner');
  if (!el) return;
  el.textContent = text;
  el.classList.remove('hidden');
  if (waveState) waveState.bannerT = dur;
}

function pushProjectile(p) {
  if (!waveState) return;
  if (waveState.projectiles.length >= MAX_PLAYER_PROJ) waveState.projectiles.shift();
  p.trail = [];
  if (p.sprite === 'shuriken' || p.sprite === 'boomerang' || p.sprite === 'void' || p.sprite === 'spin') {
    p.selfSpin = true;
    p.spinAng = Math.random() * Math.PI * 2;
  }
  waveState.projectiles.push(p);
}

function pushEnemyBullet(b) {
  if (!waveState) return;
  if (waveState.eBullets.length >= MAX_ENEMY_BULLETS) waveState.eBullets.shift();
  waveState.eBullets.push(b);
}

function findNearestEnemy(x, y, maxRange = 9999, excludeSet = null) {
  if (!waveState) return null;
  let best = null;
  let bestD2 = maxRange * maxRange;
  for (let i = 0; i < waveState.enemies.length; i++) {
    const e = waveState.enemies[i];
    if (e.hp <= 0) continue;
    if (excludeSet && excludeSet.has(e)) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = e;
    }
  }
  return best;
}

function spawnMiniBlackhole(x, y, dmg) {
  if (!waveState) return;
  if (waveState.blackholes.length >= 6) waveState.blackholes.shift();
  waveState.blackholes.push({
    x, y,
    r: 68,
    dmg: Math.max(12, Math.round(dmg * 0.42)),
    life: 2.5,
    maxLife: 2.5,
    tickT: 0.15
  });
}

function buildBiomeProps(biomeId) {
  const propMap = {
    grass:   ['prop_grass_bush', 'prop_grass_sign', 'prop_grass_stump', 'prop_grass_flowers'],
    desert:  ['prop_desert_cactus', 'prop_desert_pillar', 'prop_desert_pot', 'prop_desert_tumbleweed'],
    volcano: ['prop_volcano_rock', 'prop_volcano_brazier', 'prop_volcano_magma', 'prop_volcano_bones'],
    abyss:   ['prop_abyss_obelisk', 'prop_abyss_skulls', 'prop_abyss_candelabra', 'prop_abyss_rune']
  };
  const keysList = propMap[biomeId] || propMap.grass;
  const spots = [
    { x: 64, y: 66 }, { x: INT_W - 64, y: 66 },
    { x: 64, y: INT_H - 64 }, { x: INT_W - 64, y: INT_H - 64 },
    { x: 112, y: INT_H / 2 }, { x: INT_W - 112, y: INT_H / 2 }
  ];
  return spots.map((pt, i) => ({
    x: pt.x, y: pt.y,
    key: keysList[i % keysList.length]
  }));
}

function buildAmbientParticles(biomeId) {
  const arr = [];
  const colors = {
    grass:   ['#bef264', '#fef08a', '#ffffff'],
    desert:  ['#fcd34d', '#d97706', '#fde68a'],
    volcano: ['#fb923c', '#facc15', '#ef4444'],
    abyss:   ['#c084fc', '#818cf8', '#f472b6']
  }[biomeId] || ['#ffffff'];
  for (let i = 0; i < 20; i++) {
    arr.push({
      x: ARENA_L + Math.random() * (ARENA_R - ARENA_L),
      y: ARENA_T + Math.random() * (ARENA_B - ARENA_T),
      vx: biomeId === 'desert' ? (24 + Math.random() * 26) : (Math.random() - 0.5) * 14,
      vy: biomeId === 'volcano' ? -(14 + Math.random() * 18) : (Math.random() - 0.5) * 12,
      size: 1.5 + Math.random() * 2,
      color: colors[i % colors.length],
      alpha: 0.25 + Math.random() * 0.4
    });
  }
  return arr;
}

// ============================================================================
// 3. 전투 시작 & 런타임 무기·동료·위성 구성
// ============================================================================
export function startWaveBattle() {
  recalcStats(true);
  const cfg = getWaveConfig(state.wave);
  const biome = BIOMES[cfg.biomeIdx] || BIOMES[0];
  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  const st = state.stats;
  const arIds = state.runTrack?.ancientRelics || [];
  const hasAR = (id) => hasAncientRelic(arIds, id);

  state.paused = false;
  state.waveDmgMap = new Map();
  resetJoy();
  Object.keys(keys).forEach(k => { keys[k] = false; });

  const p = state.player;
  p.x = INT_W / 2;
  p.y = INT_H / 2;
  p.vx = 0; p.vy = 0;
  p.facing = 1;
  p.invuln = 0.5;
  p.walkT = 0;
  p.dustT = 0;
  p.moving = false;
  p.hasteT = st.foodStartHaste ? 8.0 : 0;
  p.revived = false;

  if (st.gimmicks.has('blood_contract') && !hasAR('ar_thin_ice')) {
    p.hp = Math.max(1, Math.round(p.hp * 0.85));
  }

  const copyMap = new Map();
  const links = getRelicBuffLinks();
  links.forEach(l => {
    const rDef = ITEMS_BY_ID[l.from.id];
    if (rDef?.dirBuff?.copyRight) {
      const s = l.from.star || 1;
      const isMythicTarget = ITEMS_BY_ID[l.to.id]?.tier === 'mythic';
      const mult = isMythicTarget
        ? (s === 1 ? 0.55 : (s === 2 ? 0.70 : 0.85))
        : (s === 1 ? 0.70 : (s === 2 ? 0.90 : 1.15));
      copyMap.set(l.to.uid, Math.max(copyMap.get(l.to.uid) || 0, mult));
    }
  });

  // 고대유물 [두 얼굴의 꼭두각시]: 진형판 최좌측 2배 / 최우측 비활성화
  const equippedWeapons = getEquippedWeapons();
  let leftMostUid = null, rightMostUid = null;
  if (hasAR('ar_two_face_puppet') && equippedWeapons.length >= 1) {
    const sortedByX = [...equippedWeapons].sort((a, b) => (a.xPct ?? 50) - (b.xPct ?? 50));
    leftMostUid = sortedByX[0].uid;
    if (sortedByX.length >= 2) rightMostUid = sortedByX[sortedByX.length - 1].uid;
  }

  const runtimeWeapons = [];
  const pushRuntimeWeapon = (it, copyMult = 1.0) => {
    const def = ITEMS_BY_ID[it.id];
    if (!def || def.type !== 'weapon') return;
    if (rightMostUid !== null && it.uid === rightMostUid && copyMult === 1.0) return;

    const sb = st.slotBuffs.get(it.uid) || { dmgPct:0, cdrPct:0, crit:0, bonusProj:0, vamp:0, pierce:0, philoAmp:false };
    const starM = it.star === 1 ? 1.0 : (it.star === 2 ? 1.65 : 2.40);
    const forgeLv = it.forgeLv || 0;
    const forgeDmgM = 1 + forgeLv * 0.06;
    const forgeCdr = forgeLv * 0.05;
    const forgeCrit = forgeLv * 0.03;
    const forgeRngPct = forgeLv * 0.05;
    const styleMult = def.style === 'melee' ? (ch.meleeMult || 1) : (ch.rangeMult || 1);
    const elemBonus = def.elem && def.elem !== 'none' ? (st.elemDmgPct || 0) : 0;
    const fafnirBonus = (def.elem === '화염' && st.gimmicks.has('fafnir_scale'))
      ? ((st.gimmickStars.get('fafnir_scale') || 1) === 1 ? 0.35 : ((st.gimmickStars.get('fafnir_scale') || 1) === 2 ? 0.55 : 0.80))
      : 0;

    // 고대유물 무기별 보정
    let arDmgMult = 1.0;
    let arCdrBonus = 0;
    let arCdMult = 1.0;
    let arRngMult = 1.0;
    let arPierceAdd = 0;

    if (hasAR('ar_light_shadow')) {
      if ((it.xPct ?? 50) < 50) { arDmgMult *= 1.35; arCdrBonus += 0.35; }
      else { arDmgMult *= 0.75; arCdrBonus -= 0.25; }
    }
    if (hasAR('ar_heavy_weight')) { arDmgMult *= 2.4; arCdMult *= 2.0; }
    if (hasAR('ar_fanatic_arcane')) {
      const isMagic = def.cls === '마법사' || (def.elem && def.elem !== 'none');
      if (isMagic) { arDmgMult *= 1.30; arCdrBonus += 0.15; }
      else arDmgMult *= 0.50;
    }
    if (hasAR('ar_folded_bowstring')) {
      if (def.style === 'melee') arCdMult *= 0.60;
      else arRngMult *= 0.30;
    }
    if (hasAR('ar_broken_gatling') && def.style === 'ranged') {
      arCdMult *= 0.50;
      arPierceAdd += 1;
    }
    if (hasAR('ar_greenhouse_plant')) arDmgMult *= 0.65;
    if (leftMostUid !== null && it.uid === leftMostUid) arDmgMult *= 2.0;

    const totalCdr = clamp((st.cdrPct || 0) + (sb.cdrPct || 0) + forgeCdr + arCdrBonus, -0.5, 0.78);
    let cd = Math.max(0.12, def.cd * (1 - totalCdr) * arCdMult);

    // 고대유물 [일격필살의 목검]: 쿨타임 2.0초 고정, 잃은 공속 10%당 피해 +20%
    if (hasAR('ar_wooden_sword')) {
      if (cd < 2.0) {
        const lostSpeedRatio = (2.0 / Math.max(0.12, cd)) - 1;
        arDmgMult *= (1 + Math.max(0, lostSpeedRatio) * 2.0);
      }
      cd = 2.0;
    }

    const dmg = Math.max(1, Math.round(
      def.dmg * starM * forgeDmgM * styleMult * copyMult * arDmgMult *
      (1 + (st.dmgPct || 0) + (sb.dmgPct || 0) + elemBonus + fafnirBonus)
    ));
    const rng = Math.max(28, Math.round(
      def.rng * (1 + (def.style === 'melee' ? (st.aoePct || 0) * 0.5 : (st.rngPct || 0)) + forgeRngPct) * arRngMult
    ));
    const crit = clamp((st.crit || 0.05) + (def.critBonus || 0) + (sb.crit || 0) + forgeCrit, 0, 1);
    const projCount = (def.projCount || 1) + (def.style === 'ranged' ? ((st.bonusProj || 0) + (sb.bonusProj || 0)) : 0);
    const pierce = (def.pierce || 0) + (st.pierce || 0) + (sb.pierce || 0) + arPierceAdd;
    const vamp = (st.lifesteal || 0) + (def.vamp || 0) + (sb.vamp || 0);

    runtimeWeapons.push({
      uid: it.uid,
      id: it.id,
      def,
      star: it.star || 1,
      evoTier: it.evoTier || 0,
      dmg,
      baseCd: cd,
      t: Math.random() * Math.min(0.35, cd),
      rng,
      crit,
      projCount,
      pierce,
      vamp,
      atkCount: 0,
      philoAmp: !!sb.philoAmp,
      isCopy: copyMult !== 1.0
    });
  };

  equippedWeapons.forEach(it => {
    pushRuntimeWeapon(it, 1.0);
    if (copyMap.has(it.uid)) pushRuntimeWeapon(it, copyMap.get(it.uid));
  });

  if (!runtimeWeapons.length) {
    runtimeWeapons.push({
      uid: -1, id: 'iron_sword', def: ITEMS_BY_ID['iron_sword'],
      star: 1, evoTier: 0, dmg: 13, baseCd: hasAR('ar_wooden_sword') ? 2.0 : 0.78, t: 0.1,
      rng: 48, crit: 0.05, projCount: 1, pierce: 0, vamp: 0, atkCount: 0, philoAmp: false, isCopy: false
    });
  }

  const allies = [];
  const pushAlly = (it, copyMult = 1.0) => {
    const def = ITEMS_BY_ID[it.id];
    if (!def || !def.allyType) return;
    const sb = st.slotBuffs.get(it.uid) || { dmgPct:0, vamp:0 };
    const starM = it.star === 1 ? 1.0 : (it.star === 2 ? 1.65 : 2.40);
    const dmg = Math.max(2, Math.round((def.allyDmg || 20) * starM * copyMult * (1 + (st.allyDmgPct || 0) + (sb.dmgPct || 0))));
    const cd = Math.max(0.22, (def.allyCd || 0.9) * (1 - clamp(st.allyCdrPct || 0, 0, 0.65)));
    allies.push({
      uid: it.uid + (copyMult !== 1.0 ? 10000 : 0),
      id: it.id,
      def,
      dmg,
      cd,
      vamp: (st.allyVamp || 0) + (sb.vamp || 0),
      x: p.x + (Math.random() - 0.5) * 40,
      y: p.y + (Math.random() - 0.5) * 40,
      orbitAng: Math.random() * Math.PI * 2,
      t: Math.random() * 0.4,
      rng: def.allyRng || 150,
      facing: 1,
      lungeT: 0,
      lungeAng: 0,
      necroT: 2.2
    });
  };
  state.bagItems.forEach(it => {
    const def = ITEMS_BY_ID[it.id];
    if (def?.allyType) {
      pushAlly(it, 1.0);
      if (copyMap.has(it.uid)) pushAlly(it, copyMap.get(it.uid));
    }
  });

  const orbs = [];
  if (st.gimmicks.has('broken_compass')) {
    const s = st.gimmickStars.get('broken_compass') || 1;
    const cnt = s === 1 ? 2 : (s === 2 ? 3 : 4);
    for (let i = 0; i < cnt; i++) {
      orbs.push({ wid: 'r_broken_compass', ang: (i * Math.PI * 2) / cnt, r: 58, spd: 2.6, dmg: 18 + s * 8, hitCd: new Map() });
    }
  }
  if (st.gimmicks.has('blackhole')) {
    const s = st.gimmickStars.get('blackhole') || 1;
    const cnt = s === 1 ? 4 : (s === 2 ? 5 : 6);
    for (let i = 0; i < cnt; i++) {
      orbs.push({ wid: 'r_blackhole', ang: (i * Math.PI * 2) / cnt, r: 74, spd: -2.1, dmg: 28 + s * 12, pull: true, hitCd: new Map() });
    }
  }

  const effectiveDuration = (!cfg.bossId && hasAR('ar_short_hourglass'))
    ? Math.max(10, Math.round(cfg.duration * 0.70))
    : cfg.duration;

  waveState = {
    cfg,
    biome,
    elapsed: 0,
    duration: effectiveDuration,
    spawnT: 0.4,
    goldGoblinSpawned: false,
    bossSpawned: false,
    bossSpawnElapsed: 0,
    bossDefeated: false,
    feverMode: false,
    feverT: 0,
    feverSpawnT: 0,
    rushTriggered: false,
    shrineSpawned: false,
    shrine: null,
    enemies: [],
    projectiles: [],
    eBullets: [],
    drops: [],
    slashes: [],
    arcs: [],
    particles: [],
    floats: [],
    hazards: [],
    blackholes: [],
    allies,
    miniSkels: [],
    orbs,
    weapons: runtimeWeapons,
    props: buildBiomeProps(biome.id),
    ambient: buildAmbientParticles(biome.id),
    hitCount: 0,
    throwCount: 0,
    gunShotCount: 0,
    assassinHasteT: 0,
    turretT: 2.2,
    shake: 0,
    hitStop: 0,
    redPulse: 0,
    bannerT: 0,
    waveKills: 0,
    waveLootGold: 0,
    waveRelicCoins: 0,
    damageTaken: 0,
    healTotal: 0,
    killByWeapon: new Map(),
    hasPhoenixRevive: runtimeWeapons.some(rw => rw.id === 'w_phoenix_bow'),
    hasBerserkerLord: allies.some(al => al.id === 's_berserker_lord')
  };

  if ($('bossHpBarWrap')) $('bossHpBarWrap').classList.add('hidden');
  if ($('waveEventBanner')) $('waveEventBanner').classList.add('hidden');
  if ($('hudShrineMarker')) $('hudShrineMarker').classList.toggle('hidden', !cfg.shrine);
  if ($('hudRushMarker')) $('hudRushMarker').classList.toggle('hidden', !cfg.rushAt);

  hooks.setPhase('BATTLE');
  showWaveBanner(`${biome.icon} WAVE ${state.wave} — ${biome.name}`, 1.5);

  lastTs = performance.now();
  stopBattleLoop();
  rafId = requestAnimationFrame(battleLoop);
}

// ============================================================================
// 4. 몬스터 · 보스 · 성소 스폰
// ============================================================================
function spawnEnemy(typeId, opts = {}) {
  if (!waveState) return null;
  const et = ENEMY_TYPES[typeId] || ENEMY_TYPES.slime;
  const w = state.wave;
  const isBoss = !!et.isBoss;
  const isElite = !isBoss && !!opts.isElite;
  const isFeverMob = !!opts.isFeverMob;
  const arIds = state.runTrack?.ancientRelics || [];
  const hourglassSpdMult = hasAncientRelic(arIds, 'ar_short_hourglass') ? 0.85 : 1.0;

  const side = Math.floor(Math.random() * 4);
  let x = ARENA_L + Math.random() * (ARENA_R - ARENA_L);
  let y = ARENA_T + Math.random() * (ARENA_B - ARENA_T);
  if (side === 0) y = ARENA_T + 8;
  else if (side === 1) y = ARENA_B - 8;
  else if (side === 2) x = ARENA_L + 8;
  else x = ARENA_R - 8;
  if (opts.x !== undefined) x = opts.x;
  if (opts.y !== undefined) y = opts.y;

  const hpScale = Math.pow(1.25, Math.max(0, w - 1)) * (state.overdriveMode ? 1.25 : 1.0);
  const dmgScale = 1 + Math.max(0, w - 1) * 0.12;
  const baseHp = isFeverMob
    ? Math.max(12, Math.round(24 * Math.pow(1.12, Math.max(0, w - 1))))
    : Math.round(et.hp * (isBoss ? (1 + w * 0.09) : hpScale) * (isElite ? 3.4 : 1.0));

  let aura = null;
  if (isElite) {
    const auraKeys = Object.keys(ELITE_AURAS);
    aura = ELITE_AURAS[auraKeys[Math.floor(Math.random() * auraKeys.length)]] || null;
  }
  const auraSpdMult = aura?.id === 'swift' ? 1.35 : 1.0;

  const enemy = {
    typeId,
    et,
    x, y,
    vx: 0, vy: 0,
    hp: baseHp,
    maxHp: baseHp,
    dmg: isFeverMob ? 0 : Math.round(et.dmg * dmgScale * (isElite ? 1.50 : 1.0)),
    spd: et.spd * (isElite ? 1.10 : 1.0) * auraSpdMult * hourglassSpdMult,
    gold: isFeverMob ? (typeId === 'gold_goblin' ? 10 : 3) : Math.round(et.gold * (isElite ? 3.0 : 1.0)),
    r: isBoss ? 25 : (isElite ? 17 : 12),
    isBoss,
    isElite,
    aura,
    isFeverMob,
    facing: 1,
    animT: Math.random() * 10,
    hitFlash: 0,
    shootT: 1.2 + Math.random() * 1.2,
    patternT: isBoss ? 2.6 : 0,
    patternIdx: 0,
    phase2: false,
    coinDropT: 1.4,
    burnT: 0, burnDps: 0,
    chillT: 0,
    freezeT: 0,
    poisonT: 0, poisonDps: 0,
    bleedT: 0, bleedDps: 0
  };
  waveState.enemies.push(enemy);
  return enemy;
}

function spawnAncientShrine() {
  if (!waveState) return;
  const isGoldShrine = Math.random() < 0.45;
  waveState.shrine = {
    x: 160 + Math.random() * (INT_W - 320),
    y: 110 + Math.random() * (INT_H - 220),
    kind: isGoldShrine ? 'gold' : 'heal',
    r: 38,
    prog: 0,
    need: 1.2,
    done: false
  };
  showWaveBanner(isGoldShrine ? '⛩️ 황금 성소 출현! (1.2초 머무르기)' : '⛩️ 치유 성소 출현! (1.2초 머무르기)', 2.0);
  hooks.sfx.coin();
}

// ============================================================================
// 5. 데미지 · 상태이상 · 처치 · 무기 발사
// ============================================================================
function damageEnemy(e, rawDmg, critChance, wid, opts = {}) {
  if (!waveState || !e || e.hp <= 0) return 0;
  const st = state.stats;
  const p = state.player;
  const arIds = state.runTrack?.ancientRelics || [];

  let dmg = rawDmg;

  // 고대유물 [독수리의 외눈안경]: 멀수록 최대 2배, 가까울수록 최대 -50%
  if (hasAncientRelic(arIds, 'ar_eagle_monocle') && !opts.isDot) {
    const distToP = Math.hypot(e.x - p.x, e.y - p.y);
    const distMult = clamp(0.5 + (distToP / 240) * 1.5, 0.5, 2.0);
    dmg *= distMult;
  }

  if (st.synLevels['광전사'] >= 2 && p.maxHp > 0) {
    const missingPct = clamp(1 - p.hp / p.maxHp, 0, 1);
    dmg *= (1 + missingPct * 0.60);
  }
  if (e.poisonT > 0) dmg *= 1.10;
  if ((e.isBoss || e.isElite) && st.gimmicks.has('contract_kill')) {
    const ks = st.gimmickStars.get('contract_kill') || 1;
    dmg *= (1 + (ks === 1 ? 0.35 : (ks === 2 ? 0.55 : 0.80)));
  }

  // 결재완료 / 칙령 / 저승사자의 손길 타격 카운트
  let stampTriggered = false;
  const hasStamp = st.gimmicks.has('approved') || st.gimmicks.has('decree') || st.gimmicks.has('reaper_touch');
  if (hasStamp && !opts.isStampEcho && !opts.isDot) {
    waveState.hitCount++;
    const sLv = Math.max(
      st.gimmickStars.get('approved') || 0,
      st.gimmickStars.get('decree') || 0,
      st.gimmickStars.get('reaper_touch') || 0
    );
    const every = sLv >= 3 ? 6 : (sLv === 2 ? 8 : 10);
    if (waveState.hitCount % every === 0) {
      stampTriggered = true;
      dmg *= 3.0;
      trackAchievementStat(state.saveData.archive, 'stampCount', 1, hooks.onAchievementUnlock);
      addPopVfx(e.x, e.y - 6, 'stamp', 38, 0.36, 0, '#ef4444');
      addFloatText(e.x, e.y - 20, '결재완료!', '#f87171', 12);
      if (st.gimmicks.has('reaper_touch') && !e.isBoss && e.hp / e.maxHp <= 0.25) {
        dmg = e.hp + 999;
        addFloatText(e.x, e.y - 32, '💀 즉결처형!', '#c084fc', 12);
      }
      if (st.gimmicks.has('decree')) {
        waveState.enemies.forEach(other => {
          if (other !== e && other.hp > 0) {
            damageEnemy(other, rawDmg * 1.4, 1.0, 'r_decree', { isStampEcho: true, forceCrit: true });
          }
        });
      }
    }
  }

  const effCrit = clamp(critChance + (e.bleedT > 0 ? 0.15 : 0), 0, 1);
  const isCrit = !!opts.forceCrit || stampTriggered || (Math.random() < effCrit);
  if (isCrit) {
    let cm = st.critDmg || 1.75;
    const wDef = ITEMS_BY_ID[wid];
    if (wDef?.chillCritBonus && (e.chillT > 0 || e.freezeT > 0)) {
      cm += wDef.chillCritBonus;
      if (wid === 'w_frost_sword') addPopVfx(e.x, e.y, 'boom_ice', 32, 0.20, Math.random() * Math.PI, '#7dd3fc');
    }
    dmg *= cm;
  }

  const finalDmg = Math.max(1, Math.round(dmg));
  e.hp -= finalDmg;
  e.hitFlash = 0.10;

  const recKey = wid || 'iron_sword';
  state.waveDmgMap.set(recKey, (state.waveDmgMap.get(recKey) || 0) + finalDmg);
  state.totalRunDmgMap.set(recKey, (state.totalRunDmgMap.get(recKey) || 0) + finalDmg);

  const wDef = ITEMS_BY_ID[wid];
  const isMythicCrit = isCrit && wDef?.tier === 'mythic';
  if (!opts.isDot) {
    if (isCrit || !wDef || wDef.tier !== 'common' || Math.random() < 0.45) {
      addPopVfx(e.x, e.y, 'hit_spark', isCrit ? 26 : 18, 0.13);
    }
    addFloatText(
      e.x, e.y - 8,
      isCrit ? `${finalDmg}!` : `${finalDmg}`,
      isMythicCrit ? '#fde047' : (isCrit ? '#fbbf24' : '#ffffff'),
      isMythicCrit ? 14 : (isCrit ? 12 : 10)
    );
  }
  if (isMythicCrit && (e.isBoss || e.isElite)) {
    waveState.hitStop = Math.max(waveState.hitStop, 0.025);
  }

  const vamp = opts.vamp || 0;
  if (vamp > 0 && !opts.isDot && !hasAncientRelic(arIds, 'ar_thin_ice') && Math.random() < clamp(vamp * 2.5, 0, 0.85)) {
    const heal = Math.max(1, Math.round(finalDmg * vamp));
    if (p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + heal);
      waveState.healTotal += heal;
    }
  }

  const elem = opts.elem;
  const philoM = opts.philoAmp ? 2.0 : 1.0;
  if (elem && elem !== 'none' && !opts.isDot) {
    if (elem === '화염') { e.burnT = 3.0 * philoM; e.burnDps = Math.max(e.burnDps, finalDmg * 0.22 * philoM); }
    else if (elem === '빙결') {
      e.chillT = Math.max(e.chillT, 2.5 * philoM);
      if (wid === 'w_frostmourne' && !e.isBoss) e.freezeT = Math.max(e.freezeT, 1.5);
    }
    else if (elem === '독') { e.poisonT = 3.0 * philoM; e.poisonDps = Math.max(e.poisonDps, finalDmg * 0.18 * philoM); }
    else if (elem === '출혈') { e.bleedT = 3.0 * philoM; e.bleedDps = Math.max(e.bleedDps, finalDmg * 0.20 * philoM); }

    if (e.isBoss && e.burnT > 0 && e.chillT > 0 && e.poisonT > 0 && e.bleedT > 0) {
      markAchievementFlag(state.saveData.archive, 'fourDebuffsBoss', hooks.onAchievementUnlock);
    }

    if (st.synLevels['마법사'] >= 2 && !opts.isElemEcho && Math.random() < 0.25) {
      waveState.slashes.push({ x: e.x, y: e.y, r: 34, ang: 0, isRing: true, ringColor: '#c084fc', life: 0.20, maxLife: 0.20 });
      waveState.enemies.forEach(o => {
        if (o !== e && o.hp > 0 && (o.x - e.x) ** 2 + (o.y - e.y) ** 2 <= 42 * 42) {
          damageEnemy(o, finalDmg * 0.45, 0, wid, { isElemEcho: true, isDot: true });
        }
      });
    }
  }

  if (e.hp <= 0) {
    handleEnemyDeath(e, wid);
  }
  return finalDmg;
}

function handleEnemyDeath(e, wid) {
  if (!waveState) return;
  state.kills++;
  waveState.waveKills++;
  const kKey = wid || 'iron_sword';
  waveState.killByWeapon.set(kKey, (waveState.killByWeapon.get(kKey) || 0) + 1);

  const arc = state.saveData.archive;
  if (wid === 'w_pebble') trackAchievementStat(arc, 'pebbleKills', 1, hooks.onAchievementUnlock);
  if (wid === 'r_blackhole') trackAchievementStat(arc, 'blackholeKills', 1, hooks.onAchievementUnlock);
  if (e.typeId === 'gold_goblin') trackAchievementStat(arc, 'goldGoblinKills', 1, hooks.onAchievementUnlock);
  if (state.stats.gimmicks.has('buldak') && ITEMS_BY_ID[wid]?.style === 'ranged') {
    trackAchievementStat(arc, 'buldakKills', 1, hooks.onAchievementUnlock);
  }

  addSparkParticles(e.x, e.y, e.isBoss ? '#fde047' : (e.isElite ? (e.aura?.color || '#c084fc') : '#fca5a5'), e.isBoss ? 22 : 7, e.isBoss ? 140 : 85);

  if (e.isElite && e.aura?.id === 'split' && waveState.enemies.length < 64) {
    addFloatText(e.x, e.y - 18, '🟣 분열!', '#c084fc', 11);
    for (let s = 0; s < 2; s++) {
      const ang = Math.random() * Math.PI * 2;
      const child = spawnEnemy(e.typeId, {
        isElite: false,
        x: clamp(e.x + Math.cos(ang) * 18, ARENA_L + 12, ARENA_R - 12),
        y: clamp(e.y + Math.sin(ang) * 18, ARENA_T + 14, ARENA_B - 12)
      });
      if (child) {
        child.hp = Math.max(10, Math.round(child.hp * 0.65));
        child.maxHp = child.hp;
      }
    }
  }

  if ((e.freezeT > 0 || (e.chillT > 0 && wid === 'w_frostmourne')) && waveState.weapons.some(rw => rw.id === 'w_frostmourne')) {
    addPopVfx(e.x, e.y, 'boom_ice', 40, 0.24, Math.random() * Math.PI, '#7dd3fc');
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI * 2) / 6;
      pushProjectile({
        x: e.x, y: e.y,
        vx: Math.cos(a) * 265, vy: Math.sin(a) * 265,
        dmg: Math.max(18, Math.round(e.maxHp * 0.16)),
        crit: 0.20, forceCrit: false,
        wid: 'w_frostmourne', rw: null, elem: '빙결',
        sprite: 'ice', pierce: 1, explode: 0, auraTier: 2,
        hitSet: new Set([e]), life: 0.48
      });
    }
  }

  if (state.stats.synLevels['암살자'] >= 2) {
    waveState.assassinHasteT = 2.0;
  }

  const arIds = state.runTrack?.ancientRelics || [];
  const hourglassDropMult = hasAncientRelic(arIds, 'ar_short_hourglass') ? 1.5 : 1.0;
  const luckBonus = (state.stats.luck || 0) + (state.stats.gimmicks.has('loaded_dice') ? 0.20 : 0);
  const coinCnt = e.isBoss ? 8 : (e.typeId === 'gold_goblin' ? 5 : (e.isElite ? 3 : 1));
  const coinVal = Math.max(1, Math.round((e.gold / coinCnt) * (1 + (state.stats.goldBonus || 0)) * hourglassDropMult));
  for (let i = 0; i < coinCnt; i++) {
    waveState.drops.push({
      kind: 'coin',
      x: e.x + (Math.random() - 0.5) * 18,
      y: e.y + (Math.random() - 0.5) * 18,
      val: coinVal,
      life: 16
    });
  }

  // v11.0 방랑상점 전용 고대 주화 드랍 (엘리트: 행운 연동 확률 1개 / 보스: 확정 2~3개)
  if (e.isBoss) {
    const rCoins = Math.random() < (0.35 + luckBonus) ? 3 : 2;
    waveState.drops.push({ kind: 'relic_coin', x: e.x, y: e.y - 8, val: rCoins, life: 22 });
  } else if (e.isElite && Math.random() < clamp(0.45 + luckBonus * 0.85, 0.45, 0.95)) {
    waveState.drops.push({ kind: 'relic_coin', x: e.x, y: e.y - 6, val: 1, life: 20 });
  }

  if (Math.random() < (e.isElite ? 0.35 : 0.05) + luckBonus * 0.12) {
    waveState.drops.push({ kind: 'meat', x: e.x, y: e.y, val: Math.round(state.player.maxHp * 0.18), life: 16 });
  }

  if (e.isBoss && !waveState.bossDefeated) {
    waveState.bossDefeated = true;
    waveState.hitStop = 0.08;
    waveState.shake = 7;
    hooks.sfx.fever();

    const ac = ensureAchievementArchive(arc);
    if (ac) {
      ac.stats.bossKills[e.typeId] = (ac.stats.bossKills[e.typeId] || 0) + 1;
      if (waveState.elapsed - (waveState.bossSpawnElapsed || 0) <= 15) {
        ac.stats.flags.bossFastKill = true;
      }
      if (waveState.damageTaken === 0) {
        ac.stats.bossNoHit[e.typeId] = true;
      }
      checkAllAchievements(arc, hooks.onAchievementUnlock);
    }

    if ($('bossHpBarWrap')) $('bossHpBarWrap').classList.add('hidden');
    if (navigator.vibrate) navigator.vibrate([40, 30, 70]);

    if (state.wave >= MAX_WAVES) {
      waveState.elapsed = waveState.duration;
    } else {
      waveState.feverMode = true;
      waveState.feverT = 6.0;
      waveState.feverSpawnT = 0.1;
      waveState.eBullets = [];
      waveState.hazards = [];
      showWaveBanner('🎉 보스 격파! 6초 황금 피버 타임! 💰', 2.4);
      spawnEnemy('gold_goblin', { isFeverMob: true, x: INT_W * 0.3, y: INT_H * 0.35 });
      spawnEnemy('gold_goblin', { isFeverMob: true, x: INT_W * 0.7, y: INT_H * 0.65 });
    }
  }
}

function fireWeapon(rw) {
  const p = state.player;
  const def = rw.def;
  const arIds = state.runTrack?.ancientRelics || [];
  const randomGatling = def.style === 'ranged' && hasAncientRelic(arIds, 'ar_broken_gatling');
  const target = randomGatling ? findNearestEnemy(p.x, p.y, rw.rng + 80) : findNearestEnemy(p.x, p.y, rw.rng);
  if (!target) return false;

  rw.atkCount = (rw.atkCount || 0) + 1;
  const baseAng = randomGatling
    ? (Math.random() * Math.PI * 2)
    : Math.atan2(target.y - p.y, target.x - p.x);
  const auraTier = def.tier === 'mythic' ? 2 : (def.tier === 'legendary' || rw.evoTier >= 2 ? 1 : 0);

  // 1) 연쇄(chain) 무기
  if (def.style === 'chain') {
    const maxJumps = (def.chainCount || 3) + (rw.star >= 3 ? 1 : 0);
    const hitSet = new Set();
    let curX = p.x, curY = p.y;
    let curTarget = target;
    const arcCol = rw.id === 'w_arcana_ring' ? '#c084fc' : (def.elem === '번개' ? '#7dd3fc' : (def.elem === '신성' ? '#fde047' : '#c084fc'));

    for (let j = 0; j < maxJumps && curTarget; j++) {
      hitSet.add(curTarget);
      const isRaikiri = rw.id === 'w_raikiri';
      const drawArcCol = isRaikiri ? '#e0f2fe' : arcCol;
      waveState.arcs.push({
        x1: curX, y1: curY, x2: curTarget.x, y2: curTarget.y,
        color: drawArcCol, life: isRaikiri ? 0.25 : 0.20, maxLife: isRaikiri ? 0.25 : 0.20
      });
      damageEnemy(curTarget, rw.dmg * (j === 0 ? 1.0 : 0.85), rw.crit, rw.id, {
        elem: def.elem, vamp: rw.vamp, philoAmp: rw.philoAmp
      });
      addSparkParticles(curTarget.x, curTarget.y, drawArcCol, isRaikiri ? 5 : 3, isRaikiri ? 95 : 75);
      if (rw.id === 'w_cat_bell') {
        waveState.slashes.push({
          x: curTarget.x, y: curTarget.y, r: 24, ang: 0,
          isRing: true, ringColor: '#fde047', life: 0.22, maxLife: 0.22
        });
      }
      curX = curTarget.x;
      curY = curTarget.y;
      const nextTarget = findNearestEnemy(curX, curY, 135, hitSet);
      if (isRaikiri && (!nextTarget || j === maxJumps - 1)) {
        waveState.slashes.push({
          x: curX, y: curY, r: 36, ang: 0,
          vfxKind: 'lightning_pillar', life: 0.28, maxLife: 0.28
        });
        addSparkParticles(curX, curY, '#38bdf8', 7, 115);
      }
      curTarget = nextTarget;
    }
    hooks.sfx.shoot();
    return true;
  }

  // 2) 근접(melee) 무기
  if (def.style === 'melee') {
    const reach = rw.rng;
    const reach2 = reach * reach;
    const isLowTierMelee = def.tier === 'common' || def.tier === 'rare';
    const sx = p.x + Math.cos(baseAng) * (reach * (isLowTierMelee ? 0.42 : 0.46));
    const sy = p.y + Math.sin(baseAng) * (reach * (isLowTierMelee ? 0.42 : 0.46));
    const isBleedMelee = def.elem === '출혈';

    let meleeSpr = 'slash_basic';
    let tint = null;
    let scaleMult = isLowTierMelee ? 0.85 : 1.0;
    if (rw.id === 'w_viper_dagger') { meleeSpr = 'thrust_poison'; tint = '#4ade80'; scaleMult = 0.92; }
    else if (rw.id === 'w_flame_gsword') { meleeSpr = 'slash_fire'; scaleMult = 1.25; }
    else if (rw.id === 'w_dragon_gsword') { meleeSpr = 'slash_fire'; scaleMult = 1.45; }
    else if (rw.id === 'w_wood_club') { meleeSpr = 'shockwave'; scaleMult = 0.90; }
    else if (rw.id === 'w_excalibur') { meleeSpr = 'excalibur'; scaleMult = 1.35; }
    else if (rw.id === 'w_frost_sword') { meleeSpr = 'slash_basic'; tint = '#38bdf8'; scaleMult = 1.15; }
    else if (isBleedMelee) { meleeSpr = 'slash_basic'; tint = '#f43f5e'; scaleMult = isLowTierMelee ? 0.92 : 1.12; }

    waveState.slashes.push({
      x: sx, y: sy,
      r: reach * (isLowTierMelee ? 0.78 : 0.92) * scaleMult,
      ang: baseAng,
      sprite: meleeSpr,
      tintColor: tint,
      auraTier,
      life: 0.16,
      maxLife: 0.16
    });
    waveState.slashes.push({
      x: p.x, y: p.y + 8, r: Math.min(44, reach * 0.50), ang: 0,
      isGroundRing: true, ringColor: rw.id === 'w_flame_gsword' ? '#f97316' : (rw.id === 'w_excalibur' ? '#fde047' : '#e2e8f0'),
      life: 0.20, maxLife: 0.20
    });

    let isExcaliburJudge = false;
    if (rw.id === 'w_excalibur' && rw.atkCount % 3 === 0) {
      isExcaliburJudge = true;
      waveState.slashes.push({ x: sx, y: sy, r: 46, ang: 0, vfxKind: 'holy_pillar', life: 0.30, maxLife: 0.30 });
      addFloatText(p.x, p.y - 22, '✨ 성검의 심판!', '#fde047', 11);
      addSparkParticles(sx, sy, '#fef08a', 9, 120);
    } else if (rw.id === 'w_frostmourne') {
      addPopVfx(sx, sy, 'frost_nova', reach * 0.95, 0.30, Math.random() * Math.PI, '#7dd3fc');
      addSparkParticles(sx, sy, '#7dd3fc', 8, 105);
    } else if (rw.id === 'w_dragon_gsword') {
      waveState.slashes.push({ x: sx, y: sy, r: reach * 0.72, ang: baseAng, vfxKind: 'lava_crack', life: 0.32, maxLife: 0.32 });
      addPopVfx(sx, sy, 'boom_fire', 48, 0.24, Math.random() * Math.PI, '#fb923c');
      waveState.shake = Math.max(waveState.shake || 0, 2.5);
    } else if (rw.id === 'w_blood_kiss') {
      addPopVfx(sx, sy, 'blood_cross', reach * 0.9, 0.22, baseAng, '#e11d48');
      waveState.slashes.push({ x: sx, y: sy, tx: p.x, ty: p.y, r: 16, ang: 0, vfxKind: 'blood_drain', life: 0.28, maxLife: 0.28 });
    } else if (rw.id === 'w_wood_club') {
      addPopVfx(sx, sy, 'shockwave', reach * 0.9, 0.20, 0, '#d97706');
    } else if (rw.id === 'w_viper_dagger') {
      addSparkParticles(sx, sy, '#4ade80', 5, 85);
    } else if (isBleedMelee) {
      addSparkParticles(sx, sy, '#fb7185', 4, 80);
    }

    let hitCnt = 0;
    const maxAngle = isLowTierMelee ? 0.92 : 1.15;
    const closeHitR2 = isLowTierMelee ? 18 * 18 : 24 * 24;
    for (let i = 0; i < waveState.enemies.length; i++) {
      const e = waveState.enemies[i];
      if (e.hp <= 0) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > reach2) continue;
      const angDiff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - baseAng), Math.cos(Math.atan2(dy, dx) - baseAng)));
      if (angDiff <= maxAngle || d2 < closeHitR2) {
        hitCnt++;
        damageEnemy(e, rw.dmg * (isExcaliburJudge ? 1.45 : 1.0), rw.crit, rw.id, { elem: def.elem, vamp: rw.vamp, philoAmp: rw.philoAmp });
        const kb = (def.knock || 1.0) * (e.isBoss ? 2 : 10);
        const len = Math.max(1, Math.hypot(dx, dy));
        e.x = clamp(e.x + (dx / len) * kb, ARENA_L + 8, ARENA_R - 8);
        e.y = clamp(e.y + (dy / len) * kb, ARENA_T + 8, ARENA_B - 8);
      }
    }
    if (isExcaliburJudge && hitCnt > 0 && p.hp < p.maxHp && !hasAncientRelic(arIds, 'ar_thin_ice')) {
      const heal = Math.min(12, hitCnt * 2);
      p.hp = Math.min(p.maxHp, p.hp + heal);
      waveState.healTotal += heal;
      addFloatText(p.x, p.y - 16, `+${heal}HP`, '#4ade80', 11);
    }

    if (def.explode) {
      const expR = def.explode * (1 + (state.stats.aoePct || 0));
      waveState.slashes.push({
        x: sx, y: sy, r: expR, ang: 0, isRing: true,
        ringColor: def.elem === '화염' ? '#f97316' : (def.elem === '빙결' ? '#38bdf8' : '#fde047'),
        life: 0.22, maxLife: 0.22
      });
    }
    hooks.sfx.slash();
    return true;
  }

  // 3) 원거리(ranged) 무기
  let forceCrit = false;
  if (def.cls === '총잡이') {
    waveState.gunShotCount++;
    if (state.stats.synLevels['총잡이'] >= 2 && waveState.gunShotCount % 4 === 0) {
      forceCrit = true;
    }
    const mx = p.x + Math.cos(baseAng) * 18;
    const my = p.y + Math.sin(baseAng) * 18;
    addPopVfx(mx, my, 'muzzle_fan', rw.id === 'w_peacemaker' ? 28 : 20, 0.12, baseAng, '#fde047');
    addSparkParticles(mx, my, '#e2e8f0', 2, 45);
  }

  const spd = (def.spd || 260) * (1 + (state.stats.projSpdPct || 0));
  const buldakStar = state.stats.gimmicks.has('buldak') ? (state.stats.gimmickStars.get('buldak') || 1) : 0;
  const buldakMult = buldakStar === 1 ? 1.25 : (buldakStar === 2 ? 1.40 : (buldakStar >= 3 ? 1.60 : 1.0));
  const effElem = buldakStar > 0 ? '화염' : def.elem;

  const fireVolley = (extraCount = 0) => {
    const cnt = Math.max(1, rw.projCount + extraCount);
    const spread = cnt > 1 ? 0.16 : 0;
    for (let i = 0; i < cnt; i++) {
      const offset = (i - (cnt - 1) / 2) * spread;
      const a = baseAng + offset;
      pushProjectile({
        x: p.x + Math.cos(a) * 12,
        y: p.y + Math.sin(a) * 12,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        dmg: Math.round(rw.dmg * buldakMult),
        crit: rw.crit,
        forceCrit,
        wid: rw.id,
        rw,
        elem: effElem,
        sprite: def.sprite || 'arrow',
        pierce: rw.pierce,
        hitCount: 0,
        explode: def.explode ? Math.round(def.explode * (1 + (state.stats.aoePct || 0))) : 0,
        auraTier,
        hitSet: new Set(),
        life: clamp((rw.rng + 55) / Math.max(80, spd), 0.35, 2.2)
      });
    }
  };

  fireVolley(0);

  if (def.cls === '투척') {
    waveState.throwCount++;
    if (state.stats.synLevels['투척'] >= 2 && Math.random() < 0.30) fireVolley(0);
    if (state.stats.gimmicks.has('bomb_pouch')) {
      const bs = state.stats.gimmickStars.get('bomb_pouch') || 1;
      const need = bs >= 3 ? 1 : (bs === 2 ? 2 : 3);
      if (waveState.throwCount % need === 0) {
        pushProjectile({
          x: p.x, y: p.y,
          vx: Math.cos(baseAng) * 210, vy: Math.sin(baseAng) * 210,
          dmg: Math.round(rw.dmg * 1.35), crit: rw.crit, forceCrit: false,
          wid: 'r_bomb_pouch', rw, elem: '화염', sprite: 'fire',
          pierce: 0, hitCount: 0, explode: 48, auraTier: 1, hitSet: new Set(), life: 1.2
        });
      }
    }
  }
  if (def.cls === '궁수' && state.stats.synLevels['궁수'] >= 2 && Math.random() < 0.35) {
    fireVolley(0);
  }

  hooks.sfx.shoot();
  return true;
}

// ============================================================================
// 6. 보스 고유 패턴 (4대 보스 차별화)
// ============================================================================
function triggerBossPattern(b) {
  if (!waveState) return;
  const p = state.player;
  const angToP = Math.atan2(p.y - b.y, p.x - b.x);
  const p2Mult = b.phase2 ? 1.35 : 1.0;

  if (b.typeId === 'boss_slime') {
    if (b.patternIdx % 2 === 0) {
      waveState.hazards.push({ x: p.x, y: p.y, r: 46, t: 0.85, maxT: 0.85, dmg: Math.round(b.dmg * 1.2), color: '#4ade80' });
      if (waveState.enemies.length < 28) spawnEnemy('slime', { x: b.x + 22, y: b.y });
    } else {
      const cnt = b.phase2 ? 12 : 8;
      for (let i = 0; i < cnt; i++) {
        const a = (i * Math.PI * 2) / cnt;
        pushEnemyBullet({ x: b.x, y: b.y, vx: Math.cos(a) * 125 * p2Mult, vy: Math.sin(a) * 125 * p2Mult, dmg: b.dmg, r: 5, life: 3.0 });
      }
    }
  } else if (b.typeId === 'boss_anubis') {
    const cnt = b.phase2 ? 7 : 5;
    for (let i = 0; i < cnt; i++) {
      const a = angToP + (i - (cnt - 1) / 2) * 0.22;
      pushEnemyBullet({ x: b.x, y: b.y, vx: Math.cos(a) * 165 * p2Mult, vy: Math.sin(a) * 165 * p2Mult, dmg: b.dmg, r: 5, life: 2.8 });
    }
    waveState.hazards.push({ x: p.x, y: p.y, r: 42, t: 0.80, maxT: 0.80, dmg: Math.round(b.dmg * 1.25), color: '#f59e0b' });
  } else if (b.typeId === 'boss_ifrit') {
    const cnt = b.phase2 ? 14 : 10;
    for (let i = 0; i < cnt; i++) {
      const a = angToP + (i * Math.PI * 2) / cnt;
      pushEnemyBullet({ x: b.x, y: b.y, vx: Math.cos(a) * 155 * p2Mult, vy: Math.sin(a) * 155 * p2Mult, dmg: b.dmg, r: 5.5, life: 2.8 });
    }
    for (let k = -1; k <= 1; k++) {
      waveState.hazards.push({
        x: clamp(p.x + k * 54, ARENA_L + 30, ARENA_R - 30),
        y: clamp(p.y + (Math.random() - 0.5) * 40, ARENA_T + 30, ARENA_B - 30),
        r: 36, t: 0.85, maxT: 0.85, dmg: Math.round(b.dmg * 1.2), color: '#ef4444'
      });
    }
  } else {
    const cnt = b.phase2 ? 16 : 12;
    const base = b.patternIdx * 0.45;
    for (let i = 0; i < cnt; i++) {
      const a = base + (i * Math.PI * 2) / cnt;
      pushEnemyBullet({ x: b.x, y: b.y, vx: Math.cos(a) * 150 * p2Mult, vy: Math.sin(a) * 150 * p2Mult, dmg: b.dmg, r: 5.5, life: 3.2 });
    }
    waveState.hazards.push({ x: p.x, y: p.y, r: 48, t: 0.78, maxT: 0.78, dmg: Math.round(b.dmg * 1.3), color: '#a855f7' });
  }

  b.patternIdx++;
  hooks.sfx.boss();
}

// ============================================================================
// 7. 프레임 업데이트 (updateBattle)
// ============================================================================
function damagePlayer(rawDmg) {
  const p = state.player;
  if (p.invuln > 0 || rawDmg <= 0) return;
  const arIds = state.runTrack?.ancientRelics || [];
  const isThinIce = hasAncientRelic(arIds, 'ar_thin_ice');
  const armor = state.stats.armor || 0;
  const taken = isThinIce ? 1 : Math.max(1, Math.round(rawDmg - armor * 0.8));
  p.hp = Math.max(0, p.hp - taken);
  p.invuln = 0.55;
  waveState.damageTaken += taken;
  if (state.runTrack) state.runTrack.noHitRun = false;
  waveState.shake = Math.max(waveState.shake, 4.5);
  hooks.sfx.hurt();
  addFloatText(p.x, p.y - 14, `-${taken}`, '#fb7185', 12);
  updateBattleHud();
  if (navigator.vibrate) navigator.vibrate(35);

  if (state.stats.synLevels['전사'] >= 2) {
    waveState.slashes.push({ x: p.x, y: p.y, r: 78, ang: 0, isRing: true, ringColor: '#38bdf8', life: 0.28, maxLife: 0.28 });
    waveState.enemies.forEach(e => {
      if (e.hp > 0 && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 <= 82 * 82) {
        damageEnemy(e, Math.round(p.maxHp * 0.35), 0.15, 'iron_sword');
      }
    });
  }

  if (p.hp <= 0) {
    if (waveState.hasPhoenixRevive && !p.revived) {
      p.revived = true;
      p.hp = isThinIce ? 1 : Math.max(1, Math.round(p.maxHp * 0.40));
      p.invuln = 2.0;
      waveState.hitStop = 0.08;
      waveState.shake = 8;
      waveState.eBullets = [];
      addPopVfx(p.x, p.y, 'boom_fire', 140, 0.42, 0, '#f97316');
      waveState.slashes.push({ x: p.x, y: p.y, r: 165, ang: 0, isRing: true, ringColor: '#fde047', life: 0.45, maxLife: 0.45 });
      waveState.enemies.forEach(e => {
        if (e.hp > 0 && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 <= 170 * 170) {
          damageEnemy(e, 180 + state.wave * 24, 1.0, 'w_phoenix_bow', { elem: '화염', forceCrit: true });
        }
      });
      showWaveBanner('🔥 불사조의 윤회! 부활 대폭발!', 2.0);
      hooks.sfx.mythic();
      return;
    }
    hooks.endGame(false);
  }
}

function updateBattle(dt) {
  if (!waveState) return;
  if (waveState.hitStop > 0) {
    waveState.hitStop = Math.max(0, waveState.hitStop - dt);
    return;
  }

  const p = state.player;
  const st = state.stats;
  const cfg = waveState.cfg;
  const arIds = state.runTrack?.ancientRelics || [];
  const hasHourglass = hasAncientRelic(arIds, 'ar_short_hourglass');

  waveState.shake = Math.max(0, waveState.shake - dt * 16);
  waveState.redPulse = Math.max(0, waveState.redPulse - dt * 1.8);
  if (waveState.bannerT > 0) {
    waveState.bannerT -= dt;
    if (waveState.bannerT <= 0 && $('waveEventBanner')) $('waveEventBanner').classList.add('hidden');
  }
  if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
  if (p.hasteT > 0) p.hasteT = Math.max(0, p.hasteT - dt);
  if (waveState.assassinHasteT > 0) waveState.assassinHasteT = Math.max(0, waveState.assassinHasteT - dt);

  if (waveState.feverMode) {
    waveState.feverT -= dt;
    waveState.feverSpawnT -= dt;
    if (waveState.feverSpawnT <= 0 && waveState.enemies.length < 24) {
      waveState.feverSpawnT = 0.45;
      spawnEnemy('slime', { isFeverMob: true });
    }
    if (waveState.feverT <= 0) {
      finishWaveSuccess();
      return;
    }
  } else {
    waveState.elapsed += dt;
    const ratio = waveState.elapsed / Math.max(1, waveState.duration);

    if (cfg.bossId && !waveState.bossSpawned && waveState.elapsed >= 1.2) {
      waveState.bossSpawned = true;
      waveState.bossSpawnElapsed = waveState.elapsed;
      const boss = spawnEnemy(cfg.bossId, { x: INT_W / 2, y: ARENA_T + 44 });
      if (boss) {
        showWaveBanner(`👑 BOSS 출현: ${boss.et.name}!`, 2.2);
        hooks.sfx.boss();
      }
    }
    if (cfg.shrine && !waveState.shrineSpawned && ratio >= 0.35) {
      waveState.shrineSpawned = true;
      spawnAncientShrine();
    }
    if (cfg.rushAt && !waveState.rushTriggered && ratio >= cfg.rushAt) {
      waveState.rushTriggered = true;
      showWaveBanner('⚠️ 몬스터 러시 발생!', 1.8);
      hooks.sfx.rush();
      for (let i = 0; i < 6; i++) {
        const pick = cfg.pool[Math.floor(Math.random() * cfg.pool.length)];
        spawnEnemy(pick);
      }
    }
    if (!waveState.goldGoblinSpawned && ratio >= 0.48 && Math.random() < dt * 0.5) {
      waveState.goldGoblinSpawned = true;
      spawnEnemy('gold_goblin');
      showWaveBanner('💰 황금 고블린 출현! 잡아라!', 1.8);
      hooks.sfx.coin();
    }

    waveState.spawnT -= dt;
    const maxCap = hasHourglass ? Math.round(cfg.maxEnemies * 1.3) : cfg.maxEnemies;
    if (waveState.spawnT <= 0 && waveState.enemies.length < maxCap) {
      waveState.spawnT = cfg.spawnInt * (waveState.bossSpawned ? 1.55 : 1.0) * (hasHourglass ? 0.77 : 1.0);
      const pick = cfg.pool[Math.floor(Math.random() * cfg.pool.length)];
      const isElite = !cfg.bossId && Math.random() < cfg.eliteChance;
      spawnEnemy(pick, { isElite });
    }

    if (waveState.elapsed >= waveState.duration && (!cfg.bossId || waveState.bossDefeated)) {
      finishWaveSuccess();
      return;
    }
  }

  const berserkActive = waveState.hasBerserkerLord && (p.hp / Math.max(1, p.maxHp) <= 0.5);

  // 플레이어 이동
  let mx = 0, my = 0;
  if (keys.KeyW || keys.ArrowUp) my -= 1;
  if (keys.KeyS || keys.ArrowDown) my += 1;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1;
  if (keys.KeyD || keys.ArrowRight) mx += 1;
  if (joy.active) {
    const jdx = joy.cx - joy.sx;
    const jdy = joy.cy - joy.sy;
    const jd = Math.hypot(jdx, jdy);
    if (jd > 6) { mx = jdx / jd; my = jdy / jd; }
  }
  const mLen = Math.hypot(mx, my);
  if (mLen > 0.01) {
    const spdMult = (p.hasteT > 0 ? 1.20 : 1.0) * (berserkActive ? 1.25 : 1.0);
    const sp = p.spd * spdMult;
    p.vx = (mx / mLen) * sp;
    p.vy = (my / mLen) * sp;
    p.x = clamp(p.x + p.vx * dt, ARENA_L + 12, ARENA_R - 12);
    p.y = clamp(p.y + p.vy * dt, ARENA_T + 14, ARENA_B - 12);
    if (Math.abs(mx) > 0.05) p.facing = mx >= 0 ? 1 : -1;
    p.moving = true;
    p.walkT += dt * 10;
    p.dustT = (p.dustT || 0) - dt;
    if (p.dustT <= 0) {
      p.dustT = 0.17;
      addSparkParticles(p.x - p.facing * 4, p.y + 11, '#d6c7a9', 1, 24);
    }
  } else {
    p.vx = 0; p.vy = 0; p.moving = false;
  }

  let inShrineChannel = false;
  if (waveState.shrine && !waveState.shrine.done) {
    const sh = waveState.shrine;
    const d2 = (p.x - sh.x) ** 2 + (p.y - sh.y) ** 2;
    if (d2 <= sh.r * sh.r) {
      inShrineChannel = true;
      sh.prog += dt;
      if (sh.prog >= sh.need) {
        sh.done = true;
        if (sh.kind === 'gold') {
          const gain = 10 + state.wave * 2;
          state.gold += gain;
          waveState.waveLootGold += gain;
          addFloatText(sh.x, sh.y - 16, `⛩️ +${gain}G!`, '#fde047', 13);
        } else {
          const heal = hasAncientRelic(arIds, 'ar_thin_ice') ? 0 : Math.round(p.maxHp * 0.35);
          if (heal > 0) { p.hp = Math.min(p.maxHp, p.hp + heal); waveState.healTotal += heal; }
          p.hasteT = Math.max(p.hasteT, 6.0);
          addFloatText(sh.x, sh.y - 16, heal > 0 ? `⛩️ +${heal}HP & 가속!` : '⛩️ 가속!', '#4ade80', 13);
        }
        waveState.slashes.push({ x: sh.x, y: sh.y, r: 58, ang: 0, isRing: true, ringColor: sh.kind === 'gold' ? '#facc15' : '#38bdf8', life: 0.35, maxLife: 0.35 });
        hooks.sfx.evolve();
      }
    } else {
      sh.prog = Math.max(0, sh.prog - dt * 0.45);
    }
  }

  let cdSpeedMult = 1.0;
  if (!hasAncientRelic(arIds, 'ar_wooden_sword')) {
    if (p.hasteT > 0) cdSpeedMult += 0.20;
    if (waveState.assassinHasteT > 0) cdSpeedMult += 0.25;
    if (inShrineChannel) cdSpeedMult += 0.30;
    if (berserkActive) cdSpeedMult += 0.45;
    if (st.gimmicks.has('death_sentence') || st.gimmicks.has('reaper_touch')) {
      const ds = Math.max(st.gimmickStars.get('death_sentence') || 0, st.gimmickStars.get('reaper_touch') || 0);
      const maxBoost = ds >= 3 ? 1.05 : (ds === 2 ? 0.80 : 0.55);
      const miss = clamp(1 - p.hp / Math.max(1, p.maxHp), 0, 1);
      cdSpeedMult += miss * maxBoost;
    }
  }

  waveState.weapons.forEach(rw => {
    rw.t -= dt * cdSpeedMult;
    if (rw.t <= 0) {
      if (fireWeapon(rw)) {
        if ((st.extraAttack || 0) > 0) {
          for (let ex = 0; ex < st.extraAttack; ex++) fireWeapon(rw);
        }
        rw.t = rw.baseCd;
      } else {
        rw.t = 0.08;
      }
    }
  });

  // 동료(용병) AI 이동 & 공격
  waveState.allies.forEach(al => {
    if (al.lungeT > 0) al.lungeT = Math.max(0, al.lungeT - dt);
    al.orbitAng += dt * 0.9;
    const target = findNearestEnemy(al.x, al.y, Math.max(220, al.rng + 70));
    const desiredX = p.x + Math.cos(al.orbitAng) * 34;
    const desiredY = p.y + Math.sin(al.orbitAng) * 28;
    const followX = (al.def.allyType === 'melee' && target) ? target.x : desiredX;
    const followY = (al.def.allyType === 'melee' && target) ? target.y : desiredY;
    const fdx = followX - al.x, fdy = followY - al.y;
    const fd = Math.max(1, Math.hypot(fdx, fdy));
    if (fd > (al.def.allyType === 'melee' ? 24 : 10)) {
      const aSpd = al.def.allyType === 'melee' ? 128 : 112;
      al.x = clamp(al.x + (fdx / fd) * aSpd * dt, ARENA_L + 12, ARENA_R - 12);
      al.y = clamp(al.y + (fdy / fd) * aSpd * dt, ARENA_T + 14, ARENA_B - 12);
      if (Math.abs(fdx) > 2) al.facing = fdx >= 0 ? 1 : -1;
    }

    if (al.def.allyType === 'necro') {
      al.necroT -= dt;
      if (al.necroT <= 0 && waveState.miniSkels.length < 10) {
        al.necroT = 2.4;
        waveState.miniSkels.push({
          x: al.x + (Math.random() - 0.5) * 18,
          y: al.y + (Math.random() - 0.5) * 18,
          dmg: Math.max(10, Math.round(al.dmg * 0.45)),
          atkT: 0.2,
          life: 12.0
        });
      }
    }

    al.t -= dt * (berserkActive && al.id === 's_berserker_lord' ? 1.45 : 1.0);
    if (al.t <= 0) {
      if (al.def.allyType === 'healer' && p.hp < p.maxHp && !hasAncientRelic(arIds, 'ar_thin_ice')) {
        const heal = al.def.allyHeal || 4;
        p.hp = Math.min(p.maxHp, p.hp + heal);
        waveState.healTotal += heal;
        addFloatText(p.x, p.y - 16, `+${heal}HP`, '#4ade80', 10);
      }
      const atkTarget = findNearestEnemy(al.x, al.y, al.rng);
      if (atkTarget) {
        const ang = Math.atan2(atkTarget.y - al.y, atkTarget.x - al.x);
        al.facing = Math.cos(ang) >= 0 ? 1 : -1;
        al.lungeT = 0.16;
        al.lungeAng = ang;
        const aCrit = st.allyCrit || 0.12;
        if (al.def.allyType === 'melee') {
          const isLord = al.id === 's_berserker_lord';
          const slR = al.rng * (isLord && berserkActive ? 1.35 : 0.85);
          waveState.slashes.push({
            x: al.x + Math.cos(ang) * 24,
            y: al.y + Math.sin(ang) * 24,
            r: slR, ang,
            sprite: isLord ? 'slash_fire' : 'slash_basic',
            life: 0.16, maxLife: 0.16
          });
          const hitR2 = (slR + 18) ** 2;
          waveState.enemies.forEach(e => {
            if (e.hp > 0 && (e.x - al.x) ** 2 + (e.y - al.y) ** 2 <= hitR2) {
              damageEnemy(e, al.dmg, aCrit, al.id, { vamp: al.vamp });
            }
          });
        } else {
          pushProjectile({
            x: al.x, y: al.y,
            vx: Math.cos(ang) * 270, vy: Math.sin(ang) * 270,
            dmg: al.dmg, crit: aCrit, forceCrit: false,
            wid: al.id, rw: { vamp: al.vamp }, elem: 'none',
            sprite: al.def.allySprite || 'arcane',
            pierce: al.id === 's_grand_archer' ? 2 : 0,
            hitCount: 0, explode: al.id === 's_archmage' ? 38 : 0,
            auraTier: al.def.tier === 'mythic' ? 2 : (al.def.tier === 'legendary' ? 1 : 0),
            hitSet: new Set(), life: 1.2
          });
        }
        al.t = al.cd;
      } else {
        al.t = 0.12;
      }
    }
  });

  // 미니 해골 AI
  for (let i = waveState.miniSkels.length - 1; i >= 0; i--) {
    const sk = waveState.miniSkels[i];
    sk.life -= dt;
    if (sk.life <= 0) {
      addPopVfx(sk.x, sk.y, 'void', 34, 0.22, 0, '#c084fc');
      waveState.enemies.forEach(e => {
        if (e.hp > 0 && (e.x - sk.x) ** 2 + (e.y - sk.y) ** 2 <= 48 * 48) {
          damageEnemy(e, sk.dmg * 1.4, 0.2, 's_necromancer', { elem: '공허' });
        }
      });
      waveState.miniSkels.splice(i, 1);
      continue;
    }
    sk.atkT -= dt;
    const t = findNearestEnemy(sk.x, sk.y, 260);
    if (t) {
      const dx = t.x - sk.x, dy = t.y - sk.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      if (d > 16) { sk.x += (dx / d) * 84 * dt; sk.y += (dy / d) * 84 * dt; }
      else if (sk.atkT <= 0) {
        sk.atkT = 0.65;
        damageEnemy(t, sk.dmg, 0.10, 's_necromancer');
      }
    }
  }

  // 공허의 낫 미니 블랙홀
  for (let i = waveState.blackholes.length - 1; i >= 0; i--) {
    const bh = waveState.blackholes[i];
    bh.life -= dt;
    bh.tickT -= dt;
    if (bh.life <= 0) {
      waveState.blackholes.splice(i, 1);
      continue;
    }
    const doDmg = bh.tickT <= 0;
    if (doDmg) bh.tickT = 0.35;
    for (let j = 0; j < waveState.enemies.length; j++) {
      const e = waveState.enemies[j];
      if (e.hp <= 0) continue;
      const dx = bh.x - e.x, dy = bh.y - e.y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bh.r * bh.r) {
        if (!e.isBoss && d2 > 16) {
          const d = Math.sqrt(d2);
          e.x = clamp(e.x + (dx / d) * 68 * dt, ARENA_L + 8, ARENA_R - 8);
          e.y = clamp(e.y + (dy / d) * 68 * dt, ARENA_T + 8, ARENA_B - 8);
        }
        if (doDmg) damageEnemy(e, bh.dmg, 0.15, 'w_void_scythe', { elem: '공허', isDot: true });
      }
    }
  }

  // 독립 위성
  waveState.orbs.forEach(orb => {
    orb.ang += orb.spd * dt;
    const ox = p.x + Math.cos(orb.ang) * orb.r;
    const oy = p.y + Math.sin(orb.ang) * orb.r;
    for (let i = 0; i < waveState.enemies.length; i++) {
      const e = waveState.enemies[i];
      if (e.hp <= 0) continue;
      const dx = ox - e.x, dy = oy - e.y;
      const d2 = dx * dx + dy * dy;
      if (orb.pull && !e.isBoss && d2 < 95 * 95 && d2 > 4) {
        const d = Math.sqrt(d2);
        e.x = clamp(e.x + (dx / d) * 48 * dt, ARENA_L + 8, ARENA_R - 8);
        e.y = clamp(e.y + (dy / d) * 48 * dt, ARENA_T + 8, ARENA_B - 8);
      }
      if (d2 <= (e.r + 11) ** 2) {
        const prev = orb.hitCd.get(e) || 0;
        if (waveState.elapsed - prev >= 0.35) {
          orb.hitCd.set(e, waveState.elapsed);
          damageEnemy(e, orb.dmg, st.crit, orb.wid, { elem: orb.pull ? '공허' : 'none' });
        }
      }
    }
  });

  // 아군 투사체 이동 & 충돌
  for (let i = waveState.projectiles.length - 1; i >= 0; i--) {
    const pr = waveState.projectiles[i];
    pr.trail.push({ x: pr.x, y: pr.y });
    if (pr.trail.length > 5) pr.trail.shift();

    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.life -= dt;
    if (pr.selfSpin) pr.spinAng += dt * 19;
    if ((pr.sprite === 'fire' || pr.sprite === 'ice') && Math.random() < dt * 16) {
      addSparkParticles(pr.x, pr.y, pr.sprite === 'fire' ? '#fb923c' : '#7dd3fc', 1, 32);
    } else if (pr.sprite === 'phoenix' && Math.random() < dt * 24) {
      addSparkParticles(pr.x, pr.y, Math.random() < 0.5 ? '#fde047' : '#f97316', 1, 46);
    } else if (pr.sprite === 'void' && Math.random() < dt * 22) {
      addSparkParticles(pr.x, pr.y, '#c084fc', 1, 42);
    }

    if (pr.life <= 0 || pr.x < ARENA_L - 20 || pr.x > ARENA_R + 20 || pr.y < ARENA_T - 20 || pr.y > ARENA_B + 20) {
      if (pr.wid === 'w_void_scythe') spawnMiniBlackhole(clamp(pr.x, ARENA_L + 20, ARENA_R - 20), clamp(pr.y, ARENA_T + 20, ARENA_B - 20), pr.dmg);
      waveState.projectiles.splice(i, 1);
      continue;
    }

    let consumed = false;
    for (let j = 0; j < waveState.enemies.length; j++) {
      const e = waveState.enemies[j];
      if (e.hp <= 0 || pr.hitSet.has(e)) continue;
      const rad = e.r + 7;
      if ((e.x - pr.x) ** 2 + (e.y - pr.y) ** 2 <= rad * rad) {
        pr.hitSet.add(e);
        pr.hitCount = (pr.hitCount || 0) + 1;
        damageEnemy(e, pr.dmg, pr.crit, pr.wid, {
          elem: pr.elem, forceCrit: pr.forceCrit, vamp: pr.rw?.vamp, philoAmp: pr.rw?.philoAmp
        });
        const hitSparkCol = pr.sprite === 'pebble' ? '#a8a29e'
          : (pr.sprite === 'great_arrow' ? '#86efac'
          : (pr.elem === '화염' ? '#fb923c' : (pr.elem === '빙결' ? '#38bdf8' : '#fef08a')));
        addSparkParticles(pr.x, pr.y, hitSparkCol, pr.sprite === 'pebble' ? 4 : 3, 75);

        if (pr.sprite === 'great_arrow') {
          waveState.slashes.push({ x: pr.x, y: pr.y, r: 18, ang: 0, isRing: true, ringColor: '#4ade80', life: 0.16, maxLife: 0.16 });
        }

        if (pr.wid === 'w_phoenix_bow') {
          addPopVfx(pr.x, pr.y, 'boom_fire', 42, 0.24, Math.random() * Math.PI, '#f97316');
        } else if (pr.wid === 'w_void_scythe') {
          waveState.slashes.push({ x: pr.x, y: pr.y, r: 46, ang: 0, vfxKind: 'void_implode', life: 0.26, maxLife: 0.26 });
          if (pr.hitCount >= 3) spawnMiniBlackhole(pr.x, pr.y, pr.dmg);
        }

        if (pr.explode) {
          if (pr.elem === '화염') addPopVfx(pr.x, pr.y, 'boom_fire', pr.explode * 1.15, 0.22, Math.random() * Math.PI);
          else if (pr.elem === '빙결') addPopVfx(pr.x, pr.y, 'boom_ice', pr.explode * 1.15, 0.22, Math.random() * Math.PI);
          else waveState.slashes.push({ x: pr.x, y: pr.y, r: pr.explode, ang: 0, isRing: true, ringColor: '#c084fc', life: 0.22, maxLife: 0.22 });
          const er2 = pr.explode * pr.explode;
          waveState.enemies.forEach(o => {
            if (o !== e && o.hp > 0 && (o.x - pr.x) ** 2 + (o.y - pr.y) ** 2 <= er2) {
              damageEnemy(o, pr.dmg * 0.55, pr.crit * 0.5, pr.wid, { elem: pr.elem, isDot: true });
            }
          });
        }
        if (pr.pierce > 0) pr.pierce--;
        else {
          if (pr.wid === 'w_void_scythe') spawnMiniBlackhole(pr.x, pr.y, pr.dmg);
          consumed = true;
          break;
        }
      }
    }
    if (consumed) waveState.projectiles.splice(i, 1);
  }

  // 적 이동 · 상태이상 · 보스 패턴
  for (let i = waveState.enemies.length - 1; i >= 0; i--) {
    const e = waveState.enemies[i];
    if (e.hp <= 0) { waveState.enemies.splice(i, 1); continue; }
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

    if (e.burnT > 0) { e.burnT -= dt; damageEnemy(e, e.burnDps * dt, 0, 'r_fire_essence', { isDot: true }); }
    if (e.poisonT > 0) { e.poisonT -= dt; damageEnemy(e, e.poisonDps * dt, 0, 'r_venom_vial', { isDot: true }); }
    if (e.bleedT > 0) { e.bleedT -= dt; damageEnemy(e, e.bleedDps * dt, 0, 'w_hand_axe', { isDot: true }); }
    if (e.chillT > 0) e.chillT = Math.max(0, e.chillT - dt);
    if (e.freezeT > 0) e.freezeT = Math.max(0, e.freezeT - dt);
    if (e.hp <= 0) { waveState.enemies.splice(i, 1); continue; }

    if (e.isElite && e.aura?.id === 'regen' && e.hp < e.maxHp) {
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.025 * dt);
    }

    if (e.freezeT > 0) continue;
    e.animT += dt * 5;

    const slowM = e.chillT > 0 ? 0.65 : 1.0;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.max(1, Math.hypot(dx, dy));

    // v11.0 황금 고블린 부드러운 조향 AI (벽 경계 떨림·춤추기 완전 해결)
    if (e.typeId === 'gold_goblin') {
      const margin = 85;
      let tx = -(dx / dist) + (-dy / dist) * 0.55;
      let ty = -(dy / dist) + (dx / dist) * 0.55;
      const dL = e.x - ARENA_L;
      const dR = ARENA_R - e.x;
      const dT = e.y - ARENA_T;
      const dB = ARENA_B - e.y;
      if (dL < margin) tx += ((margin - dL) / margin) * 2.2;
      if (dR < margin) tx -= ((margin - dR) / margin) * 2.2;
      if (dT < margin) ty += ((margin - dT) / margin) * 2.2;
      if (dB < margin) ty -= ((margin - dB) / margin) * 2.2;
      const tl = Math.max(0.01, Math.hypot(tx, ty));
      const desVx = (tx / tl) * e.spd * slowM;
      const desVy = (ty / tl) * e.spd * slowM;
      const steer = clamp(dt * 4.2, 0, 1);
      e.vx = (e.vx || desVx) + (desVx - (e.vx || desVx)) * steer;
      e.vy = (e.vy || desVy) + (desVy - (e.vy || desVy)) * steer;
      e.x = clamp(e.x + e.vx * dt, ARENA_L + 12, ARENA_R - 12);
      e.y = clamp(e.y + e.vy * dt, ARENA_T + 14, ARENA_B - 12);
      if (Math.abs(e.vx) > 14) e.facing = e.vx >= 0 ? 1 : -1;
      e.coinDropT -= dt;
      if (e.coinDropT <= 0) {
        e.coinDropT = 1.6;
        waveState.drops.push({ kind: 'coin', x: e.x, y: e.y, val: 2, life: 12 });
      }
    } else {
      const stopDist = e.et.ranged && !e.isBoss ? 145 : 0;
      if (dist > stopDist) {
        e.x = clamp(e.x + (dx / dist) * e.spd * slowM * dt, ARENA_L + 10, ARENA_R - 10);
        e.y = clamp(e.y + (dy / dist) * e.spd * slowM * dt, ARENA_T + 12, ARENA_B - 10);
      }
      if (Math.abs(dx) > 2) e.facing = dx >= 0 ? 1 : -1;
    }

    if (e.isBoss) {
      if (!e.phase2 && e.hp / e.maxHp <= 0.5) {
        e.phase2 = true;
        e.spd *= 1.15;
        waveState.redPulse = 1.0;
        showWaveBanner(`🔥 ${e.et.name} 2페이즈 각성!`, 1.8);
        hooks.sfx.boss();
      }
      e.patternT -= dt;
      if (e.patternT <= 0) {
        e.patternT = e.phase2 ? 2.4 : 3.2;
        triggerBossPattern(e);
      }
    } else if (e.et.ranged && !e.isFeverMob) {
      e.shootT -= dt;
      if (e.shootT <= 0 && dist < 290) {
        e.shootT = e.et.shootCd || 2.2;
        const a = Math.atan2(dy, dx);
        pushEnemyBullet({ x: e.x, y: e.y, vx: Math.cos(a) * 145, vy: Math.sin(a) * 145, dmg: e.dmg, r: 4.5, life: 2.6 });
      }
    }

    if (!e.isFeverMob && dist <= e.r + 11) {
      damagePlayer(e.dmg);
    }
  }

  for (let i = waveState.eBullets.length - 1; i >= 0; i--) {
    const b = waveState.eBullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < ARENA_L - 10 || b.x > ARENA_R + 10 || b.y < ARENA_T - 10 || b.y > ARENA_B + 10) {
      waveState.eBullets.splice(i, 1);
      continue;
    }
    if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 <= (b.r + 9) ** 2) {
      damagePlayer(b.dmg);
      waveState.eBullets.splice(i, 1);
    }
  }

  for (let i = waveState.hazards.length - 1; i >= 0; i--) {
    const hz = waveState.hazards[i];
    hz.t -= dt;
    if (hz.t <= 0) {
      waveState.slashes.push({ x: hz.x, y: hz.y, r: hz.r, ang: 0, isRing: true, ringColor: hz.color || '#ef4444', life: 0.24, maxLife: 0.24 });
      if ((p.x - hz.x) ** 2 + (p.y - hz.y) ** 2 <= hz.r * hz.r) {
        damagePlayer(hz.dmg);
      }
      waveState.hazards.splice(i, 1);
    }
  }

  const magStar = st.gimmicks.has('magnet') ? (st.gimmickStars.get('magnet') || 1) : 0;
  const pullR = 52 + (magStar === 1 ? 45 : (magStar === 2 ? 75 : (magStar >= 3 ? 115 : 0)));
  const pullR2 = pullR * pullR;
  for (let i = waveState.drops.length - 1; i >= 0; i--) {
    const dr = waveState.drops[i];
    dr.life -= dt;
    if (dr.life <= 0) { waveState.drops.splice(i, 1); continue; }
    const dx = p.x - dr.x, dy = p.y - dr.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < pullR2) {
      const d = Math.max(1, Math.sqrt(d2));
      dr.x += (dx / d) * 230 * dt;
      dr.y += (dy / d) * 230 * dt;
    }
    if (d2 <= 18 * 18) {
      if (dr.kind === 'coin') {
        state.gold += dr.val;
        waveState.waveLootGold += dr.val;
        trackAchievementStat(state.saveData.archive, 'totalGoldEarned', dr.val, hooks.onAchievementUnlock);
        hooks.sfx.coin();
      } else if (dr.kind === 'relic_coin') {
        if (state.runTrack) state.runTrack.relicCoins = (state.runTrack.relicCoins || 0) + dr.val;
        waveState.waveRelicCoins += dr.val;
        addFloatText(p.x, p.y - 18, `🏺+${dr.val}`, '#c084fc', 12);
        hooks.sfx.evolve();
      } else if (dr.kind === 'meat') {
        if (!hasAncientRelic(arIds, 'ar_thin_ice')) {
          p.hp = Math.min(p.maxHp, p.hp + dr.val);
          waveState.healTotal += dr.val;
          addFloatText(p.x, p.y - 16, `+${dr.val}HP`, '#4ade80', 11);
        }
        hooks.sfx.buy();
      }
      waveState.drops.splice(i, 1);
    }
  }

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
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) waveState.particles.splice(i, 1);
  }
  for (let i = waveState.floats.length - 1; i >= 0; i--) {
    const fl = waveState.floats[i];
    fl.y -= 26 * dt;
    fl.life -= dt;
    if (fl.life <= 0) waveState.floats.splice(i, 1);
  }
  waveState.ambient.forEach(a => {
    a.x += a.vx * dt; a.y += a.vy * dt;
    if (a.x < ARENA_L) a.x = ARENA_R;
    if (a.x > ARENA_R) a.x = ARENA_L;
    if (a.y < ARENA_T) a.y = ARENA_B;
    if (a.y > ARENA_B) a.y = ARENA_T;
  });

  updateBattleHud();
}

function updateBattleHud() {
  if (!waveState) return;
  const p = state.player;
  if ($('hudWave')) $('hudWave').textContent = `W${state.wave}`;
  const remain = waveState.feverMode ? waveState.feverT : Math.max(0, waveState.duration - waveState.elapsed);
  if ($('hudTimer')) $('hudTimer').textContent = waveState.feverMode ? `🔥${remain.toFixed(1)}s` : `${remain.toFixed(1)}s`;
  const hpPct = clamp((p.hp / Math.max(1, p.maxHp)) * 100, 0, 100);
  if ($('hudHpBar')) $('hudHpBar').style.width = `${hpPct}%`;
  if ($('hudHpText')) $('hudHpText').textContent = `${Math.round(p.hp)}/${p.maxHp}`;
  if ($('hudGold')) $('hudGold').textContent = state.gold;
  if ($('hudRelicCoins')) $('hudRelicCoins').textContent = state.runTrack?.relicCoins || 0;
  if ($('hudKills')) $('hudKills').textContent = state.kills;
  if ($('hudProgressFill')) {
    const prog = waveState.feverMode ? 100 : clamp((waveState.elapsed / Math.max(1, waveState.duration)) * 100, 0, 100);
    $('hudProgressFill').style.width = `${prog}%`;
  }

  const boss = waveState.enemies.find(e => e.isBoss && e.hp > 0);
  const bWrap = $('bossHpBarWrap');
  if (bWrap) {
    if (boss) {
      bWrap.classList.remove('hidden');
      if ($('bossHpName')) $('bossHpName').textContent = `👑 ${boss.et.name}${boss.phase2 ? ' [각성]' : ''}`;
      if ($('bossHpText')) $('bossHpText').textContent = `${Math.max(0, Math.round(boss.hp))} / ${boss.maxHp}`;
      if ($('bossHpFill')) $('bossHpFill').style.width = `${clamp((boss.hp / Math.max(1, boss.maxHp)) * 100, 0, 100)}%`;
    } else {
      bWrap.classList.add('hidden');
    }
  }
}

function finishWaveSuccess() {
  stopBattleLoop();
  const clearedWave = state.wave;
  const wasBossWave = clearedWave % 5 === 0;
  const arIds = state.runTrack?.ancientRelics || [];

  let collectedDropGold = 0;
  waveState.drops.forEach(dr => {
    if (dr.kind === 'coin') { state.gold += dr.val; waveState.waveLootGold += dr.val; collectedDropGold += dr.val; }
    else if (dr.kind === 'relic_coin' && state.runTrack) {
      state.runTrack.relicCoins = (state.runTrack.relicCoins || 0) + dr.val;
      waveState.waveRelicCoins += dr.val;
    }
  });
  if (collectedDropGold > 0) {
    trackAchievementStat(state.saveData.archive, 'totalGoldEarned', collectedDropGold, hooks.onAchievementUnlock);
  }

  if (clearedWave >= MAX_WAVES) {
    hooks.endGame(true);
    return;
  }

  // 고대유물 [탕진자의 주사위]: 웨이브 종료 시 남은 골드 증발 & 다음 턴 무료 리롤 +15
  if (hasAncientRelic(arIds, 'ar_spendthrift_dice')) {
    state.gold = 0;
    state.freeRerolls = (state.freeRerolls || 0) + 15;
  }

  const clearGold = Math.round((8 + clearedWave * 2) * (state.overdriveMode ? 1.35 : 1.0));
  state.gold += clearGold;
  trackAchievementStat(state.saveData.archive, 'totalGoldEarned', clearGold, hooks.onAchievementUnlock);
  const econ = processWaveEndEconomyAndProducers();

  const waveHeal = hasAncientRelic(arIds, 'ar_thin_ice') ? 0 : ((state.stats.waveHeal || 0) + 12);
  if (waveHeal > 0) state.player.hp = Math.min(state.player.maxHp, state.player.hp + waveHeal);

  let topKillName = '-', topKillVal = 0;
  waveState.killByWeapon.forEach((cnt, wid) => {
    if (cnt > topKillVal) { topKillVal = cnt; topKillName = ITEMS_BY_ID[wid]?.name || wid; }
  });

  state.wave += 1;
  state.maxPop += 1;
  state.popUpgradedThisRound = false;
  state.rerollCost = Math.max(1, 3 - (state.stats.rerollDisc || 0));

  // 보스 격파 직후 해당 라운드만 방랑상점 3종 진열 오픈
  if (wasBossWave) {
    state.wanderingShop = {
      open: true,
      offers: rollWanderingShopOffers(arIds, 3)
    };
  } else {
    state.wanderingShop = { open: false, offers: [] };
  }

  const arc = state.saveData.archive;
  arc.bestWave = Math.max(arc.bestWave, clearedWave);
  arc.totalKills = (arc.totalKills || 0) + waveState.waveKills;

  state.lastWaveReport = {
    clearedWave,
    clearGold,
    lootGold: waveState.waveLootGold + (econ.fixedWaveGold || 0) + (econ.gamblerGold || 0),
    relicCoins: waveState.waveRelicCoins || 0,
    kills: waveState.waveKills,
    damageTaken: waveState.damageTaken,
    healTotal: waveState.healTotal + waveHeal,
    topKillName,
    topKillVal,
    producedNames: econ.producedNames,
    piggyInterestTotal: econ.piggyInterestTotal,
    merchantInterest: econ.merchantInterest,
    nextIsBoss: state.wave % 5 === 0,
    wanderingShopOpened: wasBossWave
  };
  state.pendingWaveClearModal = true;
  state.pendingMilestone = wasBossWave;

  recalcStats(true);
  rollShop(true);
  savePrepCheckpoint();
  hooks.sfx.evolve();
  hooks.setPhase('PREP');
}

// ============================================================================
// 8. 전투 렌더링 (renderBattle)
// ============================================================================
function getSafeVfx(key) {
  return VFX_SPRITES[key] || VFX_SPRITES.slash_basic || VFX_SPRITES.slash || VFX_SPRITES.arrow || null;
}

// 투사체 원본 가로·세로 비율 유지 렌더링 (화살 등이 뭉툭해지지 않도록)
function drawProjectileAspect(g, img, maxLen) {
  if (!img) return;
  const sw = img.width || 16;
  const sh = img.height || 16;
  const scale = maxLen / Math.max(sw, sh);
  const dw = Math.max(3, Math.round(sw * scale));
  const dh = Math.max(3, Math.round(sh * scale));
  g.drawImage(img, -Math.round(dw / 2), -Math.round(dh / 2), dw, dh);
}

function drawAspectSprite(g, spr, cx, cy, targetSize, flipX = 1, scaleY = 1, fitMode = 'max', rotRad = 0, scaleX = 1) {
  if (!spr) return;
  const sw = spr.width || 16;
  const sh = spr.height || 16;
  const scale = fitMode === 'height'
    ? (targetSize / Math.max(1, sh))
    : (targetSize / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale * scaleX));
  const dh = Math.max(1, Math.round(sh * scale * scaleY));

  g.save();
  g.translate(Math.round(cx), Math.round(cy));
  if (rotRad) g.rotate(rotRad);
  if (flipX < 0) g.scale(-1, 1);
  g.imageSmoothingEnabled = false;
  g.drawImage(spr, -Math.round(dw / 2), -Math.round(dh / 2), dw, dh);
  g.restore();
}

function drawMirrorShadow(g, spr, cx, footY, targetSize, flipX = 1, fitMode = 'max') {
  if (!spr) return;
  const sw = spr.width || 16;
  const sh = spr.height || 16;
  const scale = fitMode === 'height' ? (targetSize / Math.max(1, sh)) : (targetSize / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale * 0.36));
  g.save();
  g.translate(Math.round(cx), Math.round(footY + dh * 0.35));
  g.scale(flipX < 0 ? -1 : 1, -1);
  g.globalAlpha = 0.24;
  g.filter = 'brightness(0)';
  g.imageSmoothingEnabled = false;
  g.drawImage(spr, -Math.round(dw / 2), -Math.round(dh / 2), dw, dh);
  g.restore();
}

function drawOrbitWeapons(g, p) {
  const eq = getEquippedWeapons();
  if (!eq.length) return;
  const t = performance.now() * 0.0022;
  const cnt = Math.min(eq.length, 8);
  for (let i = 0; i < cnt; i++) {
    const it = eq[i];
    const ang = t + (i * Math.PI * 2) / cnt;
    const ox = p.x + Math.cos(ang) * 24;
    const oy = p.y + Math.sin(ang) * 18;
    const spr = SpriteEngine.getItemSprite(it.id);
    drawAspectSprite(g, spr, ox, oy, 16, 1, 1, 'max', ang + Math.PI / 4);
  }
}

function drawZigzagArc(g, x1, y1, x2, y2, color) {
  const segs = 5;
  g.save();
  g.strokeStyle = color;
  g.shadowColor = color;
  g.shadowBlur = 8;
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(x1, y1);
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const px = x1 + (x2 - x1) * t + (Math.random() - 0.5) * 12;
    const py = y1 + (y2 - y1) * t + (Math.random() - 0.5) * 12;
    g.lineTo(px, py);
  }
  g.lineTo(x2, y2);
  g.stroke();
  g.restore();
}

function renderBattle() {
  const c = $('gameCanvas');
  if (!c || !waveState) return;
  const g = c.getContext('2d');
  const p = state.player;
  const bm = waveState.biome;
  const ch = CHARACTERS.find(x => x.id === state.selectedCharId) || CHARACTERS[0];
  const nowSec = performance.now() * 0.006;

  g.save();
  if (waveState.shake > 0.2) {
    g.translate((Math.random() - 0.5) * waveState.shake * 2, (Math.random() - 0.5) * waveState.shake * 2);
  }

  // 1) 바이옴 바닥
  g.fillStyle = bm.wallLo;
  g.fillRect(0, 0, INT_W, INT_H);
  g.fillStyle = bm.wall;
  g.fillRect(ARENA_L - 8, ARENA_T - 8, ARENA_R - ARENA_L + 16, ARENA_B - ARENA_T + 16);

  const tileSpr = SpriteEngine.getCustomOnly(`tile_${bm.id}`);
  g.save();
  g.beginPath();
  g.rect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);
  g.clip();
  if (tileSpr) {
    const ts = 64;
    for (let y = ARENA_T; y < ARENA_B; y += ts) {
      for (let x = ARENA_L; x < ARENA_R; x += ts) g.drawImage(tileSpr, x, y, ts, ts);
    }
  } else {
    for (let y = ARENA_T; y < ARENA_B; y += 32) {
      for (let x = ARENA_L; x < ARENA_R; x += 32) {
        g.fillStyle = ((x / 32 + y / 32) % 2 === 0) ? bm.g1 : bm.g2;
        g.fillRect(x, y, 32, 32);
      }
    }
  }
  const grad = g.createRadialGradient(INT_W / 2, INT_H / 2, 70, INT_W / 2, INT_H / 2, 420);
  grad.addColorStop(0, 'rgba(0,0,0,0.08)');
  grad.addColorStop(1, 'rgba(0,0,0,0.48)');
  g.fillStyle = grad;
  g.fillRect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);
  g.restore();

  // 2) 환경 구조물
  g.save();
  g.globalAlpha = 0.80;
  waveState.props.forEach(pr => {
    const spr = SpriteEngine.getCustomOnly(pr.key);
    if (spr) drawAspectSprite(g, spr, pr.x, pr.y, 34);
  });
  g.restore();

  // 3) 고대 성소
  if (waveState.shrine && !waveState.shrine.done) {
    const sh = waveState.shrine;
    const col = sh.kind === 'gold' ? '#facc15' : '#38bdf8';
    g.save();
    g.strokeStyle = col;
    g.globalAlpha = 0.45;
    g.lineWidth = 2;
    g.beginPath(); g.arc(sh.x, sh.y, sh.r, 0, Math.PI * 2); g.stroke();
    if (sh.prog > 0) {
      g.globalAlpha = 0.92;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(sh.x, sh.y, sh.r, -Math.PI / 2, -Math.PI / 2 + (sh.prog / sh.need) * Math.PI * 2);
      g.stroke();
    }
    g.restore();
    drawAspectSprite(g, getSafeCutoutSprite(SpriteEngine.getCharSprite('drop_shrine')), sh.x, sh.y, 26);
  }

  // 4) 공허의 낫 미니 블랙홀
  waveState.blackholes.forEach(bh => {
    const pulse = 1 + Math.sin(nowSec * 3.2 + bh.x) * 0.18;
    const fade = clamp(bh.life / 0.4, 0, 1);
    const sz = 44 * pulse;
    g.save();
    g.globalAlpha = 0.45 * fade;
    g.strokeStyle = '#c084fc';
    g.lineWidth = 1.8;
    g.beginPath(); g.arc(bh.x, bh.y, bh.r * (0.85 + Math.sin(nowSec * 2) * 0.1), 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 0.92 * fade;
    g.translate(bh.x, bh.y);
    g.rotate(nowSec * 1.4);
    const bhSpr = VFX_SPRITES.blackhole || VFX_SPRITES.void || getSafeVfx('orbital');
    if (bhSpr) drawProjectileAspect(g, bhSpr, sz);
    g.restore();
  });

  // 5) 보스 장판
  waveState.hazards.forEach(hz => {
    const ratio = 1 - clamp(hz.t / Math.max(0.01, hz.maxT), 0, 1);
    g.save();
    g.fillStyle = hz.color || '#ef4444';
    g.globalAlpha = 0.16 + ratio * 0.24;
    g.beginPath(); g.arc(hz.x, hz.y, hz.r, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 0.85;
    g.strokeStyle = hz.color || '#ef4444';
    g.lineWidth = 2;
    g.beginPath(); g.arc(hz.x, hz.y, hz.r * ratio, 0, Math.PI * 2); g.stroke();
    g.restore();
  });

  // 6) 드랍 아이템 (골드 · 고기 · 방랑상점 고대 주화)
  waveState.drops.forEach(dr => {
    if (dr.kind === 'relic_coin') {
      g.save();
      g.shadowColor = '#c084fc'; g.shadowBlur = 8;
      g.fillStyle = '#a855f7';
      g.beginPath(); g.arc(dr.x, dr.y, 7, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fde047';
      g.beginPath(); g.arc(dr.x, dr.y, 4, 0, Math.PI * 2); g.fill();
      g.restore();
    } else {
      drawAspectSprite(g, SpriteEngine.getCharSprite(dr.kind === 'meat' ? 'drop_meat' : 'drop_coin'), dr.x, dr.y, 14);
    }
  });
  waveState.ambient.forEach(a => {
    g.save(); g.globalAlpha = a.alpha; g.fillStyle = a.color; g.fillRect(a.x, a.y, a.size, a.size); g.restore();
  });

  // 7) 동료 & 미니 해골
  waveState.allies.forEach(al => {
    const lungeRatio = al.lungeT > 0 ? Math.sin((al.lungeT / 0.16) * Math.PI) : 0;
    const lungeDist = al.def.allyType === 'melee' ? 9 * lungeRatio : -3.5 * lungeRatio;
    const ax = al.x + Math.cos(al.lungeAng || 0) * lungeDist;
    const ay = al.y + Math.sin(al.lungeAng || 0) * lungeDist;
    const alBob = -Math.abs(Math.sin(nowSec + al.uid)) * 2.2;
    const alTilt = Math.sin(nowSec + al.uid) * 0.09;
    const alSpr = getSafeCutoutSprite(SpriteEngine.getItemSprite(al.id));

    g.save();
    g.strokeStyle = '#38bdf8'; g.globalAlpha = 0.55; g.lineWidth = 1.4;
    g.beginPath(); g.ellipse(ax, ay + 11, 10, 4.5, 0, 0, Math.PI * 2); g.stroke();
    g.restore();
    drawMirrorShadow(g, alSpr, ax, ay + 11, 24, al.facing);
    drawAspectSprite(g, alSpr, ax, ay + alBob, 24, al.facing, 1, 'max', alTilt);
  });
  waveState.miniSkels.forEach(sk => {
    const skTilt = Math.sin(nowSec * 1.4 + sk.x) * 0.12;
    drawAspectSprite(g, SpriteEngine.getCharSprite('skeleton_1'), sk.x, sk.y, 17, 1, 1, 'max', skTilt);
  });

  // 8) 플레이어 & 공전 무기
  const rawHeroSpr = getSafeCutoutSprite(SpriteEngine.getCharSprite(ch.spriteKey));
  const heroSpr = p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0
    ? SpriteEngine.getWhiteSilhouette(SpriteEngine.getCharSprite(ch.spriteKey))
    : rawHeroSpr;
  const walkBob = p.moving ? -Math.abs(Math.sin(p.walkT)) * 2.8 : 0;
  const walkTilt = p.moving ? Math.sin(p.walkT) * 0.13 : 0;
  const idleBreath = p.moving ? 1 : (1 + Math.sin(nowSec * 0.8) * 0.03);

  g.save();
  g.strokeStyle = '#4ade80'; g.globalAlpha = 0.72; g.lineWidth = 1.8;
  g.beginPath(); g.ellipse(p.x, p.y + 13, 12, 5.2, 0, 0, Math.PI * 2); g.stroke();
  g.restore();
  drawMirrorShadow(g, rawHeroSpr, p.x, p.y + 13, 30, p.facing);
  drawAspectSprite(g, heroSpr, p.x, p.y + walkBob, 30, p.facing, idleBreath, 'max', walkTilt);
  drawOrbitWeapons(g, p);

  let bestTierRank = 0;
  let mythicElemCol = '#fde047';
  for (let i = 0; i < state.bagItems.length; i++) {
    const wd = ITEMS_BY_ID[state.bagItems[i].id];
    if (!wd || wd.type !== 'weapon') continue;
    if (wd.tier === 'mythic') {
      bestTierRank = 2;
      mythicElemCol = wd.id === 'w_frostmourne' ? '#7dd3fc'
        : (wd.id === 'w_phoenix_bow' ? '#fb923c'
        : (wd.id === 'w_void_scythe' ? '#c084fc' : '#fde047'));
      break;
    } else if (wd.tier === 'legendary' && bestTierRank < 1) bestTierRank = 1;
  }
  if (bestTierRank > 0) {
    g.save();
    g.translate(p.x, p.y);
    g.rotate(nowSec * (bestTierRank === 2 ? 0.35 : 0.22));
    g.strokeStyle = bestTierRank === 2 ? mythicElemCol : '#facc15';
    g.globalAlpha = bestTierRank === 2 ? 0.42 : 0.24;
    g.lineWidth = bestTierRank === 2 ? 2 : 1.4;
    g.setLineDash(bestTierRank === 2 ? [10, 6] : [5, 7]);
    g.beginPath(); g.arc(0, 0, bestTierRank === 2 ? 32 : 28, 0, Math.PI * 2); g.stroke();
    g.restore();
  }

  // 9) 근접 슬래시 / 팝업 VFX
  waveState.slashes.forEach(sl => {
    const alpha = clamp(sl.life / Math.max(0.01, sl.maxLife), 0, 1);
    const prog = 1 - alpha;
    g.save();
    g.globalAlpha = alpha;
    g.translate(sl.x, sl.y);
    if (sl.isGroundRing) {
      g.strokeStyle = sl.ringColor || '#e2e8f0';
      g.lineWidth = 2.2 * alpha + 0.6;
      const rx = sl.r * (0.45 + prog * 0.72);
      g.beginPath(); g.ellipse(0, 0, rx, rx * 0.36, 0, 0, Math.PI * 2); g.stroke();
    } else if (sl.isRing) {
      g.strokeStyle = sl.ringColor || '#fbbf24';
      g.lineWidth = 2.5 * alpha + 0.8;
      g.beginPath(); g.arc(0, 0, sl.r * (0.35 + prog * 0.75), 0, Math.PI * 2); g.stroke();
    } else if (sl.isPop) {
      const popScale = prog < 0.35 ? (0.4 + (prog / 0.35) * 0.95) : (1.35 - ((prog - 0.35) / 0.65) * 0.45);
      const sz = sl.r * popScale;
      const img = VFX_SPRITES[sl.sprite] || VFX_SPRITES.hit_spark || getSafeVfx('shockwave');
      g.rotate(sl.ang || 0);
      g.imageSmoothingEnabled = false;
      if (sl.tintColor) { g.shadowColor = sl.tintColor; g.shadowBlur = 9; }
      if (img) drawProjectileAspect(g, img, sz);
    } else if (sl.vfxKind) {
      const fade = alpha;
      const blinkWhite = Math.floor(prog * 14) % 2 === 0;
      if (sl.vfxKind === 'holy_pillar') {
        const bw = sl.r * (0.65 - prog * 0.42);
        g.shadowColor = '#fde047'; g.shadowBlur = 16;
        g.fillStyle = blinkWhite ? `rgba(255,255,255,${(0.85 * fade).toFixed(2)})` : `rgba(253,224,71,${(0.60 * fade).toFixed(2)})`;
        g.fillRect(-bw, -165, bw * 2, 172);
        g.strokeStyle = '#fef08a'; g.lineWidth = 2;
        g.beginPath(); g.ellipse(0, 4, sl.r * (0.4 + prog * 0.7), sl.r * 0.28 * (0.4 + prog * 0.7), 0, 0, Math.PI * 2); g.stroke();
      } else if (sl.vfxKind === 'lightning_pillar') {
        g.shadowColor = '#38bdf8'; g.shadowBlur = 16;
        g.strokeStyle = blinkWhite ? '#ffffff' : '#38bdf8';
        g.lineWidth = (blinkWhite ? 6 : 4) * fade + 1.5;
        g.beginPath();
        g.moveTo(0, -155); g.lineTo(-9, -110); g.lineTo(8, -68); g.lineTo(-7, -30); g.lineTo(0, 4);
        g.stroke();
        g.beginPath(); g.arc(0, 2, sl.r * (0.35 + prog * 0.7), 0, Math.PI * 2); g.stroke();
      } else if (sl.vfxKind === 'lava_crack') {
        g.rotate(sl.ang || 0);
        g.shadowColor = '#ea580c'; g.shadowBlur = 10;
        g.strokeStyle = '#f97316'; g.lineWidth = 3.5 * fade + 1;
        for (let k = -1; k <= 1; k++) {
          const a = k * 0.55;
          const len = sl.r * (0.55 + prog * 0.45);
          g.beginPath(); g.moveTo(0, 0);
          g.lineTo(Math.cos(a + 0.14) * len * 0.5, Math.sin(a + 0.14) * len * 0.5);
          g.lineTo(Math.cos(a - 0.08) * len, Math.sin(a - 0.08) * len);
          g.stroke();
        }
      } else if (sl.vfxKind === 'blood_drain') {
        const dx = (sl.tx ?? sl.x) - sl.x;
        const dy = (sl.ty ?? sl.y) - sl.y;
        g.shadowColor = '#f43f5e'; g.shadowBlur = 8;
        g.fillStyle = '#fb7185';
        for (let k = 0; k < 3; k++) {
          const t = Math.min(1, prog * 1.15 - k * 0.12);
          if (t <= 0) continue;
          const curve = Math.sin(t * Math.PI) * (k - 1) * 14;
          g.beginPath(); g.arc(dx * t - dy * 0.08 * (k - 1) + curve, dy * t + dx * 0.08 * (k - 1), 3.2 * (1 - t * 0.4), 0, Math.PI * 2); g.fill();
        }
      } else if (sl.vfxKind === 'void_implode') {
        const rad = Math.max(4, sl.r * (1.15 - prog * 0.95));
        g.shadowColor = '#a855f7'; g.shadowBlur = 14;
        g.fillStyle = `rgba(30,10,50,${(0.55 * fade).toFixed(2)})`;
        g.beginPath(); g.arc(0, 0, rad * 0.5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#c084fc'; g.lineWidth = 3;
        g.beginPath(); g.arc(0, 0, rad, 0, Math.PI * 2); g.stroke();
      }
    } else {
      const vfxImg = getSafeVfx(sl.sprite);
      g.rotate(sl.ang || 0);
      if (sl.tintColor) { g.shadowColor = sl.tintColor; g.shadowBlur = 9; }
      else if (sl.auraTier >= 2) { g.shadowColor = '#fde047'; g.shadowBlur = 12; }
      const sz = sl.r * (0.85 + prog * 0.35);
      g.imageSmoothingEnabled = false;
      if (vfxImg) drawProjectileAspect(g, vfxImg, sz);
    }
    g.restore();
  });

  // 10) 적 몬스터 렌더링
  waveState.enemies.forEach(e => {
    if (e.hp <= 0) return;
    const frames = e.et.frames || ['slime_1'];
    const animIdx = Math.floor(e.animT) % frames.length;
    const frameKey = e.isElite && e.et.eliteFrame ? e.et.eliteFrame : frames[animIdx];
    const baseSpr = getSafeCutoutSprite(SpriteEngine.getCharSprite(frameKey));
    const spr = e.hitFlash > 0 ? SpriteEngine.getWhiteSilhouette(SpriteEngine.getCharSprite(frameKey)) : baseSpr;
    const fitMode = e.et.fitMode || 'max';
    const sz = e.isBoss ? 52 : (e.isElite ? 34 : (fitMode === 'height' ? 20 : 26));
    const isFlying = fitMode === 'height';
    const bob = e.freezeT > 0 ? 0 : (isFlying ? Math.sin(e.animT * 1.6) * 2.5 : -Math.abs(Math.sin(e.animT * 1.4)) * 2.2);
    const tilt = e.freezeT > 0 ? 0 : Math.sin(e.animT * 1.4) * (e.isBoss ? 0.05 : 0.10);
    const sy = e.hitFlash > 0 ? 0.85 : (1 + Math.sin(e.animT * 2.8) * 0.04);
    const sx = e.hitFlash > 0 ? 1.15 : 1;

    if (e.isBoss || e.isElite) {
      g.save();
      g.strokeStyle = e.isBoss ? '#f43f5e' : (e.aura?.color || '#c084fc');
      g.globalAlpha = 0.72;
      g.lineWidth = e.isBoss ? 2.4 : 1.8;
      g.beginPath();
      g.ellipse(e.x, e.y + e.r * 0.78, e.r * 0.92, e.r * 0.40, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }

    drawMirrorShadow(g, baseSpr, e.x, e.y + e.r * 0.78, sz, e.facing, fitMode);
    drawAspectSprite(g, spr, e.x, e.y + bob, sz, e.facing, sy, fitMode, tilt, sx);

    if (e.freezeT > 0) {
      g.save();
      g.fillStyle = 'rgba(125, 211, 252, 0.42)';
      g.strokeStyle = '#e0f2fe';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(e.x, e.y, e.r + 2, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
    }

    if (e.isElite && e.aura) {
      g.save();
      g.font = 'bold 11px sans-serif';
      g.textAlign = 'center';
      g.fillText(e.aura.icon, e.x, e.y - e.r - 8);
      g.restore();
    }

    if (e.isElite && !e.isBoss && e.hp < e.maxHp) {
      const bw = 30;
      const bh = 3;
      const bx = e.x - bw / 2;
      const by = e.y - e.r - 5;
      g.fillStyle = '#09090b';
      g.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      g.fillStyle = '#c084fc';
      g.fillRect(bx, by, bw * clamp(e.hp / Math.max(1, e.maxHp), 0, 1), bh);
    }
  });

  // 11) 아군 투사체 & 잔상 (v11.0 원본 가로·세로 비율 유지 + 날렵한 크기)
  waveState.projectiles.forEach(pr => {
    if (pr.trail.length > 1) {
      g.save();
      g.strokeStyle = pr.sprite === 'great_arrow' ? '#4ade80'
        : (pr.sprite === 'shuriken' ? '#fb7185'
        : (pr.sprite === 'boomerang' ? '#fde047'
        : (pr.sprite === 'pebble' ? '#d6d3d1'
        : (pr.elem === '화염' ? '#fb923c'
        : (pr.elem === '빙결' ? '#38bdf8'
        : (pr.elem === '공허' ? '#c084fc'
        : (pr.auraTier >= 2 ? '#f43f5e' : '#fef08a')))))));
      g.globalAlpha = pr.sprite === 'great_arrow' ? 0.55 : 0.36;
      g.lineWidth = pr.sprite === 'great_arrow' ? 2.6 : (pr.auraTier >= 1 ? 2.4 : 1.6);
      g.beginPath();
      g.moveTo(pr.trail[0].x, pr.trail[0].y);
      for (let i = 1; i < pr.trail.length; i++) g.lineTo(pr.trail[i].x, pr.trail[i].y);
      g.lineTo(pr.x, pr.y);
      g.stroke();
      g.restore();
    }

    const vfxImg = VFX_SPRITES[pr.sprite] || VFX_SPRITES.arrow || getSafeVfx('bullet');
    const ang = pr.selfSpin ? (pr.spinAng || 0) : Math.atan2(pr.vy, pr.vx);
    const pLen = pr.sprite === 'void' ? 24
      : (pr.sprite === 'great_arrow' ? 22
      : (pr.sprite === 'phoenix' ? 21
      : (pr.sprite === 'peacemaker' ? 17
      : (pr.sprite === 'arrow' ? 16
      : (pr.sprite === 'boomerang' ? 15
      : (pr.sprite === 'shuriken' ? 13
      : (pr.sprite === 'bullet' || pr.sprite === 'pebble' ? 10 : 14)))))));
    g.save();
    g.translate(pr.x, pr.y);
    g.rotate(ang);
    g.imageSmoothingEnabled = false;
    if (pr.sprite === 'great_arrow') {
      g.shadowColor = '#4ade80'; g.shadowBlur = 7;
    } else if (pr.sprite === 'phoenix') {
      g.shadowColor = '#f97316'; g.shadowBlur = 10;
      g.strokeStyle = '#fde047'; g.lineWidth = 2.0;
      g.beginPath(); g.moveTo(-14, -9); g.lineTo(3, 0); g.lineTo(-14, 9); g.stroke();
    } else if (pr.sprite === 'void') {
      g.shadowColor = '#a855f7'; g.shadowBlur = 10;
      g.strokeStyle = '#c084fc'; g.lineWidth = 2.0;
      g.beginPath(); g.arc(0, 0, 12, -1.2, 1.8); g.stroke();
    } else if (pr.sprite === 'peacemaker') {
      g.shadowColor = '#facc15'; g.shadowBlur = 8;
    }
    if (vfxImg) drawProjectileAspect(g, vfxImg, pLen);
    g.restore();
  });

  // 12) 번개 아크
  waveState.arcs.forEach(a => {
    g.save();
    g.globalAlpha = clamp(a.life / Math.max(0.01, a.maxLife), 0, 1);
    drawZigzagArc(g, a.x1, a.y1, a.x2, a.y2, a.color);
    g.restore();
  });

  // 13) 독립 위성
  waveState.orbs.forEach(orb => {
    const ox = p.x + Math.cos(orb.ang) * orb.r;
    const oy = p.y + Math.sin(orb.ang) * orb.r;
    const pulse = 1 + Math.sin(nowSec * 3 + orb.ang) * 0.2;
    const sz = 16 * pulse;
    const spr = orb.wid === 'r_blackhole' ? (VFX_SPRITES.blackhole || VFX_SPRITES.void || getSafeVfx('orbital')) : getSafeVfx('orbital');
    if (spr) {
      g.save();
      g.translate(ox, oy);
      g.imageSmoothingEnabled = false;
      drawProjectileAspect(g, spr, sz);
      g.restore();
    }
  });

  // 14) 적 탄막
  waveState.eBullets.forEach(b => {
    g.save();
    g.fillStyle = '#e11d48';
    g.beginPath(); g.arc(b.x, b.y, b.r + 1.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff1f2';
    g.beginPath(); g.arc(b.x, b.y, b.r * 0.55, 0, Math.PI * 2); g.fill();
    g.restore();
  });

  // 15) 스파크 파티클 & 플로팅 데미지
  waveState.particles.forEach(pt => {
    g.save();
    g.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
    g.fillStyle = pt.color;
    g.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    g.restore();
  });
  waveState.floats.forEach(fl => {
    g.save();
    g.globalAlpha = clamp(fl.life / fl.maxLife, 0, 1);
    g.font = `bold ${fl.size}px 'Galmuri11', sans-serif`;
    g.textAlign = 'center';
    g.fillStyle = '#000000';
    g.fillText(fl.text, fl.x + 1, fl.y + 1);
    g.fillStyle = fl.color;
    g.fillText(fl.text, fl.x, fl.y);
    g.restore();
  });

  // 16) 피버 테두리 / 2페이즈 펄스 / 조이스틱
  if (waveState.feverMode) {
    g.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    g.lineWidth = 6;
    g.strokeRect(3, 3, INT_W - 6, INT_H - 6);
  }
  if (waveState.redPulse > 0.02) {
    g.fillStyle = `rgba(225, 29, 72, ${(waveState.redPulse * 0.25).toFixed(2)})`;
    g.fillRect(0, 0, INT_W, INT_H);
  }
  if (joy.active) {
    g.save();
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.lineWidth = 2;
    g.beginPath(); g.arc(joy.sx, joy.sy, 26, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(253,224,71,0.65)';
    g.beginPath(); g.arc(joy.cx, joy.cy, 11, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  g.restore();
}

function battleLoop(ts) {
  if (state.phase !== 'BATTLE' || state.paused || !waveState) {
    rafId = null;
    return;
  }
  const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  lastTs = ts;
  updateBattle(dt);
  if (state.phase === 'BATTLE' && !state.paused) {
    renderBattle();
    rafId = requestAnimationFrame(battleLoop);
  } else {
    rafId = null;
  }
}