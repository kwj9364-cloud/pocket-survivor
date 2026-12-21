// ============================================================================
// js/data.js - v10.10 게임 상수 · 시너지 · 캐릭터 · 아이템 · 조합표 · 몬스터 데이터
// ============================================================================

export const MAX_WAVES = 20;
export const START_GOLD = 14;
export const START_POP = 8;
export const MAX_MYTHIC_WEAPONS = 2;
export const MAX_MYTHIC_ALLIES = 2;

export const SAVE_KEY = 'pocket_survivor_save_v10';
export const SAVE_SCHEMA_VERSION = 110;

// 7대 원소 속성 태그
export const ELEMENT_TAGS = {
  화염: { icon: '🔥', color: '#f97316', desc: '적에게 화상을 부여해 3초간 지속 화염 피해를 줍니다.' },
  빙결: { icon: '❄️', color: '#38bdf8', desc: '적을 2.5초간 둔화(이동속도 -35%)시킵니다.' },
  번개: { icon: '⚡', color: '#facc15', desc: '인접한 적에게 연쇄 전격 피해를 줍니다.' },
  독:   { icon: '☠️', color: '#22c55e', desc: '3초간 중독 피해를 주며 적이 받는 모든 피해가 +10% 증가합니다.' },
  출혈: { icon: '🩸', color: '#ef4444', desc: '3초간 출혈 피해를 주며 해당 적에 대한 치명타 확률이 +15% 증가합니다.' },
  신성: { icon: '✨', color: '#fef08a', desc: '언데드/보스에게 강한 빛의 일격을 가합니다.' },
  공허: { icon: '🌀', color: '#a855f7', desc: '방어력을 무시하고 적을 끌어당기거나 관통합니다.' }
};

// v10.10 엘리트 몬스터 3종 오라 기믹
export const ELITE_AURAS = {
  swift: { id: 'swift', name: '신속', icon: '💨', color: '#38bdf8', desc: '이동속도 +35%' },
  regen: { id: 'regen', name: '재생', icon: '💚', color: '#4ade80', desc: '초당 최대체력 2.5% 회복' },
  split: { id: 'split', name: '분열', icon: '🟣', color: '#c084fc', desc: '처치 시 일반 몬스터 2마리 분열' }
};

// 4대 바이옴 정의 (5웨이브 단위 전환)
export const BIOMES = [
  {
    id: 'grass', name: '초원 투기장', icon: '🌿', gimmick: '기본 평원',
    bossId: 'boss_slime', bossName: '킹 슬라임',
    g1: '#354d2b', g2: '#2d4224', wall: '#5c4632', wallLo: '#1c1511'
  },
  {
    id: 'desert', name: '사막 유적', icon: '🏜️', gimmick: '모래바람 & 원거리 압박',
    bossId: 'boss_anubis', bossName: '아누비스',
    g1: '#8c6d43', g2: '#7a5d36', wall: '#b08954', wallLo: '#2b2013'
  },
  {
    id: 'volcano', name: '화산 분지', icon: '🌋', gimmick: '고체력 정예 & 화염 돌진',
    bossId: 'boss_ifrit', bossName: '이프리트',
    g1: '#42221c', g2: '#331914', wall: '#8f3a24', wallLo: '#1a0c0a'
  },
  {
    id: 'abyss', name: '심연 성채', icon: '🌌', gimmick: '탄막 지옥 & 최종 결전',
    bossId: 'boss_mage', bossName: '심연의 대마법사',
    g1: '#231b33', g2: '#1a1426', wall: '#5b3c8a', wallLo: '#100c18'
  }
];

// 12대 시너지 정의
export const SYNERGIES = {
  '전사':   { icon: '🛡️', bonus: ['최대체력 +30 · 방어력 +2 · 공격력 +12%', '최대체력 +70 · 방어력 +5 · [기믹] 피격 시 주변 충격파 반격'] },
  '광전사': { icon: '🪓', bonus: ['공격력 +15% · 흡혈 +5%', '공격력 +35% · 흡혈 +10% · [기믹] 잃은 체력 1%당 공격력 +0.6%'] },
  '궁수':   { icon: '🏹', bonus: ['사거리 +15% · 관통 +1', '사거리 +30% · 관통 +2 · [기믹] 원거리 타격 시 추가 화살 연사'] },
  '투척':   { icon: '🪃', bonus: ['공속 +15% · 투사체 속도 +20%', '공속 +30% · [기믹] 투척 무기 30% 확률로 2연속 투척'] },
  '총잡이': { icon: '🔫', bonus: ['공속 +15% · 투사체 +1', '공속 +30% · 투사체 +1 · [기믹] 4번째 사격마다 확정 치명타 탄환'] },
  '마법사': { icon: '🔮', bonus: ['범위 +20% · 원소 피해 +18%', '범위 +40% · 원소 피해 +40% · [기믹] 원소 타격 시 연쇄 폭발'] },
  '암살자': { icon: '🗡️', bonus: ['치명타 +15% · 이속 +12%', '치명타 +30% · 치명피해 +50% · [기믹] 처치 시 2초간 공속 가속'] },
  '공학자': { icon: '⚙️', bonus: ['공속 +15% · 범위 +15%', '공속 +30% · 범위 +15% · [기믹] 주기적 자동 포탑 레이저 지원'] },
  '용병':   { icon: '⚔️', bonus: ['동료 공격력 +20% · 동료 공속 +15%', '동료 공격력 +45% · 동료 치명타 +15% · [기믹] 동료 공격 시 광역 참격'] },
  '생산':   { icon: '🌾', bonus: ['산출물 판매가 +25% · 최대체력 +20', '산출물 판매가 +50% · [기믹] 매 웨이브 35% 확률로 산출물 +1 추가 생산'] },
  '음식':   { icon: '🍱', bonus: ['최대체력 +25 · 웨이브 회복 +10', '최대체력 +55 · 웨이브 회복 +20 · [기믹] 전투 시작 8초간 공속·이속 +20%'] },
  '상인':   { icon: '💰', bonus: ['전투 골드 +15% · 리롤 -1G', '전투 골드 +30% · 리롤 -1G · [기믹] 매 웨이브 보유 골드 10% 이자 (최대 +12G)'] }
};

// 경제 리밸런싱: 인구수 증설 비용 현실화 (14 + wave*6)
export function calcPopUpgradeCost(wave = 1) {
  return 14 + Math.max(1, wave) * 6;
}

// 자유 배치 진형판 토큰 크기 계산 (회전 반영)
export function getFreeItemDims(shape = '1x1', rot = 0) {
  const base = {
    '1x1': { w: 46, h: 46 },
    '1x2': { w: 46, h: 82 },
    '2x1': { w: 82, h: 46 },
    '1x3': { w: 46, h: 112 },
    '3x1': { w: 112, h: 46 },
    '2x2': { w: 78, h: 78 },
    'L':   { w: 78, h: 78 }
  }[shape] || { w: 46, h: 46 };
  return (rot % 2 === 1) ? { w: base.h, h: base.w } : base;
}

// 등급별 색상 및 상점 가격표
export const TIERS = {
  common:    { name: '일반',   cls: 'tier-common',    badge: 'bg-stone-600 text-white',  wCost: 5,  rCost: 5,  rank: 1 },
  rare:      { name: '희귀',   cls: 'tier-rare',      badge: 'bg-blue-600 text-white',   wCost: 9,  rCost: 8,  rank: 2 },
  unique:    { name: '유니크', cls: 'tier-unique',    badge: 'bg-purple-700 text-white', wCost: 15, rCost: 13, rank: 3 },
  legendary: { name: '전설',   cls: 'tier-legendary', badge: 'bg-amber-600 text-white',  wCost: 24, rCost: 20, rank: 4 },
  mythic:    { name: '신화',   cls: 'tier-mythic',    badge: 'bg-rose-600 text-white',   wCost: 36, rCost: 32, rank: 5 }
};

