// ============================================================================
// js/data.js - 전체 게임 데이터 (무기, 석판, 생산유물, 동료전직, 진화 레시피)
// ============================================================================

export const GRID_N = 6;
export const MAX_WAVES = 20;
export const START_GOLD = 10;
export const START_POP = 8;
export const TEMP_SLOTS = 6;
export const MAX_MYTHICS_PER_RUN = 2;
export const CD_SCALE = 1.4;
export const SAVE_KEY = 'pocket_survivor_save_v1';

// 라운드당 1회 구매 가능한 인구수 증설 비용
export function calcPopUpgradeCost(wave) {
  return 16 + wave * 4;
}

// 자유 배치 보드에서 아이템 형태별 실제 실루엣 픽셀 크기
export const FREE_SHAPE_DIMS = {
  '1x1': { w: 40, h: 40 },
  '1x2': { w: 34, h: 64 },
  '1x3': { w: 32, h: 86 },
  '1x4': { w: 30, h: 104 },
  'L':   { w: 62, h: 66 },
  '2x2': { w: 60, h: 60 },
  '2x3': { w: 56, h: 82 }
};

export function getFreeItemDims(shapeKey, rot = 0) {
  const base = FREE_SHAPE_DIMS[shapeKey] || FREE_SHAPE_DIMS['1x1'];
  return (((rot % 4) + 4) % 4) % 2 === 1 ? { w: base.h, h: base.w } : { w: base.w, h: base.h };
}

export function calcItemPopCost(shapeKey, tier) {
  if (shapeKey === '1x1') return tier === 'legendary' ? 2 : 1;
  if (shapeKey === '1x2') return (tier === 'common' || tier === 'rare') ? 1 : 2;
  if (shapeKey === '2x3') return 3;
  return tier === 'mythic' ? 3 : 2;
}

export const SHAPES = {
  '1x1': [[0, 0]],
  '1x2': [[0, 0], [0, 1]],
  '1x3': [[0, 0], [0, 1], [0, 2]],
  '1x4': [[0, 0], [0, 1], [0, 2], [0, 3]],
  'L':   [[0, 0], [0, 1], [1, 1]],
  '2x2': [[0, 0], [1, 0], [0, 1], [1, 1]],
  '2x3': [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]]
};

export function getRotatedCells(shapeKey, rot = 0) {
  const base = SHAPES[shapeKey] || SHAPES['1x1'];
  const r = ((rot % 4) + 4) % 4;
  let cells = base.map(([x, y]) => [x, y]);
  for (let i = 0; i < r; i++) {
    cells = cells.map(([x, y]) => [-y, x]);
  }
  const minX = Math.min(...cells.map(c => c[0]));
  const minY = Math.min(...cells.map(c => c[1]));
  return cells.map(([x, y]) => [x - minX, y - minY]);
}

export const TIERS = {
  common:    { name:'일반',   cls:'tier-common',    badge:'bg-stone-600 text-white',  wCost:3,  rCost:3 },
  rare:      { name:'희귀',   cls:'tier-rare',      badge:'bg-blue-600 text-white',   wCost:5,  rCost:5 },
  unique:    { name:'유니크', cls:'tier-unique',    badge:'bg-purple-700 text-white', wCost:8,  rCost:7 },
  legendary: { name:'전설',   cls:'tier-legendary', badge:'bg-amber-600 text-white',  wCost:13, rCost:11 },
  mythic:    { name:'신화',   cls:'tier-mythic',    badge:'bg-rose-600 text-white',   wCost:20, rCost:18 }
};

export const SYNERGIES = {
  '전사':   { icon:'🛡️', bonus:['최대체력 +25 · 방어 +2 · 공 +12%', '최대체력 +60 · 방어 +5 · 공 +30%'] },
  '광전사': { icon:'🪓', bonus:['공 +15% · 공속 +12% · 흡혈 +5%', '공 +40% · 공속 +30% · 흡혈 +12%'] },
  '궁수':   { icon:'🏹', bonus:['사거리 +15% · 관통 +1 · 치명 +8%', '사거리 +30% · 관통 +2 · 치명 +18%'] },
  '총잡이': { icon:'🔫', bonus:['공속 +15% · 투사체 +1', '공속 +30% · 투사체 +1 · 공 +15%'] },
  '마법사': { icon:'🪄', bonus:['범위 +18% · 공속 +12% · 속성공 +15%', '범위 +35% · 공속 +25% · 속성공 +35%'] },
  '암살자': { icon:'🗡️', bonus:['치명 +15% · 이속 +10%', '치명 +30% · 치명피해 +50% · 이속 +20%'] },
  '공학자': { icon:'⚙️', bonus:['공속 +15% · 공 +10% · 연쇄 +1', '공속 +30% · 공 +30% · 연쇄 +2'] },
  '화염':   { icon:'🔥', bonus:['타격 시 화상(초당 8 피해)', '강력 화상(초당 18 피해)'] },
  '빙결':   { icon:'❄️', bonus:['타격 시 적 이동속도 42% 둔화', '광역 빙결 유지 및 추가 둔화'] },
  '독출혈': { icon:'☠️', bonus:['타격 시 3초 독/출혈 지속 피해', '독/출혈 지속 피해 2배 증폭'] },
  '신성':   { icon:'✨', bonus:['웨이브 회복 +12 · 공 +10%', '웨이브 회복 +12 · 공 +25% · 흡혈 +4%'] },
  '공허':   { icon:'🌌', bonus:['모든 피해량 +12%', '모든 피해량 +28%'] },
  '번개':   { icon:'⚡', bonus:['연쇄 감전 피해 강화', '고압 연쇄 번개 증폭'] }
};

export const BIOMES = [
  { name:'초원 투기장', g1:'#354d2b', wall:'#5c4a38', wallLo:'#24331d' },
  { name:'사막 유적',   g1:'#6e5a3b', wall:'#8c7350', wallLo:'#473824' },
  { name:'화산 분지',   g1:'#4d2926', wall:'#7a3d36', wallLo:'#2e1614' },
  { name:'심연 성채',   g1:'#2b243d', wall:'#4c3d69', wallLo:'#191424' }
];

