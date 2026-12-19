// ============================================================================
// js/combat.js - v10 전투 엔진 (768x432 캔버스 · 9대 시너지 기믹 · 피스메이커 · 보스 패턴 · 골드 피버 · 동료 AI)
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
const MAX_ALLY_PROJ = 140;
const MAX_ENEMY_PROJ = 80;

let bCtx = null;
let battleRaf = null, lastTs = 0, hitStop = 0, shakeT = 0, shakeMag = 0;

function vibrate(ms) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch (_) {}
}

function pushProjectile(pr) {
  const isEnemy = !!pr.enemyProj;
  const limit = isEnemy ? MAX_ENEMY_PROJ : MAX_ALLY_PROJ;
  let cnt = 0, firstIdx = -1;
  for (let i = 0; i < waveState.projectiles.length; i++) {
    if (!!waveState.projectiles[i].enemyProj === isEnemy) {
      if (firstIdx === -1) firstIdx = i;
      cnt++;
    }
  }
  if (cnt >= limit && firstIdx !== -1) {
    waveState.projectiles.splice(firstIdx, 1);
  }
  waveState.projectiles.push(pr);
}

export const keys = {};
export const joy = { active:false, id:null, sx:0, sy:0, cx:0, cy:0 };
export function resetJoy() { joy.active = false; joy.id = null; }

let waveState = {
  timer: 20, maxTimer: 20, spawnAcc: 0, waveGold: 0, waveHealGained: 0, waveKills: 0,
  bossSpawned: false, bossClearBonus: 0,
  bossBannerT: 0, bossBannerName: '', phase2PulseT: 0,
  feverMode: false, feverSpawnAcc: 0,
  hitCounter: 0,
  throwShotCount: 0, gunShotCount: 0, engShotCount: 0,
  damageTaken: 0, weaponKills: new Map(),
  runtimeWeapons: [], allies: [], enemies: [], projectiles: [], orbs: [], slashes: [], hazards: [], drops: [], floats: [],
  spawnQueue: [], rushTimer: 0, shrineSpawned: false, shrine: null, biome: BIOMES[0],
  biomeIdx: 0,
  biomeProps: [],
  envState: { windCd: 7.5, windT: 0, windDir: 1, lavaCd: 5.5, portalCd: 7.5, portals: [] }
};

// 바이옴별 바닥 타일 & 환경 구조물(외곽 입체 프롭 / 내부 바닥 장식) 매핑
const BIOME_TILES = ['tile_grass', 'tile_desert', 'tile_volcano', 'tile_abyss'];
const BIOME_PROP_SETS = [
  { border: ['prop_grass_bush', 'prop_grass_sign', 'prop_grass_stump'], floor: ['prop_grass_flowers'] },
  { border: ['prop_desert_cactus', 'prop_desert_pillar', 'prop_desert_pot'], floor: ['prop_desert_tumbleweed'] },
  { border: ['prop_volcano_rock', 'prop_volcano_brazier', 'prop_volcano_magma'], floor: ['prop_volcano_bones'] },
  { border: ['prop_abyss_obelisk', 'prop_abyss_skulls', 'prop_abyss_candelabra'], floor: ['prop_abyss_rune'] }
];

function generateBiomeProps(biomeIdx) {
  const set = BIOME_PROP_SETS[biomeIdx] || BIOME_PROP_SETS[0];
  const props = [];
  // 1) 투기장 외곽 테두리 프롭 (길막 방지: 경계선 바깥쪽·가장자리에 배치)
  const borderSpots = [
    { x: ARENA_L + 36, y: ARENA_T + 8 },
    { x: INT_W * 0.30, y: ARENA_T + 6 },
    { x: INT_W * 0.70, y: ARENA_T + 6 },
    { x: ARENA_R - 36, y: ARENA_T + 8 },
    { x: ARENA_L + 10, y: (ARENA_T + ARENA_B) * 0.48 },
    { x: ARENA_R - 10, y: (ARENA_T + ARENA_B) * 0.52 },
    { x: ARENA_L + 44, y: ARENA_B - 6 },
    { x: INT_W * 0.36, y: ARENA_B - 4 },
    { x: INT_W * 0.64, y: ARENA_B - 4 },
    { x: ARENA_R - 44, y: ARENA_B - 6 }
  ];
  borderSpots.forEach((pt, idx) => {
    const key = set.border[idx % set.border.length];
    props.push({
      key,
      x: pt.x + ((idx * 17) % 11) - 5,
      y: pt.y,
      size: 32 + (idx % 2) * 4,
      flip: (idx % 3 === 0) ? -1 : 1,
      isFloor: false
    });
  });

  // 2) 투기장 내부 납작한 바닥 장식 (무충돌, 캐릭터 발밑으로 깔림)
  for (let i = 0; i < 6; i++) {
    const key = set.floor[i % set.floor.length];
    const gx = ARENA_L + 75 + ((i % 3) * 235) + Math.random() * 80;
    const gy = ARENA_T + 65 + (Math.floor(i / 3) * 160) + Math.random() * 65;
    props.push({
      key,
      x: clamp(gx, ARENA_L + 60, ARENA_R - 60),
      y: clamp(gy, ARENA_T + 50, ARENA_B - 50),
      size: 26,
      flip: Math.random() < 0.5 ? -1 : 1,
      isFloor: true
    });
  }
  return props;
}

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

// 일시정지 절전 제어: 일시정지 시 rAF 중단, 재개 시 안전하게 루프 재시작
export function setBattlePaused(paused) {
  state.paused = !!paused;
  if (state.paused) {
    stopBattleLoop();
  } else if (state.phase === 'BATTLE' && !battleRaf) {
    lastTs = performance.now();
    battleRaf = requestAnimationFrame(battleLoop);
  }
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
  if (!src || src._isCustom) return src;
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

// 원본 가로/세로 비율을 유지하면서 커스텀 고해상도 PNG는 깨짐 없이 선명하게 렌더링
// heightLock = true일 때 높이 기준으로 크기를 맞춰 박쥐 날개 등 가로 폭 변화로 인한 크기 들썩임 방지
function drawAspectSprite(g, spr, cx, cy, maxDim, sx = 1, sy = 1, heightLock = false) {
  if (!spr) return;
  const sw = spr.width || 16;
  const sh = spr.height || 16;
  const scale = heightLock
    ? Math.min((maxDim * 1.18) / sw, maxDim / sh)
    : (maxDim / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));
  const isHiRes = !!spr._isCustom && (sw > 48 || sh > 48);

  g.save();
  g.translate(Math.round(cx), Math.round(cy));
  if (sx !== 1 || sy !== 1) g.scale(sx, sy);
  g.imageSmoothingEnabled = isHiRes;
  if (isHiRes) g.imageSmoothingQuality = 'high';
  g.drawImage(spr, -Math.round(dw / 2), -Math.round(dh / 2), dw, dh);
  g.restore();
}

