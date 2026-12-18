// ============================================================================
// js/data.js - v10 전체 게임 데이터 (9대 시너지, 무기 65종, 석판/유물/용병, 조합표 90종)
// ============================================================================

export const GRID_N = 6;
export const MAX_WAVES = 20;
export const START_GOLD = 10;
export const START_POP = 8;
export const TEMP_SLOTS = 6;
export const MAX_MYTHICS_PER_RUN = 2;       // 하위 호환 유지 (신화 무기 상한)
export const MAX_MYTHIC_WEAPONS = 2;        // 신화 무기 보유 상한
export const MAX_MYTHIC_ALLIES = Infinity;  // 소환 동료·성물 보유 상한 무제한
export const CD_SCALE = 1.4;
export const SAVE_KEY = 'pocket_survivor_save_v1';

// v10.3 확정 12대 시너지 (9대 전투 직업 + 3대 생활·경제 시너지)
export const SYNERGIES = {
  '전사':   { icon:'🛡️', bonus:['최대체력 +30 · 방어 +2 · 공 +12%', '최대체력 +70 · 방어 +5 · [기믹] 피격 시 25% 반격 충격파'] },
  '광전사': { icon:'🪓', bonus:['공 +15% · 흡혈 +5%', '공 +35% · 흡혈 +10% · [기믹] 잃은 체력 1%당 공 +0.6%'] },
  '궁수':   { icon:'🏹', bonus:['사거리 +15% · 관통 +1', '사거리 +30% · 관통 +2 · [기믹] 관통할 때마다 피해 +20%'] },
  '투척':   { icon:'🎯', bonus:['공속 +15% · 탄속 +20%', '공속 +30% · [기믹] 4회 발사마다 전방위 부채꼴 일제 투척'] },
  '총잡이': { icon:'🔫', bonus:['공속 +15% · 투사체 +1', '공속 +30% · 투사체 +1 · [기믹] 5번째 사격마다 200% 관통탄'] },
  '마법사': { icon:'🪄', bonus:['범위 +20% · 속성공 +18%', '범위 +40% · 속성공 +40% · [기믹] 적중 시 20% 마력 연쇄 폭발'] },
  '암살자': { icon:'🗡️', bonus:['치명 +15% · 이속 +12%', '치명 +30% · 치명피해 +50% · [기믹] 치명타 시 25% 쿨 초기화'] },
  '공학자': { icon:'⚙️', bonus:['공속 +15% · 폭발범위 +15%', '공속 +30% · [기믹] 4회 발사마다 소형 유도 미사일 발사'] },
  '용병':   { icon:'🤝', bonus:['동료 공 +20% · 동료 공속 +15%', '동료 공 +45% · 치명 +15% · [기믹] 용병 처치 시 15% +1G & HP+1'] },
  '생산':   { icon:'🌾', bonus:['산출물 판매가 +25% · 최대체력 +20', '산출물 판매가 +50% · [기믹] 매 웨이브 35% 확률로 산출물 +1 추가 생산'] },
  '음식':   { icon:'🍱', bonus:['최대체력 +25 · 웨이브 회복 +10', '최대체력 +55 · 웨이브 회복 +20 · [기믹] 전투 시작 8초간 공속·이속 +20%'] },
  '상인':   { icon:'💰', bonus:['전투 골드 +15% · 리롤 -1G', '전투 골드 +30% · 리롤 -1G · [기믹] 매 웨이브 보유 골드 10% 추가 이자'] }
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

// v10 확정 9대 직업 시너지 (무기 + 석판 + 유물 + 동료 합산 · 4시너지 고유 전투 기믹)
export const SYNERGIES = {
  '전사':   { icon:'🛡️', bonus:['최대체력 +30 · 방어 +2 · 공 +12%', '최대체력 +70 · 방어 +5 · [기믹] 피격 시 25% 반격 충격파'] },
  '광전사': { icon:'🪓', bonus:['공 +15% · 흡혈 +5%', '공 +35% · 흡혈 +10% · [기믹] 잃은 체력 1%당 공 +0.6%'] },
  '궁수':   { icon:'🏹', bonus:['사거리 +15% · 관통 +1', '사거리 +30% · 관통 +2 · [기믹] 관통할 때마다 피해 +20%'] },
  '투척':   { icon:'🎯', bonus:['공속 +15% · 탄속 +20%', '공속 +30% · [기믹] 4회 발사마다 전방위 부채꼴 일제 투척'] },
  '총잡이': { icon:'🔫', bonus:['공속 +15% · 투사체 +1', '공속 +30% · 투사체 +1 · [기믹] 5번째 사격마다 200% 관통탄'] },
  '마법사': { icon:'🪄', bonus:['범위 +20% · 속성공 +18%', '범위 +40% · 속성공 +40% · [기믹] 적중 시 20% 마력 연쇄 폭발'] },
  '암살자': { icon:'🗡️', bonus:['치명 +15% · 이속 +12%', '치명 +30% · 치명피해 +50% · [기믹] 치명타 시 25% 쿨 초기화'] },
  '공학자': { icon:'⚙️', bonus:['공속 +15% · 폭발범위 +15%', '공속 +30% · [기믹] 4회 발사마다 소형 유도 미사일 발사'] },
  '용병':   { icon:'🤝', bonus:['동료 공 +20% · 동료 공속 +15%', '동료 공 +45% · 치명 +15% · [기믹] 용병 처치 시 15% +1G & HP+1'] }
};

// 7대 원소 속성 태그 (시너지 아님 · 무기 고유 상태이상 및 유물 참조 태그)
export const ELEMENT_TAGS = {
  '화염': { icon:'🔥', desc:'타격 시 화상 지속 피해' },
  '빙결': { icon:'❄️', desc:'타격 시 이동속도 42% 둔화' },
  '독':   { icon:'☠️', desc:'3초간 중첩 독(최대 5중첩) + 받는 피해 +10%' },
  '출혈': { icon:'🩸', desc:'3초간 이동 비례 출혈 + 치명타 확률 +15% 보정' },
  '번개': { icon:'⚡', desc:'주변 적에게 고압 연쇄 감전' },
  '신성': { icon:'✨', desc:'성스러운 빛의 정화 타격' },
  '공허': { icon:'🌌', desc:'심연의 마력으로 방어 관통' }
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

// ============================================================================
// 무기 65종 (일반 11 · 희귀 15 · 유니크 17 · 전설 12 · 신화 10)
// ============================================================================
const WEAPON_SHAPES = {
  // 일반 (11)
  iron_sword:'1x3', w_hand_axe:'1x2', w_wood_bow:'1x2', w_apprentice_staff:'1x2', w_boomerang:'1x2',
  w_wood_club:'1x2', w_pebble:'1x1', w_slingshot:'1x2', w_flint_pistol:'1x2', w_shuriken:'1x1', w_cat_bell:'1x2',
  // 희귀 (15)
  w_battle_axe:'1x3', w_fire_staff:'1x3', w_ice_staff:'1x3', w_scimitar:'L', w_twin_daggers:'L',
  w_viper_dagger:'1x2', w_whirl_boom:'1x2', w_steel_spear:'1x3', w_crossbow:'2x2', w_blunderbuss:'L',
  w_vine_staff:'1x3', w_bless_bell:'1x2', w_lightning_ring:'1x1', w_thunder_orb:'1x1', w_flame_club:'1x2',
  // 유니크 (17)
  w_ace_spade:'1x1', w_raikiri:'1x1', greatbow:'1x3', w_katana:'1x3', w_frost_sword:'1x3',
  w_flame_gsword:'1x3', w_morningstar:'1x2', w_earth_hammer:'2x2', w_chakram:'L', w_pump_shotgun:'1x3',
  w_flamethrower:'2x2', w_bronze_cannon:'2x2', w_ruby_staff:'1x3', w_skull_staff:'1x3',
  w_open_grimoire:'2x2', w_frost_staff:'1x3', w_clock_turret:'2x2',
  // 전설 (12)
  w_peacemaker:'1x2', w_blood_kiss:'1x1', w_arcana_ring:'1x1', w_sylphid:'1x1',
  w_excalibur:'1x3', w_abyss_blade:'1x3', w_thunder_halberd:'1x3', w_sky_longbow:'1x3',
  w_longinus:'1x3', w_judge_gatling:'2x3', w_hwacha:'2x3', w_astral_scepter:'1x3',
  // 신화 (10 · 진화 전용)
  w_dragon_gsword:'2x3', w_frostmourne:'2x3', w_ragnarok:'2x3', w_void_scythe:'L', w_sun_lance:'1x3',
  w_fuma_shuriken:'L', w_phoenix_bow:'2x3', w_plasma_railgun:'2x3', w_starfire_cannon:'2x3', w_arcana_orb:'2x2'
};

// [id, name, tier, cls, elem, style, dmg, cd, rng, vfx, col, opts, desc]
const WEAPON_TUPLES = [
  // ⬜ 일반 (11종)
  ['iron_sword',         '철검',               'common', '전사',   null,   'melee', 18, 0.78, 52,  'slash',  '#cbd5e1', { kb:14 }, '균형 잡힌 전사의 기본 장검'],
  ['w_hand_axe',         '손도끼',             'common', '광전사', null,   'melee', 21, 0.88, 46,  'slash',  '#d97706', { kb:16 }, '묵직하게 내려찍는 초반 도끼'],
  ['w_wood_bow',         '나무 활',            'common', '궁수',   null,   'proj',  13, 0.72, 165, 'arrow',  '#a16207', { spd:230 }, '가볍고 빠른 기본 장궁'],
  ['w_apprentice_staff', '견습 마법사 지팡이', 'common', '마법사', null,   'proj',  14, 0.80, 155, 'arcane', '#a855f7', { spd:195, homing:true }, '적을 추적하는 마력탄 발사'],
  ['w_boomerang',        '부메랑',             'common', '투척',   null,   'boom',  12, 0.85, 145, 'spin',   '#f59e0b', { spd:210, pierce:2 }, '관통 후 돌아오는 투척 무기'],
  ['w_wood_club',        '나무 몽둥이',        'common', '광전사', null,   'melee', 22, 0.96, 48,  'slam',   '#92400e', { kb:24 }, '적을 강하게 밀쳐내는 몽둥이'],
  ['w_pebble',           '조약돌',             'common', '투척',   null,   'proj',  9,  0.55, 130, 'stone',  '#94a3b8', { spd:220 }, '1×1 초소형 투척 돌멩이'],
  ['w_slingshot',        '새총',               'common', '궁수',   null,   'proj',  11, 0.60, 150, 'stone',  '#b45309', { spd:240, cnt:2, spread:0.18 }, '빠르게 돌을 2발 쏘는 새총'],
  ['w_flint_pistol',     '부싯돌 권총',        'common', '총잡이', null,   'proj',  16, 0.82, 155, 'bullet', '#fde047', { spd:280 }, '빠른 탄속의 초반 권총'],
  ['w_shuriken',         '표창',               'common', '투척',   null,   'proj',  10, 0.50, 145, 'spin',   '#e2e8f0', { spd:260, crit:0.12 }, '높은 치명타의 1×1 투척 암기'],
  ['w_cat_bell',         '고양이 방울',        'common', '마법사', '신성', 'aoe',   10, 0.92, 120, 'arcane', '#facc15', {}, '주변에 신성 음파를 퍼뜨림'],

  // 🟦 희귀 (15종)
  ['w_battle_axe',       '배틀 액스',          'rare',   '광전사', '출혈', 'melee', 32, 0.92, 58,  'slash',  '#dc2626', { kb:20 }, '이동 비례 출혈을 일으키는 양날 도끼'],
  ['w_fire_staff',       '화염 지팡이',        'rare',   '마법사', '화염', 'proj',  24, 0.90, 165, 'fire',   '#ea580c', { spd:195, explode:34 }, '착탄 시 화염 폭발을 일으킴'],
  ['w_ice_staff',        '얼음 지팡이',        'rare',   '마법사', '빙결', 'aoe',   18, 0.95, 140, 'ice',    '#38bdf8', { slow:true }, '사방으로 냉기 파편 발사 + 둔화'],
  ['w_scimitar',         '시미터',             'rare',   '암살자', null,   'melee', 24, 0.62, 54,  'slash',  '#e2e8f0', { crit:0.15 }, '빠르게 베어내는 L자 곡도'],
  ['w_twin_daggers',     '쌍단검',             'rare',   '암살자', null,   'melee', 19, 0.48, 44,  'slash',  '#cbd5e1', { crit:0.20 }, '초고속 연타 L자 쌍수 단검'],
  ['w_viper_dagger',     '독사의 단검',        'rare',   '투척',   '독',   'proj',  17, 0.60, 150, 'poison', '#16a34a', { spd:250, crit:0.12 }, '맹독 단검을 투척해 중첩 독 부여'],
  ['w_whirl_boom',       '회오리 부메랑',      'rare',   '투척',   null,   'boom',  21, 0.70, 160, 'spin',   '#38bdf8', { spd:240, pierce:3, pull:true }, '관통 +3, 왕복 시 주변 적을 끌어당김'],
  ['w_steel_spear',      '강철 창',            'rare',   '전사',   null,   'melee', 28, 0.80, 72,  'slash',  '#94a3b8', { kb:18 }, '긴 사거리로 적을 찌르는 장창'],
  ['w_crossbow',         '석궁',               'rare',   '궁수',   null,   'proj',  26, 0.85, 185, 'arrow',  '#78350f', { spd:290, pierce:2 }, '강력한 관통 볼트를 발사'],
  ['w_blunderbuss',      '나팔총',             'rare',   '총잡이', null,   'proj',  15, 0.98, 130, 'bullet', '#f59e0b', { spd:240, cnt:4, spread:0.48 }, '부채꼴 산탄 4발 발사'],
  ['w_vine_staff',       '덩굴 지팡이',        'rare',   '마법사', '독',   'proj',  20, 0.78, 160, 'poison', '#22c55e', { spd:205, homing:true }, '독성 덩굴탄이 적을 추적해 중독'],
  ['w_bless_bell',       '축복의 종',          'rare',   '마법사', '신성', 'aoe',   19, 0.75, 145, 'arcane', '#fde047', { healPulse:2 }, '신성 음파 + 주변 아군 회복 파동'],
  ['w_lightning_ring',   '테슬라 코일 링',     'rare',   '공학자', '번개', 'chain', 18, 0.76, 155, 'bolt',   '#facc15', { chains:3 }, '1×1 연쇄 감전을 방출하는 공학 반지'],
  ['w_thunder_orb',      '뇌전 보주',          'rare',   '마법사', '번개', 'chain', 20, 0.74, 160, 'bolt',   '#38bdf8', { chains:3 }, '1×1 3연쇄 감전을 일으키는 마법 구슬'],
  ['w_flame_club',       '화염 몽둥이',        'rare',   '광전사', '화염', 'melee', 30, 0.92, 54,  'slam',   '#ea580c', { kb:26 }, '불꽃 충격파로 적을 태우며 넉백'],

  // 🟪 유니크 (17종)
  ['w_ace_spade',        '에이스 오브 스페이드','unique', '총잡이', null,   'proj',  24, 0.56, 150, 'bullet', '#facc15', { spd:310, cnt:2, spread:0.14, killGoldChance:0.20, popCost:1 }, '1×1 행운의 쌍발 권총 · 처치 시 20% +1G'],
  ['w_raikiri',          '뇌절',               'unique', '투척',   '번개', 'chain', 25, 0.51, 165, 'bolt',   '#7dd3fc', { chains:4, popCost:1 }, '1×1 번개를 가르는 암기 · 적중 시 4연쇄 감전'],
  ['greatbow',           '대궁',               'unique', '궁수',   null,   'proj',  44, 0.95, 210, 'arrow',  '#f59e0b', { spd:320, pierce:3 }, '적을 꿰뚫는 거대 장궁'],
  ['w_katana',           '카타나',             'unique', '암살자', '출혈', 'melee', 38, 0.58, 66,  'slash',  '#f8fafc', { crit:0.25 }, '치명적인 발도술 출혈 명검'],
  ['w_frost_sword',      '서리 검',            'unique', '전사',   '빙결', 'melee', 36, 0.72, 62,  'slash',  '#38bdf8', { slow:true, kb:16 }, '베어낸 적을 얼려버리는 검'],
  ['w_flame_gsword',     '화염 대검',          'unique', '전사',   '화염', 'melee', 48, 0.92, 68,  'slash',  '#ea580c', { kb:24 }, '거대한 화염 검기를 휘두름'],
  ['w_morningstar',      '모닝스타',           'unique', '광전사', null,   'melee', 42, 0.88, 56,  'slam',   '#94a3b8', { kb:30 }, '광역 충격파를 일으키는 철퇴'],
  ['w_earth_hammer',     '대지의 망치',        'unique', '광전사', null,   'melee', 56, 1.05, 68,  'slam',   '#d97706', { kb:36 }, '대지를 울리는 2×2 거대 망치'],
  ['w_chakram',          '차크람',             'unique', '투척',   null,   'boom',  28, 0.68, 165, 'spin',   '#38bdf8', { spd:260, pierce:4, crit:0.18 }, '적 무리를 갈아버리는 L자 투척 원반'],
  ['w_pump_shotgun',     '펌프 샷건',          'unique', '총잡이', null,   'proj',  22, 0.95, 145, 'bullet', '#f59e0b', { spd:270, cnt:5, spread:0.44 }, '강력한 5연발 산탄 샷건'],
  ['w_flamethrower',     '화염 방사기',        'unique', '공학자', '화염', 'proj',  14, 0.26, 135, 'fire',   '#f97316', { spd:230, cnt:3, spread:0.42 }, '전방 부채꼴 초고속 화염 연사 중화기'],
  ['w_bronze_cannon',    '청동 대포',          'unique', '공학자', '화염', 'proj',  52, 1.25, 185, 'fire',   '#b45309', { spd:200, explode:48 }, '거대 포탄으로 광역 폭발'],
  ['w_ruby_staff',       '지옥불 지팡이',      'unique', '마법사', '화염', 'proj',  34, 0.78, 180, 'fire',   '#e11d48', { spd:220, cnt:2, spread:0.20, explode:32 }, '쌍발 지옥불 폭발탄 발사'],
  ['w_skull_staff',      '해골 지팡이',        'unique', '마법사', '공허', 'proj',  32, 0.74, 175, 'void',   '#9333ea', { spd:210, homing:true, pierce:1 }, '공허의 원혼이 적을 추적'],
  ['w_open_grimoire',    '네크로노미콘',       'unique', '마법사', '공허', 'aoe',   28, 0.86, 155, 'arcane', '#a855f7', {}, '전방위 공허 마력탄 난사'],
  ['w_frost_staff',      '서리 지팡이',        'unique', '마법사', '빙결', 'proj',  26, 0.75, 170, 'ice',    '#7dd3fc', { spd:235, cnt:3, spread:0.35, slow:true }, '3갈래 냉기 돌풍 + 빙결 둔화'],
  ['w_clock_turret',     '오토마톤 터렛',      'unique', '공학자', null,   'proj',  19, 0.42, 170, 'bullet', '#eab308', { spd:290 }, '초고속 기관포 자동 포탑'],

  // 🟨 전설 (12종 · 컴팩트 명품 4종 포함)
  ['w_peacemaker',       '피스메이커',         'legendary', '총잡이', null,   'proj',  32, 1.43, 195, 'bullet', '#f59e0b', { spd:360, burstCount:6, burstGap:0.11, finalMult:3.0, finalCrit:true, popCost:2 }, '재장전 2.0s · 6연발 속사 + 막타 300% 확정 치명!'],
  ['w_blood_kiss',       '블러드 키스',        'legendary', '암살자', '출혈', 'melee', 54, 0.39, 58,  'slash',  '#e11d48', { crit:0.40, vamp:0.10, popCost:1 }, '1×1 핏빛 전설 단검 · 치명 +40%, 흡혈 +10%'],
  ['w_arcana_ring',      '링 오브 아르카나',   'legendary', '마법사', '공허', 'chain', 42, 0.54, 175, 'orbital','#c084fc', { chains:4, popCost:1 }, '1×1 비전 마력 반지 · 공전하며 4연쇄 공허 번개'],
  ['w_sylphid',          '실피드',             'legendary', '궁수',   '신성', 'proj',  36, 0.30, 200, 'arrow',  '#6ee7b7', { spd:360, cnt:2, spread:0.12, popCost:1 }, '1×1 바람의 정령 단궁 · 초고속 2연발 속사'],
  ['w_excalibur',        '엑스칼리버',         'legendary', '전사',   '신성', 'melee', 74, 0.72, 82,  'slash',  '#fde047', { kb:24, crit:0.18 }, '성스러운 빛으로 베어내는 전설의 성검'],
  ['w_abyss_blade',      '심연의 검',          'legendary', '암살자', '공허', 'melee', 68, 0.56, 76,  'slash',  '#9333ea', { crit:0.30 }, '공허의 기운으로 초고속 참격'],
  ['w_thunder_halberd',  '궁니르',             'legendary', '전사',   '번개', 'chain', 46, 0.72, 175, 'bolt',   '#facc15', { chains:5 }, '5명의 적에게 벼락이 연쇄 낙뢰'],
  ['w_sky_longbow',      '천공의 활',          'legendary', '궁수',   '신성', 'proj',  44, 0.68, 225, 'arrow',  '#38bdf8', { spd:340, cnt:3, spread:0.20, pierce:3 }, '하늘을 가르는 3발 관통 신성 화살'],
  ['w_longinus',         '롱기누스 라이플',    'legendary', '총잡이', null,   'proj',  88, 0.84, 265, 'beam',   '#f8fafc', { spd:420, pierce:4, crit:0.35 }, '모든 방어를 꿰뚫는 초장거리 저격 병기'],
  ['w_judge_gatling',    '발키리 발칸',        'legendary', '총잡이', null,   'proj',  24, 0.24, 185, 'bullet', '#f59e0b', { spd:320, cnt:2, spread:0.14 }, '탄막을 쏟아붓는 중화기 개틀링'],
  ['w_hwacha',           '헬파이어',           'legendary', '공학자', '화염', 'proj',  30, 0.85, 200, 'fire',   '#ef4444', { spd:260, cnt:5, spread:0.42, explode:30 }, '5연발 지옥불 로켓을 동시 발사'],
  ['w_astral_scepter',   '아스트랄 홀',        'legendary', '마법사', '신성', 'chain', 50, 0.70, 195, 'orbital','#38bdf8', { chains:6 }, '하늘에서 별빛 궤도 폭격을 내림'],

  // 🟥 신화 (10종 · 진화 전용)
  ['w_dragon_gsword',    '드래곤 대검',        'mythic', '전사',   '화염', 'melee', 125, 0.74, 96,  'slash',  '#dc2626', { kb:32, crit:0.22 }, '[신화] 용의 불꽃으로 전방을 초토화'],
  ['w_frostmourne',      '프로스트모어',       'mythic', '전사',   '빙결', 'melee', 116, 0.70, 94,  'slash',  '#38bdf8', { kb:26, slow:true, chillCritBonus:0.60 }, '[신화] 광역 빙결 참격 · 빙결된 적 치명피해 +60%'],
  ['w_ragnarok',         '라그나로크',         'mythic', '광전사', '화염', 'melee', 138, 0.82, 92,  'slam',   '#ea580c', { kb:40, explode:44 }, '[신화] 대지를 가르는 지진 화염 충격파'],
  ['w_void_scythe',      '공허의 낫',          'mythic', '암살자', '공허', 'melee', 112, 0.52, 88,  'slash',  '#7c3aed', { crit:0.38 }, '[신화·L자] 공허의 사신이 영혼을 수확'],
  ['w_sun_lance',        '태양의 창',          'mythic', '전사',   '신성', 'proj',  92,  0.64, 225, 'beam',   '#fde047', { spd:350, pierce:6, explode:38 }, '[신화] 태양 광창이 모든 적을 관통 폭발'],
  ['w_fuma_shuriken',    '풍마수리검',         'mythic', '투척',   '번개', 'boom',  58,  0.44, 195, 'spin',   '#facc15', { spd:310, pierce:6, crit:0.22 }, '[신화·L자] 적진을 가르는 거대 뇌전 회전 수리검'],
  ['w_phoenix_bow',      '불사조의 활',        'mythic', '궁수',   '화염', 'proj',  62,  0.58, 235, 'phoenix','#ea580c', { spd:330, cnt:3, spread:0.22, pierce:4, explode:34 }, '[신화] 불사조 3마리가 날아가며 폭발'],
  ['w_plasma_railgun',   '플라즈마 레일건',    'mythic', '공학자', '번개', 'proj',  135, 0.82, 260, 'beam',   '#38bdf8', { spd:440, pierce:9 }, '[신화] 화면을 관통하는 극대 플라즈마 빔'],
  ['w_starfire_cannon',  '스타파이어 캐논',    'mythic', '총잡이', '화염', 'proj',  78,  0.54, 250, 'beam',   '#fb923c', { spd:380, cnt:3, spread:0.18, pierce:5, explode:36 }, '[신화] 3연발 관통 화염 레이저 폭발'],
  ['w_arcana_orb',       '아르카나 오브',      'mythic', '마법사', '공허', 'proj',  68,  0.60, 220, 'void',   '#a855f7', { spd:250, cnt:4, spread:0.65, explode:36, chains:6 }, '[신화] 전방위 4발 공허 구체 + 광역 폭발']
];

export const WEAPONS_LIST = WEAPON_TUPLES.map(t => {
  const shape = WEAPON_SHAPES[t[0]] || '1x2';
  const opts = t[11] || {};
  const popCost = opts.popCost !== undefined ? opts.popCost : calcItemPopCost(shape, t[2]);
  return {
    id: t[0], name: t[1], tier: t[2], cls: t[3], elem: t[4], style: t[5],
    dmg: t[6], cd: Number((t[7] * CD_SCALE).toFixed(2)), rng: t[8],
    vfx: t[9], col: t[10], ...opts, desc: t[12],
    shape, popCost, shopCat: 'weapon', type: 'weapon',
    evoOnly: t[2] === 'mythic' ? true : undefined
  };
});

// ============================================================================
// 석판 · 재료 · 생산 · 기믹 유물 · 용병 동료 (전원 9대 직업 시너지 태그 보유!)
// ============================================================================
const RELIC_2X3_IDS = new Set(['r_yggdrasil']);
const RELIC_2X2_IDS = new Set([
  'r_anvil', 'r_earthshaker', 'r_dragon_scale', 'r_archmage_robe',
  'r_tree', 'r_world_tree', 'r_vein', 'r_jeweler', 'r_fat_piggy', 'r_greed_king',
  's_phoenix', 's_berserker_lord'
]);
const RELIC_1X2_IDS = new Set([
  'r_iron_shield', 'r_mirror_shield', 'r_quiver', 'r_grimoire_relic', 'r_hourglass',
  'r_pickaxe', 'r_valhalla_flag', 'r_blood_contract',
  's_knight', 's_grand_archer', 's_archmage', 's_paladin', 's_berserker', 's_gunslinger', 's_sheriff'
]);

// [id, name, tier, cls, dirType, dirSym, stat, dirBuff, desc, extra]
const RELIC_TUPLES = [
  // === 일반 석판 (10종 · 상점 4~5번 슬롯) ===
  ['r_whetstone',     '연마석',         'common', '전사',   'up',    '↑', {},                            { dmgPct:0.22, crit:0.06 }, '위쪽 무기의 공격력 +22%, 치명타 +6%', { shopCat:'slab' }],
  ['r_wood_shield',   '나무방패',       'common', '전사',   'none',  '🛡️', { maxHp:22, armor:1 },        null,                       '최대 체력 +22, 방어력 +1', { shopCat:'slab' }],
  ['r_iron_helm',     '철제투구',       'common', '전사',   'down',  '↓', { maxHp:20, armor:1 },         { dmgPct:0.12 },            '최대 체력 +20 · 아래쪽 무기 공 +12%', { shopCat:'slab' }],
  ['r_quiver',        '화살통',         'common', '궁수',   'lr',    '↔', {},                            { cdrPct:0.16, onlyRanged:true }, '좌우 원거리 무기 공속 +16%', { shopCat:'slab' }],
  ['r_ancient_arrow', '고대 화살촉',    'common', '투척',   'lr',    '↔', {},                            { dmgPct:0.12, pierce:1, onlyRanged:true }, '좌우 원거리/투척 무기 관통 +1, 공 +12%', { shopCat:'slab' }],
  ['r_rune_slab',     '룬 석판',        'common', '마법사', 'cross', '+', { elemDmgPct:0.12 },           { dmgPct:0.14 },            '원소공 +12% · 십자 방향 무기 공 +14%', { shopCat:'slab' }],
  ['r_mana_thread',   '마력의 실타래',  'common', '마법사', 'none',  '🧵', { elemDmgPct:0.10, cdrPct:0.05 }, null,                   '원소공 +10%, 공속 +5% · 현자의 돌/로브 재료', { shopCat:'slab' }],
  ['r_gold_compass',  '황금 나침반',    'common', '상인',   'none',  '🧭', { goldPct:0.15, spdPct:0.06 }, null,                      '전투 골드 +15%, 이속 +6%', { shopCat:'slab' }],
  ['r_horseshoe',     '황금 편자',      'common', '상인',   'diag',  '✕', { luck:0.08, goldPct:0.10 },   { crit:0.08 },              '행운 +8%, 골드 +10% · 대각선 치명 +8%', { shopCat:'slab' }],
  ['r_leather_boot',  '가죽 장화',      'common', '암살자', 'ud',    '↕', { spdPct:0.12 },               { cdrPct:0.12 },            '이속 +12% · 상하 무기 공속 +12%', { shopCat:'slab' }],

  // === 희귀 석판 (11종 · 상점 4~5번 슬롯) ===
  ['r_iron_shield',   '철제방패',       'rare',   '전사',   'cross', '+', { maxHp:42, armor:2 },         { dmgPct:0.14, onlyMelee:true }, '최대 체력 +42, 방어 +2 · 십자 근접 공 +14%', { shopCat:'slab' }],
  ['r_powder_keg',    '화약통',         'rare',   '총잡이', 'lr',    '↔', { aoePct:0.15 },               { dmgPct:0.24 },            '범위 +15% · 좌우 무기 공격력 +24%', { shopCat:'slab' }],
  ['r_venom_vial',    '독병',           'rare',   '암살자', 'diag',  '✕', { crit:0.06 },                 { dmgPct:0.20, crit:0.08 }, '대각선 무기 공 +20%, 치명 +8%', { shopCat:'slab' }],
  ['r_life_seed',     '생명의 근원',    'rare',   '생산',   'none',  '🌱', { maxHp:35, waveHeal:14 },    null,                       '최대 체력 +35, 웨이브 종료 회복 +14', { shopCat:'slab' }],
  ['r_chalice',       '성배',           'rare',   '전사',   'ud',    '↕', { waveHeal:12, vamp:0.03 },    { vamp:0.04 },              '웨이브 회복 +12, 흡혈 +3% · 상하 흡혈 +4%', { shopCat:'slab' }],
  ['r_wing_boots',    '날개 부츠',      'rare',   '궁수',   'rowR',  '→', { spdPct:0.18 },               { cdrPct:0.22 },            '이속 +18% · 오른쪽 무기 1개 공속 +22%', { shopCat:'slab' }],
  ['r_angel_feather', '천사의 깃털',    'rare',   '궁수',   'up',    '↑', { spdPct:0.12, crit:0.05 },    { cdrPct:0.18, onlyRanged:true }, '이속 +12%, 치명 +5% · 위쪽 원거리 무기 가속', { shopCat:'slab' }],
  ['r_scope',         '정밀 조준경',    'rare',   '총잡이', 'rowR',  '→', { rngPct:0.18, crit:0.08 },    { crit:0.14, onlyRanged:true }, '사거리 +18%, 치명 +8% · 오른쪽 원거리 치명 강화', { shopCat:'slab' }],
  ['r_mana_battery',  '마나 배터리',    'rare',   '공학자', 'ring8', '□', { cdrPct:0.06 },               { cdrPct:0.18 },            '주변 8방향 밀착 무기 공속 +18%', { shopCat:'slab' }],
  ['r_anvil',         '대장장이 모루',  'rare',   '광전사', 'ring8', '□', { armor:1 },                   { dmgPct:0.28, cdrPct:0.10 }, '주변 8방향 밀착 무기 공 +28%, 공속 +10%', { shopCat:'slab' }],
  ['r_piggy_bank',    '돼지저금통',     'rare',   '상인',   'none',  '🐷', { goldPct:0.28, rerollDisc:1 }, null,                     '전투 골드 +28%, 리롤 비용 -1G', { shopCat:'slab' }],

  // === 유니크 석판 (7종) ===
  ['r_vamp_fang',     '흡혈 송곳니',    'unique', '암살자', 'cross', '+', { vamp:0.05 },                 { dmgPct:0.22, vamp:0.05 }, '흡혈 +5% · 십자 무기 공격력 +22%', { shopCat:'slab' }],
  ['r_gold_gear',     '황금 톱니바퀴',  'unique', '공학자', 'ring8', '□', { goldPct:0.18 },              { cdrPct:0.24 },            '골드 +18% · 주변 8방향 밀착 무기 공속 +24%', { shopCat:'slab' }],
  ['r_ether_core',    '에테르 경량 코어','unique','공학자', 'up',    '↑', { cdrPct:0.08 },               { popDiscount:1 },          '위쪽 자석 밀착 무기 1개의 인구수(코스트) -1 할인!', { evoOnly:true, popCost:0, shopCat:'slab' }],
  ['r_hourglass',     '고대 모래시계',  'unique', '마법사', 'rowL',  '←←',{ cdrPct:0.10 },               { cdrPct:0.30 },            '전체 공속 +10% · 왼쪽 무기 최대 2개 공속 +30%', { shopCat:'slab' }],
  ['r_elem_prism',    '원소 변환기',    'unique', '마법사', 'diag',  '✕', { elemDmgPct:0.25 },           { dmgPct:0.28, crit:0.10 }, '원소공 +25% · 대각선 무기 공 +28%, 치명 +10%', { shopCat:'slab' }],
  ['r_grimoire_relic','고대 마도서',    'unique', '마법사', 'rowR',  '→→',{ aoePct:0.20 },               { dmgPct:0.26, bonusProj:1 }, '오른쪽 무기 최대 2개 공 +26%, 투사체 +1!', { shopCat:'slab' }],
  ['r_earthshaker',   '아이기스',       'unique', '전사',   'ring8', '□', { maxHp:65, armor:3 },         { dmgPct:0.32, onlyMelee:true }, '최대체력 +65, 방어 +3 · 주변 밀착 근접 공 +32%', { shopCat:'slab' }],

  // === 전설 석판 (6종) ===
  ['r_philo_stone',   '현자의 돌',      'legendary', '마법사', 'cross', '+', { elemDmgPct:0.35 },        { dmgPct:0.34, crit:0.10 }, '원소공 +35% · 십자 무기 원소 상태이상 위력 2배!', { evoOnly:true, gimmick:'philo_stone', shopCat:'slab' }],
  ['r_resonance',     '아크 리액터',    'legendary', '공학자', 'ring8', '★', { cdrPct:0.12 },            { ampRelic:1.65 },          '주변 밀착 석판의 방향 버프 효과를 1.65배 증폭!', { shopCat:'slab' }],
  ['r_dragon_scale',  '불멸의 성채',    'legendary', '전사',   'ring8', '□', { maxHp:90, armor:4 },      { dmgPct:0.42, crit:0.12 }, '방패 최종 진화! 최대체력 +90, 방어 +4 · 주변 공 +42%', { shopCat:'slab' }],
  ['r_observatory',   '아스트롤라베',   'legendary', '마법사', 'rowR',  '→→',{ rngPct:0.25, crit:0.12 }, { dmgPct:0.35, bonusProj:1 }, '오른쪽 무기 최대 2개 공 +35%, 투사체 +1!', { shopCat:'slab' }],
  ['r_lonely_crown',  '미다스의 왕관',  'legendary', '상인',   'ring8', '□', { goldPct:0.35, luck:0.18 },{ dmgPct:0.45, cdrPct:0.18 }, '골드 +35%, 행운 +18% · 주변 공+45%/속+18%', { shopCat:'slab' }],
  ['r_valhalla_flag', '발할라의 군기',  'legendary', '용병',   'none',  '🚩', { maxHp:30 },              null,                       '진형판에 배치된 모든 소환 동료의 인구수 소모 -1 할인!', { evoOnly:true, popCost:1, gimmick:'valhalla_flag', shopCat:'slab' }],

  // === 상점 6번 스페셜 슬롯 기초 재료 & 특수 유물 (12종) ===
  ['r_coin',          '동전',           'common', '상인',   'none',  '🪙', { goldPct:0.12, waveGold:1 }, null, '전투 골드 +12%, 웨이브 종료 +1G · 용병/저금통 재료', { shopCat:'special' }],
  ['r_paper_pen',     '펜과 종이',      'common', '마법사', 'none',  '📜', { cdrPct:0.06 },              null, '공속 +6% · 계약서/결제완료/복사기 재료', { shopCat:'special' }],
  ['r_pickaxe',       '곡괭이',         'common', '생산',   'none',  '⛏️', { dmgPct:0.08 },              null, '전체 공 +8% · 조약돌과 합치면 광맥!', { shopCat:'special' }],
  ['r_dice',          '주사위',         'common', '상인',   'none',  '🎲', { crit:0.05, luck:0.06 },     null, '치명 +5%, 행운 +6% · 사기주사위/도박사 재료', { shopCat:'special' }],
  ['r_ice_essence',   '얼음정수',       'common', '마법사', 'none',  '🧊', { cdrPct:0.08 },              null, '공속 +8% · 아아/서리 지팡이/프로스트모어 재료', { shopCat:'special' }],
  ['r_bean',          '원두 콩',        'common', '음식',   'none',  '🫘', { spdPct:0.08 },              null, '이속 +8% · 얼음정수와 합치면 아아!', { shopCat:'special' }],
  ['r_fire_essence',  '화염의 정수',    'common', '광전사', 'none',  '🔥', { dmgPct:0.10 },              null, '공격력 +10% · 불닭/역린/화염무기 핵심 재료', { shopCat:'special' }],
  ['r_magnet',        '자석',           'rare',   '공학자', 'none',  '🧲', { elemDmgPct:0.12 },          null, '자석 범위 +45px · 원소공 +12%', { gimmick:'magnet', shopCat:'special' }],
  ['r_skull',         '해골',           'rare',   '암살자', 'none',  '💀', { crit:0.08 },                null, '치명타 +8% · 사형선고/해골 지팡이 재료', { shopCat:'special' }],
  ['r_blood_vial',    '피가 담긴 병',   'rare',   '암살자', 'none',  '🩸', { vamp:0.04 },                null, '흡혈 +4% · 결제완료/흡혈 송곳니 재료', { shopCat:'special' }],
  ['r_chicken',       '닭',             'rare',   '생산',   'none',  '🐔', { spdPct:0.06 },              null, '[생산] 매 웨이브 보류 창고에 달걀 생산!', { produces:['r_egg'], shopCat:'special' }],
  ['r_master_key',    '만능 열쇠',      'rare',   '상인',   'none',  '🔑', { crit:0.10, luck:0.08 },     null, '치명 +10%, 행운 +8% · 잠긴 상점 슬롯 1G 할인', { gimmick:'master_key', shopCat:'special' }],

  // === 생산 전용 산출물 (6종 · 상점 미판매) ===
  ['r_apple',         '황금빛 사과',    'common', '음식',   'none',  '🍎', { waveHeal:10 },              null, '[나무 생산품] 웨이브 회복 +10 · 실피드/아침식사 재료', { shopPool:false, sellPrice:4, isProduct:true }],
  ['r_chili',         '청양고추',       'common', '음식',   'none',  '🌶️', { elemDmgPct:0.12 },          null, '[나무 생산품] 원소공 +12% · 화염정수와 합치면 불닭!', { shopPool:false, sellPrice:4, isProduct:true }],
  ['r_clover',        '네잎클로버',     'rare',   '생산',   'none',  '🍀', { crit:0.12, luck:0.10 },     null, '[나무 생산품] 치명 +12%, 행운 +10%', { shopPool:false, sellPrice:6, isProduct:true }],
  ['r_egg',           '달걀',           'common', '음식',   'none',  '🥚', { waveHeal:8 },               null, '[닭 생산품] 판매 6G · 화염정수와 합치면 20% 불새 부화!', { shopPool:false, sellPrice:6, isProduct:true }],
  ['r_fried_egg',     '달걀프라이',     'common', '음식',   'none',  '🍳', { maxHp:20, waveHeal:12 },    null, '[부화 산출물] 체력 +20, 회복 +12 · 사과와 합치면 아침식사!', { shopPool:false, sellPrice:5, isProduct:true }],
  ['r_diamond',       '다이아',         'unique', '상인',   'none',  '💎', { goldPct:0.25 },             null, '[광맥 생산품] 골드 +25% · 판매 15G · 역린/아르카나 링 재료', { shopPool:false, sellPrice:15, isProduct:true }],

  // === 진화 전용 방어구 · 용 유물 · 생산 · 초대형 성물 ===
  ['r_fafnir_scale',  '파프니르의 역린','legendary','광전사','none', '🐉', { dmgPct:0.22, crit:0.14, elemDmgPct:0.25 }, null, '용의 턱밑 역린 · 화염/치명타 피해 +35% (드래곤 대검/라그나로크 촉매)', { evoOnly:true, popCost:1, gimmick:'fafnir_scale' }],
  ['r_archmage_robe', '대마법사의 로브','legendary','마법사','none', '👘', { maxHp:55, elemDmgPct:0.35, cdrPct:0.20 }, null, '3원소 지팡이 대진화 · 체력 +55, 원소공 +35%, 쿨감 +20%', { evoOnly:true, gimmick:'archmage_robe' }],
  ['r_mirror_shield', '거울 방패',      'unique', '전사',   'none',  '🪞', { maxHp:50, armor:3 },        null, '체력 +50, 방어 +3 · 피격 시 받은 피해의 150% 빛 광선 반사', { evoOnly:true, gimmick:'mirror_shield' }],
  ['r_bomb_pouch',    '폭탄 주머니',    'rare',   '투척',   'none',  '💣', { aoePct:0.15 },              null, '투척 무기 3발마다 착탄 시 광역 폭발 폭탄 추가 투척', { evoOnly:true, gimmick:'bomb_pouch' }],
  ['r_tree',          '생명의 나무',    'unique', '생산',   'none',  '🌳', { maxHp:30 },                 null, '[생산] 매 웨이브 보류 창고에 사과/청양고추/클로버 1개 생산!', { evoOnly:true, produces:['r_apple','r_chili','r_clover'] }],
  ['r_world_tree',    '세계수',         'legendary','생산', 'none',  '🌲', { maxHp:65, waveHeal:20 },    null, '[고급 생산] 매 웨이브 먹거리 2개 생산 + 최대 체력 +65!', { evoOnly:true, produces:['r_apple','r_chili','r_clover'], prodCount:2 }],
  ['r_yggdrasil',     '이그드라실',     'mythic', '생산',   'ring8', '🌳', { maxHp:95, waveHeal:25 },    { dmgPct:0.38, vamp:0.06 }, '[신화 2×3 성물] 둘레 최대 8칸 밀착 공+38%/흡혈+6% + 매 턴 먹거리 2개!', { evoOnly:true, popCost:2, maxTargetsOverride:8, produces:['r_apple','r_chili','r_clover'], prodCount:2 }],
  ['r_vein',          '노다지 광맥',    'unique', '생산',   'none',  '⛰️', { goldPct:0.15 },             null, '[생산] 매 웨이브 동전/연마석/자석 또는 다이아 채굴!', { evoOnly:true, produces:['r_coin','r_whetstone','r_magnet','r_diamond'], prodWeights:[38,28,22,12] }],
  ['r_jeweler',       '보석세공소',     'legendary','생산', 'none',  '💍', { goldPct:0.30 },             null, '[고급 생산] 매 웨이브 확정적으로 다이아 또는 자석 채굴!', { evoOnly:true, produces:['r_diamond','r_magnet'], prodWeights:[70,30] }],

  // === 진화 전용 규칙 비틀기 기믹 유물 ===
  ['r_fat_piggy',     '배부른 돼지저금통','unique','상인',  'none',  '🐖', { goldPct:0.25 },             null, '[경제 기믹] 매 웨이브 보유 골드 25% 복리 이자 적립! 판매 시 폭발!', { evoOnly:true, gimmick:'fat_piggy' }],
  ['r_death_sentence','사형선고',       'unique', '암살자', 'none',  '⏳', { crit:0.10 },                null, '[배수진] 체력이 낮을수록 모든 무기 쿨타임 최대 +65% 가속!', { evoOnly:true, gimmick:'death_sentence' }],
  ['r_approved',      '결제완료',       'unique', '전사',   'none',  '💮', { dmgPct:0.12 },              null, '[타격 기믹] 적을 10회 때릴 때마다 붉은 도장 300% 확정 치명타!', { evoOnly:true, gimmick:'approved' }],
  ['r_reaper_touch',  '저승사자의 손길','legendary','암살자','none', '☠️', { dmgPct:0.18, crit:0.12 },   null, '[연쇄 기믹] 사형선고+결제완료 통합! 10타 도장 시 HP 25% 이하 즉시 처형!', { evoOnly:true, gimmick:'reaper_touch' }],
  ['r_decree',        '칙령',           'legendary','전사', 'none',  '👑', { dmgPct:0.24, crit:0.10 },   null, '[광역 도장] 10번째 타격마다 화면 전체 적에게 300% 치명타 도장!', { evoOnly:true, gimmick:'decree' }],
  ['r_broken_compass','고장난 나침반',  'unique', '공학자', 'none',  '🌀', { bonusProj:1 },              null, '[독립 위성] 내 무기는 그대로 쏘고, 고유 위성 탄막 2발이 주변 회전!', { evoOnly:true, gimmick:'broken_compass' }],
  ['r_blackhole',     '블랙홀',         'legendary','공학자','none', '🕳️', { bonusProj:1, aoePct:0.20 }, null, '[중력 위성] 고유 위성 탄막 4발 + 주변 적들을 중력으로 끌어당겨 분쇄!', { evoOnly:true, gimmick:'blackhole' }],
  ['r_americano',     '아이스아메리카노','rare',  '음식',   'none',  '☕', { spdPct:0.22, cdrPct:0.18 }, null, '[버프] 얼죽아! 이속 +22%, 공속 +18%', { evoOnly:true }],
  ['r_buldak',        '불닭',           'rare',   '음식',   'none',  '🔥', { elemDmgPct:0.20 },          null, '[화염 기믹] 모든 원거리 투사체에 화염 추가 피해 +25% & 확정 화상!', { evoOnly:true, gimmick:'buldak' }],
  ['r_stimulant',     '각성제',         'unique', '음식',   'none',  '💉', { spdPct:0.32, cdrPct:0.35, vamp:0.06, waveHeal:15 }, null, '[극한 각성] 이속 +32%, 공속 +35%, 흡혈 +6% + 체력 재생!', { evoOnly:true }],
  ['r_loaded_dice',   '사기주사위',     'unique', '상인',   'none',  '🎰', { crit:0.14, luck:0.20, goldPct:0.15 }, null, '[조작] 치명 +14%, 행운 +20%, 드랍률 대폭 보정!', { evoOnly:true, gimmick:'loaded_dice' }],
  ['r_gambler_coin',  '도박사의 동전',  'rare',   '상인',   'none',  '🪙', { luck:0.08 },                null, '[도박] 웨이브 종료 시 50% 확률로 +6G / 50% 확률로 0G', { evoOnly:true, gimmick:'gambler_coin' }],
  ['r_rps',           '가위바위보',     'unique', '투척',   'none',  '✌️', { crit:0.08 },                null, '[삼위일체] 근접·원거리·마법 무기 동시 장착 시 전체 공격력 +45%!', { evoOnly:true, gimmick:'rps' }],
  ['r_contract_kill', '암살의뢰서',     'unique', '암살자', 'none',  '🎯', { crit:0.12 },                null, '[표적 암살] 보스 및 엘리트 몬스터 대상 추가 피해 +35%!', { evoOnly:true, gimmick:'contract_kill' }],
  ['r_greed_king',    '탐욕왕',         'legendary','상인', 'none',  '🤴', { goldPct:0.35 },             null, '[하이리스크] 상점 가격 +20%, 보유 아이템 1개당 모든 피해량 +8%!', { evoOnly:true, gimmick:'greed_king' }],
  ['r_merc_contract', '용병 계약서',    'rare',   '용병',   'none',  '📝', { goldPct:0.10 },             null, '[용병 메타] 상점 리롤 시 용병 재료 등장 55% + 용병 공격력 +25%', { evoOnly:true, gimmick:'merc_contract' }],
  ['r_blood_contract','피의 계약서',    'unique', '용병',   'none',  '🩸', { vamp:0.06 },                null, '[피의 서약] 전투 시작 HP -15%, 모든 용병 공격력 +40% & 흡혈 +8%!', { evoOnly:true, gimmick:'blood_contract' }],
  ['r_guild_master',  '용병 길드장',    'legendary','용병', 'none',  '🏛️', { goldPct:0.25 },             null, '[골드 비례] 보유 골드 10G당 모든 용병 공격력 +6% 증폭!', { evoOnly:true, gimmick:'guild_master' }],
  ['r_copier',        '복사기',         'unique', '공학자', 'rowR',  '→', {},                            { copyRight:true }, '[규칙 변형] 바로 오른쪽 무기/동료 1개를 전투 중 70% 위력으로 복제 출격!', { evoOnly:true, gimmick:'copier' }],
  ['r_vending_fish',  '자판기 낚시',    'rare',   '상인',   'none',  '🎣', { luck:0.08 },                null, '[상점 꼼수] 상점 구매 시 25% 확률로 골드가 공짜로 되돌아옴!', { evoOnly:true, gimmick:'vending_fish' }],
  ['r_breakfast',     '아침식사',       'rare',   '음식',   'none',  '🍽️', { maxHp:35, dmgPct:0.12, waveHeal:16 }, null, '[든든한 한 끼] 최대체력 +35, 공격력 +12%, 웨이브 회복 +16', { evoOnly:true }],
  ['r_archer_mark',   '신궁의 증표',    'legendary','궁수', 'none',  '🏹', { rngPct:0.25, crit:0.15 },   null, '[궁수 유물] 사거리 +25%, 치명 +15%, 관통 +2 · 모험가와 합치면 신궁 전직!', { evoOnly:true, gimmick:'archer_mark' }],

  // === 동료 소환 & 다단계 전직 (16종 · 전원 '용병' 시너지) ===
  ['s_adventurer',     '동료: 모험가',      'unique',    '용병', 'none', '🧑', { maxHp:20 },              null, '[소환] 적에게 돌진해 검을 휘두르는 모험가! (철검/신궁의 증표로 전직)', { evoOnly:true, allyType:'adventurer' }],
  ['s_knight',         '전직: 기사',        'legendary', '용병', 'none', '🛡️', { maxHp:45, armor:2 },     null, '[전직] 전방을 호위하며 광역 참격을 날리는 기사 동료!', { evoOnly:true, allyType:'knight' }],
  ['s_grand_archer',   '전직: 신궁',        'mythic',    '용병', 'none', '🧝', { crit:0.12 },             null, '[전직·신화] 3발 관통 화살을 난사하는 전설의 신궁 동료!', { evoOnly:true, allyType:'grand_archer' }],
  ['s_apprentice_mage','동료: 견습 마법사', 'unique',    '용병', 'none', '🧙', { elemDmgPct:0.12 },       null, '[소환] 유도 마력탄을 쏘는 마법사! (고대 마도서/해골지팡이로 전직)', { evoOnly:true, allyType:'apprentice_mage' }],
  ['s_archmage',       '전직: 대마법사',    'legendary', '용병', 'none', '☄️', { elemDmgPct:0.25 },       null, '[전직] 광역 폭발 화염구를 쏟아붓는 대마법사 동료!', { evoOnly:true, allyType:'archmage' }],
  ['s_necromancer',    '전직: 네크로멘서',  'legendary', '용병', 'none', '💀', { elemDmgPct:0.20 },       null, '[전직] 공허탄 발사 & 적 처치 시 미니 해골 소환!', { evoOnly:true, allyType:'necromancer' }],
  ['s_rogue',          '동료: 도적',        'unique',    '용병', 'none', '🥷', { spdPct:0.10 },           null, '[소환] 빠르게 기습해 독 단검을 찌르는 도적! (쌍단검으로 전직)', { evoOnly:true, allyType:'rogue' }],
  ['s_assassin',       '전직: 암살자',      'legendary', '용병', 'none', '🗡️', { crit:0.15, spdPct:0.15 },null, '[전직] 초고속 치명타 연타 & 보스 추가 피해 암살자 동료!', { evoOnly:true, allyType:'assassin' }],
  ['s_cleric',         '동료: 성직자',      'unique',    '용병', 'none', '⛪', { waveHeal:10 },           null, '[소환] 전투 중 주기적으로 플레이어 체력을 회복시키는 성직자!', { evoOnly:true, allyType:'cleric' }],
  ['s_paladin',        '전직: 팔라딘',      'legendary', '용병', 'none', '☀️', { maxHp:35, armor:2 },     null, '[전직] 아군 치유 + 주변 적 넉백 신성 폭발 팔라딘 동료!', { evoOnly:true, allyType:'paladin' }],
  ['s_berserker',      '용병: 광전사',      'unique',    '용병', 'none', '🪓', { dmgPct:0.10 },           null, '[소환] 적진으로 돌진해 양날도끼를 휘두르는 광전사! (배틀 액스로 전직)', { evoOnly:true, allyType:'berserker' }],
  ['s_berserker_lord', '전직: 광전사 군주', 'legendary', '용병', 'none', '👹', { dmgPct:0.20, vamp:0.05 },null, '[전직] 거대 도끼 회전 참격 + 적 처치 시 광폭화 가속!', { evoOnly:true, allyType:'berserker_lord' }],
  ['s_gunslinger',     '용병: 총잡이',      'unique',    '용병', 'none', '🤠', { cdrPct:0.08 },           null, '[소환] 원거리에서 빠른 권총 연사와 산탄을 쏘는 총잡이! (정밀 조준경으로 전직)', { evoOnly:true, allyType:'gunslinger' }],
  ['s_sheriff',        '전직: 황야의 보안관','legendary','용병', 'none', '⭐', { crit:0.14, rngPct:0.15 },null, '[전직] 6연발 관통 속사 + 보스/엘리트 추가 치명타!', { evoOnly:true, allyType:'sheriff' }],
  ['s_firebird',       '펫: 불새',          'unique',    '용병', 'none', '🐦', { elemDmgPct:0.15 },       null, '[20% 확률 부화] 빠른 화염탄을 쏘는 불새 동료!', { evoOnly:true, shopPool:false, allyType:'firebird' }],
  ['s_phoenix',        '신화: 피닉스',      'mythic',    '용병', 'none', '🔥', { maxHp:40, elemDmgPct:0.30 }, null, '[신화·확정 부화] 3발 불사조탄 난사 + 사망 시 1회 HP 50% 즉시 부활!', { evoOnly:true, allyType:'phoenix', gimmick:'phoenix_revive' }]
];

export const MERC_MATERIAL_IDS = new Set([
  'r_iron_helm', 'r_wood_shield', 'iron_sword',
  'w_apprentice_staff', 'r_rune_slab', 'r_paper_pen', 'r_grimoire_relic', 'w_skull_staff',
  'w_viper_dagger', 'r_venom_vial', 'w_twin_daggers',
  'r_chalice', 'w_wood_club', 'r_iron_shield', 'r_chicken', 'r_fire_essence',
  'w_hand_axe', 'w_battle_axe', 'w_flint_pistol', 'r_scope', 'r_coin',
  'w_wood_bow', 'r_lonely_crown'
]);

function calcRelicMaxTargets(dirType, dirSym, tier) {
  if (dirType === 'none') return 0;
  if (dirType === 'up' || dirType === 'down') return 1;
  if (dirType === 'lr' || dirType === 'ud') return 2;
  if (dirType === 'rowR' || dirType === 'rowL') return (dirSym && dirSym.length >= 2) ? 2 : 1;
  if (dirType === 'cross' || dirType === 'diag') return 4;
  if (dirType === 'ring8') return tier === 'legendary' ? 6 : (tier === 'unique' ? 5 : 4);
  return 2;
}

export const RELICS_LIST = RELIC_TUPLES.map(t => {
  const shape = RELIC_2X3_IDS.has(t[0]) ? '2x3' : (RELIC_2X2_IDS.has(t[0]) ? '2x2' : (RELIC_1X2_IDS.has(t[0]) ? '1x2' : '1x1'));
  const extra = t[9] || {};
  const popCost = extra.popCost !== undefined ? extra.popCost : calcItemPopCost(shape, t[2]);
  const maxTargets = extra.maxTargetsOverride !== undefined ? extra.maxTargetsOverride : calcRelicMaxTargets(t[4], t[5], t[2]);
  return {
    id:t[0], name:t[1], tier:t[2], cls:t[3], dirType:t[4], dirSym:t[5], stat:t[6], dirBuff:t[7], desc:t[8],
    ...extra,
    maxTargets,
    shape, popCost, type:'relic'
  };
});

export const ITEMS_BY_ID = {};
[...WEAPONS_LIST, ...RELICS_LIST].forEach(it => { ITEMS_BY_ID[it.id] = it; });
export const TOTAL_CODEX_ITEMS = Object.keys(ITEMS_BY_ID).length;

// ============================================================================
// v10 전체 확정 조합표 (90종 · 동일 2재료 금지 · 직업/서사 100% 일치!)
// ============================================================================
export const RECIPES = [
  // --- 🛡️ 전사 무기 계보 (8종) ---
  { mats:['iron_sword', 'r_whetstone'],                          res:'w_steel_spear' },
  { mats:['iron_sword', 'w_ice_staff'],                          res:'w_frost_sword' },
  { mats:['iron_sword', 'w_fire_staff'],                         res:'w_flame_gsword' },
  { mats:['iron_sword', 'w_steel_spear', 'r_chalice'],           res:'w_excalibur' },
  { mats:['w_steel_spear', 'w_lightning_ring'],                  res:'w_thunder_halberd' },
  { mats:['w_flame_gsword', 'w_ruby_staff', 'r_fafnir_scale'],   res:'w_dragon_gsword' },
  { mats:['w_frost_sword', 'w_frost_staff', 'r_ice_essence'],    res:'w_frostmourne' },
  { mats:['w_thunder_halberd', 'r_ancient_arrow', 'r_dragon_scale'], res:'w_sun_lance' },

  // --- 🪓 광전사 무기 계보 (5종) ---
  { mats:['w_hand_axe', 'r_venom_vial'],                         res:'w_battle_axe' },
  { mats:['w_wood_club', 'r_powder_keg'],                        res:'w_flame_club' },
  { mats:['w_wood_club', 'w_pebble'],                            res:'w_morningstar' },
  { mats:['w_morningstar', 'r_anvil'],                           res:'w_earth_hammer' },
  { mats:['w_earth_hammer', 'w_flame_club', 'r_fafnir_scale'],   res:'w_ragnarok' },

  // --- 🏹 궁수 무기 계보 (5종) ---
  { mats:['w_wood_bow', 'r_quiver'],                             res:'w_crossbow' },
  { mats:['w_crossbow', 'r_ancient_arrow'],                      res:'greatbow' },
  { mats:['w_slingshot', 'r_angel_feather', 'r_apple'],          res:'w_sylphid' },
  { mats:['greatbow', 'r_angel_feather', 'r_scope'],             res:'w_sky_longbow' },
  { mats:['w_sky_longbow', 'w_ruby_staff', 'r_quiver'],          res:'w_phoenix_bow' },

  // --- 🎯 투척 무기 계보 (5종) ---
  { mats:['w_boomerang', 'r_whetstone'],                         res:'w_whirl_boom' },
  { mats:['w_shuriken', 'r_venom_vial'],                         res:'w_viper_dagger' },
  { mats:['w_shuriken', 'w_thunder_orb'],                        res:'w_raikiri' },
  { mats:['w_whirl_boom', 'w_shuriken'],                         res:'w_chakram' },
  { mats:['w_chakram', 'w_shuriken', 'r_lonely_crown'],          res:'w_fuma_shuriken' },

  // --- 🔫 총잡이 무기 계보 (7종) ---
  { mats:['w_flint_pistol', 'r_coin'],                           res:'w_ace_spade' },
  { mats:['w_flint_pistol', 'r_powder_keg'],                     res:'w_blunderbuss' },
  { mats:['w_blunderbuss', 'w_flint_pistol'],                    res:'w_pump_shotgun' },
  { mats:['w_flint_pistol', 'r_gold_gear', 'r_scope'],           res:'w_peacemaker' },
  { mats:['w_pump_shotgun', 'r_scope'],                          res:'w_longinus' },
  { mats:['w_pump_shotgun', 'w_clock_turret', 'r_scope'],        res:'w_judge_gatling' },
  { mats:['w_longinus', 'w_flamethrower', 'r_resonance'],        res:'w_starfire_cannon' },

  // --- 🪄 마법사 무기 & 로브 계보 (11종) ---
  { mats:['w_apprentice_staff', 'r_powder_keg'],                 res:'w_fire_staff' },
  { mats:['w_apprentice_staff', 'r_rune_slab'],                  res:'w_ice_staff' },
  { mats:['w_apprentice_staff', 'r_venom_vial'],                 res:'w_vine_staff' },
  { mats:['w_cat_bell', 'r_chalice'],                            res:'w_bless_bell' },
  { mats:['w_fire_staff', 'r_fire_essence'],                     res:'w_ruby_staff' },
  { mats:['w_ice_staff', 'r_ice_essence'],                       res:'w_frost_staff' },
  { mats:['w_vine_staff', 'r_skull'],                            res:'w_skull_staff' },
  { mats:['w_thunder_orb', 'r_rune_slab', 'r_diamond'],          res:'w_arcana_ring' },
  { mats:['w_fire_staff', 'w_ice_staff', 'w_vine_staff'],        res:'r_archmage_robe' },
  { mats:['w_open_grimoire', 'w_bless_bell', 'r_observatory'],   res:'w_astral_scepter' },
  { mats:['w_astral_scepter', 'w_open_grimoire', 'r_observatory'], res:'w_arcana_orb' },

  // --- 🗡️ 암살자 무기 계보 (6종) ---
  { mats:['iron_sword', 'w_shuriken'],                           res:'w_scimitar' },
  { mats:['w_scimitar', 'w_viper_dagger'],                       res:'w_twin_daggers' },
  { mats:['w_twin_daggers', 'r_vamp_fang'],                      res:'w_blood_kiss' },
  { mats:['w_scimitar', 'r_whetstone'],                          res:'w_katana' },
  { mats:['w_katana', 'w_skull_staff'],                          res:'w_abyss_blade' },
  { mats:['w_abyss_blade', 'w_katana', 'w_skull_staff'],         res:'w_void_scythe' },

  // --- ⚙️ 공학자 무기 계보 (4종) ---
  { mats:['w_blunderbuss', 'r_fire_essence'],                    res:'w_flamethrower' },
  { mats:['w_blunderbuss', 'r_powder_keg'],                      res:'w_bronze_cannon' },
  { mats:['w_bronze_cannon', 'w_crossbow', 'r_powder_keg'],      res:'w_hwacha' },
  { mats:['w_clock_turret', 'w_bronze_cannon', 'r_resonance'],   res:'w_plasma_railgun' },

  // --- 🛡️ 직관적 석판 · 용 유물 · 초대형 성물 진화 (14종) ---
  { mats:['r_wood_shield', 'r_whetstone'],                       res:'r_iron_shield' },
  { mats:['r_iron_shield', 'r_pickaxe'],                         res:'r_earthshaker' },
  { mats:['r_earthshaker', 'r_chalice'],                         res:'r_dragon_scale' },
  { mats:['r_fire_essence', 'r_diamond'],                        res:'r_fafnir_scale' },
  { mats:['r_leather_boot', 'r_angel_feather'],                  res:'r_wing_boots' },
  { mats:['r_gold_compass', 'r_horseshoe'],                      res:'r_gold_gear' },
  { mats:['r_gold_gear', 'r_whetstone'],                         res:'r_ether_core' },
  { mats:['w_lightning_ring', 'r_gold_compass'],                 res:'r_mana_battery' },
  { mats:['r_elem_prism', 'r_mana_thread'],                      res:'r_philo_stone' },
  { mats:['r_chalice', 'r_blood_vial'],                          res:'r_vamp_fang' },
  { mats:['r_anvil', 'r_rune_slab'],                             res:'r_resonance' },
  { mats:['r_lonely_crown', 'r_diamond'],                        res:'r_greed_king' },
  { mats:['r_merc_contract', 'r_angel_feather'],                 res:'r_valhalla_flag' },
  { mats:['r_world_tree', 'r_chalice', 'r_dragon_scale'],        res:'r_yggdrasil' },

  // --- 🧪 기믹 유물 · 생산 · 경제 · 버프 조합 (25종) ---
  { mats:['r_life_seed', 'w_vine_staff'],                        res:'r_tree' },
  { mats:['r_tree', 'r_life_seed'],                              res:'r_world_tree' },
  { mats:['w_pebble', 'r_pickaxe'],                              res:'r_vein' },
  { mats:['r_vein', 'r_diamond'],                                res:'r_jeweler' },
  { mats:['r_egg', 'r_fire_essence'],                            res:'r_fried_egg', probRes:[{ id:'s_firebird', chance:0.20 }, { id:'r_fried_egg', chance:0.80 }] },
  { mats:['r_chicken', 'r_fire_essence', 'r_buldak'],            res:'s_phoenix' },
  { mats:['r_coin', 'r_coin', 'r_piggy_bank'],                   res:'r_fat_piggy' },
  { mats:['r_hourglass', 'r_skull'],                             res:'r_death_sentence' },
  { mats:['r_paper_pen', 'r_blood_vial'],                        res:'r_approved' },
  { mats:['r_death_sentence', 'r_approved'],                     res:'r_reaper_touch' },
  { mats:['r_approved', 'r_lonely_crown'],                       res:'r_decree' },
  { mats:['r_magnet', 'r_gold_compass'],                         res:'r_broken_compass' },
  { mats:['r_broken_compass', 'r_magnet'],                       res:'r_blackhole' },
  { mats:['r_ice_essence', 'r_bean'],                            res:'r_americano' },
  { mats:['r_chili', 'r_fire_essence'],                          res:'r_buldak' },
  { mats:['r_americano', 'r_life_seed'],                         res:'r_stimulant' },
  { mats:['r_dice', 'r_magnet'],                                 res:'r_loaded_dice' },
  { mats:['r_coin', 'r_dice'],                                   res:'r_gambler_coin' },
  { mats:['w_pebble', 'r_powder_keg'],                           res:'r_bomb_pouch' },
  { mats:['r_iron_shield', 'r_chalice'],                         res:'r_mirror_shield' },
  { mats:['w_pebble', 'w_shuriken', 'r_paper_pen'],              res:'r_rps' },
  { mats:['r_paper_pen', 'r_venom_vial'],                        res:'r_contract_kill' },
  { mats:['r_paper_pen', 'r_coin'],                              res:'r_merc_contract' },
  { mats:['r_merc_contract', 'r_blood_vial'],                    res:'r_blood_contract' },
  { mats:['r_merc_contract', 'r_fat_piggy'],                     res:'r_guild_master' },
  { mats:['r_grimoire_relic', 'r_paper_pen'],                    res:'r_copier' },
  { mats:['r_coin', 'r_magnet'],                                 res:'r_vending_fish' },
  { mats:['r_fried_egg', 'r_apple'],                             res:'r_breakfast' },
  { mats:['r_apple', 'w_wood_bow', 'r_lonely_crown'],            res:'r_archer_mark' },

  // --- 🤝 동료 소환 & 6인 다단계 전직 트리 (14종) ---
  { mats:['r_iron_helm', 'r_wood_shield', 'iron_sword'],         res:'s_adventurer' },
  { mats:['s_adventurer', 'w_steel_spear'],                      res:'s_knight' },
  { mats:['s_adventurer', 'r_archer_mark'],                      res:'s_grand_archer' },
  { mats:['w_apprentice_staff', 'r_rune_slab', 'r_paper_pen'],   res:'s_apprentice_mage' },
  { mats:['s_apprentice_mage', 'r_grimoire_relic'],              res:'s_archmage' },
  { mats:['s_apprentice_mage', 'w_skull_staff'],                 res:'s_necromancer' },
  { mats:['w_viper_dagger', 'r_wood_shield', 'r_venom_vial'],    res:'s_rogue' },
  { mats:['s_rogue', 'w_twin_daggers'],                          res:'s_assassin' },
  { mats:['r_chalice', 'w_wood_club', 'r_wood_shield'],          res:'s_cleric' },
  { mats:['s_cleric', 'r_iron_shield'],                          res:'s_paladin' },
  { mats:['w_hand_axe', 'r_iron_helm', 'r_fire_essence'],        res:'s_berserker' },
  { mats:['s_berserker', 'w_battle_axe'],                        res:'s_berserker_lord' },
  { mats:['w_flint_pistol', 'r_scope', 'r_coin'],                res:'s_gunslinger' },
  { mats:['s_gunslinger', 'r_scope'],                            res:'s_sheriff' }
];

export const ENEMY_TYPES = {
  // 초원 & 기본 몬스터
  slime:         { name:'초원 슬라임',       hp:34,  spd:34, dmg:6,  r:9,  gold:2, ranged:false, isBoss:false, frames:['slime_1', 'slime_2'], eliteFrame:'elite_slime' },
  bat:           { name:'동굴 박쥐',         hp:24,  spd:54, dmg:5,  r:8,  gold:2, ranged:false, isBoss:false, frames:['bat_open', 'bat_closed'], eliteFrame:'elite_bat' },
  boar:          { name:'뿔멧돼지',          hp:56,  spd:42, dmg:10, r:11, gold:3, ranged:false, isBoss:false, frames:['boar_1'], eliteFrame:'elite_boar' },
  skeleton:      { name:'해골 전사',         hp:42,  spd:34, dmg:8,  r:10, gold:3, ranged:true,  isBoss:false, frames:['skeleton_1', 'skeleton_2'], eliteFrame:'elite_skeleton' },
  goblin:        { name:'고블린 약탈자',     hp:46,  spd:48, dmg:9,  r:10, gold:3, ranged:false, isBoss:false, frames:['goblin_1', 'goblin_2'], eliteFrame:'elite_goblin' },
  goblin_archer: { name:'고블린 궁수',       hp:36,  spd:40, dmg:8,  r:9,  gold:3, ranged:true,  isBoss:false, frames:['goblin_archer'], eliteFrame:'elite_goblin' },
  goblin_shaman: { name:'고블린 주술사',     hp:44,  spd:36, dmg:10, r:10, gold:4, ranged:true,  isBoss:false, frames:['goblin_shaman'], eliteFrame:'elite_goblin' },
  skeleton_lich: { name:'해골 리치',         hp:58,  spd:32, dmg:12, r:11, gold:5, ranged:true,  isBoss:false, frames:['skeleton_lich'], eliteFrame:'elite_skeleton' },
  // 사막 바이옴 (6~10W)
  scorpion:      { name:'사막 전갈',         hp:48,  spd:56, dmg:10, r:10, gold:4, ranged:false, isBoss:false, frames:['scorpion'], eliteFrame:'elite_mummy' },
  mummy:         { name:'선인장 미라',       hp:68,  spd:30, dmg:11, r:11, gold:4, ranged:false, isBoss:false, frames:['mummy'], eliteFrame:'elite_mummy' },
  // 화산 바이옴 (11~15W)
  fire_bat:      { name:'화염 박쥐',         hp:46,  spd:62, dmg:12, r:9,  gold:4, ranged:false, isBoss:false, frames:['fire_bat'], eliteFrame:'elite_bat' },
  lava_golem:    { name:'용암 골렘',         hp:92,  spd:28, dmg:15, r:13, gold:6, ranged:false, isBoss:false, frames:['lava_golem'], eliteFrame:'elite_golem' },
  // 심연 바이옴 (16~20W)
  abyss_eye:     { name:'심연의 눈알',       hp:58,  spd:44, dmg:14, r:10, gold:5, ranged:true,  isBoss:false, frames:['abyss_eye'], eliteFrame:'elite_demon' },
  dark_knight:   { name:'암흑 기사',         hp:98,  spd:44, dmg:16, r:12, gold:6, ranged:false, isBoss:false, frames:['dark_knight'], eliteFrame:'elite_demon' },
  // 특수 보물 몬스터 (골드 피버 & 깜짝 출현)
  gold_goblin:   { name:'황금 보물 고블린',  hp:38,  spd:64, dmg:4,  r:9,  gold:8, ranged:false, isBoss:false, frames:['gold_goblin'], eliteFrame:'gold_goblin' },
  // 4대 바이옴 보스 (5W / 10W / 15W / 20W)
  boss_slime:    { name:'킹 슬라임',         hp:420, spd:32, dmg:12, r:19, gold:12, ranged:true, isBoss:true,  frames:['boss_slime'] },
  boss_anubis:   { name:'사막의 신 아누비스',hp:500, spd:36, dmg:14, r:19, gold:15, ranged:true, isBoss:true,  frames:['boss_anubis'] },
  boss_ifrit:    { name:'화염 군주 이프리트',hp:560, spd:40, dmg:16, r:20, gold:18, ranged:true, isBoss:true,  frames:['boss_ifrit'] },
  boss_mage:     { name:'심연의 대마법사',   hp:640, spd:38, dmg:18, r:20, gold:22, ranged:true, isBoss:true,  frames:['boss_mage'] }
};

// 몬스터 도감 전용 엘리트 변종 8종 메타데이터
export const ELITE_CODEX_LIST = [
  { id:'elite_slime',    name:'왕관 슬라임',   base:'slime',    desc:'체력 2.8배 · 처치 시 100% 대량 골드 드랍. 초원 웨이브의 정예 슬라임입니다.' },
  { id:'elite_bat',      name:'뱀파이어 박쥐', base:'bat',      desc:'빠른 속도로 접근하는 정예 박쥐입니다. 처치 시 확정 골드를 드랍합니다.' },
  { id:'elite_boar',     name:'화염 멧돼지',   base:'boar',     desc:'강력한 돌진을 펼치는 정예 멧돼지입니다. 빨간 예고선을 피해 회피하세요.' },
  { id:'elite_goblin',   name:'중갑 고블린',   base:'goblin',   desc:'단단한 갑옷을 두른 정예 고블린입니다. 처치 시 골드 보상이 2.5배입니다.' },
  { id:'elite_skeleton', name:'화염검 해골',   base:'skeleton', desc:'원거리 탄막을 빠르게 발사하는 정예 언데드입니다.' },
  { id:'elite_mummy',    name:'파라오 미라',   base:'mummy',    desc:'사막 유적의 고대 정예 미라입니다. 높은 체력으로 진형을 압박합니다.' },
  { id:'elite_golem',    name:'망치 용암골렘', base:'lava_golem',desc:'화산 분지의 거대 정예 골렘입니다. 넉백 저항과 높은 체력을 가집니다.' },
  { id:'elite_demon',    name:'심연 악마군주', base:'dark_knight',desc:'심연 성채의 최상위 정예 몬스터입니다. 높은 공격력에 주의하세요.' }
];

// 신화 상한 검사 헬퍼 (무기 최대 2개 / 소환 동료·성물 무제한)
function isMythicCapReached(resDef, ownedMythicInfo) {
  if (!resDef || resDef.tier !== 'mythic') return false;
  if (typeof ownedMythicInfo === 'number') {
    return resDef.type === 'weapon' && ownedMythicInfo >= MAX_MYTHICS_PER_RUN;
  }
  if (ownedMythicInfo && typeof ownedMythicInfo === 'object') {
    if (resDef.type === 'weapon') return (ownedMythicInfo.weapons || 0) >= MAX_MYTHIC_WEAPONS;
    return false;
  }
  return false;
}

export function evaluateRecipeMatch(itemA, itemB, ownedMythicInfo = 0, ownedEntries = []) {
  if (!itemA || !itemB || !ITEMS_BY_ID[itemA.id] || !ITEMS_BY_ID[itemB.id]) return null;

  for (const rec of RECIPES) {
    const resDef = ITEMS_BY_ID[rec.res];
    if (!resDef) continue;
    const isMythic = resDef.tier === 'mythic';
    if (isMythic && isMythicCapReached(resDef, ownedMythicInfo)) continue;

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

export function findRecipeMaterials(rec, ownedEntries = [], ownedMythicInfo = 0) {
  if (!rec || !ITEMS_BY_ID[rec.res]) return null;
  const resDef = ITEMS_BY_ID[rec.res];
  const isMythic = resDef.tier === 'mythic';
  if (isMythic && isMythicCapReached(resDef, ownedMythicInfo)) return null;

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