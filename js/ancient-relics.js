// ============================================================================
// js/ancient-relics.js - v11.0 방랑상점 전용 고대유물 18선 (인구수 미소모 · 영구 런 버프)
// ============================================================================

export const ANCIENT_RELICS_LIST = [
  {
    id: 'ar_light_shadow',
    name: '빛과 그림자',
    icon: '🌓',
    cost: 2,
    merit: '진형판 좌측 무기 공·공속 +35%, 우측 장비 인구수 -1 할인',
    demerit: '진형판 우측 무기 공·공속 -25%'
  },
  {
    id: 'ar_no_more',
    name: '이제는 더이상..',
    icon: '🪦',
    cost: 2,
    merit: '모든 공격 피해량 +50%',
    demerit: '최대 체력이 원래의 25%로 고정'
  },
  {
    id: 'ar_broken_mirror',
    name: '깨진 거울의 파편',
    icon: '🪞',
    cost: 2,
    merit: '모든 석판 버프 효율 1.8배 증폭',
    demerit: '석판 최대 적용 대상 수 절반(최소 1)'
  },
  {
    id: 'ar_spendthrift_dice',
    name: '탕진자의 주사위',
    icon: '🎲',
    cost: 2,
    merit: '매 정비 라운드 무료 리롤 +15회 지급',
    demerit: '웨이브 종료 시 남은 골드 전액(0G) 증발'
  },
  {
    id: 'ar_thin_ice',
    name: '살얼음의 수정',
    icon: '❄️',
    cost: 3,
    merit: '치명타 확률 +35% · 치명 피해 +80%',
    demerit: '최대 체력 3 고정 · 모든 피격 1 피해'
  },
  {
    id: 'ar_broken_gatling',
    name: '고장난 게틀링건',
    icon: '🔫',
    cost: 2,
    merit: '원거리 무기 공속 2배 · 모든 투사체 관통 +1',
    demerit: '원거리 무기가 360° 무작위 방향으로 발사'
  },
  {
    id: 'ar_hermit_seal',
    name: '은둔자의 붉은 인장',
    icon: '💮',
    cost: 2,
    merit: '모든 무기 공격력 +45% · 공속 +20%',
    demerit: '최종 최대 인구수 -30% 감소'
  },
  {
    id: 'ar_heavy_weight',
    name: '천근추',
    icon: '⚓',
    cost: 2,
    merit: '모든 무기 기본 피해량 2.4배',
    demerit: '모든 무기 쿨타임 2배 증가'
  },
  {
    id: 'ar_fanatic_arcane',
    name: '광신도의 비전',
    icon: '📖',
    cost: 2,
    merit: '마법/원소 무기 피해 +30% · 공속 +15%',
    demerit: '비마법·무속성 무기 피해 -50%'
  },
  {
    id: 'ar_folded_bowstring',
    name: '접힌 활시위',
    icon: '🥊',
    cost: 2,
    merit: '근접 무기 쿨타임 -40% 대폭 가속',
    demerit: '원거리 무기 사거리 -70% 축소'
  },
  {
    id: 'ar_short_hourglass',
    name: '얼마 남지 않은 모래시계',
    icon: '⏳',
    cost: 2,
    merit: '골드 드랍 1.5배 · 적 스폰 +30% · 적 이속 -15%',
    demerit: '일반 웨이브 제한시간 -30% 단축'
  },
  {
    id: 'ar_lead_crown',
    name: '납왕관',
    icon: '👑',
    cost: 2,
    merit: '방어력 +8 · 근접·폭발 범위 +40%',
    demerit: '최종 이동속도 -50% 감소'
  },
  {
    id: 'ar_greenhouse_plant',
    name: '온실 속 화초',
    icon: '🌱',
    cost: 2,
    merit: '용병 공격력 +80% · 모든 용병 인구수 -1 할인',
    demerit: '플레이어 본인 무기 공격력 -35%'
  },
  {
    id: 'ar_brass_key',
    name: '수집가의 황동 열쇠',
    icon: '🗝️',
    cost: 2,
    merit: '보류 창고 아이템 1개당 공격력 +5% (최대 +60%)',
    demerit: '상점 일반·희귀 아이템 가격 +50%'
  },
  {
    id: 'ar_two_face_puppet',
    name: '두 얼굴의 꼭두각시',
    icon: '🎭',
    cost: 2,
    merit: '진형판 가장 왼쪽 무기 피해량 2배',
    demerit: '진형판 가장 오른쪽 무기 비활성화'
  },
  {
    id: 'ar_wooden_sword',
    name: '일격필살의 목검',
    icon: '🪵',
    cost: 3,
    merit: '원래보다 느려진 공속 10%당 피해량 +20%',
    demerit: '모든 무기 쿨타임 2.0초 고정'
  },
  {
    id: 'ar_eagle_monocle',
    name: '독수리의 외눈안경',
    icon: '🧐',
    cost: 2,
    merit: '적과의 거리가 멀수록 피해 최대 2배',
    demerit: '적과의 거리가 가까울수록 피해 최대 -50%'
  },
  {
    id: 'ar_cracked_metronome',
    name: '금 간 메트로놈',
    icon: '⏱️',
    cost: 2,
    merit: '모든 피해 +40% · 무기 쿨타임 -35%',
    demerit: '활성 시너지(2단계 이상) 발동 시 효과 무효'
  }
];

export const ANCIENT_RELICS_BY_ID = {};
ANCIENT_RELICS_LIST.forEach(r => { ANCIENT_RELICS_BY_ID[r.id] = r; });

export function hasAncientRelic(ownedIds, relicId) {
  return Array.isArray(ownedIds) && ownedIds.includes(relicId);
}

// 방랑상점 3종 무작위 진열 (미보유 고대유물 중 중복 없이 추첨 · 리롤 불가)
export function rollWanderingShopOffers(ownedIds = [], count = 3) {
  const ownedSet = new Set(Array.isArray(ownedIds) ? ownedIds : []);
  const pool = ANCIENT_RELICS_LIST.filter(r => !ownedSet.has(r.id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count).map(r => ({ id: r.id, cost: r.cost, sold: false }));
}