export const CHARACTERS = [
  {
    id:'adventurer', name:'모험가', sub:'밸런스 · 골드 +15%',
    desc:'철검과 연마석으로 시작합니다. 모든 빌드에 유연하게 적응합니다.',
    spriteKey:'adventurer_idle', hp:105, spd:106, armor:1, critBonus:0.05,
    goldMult:1.15, meleeMult:1.0, rangeMult:1.0,
    startItems:['iron_sword', 'r_whetstone']
  },
  {
    id:'knight', name:'기사', sub:'근접 특화 · 방어 +3',
    desc:'높은 체력과 방어력으로 버티며 근접 무기 위력이 +15% 강합니다.',
    spriteKey:'knight', hp:130, spd:98, armor:3, critBonus:0.0,
    goldMult:1.0, meleeMult:1.15, rangeMult:0.95,
    startItems:['w_hand_axe', 'r_wood_shield']
  },
  {
    id:'ranger', name:'레인저', sub:'원거리 · 치명타 +10%',
    desc:'빠른 이동속도와 치명타로 원거리 무기 위력이 +15% 강합니다.',
    spriteKey:'ranger', hp:92, spd:116, armor:0, critBonus:0.10,
    goldMult:1.0, meleeMult:0.95, rangeMult:1.15,
    startItems:['w_wood_bow', 'r_quiver']
  }
];

const WEAPON_SHAPES = {
  iron_sword:'1x3', w_hand_axe:'1x2', w_wood_bow:'1x2', w_apprentice_staff:'1x2', w_boomerang:'1x2',
  w_wood_club:'1x2', w_pebble:'1x1', w_slingshot:'1x2', w_flint_pistol:'1x2', w_shuriken:'1x1', w_cat_bell:'1x2',
  w_battle_axe:'1x3', w_fire_staff:'1x3', w_ice_staff:'1x3', w_scimitar:'L', w_twin_daggers:'L',
  w_viper_dagger:'1x2', w_steel_spear:'1x3', w_crossbow:'2x2', w_blunderbuss:'L', w_vine_staff:'1x3',
  w_lightning_ring:'1x1', w_flame_club:'1x2',
  greatbow:'1x3', w_katana:'1x3', w_frost_sword:'1x3', w_flame_gsword:'1x3', w_morningstar:'1x2',
  w_earth_hammer:'2x2', w_chakram:'L', w_pump_shotgun:'1x3', w_bronze_cannon:'2x2', w_ruby_staff:'1x3',
  w_skull_staff:'1x3', w_open_grimoire:'2x2', w_storm_fan:'2x2', w_clock_turret:'2x2',
  w_excalibur:'1x3', w_abyss_blade:'1x3', w_thunder_halberd:'1x3', w_sky_longbow:'1x3',
  w_judge_gatling:'2x3', w_hwacha:'2x3', w_astral_scepter:'1x3',
  w_dragon_gsword:'2x3', w_void_scythe:'L', w_sun_lance:'1x3', w_phoenix_bow:'2x3', w_plasma_railgun:'2x3'
};