function buildWavePlan(wave) {
  const isBoss = wave % 5 === 0;
  const dur = isBoss ? 38 : Math.min(30, 18 + Math.floor(wave * 0.65));
  const total = 18 + wave * 6;
  const biomeIdx = Math.min(BIOMES.length - 1, Math.floor((wave - 1) / 5));

  let mix = [];
  if (biomeIdx === 0) {
    // 1~5W 초원 투기장
    mix.push(['slime', 0.34]);
    if (wave >= 2) mix.push(['bat', 0.24]);
    if (wave >= 3) mix.push(['boar', 0.18], ['goblin', 0.16]);
    if (wave >= 4) mix.push(['skeleton', 0.16], ['goblin_archer', 0.14]);
    if (wave >= 5) mix.push(['goblin_shaman', 0.12]);
  } else if (biomeIdx === 1) {
    // 6~10W 사막 유적
    mix = [
      ['scorpion', 0.28], ['mummy', 0.24],
      ['goblin_archer', 0.18], ['goblin_shaman', 0.14],
      ['boar', 0.10], ['skeleton', 0.12]
    ];
  } else if (biomeIdx === 2) {
    // 11~15W 화산 분지
    mix = [
      ['fire_bat', 0.28], ['lava_golem', 0.22],
      ['skeleton_lich', 0.18], ['boar', 0.16],
      ['goblin_shaman', 0.16]
    ];
  } else {
    // 16~20W 심연 성채
    mix = [
      ['abyss_eye', 0.26], ['dark_knight', 0.26],
      ['skeleton_lich', 0.20], ['lava_golem', 0.14],
      ['fire_bat', 0.14]
    ];
  }

  // 3웨이브 이후 낮은 확률로 황금 보물 고블린 깜짝 등장
  if (wave >= 3) mix.push(['gold_goblin', 0.04]);

  const bossKey = !isBoss ? null : (
    wave === 5 ? 'boss_slime' :
    wave === 10 ? 'boss_anubis' :
    wave === 15 ? 'boss_ifrit' : 'boss_mage'
  );

  return {
    dur,
    total,
    mix,
    boss: bossKey,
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
  state.player.hasteT = state.stats.foodStartHaste ? 8.0 : 0;
  state.player.x = INT_W / 2;
  state.player.y = (ARENA_T + ARENA_B) / 2;
  if ($('pauseOverlay')) $('pauseOverlay').classList.add('hidden');
  state.waveDmgMap = new Map();
  if (state.stats.foodStartHaste) {
    hooks.showToast('🍱 음식 4시너지 발동! 8초간 공속·이속 대폭 가속!', 1800);
  }

  const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
  if ($('hudHeroName')) $('hudHeroName').textContent = ch.name;
  if ($('hudHeroIcon')) drawSpriteFit($('hudHeroIcon'), SpriteEngine.getCharSprite(ch.spriteKey));

  // 피의 계약서: 전투 시작 시 HP 15% 소모
  if (state.stats.gimmicks.has('blood_contract')) {
    const costHp = Math.max(1, Math.round(state.player.hp * 0.15));
    state.player.hp = Math.max(1, state.player.hp - costHp);
  }

  // 복사기: 바로 오른쪽 무기/동료 1개를 원본 70% 위력으로 복제 출격
  const copiedUids = [];
  (state.stats.buffLinks || []).forEach(l => {
    if (ITEMS_BY_ID[l.from.id]?.gimmick === 'copier') copiedUids.push(l.to.uid);
  });
  const finalWeapons = [...weapons];
  const finalSummons = [...summonItems];
  copiedUids.forEach(uid => {
    const wObj = weapons.find(w => w.uid === uid);
    if (wObj) finalWeapons.push({ ...wObj, uid: wObj.uid + 90000, isCopy: true });
    const sObj = summonItems.find(s => s.uid === uid);
    if (sObj) finalSummons.push({ ...sObj, uid: sObj.uid + 90000, isCopy: true });
  });

  // v10 용병 후반 스케일링 (용병 시너지 + 플레이어 공속 50% + 복사기 70% 반영)
  const allyCdr = clamp((state.stats.allyCdrPct || 0) + (state.stats.cdrPct || 0) * 0.5, 0, 0.65);
  const buildAlly = (it, idx) => {
    const def = ITEMS_BY_ID[it.id];
    const starM = it.star === 1 ? 1.0 : (it.star === 2 ? 1.65 : 2.40);
    const copyM = it.isCopy ? 0.70 : 1.0;
    const dmgM = starM * copyM * (1 + (state.stats.dmgPct || 0) * 0.65 + (state.stats.allyDmgPct || 0));
    const aType = def.allyType;
    const cfg = {
      adventurer:     { style:'melee',  dmg:24, cd:0.92, rng:48,  spd:145, col:'#60a5fa' },
      knight:         { style:'melee',  dmg:46, cd:0.82, rng:64,  spd:155, col:'#facc15' },
      grand_archer:   { style:'proj',   dmg:40, cd:0.62, rng:245, spd:135, col:'#38bdf8', cnt:3, pierce:3, vfx:'arrow' },
      apprentice_mage:{ style:'proj',   dmg:26, cd:0.92, rng:205, spd:130, col:'#c084fc', homing:true, vfx:'arcane' },
      archmage:       { style:'proj',   dmg:52, cd:0.82, rng:230, spd:135, col:'#f97316', explode:44, elem:'화염', vfx:'fire' },
      necromancer:    { style:'proj',   dmg:38, cd:0.80, rng:215, spd:130, col:'#a855f7', homing:true, elem:'공허', vfx:'void', necro:true },
      rogue:          { style:'melee',  dmg:26, cd:0.54, rng:44,  spd:185, col:'#22c55e', elem:'독' },
      assassin:       { style:'melee',  dmg:50, cd:0.40, rng:52,  spd:210, col:'#16a34a', elem:'출혈', bossBonus:1.45 },
      cleric:         { style:'heal',   dmg:20, cd:4.00, rng:110, spd:135, col:'#fde047', heal:7 },
      paladin:        { style:'heal',   dmg:42, cd:3.20, rng:135, spd:145, col:'#fef08a', heal:12, kb:26 },
      berserker:      { style:'melee',  dmg:34, cd:0.74, rng:54,  spd:175, col:'#ef4444', elem:'출혈' },
      berserker_lord: { style:'melee',  dmg:62, cd:0.62, rng:68,  spd:190, col:'#dc2626', elem:'화염', aoeSpin:true },
      gunslinger:     { style:'proj',   dmg:22, cd:0.52, rng:215, spd:150, col:'#f59e0b', cnt:2, vfx:'bullet' },
      sheriff:        { style:'proj',   dmg:36, cd:0.44, rng:240, spd:160, col:'#fde047', cnt:3, pierce:2, bossBonus:1.35, vfx:'bullet' },
      firebird:       { style:'proj',   dmg:30, cd:0.70, rng:200, spd:175, col:'#fb923c', elem:'화염', vfx:'fire' },
      phoenix:        { style:'proj',   dmg:56, cd:0.58, rng:240, spd:190, col:'#ef4444', cnt:3, explode:36, elem:'화염', vfx:'phoenix' }
    }[aType] || { style:'melee', dmg:22, cd:1.0, rng:48, spd:140, col:'#60a5fa' };
    const ang = (Math.PI * 2 / Math.max(1, finalSummons.length)) * idx;
    return {
      uid: it.uid, id: it.id, allyType: aType,
      x: INT_W / 2 + Math.cos(ang) * 34, y: (ARENA_T + ARENA_B) / 2 + Math.sin(ang) * 34,
      cdTimer: 0.3 + idx * 0.15, animT: 0,
      ...cfg,
      cd: Math.max(0.20, cfg.cd * (1 - allyCdr)),
      dmg: Math.round(cfg.dmg * dmgM),
      baseDmg: Math.round(cfg.dmg * dmgM)
    };
  };

  // 고장난 나침반(2발) / 블랙홀(4발) 독립 위성 탄막 초기화
  const initOrbs = [];
  const hasBlackhole = state.stats.gimmicks.has('blackhole');
  const hasCompass = state.stats.gimmicks.has('broken_compass');
  const orbCount = hasBlackhole ? 4 : (hasCompass ? 2 : 0);
  for (let o = 0; o < orbCount; o++) {
    initOrbs.push({
      ang: (Math.PI * 2 / orbCount) * o,
      r: hasBlackhole ? 68 : 58,
      dmg: Math.round((hasBlackhole ? 34 : 20) * (1 + (state.stats.dmgPct || 0) + (state.stats.elemDmgPct || 0))),
      wid: hasBlackhole ? 'r_blackhole' : 'r_broken_compass',
      hitCdMap: new Map()
    });
  }

  const wCfg = buildWavePlan(state.wave);
  const biomeIdx = Math.min(BIOMES.length - 1, Math.floor((state.wave - 1) / 5));
  const biome = BIOMES[biomeIdx] || BIOMES[0];
  const q = [];
  const totalW = wCfg.mix.reduce((s, m) => s + m[1], 0) || 1;
  for (let i = 0; i < wCfg.total; i++) {
    let r = Math.random() * totalW;
    let pick = wCfg.mix[0][0];
    for (const [k, w] of wCfg.mix) {
      r -= w;
      if (r <= 0) { pick = k; break; }
    }
    q.push(pick);
  }

  waveState = {
    timer: wCfg.dur, maxTimer: wCfg.dur, spawnAcc: 0, waveGold: 0, waveHealGained: 0, waveKills: 0,
    bossSpawned: false, bossClearBonus: wCfg.boss ? (8 + state.wave) : 0,
    bossBannerT: 0, bossBannerName: '', phase2PulseT: 0,
    feverMode: false, feverSpawnAcc: 0,
    hitCounter: 0,
    throwShotCount: 0, gunShotCount: 0, engShotCount: 0,
    damageTaken: 0, weaponKills: new Map(), biome, biomeIdx,
    biomeProps: generateBiomeProps(biomeIdx),
    envState: { windCd: 7.5, windT: 0, windDir: Math.random() < 0.5 ? 1 : -1, lavaCd: 5.5, portalCd: 7.5, portals: [] },
    allies: finalSummons.map((it, idx) => buildAlly(it, idx)),
    orbs: initOrbs,
    runtimeWeapons: finalWeapons.map((w, idx) => {
      const def = ITEMS_BY_ID[w.id];
      const baseUid = w.isCopy ? (w.uid - 90000) : w.uid;
      const sb = state.stats.slotBuffs.get(baseUid) || { dmgPct:0, cdrPct:0, crit:0, bonusProj:0, vamp:0, pierce:0, philoAmp:false };
      const starMult = w.star === 1 ? 1.0 : (w.star === 2 ? 1.65 : 2.40);
      const evoDmgMult = w.evoTier === 2 ? 1.30 : (w.evoTier === 1 ? 1.15 : 1.0);
      const evoCritBonus = w.evoTier === 2 ? 0.10 : 0;
      const forgeLv = w.forgeLv || 0;
      const forgeDmgMult = 1 + forgeLv * 0.12;
      const forgeCdrBonus = forgeLv * 0.04;
      const copyMult = w.isCopy ? 0.70 : 1.0;
      const classMult = def.style === 'melee' ? (ch.meleeMult || 1) : (ch.rangeMult || 1);
      const elemMult = def.elem ? (1 + (state.stats.elemDmgPct || 0)) : 1.0;
      const cdr = clamp(state.stats.cdrPct + sb.cdrPct + forgeCdrBonus, 0, 0.78);
      const effCd = Math.max(0.14, def.cd * (1 - cdr));
      return {
        uid: w.uid, id: w.id, star: w.star, evoTier: w.evoTier || 0, def, isCopy: !!w.isCopy,
        cdTimer: (idx * 0.14) % effCd, effCd,
        dmg: def.dmg * starMult * evoDmgMult * forgeDmgMult * classMult * elemMult * copyMult * (1 + state.stats.dmgPct + sb.dmgPct),
        crit: clamp(state.stats.crit + (def.crit || 0) + sb.crit + evoCritBonus, 0, 0.95),
        vamp: (def.vamp || 0) + (sb.vamp || 0),
        pierceBonus: sb.pierce || 0,
        philoAmp: !!sb.philoAmp,
        projCount: (def.cnt || 1) + state.stats.bonusProj + sb.bonusProj,
        burstLeft: 0, burstTimer: 0, burstAng: 0,
        swingT: 0, swingAngle: 0
      };
    }),
    enemies: [], projectiles: [], slashes: [], hazards: [], drops: [], floats: [],
    spawnQueue: q, rushTimer: wCfg.rushAt || 0, shrineSpawned: false, shrine: null
  };

  if (wCfg.boss) {
    waveState.bossSpawned = true;
    waveState.bossBannerT = 1.6;
    waveState.bossBannerName = ENEMY_TYPES[wCfg.boss]?.name || '보스';
    spawnEnemy(wCfg.boss, { isBoss: true });
    hooks.sfx.boss();
    vibrate(40);
    hooks.showToast(`👹 ${waveState.bossBannerName} 출현! 고유 패턴을 피하며 빠르게 처치하면 💰피버 타임 돌입!`, 2400);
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
  const customFrames = et.frames.filter(f => SpriteEngine.isCustomLoaded(f));
  const framePool = customFrames.length ? customFrames : et.frames;

  waveState.enemies.push({
    typeKey, et, isBoss, isElite, isGolden: isGolden || typeKey === 'gold_goblin', x, y, vx:0, vy:0,
    skinKey: framePool[Math.floor(Math.random() * framePool.length)],
    hp: maxHp, maxHp,
    spd: et.spd * 1.45 * spdMult * (1 + Math.min(0.38, (state.wave - 1) * 0.018)),
    dmg: Math.max(3, Math.round(et.dmg * (1 + (state.wave - 1) * 0.16) * dmgMult)),
    r: et.r * 1.45 * (isElite ? 1.28 : 1.0),
    gold: isGolden ? Math.max(3, Math.round((et.gold || 2) * 1.6)) : (isElite ? Math.round((et.gold || 2) * 2.5) : (et.gold || 2)),
    hitFlash: 0, animT: Math.random() * 2,
    prevX: x, prevY: y,
    burnT: 0, burnDps: 0, burnWid: null,
    poisonT: 0, poisonDps: 0, poisonStacks: 0, poisonWid: null,
    bleedT: 0, bleedDps: 0, bleedWid: null,
    chillT: 0, deepChill: false, shootT: 1.4 + Math.random(),
    chargeState: 'chase', chargeCd: 2.0 + Math.random() * 1.5, chargeT: 0, chargeAng: 0, chargeDist: 195, chargeTraveled: 0,
    phase2: false, bossPatternT: 1.8, patternIdx: 0, spiralOff: 0
  });
}

function findNearestEnemy(x, y, maxRange = 999) {
  let best = null, bestD = maxRange * maxRange;
  for (const e of waveState.enemies) {
    if (e.hp <= 0) continue;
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
    hitStop = 0.075;
    shakeT = 0.30; shakeMag = 4.2;
    vibrate(55);
    const bonus = waveState.bossClearBonus || (8 + state.wave);
    state.gold += bonus;
    waveState.waveGold += bonus;
    hooks.sfx.fever();
    addFloatText(e.x, e.y - 20, `보스 격파! +${bonus}G`, '#facc15', true);
    hooks.showToast(`🎉 보스 토벌! 남은 시간 동안 💰 골드 피버 타임 돌입!`, 2600);
  }

  // 행운(luck) & 사기주사위(loaded_dice) 전투 코인·고기 드랍률 연동
  const luck = state.stats.luck || 0;
  const hasLoadedDice = state.stats.gimmicks.has('loaded_dice');
  const dropCoinChance = (e.isElite || e.isGolden || e.isBoss)
    ? 1.0
    : clamp(0.16 + luck * 0.45 + (hasLoadedDice ? 0.14 : 0), 0.16, 0.70);
  if (Math.random() < dropCoinChance) {
    const val = Math.max(1, Math.round(e.gold * (1 + state.stats.goldBonus)));
    waveState.drops.push({ kind: 'coin', x: e.x, y: e.y, val, life: 14 });
  }
  const meatChance = clamp(0.025 + luck * 0.08 + (hasLoadedDice ? 0.03 : 0), 0.025, 0.16);
  if (e.isBoss || Math.random() < meatChance) {
    const healVal = Math.max(10, Math.round(state.player.maxHp * 0.12));
    waveState.drops.push({ kind: 'meat', x: e.x + 8, y: e.y, val: healVal, life: 16 });
  }
}

function damageEnemy(e, rawDmg, critChance, wid, opts = {}) {
  if (!e || e.hp <= 0) return;
  waveState.hitCounter++;
  const hasDecree = state.stats.gimmicks.has('decree');
  const hasReaper = state.stats.gimmicks.has('reaper_touch');
  const hasApproved = hasDecree || hasReaper || state.stats.gimmicks.has('approved');
  const isStampHit = !opts.skipStamp && hasApproved && (waveState.hitCounter % 10 === 0);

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
  // 암살의뢰서: 보스/엘리트 추가 피해 +35%
  if (state.stats.gimmicks.has('contract_kill') && (e.isBoss || e.isElite)) dmgMult *= 1.35;
  // 파프니르의 역린: 화염 피해 +35%
  const hasFafnir = state.stats.gimmicks.has('fafnir_scale');
  if (hasFafnir && opts.elem === '화염') dmgMult *= 1.35;

  let critMult = state.stats.critDmg + (hasFafnir ? 0.35 : 0);
  if (e.chillT > 0 && opts.chillCritBonus) critMult += opts.chillCritBonus;

  let dmg = Math.max(1, Math.round(rawDmg * dmgMult * (isStampHit ? 3.0 : (isCrit ? critMult : 1))));

  let executed = false;
  if (isStampHit && hasReaper && !e.isBoss && e.hp / e.maxHp <= 0.25) {
    dmg = Math.max(dmg, Math.ceil(e.hp));
    executed = true;
  }

  e.hp -= dmg; e.hitFlash = 0.09;
  const wasKilled = e.hp <= 0;
  recordDamage(wid, dmg, wasKilled);

  // 칙령: 10번째 타격 시 화면 전체 적에게 300% 광역 도장!
  if (isStampHit) {
    waveState.slashes.push({ x: e.x, y: e.y, ang: 0, r: hasDecree ? 64 : 38, vfxType: 'stamp', life: 0.28, maxLife: 0.28 });
    if (hasDecree) {
      waveState.enemies.forEach(ae => {
        if (ae !== e && ae.hp > 0) {
          damageEnemy(ae, rawDmg, 1.0, 'r_decree', { skipStamp: true, forceCrit: true });
        }
      });
    }
  }

  if (opts.hitStopDur) {
    hitStop = Math.max(hitStop, opts.hitStopDur);
    vibrate(20);
  }

  // 암살자 4시너지: 치명타 발동 시 25% 확률로 무기 쿨타임 즉시 초기화
  if (isCrit && opts.rw && state.stats.synLevels['암살자'] >= 2 && opts.rw.def?.cls === '암살자') {
    if (Math.random() < 0.25) opts.rw.cdTimer = 0;
  }

  // 마법사 4시너지: 마법 적중 시 20% 확률로 마력 연쇄 폭발
  if (!opts.isChainProc && state.stats.synLevels['마법사'] >= 2 && ITEMS_BY_ID[wid]?.cls === '마법사' && Math.random() < 0.20) {
    waveState.slashes.push({ x: e.x, y: e.y, ang: 0, r: 46, vfxType: 'shockwave', life: 0.16, maxLife: 0.16 });
    const r2 = 48 * 48;
    waveState.enemies.forEach(ae => {
      if (ae !== e && ae.hp > 0) {
        const dx = ae.x - e.x, dy = ae.y - e.y;
        if (dx * dx + dy * dy <= r2) {
          damageEnemy(ae, dmg * 0.55, 0, wid, { isChainProc: true, skipStamp: true });
        }
      }
    });
  }

  if (opts.kb && !e.isBoss) {
    const ang = Math.atan2(e.y - state.player.y, e.x - state.player.x);
    const kbAmt = (opts.kb * (e.isElite ? 0.14 : 0.28)) * state.stats.knockback;
    e.x = clamp(e.x + Math.cos(ang) * kbAmt, ARENA_L + e.r, ARENA_R - e.r);
    e.y = clamp(e.y + Math.sin(ang) * kbAmt, ARENA_T + e.r, ARENA_B - e.r);
  }

  // 현자의 돌(philoAmp) 2배 상태이상 위력 반영 (화상·독·출혈 + 빙결 시간·둔화율 강화)
  const dotMult = opts.philoAmp ? 2.0 : 1.0;
  if (opts.elem === '화염') {
    e.burnT = 2.6;
    e.burnDps = Math.max(e.burnDps, Math.round(12 * dotMult));
    e.burnWid = wid;
  }
  if (opts.elem === '빙결' || opts.slow) {
    e.chillT = Math.max(e.chillT, 2.4 * dotMult);
    if (opts.philoAmp) e.deepChill = true;
  }
  if (opts.elem === '독') {
    e.poisonT = 3.0;
    e.poisonStacks = Math.min(5, (e.poisonStacks || 0) + 1);
    e.poisonDps = Math.max(e.poisonDps, Math.max(4, dmg * 0.14 * dotMult));
    e.poisonWid = wid;
  }
  if (opts.elem === '출혈') {
    e.bleedT = 3.0;
    e.bleedDps = Math.max(e.bleedDps, Math.max(5, dmg * 0.18 * dotMult));
    e.bleedWid = wid;
  }

  const totalVamp = (state.stats.lifesteal || 0) + (opts.vamp || 0) + (opts.isAlly ? (state.stats.allyVamp || 0) : 0);
  if (totalVamp > 0 && Math.random() < totalVamp * 2.5) {
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + 1);
  }
  if (executed) {
    addFloatText(e.x, e.y - e.r - 6, `💀처형!`, '#f43f5e', true);
  } else if (isStampHit) {
    addFloatText(e.x, e.y - e.r - 4, hasDecree ? `👑칙령! ${dmg}` : `결재완료! ${dmg}`, '#ef4444', true);
  } else {
    addFloatText(e.x + (Math.random() * 8 - 4), e.y - e.r, isCrit ? `CRIT ${dmg}!` : `${dmg}`, isCrit ? '#facc15' : '#ffffff', isCrit);
  }

  if (wasKilled) {
    // 에이스 오브 스페이드 처치 시 20% 골드 드랍
    if (opts.killGoldChance && Math.random() < opts.killGoldChance) {
      state.gold += 1;
      waveState.waveGold += 1;
      addFloatText(e.x, e.y - 14, `+1G`, '#facc15');
    }
    // 용병 4시너지: 용병 처치 시 15% 추가 골드 & HP+1
    if (opts.isAlly && state.stats.synLevels['용병'] >= 2 && Math.random() < 0.15) {
      state.gold += 1;
      waveState.waveGold += 1;
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + 1);
      addFloatText(e.x, e.y - 16, `🤝+1G`, '#4ade80');
    }
    if (opts.necro) {
      waveState.allies.push({
        uid: 99000 + Math.random(), id: 's_necromancer', allyType: 'mini_skel',
        x: e.x, y: e.y, cdTimer: 0.4, animT: 0, life: 12.0,
        style: 'melee', dmg: Math.max(14, Math.round(rawDmg * 0.55)), baseDmg: 14,
        cd: 0.8, rng: 42, spd: 165, col: '#e2e8f0'
      });
    }
    onEnemyKilled(e);
  }
}