// 플레이어블 캐릭터 3종
export const CHARACTERS = [
  {
    id: 'adventurer', name: '모험가', sub: '밸런스 · 골드 +15%',
    spriteKey: 'adventurer_idle',
    hp: 105, spd: 112, armor: 1, critBonus: 0.05, goldMult: 1.15, meleeMult: 1.0, rangeMult: 1.0,
    startItems: ['iron_sword', 'r_whetstone'],
    desc: '근접과 원거리 모두 능숙하며 전투 골드 획득량이 +15% 증가합니다.'
  },
  {
    id: 'knight', name: '기사', sub: '근접 특화 · 방어 +3',
    spriteKey: 'knight',
    hp: 135, spd: 102, armor: 3, critBonus: 0.02, goldMult: 1.0, meleeMult: 1.20, rangeMult: 0.90,
    startItems: ['w_hand_axe', 'r_wood_shield'],
    desc: '높은 체력과 방어력을 지니며 근접 무기 피해량이 +20% 증가합니다.'
  },
  {
    id: 'ranger', name: '레인저', sub: '원거리 특화 · 치명 +10%',
    spriteKey: 'ranger',
    hp: 90, spd: 122, armor: 0, critBonus: 0.10, goldMult: 1.0, meleeMult: 0.90, rangeMult: 1.18,
    startItems: ['w_wood_bow', 'r_quiver'],
    desc: '빠른 기동력과 높은 치명타로 원거리 무기 피해량이 +18% 증가합니다.'
  }
];

// ============================================================================
// 무기 목록 (WEAPONS_LIST)
// v10.10 긴급수정: 원샷 완화 데미지 하향 + 일반·희귀 근접 사거리(rng) 대폭 축소
// ============================================================================
const RAW_WEAPONS = [
  // [id, name, tier, cls, elem, style, shape, popCost, dmg, cd, rng, extra]
  ['iron_sword',         '철검',             'common',    '전사',   'none', 'melee',  '1x2', 1, 13, 0.78, 48,  { sprite: 'slash', desc: '안정적인 기본 근접 검. 다양한 상위 검의 핵심 재료.' }],
  ['w_wood_club',        '나무 몽둥이',       'common',    '광전사', 'none', 'melee',  '1x2', 1, 16, 0.95, 46,  { sprite: 'shockwave', knock: 1.5, desc: '적을 강하게 밀쳐내는 묵직한 몽둥이.' }],
  ['w_hand_axe',         '손도끼',           'common',    '광전사', '출혈', 'melee',  '1x1', 1, 14, 0.82, 44,  { sprite: 'slash', desc: '짧고 빠르게 휘둘러 출혈을 유발하는 손도끼.' }],
  ['w_battle_axe',       '전투 도끼',         'rare',      '광전사', '출혈', 'melee',  '2x2', 2, 28, 1.10, 58,  { sprite: 'slash', desc: '넓은 반경을 강하게 베어 출혈 피해를 줍니다.' }],
  ['w_scimitar',         '시미터',           'rare',      '암살자', '출혈', 'melee',  '1x2', 1, 18, 0.58, 52,  { sprite: 'slash', critBonus: 0.12, desc: '빠른 공격 속도와 높은 치명타의 곡도.' }],
  ['w_viper_dagger',     '독사 단검',         'common',    '암살자', '독',   'melee',  '1x1', 1, 10, 0.45, 40,  { sprite: 'slash', critBonus: 0.10, desc: '매우 빠르게 찔러 중독을 누적시키는 단검.' }],
  ['w_wood_bow',         '나무 활',           'common',    '궁수',   'none', 'ranged', '1x2', 1, 13, 0.76, 225, { sprite: 'arrow', spd: 260, desc: '원거리에서 화살을 발사하는 기본 활.' }],
  ['greatbow',           '장궁',             'rare',      '궁수',   'none', 'ranged', '1x3', 2, 26, 0.98, 290, { sprite: 'great_arrow', spd: 320, pierce: 2, desc: '긴 사거리와 관통력을 지닌 대형 활.' }],
  ['w_slingshot',        '새총',             'common',    '투척',   'none', 'ranged', '1x1', 1, 10, 0.56, 185, { sprite: 'pebble', spd: 240, desc: '가볍고 빠르게 돌을 날리는 투척 무기.' }],
  ['w_pebble',           '조약돌',           'common',    '투척',   'none', 'ranged', '1x1', 1, 8,  0.48, 170, { sprite: 'pebble', spd: 230, projCount: 2, desc: '작은 돌멩이 2개를 동시에 투척합니다.' }],
  ['w_shuriken',         '표창',             'rare',      '투척',   '출혈', 'ranged', '1x1', 1, 12, 0.52, 200, { sprite: 'shuriken', spd: 280, projCount: 2, pierce: 1, desc: '적들을 관통하며 출혈을 남기는 표창 2개 투척.' }],
  ['w_boomerang',        '부메랑',           'rare',      '투척',   'none', 'ranged', '1x2', 1, 17, 0.80, 210, { sprite: 'boomerang', spd: 250, pierce: 3, desc: '다수의 적을 관통하며 회전하는 부메랑.' }],
  ['w_flint_pistol',     '부싯돌 권총',       'common',    '총잡이', '화염', 'ranged', '1x1', 1, 14, 0.72, 205, { sprite: 'bullet', spd: 310, desc: '화약 탄환을 발사하는 기본 권총.' }],
  ['w_apprentice_staff', '견습 지팡이',       'common',    '마법사', '공허', 'ranged', '1x2', 1, 12, 0.80, 210, { sprite: 'arcane', spd: 230, explode: 26, desc: '적중 시 작은 비전 폭발을 일으키는 지팡이.' }],
  ['w_fire_staff',       '화염 지팡이',       'rare',      '마법사', '화염', 'ranged', '1x2', 2, 21, 0.95, 225, { sprite: 'fire', spd: 235, explode: 42, desc: '적중 시 화염구 폭발과 화상을 남깁니다.' }],
  ['w_ice_staff',        '빙결 지팡이',       'rare',      '마법사', '빙결', 'ranged', '1x2', 2, 18, 0.88, 225, { sprite: 'ice', spd: 245, explode: 36, desc: '적들을 얼어붙게 만드는 서리 마법 지팡이.' }],
  ['w_cat_bell',         '고양이 방울',       'rare',      '상인',   '신성', 'chain',  '1x1', 1, 14, 0.68, 215, { sprite: 'orbital', chainCount: 2, desc: '행운의 방울 소리가 적 2명에게 연쇄 타격합니다.' }],

  // === 진화 · 유니크 / 전설 / 신화 무기 ===
  ['w_frost_sword',      '서리검',           'unique',    '전사',   '빙결', 'melee',  '1x2', 2, 34, 0.72, 68,  { sprite: 'slash', evoOnly: true, chillCritBonus: 0.35, desc: '적중 시 빙결을 부여하고 빙결된 적에게 치명 피해 +35%.' }],
  ['w_flame_gsword',     '화염 대검',         'unique',    '전사',   '화염', 'melee',  '1x3', 2, 44, 0.92, 76,  { sprite: 'slash', evoOnly: true, explode: 42, desc: '거대한 화염 검기로 광역 화상 폭발을 일으킵니다.' }],
  ['w_dragon_gsword',    '드래곤 슬레이어',   'legendary', '광전사', '화염', 'melee',  '1x3', 3, 74, 1.05, 86,  { sprite: 'shockwave', evoOnly: true, explode: 52, desc: '용의 화염을 두른 대검. 보스에게 막대한 피해를 줍니다.' }],
  ['w_peacemaker',       '피스메이커',       'unique',    '총잡이', '화염', 'ranged', '1x2', 2, 37, 0.56, 255, { sprite: 'peacemaker', spd: 370, projCount: 2, evoOnly: true, desc: '이중 화력 탄환을 고속 연사하는 전설의 리볼버.' }],
  ['w_arcana_ring',      '링 오브 아르카나', 'unique',    '마법사', '번개', 'chain',  '1x1', 2, 29, 0.64, 245, { sprite: 'orbital', chainCount: 4, evoOnly: true, desc: '플레이어 주위를 회전하며 적 4명에게 비전 번개 아크를 연쇄 연결합니다.' }],
  ['w_raikiri',          '뇌절',             'legendary', '암살자', '번개', 'chain',  '1x2', 2, 54, 0.50, 240, { sprite: 'bolt', chainCount: 5, critBonus: 0.20, evoOnly: true, desc: '번개를 가르는 신검. 초고속 연쇄 번개 아크 5연타!' }],
  ['w_blood_kiss',       '핏빛 입맞춤',       'legendary', '암살자', '출혈', 'melee',  '1x2', 2, 48, 0.46, 68,  { sprite: 'slash', critBonus: 0.22, vamp: 0.12, evoOnly: true, desc: '치명적인 출혈과 흡혈을 동시에 일으키는 흡혈귀의 쌍검.' }],
  ['w_excalibur',        '엑스칼리버',       'mythic',    '전사',   '신성', 'melee',  '1x3', 3, 105, 0.72, 98,  { sprite: 'shockwave', explode: 60, evoOnly: true, desc: '[신화] 3번째 공격마다 성검의 심판 빛기둥 + 맞춘 적당 HP 회복!' }],
  ['w_frostmourne',      '서리한',           'mythic',    '전사',   '빙결', 'melee',  '1x3', 3, 98, 0.74, 94,  { sprite: 'slash', explode: 54, chillCritBonus: 0.60, evoOnly: true, desc: '[신화] 적중 시 1.5초 완전 빙결! 얼어붙은 적 처치 시 얼음 가시 6방향 파쇄!' }],
  ['w_phoenix_bow',      '불사조의 활',       'mythic',    '궁수',   '화염', 'ranged', '1x3', 3, 80, 0.68, 320, { sprite: 'phoenix', spd: 350, projCount: 3, pierce: 3, explode: 48, evoOnly: true, desc: '[신화] 불사조 3연사 + 전투당 1회 사망 방지 40% 체력 부활 대폭발!' }],
  ['w_void_scythe',      '공허의 낫',         'mythic',    '마법사', '공허', 'ranged', '2x2', 3, 90, 0.76, 260, { sprite: 'void', spd: 260, projCount: 2, pierce: 4, explode: 54, evoOnly: true, desc: '[신화] 공허 회전 낫이 3회 적중/소멸 시 주변 적을 끌어당기는 미니 블랙홀 생성!' }]
];