// [id, name, tier, cls, elem, style, dmg, cd, rng, vfx, col, opts, desc]
const WEAPON_TUPLES = [
  // 일반 (11종)
  ['iron_sword',         '철검',               'common', '전사',   null,     'melee', 18, 0.78, 52,  'slash',  '#cbd5e1', { kb:14 }, '균형 잡힌 전사의 기본 장검'],
  ['w_hand_axe',         '손도끼',             'common', '광전사', null,     'melee', 21, 0.88, 46,  'slash',  '#d97706', { kb:16 }, '묵직하게 내려찍는 초반 도끼'],
  ['w_wood_bow',         '나무 활',            'common', '궁수',   null,     'proj',  13, 0.72, 165, 'arrow',  '#a16207', { spd:230 }, '가볍고 빠른 기본 장궁'],
  ['w_apprentice_staff', '견습 마법사 지팡이', 'common', '마법사', null,     'proj',  14, 0.80, 155, 'arcane', '#a855f7', { spd:195, homing:true }, '적을 추적하는 마력탄 발사'],
  ['w_boomerang',        '부메랑',             'common', '궁수',   null,     'boom',  12, 0.85, 145, 'spin',   '#f59e0b', { spd:210, pierce:2 }, '관통 후 돌아오는 투척 무기'],
  ['w_wood_club',        '나무 몽둥이',        'common', '광전사', null,     'melee', 22, 0.96, 48,  'slam',   '#92400e', { kb:24 }, '적을 강하게 밀쳐내는 몽둥이'],
  ['w_pebble',           '조약돌',             'common', '공학자', null,     'proj',  9,  0.55, 130, 'stone',  '#94a3b8', { spd:220 }, '1×1 소형 투척 돌멩이'],
  ['w_slingshot',        '새총',               'common', '궁수',   null,     'proj',  11, 0.60, 150, 'stone',  '#b45309', { spd:240, cnt:2, spread:0.18 }, '빠르게 돌을 2발 쏘는 새총'],
  ['w_flint_pistol',     '부싯돌 권총',        'common', '총잡이', null,     'proj',  16, 0.82, 155, 'bullet', '#fde047', { spd:280 }, '빠른 탄속의 초반 권총'],
  ['w_shuriken',         '표창',               'common', '암살자', null,     'proj',  10, 0.50, 145, 'spin',   '#e2e8f0', { spd:260, crit:0.12 }, '높은 치명타의 1×1 암기'],
  ['w_cat_bell',         '고양이 방울',        'common', '마법사', '신성',   'aoe',   10, 0.92, 120, 'arcane', '#facc15', {}, '주변에 신성 음파를 퍼뜨림'],

  // 희귀 (12종)
  ['w_battle_axe',       '배틀 액스',          'rare',   '광전사', '독출혈', 'melee', 32, 0.92, 58,  'slash',  '#dc2626', { kb:20 }, '출혈을 일으키는 양날 도끼'],
  ['w_fire_staff',       '화염 지팡이',        'rare',   '마법사', '화염',   'proj',  24, 0.90, 165, 'fire',   '#ea580c', { spd:195, explode:34 }, '착탄 시 화염 폭발을 일으킴'],
  ['w_ice_staff',        '얼음 지팡이',        'rare',   '마법사', '빙결',   'aoe',   18, 0.95, 140, 'ice',    '#38bdf8', { slow:true }, '사방으로 냉기 파편 발사'],
  ['w_scimitar',         '시미터',             'rare',   '암살자', null,     'melee', 24, 0.62, 54,  'slash',  '#e2e8f0', { crit:0.15 }, '빠르게 베어내는 L자 곡도'],
  ['w_twin_daggers',     '쌍단검',             'rare',   '암살자', null,     'melee', 19, 0.48, 44,  'slash',  '#cbd5e1', { crit:0.20 }, '초고속 연타 L자 쌍수 단검'],
  ['w_viper_dagger',     '독사의 단검',        'rare',   '암살자', '독출혈', 'proj',  17, 0.60, 150, 'poison', '#16a34a', { spd:250, crit:0.12 }, '맹독 단검을 투척해 중독'],
  ['w_steel_spear',      '강철 창',            'rare',   '전사',   null,     'melee', 28, 0.80, 72,  'slash',  '#94a3b8', { kb:18 }, '긴 사거리로 적을 찌르는 장창'],
  ['w_crossbow',         '석궁',               'rare',   '궁수',   null,     'proj',  26, 0.85, 185, 'arrow',  '#78350f', { spd:290, pierce:2 }, '강력한 관통 볼트를 발사'],
  ['w_blunderbuss',      '나팔총',             'rare',   '총잡이', null,     'proj',  15, 0.98, 130, 'bullet', '#f59e0b', { spd:240, cnt:4, spread:0.48 }, '부채꼴 산탄 4발 발사'],
  ['w_vine_staff',       '덩굴 지팡이',        'rare',   '마법사', '독출혈', 'proj',  20, 0.78, 160, 'poison', '#22c55e', { spd:205, homing:true }, '독성 덩굴탄이 적을 추적'],
  ['w_lightning_ring',   '번개 반지',          'rare',   '공학자', '번개',   'chain', 18, 0.76, 155, 'bolt',   '#facc15', { chains:3 }, '1×1 연쇄 번개를 방출하는 반지'],
  ['w_flame_club',       '화염 몽둥이',        'rare',   '광전사', '화염',   'melee', 30, 0.92, 54,  'slam',   '#ea580c', { kb:26 }, '불꽃 충격파로 적을 태우며 넉백'],

  // 유니크 (14종)
  ['greatbow',           '대궁',               'unique', '궁수',   null,     'proj',  44, 0.95, 210, 'arrow',  '#f59e0b', { spd:320, pierce:3 }, '적을 꿰뚫는 거대 장궁'],
  ['w_katana',           '카타나',             'unique', '암살자', '독출혈', 'melee', 38, 0.58, 66,  'slash',  '#f8fafc', { crit:0.25 }, '치명적인 발도술 명검'],
  ['w_frost_sword',      '서리 검',            'unique', '전사',   '빙결',   'melee', 36, 0.72, 62,  'slash',  '#38bdf8', { slow:true, kb:16 }, '베어낸 적을 얼려버리는 검'],
  ['w_flame_gsword',     '화염 대검',          'unique', '전사',   '화염',   'melee', 48, 0.92, 68,  'slash',  '#ea580c', { kb:24 }, '거대한 화염 검기를 휘두름'],
  ['w_morningstar',      '모닝스타',           'unique', '광전사', null,     'melee', 42, 0.88, 56,  'slam',   '#94a3b8', { kb:30 }, '광역 충격파를 일으키는 철퇴'],
  ['w_earth_hammer',     '대지의 망치',        'unique', '광전사', null,     'melee', 56, 1.05, 68,  'slam',   '#d97706', { kb:36 }, '대지를 울리는 2×2 거대 망치'],
  ['w_chakram',          '차크람',             'unique', '암살자', null,     'boom',  28, 0.68, 165, 'spin',   '#38bdf8', { spd:260, pierce:4, crit:0.18 }, '적 무리를 갈아버리는 L자 원반'],
  ['w_pump_shotgun',     '펌프 샷건',          'unique', '총잡이', null,     'proj',  22, 0.95, 145, 'bullet', '#f59e0b', { spd:270, cnt:5, spread:0.44 }, '강력한 5연발 산탄 샷건'],
  ['w_bronze_cannon',    '청동 대포',          'unique', '공학자', '화염',   'proj',  52, 1.25, 185, 'fire',   '#b45309', { spd:200, explode:48 }, '거대 포탄으로 광역 폭발'],
  ['w_ruby_staff',       '루비 지팡이',        'unique', '마법사', '화염',   'proj',  34, 0.78, 180, 'fire',   '#e11d48', { spd:220, cnt:2, spread:0.20, explode:32 }, '쌍발 화염 폭발탄 발사'],
  ['w_skull_staff',      '해골 지팡이',        'unique', '마법사', '공허',   'proj',  32, 0.74, 175, 'void',   '#9333ea', { spd:210, homing:true, pierce:1 }, '공허의 원혼이 적을 추적'],
  ['w_open_grimoire',    '펼쳐진 마도서',      'unique', '마법사', '공허',   'aoe',   28, 0.86, 155, 'arcane', '#a855f7', {}, '전방위 공허 마력탄 난사'],
  ['w_storm_fan',        '태풍의 부채',        'unique', '마법사', '빙결',   'proj',  24, 0.76, 165, 'ice',    '#7dd3fc', { spd:230, cnt:3, spread:0.35, slow:true }, '3갈래 냉기 돌풍 발사'],
  ['w_clock_turret',     '태엽 포탑',          'unique', '공학자', null,     'proj',  19, 0.42, 170, 'bullet', '#eab308', { spd:290 }, '초고속으로 탄환을 퍼붓는 포탑'],

  // 전설 (7종)
  ['w_excalibur',        '엑스칼리버',         'legendary', '전사',   '신성', 'melee', 74, 0.72, 82,  'slash',  '#fde047', { kb:24, crit:0.18 }, '성스러운 빛으로 베어내는 전설의 성검'],
  ['w_abyss_blade',      '심연의 검',          'legendary', '암살자', '공허', 'melee', 68, 0.56, 76,  'slash',  '#9333ea', { crit:0.30 }, '공허의 기운으로 초고속 참격'],
  ['w_thunder_halberd',  '천둥 미늘창',        'legendary', '전사',   '번개', 'chain', 46, 0.72, 175, 'bolt',   '#facc15', { chains:5 }, '5명의 적에게 벼락이 연쇄 낙뢰'],
  ['w_sky_longbow',      '천공의 장궁',        'legendary', '궁수',   '신성', 'proj',  44, 0.68, 225, 'arrow',  '#38bdf8', { spd:340, cnt:3, spread:0.20, pierce:3 }, '하늘을 가르는 3발 관통 신성 화살'],
  ['w_judge_gatling',    '심판의 개틀링',      'legendary', '총잡이', null,   'proj',  24, 0.24, 185, 'bullet', '#f59e0b', { spd:320, cnt:2, spread:0.14 }, '탄막을 쏟아붓는 중화기 개틀링'],
  ['w_hwacha',           '화차',               'legendary', '공학자', '화염', 'proj',  30, 0.85, 200, 'fire',   '#ef4444', { spd:260, cnt:5, spread:0.42, explode:30 }, '5발 화염 로켓을 동시 발사'],
  ['w_astral_scepter',   '천체의 홀',          'legendary', '마법사', '신성', 'chain', 50, 0.70, 195, 'orbital','#38bdf8', { chains:6 }, '하늘에서 별빛 궤도 폭격을 내림'],

  // 신화 (5종 · 진화 전용)
  ['w_dragon_gsword',    '드래곤 대검',        'mythic', '전사',   '화염', 'melee', 125, 0.74, 96,  'slash',  '#dc2626', { kb:32, crit:0.22 }, '[신화] 용의 불꽃으로 전방을 초토화'],
  ['w_void_scythe',      '공허의 낫',          'mythic', '암살자', '공허', 'melee', 112, 0.52, 88,  'slash',  '#7c3aed', { crit:0.38 }, '[신화·L자] 공허의 사신이 영혼을 수확'],
  ['w_sun_lance',        '태양의 창',          'mythic', '전사',   '신성', 'proj',  92,  0.64, 225, 'beam',   '#fde047', { spd:350, pierce:6, explode:38 }, '[신화] 태양 광창이 모든 적을 관통 폭발'],
  ['w_phoenix_bow',      '불사조의 활',        'mythic', '궁수',   '화염', 'proj',  62,  0.58, 235, 'phoenix','#ea580c', { spd:330, cnt:3, spread:0.22, pierce:4, explode:34 }, '[신화] 불사조 3마리가 날아가며 폭발'],
  ['w_plasma_railgun',   '플라즈마 레일건',    'mythic', '공학자', '번개', 'proj',  135, 0.82, 260, 'beam',   '#38bdf8', { spd:440, pierce:9 }, '[신화] 화면을 관통하는 극대 플라즈마 빔']
];