// 4대 보스 고유 패턴 차별화 (킹 슬라임 / 아누비스 / 이프리트 / 심연의 대마법사)
function triggerBossPattern(boss, p) {
  const pat = boss.patternIdx % 3;
  boss.patternIdx++;
  const angToP = Math.atan2(p.y - boss.y, p.x - boss.x);
  const p2 = !!boss.phase2;

  if (boss.typeKey === 'boss_slime') {
    if (pat === 0) {
      // 점프 도약 + 충격파 & 슬라임 분열 소환
      const jumpDist = Math.min(130, Math.hypot(p.x - boss.x, p.y - boss.y) * 0.65);
      boss.x = clamp(boss.x + Math.cos(angToP) * jumpDist, ARENA_L + boss.r, ARENA_R - boss.r);
      boss.y = clamp(boss.y + Math.sin(angToP) * jumpDist, ARENA_T + boss.r, ARENA_B - boss.r);
      waveState.slashes.push({ x: boss.x, y: boss.y, ang: 0, r: 86, vfxType: 'shockwave', life: 0.28, maxLife: 0.28 });
      hooks.sfx.boom();
      shakeT = 0.2; shakeMag = 3.0;
      const splitCnt = p2 ? 3 : 2;
      for (let m = 0; m < splitCnt && waveState.enemies.length < 30; m++) spawnEnemy('slime');
    } else if (pat === 1) {
      // 점액 장판 투하
      const zones = p2 ? 5 : 3;
      hooks.sfx.rush();
      for (let z = 0; z < zones && waveState.hazards.length < 16; z++) {
        const hx = z === 0 ? p.x : clamp(boss.x + (Math.random() - 0.5) * 240, ARENA_L + 40, ARENA_R - 40);
        const hy = z === 0 ? p.y : clamp(boss.y + (Math.random() - 0.5) * 180, ARENA_T + 40, ARENA_B - 40);
        waveState.hazards.push({ x: hx, y: hy, r: p2 ? 40 : 34, delay: 1.0, maxDelay: 1.0, dmg: Math.round(boss.dmg * 1.15), exploded: false, fadeT: 0 });
      }
    } else {
      // 전방위 점액탄
      const cnt = p2 ? 12 : 8;
      boss.spiralOff += 0.35;
      hooks.sfx.shoot();
      for (let i = 0; i < cnt; i++) {
        const a = (Math.PI * 2 / cnt) * i + boss.spiralOff;
        pushProjectile({ enemyProj: true, x: boss.x, y: boss.y, vx: Math.cos(a) * 135, vy: Math.sin(a) * 135, dmg: boss.dmg, sprite: 'ebullet', life: 3.0, hitSet: new Set() });
      }
    }
    return;
  }

  if (boss.typeKey === 'boss_anubis') {
    if (pat === 0) {
      // 아누비스 모래폭풍 돌풍 + 횡단 탄막
      if (waveState.envState) {
        waveState.envState.windT = 2.8;
        waveState.envState.windDir = p.x >= boss.x ? 1 : -1;
      }
      hooks.sfx.rush();
      const rays = p2 ? 7 : 5;
      for (let i = 0; i < rays; i++) {
        const off = ((i / (rays - 1)) - 0.5) * 0.85;
        const a = angToP + off;
        pushProjectile({ enemyProj: true, x: boss.x, y: boss.y, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, dmg: boss.dmg, sprite: 'ebullet', life: 2.9, hitSet: new Set() });
      }
    } else if (pat === 1) {
      // 사막의 저주 직선 장판 4~6연쇄
      const steps = p2 ? 6 : 4;
      hooks.sfx.rush();
      for (let z = 0; z < steps && waveState.hazards.length < 16; z++) {
        const dist = 55 + z * 54;
        const hx = clamp(boss.x + Math.cos(angToP) * dist, ARENA_L + 36, ARENA_R - 36);
        const hy = clamp(boss.y + Math.sin(angToP) * dist, ARENA_T + 36, ARENA_B - 36);
        waveState.hazards.push({ x: hx, y: hy, r: 34, delay: 0.75 + z * 0.12, maxDelay: 0.75 + z * 0.12, dmg: Math.round(boss.dmg * 1.2), exploded: false, fadeT: 0 });
      }
    } else {
      // 사막 군단 소환 + 십자 탄막
      hooks.sfx.shoot();
      for (let i = 0; i < (p2 ? 12 : 8); i++) {
        const a = (Math.PI * 2 / (p2 ? 12 : 8)) * i + angToP;
        pushProjectile({ enemyProj: true, x: boss.x, y: boss.y, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, dmg: boss.dmg, sprite: 'ebullet', life: 2.8, hitSet: new Set() });
      }
      if (waveState.enemies.length < 28) spawnEnemy(p2 ? 'mummy' : 'scorpion');
    }
    return;
  }

  if (boss.typeKey === 'boss_ifrit') {
    if (pat === 0) {
      // 이프리트 용암 고리: 플레이어 주변 원형 장판 포위
      const ringCnt = p2 ? 7 : 5;
      hooks.sfx.boom();
      for (let z = 0; z < ringCnt && waveState.hazards.length < 18; z++) {
        const a = (Math.PI * 2 / ringCnt) * z + boss.spiralOff;
        const hx = clamp(p.x + Math.cos(a) * 74, ARENA_L + 36, ARENA_R - 36);
        const hy = clamp(p.y + Math.sin(a) * 74, ARENA_T + 36, ARENA_B - 36);
        waveState.hazards.push({ x: hx, y: hy, r: 34, delay: p2 ? 0.9 : 1.05, maxDelay: p2 ? 0.9 : 1.05, dmg: Math.round(boss.dmg * 1.2), exploded: false, fadeT: 0 });
      }
    } else if (pat === 1) {
      // 화염 폭풍 나선탄
      const cnt = p2 ? 14 : 10;
      boss.spiralOff += 0.42;
      hooks.sfx.shoot();
      for (let i = 0; i < cnt; i++) {
        const a = (Math.PI * 2 / cnt) * i + boss.spiralOff;
        pushProjectile({ enemyProj: true, x: boss.x, y: boss.y, vx: Math.cos(a) * 165, vy: Math.sin(a) * 165, dmg: boss.dmg, sprite: 'fire', life: 3.1, hitSet: new Set() });
      }
    } else {
      // 화염 고속 산탄 + 화염 박쥐 증원
      const rays = p2 ? 6 : 4;
      hooks.sfx.shoot();
      for (let i = 0; i < rays; i++) {
        const off = ((i / (rays - 1)) - 0.5) * 0.65;
        const a = angToP + off;
        pushProjectile({ enemyProj: true, x: boss.x, y: boss.y, vx: Math.cos(a) * 195, vy: Math.sin(a) * 195, dmg: boss.dmg, sprite: 'fire', life: 2.6, hitSet: new Set() });
      }
      if (waveState.enemies.length < 28) spawnEnemy('fire_bat');
    }
    return;
  }

  // boss_mage (심연의 대마법사)
  if (pat === 0) {
    // 심연 포탈 2~3개 강제 전개
    hooks.sfx.rush();
    const pCnt = p2 ? 3 : 2;
    for (let k = 0; k < pCnt && waveState.envState && waveState.envState.portals.length < 4; k++) {
      const px = clamp(p.x + (Math.random() - 0.5) * 260, ARENA_L + 60, ARENA_R - 60);
      const py = clamp(p.y + (Math.random() - 0.5) * 180, ARENA_T + 50, ARENA_B - 50);
      waveState.envState.portals.push({ x: px, y: py, life: 4.0, fireT: 0.7 });
    }
  } else if (pat === 1) {
    // 이중 나선 공허 탄막
    const cnt = p2 ? 14 : 10;
    boss.spiralOff += 0.5;
    hooks.sfx.shoot();
    for (let i = 0; i < cnt; i++) {
      const a = (Math.PI * 2 / cnt) * i + boss.spiralOff;
      pushProjectile({ enemyProj: true, x: boss.x, y: boss.y, vx: Math.cos(a) * 155, vy: Math.sin(a) * 155, dmg: boss.dmg, sprite: 'void', life: 3.3, hitSet: new Set() });
    }
  } else {
    // 정밀 조준 공허 폭격 장판 + 추적 5발탄
    hooks.sfx.boom();
    for (let z = 0; z < (p2 ? 5 : 3) && waveState.hazards.length < 18; z++) {
      const hx = z === 0 ? p.x : clamp(p.x + (Math.random() - 0.5) * 170, ARENA_L + 40, ARENA_R - 40);
      const hy = z === 0 ? p.y : clamp(p.y + (Math.random() - 0.5) * 140, ARENA_T + 40, ARENA_B - 40);
      waveState.hazards.push({ x: hx, y: hy, r: 38, delay: 0.9, maxDelay: 0.9, dmg: Math.round(boss.dmg * 1.25), exploded: false, fadeT: 0 });
    }
    for (let i = 0; i < 5; i++) {
      const a = angToP + ((i / 4) - 0.5) * 0.55;
      pushProjectile({ enemyProj: true, x: boss.x, y: boss.y, vx: Math.cos(a) * 185, vy: Math.sin(a) * 185, dmg: boss.dmg, sprite: 'ebullet', life: 2.8, hitSet: new Set() });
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
  const auraTier = def.tier === 'mythic' ? 3 : (rw.evoTier || 0);

  // 축복의 종: 발사 시 주변 아군 회복 파동
  if (def.healPulse) {
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + def.healPulse);
    waveState.waveHealGained += def.healPulse;
  }

  // 피스메이커 6연발 점사 트리거
  if (def.burstCount) {
    rw.burstLeft = def.burstCount;
    rw.burstTimer = 0;
    rw.burstAng = baseAng;
    return;
  }

  // 투척 4시너지 (4회마다 전방위 부채꼴 일제 투척) & 폭탄 주머니 (3발마다 폭탄 추가)
  if (def.cls === '투척') {
    waveState.throwShotCount++;
    if (state.stats.synLevels['투척'] >= 2 && waveState.throwShotCount % 4 === 0) {
      for (let k = 0; k < 8; k++) {
        const fa = (Math.PI * 2 / 8) * k;
        pushProjectile({
          x: state.player.x, y: state.player.y,
          vx: Math.cos(fa) * 290, vy: Math.sin(fa) * 290,
          dmg: rw.dmg * 0.85, crit: rw.crit, wid: rw.id, elem: def.elem, auraTier,
          sprite: 'spin', pierce: 2, life: 1.1, hitSet: new Set(), rw
        });
      }
    }
    if (state.stats.gimmicks.has('bomb_pouch') && waveState.throwShotCount % 3 === 0) {
      pushProjectile({
        x: state.player.x, y: state.player.y,
        vx: Math.cos(baseAng) * 260, vy: Math.sin(baseAng) * 260,
        dmg: rw.dmg * 1.15, crit: rw.crit, wid: 'r_bomb_pouch', elem: '화염',
        explode: 46, sprite: 'fire', pierce: 0, life: 1.2, hitSet: new Set(), rw
      });
    }
  }

  // 총잡이 4시너지: 5번째 사격마다 200% 관통 철갑탄 발사
  if (def.cls === '총잡이') {
    waveState.gunShotCount++;
    if (state.stats.synLevels['총잡이'] >= 2 && waveState.gunShotCount % 5 === 0) {
      pushProjectile({
        x: state.player.x, y: state.player.y,
        vx: Math.cos(baseAng) * 460, vy: Math.sin(baseAng) * 460,
        dmg: rw.dmg * 2.0, crit: rw.crit, wid: rw.id, auraTier: Math.max(2, auraTier),
        sprite: 'beam', pierce: 4, life: 1.3, hitSet: new Set(), rw
      });
    }
  }

  // 공학자 4시너지: 4회 발사마다 소형 유도 미사일 발사
  if (def.cls === '공학자') {
    waveState.engShotCount++;
    if (state.stats.synLevels['공학자'] >= 2 && waveState.engShotCount % 4 === 0) {
      pushProjectile({
        x: state.player.x, y: state.player.y,
        vx: Math.cos(baseAng) * 240, vy: Math.sin(baseAng) * 240,
        dmg: rw.dmg * 1.15, crit: rw.crit, wid: rw.id, elem: '화염', auraTier,
        homing: true, explode: 36, sprite: 'fire', pierce: 0, life: 1.8, hitSet: new Set(), rw
      });
    }
  }

  if (def.style === 'melee') {
    hooks.sfx.slash();
    const isBlunt = def.vfx === 'slam';
    const vfxType = isBlunt ? 'shockwave' : 'slash';
    waveState.slashes.push({
      x: state.player.x + Math.cos(baseAng) * (effRange * 0.45),
      y: state.player.y + Math.sin(baseAng) * (effRange * 0.45),
      ang: baseAng, r: effRange, elem: def.elem, auraTier,
      vfxType, life: 0.20, maxLife: 0.20
    });
    for (const e of waveState.enemies) {
      if (e.hp <= 0) continue;
      const dx = e.x - state.player.x, dy = e.y - state.player.y;
      const maxD = effRange + e.r;
      const d2 = dx * dx + dy * dy;
      if (d2 <= maxD * maxD) {
        let diff = Math.abs(Math.atan2(dy, dx) - baseAng);
        if (diff > Math.PI) diff = 2 * Math.PI - diff;
        if (diff <= 1.25 || d2 < 324) {
          damageEnemy(e, rw.dmg, rw.crit, rw.id, {
            kb: def.kb || 14, elem: def.elem, slow: def.slow,
            vamp: rw.vamp, philoAmp: rw.philoAmp, chillCritBonus: def.chillCritBonus, rw
          });
        }
      }
    }
  } else if (def.style === 'aoe') {
    hooks.sfx.slash();
    const cnt = Math.max(6, rw.projCount + 4);
    for (let i = 0; i < cnt; i++) {
      const a = (Math.PI * 2 / cnt) * i + performance.now() * 0.002;
      pushProjectile({
        x: state.player.x, y: state.player.y,
        vx: Math.cos(a) * 155, vy: Math.sin(a) * 155,
        dmg: rw.dmg, crit: rw.crit, wid: rw.id, elem: def.elem, slow: def.slow, auraTier,
        sprite: def.vfx || 'ice', pierce: (def.pierce || 0) + state.stats.pierce + rw.pierceBonus,
        philoAmp: rw.philoAmp, life: 0.65, hitSet: new Set(), rw
      });
    }
  } else if (def.style === 'chain') {
    hooks.sfx.shoot();
    let cur = target;
    const hitChain = new Set();
    const maxChains = (def.chains || 3) + (state.stats.synLevels['공학자'] || 0);
    for (let c = 0; c < maxChains && cur; c++) {
      hitChain.add(cur);
      damageEnemy(cur, rw.dmg * Math.pow(0.85, c), rw.crit, rw.id, { elem: def.elem, philoAmp: rw.philoAmp, rw });
      waveState.slashes.push({
        x: cur.x, y: cur.y, ang: 0, r: 34, elem: def.elem, auraTier,
        vfxType: def.vfx === 'orbital' ? 'orbital' : 'bolt', life: 0.16, maxLife: 0.16
      });
      let nxt = null, bestD = 125 * 125;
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
    const hasBuldak = state.stats.gimmicks.has('buldak');
    const spdMult = 1.55 * (1 + (state.stats.projSpdPct || 0));
    for (let i = 0; i < cnt; i++) {
      const offset = cnt === 1 ? 0 : ((i / (cnt - 1)) - 0.5) * spread;
      const a = baseAng + offset;
      const spd = (def.spd || 220) * spdMult;
      pushProjectile({
        x: state.player.x, y: state.player.y,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        dmg: rw.dmg * (hasBuldak ? 1.25 : 1.0), crit: rw.crit, wid: rw.id, auraTier,
        elem: hasBuldak ? '화염' : def.elem, slow: def.slow,
        homing: def.homing, explode: def.explode ? def.explode * 1.55 * (1 + (state.stats.aoePct || 0)) : 0,
        sprite: def.vfx || 'arrow',
        pierce: (def.pierce || 0) + state.stats.pierce + rw.pierceBonus,
        pierceHits: 0, isArcher: def.cls === '궁수',
        pull: !!def.pull, killGoldChance: def.killGoldChance || 0,
        philoAmp: rw.philoAmp,
        boomerang: def.style === 'boom', returnT: 0.42,
        life: def.style === 'boom' ? 1.25 : 1.55, hitSet: new Set(), rw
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
  vibrate(25);
  hooks.sfx.hurt();
  addFloatText(state.player.x, state.player.y - 10, `-${dmg}`, '#ef4444');

  // 전사 4시너지: 피격 시 25% 반격 충격파
  if (state.stats.synLevels['전사'] >= 2 && Math.random() < 0.25) {
    waveState.slashes.push({ x: state.player.x, y: state.player.y, ang: 0, r: 92, vfxType: 'shockwave', life: 0.22, maxLife: 0.22 });
    waveState.enemies.forEach(e => {
      if (e.hp > 0 && Math.hypot(e.x - state.player.x, e.y - state.player.y) <= 95) {
        damageEnemy(e, Math.round(state.player.maxHp * 0.35), 0.2, 'iron_sword', { kb: 26, skipStamp: true });
      }
    });
  }

  // 거울 방패: 받은 피해 150% 빛 광선 반사
  if (state.stats.gimmicks.has('mirror_shield')) {
    const near = findNearestEnemy(state.player.x, state.player.y, 240);
    if (near) {
      const a = Math.atan2(near.y - state.player.y, near.x - state.player.x);
      pushProjectile({
        x: state.player.x, y: state.player.y,
        vx: Math.cos(a) * 380, vy: Math.sin(a) * 380,
        dmg: Math.max(18, Math.round(dmg * 1.5 + state.stats.armor * 4)),
        crit: 0.2, wid: 'r_mirror_shield', elem: '신성', auraTier: 2,
        sprite: 'beam', pierce: 3, life: 1.0, hitSet: new Set()
      });
    }
  }

  // 대마법사의 로브: 피격 시 3원소 보호막 반격
  if (state.stats.gimmicks.has('archmage_robe')) {
    waveState.slashes.push({ x: state.player.x, y: state.player.y, ang: 0, r: 105, vfxType: 'shockwave', life: 0.24, maxLife: 0.24 });
    waveState.enemies.forEach(e => {
      if (e.hp > 0 && Math.hypot(e.x - state.player.x, e.y - state.player.y) <= 108) {
        damageEnemy(e, 32, 0.2, 'r_archmage_robe', { elem: '화염', slow: true, kb: 20, skipStamp: true });
        e.poisonT = 3.0; e.poisonStacks = Math.min(5, (e.poisonStacks || 0) + 1); e.poisonDps = Math.max(e.poisonDps, 8);
      }
    });
  }

  if (state.player.hp <= 0) {
    if (!state.player.revived && state.stats.gimmicks.has('phoenix_revive')) {
      state.player.revived = true;
      state.player.hp = Math.round(state.player.maxHp * 0.50);
      state.player.invuln = 1.6;
      hitStop = 0.08;
      shakeT = 0.35; shakeMag = 4.5;
      vibrate(65);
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
  state.rerollCost = Math.max(1, 3 - (state.stats.rerollDisc || 0));
  const nextIsBoss = (state.wave % 5 === 0);
  state.pendingMilestone = (clearedWave % 5 === 0);

  const prodRes = processWaveEndEconomyAndProducers();
  rollShop(true);
  savePrepCheckpoint();

  state.lastWaveReport = {
    clearedWave, clearGold,
    lootGold: waveState.waveGold + (prodRes.gamblerGold || 0) + (prodRes.fixedWaveGold || 0) + (prodRes.merchantInterest || 0),
    healTotal: waveState.waveHealGained + healAmt,
    kills: waveState.waveKills,
    damageTaken: waveState.damageTaken,
    topKillName, topKillVal, nextIsBoss,
    producedNames: prodRes.producedNames,
    piggyInterestTotal: prodRes.piggyInterestTotal,
    merchantInterest: prodRes.merchantInterest || 0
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
  addFloatText(sh.x, sh.y - 16, `성소 보물 +${bonusG}G!`, '#facc15', true);
  hooks.showToast(`🗿 성소 점령 성공! 보너스 골드 +${bonusG}G & 잠시 가속!`);
}

function updateBattle(dt) {
  if (hitStop > 0) { hitStop -= dt; return; }
  if (shakeT > 0) shakeT -= dt;
  if (waveState.bossBannerT > 0) waveState.bossBannerT -= dt;
  if (waveState.phase2PulseT > 0) waveState.phase2PulseT -= dt;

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
      spawnEnemy(Math.random() < 0.72 ? 'gold_goblin' : 'slime', { isGolden: true });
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
            const a = baseA + (Math.PI / 2) * k;
            pushProjectile({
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

  const hasDeathHaste = state.stats.gimmicks.has('death_sentence') || state.stats.gimmicks.has('reaper_touch');
  const lowHpMult = hasDeathHaste ? (1 + (1 - clamp(p.hp / p.maxHp, 0, 1)) * 0.65) : 1.0;

  waveState.runtimeWeapons.forEach(rw => {
    if (rw.swingT > 0) rw.swingT -= dt;
    // 피스메이커 6연발 점사 진행
    if (rw.burstLeft > 0) {
      rw.burstTimer -= dt;
      if (rw.burstTimer <= 0) {
        const isLast = rw.burstLeft === 1;
        const t = findNearestEnemy(p.x, p.y, rw.def.rng * 1.55 * (1 + state.stats.rngPct) + 50);
        const a = t ? Math.atan2(t.y - p.y, t.x - p.x) : rw.burstAng;
        const spd = (rw.def.spd || 360) * 1.55;
        hooks.sfx.shoot();
        pushProjectile({
          x: p.x, y: p.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
          dmg: rw.dmg * (isLast ? (rw.def.finalMult || 3.0) : 1.0),
          crit: isLast ? 1.0 : rw.crit,
          forceCrit: isLast && !!rw.def.finalCrit,
          hitStopDur: isLast ? 0.045 : 0,
          auraTier: isLast ? 3 : 1,
          wid: rw.id, sprite: isLast ? 'beam' : 'bullet',
          pierce: isLast ? 3 : state.stats.pierce,
          life: 1.4, hitSet: new Set(), rw
        });
        rw.burstLeft--;
        rw.burstTimer = rw.def.burstGap || 0.11;
      }
    }
    rw.cdTimer -= dt * (p.hasteT > 0 ? 1.30 : 1.0) * lowHpMult;
    if (rw.cdTimer <= 0 && rw.burstLeft <= 0) fireWeapon(rw);
  });

  // 고장난 나침반 / 블랙홀 독립 위성 탄막 업데이트
  waveState.orbs.forEach(orb => {
    orb.ang += 4.6 * dt;
    const ox = p.x + Math.cos(orb.ang) * orb.r;
    const oy = p.y + Math.sin(orb.ang) * orb.r;
    orb.x = ox; orb.y = oy;
    orb.hitCdMap.forEach((v, k) => {
      if (v - dt <= 0) orb.hitCdMap.delete(k);
      else orb.hitCdMap.set(k, v - dt);
    });
    waveState.enemies.forEach(e => {
      if (e.hp <= 0 || orb.hitCdMap.has(e)) return;
      const dx = e.x - ox, dy = e.y - oy, hr = e.r + 12;
      if (dx * dx + dy * dy <= hr * hr) {
        orb.hitCdMap.set(e, 0.35);
        damageEnemy(e, orb.dmg, state.stats.crit, orb.wid, { elem: '공허' });
      }
    });
  });

  // 용병 동료 AI 업데이트 (미니 해골 수명 12초 자연 순환 제어)
  for (let idx = waveState.allies.length - 1; idx >= 0; idx--) {
    const al = waveState.allies[idx];
    if (al.life !== undefined) {
      al.life -= dt;
      if (al.life <= 0) { waveState.allies.splice(idx, 1); continue; }
    }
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
            damageEnemy(e, al.dmg, 0.1, al.id, { kb: al.kb || 14, isAlly: true });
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
        const aCrit = state.stats.allyCrit || 0.14;
        if (al.style === 'melee') {
          hooks.sfx.slash();
          const finalD = (al.bossBonus && target.isBoss) ? al.dmg * al.bossBonus : al.dmg;
          waveState.slashes.push({ x: target.x, y: target.y, ang, r: al.rng, vfxType: al.aoeSpin ? 'shockwave' : 'slash', life: 0.16, maxLife: 0.16 });
          if (al.aoeSpin) {
            waveState.enemies.forEach(ae => {
              if (ae.hp > 0 && Math.hypot(ae.x - al.x, ae.y - al.y) <= al.rng + ae.r) {
                damageEnemy(ae, finalD, aCrit, al.id, { kb: 12, elem: al.elem, isAlly: true });
              }
            });
          } else {
            damageEnemy(target, finalD, aCrit, al.id, { kb: 10, elem: al.elem, isAlly: true });
          }
        } else {
          hooks.sfx.shoot();
          const cnt = al.cnt || 1;
          for (let k = 0; k < cnt; k++) {
            const off = cnt === 1 ? 0 : ((k / (cnt - 1)) - 0.5) * 0.28;
            const a = ang + off;
            pushProjectile({
              x: al.x, y: al.y, vx: Math.cos(a) * 290, vy: Math.sin(a) * 290,
              dmg: al.dmg, crit: aCrit, wid: al.id, elem: al.elem,
              homing: al.homing, explode: al.explode || 0, necro: al.necro, isAlly: true,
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
  }

  // 적 AI & 상태이상(화염·독·출혈·빙결) 업데이트
  const hasBlackhole = state.stats.gimmicks.has('blackhole');
  let bossRef = null;

  for (let i = waveState.enemies.length - 1; i >= 0; i--) {
    const e = waveState.enemies[i];
    if (e.hp <= 0) { waveState.enemies.splice(i, 1); continue; }
    if (e.isBoss) bossRef = e;
    e.animT += dt * 6;
    if (e.hitFlash > 0) e.hitFlash -= dt;
    if (e.chillT > 0) {
      e.chillT -= dt;
      if (e.chillT <= 0) e.deepChill = false;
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

  // 적 AI & 상태이상(화염·독·출혈·빙결) 업데이트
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
      e.burnT -= dt;
      e.hp -= e.burnDps * dt;
      recordDamage(e.burnWid, e.burnDps * dt, e.hp <= 0);
      if (e.hp <= 0) { onEnemyKilled(e); waveState.enemies.splice(i, 1); continue; }
    }
    if (e.poisonT > 0) {
      e.poisonT -= dt;
      const pTick = e.poisonDps * Math.max(1, e.poisonStacks || 1) * dt;
      e.hp -= pTick;
      recordDamage(e.poisonWid, pTick, e.hp <= 0);
      if (e.hp <= 0) { onEnemyKilled(e); waveState.enemies.splice(i, 1); continue; }
      if (e.poisonT <= 0) e.poisonStacks = 0;
    }
    if (e.bleedT > 0) {
      e.bleedT -= dt;
      const movedDist = Math.hypot(e.x - (e.prevX ?? e.x), e.y - (e.prevY ?? e.y));
      const bTick = (e.bleedDps * dt) + (movedDist * 0.35);
      e.hp -= bTick;
      recordDamage(e.bleedWid, bTick, e.hp <= 0);
      if (e.hp <= 0) { onEnemyKilled(e); waveState.enemies.splice(i, 1); continue; }
    }
    e.prevX = e.x;
    e.prevY = e.y;

    const ang = Math.atan2(p.y - e.y, p.x - e.x);
    const dist = Math.hypot(p.x - e.x, p.y - e.y);
    const spdMult = e.chillT > 0 ? (e.deepChill ? 0.40 : 0.58) : 1.0;

    if (hasBlackhole && !e.isBoss && dist > 38 && dist < 175) {
      e.x = clamp(e.x + Math.cos(ang) * 48 * dt, ARENA_L + e.r, ARENA_R - e.r);
      e.y = clamp(e.y + Math.sin(ang) * 48 * dt, ARENA_T + e.r, ARENA_B - e.r);
    }

    if (e.isBoss) {
      if (!e.phase2 && e.hp <= e.maxHp * 0.5) {
        e.phase2 = true;
        e.spd *= 1.25;
        e.bossPatternT = 0.8;
        waveState.phase2PulseT = 1.4;
        shakeT = 0.25; shakeMag = 3.5;
        vibrate(50);
        hooks.sfx.boss();
        hooks.showToast('🔥 보스 2페이즈 각성! 패턴이 빨라지고 증원이 출현합니다!', 2200);
        const p2Pool = e.typeKey === 'boss_slime' ? ['slime', 'bat', 'goblin']
          : e.typeKey === 'boss_anubis' ? ['scorpion', 'mummy', 'goblin_archer']
          : e.typeKey === 'boss_ifrit' ? ['fire_bat', 'lava_golem', 'skeleton_lich']
          : ['abyss_eye', 'dark_knight', 'skeleton_lich'];
        for (let m = 0; m < 3 && waveState.enemies.length < 30; m++) {
          spawnEnemy(p2Pool[m % p2Pool.length]);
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
        pushProjectile({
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

  // 투사체 업데이트
  for (let i = waveState.projectiles.length - 1; i >= 0; i--) {
    const pr = waveState.projectiles[i];
    pr.life -= dt;
    if (pr.life <= 0) { waveState.projectiles.splice(i, 1); continue; }

    if (pr.homing && !pr.enemyProj) {
      const hm = findNearestEnemy(pr.x, pr.y, 165);
      if (hm) {
        const spd = Math.hypot(pr.vx, pr.vy);
        const ta = Math.atan2(hm.y - pr.y, hm.x - pr.x);
        pr.vx = Math.cos(ta) * spd;
        pr.vy = Math.sin(ta) * spd;
      }
    }

    if (pr.boomerang && !pr.enemyProj) {
      pr.returnT -= dt;
      if (pr.returnT <= 0) {
        const spd = Math.hypot(pr.vx, pr.vy);
        const ra = Math.atan2(p.y - pr.y, p.x - pr.x);
        pr.vx = Math.cos(ra) * spd;
        pr.vy = Math.sin(ra) * spd;
      }
    }

    if (pr.pull && !pr.enemyProj) {
      waveState.enemies.forEach(pe => {
        if (pe.hp > 0 && !pe.isBoss) {
          const pd = Math.hypot(pr.x - pe.x, pr.y - pe.y);
          if (pd > 6 && pd < 62) {
            const pa = Math.atan2(pr.y - pe.y, pr.x - pe.x);
            pe.x = clamp(pe.x + Math.cos(pa) * 90 * dt, ARENA_L + pe.r, ARENA_R - pe.r);
            pe.y = clamp(pe.y + Math.sin(pa) * 90 * dt, ARENA_T + pe.r, ARENA_B - pe.r);
          }
        }
      });
    }

    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    if (pr.x < ARENA_L - 18 || pr.x > ARENA_R + 18 || pr.y < ARENA_T - 18 || pr.y > ARENA_B + 18) {
      if (!pr.boomerang) { waveState.projectiles.splice(i, 1); continue; }
    }

    if (pr.enemyProj) {
      const dx = p.x - pr.x, dy = p.y - pr.y;
      if (dx * dx + dy * dy < 121) {
        hurtPlayer(pr.dmg);
        waveState.projectiles.splice(i, 1);
      }
      continue;
    }

    for (const e of waveState.enemies) {
      if (e.hp <= 0 || pr.hitSet.has(e)) continue;
      const dx = e.x - pr.x, dy = e.y - pr.y, hr = e.r + 8;
      if (dx * dx + dy * dy <= hr * hr) {
        pr.hitSet.add(e);
        // 궁수 4시너지: 관통할 때마다 피해량 +20% 누적
        const pierceMult = (pr.isArcher && state.stats.synLevels['궁수'] >= 2) ? (1 + (pr.pierceHits || 0) * 0.20) : 1.0;
        pr.pierceHits = (pr.pierceHits || 0) + 1;
        damageEnemy(e, pr.dmg * pierceMult, pr.crit, pr.wid, {
          kb: 3, elem: pr.elem, slow: pr.slow, necro: pr.necro,
          isAlly: !!pr.isAlly, forceCrit: !!pr.forceCrit, hitStopDur: pr.hitStopDur || 0,
          killGoldChance: pr.killGoldChance || 0, philoAmp: !!pr.philoAmp, rw: pr.rw
        });
        if (pr.explode) {
          waveState.slashes.push({ x: pr.x, y: pr.y, ang: 0, r: pr.explode, auraTier: pr.auraTier || 0, vfxType: 'shockwave', life: 0.18, maxLife: 0.18 });
          const ex2 = pr.explode * pr.explode;
          for (const ae of waveState.enemies) {
            if (ae !== e && ae.hp > 0) {
              const adx = ae.x - pr.x, ady = ae.y - pr.y;
              if (adx * adx + ady * ady <= ex2) {
                damageEnemy(ae, pr.dmg * 0.55, 0, pr.wid, { elem: pr.elem, isAlly: !!pr.isAlly, skipStamp: true });
              }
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
    { t1: '#4d7c3f', t2: '#426b36', bevel: '#315227', accent: '#65a34e', border: '#27401f' },
    { t1: '#c4a46c', t2: '#b5945c', bevel: '#8c7042', accent: '#d9bc86', border: '#6e542e' },
    { t1: '#59332e', t2: '#4a2925', bevel: '#331a18', accent: '#ea580c', border: '#291210' },
    { t1: '#372c4d', t2: '#2d2340', bevel: '#1e162e', accent: '#7c3aed', border: '#171024' }
  ];
  const pal = palettes[biomeIdx] || palettes[0];
  const customTile = SpriteEngine.getCustomOnly(BIOME_TILES[biomeIdx] || BIOME_TILES[0]);

  g.fillStyle = bm.wallLo;
  g.fillRect(0, 0, INT_W, INT_H);

  g.fillStyle = pal.border;
  g.fillRect(ARENA_L - 4, ARENA_T - 4, (ARENA_R - ARENA_L) + 8, (ARENA_B - ARENA_T) + 10);

  g.save();
  g.beginPath();
  g.rect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);
  g.clip();

  if (customTile) {
    // 커스텀 바이옴 바닥 타일 64x64 격자 타일링
    const TILE = 64;
    const cols = Math.ceil((ARENA_R - ARENA_L) / TILE);
    const rows = Math.ceil((ARENA_B - ARENA_T) / TILE);
    const isHiRes = customTile.width > 64 || customTile.height > 64;
    g.imageSmoothingEnabled = isHiRes;
    if (isHiRes) g.imageSmoothingQuality = 'high';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        g.drawImage(customTile, ARENA_L + c * TILE, ARENA_T + r * TILE, TILE, TILE);
      }
    }
    g.imageSmoothingEnabled = false;
  } else {
    const TILE = 32;
    const cols = Math.ceil((ARENA_R - ARENA_L) / TILE);
    const rows = Math.ceil((ARENA_B - ARENA_T) / TILE);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tx = ARENA_L + c * TILE;
        const ty = ARENA_T + r * TILE;
        const isAlt = (r + c) % 2 === 1;
        g.fillStyle = isAlt ? pal.t2 : pal.t1;
        g.fillRect(tx, ty, TILE, TILE);

        g.fillStyle = pal.bevel;
        g.fillRect(tx, ty + TILE - 2, TILE, 2);
        g.fillStyle = 'rgba(0,0,0,0.08)';
        g.fillRect(tx + TILE - 1, ty, 1, TILE);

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
  }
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
    if (!pr.isFloor) {
      g.fillStyle = 'rgba(0, 0, 0, 0.24)';
      g.beginPath();
      g.ellipse(pr.x, pr.y + pr.size * 0.36, pr.size * 0.34, pr.size * 0.12, 0, 0, Math.PI * 2);
      g.fill();
    }
    drawAspectSprite(g, spr, pr.x, pr.y, pr.size, pr.flip || 1, 1);
  });
}

function renderBattle() {
  if (!bCtx) return;
  const g = bCtx;
  const bm = waveState.biome || BIOMES[0];
  g.save();
  if (shakeT > 0) g.translate((Math.random() - 0.5) * shakeMag * 2, (Math.random() - 0.5) * shakeMag * 2);

  renderBoardFloor(g, bm, waveState.biomeIdx || 0);
  // 내부 바닥 장식 프롭(무충돌) 먼저 렌더링
  renderBiomeProps(g, true);
  // 외곽 테두리 프롭 렌더링
  renderBiomeProps(g, false);

  if (waveState.feverMode) {
    g.fillStyle = 'rgba(250, 204, 21, 0.10)';
    g.fillRect(ARENA_L, ARENA_T, ARENA_R - ARENA_L, ARENA_B - ARENA_T);
  }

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
    drawAspectSprite(g, shSpr, sh.x, sh.y, 28);
    g.restore();
  }

  waveState.drops.forEach(dr => {
    const key = dr.kind === 'coin' ? 'drop_coin' : dr.kind === 'meat' ? 'drop_meat' : 'drop_chest';
    const spr = SpriteEngine.getCharSprite(key);
    drawAspectSprite(g, spr, dr.x, dr.y, 18);
  });

  waveState.slashes.forEach(sl => {
    const progress = 1 - (sl.life / sl.maxLife);
    const alpha = clamp(sl.life / sl.maxLife, 0, 1);

    g.save();
    g.globalAlpha = alpha * 0.92;
    g.translate(Math.round(sl.x), Math.round(sl.y));

    if (sl.vfxType === 'stamp') {
      // 결재완료 · 칙령 붉은 도장 파동 이펙트
      const r = Math.round(sl.r * (0.75 + progress * 0.4));
      g.strokeStyle = '#ef4444';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = 'rgba(225, 29, 72, 0.25)';
      g.fill();
      g.font = 'bold 12px monospace';
      g.textAlign = 'center';
      g.fillStyle = '#fecdd3';
      g.fillText('決裁', 0, 4);
    } else {
      const vfxImg = VFX_SPRITES[sl.vfxType] || VFX_SPRITES.slash;
      if (sl.auraTier >= 2) {
        g.shadowColor = sl.auraTier >= 3 ? '#f43f5e' : '#facc15';
        g.shadowBlur = sl.auraTier >= 3 ? 12 : 7;
      }
      if (sl.vfxType === 'shockwave') {
        const sz = Math.round(sl.r * (0.75 + progress * 1.15));
        g.drawImage(vfxImg, -Math.round(sz / 2), -Math.round(sz / 2), sz, sz);
      } else {
        g.rotate(sl.ang + (progress - 0.5) * 0.7);
        const sz = Math.round(sl.r * (0.95 + progress * 0.45));
        g.drawImage(vfxImg, -Math.round(sz / 2), -Math.round(sz / 2), sz, sz);
      }
    }
    g.restore();
  });

  waveState.enemies.forEach(e => {
    let frameKey;
    if (e.isElite && e.et.eliteFrame) {
      frameKey = e.et.eliteFrame;
    } else if (e.typeKey === 'bat') {
      frameKey = (Math.floor(e.animT * 1.35) % 2 === 0) ? 'bat_open' : 'bat_closed';
    } else {
      frameKey = e.skinKey || e.et.frames[0];
    }
    let spr = SpriteEngine.getCharSprite(frameKey);
    if (e.hitFlash > 0) spr = SpriteEngine.getWhiteSilhouette(spr);
    else spr = getSafeCutoutSprite(spr);
    const sz = e.isBoss ? 52 : (e.isElite ? 34 : 26);

    g.fillStyle = 'rgba(0, 0, 0, 0.32)';
    g.beginPath();
    g.ellipse(e.x, e.y + sz * 0.40, sz * 0.36, sz * 0.14, 0, 0, Math.PI * 2);
    g.fill();

    // 엘리트 빨간 원 제거 (황금 고블린 금색 원과 보스 2페이즈 각성 오라만 유지)
    if (e.isGolden || (e.isBoss && e.phase2)) {
      g.save();
      g.beginPath();
      g.arc(e.x, e.y, sz * 0.56, 0, Math.PI * 2);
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
        drawAspectSprite(g, spr, e.x - Math.cos(e.chargeAng) * t * 14, e.y - Math.sin(e.chargeAng) * t * 14, sz);
        g.restore();
      }
    }

    const sq = Math.sin(e.animT) * 0.06;
    const bob = Math.abs(Math.sin(e.animT)) * 2.2;
    const jx = (e.typeKey === 'boar' && e.chargeState === 'windup') ? (Math.sin(performance.now() * 0.08) * 2.2) : 0;
    const jy = (e.typeKey === 'boar' && e.chargeState === 'windup') ? (Math.cos(performance.now() * 0.09) * 1.5) : 0;
    const lockHeight = e.typeKey === 'bat' || e.typeKey === 'fire_bat';
    drawAspectSprite(g, spr, e.x + jx, e.y + jy - bob, sz, 1 + sq, 1 - sq, lockHeight);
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
    const sz = al.allyType === 'mini_skel' ? 20 : 26;
    g.save();
    g.fillStyle = 'rgba(0, 0, 0, 0.30)';
    g.beginPath();
    g.ellipse(al.x, al.y + sz * 0.38, sz * 0.34, sz * 0.13, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(al.x, al.y + sz * 0.34, sz * 0.42, 0, Math.PI * 2);
    g.strokeStyle = al.col || '#38bdf8';
    g.lineWidth = 2;
    g.stroke();
    drawAspectSprite(g, spr, al.x, al.y + bob, sz);
    g.restore();
  });

  const p = state.player;
  // 블랙홀 보유 시 중력 끌어당김 파동 링 연출
  if (state.stats.gimmicks && state.stats.gimmicks.has('blackhole')) {
    const bhPhase = 1 - ((performance.now() * 0.0012) % 1);
    g.save();
    g.beginPath();
    g.arc(p.x, p.y, 40 + bhPhase * 130, 0, Math.PI * 2);
    g.strokeStyle = `rgba(168, 85, 247, ${0.15 + (1 - bhPhase) * 0.28})`;
    g.lineWidth = 2;
    g.setLineDash([6, 6]);
    g.stroke();
    g.restore();
  }

  if (!(p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0)) {
    const ch = CHARACTERS.find(c => c.id === state.selectedCharId) || CHARACTERS[0];
    const spr = getSafeCutoutSprite(SpriteEngine.getCharSprite(ch.spriteKey));
    const bob = p.moving ? Math.sin(p.walkT) * 2 : 0;
    g.fillStyle = 'rgba(0, 0, 0, 0.35)';
    g.beginPath();
    g.ellipse(p.x, p.y + 12, 10, 4, 0, 0, Math.PI * 2);
    g.fill();
    drawAspectSprite(g, spr, p.x, p.y + bob, 28, p.facing < 0 ? -1 : 1, 1);
  }

  waveState.runtimeWeapons.slice(0, 6).forEach((rw, idx) => {
    const a = (Math.PI * 2 / Math.max(1, Math.min(6, waveState.runtimeWeapons.length))) * idx;
    const wx = p.x + Math.cos(a) * 24;
    const wy = p.y + Math.sin(a) * 24;
    const rawW = SpriteEngine.getItemSprite(rw.id);
    const wSpr = getCombatOutlinedSprite(rawW);

    const cells = getRotatedCells(rw.def?.shape || '1x1', 0);
    const maxCells = Math.max(
      Math.max(...cells.map(c => c[0])) + 1,
      Math.max(...cells.map(c => c[1])) + 1
    );
    const longSide = maxCells >= 3 ? 28 : (maxCells === 2 ? 22 : 16);
    const sw = wSpr.width || 16;
    const sh = wSpr.height || 16;
    const aspect = sw / Math.max(1, sh);
    const dw = aspect >= 1 ? longSide : Math.max(10, Math.round(longSide * aspect));
    const dh = aspect >= 1 ? Math.max(10, Math.round(longSide / aspect)) : longSide;
    const isHiRes = !!wSpr._isCustom && (sw > 48 || sh > 48);

    g.save();
    g.translate(Math.round(wx), Math.round(wy));
    if (rw.swingT > 0) g.rotate(rw.swingAngle + Math.PI / 4);
    g.imageSmoothingEnabled = isHiRes;
    if (isHiRes) g.imageSmoothingQuality = 'high';
  // 투사체 렌더링 (신화/명작 등급 오라 트레일 지원)
  waveState.projectiles.forEach(pr => {
    const spr = VFX_SPRITES[pr.sprite] || VFX_SPRITES.arrow;
    const sz = pr.enemyProj ? 14 : (pr.sprite === 'beam' ? 22 : (pr.auraTier >= 3 ? 19 : 16));
    g.save();
    g.translate(Math.round(pr.x), Math.round(pr.y));
    if (!pr.enemyProj && pr.auraTier >= 2) {
      g.shadowColor = pr.auraTier >= 3 ? '#f43f5e' : '#facc15';
      g.shadowBlur = pr.auraTier >= 3 ? 10 : 6;
    }
    if (pr.sprite === 'spin' || pr.boomerang) g.rotate(performance.now() * 0.015);
    else g.rotate(Math.atan2(pr.vy, pr.vx));
    g.drawImage(spr, -Math.round(sz / 2), -Math.round(sz / 2), sz, sz);
    g.restore();
  });

  // 고장난 나침반 / 블랙홀 독립 위성 렌더링
  waveState.orbs.forEach(orb => {
    if (orb.x === undefined) return;
    const spr = VFX_SPRITES.orbital || VFX_SPRITES.void;
    g.save();
    g.translate(Math.round(orb.x), Math.round(orb.y));
    g.rotate(performance.now() * 0.01);
    g.drawImage(spr, -9, -9, 18, 18);
    g.restore();
  });

  // 데미지 & 보상 플로팅 텍스트 렌더링
  waveState.floats.forEach(fl => {
    const alpha = clamp(fl.life / Math.max(0.01, fl.maxLife), 0, 1);
    g.save();
    g.globalAlpha = alpha;
    g.font = fl.isBig ? 'bold 12px monospace' : 'bold 10px monospace';
    g.textAlign = 'center';
    g.fillStyle = '#120d0b';
    g.fillText(fl.text, Math.round(fl.x) + 1, Math.round(fl.y) + 1);
    g.fillStyle = fl.color || '#ffffff';
    g.fillText(fl.text, Math.round(fl.x), Math.round(fl.y));
    g.restore();
  });

  if (joy.active) {
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 2;
    g.beginPath(); g.arc(joy.sx, joy.sy, 28, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath(); g.arc(joy.cx, joy.cy, 11, 0, Math.PI * 2); g.fill();
  }

  // 보스 2페이즈 각성 화면 붉은 펄스
  if (waveState.phase2PulseT > 0) {
    const pulseA = clamp(waveState.phase2PulseT / 1.4, 0, 1) * 0.35;
    g.strokeStyle = `rgba(225, 29, 72, ${pulseA})`;
    g.lineWidth = 14;
    g.strokeRect(7, 7, INT_W - 14, INT_H - 14);
  }

  // 보스 출현 중앙 경고 네임플레이트 (1.6초)
  if (waveState.bossBannerT > 0) {
    const ba = clamp(waveState.bossBannerT < 0.35 ? waveState.bossBannerT / 0.35 : 1, 0, 1);
    g.save();
    g.globalAlpha = ba;
    g.fillStyle = 'rgba(24, 12, 14, 0.84)';
    g.fillRect(0, INT_H / 2 - 30, INT_W, 60);
    g.fillStyle = '#e11d48';
    g.fillRect(0, INT_H / 2 - 30, INT_W, 3);
    g.fillRect(0, INT_H / 2 + 27, INT_W, 3);
    g.textAlign = 'center';
    g.font = 'bold 11px monospace';
    g.fillStyle = '#fda4af';
    g.fillText('⚠ WARNING · BOSS APPEARANCE ⚠', INT_W / 2, INT_H / 2 - 8);
    g.font = 'bold 20px monospace';
    g.fillStyle = '#fde047';
    g.fillText(`👹 ${waveState.bossBannerName}`, INT_W / 2, INT_H / 2 + 16);
    g.restore();
  }

  g.restore();
}

function battleLoop(ts) {
  if (state.phase !== 'BATTLE' || state.paused) {
    battleRaf = null;
    return;
  }
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  updateBattle(dt);
  renderBattle();
  battleRaf = requestAnimationFrame(battleLoop);
}