export const WEAPONS_LIST = RAW_WEAPONS.map(([id, name, tier, cls, elem, style, shape, popCost, dmg, cd, rng, extra = {}]) => ({
  id, name, type: 'weapon', tier, cls, elem, style, shape, popCost, dmg, cd, rng, ...extra
}));

// ============================================================================
// 석판 · 유물 · 생산 · 용병 목록 (RELICS_LIST)
// ============================================================================
const RAW_RELICS = [
  // [id, name, tier, cls, dirType, dirSym, stat, dirBuff, desc, extra]
  // === 방향성 석판 (shopCat: 'slab') ===
  ['r_whetstone',     '숫돌 석판',       'common',    '전사',   'up',    '↑', { dmgPct: 0.04 },          { dmgPct: 0.22 },                    '위쪽 무기 공격력 +22% 증폭', { shopCat: 'slab', shape: '1x1', popCost: 1 }],
  ['r_anvil',         '모루 석판',       'rare',      '전사',   'up',    '↑', { armor: 2 },              { dmgPct: 0.30, onlyMelee: true },   '위쪽 근접 무기 공격력 +30% 증폭 · 방어 +2', { shopCat: 'slab', shape: '1x1', popCost: 1 }],
  ['r_quiver',        '화살통 석판',     'common',    '궁수',   'lr',    '↔', { rngPct: 0.08 },          { cdrPct: 0.18, onlyRanged: true },  '좌우 원거리 무기 공속 +18% · 사거리 +8%', { shopCat: 'slab', shape: '1x1', popCost: 1 }],
  ['r_scope',         '조준경 석판',     'rare',      '총잡이', 'lr',    '↔', { crit: 0.06 },            { crit: 0.20, onlyRanged: true },    '좌우 원거리 무기 치명타 +20%', { shopCat: 'slab', shape: '1x1', popCost: 1 }],
  ['r_rune_slab',     '룬 공명 석판',    'rare',      '마법사', 'cross', '✚', { elemDmgPct: 0.10 },      { dmgPct: 0.18, cdrPct: 0.10 },      '상하좌우 무기 공격력 +18%, 공속 +10%', { shopCat: 'slab', shape: '1x1', popCost: 1, maxTargets: 4 }],
  ['r_mana_battery',  '마나 배터리',     'common',    '공학자', 'cross', '✚', { cdrPct: 0.05 },          { cdrPct: 0.16 },                    '상하좌우 무기 공속 +16%', { shopCat: 'slab', shape: '1x1', popCost: 1, maxTargets: 4 }],
  ['r_mana_thread',   '마력 증폭실',     'unique',    '공학자', 'cross', '✚', { aoePct: 0.12 },          { ampRelic: 1.45 },                  '인접한 다른 석판의 버프 효율 1.45배 증폭!', { shopCat: 'slab', shape: '1x1', popCost: 1, maxTargets: 4 }],
  ['r_ancient_arrow', '고대 화살촉',     'unique',    '궁수',   'lr',    '↔', { pierce: 1 },             { pierce: 1, dmgPct: 0.24, onlyRanged: true }, '좌우 원거리 무기 관통 +1 · 공격력 +24%', { shopCat: 'slab', shape: '1x1', popCost: 1 }],
  ['r_elem_prism',    '원소 프리즘',     'unique',    '마법사', 'diag',  '✕', { elemDmgPct: 0.18 },      { dmgPct: 0.26, crit: 0.12 },        '대각선 무기 공격력 +26% · 치명 +12%', { shopCat: 'slab', shape: '1x1', popCost: 1, maxTargets: 4 }],
  ['r_aether_core',   '에테르 경량 코어','unique',    '공학자', 'cross', '✚', { spdPct: 0.08 },          { popDiscount: true, cdrPct: 0.12 }, '상하좌우 밀착 장비의 인구수 -1 할인 & 공속 +12%', { shopCat: 'slab', shape: '1x1', popCost: 1, maxTargets: 2 }],
  ['r_philo_stone',   '현자의 돌',       'legendary', '마법사', 'ring8', '✳', { elemDmgPct: 0.25 },      { philoAmp: true, dmgPct: 0.22 },    '주변 8칸 무기의 원소 상태이상(화상·빙결·독·출혈) 위력/지속 2배!', { shopCat: 'slab', shape: '1x1', popCost: 2, maxTargets: 6 }],
  ['r_yggdrasil',     '세계수의 가지',   'legendary', '생산',   'ring8', '✳', { maxHp: 45, waveHeal: 15 }, { dmgPct: 0.24, vamp: 0.06 },      '주변 8칸 무기/동료 공격력 +24%, 흡혈 +6%', { shopCat: 'slab', shape: '1x2', popCost: 2, maxTargets: 6 }],

  // === 일반/희귀 스탯·재료·생산·경제 유물 (shopCat: 'special') ===
  ['r_wood_shield',   '나무 방패',       'common',    '전사',   'none',  '',  { maxHp: 20, armor: 2 },   null, '최대체력 +20, 방어력 +2', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_iron_shield',   '철 방패',         'rare',      '전사',   'none',  '',  { maxHp: 38, armor: 4 },   null, '최대체력 +38, 방어력 +4', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_mirror_shield', '거울 방패',       'unique',    '전사',   'none',  '',  { maxHp: 45, armor: 5, crit: 0.08 }, null, '최대체력 +45, 방어 +5, 치명 +8%', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_iron_helm',     '철 투구',         'common',    '전사',   'none',  '',  { maxHp: 24, armor: 1 },   null, '최대체력 +24, 방어력 +1', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_leather_boot',  '가죽 장화',       'common',    '암살자', 'none',  '',  { spdPct: 0.12 },          null, '이동속도 +12%', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_wing_boots',    '날개 장화',       'unique',    '암살자', 'none',  '',  { spdPct: 0.24, cdrPct: 0.12 }, null, '이동속도 +24%, 공속 +12%', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_powder_keg',    '화약통',          'common',    '총잡이', 'none',  '',  { aoePct: 0.15, dmgPct: 0.08 }, null, '폭발 범위 +15%, 공격력 +8%', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_venom_vial',    '맹독 병',         'common',    '암살자', 'none',  '',  { elemDmgPct: 0.14, crit: 0.05 }, null, '원소 피해 +14%, 치명 +5%', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_fire_essence',  '화염 정수',       'rare',      '마법사', 'none',  '',  { elemDmgPct: 0.18, dmgPct: 0.08 }, null, '화염 진화의 핵심 재료 · 원소 피해 +18%', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_ice_essence',   '빙결 정수',       'rare',      '마법사', 'none',  '',  { elemDmgPct: 0.18, cdrPct: 0.08 }, null, '빙결 진화의 핵심 재료 · 공속 +8%', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_angel_feather', '천사의 깃털',     'unique',    '용병',   'none',  '',  { spdPct: 0.14, waveHeal: 12 }, null, '웨이브 회복 +12 · 이속 +14%', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_life_seed',     '생명의 씨앗',     'common',    '생산',   'none',  '',  { maxHp: 18, waveHeal: 8 }, null, '최대체력 +18, 매 웨이브 체력 +8 회복', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_chalice',       '피의 성배',       'rare',      '광전사', 'none',  '',  { vamp: 0.07, maxHp: 20 }, null, '모든 공격 흡혈 +7%, 최대체력 +20', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_magnet',        '자석',            'common',    '공학자', 'none',  '',  { luck: 0.05 },            null, '드랍 코인·고기 흡수 범위 대폭 증가 (★상승 시 범위 확대)', { shopCat: 'special', gimmick: 'magnet', shape: '1x1', popCost: 1 }],
  ['r_coin',          '행운의 동전',     'common',    '상인',   'none',  '',  { goldPct: 0.12, waveGold: 2 }, null, '전투 골드 +12%, 매 웨이브 +2G', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_diamond',       '다이아몬드',      'rare',      '상인',   'none',  '',  { goldPct: 0.18, dmgPct: 0.08 }, null, '전투 골드 +18% · 고급 경제 진화 재료', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_pickaxe',       '곡괭이',          'common',    '생산',   'none',  '',  { dmgPct: 0.06 },          null, '[생산] 매 웨이브 동전 또는 다이아몬드 채굴', { shopCat: 'special', produces: ['r_coin', 'r_diamond'], prodWeights: [0.8, 0.2], shape: '1x1', popCost: 1 }],
  ['r_clover',        '네잎클로버',      'common',    '상인',   'none',  '',  { luck: 0.12, crit: 0.06 }, null, '행운 +12%, 치명타 +6%', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_horseshoe',     '행운의 편자',     'common',    '상인',   'none',  '',  { luck: 0.10, spdPct: 0.08 }, null, '행운 +10%, 이속 +8%', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_dice',          '주사위',          'common',    '상인',   'none',  '',  { luck: 0.10, crit: 0.05 }, null, '행운 +10%, 치명 +5% · 도박 진화 재료', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_piggy_bank',    '돼지저금통',      'common',    '상인',   'none',  '',  { waveGold: 4 },           null, '매 웨이브 +4G 획득 · 진화 시 배부른 돼지저금통', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_chicken',       '닭',              'rare',      '생산',   'none',  '',  { spdPct: 0.06 },          null, '[생산] 매 웨이브 달걀 생산 (★2 추가확률 · ★3 확정+1)', { produces: ['r_egg'], shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_master_key',    '만능 열쇠',       'rare',      '상인',   'none',  '',  { crit: 0.10, luck: 0.08 }, null, '치명 +10%, 행운 +8% · 잠긴 상점 할인 (-2/-3/-5G)', { gimmick: 'master_key', shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_apple',         '사과',            'common',    '음식',   'none',  '',  { maxHp: 16, waveHeal: 6 }, null, '최대체력 +16, 웨이브 회복 +6', { shopCat: 'special', isProduct: true, sellPrice: 4, shape: '1x1', popCost: 1 }],
  ['r_bean',          '커피콩',          'common',    '음식',   'none',  '',  { cdrPct: 0.08, spdPct: 0.06 }, null, '공속 +8%, 이속 +6% · 아메리카노 재료', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_chili',         '매운 고추',       'common',    '음식',   'none',  '',  { dmgPct: 0.10 },          null, '공격력 +10% · 불닭 진화 재료', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_paper_pen',     '종이와 펜',       'common',    '용병',   'none',  '',  { cdrPct: 0.06 },          null, '계약서·결재완료·복사기 조합의 핵심 재료', { shopCat: 'special', shape: '1x1', popCost: 1 }],
  ['r_egg',           '달걀',            'common',    '음식',   'none',  '',  { maxHp: 12 },             null, '판매용 산출물 또는 요리 재료 (판매 +5G)', { shopPool: false, isProduct: true, sellPrice: 5, shape: '1x1', popCost: 1 }],
  ['r_fried_egg',     '계란후라이',      'rare',      '음식',   'none',  '',  { maxHp: 28, waveHeal: 10 }, null, '최대체력 +28, 회복 +10 · 아침식사 재료', { evoOnly: true, isProduct: true, sellPrice: 10, shape: '1x1', popCost: 1 }],
  ['r_breakfast',     '황금 아침식사',   'unique',    '음식',   'none',  '',  { maxHp: 60, waveHeal: 22, dmgPct: 0.14 }, null, '최대체력 +60, 웨이브 회복 +22, 공격력 +14%', { evoOnly: true, shape: '1x1', popCost: 1 }],

  // === 진화 전용 규칙 비틀기 기믹 유물 ===
  ['r_archer_mark',   '명사수의 증표',   'unique',    '궁수',   'none',  '',  { rngPct: 0.18 },          null, '[궁수 기믹] 모든 투사체 관통 +2/3/4 & 치명 피해 +45/70/100%!', { evoOnly: true, gimmick: 'archer_mark', shape: '1x1', popCost: 1 }],
  ['r_fafnir_scale',  '파프니르의 역린', 'legendary', '광전사', 'none',  '',  { maxHp: 50, armor: 4 },   null, '[화염 기믹] 화염 피해 +35/55/80% · 높은 체력과 방어력', { evoOnly: true, gimmick: 'fafnir_scale', shape: '1x1', popCost: 2 }],
  ['r_bomb_pouch',    '폭탄 주머니',     'unique',    '투척',   'none',  '',  { aoePct: 0.22 },          null, '[투척 기믹] 투척 3/2/1회마다 화염 폭탄 추가 투척!', { evoOnly: true, gimmick: 'bomb_pouch', shape: '1x1', popCost: 1 }],
  ['r_valhalla_flag', '발할라의 군기',   'legendary', '용병',   'none',  '',  { allyDmgPct: 0.30 },      null, '[용병 기믹] 모든 용병의 인구수 -1 할인 & 용병 공격력 +30%', { evoOnly: true, gimmick: 'valhalla_flag', shape: '1x2', popCost: 2 }],
  ['r_fat_piggy',     '배부른 돼지저금통','unique',   '상인',   'none',  '',  { goldPct: 0.20 },         null, '[경제 기믹] 매 웨이브 보유 골드 15% 적립(상한 15/20/28G)! 판매 시 폭발!', { evoOnly: true, gimmick: 'fat_piggy', shape: '1x1', popCost: 1 }],
  ['r_death_sentence','사형선고',        'unique',    '암살자', 'none',  '',  { crit: 0.10 },            null, '[배수진] 체력이 낮을수록 모든 무기 쿨타임 가속 (★상승 시 최대 +105%)!', { evoOnly: true, gimmick: 'death_sentence', shape: '1x1', popCost: 1 }],
  ['r_approved',      '결재완료',        'unique',    '전사',   'none',  '',  { dmgPct: 0.12 },          null, '[타격 기믹] 10/8/6회 타격마다 붉은 도장 300% 확정 치명타!', { evoOnly: true, gimmick: 'approved', shape: '1x1', popCost: 1 }],
  ['r_reaper_touch',  '저승사자의 손길', 'legendary', '암살자', 'none',  '',  { dmgPct: 0.18, crit: 0.12 }, null, '[연쇄 기믹] 10/8/6타 도장 시 HP 25% 이하 즉시 처형 + 배수진 가속!', { evoOnly: true, gimmick: 'reaper_touch', shape: '1x1', popCost: 2 }],
  ['r_decree',        '칙령',            'legendary', '전사',   'none',  '',  { dmgPct: 0.24, crit: 0.10 }, null, '[광역 도장] 10/8/6번째 타격마다 화면 전체 적에게 300% 치명타 도장!', { evoOnly: true, gimmick: 'decree', shape: '1x1', popCost: 2 }],
  ['r_broken_compass','고장난 나침반',   'unique',    '공학자', 'none',  '',  { bonusProj: 1 },          null, '[독립 위성] 고유 위성 탄막 2/3/4발이 주변 회전!', { evoOnly: true, gimmick: 'broken_compass', shape: '1x1', popCost: 1 }],
  ['r_blackhole',     '블랙홀',          'legendary', '공학자', 'none',  '',  { bonusProj: 1, aoePct: 0.20 }, null, '[중력 위성] 고유 위성 탄막 4/5/6발 + 주변 적들을 중력으로 끌어당겨 분쇄!', { evoOnly: true, gimmick: 'blackhole', shape: '1x1', popCost: 2 }],
  ['r_americano',     '아이스아메리카노','rare',      '음식',   'none',  '',  { spdPct: 0.22, cdrPct: 0.18 }, null, '[버프] 얼죽아! 이속 +22%, 공속 +18%', { evoOnly: true, shape: '1x1', popCost: 1 }],
  ['r_buldak',        '불닭',            'rare',      '음식',   'none',  '',  { elemDmgPct: 0.20 },      null, '[화염 기믹] 모든 원거리 투사체에 화염 추가 피해 +25/40/60% & 확정 화상!', { evoOnly: true, gimmick: 'buldak', shape: '1x1', popCost: 1 }],
  ['r_stimulant',     '각성제',          'unique',    '음식',   'none',  '',  { spdPct: 0.32, cdrPct: 0.35, vamp: 0.06, waveHeal: 15 }, null, '[극한 각성] 이속 +32%, 공속 +35%, 흡혈 +6% + 체력 재생!', { evoOnly: true, shape: '1x1', popCost: 1 }],
  ['r_loaded_dice',   '사기주사위',      'unique',    '상인',   'none',  '',  { crit: 0.14, luck: 0.20, goldPct: 0.15 }, null, '[조작] 치명 +14%, 행운 +20%, 전투 코인·고기 드랍률 대폭 보정!', { evoOnly: true, gimmick: 'loaded_dice', shape: '1x1', popCost: 1 }],
  ['r_gambler_coin',  '도박사의 동전',   'rare',      '상인',   'none',  '',  { luck: 0.08 },            null, '[하이리스크] 웨이브 종료 시 50% 확률로 +8/13/20G & 무료 리롤 +1', { evoOnly: true, gimmick: 'gambler_coin', shape: '1x1', popCost: 1 }],
  ['r_rps',           '가위바위보',      'unique',    '투척',   'none',  '',  { crit: 0.08 },            null, '[삼위일체] 근접·원거리·마법 동시 장착 시 전체 공격력 +45/70/100%!', { evoOnly: true, gimmick: 'rps', shape: '1x1', popCost: 1 }],
  ['r_contract_kill', '암살의뢰서',      'unique',    '암살자', 'none',  '',  { crit: 0.12 },            null, '[표적 암살] 보스 및 엘리트 대상 추가 피해 +35/55/80%!', { evoOnly: true, gimmick: 'contract_kill', shape: '1x1', popCost: 1 }],
  ['r_greed_king',    '탐욕왕',          'legendary', '상인',   'none',  '',  { goldPct: 0.30 },         null, '[하이리스크] 상점 가격 +20%, 보유 아이템 1개당 모든 피해량 +8/12/17% (최대 +100/140/180%)', { evoOnly: true, gimmick: 'greed_king', shape: '1x1', popCost: 2 }],
  ['r_merc_contract', '용병 계약서',     'rare',      '용병',   'none',  '',  { goldPct: 0.10 },         null, '[용병 메타] 상점 용병 재료 등장 55% + 용병 공격력 +25/40/60%', { evoOnly: true, gimmick: 'merc_contract', shape: '1x1', popCost: 1 }],
  ['r_blood_contract','피의 계약서',     'unique',    '용병',   'none',  '',  { vamp: 0.06 },            null, '[피의 서약] 전투 시작 HP -15%, 용병 공격력 +40/60/85% & 흡혈 강화!', { evoOnly: true, gimmick: 'blood_contract', shape: '1x1', popCost: 1 }],
  ['r_guild_master',  '용병 길드장',     'legendary', '용병',   'none',  '',  { goldPct: 0.20 },         null, '[골드 비례] 보유 골드 10G당 모든 용병 공격력 +6/9/13% 증폭!', { evoOnly: true, gimmick: 'guild_master', shape: '1x1', popCost: 2 }],
  ['r_copier',        '복사기',          'unique',    '공학자', 'rowR',  '→', {},                        { copyRight: true }, '[규칙 변형] 오른쪽 무기/동료 1개를 70/90/115% 위력으로 복제 출격! (중복 불가 · 신화는 55/70/85%)', { evoOnly: true, gimmick: 'copier', shape: '1x1', popCost: 1, maxTargets: 1 }],
  ['r_vending_fish',  '자판기 낚시',     'rare',      '상인',   'none',  '',  { luck: 0.08 },            null, '[상점 꼼수] 상점 구매 시 25/35/48% 확률로 골드가 공짜로 환급!', { evoOnly: true, gimmick: 'vending_fish', shape: '1x1', popCost: 1 }],

  // === 소환 동료 · 용병 (allyType · 상점 직접 등장 완전 제외, 계약서 조합으로 영입) ===
  ['s_adventurer',      '모험가 동료',   'rare',      '용병',   'none', '', { dmgPct: 0.05 }, null, '[동료] 플레이어 곁에서 검기를 휘두르는 든든한 모험가. (용병 계약서 + 철검)', { shopPool: false, evoOnly: true, allyType: 'melee', allyDmg: 17, allyCd: 0.90, allyRng: 62, shape: '1x1', popCost: 1 }],
  ['s_apprentice_mage', '견습 마법사',   'rare',      '용병',   'none', '', { elemDmgPct: 0.08 }, null, '[동료] 원거리 비전 마법탄을 발사하는 마법사 동료. (용병 계약서 + 견습 지팡이)', { shopPool: false, evoOnly: true, allyType: 'ranged', allyDmg: 16, allyCd: 0.95, allyRng: 215, allySprite: 'arcane', shape: '1x1', popCost: 1 }],
  ['s_cleric',          '성직자',        'rare',      '용병',   'none', '', { waveHeal: 8 }, null, '[동료] 주기적으로 플레이어 체력을 회복하고 빛의 탄을 쏩니다. (용병 계약서 + 생명의 씨앗)', { shopPool: false, evoOnly: true, allyType: 'healer', allyDmg: 13, allyCd: 1.25, allyRng: 195, allyHeal: 4, allySprite: 'orbital', shape: '1x1', popCost: 1 }],
  ['s_gunslinger',      '총잡이 용병',   'rare',      '용병',   'none', '', { crit: 0.05 }, null, '[동료] 빠른 속도로 적을 저격하는 총잡이 동료. (용병 계약서 + 부싯돌 권총)', { shopPool: false, evoOnly: true, allyType: 'ranged', allyDmg: 17, allyCd: 0.72, allyRng: 230, allySprite: 'bullet', shape: '1x1', popCost: 1 }],
  ['s_berserker',       '광전사 용병',   'rare',      '용병',   'none', '', { vamp: 0.04 }, null, '[동료] 적진으로 파고들어 강력한 도끼 참격을 날립니다. (용병 계약서 + 손도끼)', { shopPool: false, evoOnly: true, allyType: 'melee', allyDmg: 24, allyCd: 0.88, allyRng: 66, shape: '1x1', popCost: 1 }],
  ['s_rogue',           '도적 동료',     'rare',      '용병',   'none', '', { spdPct: 0.06 }, null, '[동료] 빠르게 움직이며 독 단검을 투척합니다. (용병 계약서 + 독사 단검)', { shopPool: false, evoOnly: true, allyType: 'ranged', allyDmg: 15, allyCd: 0.65, allyRng: 185, allySprite: 'poison', shape: '1x1', popCost: 1 }],
  ['s_knight',          '기사단장',      'unique',    '용병',   'none', '', { armor: 3, maxHp: 25 }, null, '[전직 동료] 철벽 방어와 강력한 검기로 아군을 지킵니다.', { shopPool: false, evoOnly: true, allyType: 'melee', allyDmg: 34, allyCd: 0.80, allyRng: 74, shape: '1x1', popCost: 2 }],
  ['s_paladin',         '성기사 팔라딘', 'legendary', '용병',   'none', '', { armor: 4, maxHp: 40, waveHeal: 12 }, null, '[전직 동료] 회복과 광역 신성 충격파를 동시에 사용합니다.', { shopPool: false, evoOnly: true, allyType: 'healer', allyDmg: 42, allyCd: 0.95, allyRng: 190, allyHeal: 7, allySprite: 'shockwave', shape: '1x1', popCost: 2 }],
  ['s_grand_archer',    '신궁',          'legendary', '용병',   'none', '', { rngPct: 0.15, crit: 0.10 }, null, '[전직 동료] 관통 화살을 고속 연사하는 전설의 궁수.', { shopPool: false, evoOnly: true, allyType: 'ranged', allyDmg: 45, allyCd: 0.62, allyRng: 290, allySprite: 'great_arrow', shape: '1x1', popCost: 2 }],
  ['s_archmage',        '대마법사',      'legendary', '용병',   'none', '', { elemDmgPct: 0.22, aoePct: 0.15 }, null, '[전직 동료] 강력한 폭발 화염·비전 마법을 퍼붓습니다.', { shopPool: false, evoOnly: true, allyType: 'ranged', allyDmg: 52, allyCd: 0.82, allyRng: 250, allySprite: 'fire', shape: '1x1', popCost: 2 }],
  ['s_necromancer',     '네크로멘서',    'mythic',    '용병',   'none', '', { elemDmgPct: 0.20 }, null, '[신화 동료] 공허 마법 + 미니 해골 소환 (해골 만료 시 자폭!)', { shopPool: false, evoOnly: true, allyType: 'necro', allyDmg: 44, allyCd: 0.90, allyRng: 235, allySprite: 'void', shape: '1x1', popCost: 2 }],
  ['s_assassin',        '그림자 암살자', 'legendary', '용병',   'none', '', { crit: 0.14, critDmg: 0.25 }, null, '[전직 동료] 치명적인 표창과 출혈 연타로 보스를 암살합니다.', { shopPool: false, evoOnly: true, allyType: 'ranged', allyDmg: 44, allyCd: 0.52, allyRng: 215, allySprite: 'shuriken', shape: '1x1', popCost: 2 }],
  ['s_berserker_lord',  '광전사 군주',   'mythic',    '용병',   'none', '', { dmgPct: 0.18, vamp: 0.08 }, null, '[신화 동료] HP 50% 이하 시 광폭화! (이속·공속 +45% · 광역 도끼 참격)', { shopPool: false, evoOnly: true, allyType: 'melee', allyDmg: 68, allyCd: 0.72, allyRng: 86, shape: '1x1', popCost: 2 }],
  ['s_sheriff',         '황야의 보안관', 'legendary', '용병',   'none', '', { bonusProj: 1, crit: 0.10 }, null, '[전직 동료] 피스메이커 탄환을 난사하는 황야의 명사수.', { shopPool: false, evoOnly: true, allyType: 'ranged', allyDmg: 48, allyCd: 0.56, allyRng: 265, allySprite: 'peacemaker', shape: '1x1', popCost: 2 }]
];

export const RELICS_LIST = RAW_RELICS.map(([id, name, tier, cls, dirType, dirSym, stat, dirBuff, desc, extra = {}]) => ({
  id, name, type: 'relic', tier, cls, dirType, dirSym, stat, dirBuff, desc, ...extra
}));

export const ITEMS_BY_ID = {};
[...WEAPONS_LIST, ...RELICS_LIST].forEach(it => { ITEMS_BY_ID[it.id] = it; });
export const TOTAL_CODEX_ITEMS = Object.keys(ITEMS_BY_ID).length;

// v10.10 도감 상세창용 획득처 1줄 자동 안내
export function getItemObtainText(itemId) {
  const def = ITEMS_BY_ID[itemId];
  if (!def) return '';
  if (def.allyType) return '조합 전용 (용병 계약서 영입·전직)';
  if (def.evoOnly) return '조합 전용 (진화 조합표 참고)';
  if (def.shopPool === false) {
    if (def.id === 'r_egg') return '생산 산출물 (닭)';
    return '특수 획득';
  }
  const slotTxt = def.type === 'weapon'
    ? '상점 1~3번 슬롯'
    : (def.shopCat === 'slab' ? '상점 4~5번 슬롯' : '상점 6번 슬롯');
  const waveTxt = def.tier === 'legendary'
    ? '8W~ (12W+ 보급)'
    : (def.tier === 'unique' ? '1W~ (6W+ 주력)' : '1W~');
  return `${slotTxt} · ${waveTxt}`;
}

// 용병 계약서 보유 시 상점 6번 슬롯에 우선 등장하는 용병 영입·전직·강화 재료 ID (용병 본체 제외)
export const MERC_MATERIAL_IDS = new Set([
  'r_paper_pen', 'r_angel_feather', 'r_iron_shield', 'r_chalice', 'r_life_seed',
  'iron_sword', 'w_apprentice_staff', 'w_flint_pistol', 'w_hand_axe', 'w_viper_dagger'
]);

// ============================================================================
// 진화 조합식 (RECIPES - 총 51종: 무기 11 + 유물 26 + 용병 14)
// ============================================================================
export const RECIPES = [
  // 무기 진화 (11종)
  { mats: ['iron_sword', 'r_ice_essence'],                      res: 'w_frost_sword',   evoTier: 1 },
  { mats: ['iron_sword', 'r_fire_essence'],                     res: 'w_flame_gsword',  evoTier: 1 },
  { mats: ['w_flame_gsword', 'w_battle_axe'],                   res: 'w_dragon_gsword', evoTier: 2 },
  { mats: ['w_flint_pistol', 'r_powder_keg'],                   res: 'w_peacemaker',    evoTier: 1 },
  { mats: ['w_apprentice_staff', 'r_mana_battery'],             res: 'w_arcana_ring',   evoTier: 1 },
  { mats: ['w_scimitar', 'r_mana_battery', 'r_elem_prism'],     res: 'w_raikiri',       evoTier: 2 },
  { mats: ['w_viper_dagger', 'r_chalice'],                      res: 'w_blood_kiss',    evoTier: 2 },
  { mats: ['w_flame_gsword', 'r_angel_feather', 'r_rune_slab'], res: 'w_excalibur',     evoTier: 2 },
  { mats: ['w_frost_sword', 'r_ice_essence', 'r_rune_slab'],    res: 'w_frostmourne',   evoTier: 2 },
  { mats: ['greatbow', 'r_fire_essence', 'r_angel_feather'],    res: 'w_phoenix_bow',   evoTier: 2 },
  { mats: ['w_ice_staff', 'r_blackhole', 'r_rune_slab'],        res: 'w_void_scythe',   evoTier: 2 },

  // 기믹 유물 & 경제 · 음식 · 규칙 변형 진화 (26종)
  { mats: ['r_piggy_bank', 'r_coin'],                 res: 'r_fat_piggy',      evoTier: 1 },
  { mats: ['r_paper_pen', 'r_whetstone'],             res: 'r_approved',       evoTier: 1 },
  { mats: ['r_approved', 'r_diamond'],                res: 'r_decree',         evoTier: 2 },
  { mats: ['r_paper_pen', 'r_venom_vial'],            res: 'r_death_sentence', evoTier: 1 },
  { mats: ['r_approved', 'r_death_sentence'],         res: 'r_reaper_touch',   evoTier: 2 },
  { mats: ['r_magnet', 'r_mana_battery'],             res: 'r_broken_compass', evoTier: 1 },
  { mats: ['r_broken_compass', 'r_elem_prism'],       res: 'r_blackhole',      evoTier: 2 },
  { mats: ['r_bean', 'r_ice_essence'],                res: 'r_americano',      evoTier: 1 },
  { mats: ['r_chicken', 'r_chili'],                   res: 'r_buldak',         evoTier: 1 },
  { mats: ['r_americano', 'r_chalice'],               res: 'r_stimulant',      evoTier: 2 },
  { mats: ['r_egg', 'r_fire_essence'],                res: 'r_fried_egg',      evoTier: 1 },
  { mats: ['r_fried_egg', 'r_apple'],                 res: 'r_breakfast',      evoTier: 2 },
  { mats: ['r_dice', 'r_clover'],                     res: 'r_loaded_dice',    evoTier: 1 },
  { mats: ['r_dice', 'r_coin'],                       res: 'r_gambler_coin',   evoTier: 1 },
  { mats: ['w_pebble', 'r_paper_pen'],                res: 'r_rps',            evoTier: 1 },
  { mats: ['r_paper_pen', 'w_viper_dagger'],          res: 'r_contract_kill',  evoTier: 1 },
  { mats: ['r_fat_piggy', 'r_diamond'],               res: 'r_greed_king',     evoTier: 2 },
  { mats: ['r_paper_pen', 'r_coin'],                  res: 'r_merc_contract',  evoTier: 1 },
  { mats: ['r_merc_contract', 'r_chalice'],           res: 'r_blood_contract', evoTier: 2 },
  { mats: ['r_merc_contract', 'r_diamond'],           res: 'r_guild_master',   evoTier: 2 },
  { mats: ['r_paper_pen', 'r_mana_thread'],           res: 'r_copier',         evoTier: 1 },
  { mats: ['r_magnet', 'r_coin'],                     res: 'r_vending_fish',   evoTier: 1 },
  { mats: ['r_quiver', 'r_scope'],                    res: 'r_archer_mark',    evoTier: 1 },
  { mats: ['r_powder_keg', 'w_slingshot'],            res: 'r_bomb_pouch',     evoTier: 1 },
  { mats: ['r_iron_shield', 'r_fire_essence'],        res: 'r_fafnir_scale',   evoTier: 2 },
  { mats: ['r_merc_contract', 'r_angel_feather'],     res: 'r_valhalla_flag',  evoTier: 2 },

  // 동료 영입 조합 (6종)
  { mats: ['r_merc_contract', 'iron_sword'],          res: 's_adventurer',      evoTier: 1 },
  { mats: ['r_merc_contract', 'w_apprentice_staff'],  res: 's_apprentice_mage', evoTier: 1 },
  { mats: ['r_merc_contract', 'r_life_seed'],         res: 's_cleric',          evoTier: 1 },
  { mats: ['r_merc_contract', 'w_flint_pistol'],      res: 's_gunslinger',      evoTier: 1 },
  { mats: ['r_merc_contract', 'w_hand_axe'],          res: 's_berserker',       evoTier: 1 },
  { mats: ['r_merc_contract', 'w_viper_dagger'],      res: 's_rogue',           evoTier: 1 },

  // 동료 전직 진화 (8종)
  { mats: ['s_adventurer', 'r_iron_shield'],          res: 's_knight',          evoTier: 1 },
  { mats: ['s_cleric', 's_knight'],                   res: 's_paladin',         evoTier: 2 },
  { mats: ['s_adventurer', 'greatbow'],               res: 's_grand_archer',    evoTier: 2 },
  { mats: ['s_apprentice_mage', 'w_fire_staff'],      res: 's_archmage',        evoTier: 2 },
  { mats: ['s_apprentice_mage', 'r_death_sentence'],  res: 's_necromancer',     evoTier: 2 },
  { mats: ['s_rogue', 'w_shuriken'],                  res: 's_assassin',        evoTier: 2 },
  { mats: ['s_berserker', 'w_battle_axe'],            res: 's_berserker_lord',  evoTier: 2 },
  { mats: ['s_gunslinger', 'w_peacemaker'],           res: 's_sheriff',         evoTier: 2 }
];

// 조합 매칭 판별 (2재료 & 3재료 자동 지원, 신화 상한 체크)
function canCraftMythic(resId, mythicInfo) {
  const def = ITEMS_BY_ID[resId];
  if (!def || def.tier !== 'mythic') return true;
  if (!mythicInfo) return true;
  if (def.type === 'weapon') return (mythicInfo.weapons || 0) < MAX_MYTHIC_WEAPONS;
  return (mythicInfo.allies || 0) < MAX_MYTHIC_ALLIES;
}

export function evaluateRecipeMatch(itemA, itemB, mythicInfo = null, ownedEntries = []) {
  if (!itemA || !itemB) return null;
  for (const rec of RECIPES) {
    if (!canCraftMythic(rec.res, mythicInfo)) continue;
    if (rec.mats.length === 2) {
      const [m1, m2] = rec.mats;
      if ((itemA.id === m1 && itemB.id === m2) || (itemA.id === m2 && itemB.id === m1)) {
        return {
          id: rec.res,
          evoTier: rec.evoTier || 1,
          inheritedStar: Math.max(itemA.star || 1, itemB.star || 1),
          probRes: rec.probRes || null
        };
      }
    } else if (rec.mats.length === 3 && Array.isArray(ownedEntries) && ownedEntries.length) {
      const rem = [...rec.mats];
      const iA = rem.indexOf(itemA.id);
      if (iA === -1) continue;
      rem.splice(iA, 1);
      const iB = rem.indexOf(itemB.id);
      if (iB === -1) continue;
      rem.splice(iB, 1);
      const needThird = rem[0];
      const thirdEntry = ownedEntries.find(e =>
        e.item.id === needThird && e.uid !== itemA.uid && e.uid !== itemB.uid
      );
      if (thirdEntry) {
        return {
          id: rec.res,
          evoTier: rec.evoTier || 2,
          inheritedStar: Math.max(itemA.star || 1, itemB.star || 1, thirdEntry.item.star || 1),
          thirdEntry,
          probRes: rec.probRes || null
        };
      }
    }
  }
  return null;
}

export function findRecipeMaterials(rec, ownedEntries = [], mythicInfo = null) {
  if (!rec || !canCraftMythic(rec.res, mythicInfo)) return null;
  const used = [];
  const usedKeys = new Set();
  for (const matId of rec.mats) {
    const found = ownedEntries.find(e => e.item.id === matId && !usedKeys.has(e.key));
    if (!found) return null;
    used.push(found);
    usedKeys.add(found.key);
  }
  return {
    id: rec.res,
    used,
    evoTier: rec.evoTier || 1,
    inheritedStar: Math.max(...used.map(u => u.item.star || 1)),
    probRes: rec.probRes || null
  };
}

// ============================================================================
// 몬스터 & 보스 데이터 (v10.10 2차 조정: 원샷 방지를 위해 일반·보스 체력 대폭 상향)
// ============================================================================
export const ENEMY_TYPES = {
  slime:            { name: '초록 슬라임',   hp: 55,  dmg: 7,  spd: 48, gold: 2, frames: ['slime_1'], eliteFrame: 'elite_slime' },
  bat:              { name: '동굴 박쥐',     hp: 44,  dmg: 8,  spd: 74, gold: 2, fitMode: 'height', frames: ['bat_open', 'bat_closed'], eliteFrame: 'elite_bat' },
  boar:             { name: '뿔멧돼지',      hp: 92,  dmg: 11, spd: 66, gold: 3, frames: ['boar_1'], eliteFrame: 'elite_boar' },
  skeleton_archer:  { name: '해골 궁수',     hp: 68,  dmg: 10, spd: 50, gold: 3, ranged: true, shootCd: 2.2, frames: ['skeleton_1'], eliteFrame: 'elite_skeleton' },
  skeleton_warrior: { name: '해골 전사',     hp: 84,  dmg: 11, spd: 58, gold: 3, frames: ['skeleton_2'], eliteFrame: 'elite_skeleton' },
  goblin_miner:     { name: '고블린 광부',   hp: 60,  dmg: 8,  spd: 70, gold: 4, frames: ['goblin_1'], eliteFrame: 'elite_goblin' },
  goblin_warrior:   { name: '고블린 전사',   hp: 76,  dmg: 10, spd: 62, gold: 3, frames: ['goblin_2'], eliteFrame: 'elite_goblin' },
  goblin_archer:    { name: '고블린 궁수',   hp: 64,  dmg: 10, spd: 52, gold: 3, ranged: true, shootCd: 2.1, frames: ['goblin_archer'] },
  goblin_shaman:    { name: '고블린 주술사', hp: 84,  dmg: 12, spd: 50, gold: 4, ranged: true, shootCd: 1.95, frames: ['goblin_shaman'] },
  gold_goblin:      { name: '황금 고블린',   hp: 115, dmg: 4,  spd: 76, gold: 14, frames: ['gold_goblin'] },
  scorpion:         { name: '사막 전갈',     hp: 115, dmg: 13, spd: 68, gold: 4, frames: ['scorpion'] },
  mummy:            { name: '사막 미라',     hp: 155, dmg: 14, spd: 46, gold: 4, frames: ['mummy'], eliteFrame: 'elite_mummy' },
  fire_bat:         { name: '화염 박쥐',     hp: 115, dmg: 15, spd: 80, gold: 4, fitMode: 'height', ranged: true, shootCd: 2.0, frames: ['fire_bat'] },
  lava_golem:       { name: '용암 골렘',     hp: 270, dmg: 20, spd: 40, gold: 6, frames: ['lava_golem'], eliteFrame: 'elite_golem' },
  skeleton_lich:    { name: '해골 리치',     hp: 195, dmg: 19, spd: 48, gold: 6, ranged: true, shootCd: 1.80, frames: ['skeleton_lich'] },
  abyss_eye:        { name: '심연의 눈',     hp: 220, dmg: 21, spd: 58, gold: 6, ranged: true, shootCd: 1.70, frames: ['abyss_eye'] },
  dark_knight:      { name: '암흑 기사',     hp: 330, dmg: 24, spd: 62, gold: 7, frames: ['dark_knight'], eliteFrame: 'elite_demon' },

  // 4대 바이옴 보스
  boss_slime:    { name: '킹 슬라임',       hp: 1350,  dmg: 18, spd: 52, gold: 24, isBoss: true, frames: ['boss_slime'] },
  boss_anubis:   { name: '아누비스',        hp: 3300,  dmg: 24, spd: 60, gold: 34, isBoss: true, ranged: true, frames: ['boss_anubis'] },
  boss_ifrit:    { name: '이프리트',        hp: 6200,  dmg: 31, spd: 66, gold: 46, isBoss: true, ranged: true, frames: ['boss_ifrit'] },
  boss_mage:     { name: '심연의 대마법사', hp: 10500, dmg: 38, spd: 58, gold: 60, isBoss: true, ranged: true, frames: ['boss_mage'] }
};

export const ELITE_CODEX_LIST = [
  { id: 'elite_slime',    base: 'slime',            name: '왕관 킹슬라임 (엘리트)', desc: '거대한 체력과 오라 기믹으로 압박하는 초원 정예.' },
  { id: 'elite_goblin',   base: 'goblin_warrior',   name: '중갑 고블린 (엘리트)',   desc: '단단한 갑옷을 입고 돌진하는 고블린 정예병.' },
  { id: 'elite_skeleton', base: 'skeleton_warrior', name: '화염검 해골 (엘리트)',   desc: '강력한 근접 공격을 퍼붓는 언데드 정예.' },
  { id: 'elite_boar',     base: 'boar',             name: '화염 멧돼지 (엘리트)',   desc: '무서운 속도로 들이받는 야수 엘리트.' },
  { id: 'elite_bat',      base: 'bat',              name: '뱀파이어 박쥐 (엘리트)', desc: '빠른 비행 속도로 진형을 흔드는 흡혈 박쥐.' },
  { id: 'elite_mummy',    base: 'mummy',            name: '파라오 미라 (엘리트)',   desc: '사막 유적을 지키는 고체력 저주 미라.' },
  { id: 'elite_golem',    base: 'lava_golem',       name: '망치 용암골렘 (엘리트)', desc: '화산 분지의 거대한 바위 정예 몬스터.' },
  { id: 'elite_demon',    base: 'dark_knight',      name: '심연 악마군주 (엘리트)', desc: '심연 성채에서 출현하는 최상위 정예 기사.' }
];

// 웨이브별 스폰 설정 반환
export function getWaveConfig(wave = 1) {
  const w = Math.max(1, Math.min(MAX_WAVES, wave));
  const biomeIdx = Math.min(BIOMES.length - 1, Math.floor((w - 1) / 5));
  const isBoss = w % 5 === 0;
  const pools = [
    ['slime', 'bat', 'goblin_miner', 'goblin_warrior', 'boar', 'skeleton_warrior', 'skeleton_archer'],
    ['scorpion', 'mummy', 'goblin_archer', 'goblin_shaman', 'skeleton_archer', 'boar'],
    ['fire_bat', 'lava_golem', 'skeleton_lich', 'goblin_shaman', 'mummy'],
    ['abyss_eye', 'dark_knight', 'skeleton_lich', 'lava_golem', 'fire_bat']
  ];
  const pool = pools[biomeIdx] || pools[0];
  return {
    wave: w,
    biomeIdx,
    duration: isBoss ? 42 : Math.min(34, 20 + Math.floor(w * 0.7)),
    spawnInt: Math.max(0.36, 1.12 - w * 0.036),
    maxEnemies: Math.min(58, 18 + w * 2),
    pool: pool.slice(0, Math.min(pool.length, 2 + ((w - 1) % 5) + 1)),
    bossId: isBoss ? BIOMES[biomeIdx].bossId : null,
    eliteChance: w <= 2 ? 0 : Math.min(0.26, 0.06 + w * 0.01),
    shrine: w >= 3 && w % 2 === 1,
    rushAt: !isBoss && w >= 4 ? 0.55 : 0
  };
}