export const WEAPONS_LIST = WEAPON_TUPLES.map(t => {
  const shape = WEAPON_SHAPES[t[0]] || '1x2';
  const opts = t[11] || {};
  return {
    id: t[0], name: t[1], tier: t[2], cls: t[3], elem: t[4], style: t[5],
    dmg: t[6], cd: Number((t[7] * CD_SCALE).toFixed(2)), rng: t[8],
    vfx: t[9], col: t[10], ...opts, desc: t[12],
    shape, popCost: calcItemPopCost(shape, t[2]), type: 'weapon'
  };
});

// 26종 방향성 석판 (Relic) + Phase 2 신규 재료·생산·기믹·소환 유물
const RELIC_2X2_IDS = new Set([
  'r_anvil', 'r_earthshaker', 'r_dragon_scale',
  'r_tree', 'r_vein', 'r_jeweler', 'r_fat_piggy', 's_phoenix'
]);
const RELIC_1X2_IDS = new Set([
  'r_iron_shield', 'r_quiver', 'r_grimoire_relic', 'r_hourglass',
  'r_pickaxe', 's_knight', 's_grand_archer', 's_archmage', 's_paladin'
]);

// [id, name, tier, dirType, dirSym, stat, dirBuff, desc, extra]
const RELIC_TUPLES = [
  // 일반 (8종)
  ['r_whetstone',    '연마석',           'common', 'up',    '↑', {},                     { dmgPct:0.22, crit:0.06 }, '위쪽 무기의 공격력 +22%, 치명타 +6%'],
  ['r_wood_shield',  '나무방패',         'common', 'cross', '+', { maxHp:22, armor:1 },  null,                       '최대 체력 +22, 방어력 +1'],
  ['r_iron_helm',    '철제투구',         'common', 'down',  '↓', { maxHp:20, armor:1 },  { dmgPct:0.12 },            '최대 체력 +20 · 아래쪽 무기 공 +12%'],
  ['r_quiver',       '화살통',           'common', 'lr',    '↔', {},                     { cdrPct:0.16, onlyRanged:true }, '좌우 원거리 무기 공속 +16%'],
  ['r_rune_slab',    '룬 석판',          'common', 'cross', '+', { elemDmgPct:0.12 },    { dmgPct:0.14 },            '십자 방향 무기 공격력 +14%'],
  ['r_gold_compass', '황금 나침반',      'common', 'cross', '+', { goldPct:0.15, spdPct:0.06 }, null,                '전투 골드 획득 +15%, 이속 +6%'],
  ['r_horseshoe',    '황금 편자',        'common', 'diag',  '✕', { luck:0.08, goldPct:0.10 }, { crit:0.08 },         '행운 +8%, 골드 +10% · 대각선 치명 +8%'],
  ['r_leather_boot', '가죽 장화',        'common', 'ud',    '↕', { spdPct:0.12 },        { cdrPct:0.12 },            '이속 +12% · 위아래 무기 공속 +12%'],

  // 희귀 (8종)
  ['r_iron_shield',  '철제방패',         'rare',   'cross', '+', { maxHp:42, armor:2 },  { dmgPct:0.14, onlyMelee:true }, '최대 체력 +42, 방어 +2 · 십자 근접 공 +14%'],
  ['r_powder_keg',   '화약통',           'rare',   'lr',    '↔', { aoePct:0.15 },        { dmgPct:0.24 },            '범위 +15% · 좌우 무기 공격력 +24%'],
  ['r_venom_vial',   '독사의 약병',      'rare',   'diag',  '✕', { crit:0.06 },          { dmgPct:0.20, crit:0.08 }, '대각선 무기 공격력 +20%, 치명타 +8%'],
  ['r_life_seed',    '생명의 근원',      'rare',   'cross', '+', { maxHp:35, waveHeal:14 }, null,                    '최대 체력 +35, 웨이브 종료 회복 +14'],
  ['r_chalice',      '성배',             'rare',   'ud',    '↕', { waveHeal:12, vamp:0.03 }, { vamp:0.04 },          '웨이브 회복 +12, 흡혈 +3% · 상하 흡혈 강화'],
  ['r_wing_boots',   '날개 부츠',        'rare',   'rowR',  '→', { spdPct:0.18 },        { cdrPct:0.22 },            '이속 +18% · 오른쪽 무기 1개 공속 +22%'],
  ['r_anvil',        '대장장이 모루',    'rare',   'ring8', '□', { armor:1 },            { dmgPct:0.28, cdrPct:0.10 }, '주변 8방향 밀착 무기 공 +28%, 공속 +10%'],
  ['r_piggy_bank',   '돼지저금통',       'rare',   'cross', '+', { goldPct:0.28, rerollDisc:1 }, null,               '전투 골드 +28%, 리롤 비용 -1G! (인구수 증설 핵심)'],

  // 유니크 (6종)
  ['r_vamp_fang',    '흡혈 송곳니',      'unique', 'cross', '+', { vamp:0.05 },          { dmgPct:0.22, vamp:0.05 }, '흡혈 +5% · 십자 무기 공격력 +22%'],
  ['r_gold_gear',    '황금 톱니바퀴',    'unique', 'ring8', '□', { goldPct:0.18 },       { cdrPct:0.24 },            '골드 +18% · 주변 8방향 밀착 무기 공속 +24%'],
  ['r_hourglass',    '고대 모래시계',    'unique', 'rowL',  '←←', { cdrPct:0.10 },       { cdrPct:0.30 },            '전체 공속 +10% · 왼쪽 무기 최대 2개 공속 +30%'],
  ['r_elem_prism',   '원소 변환기',      'unique', 'diag',  '✕', { elemDmgPct:0.25 },    { dmgPct:0.28, crit:0.10 }, '속성공 +25% · 대각선 무기 공 +28%, 치명 +10%'],
  ['r_grimoire_relic','고대 마도서',     'unique', 'rowR',  '→→', { aoePct:0.20 },       { dmgPct:0.26, bonusProj:1 }, '오른쪽 무기 최대 2개 공 +26%, 투사체 +1!'],
  ['r_earthshaker',  '어스쉐이커',       'unique', 'ring8', '□', { maxHp:65, armor:3 },  { dmgPct:0.32, onlyMelee:true }, '최대체력 +65, 방어 +3 · 주변 밀착 근접 공 +32%'],

  // 전설 (4종)
  ['r_resonance',    '공명 증폭 코어',   'legendary', 'ring8', '★', { cdrPct:0.12 },     { ampRelic:1.65 },          '주변 밀착 석판의 방향 버프 효과를 1.65배 증폭!'],
  ['r_dragon_scale', '붉은 용비늘',      'legendary', 'ring8', '□', { maxHp:90, armor:4 }, { dmgPct:0.42, crit:0.12 }, '최대체력 +90, 방어 +4 · 주변 밀착 무기 공 +42%'],
  ['r_observatory',  '천체 관측기',      'legendary', 'rowR',  '→→', { rngPct:0.25, crit:0.12 }, { dmgPct:0.35, bonusProj:1 }, '오른쪽 무기 최대 2개 공 +35%, 투사체 +1!'],
  ['r_lonely_crown', '고독한 왕관',      'legendary', 'ring8', '□', { goldPct:0.35, luck:0.18 }, { dmgPct:0.45, cdrPct:0.18 }, '골드 +35%, 행운 +18% · 주변 밀착 무기 공+45%/속+18%'],

  // === Phase 2: 기초 재료 & 생산 유물 ===
  ['r_coin',          '황금 동전',        'common', 'cross', '+', { goldPct:0.12 }, null, '전투 골드 +12% · 용병 계약서/저금통 재료'],
  ['r_paper_pen',     '펜과 종이',        'common', 'cross', '+', { cdrPct:0.06 }, null, '공속 +6% · 계약서/결제완료/복사기 재료'],
  ['r_magnet',        '자석',             'rare',   'cross', '+', { elemDmgPct:0.12 }, null, '아이템 자석 범위 +45px · 원소공 +12%', { gimmick:'magnet' }],
  ['r_skull',         '해골',             'rare',   'cross', '+', { crit:0.08 }, null, '치명타 +8% · 사형선고 재료'],
  ['r_blood_vial',    '피가 담긴 병',     'rare',   'cross', '+', { vamp:0.04 }, null, '흡혈 +4% · 결제완료 재료'],
  ['r_pickaxe',       '곡괭이',           'common', 'cross', '+', { dmgPct:0.08 }, null, '전체 공 +8% · 조약돌과 합치면 광맥!'],
  ['r_chicken',       '꼬꼬닭',           'rare',   'cross', '+', { spdPct:0.06 }, null, '[생산] 매 웨이브 보류 창고에 달걀(판매 10G) 생산!', { produces:['r_egg'] }],
  ['r_leather_armor', '가죽갑옷',         'common', 'cross', '+', { maxHp:25, armor:1 }, null, '체력 +25, 방어 +1 · 모험가/도적 소환 재료'],
  ['r_dice',          '주사위',           'common', 'cross', '+', { crit:0.05, luck:0.06 }, null, '치명 +5%, 행운 +6% · 사기주사위 재료'],
  ['r_ice_essence',   '얼음정수',         'common', 'cross', '+', { cdrPct:0.08 }, null, '공속 +8% · 원두 콩과 합치면 아아!'],
  ['r_bean',          '원두 콩',          'common', 'cross', '+', { spdPct:0.08 }, null, '이속 +8% · 얼음정수와 합치면 아아!'],
  ['r_fire_essence',  '화염의 정수',      'common', 'cross', '+', { dmgPct:0.10 }, null, '공격력 +10% · 불닭/불새/피닉스 핵심 재료'],

  // === Phase 2: 생산 전용 산출물 (상점 미판매) ===
  ['r_apple',         '황금빛 사과',      'common', 'cross', '+', { waveHeal:10 }, null, '[나무 생산품] 웨이브 회복 +10 · 신궁의 증표/아침식사 재료', { shopPool:false, sellPrice:4 }],
  ['r_chili',         '청양고추',         'common', 'cross', '+', { elemDmgPct:0.12 }, null, '[나무 생산품] 원소공 +12% · 화염정수와 합치면 불닭!', { shopPool:false, sellPrice:4 }],
  ['r_clover',        '네잎클로버',       'rare',   'cross', '+', { crit:0.12, luck:0.10 }, null, '[나무 생산품] 치명 +12%, 행운 +10%', { shopPool:false, sellPrice:6 }],
  ['r_egg',           '따끈한 달걀',      'common', 'cross', '+', { waveHeal:8 }, null, '[닭 생산품] 판매 10G! 화염정수와 합치면 90% 프라이 / 10% 불새!', { shopPool:false, sellPrice:10 }],
  ['r_fried_egg',     '달걀프라이',       'common', 'cross', '+', { maxHp:20, waveHeal:12 }, null, '[부화 산출물] 최대체력 +20, 회복 +12 · 사과와 합치면 아침식사!', { shopPool:false, sellPrice:5 }],
  ['r_diamond',       '순수 다이아',      'unique', 'cross', '+', { goldPct:0.25 }, null, '[광맥 생산품] 골드 +25% · 판매 시 15G! 광맥과 합치면 보석세공소!', { shopPool:false, sellPrice:15 }],

  // === Phase 2: 자가 생산 유물 (진화 전용) ===
  ['r_tree',          '생명의 나무',      'unique', 'cross', '+', { maxHp:30 }, null, '[생산] 매 웨이브 보류 창고에 사과/청양고추/네잎클로버 1개 생산!', { evoOnly:true, produces:['r_apple','r_chili','r_clover'] }],
  ['r_vein',          '노다지 광맥',      'unique', 'cross', '+', { goldPct:0.15 }, null, '[생산] 매 웨이브 동전/연마석/자석 또는 낮은 확률로 다이아 채굴!', { evoOnly:true, produces:['r_coin','r_whetstone','r_magnet','r_diamond'], prodWeights:[38,28,22,12] }],
  ['r_jeweler',       '보석세공소',       'legendary', 'cross', '+', { goldPct:0.30 }, null, '[고급 생산] 매 웨이브 확정적으로 순수 다이아 또는 자석 채굴!', { evoOnly:true, produces:['r_diamond','r_magnet'], prodWeights:[70,30] }],

  // === Phase 2: 규칙 비틀기 기믹 유물 (진화 전용) ===
  ['r_fat_piggy',     '배부른 돼지저금통','unique', 'cross', '+', { goldPct:0.25 }, null, '[경제 기믹] 매 웨이브 보유 골드의 25% 복리 이자 적립! 판매 시 적립금 폭발!', { evoOnly:true, gimmick:'fat_piggy' }],
  ['r_death_sentence','사형선고',         'unique', 'cross', '+', { crit:0.10 }, null, '[배수진 기믹] 체력이 낮을수록 모든 무기 쿨타임 최대 +65% 가속!', { evoOnly:true, gimmick:'death_sentence' }],
  ['r_approved',      '결제완료',         'unique', 'cross', '+', { dmgPct:0.12 }, null, '[타격 기믹] 적을 10회 때릴 때마다 붉은 도장이 찍히며 300% 확정 치명타!', { evoOnly:true, gimmick:'approved' }],
  ['r_reaper_touch',  '저승사자의 손길',  'legendary', 'cross', '+', { dmgPct:0.18, crit:0.12 }, null, '[연쇄 기믹] 사형선고+결제완료 통합! 10타 도장 시 HP 25% 이하 적 즉시 처형!', { evoOnly:true, gimmick:'reaper_touch' }],
  ['r_broken_compass','고장난 나침반',    'unique', 'cross', '+', { bonusProj:1 }, null, '[규칙 변형] 내 투사체들이 나를 빙빙 도는 위성 탄막으로 변형 + 투사체 +1!', { evoOnly:true, gimmick:'broken_compass' }],
  ['r_blackhole',     '블랙홀',           'legendary', 'cross', '+', { bonusProj:1, aoePct:0.20 }, null, '[중력 기믹] 위성 탄막 유지 + 주변 적들을 회전 궤도로 끌어당겨 분쇄!', { evoOnly:true, gimmick:'blackhole' }],
  ['r_americano',     '아이스아메리카노', 'rare',   'cross', '+', { spdPct:0.22, cdrPct:0.18 }, null, '[버프] 얼죽아! 이속 +22%, 공속 +18%', { evoOnly:true }],
  ['r_buldak',        '불닭',             'rare',   'cross', '+', { elemDmgPct:0.20 }, null, '[화염 기믹] 모든 원거리 투사체에 화염 추가 피해 +25% & 확정 화상!', { evoOnly:true, gimmick:'buldak' }],
  ['r_stomach_med',   '위장약',           'unique', 'cross', '+', { spdPct:0.35, cdrPct:0.45 }, null, '[광기 버프] 매초 체력 -1(최소 1 유지), 대신 공속 +45% · 이속 +35% 폭주!', { evoOnly:true, gimmick:'stomach_med' }],
  ['r_merc_contract', '용병 계약서',      'rare',   'cross', '+', { goldPct:0.10 }, null, '[상점 메타] 상점 리롤 시 동료 소환/전직 재료 등장 확률 50%+ & 동료 공 +20%!', { evoOnly:true, gimmick:'merc_contract' }],
  ['r_copier',        '복사기',           'unique', 'rowR',  '→', {}, { copyRight:true }, '[규칙 변형] 진형판 바로 오른쪽의 무기 또는 동료 1개를 전투 중 똑같이 복제 출격!', { evoOnly:true, gimmick:'copier' }],
  ['r_vending_fish',  '자판기 낚시',      'rare',   'cross', '+', { luck:0.08 }, null, '[상점 꼼수] 상점 구매 시 25% 확률로 골드가 공짜로 되돌아옴!', { evoOnly:true, gimmick:'vending_fish' }],
  ['r_breakfast',     '모험가의 아침식사','rare',   'cross', '+', { maxHp:35, dmgPct:0.12, waveHeal:16 }, null, '[구제 레시피] 최대체력 +35, 공격력 +12%, 웨이브 회복 +16!', { evoOnly:true }],
  ['r_archer_mark',   '신궁의 증표',      'legendary', 'cross', '+', { rngPct:0.25, crit:0.15 }, null, '[궁수 유물] 사거리 +25%, 치명 +15%, 관통 +2 · 모험가와 합치면 신궁 전직!', { evoOnly:true, gimmick:'archer_mark' }],

  // === Phase 2: 동료 소환 & 다단계 전직 트리 (진화 전용) ===
  ['s_adventurer',     '동료: 모험가',     'unique',    'cross', '🧑', { maxHp:20 }, null, '[소환] 적에게 돌진해 검을 휘두르는 모험가 동료! (강철검/신궁의 증표로 전직)', { evoOnly:true, allyType:'adventurer' }],
  ['s_knight',         '전직: 기사',       'legendary', 'cross', '🛡️', { maxHp:45, armor:2 }, null, '[전직] 전방을 호위하며 광역 참격을 날리는 기사 동료!', { evoOnly:true, allyType:'knight' }],
  ['s_grand_archer',   '전직: 신궁',       'mythic',    'cross', '🧝', { crit:0.12 }, null, '[전직·신화] 3발 관통 화살을 난사하는 전설의 신궁 동료!', { evoOnly:true, allyType:'grand_archer' }],
  ['s_apprentice_mage','동료: 견습 마법사','unique',    'cross', '🧙', { elemDmgPct:0.12 }, null, '[소환] 유도 마력탄을 쏘는 마법사 동료! (고대 마도서/해골지팡이로 전직)', { evoOnly:true, allyType:'apprentice_mage' }],
  ['s_archmage',       '전직: 대마법사',   'legendary', 'cross', '☄️', { elemDmgPct:0.25 }, null, '[전직] 광역 폭발 화염구를 쏟아붓는 대마법사 동료!', { evoOnly:true, allyType:'archmage' }],
  ['s_necromancer',    '전직: 네크로멘서', 'legendary', 'cross', '💀', { elemDmgPct:0.20 }, null, '[전직] 공허탄 발사 & 적 처치 시 미니 해골 소환!', { evoOnly:true, allyType:'necromancer' }],
  ['s_rogue',          '동료: 도적',       'unique',    'cross', '🥷', { spdPct:0.10 }, null, '[소환] 빠르게 기습해 독 단검을 찌르는 도적 동료! (쌍단검으로 전직)', { evoOnly:true, allyType:'rogue' }],
  ['s_assassin',       '전직: 암살자',     'legendary', 'cross', '🗡️', { crit:0.15, spdPct:0.15 }, null, '[전직] 초고속 치명타 연타 & 보스 추가 피해 암살자 동료!', { evoOnly:true, allyType:'assassin' }],
  ['s_cleric',         '동료: 성직자',     'unique',    'cross', '⛪', { waveHeal:10 }, null, '[소환] 전투 중 주기적으로 플레이어 체력을 회복시키는 성직자! (철제방패로 전직)', { evoOnly:true, allyType:'cleric' }],
  ['s_paladin',        '전직: 팔라딘',     'legendary', 'cross', '☀️', { maxHp:35, armor:2 }, null, '[전직] 아군 치유 + 주변 적 넉백 신성 폭발 팔라딘 동료!', { evoOnly:true, allyType:'paladin' }],
  ['s_firebird',       '펫: 불새',         'unique',    'cross', '🐦', { elemDmgPct:0.15 }, null, '[10% 확률 부화] 빠른 화염탄을 쏘는 불새 동료!', { evoOnly:true, shopPool:false, allyType:'firebird' }],
  ['s_phoenix',        '신화: 피닉스',     'mythic',    'cross', '🔥', { maxHp:40, elemDmgPct:0.30 }, null, '[신화·확정 부화] 3발 불사조탄 난사 + 사망 시 1회 HP 50% 즉시 부활!', { evoOnly:true, allyType:'phoenix', gimmick:'phoenix_revive' }]
];

export const MERC_MATERIAL_IDS = new Set([
  'r_iron_helm', 'r_leather_armor', 'r_wood_shield', 'iron_sword',
  'w_apprentice_staff', 'r_rune_slab', 'r_paper_pen', 'r_grimoire_relic', 'w_skull_staff',
  'w_viper_dagger', 'r_venom_vial', 'w_twin_daggers',
  'r_chalice', 'w_wood_club', 'r_iron_shield', 'r_chicken', 'r_fire_essence', 'w_wood_bow', 'r_lonely_crown'
]);

function calcRelicMaxTargets(dirType, dirSym, tier) {
  if (dirType === 'up' || dirType === 'down') return 1;
  if (dirType === 'lr' || dirType === 'ud') return 2;
  if (dirType === 'rowR' || dirType === 'rowL') return (dirSym && dirSym.length >= 2) ? 2 : 1;
  if (dirType === 'cross' || dirType === 'diag') return 4;
  if (dirType === 'ring8') return tier === 'legendary' ? 6 : (tier === 'unique' ? 5 : 4);
  return 2;
}

export const RELICS_LIST = RELIC_TUPLES.map(t => {
  const shape = RELIC_2X2_IDS.has(t[0]) ? '2x2' : (RELIC_1X2_IDS.has(t[0]) ? '1x2' : '1x1');
  const extra = t[8] || {};
  return {
    id:t[0], name:t[1], tier:t[2], dirType:t[3], dirSym:t[4], stat:t[5], dirBuff:t[6], desc:t[7],
    ...extra,
    maxTargets: calcRelicMaxTargets(t[3], t[4], t[2]),
    shape, popCost: calcItemPopCost(shape, t[2]), type:'relic'
  };
});

export const ITEMS_BY_ID = {};
[...WEAPONS_LIST, ...RELICS_LIST].forEach(it => { ITEMS_BY_ID[it.id] = it; });
export const TOTAL_CODEX_ITEMS = Object.keys(ITEMS_BY_ID).length;

export const RECIPES = [
  // 1단계: 일반 → 희귀 (10종)
  { mats:['w_hand_axe', 'r_venom_vial'],           res:'w_battle_axe' },
  { mats:['w_apprentice_staff', 'r_powder_keg'],   res:'w_fire_staff' },
  { mats:['w_apprentice_staff', 'r_rune_slab'],    res:'w_ice_staff' },
  { mats:['iron_sword', 'w_shuriken'],             res:'w_scimitar' },
  { mats:['w_shuriken', 'w_shuriken'],             res:'w_twin_daggers' },
  { mats:['w_shuriken', 'r_venom_vial'],           res:'w_viper_dagger' },
  { mats:['iron_sword', 'r_whetstone'],            res:'w_steel_spear' },
  { mats:['w_wood_bow', 'r_quiver'],               res:'w_crossbow' },
  { mats:['w_flint_pistol', 'r_powder_keg'],       res:'w_blunderbuss' },
  { mats:['w_wood_club', 'r_powder_keg'],          res:'w_flame_club' },

  // 2단계: 희귀/일반 → 유니크 (10종)
  { mats:['w_crossbow', 'w_wood_bow'],             res:'greatbow' },
  { mats:['w_scimitar', 'r_whetstone'],            res:'w_katana' },
  { mats:['iron_sword', 'w_ice_staff'],            res:'w_frost_sword' },
  { mats:['iron_sword', 'w_fire_staff'],           res:'w_flame_gsword' },
  { mats:['w_wood_club', 'w_pebble'],              res:'w_morningstar' },
  { mats:['w_morningstar', 'r_anvil'],             res:'w_earth_hammer' },
  { mats:['w_boomerang', 'w_shuriken'],            res:'w_chakram' },
  { mats:['w_blunderbuss', 'w_flint_pistol'],      res:'w_pump_shotgun' },
  { mats:['w_blunderbuss', 'r_powder_keg'],        res:'w_bronze_cannon' },
  { mats:['w_fire_staff', 'w_lightning_ring'],     res:'w_ruby_staff' },

  // 3단계: 유니크/희귀 → 전설 (7종)
  { mats:['iron_sword', 'w_steel_spear', 'r_chalice'],           res:'w_excalibur' },
  { mats:['w_katana', 'w_skull_staff'],                          res:'w_abyss_blade' },
  { mats:['w_steel_spear', 'w_lightning_ring'],                  res:'w_thunder_halberd' },
  { mats:['greatbow', 'w_storm_fan'],                            res:'w_sky_longbow' },
  { mats:['w_pump_shotgun', 'w_clock_turret', 'r_gold_gear'],    res:'w_judge_gatling' },
  { mats:['w_bronze_cannon', 'w_crossbow', 'r_powder_keg'],      res:'w_hwacha' },
  { mats:['w_open_grimoire', 'w_lightning_ring', 'r_observatory'], res:'w_astral_scepter' },

  // 4단계: 신화 3재료 대진화 전용 (5종)
  { mats:['w_flame_gsword', 'w_ruby_staff', 'r_dragon_scale'], res:'w_dragon_gsword' },
  { mats:['w_abyss_blade', 'w_chakram', 'w_skull_staff'],      res:'w_void_scythe' },
  { mats:['w_excalibur', 'w_thunder_halberd', 'w_steel_spear'],res:'w_sun_lance' },
  { mats:['w_sky_longbow', 'w_ruby_staff', 'r_quiver'],        res:'w_phoenix_bow' },
  { mats:['w_clock_turret', 'w_bronze_cannon', 'r_resonance'], res:'w_plasma_railgun' },

  // === Phase 2: 기믹 유물 & 생산 & 동료 전직 조합 ===
  { mats:['r_life_seed', 'w_vine_staff'],                  res:'r_tree' },
  { mats:['w_pebble', 'r_pickaxe'],                        res:'r_vein' },
  { mats:['r_vein', 'r_diamond'],                          res:'r_jeweler' },
  { mats:['r_egg', 'r_fire_essence'],                      res:'r_fried_egg', probRes:[{ id:'s_firebird', chance:0.10 }, { id:'r_fried_egg', chance:0.90 }] },
  { mats:['r_chicken', 'r_fire_essence', 'r_buldak'],      res:'s_phoenix' },
  { mats:['r_coin', 'r_coin', 'r_piggy_bank'],             res:'r_fat_piggy' },
  { mats:['r_hourglass', 'r_skull'],                       res:'r_death_sentence' },
  { mats:['r_paper_pen', 'r_blood_vial'],                  res:'r_approved' },
  { mats:['r_death_sentence', 'r_approved'],               res:'r_reaper_touch' },
  { mats:['r_magnet', 'r_gold_compass'],                   res:'r_broken_compass' },
  { mats:['r_broken_compass', 'r_magnet'],                 res:'r_blackhole' },
  { mats:['r_ice_essence', 'r_bean'],                      res:'r_americano' },
  { mats:['r_chili', 'r_fire_essence'],                    res:'r_buldak' },
  { mats:['r_americano', 'r_buldak'],                      res:'r_stomach_med' },
  { mats:['r_paper_pen', 'r_coin'],                        res:'r_merc_contract' },
  { mats:['r_paper_pen', 'r_paper_pen'],                   res:'r_copier' },
  { mats:['r_coin', 'r_magnet'],                           res:'r_vending_fish' },
  { mats:['r_fried_egg', 'r_apple'],                       res:'r_breakfast' },
  { mats:['r_apple', 'w_wood_bow', 'r_lonely_crown'],      res:'r_archer_mark' },

  // 동료 소환 & 다단계 전직 트리
  { mats:['r_iron_helm', 'r_leather_armor', 'r_wood_shield'], res:'s_adventurer' },
  { mats:['s_adventurer', 'iron_sword'],                   res:'s_knight' },
  { mats:['s_adventurer', 'r_archer_mark'],                res:'s_grand_archer' },
  { mats:['w_apprentice_staff', 'r_rune_slab', 'r_paper_pen'], res:'s_apprentice_mage' },
  { mats:['s_apprentice_mage', 'r_grimoire_relic'],        res:'s_archmage' },
  { mats:['s_apprentice_mage', 'w_skull_staff'],           res:'s_necromancer' },
  { mats:['w_viper_dagger', 'r_leather_armor', 'r_venom_vial'], res:'s_rogue' },
  { mats:['s_rogue', 'w_twin_daggers'],                    res:'s_assassin' },
  { mats:['r_chalice', 'w_wood_club', 'r_wood_shield'],    res:'s_cleric' },
  { mats:['s_cleric', 'r_iron_shield'],                    res:'s_paladin' }
];

export const ENEMY_TYPES = {
  slime:    { name:'초원 슬라임',   hp:34,  spd:34, dmg:6,  r:9,  gold:2, ranged:false, isBoss:false, frames:['slime_1', 'slime_2', 'slime_3'] },
  bat:      { name:'동굴 박쥐',     hp:24,  spd:54, dmg:5,  r:8,  gold:2, ranged:false, isBoss:false, frames:['bat_open', 'bat_closed'] },
  boar:     { name:'뿔멧돼지',      hp:56,  spd:42, dmg:10, r:11, gold:3, ranged:false, isBoss:false, frames:['boar_1', 'boar_2'] },
  skeleton: { name:'해골 궁수',     hp:40,  spd:32, dmg:8,  r:10, gold:3, ranged:true,  isBoss:false, frames:['skeleton_1', 'skeleton_2'] },
  goblin:   { name:'고블린 약탈자', hp:48,  spd:48, dmg:9,  r:10, gold:4, ranged:false, isBoss:false, frames:['goblin_1', 'goblin_2'] },
  boss:     { name:'심연의 대마법사', hp:520, spd:36, dmg:15, r:19, gold:15, ranged:true, isBoss:true, frames:['boss_mage'] }
};

export function evaluateRecipeMatch(itemA, itemB, ownedMythicCount = 0, ownedEntries = []) {
  if (!itemA || !itemB || !ITEMS_BY_ID[itemA.id] || !ITEMS_BY_ID[itemB.id]) return null;

  for (const rec of RECIPES) {
    const resDef = ITEMS_BY_ID[rec.res];
    if (!resDef) continue;
    const isMythic = resDef.tier === 'mythic';
    if (isMythic && ownedMythicCount >= MAX_MYTHICS_PER_RUN) continue;

    if (rec.mats.length === 2) {
      const [m0, m1] = rec.mats;
      if ((itemA.id === m0 && itemB.id === m1) || (itemA.id === m1 && itemB.id === m0)) {
        const star = Math.min(isMythic ? 2 : 3, Math.max(itemA.star || 1, itemB.star || 1));
        return { id: rec.res, inheritedStar: star, evoTier: 1, thirdEntry: null, isMythic, probRes: rec.probRes || null };
      }
    } else if (rec.mats.length === 3) {
      const rem = [...rec.mats];
      const iA = rem.indexOf(itemA.id);
      if (iA === -1) continue;
      rem.splice(iA, 1);
      const iB = rem.indexOf(itemB.id);
      if (iB === -1) continue;
      rem.splice(iB, 1);
      const need3 = rem[0];

      const third = ownedEntries.find(e =>
        e.item.id === need3 &&
        e.uid !== itemA.uid &&
        e.uid !== itemB.uid
      );
      if (third) {
        const star = Math.min(isMythic ? 2 : 3, Math.max(itemA.star || 1, itemB.star || 1, third.item.star || 1));
        return { id: rec.res, inheritedStar: star, evoTier: 2, thirdEntry: third, isMythic, probRes: rec.probRes || null };
      }
    }
  }
  return null;
}

export function findRecipeMaterials(rec, ownedEntries = [], ownedMythicCount = 0) {
  if (!rec || !ITEMS_BY_ID[rec.res]) return null;
  const resDef = ITEMS_BY_ID[rec.res];
  const isMythic = resDef.tier === 'mythic';
  if (isMythic && ownedMythicCount >= MAX_MYTHICS_PER_RUN) return null;

  const used = [];
  const usedKeys = new Set();
  for (const matId of rec.mats) {
    const found = ownedEntries.find(e => e.item.id === matId && !usedKeys.has(e.key));
    if (!found) return null;
    used.push(found);
    usedKeys.add(found.key);
  }

  const maxStar = Math.max(...used.map(u => u.item.star || 1));
  const inheritedStar = Math.min(isMythic ? 2 : 3, maxStar);
  return {
    id: rec.res,
    used,
    inheritedStar,
    evoTier: rec.mats.length >= 3 ? 2 : 1,
    isMythic,
    probRes: rec.probRes || null
  };
}