// ============================================================================
// js/achievements.js - v11.0 계정 누적 통계형 비밀 도전과제 (33종) & 보상 엔진
// ============================================================================

import { ITEMS_BY_ID, TOTAL_CODEX_ITEMS } from './data.js';

export const ACHIEVEMENT_CATEGORIES = {
  economy:   { id: 'economy',   label: '💰 파밍 · 제작', icon: '💰' },
  concept:   { id: 'concept',   label: '🎭 이색 컨셉',   icon: '🎭' },
  challenge: { id: 'challenge', label: '🔥 돌파 · 유물', icon: '🔥' },
  master:    { id: 'master',    label: '👑 마스터',      icon: '👑' }
};

// 은유형 도전과제 33종 (게임 내 미달성 시 목표는 '???'로 비공개)
export const ACHIEVEMENTS_LIST = [
  // ① 누적 파밍 · 경제 · 제작 (9종)
  {
    id: 'ach_piggy_10k', cat: 'economy', name: '돼지 도축임박',
    secretGoal: '배부른 돼지저금통으로 누적 이자 10,000G 수령',
    rewardText: '🔓 신규 유물 해금: 황금 금고',
    reward: { unlockItem: 'r_gold_vault' },
    check: (st) => (st.piggyInterest || 0) >= 10000
  },
  {
    id: 'ach_vending_1k', cat: 'economy', name: '동전에 묶인 실',
    secretGoal: '자판기 낚시로 누적 1,000G 공짜 환급',
    rewardText: '🔓 신규 유물 해금: 운명의 낚싯대',
    reward: { unlockItem: 'r_fate_rod' },
    check: (st) => (st.vendingRefund || 0) >= 1000
  },
  {
    id: 'ach_gold_100k', cat: 'economy', name: '만다라의 황금',
    secretGoal: '계정 누적 획득 골드 100,000G 달성',
    rewardText: '🪙 방랑상점 초기 재화 +2 영구 지급',
    reward: { relicCoin: 2 },
    check: (st) => (st.totalGoldEarned || 0) >= 100000
  },
  {
    id: 'ach_blacksmith', cat: 'economy', name: '블랙스미스',
    secretGoal: '대장간 연마(+5 MAX) 무기 누적 30개 완성',
    rewardText: '🔓 신규 무기 해금: 대장장이의 망치',
    reward: { unlockItem: 'w_smith_hammer' },
    check: (st) => (st.maxForgeCount || 0) >= 30
  },
  {
    id: 'ach_mythic_25', cat: 'economy', name: '신화를 엮는 자',
    secretGoal: '신화 무기 또는 신화 동료 누적 25회 제작',
    rewardText: '🪙 방랑상점 초기 재화 +3 영구 지급',
    reward: { relicCoin: 3 },
    check: (st) => (st.mythicCraftCount || 0) >= 25
  },
  {
    id: 'ach_egg_500', cat: 'economy', name: '새벽을 여는 알',
    secretGoal: '닭으로 달걀 누적 500개 생산',
    rewardText: '🔓 신규 유물 해금: 황금 닭',
    reward: { unlockItem: 'r_gold_chicken' },
    check: (st) => (st.eggsProduced || 0) >= 500
  },
  {
    id: 'ach_stamp_5k', cat: 'economy', name: '붉은 낙인',
    secretGoal: '결재완료 · 칙령 도장 누적 5,000회 발동',
    rewardText: '🔓 신규 유물 해금: 옥새',
    reward: { unlockItem: 'r_royal_seal' },
    check: (st) => (st.stampCount || 0) >= 5000
  },
  {
    id: 'ach_blackhole_10k', cat: 'economy', name: '사건의 지평선',
    secretGoal: '블랙홀 중력장으로 적 누적 10,000마리 처치',
    rewardText: '🔓 신규 무기 해금: 공허의 구슬',
    reward: { unlockItem: 'w_void_orb' },
    check: (st) => (st.blackholeKills || 0) >= 10000
  },
  {
    id: 'ach_gambler_100', cat: 'economy', name: '멈추지 않는 룰렛',
    secretGoal: '도박사의 동전 대박 보상 누적 100회 당첨',
    rewardText: '🔓 신규 고대유물 해금: 운명의 수레바퀴',
    reward: { unlockItem: 'ar_wheel_of_fate' },
    check: (st) => (st.gamblerWins || 0) >= 100
  },

  // ② 이색 무기 · 컨셉 클리어 (11종)
  {
    id: 'ach_pebble_1k', cat: 'concept', name: '거인을 쓰러뜨린 돌',
    secretGoal: '조약돌로 누적 1,000마리 처치',
    rewardText: '🔓 신규 무기 해금: 다윗의 투석구',
    reward: { unlockItem: 'w_david_sling' },
    check: (st) => (st.pebbleKills || 0) >= 1000
  },
  {
    id: 'ach_no_armor_clear', cat: 'concept', name: '비단 옷의 용사',
    secretGoal: '방어력 0 · 방패 유물 0개로 20W 클리어',
    rewardText: '🔓 신규 유물 해금: 바람의 망토 (피격 1회 무효화)',
    reward: { unlockItem: 'r_wind_cloak' },
    check: (st) => !!st.flags?.noArmorClear
  },
  {
    id: 'ach_solo_clear', cat: 'concept', name: '고독한 그림자',
    secretGoal: '용병 0명으로 20W 클리어',
    rewardText: '🔓 신규 유물 해금: 고독의 인장',
    reward: { unlockItem: 'r_solo_seal' },
    check: (st) => !!st.flags?.soloClear
  },
  {
    id: 'ach_all_assemble', cat: 'concept', name: '전원 집합',
    secretGoal: '한 판에 용병 6명 이상 동시 출격 후 20W 클리어',
    rewardText: '🔓 신규 유물 해금: 대장군의 뿔피리',
    reward: { unlockItem: 'r_war_horn' },
    check: (st) => !!st.flags?.sixMercClear
  },
  {
    id: 'ach_two_weapons', cat: 'concept', name: '장인의 외길',
    secretGoal: '최대 무기 2개 이하 장착 상태로 20W 클리어',
    rewardText: '🔓 신규 석판 해금: 달인의 석판',
    reward: { unlockItem: 'r_master_slab' },
    check: (st) => !!st.flags?.maxTwoWeaponsClear
  },
  {
    id: 'ach_nine_slabs', cat: 'concept', name: '진형의 설계자',
    secretGoal: '무기 1개에 석판 9개 동시 적용',
    rewardText: '🔓 신규 석판 해금: 만물의 중심',
    reward: { unlockItem: 'r_nexus_slab' },
    check: (st) => !!st.flags?.nineSlabsOnOne
  },
  {
    id: 'ach_egalitarian', cat: 'concept', name: '평등주의자',
    secretGoal: '가위바위보 발동 상태로 20W 클리어',
    rewardText: '🔓 신규 유물 해금: 균형의 천칭',
    reward: { unlockItem: 'r_balance_scale' },
    check: (st) => !!st.flags?.rpsClear
  },
  {
    id: 'ach_rusty_miracle', cat: 'concept', name: '녹슨 검의 기적',
    secretGoal: '유니크 이상 무기 0개로 20W 클리어',
    rewardText: '🔓 신규 유물 해금: 초심자의 부적',
    reward: { unlockItem: 'r_novice_charm' },
    check: (st) => !!st.flags?.noUniqueWeaponClear
  },
  {
    id: 'ach_torturer', cat: 'concept', name: '고문기술자',
    secretGoal: '화상 · 빙결 · 독 · 출혈을 보스에게 동시 부여',
    rewardText: '🔓 신규 무기 해금: 원소 지팡이',
    reward: { unlockItem: 'w_elem_staff' },
    check: (st) => !!st.flags?.fourDebuffsBoss
  },
  {
    id: 'ach_gold_goblin_2k', cat: 'concept', name: '황금빛 꼬리잡기',
    secretGoal: '황금 고블린 누적 2,000마리 처치',
    rewardText: '🪙 방랑상점 초기 재화 +2 영구 지급',
    reward: { relicCoin: 2 },
    check: (st) => (st.goldGoblinKills || 0) >= 2000
  },
  {
    id: 'ach_buldak_3k', cat: 'concept', name: '화염의 미식가',
    secretGoal: '불닭 효과만으로 누적 3,000마리 처치',
    rewardText: '🔓 신규 유물 해금: 지옥의 양념장',
    reward: { unlockItem: 'r_hell_sauce' },
    check: (st) => (st.buldakKills || 0) >= 3000
  },

  // ③ 캐릭터 · 난이도 · 고대유물 돌파 (8종)
  {
    id: 'ach_overdrive_all', cat: 'challenge', name: '가시밭길의 주인',
    secretGoal: '모험가 · 기사 · 레인저 각 도발 ON으로 20W 클리어',
    rewardText: '🪙 방랑상점 초기 재화 +3 영구 지급',
    reward: { relicCoin: 3 },
    check: (st) => !!(st.overdriveClears?.adventurer && st.overdriveClears?.knight && st.overdriveClears?.ranger)
  },
  {
    id: 'ach_boss_25_each', cat: 'challenge', name: '네 왕관의 수확자',
    secretGoal: '4대 보스 누적 각 25회 격파',
    rewardText: '🪙 방랑상점 초기 재화 +2 영구 지급',
    reward: { relicCoin: 2 },
    check: (st) => ['boss_slime', 'boss_anubis', 'boss_ifrit', 'boss_mage'].every(k => (st.bossKills?.[k] || 0) >= 25)
  },
  {
    id: 'ach_boss_15s', cat: 'challenge', name: '눈 깜짝할 새',
    secretGoal: '보스 출현 후 15초 이내 격파',
    rewardText: '🔓 신규 무기 해금: 섬광의 단검',
    reward: { unlockItem: 'w_flash_dagger' },
    check: (st) => !!st.flags?.bossFastKill
  },
  {
    id: 'ach_ascetic_clear', cat: 'challenge', name: '무소유의 끝',
    secretGoal: '황금 제단 0회 · 인구수 유료 증설 0회로 20W 클리어',
    rewardText: '🪙 방랑상점 재화 +2 · 👥 시작 인구수 +1',
    reward: { relicCoin: 2, startPop: 1 },
    check: (st) => !!st.flags?.asceticClear
  },
  {
    id: 'ach_twin_mythics', cat: 'challenge', name: '쌍둥이 신화',
    secretGoal: '한 판에 신화 무기 2개 + 신화 동료 2명 동시 보유',
    rewardText: '🪙 방랑상점 초기 재화 +3 영구 지급',
    reward: { relicCoin: 3 },
    check: (st) => !!st.flags?.twinMythics
  },
  {
    id: 'ach_glass_clear', cat: 'challenge', name: '유리 위의 춤',
    secretGoal: '고대유물 [살얼음의 수정] 장착 상태로 20W 클리어',
    rewardText: '🔓 신규 유물 해금: 불굴의 조각',
    reward: { unlockItem: 'r_unyielding_shard' },
    check: (st) => !!st.flags?.glassRelicClear
  },
  {
    id: 'ach_balance_clear', cat: 'challenge', name: '기울어진 저울',
    secretGoal: '고대유물 [빛과 그림자] 장착 상태로 20W 클리어',
    rewardText: '🔓 신규 석판 해금: 황금 석판',
    reward: { unlockItem: 'r_golden_slab' },
    check: (st) => !!st.flags?.lightShadowRelicClear
  },
  {
    id: 'ach_empty_hand_clear', cat: 'challenge', name: '빈손의 승부사',
    secretGoal: '고대유물 [탕진자의 주사위] 장착 상태로 20W 클리어',
    rewardText: '🔓 신규 유물 해금: 행운의 부적',
    reward: { unlockItem: 'r_luck_charm' },
    check: (st) => !!st.flags?.gamblerRelicClear
  },

  // ④ 마스터 트로피 (5종)
  {
    id: 'ach_close_call', cat: 'master', name: '한끝차이',
    secretGoal: '4대 보스전 각각 노피격 클리어',
    rewardText: '⭐ 영구 스탯: 치명타 +5% · 이속 +5%',
    reward: { critBonus: 0.05, spdPct: 0.05 },
    check: (st) => ['boss_slime', 'boss_anubis', 'boss_ifrit', 'boss_mage'].every(k => !!st.bossNoHit?.[k])
  },
  {
    id: 'ach_flawless', cat: 'master', name: '무결점 플레이',
    secretGoal: '1~20W 전 웨이브 노피격 클리어',
    rewardText: '👑 영구 스탯: 기본 공격 횟수 +1',
    reward: { extraAttack: 1 },
    check: (st) => !!st.flags?.flawlessRun
  },
  {
    id: 'ach_ascension_5', cat: 'master', name: '지옥 끝의 왕관',
    secretGoal: '고행 5단계 20W 클리어',
    rewardText: '👑 영구 스탯: 기본 투사체 +1',
    reward: { bonusProj: 1 },
    check: (st) => !!st.flags?.ascension5Clear
  },
  {
    id: 'ach_shiny_charm', cat: 'master', name: '빛나는 부적',
    secretGoal: '도감 ★마스터(2단계) 100% 달성',
    rewardText: '👑 영구 스탯: 시작 인구수 +2 · 방랑상점 재화 +5',
    reward: { startPop: 2, relicCoin: 5 },
    check: (_st, arc) => {
      const stageMap = arc?.itemStage || {};
      const ids = Object.keys(ITEMS_BY_ID);
      return ids.length > 0 && ids.every(id => (stageMap[id] || 0) >= 2);
    }
  },
  {
    id: 'ach_grand_epic', cat: 'master', name: '완벽한 서사시',
    secretGoal: '다른 모든 도전과제 100% 완료',
    rewardText: '🌟 명예 칭호 + 시작 전설 무기 랜덤 지급',
    reward: { title: '완벽한 서사시', startLegendWeapon: true },
    check: (_st, arc) => {
      const unlocked = new Set(arc?.achievements?.unlocked || []);
      return ACHIEVEMENTS_LIST
        .filter(a => a.id !== 'ach_grand_epic')
        .every(a => unlocked.has(a.id));
    }
  }
];

export const ACHIEVEMENTS_BY_ID = {};
ACHIEVEMENTS_LIST.forEach(a => { ACHIEVEMENTS_BY_ID[a.id] = a; });

// 아카이브 내 도전과제 스키마 초기화 & 보정
export function ensureAchievementArchive(archive) {
  if (!archive || typeof archive !== 'object') return null;
  if (!archive.achievements || typeof archive.achievements !== 'object') {
    archive.achievements = {};
  }
  const ac = archive.achievements;
  if (!Array.isArray(ac.unlocked)) ac.unlocked = [];
  if (!ac.stats || typeof ac.stats !== 'object') ac.stats = {};
  const st = ac.stats;
  const numKeys = [
    'piggyInterest', 'vendingRefund', 'totalGoldEarned', 'maxForgeCount',
    'mythicCraftCount', 'eggsProduced', 'stampCount', 'blackholeKills',
    'gamblerWins', 'pebbleKills', 'goldGoblinKills', 'buldakKills'
  ];
  numKeys.forEach(k => {
    if (typeof st[k] !== 'number' || !Number.isFinite(st[k])) st[k] = 0;
  });
  if (!st.bossKills || typeof st.bossKills !== 'object') {
    st.bossKills = { boss_slime: 0, boss_anubis: 0, boss_ifrit: 0, boss_mage: 0 };
  }
  if (!st.bossNoHit || typeof st.bossNoHit !== 'object') {
    st.bossNoHit = { boss_slime: false, boss_anubis: false, boss_ifrit: false, boss_mage: false };
  }
  if (!st.overdriveClears || typeof st.overdriveClears !== 'object') {
    st.overdriveClears = { adventurer: false, knight: false, ranger: false };
  }
  if (!st.flags || typeof st.flags !== 'object') st.flags = {};
  return ac;
}

// 달성한 도전과제 영구 보상 합산
export function getAchievementBonuses(archive) {
  const ac = ensureAchievementArchive(archive);
  const out = {
    startRelicCoins: 0,
    startPop: 0,
    permCrit: 0,
    permSpd: 0,
    bonusProj: 0,
    extraAttack: 0,
    startLegendWeapon: false,
    unlockedItems: new Set()
  };
  if (!ac) return out;
  ac.unlocked.forEach(id => {
    const def = ACHIEVEMENTS_BY_ID[id];
    if (!def || !def.reward) return;
    const r = def.reward;
    if (r.relicCoin) out.startRelicCoins += r.relicCoin;
    if (r.startPop) out.startPop += r.startPop;
    if (r.critBonus) out.permCrit += r.critBonus;
    if (r.spdPct) out.permSpd += r.spdPct;
    if (r.bonusProj) out.bonusProj += r.bonusProj;
    if (r.extraAttack) out.extraAttack += r.extraAttack;
    if (r.startLegendWeapon) out.startLegendWeapon = true;
    if (r.unlockItem) out.unlockedItems.add(r.unlockItem);
  });
  return out;
}

// 전체 도전과제 조건 평가 & 신규 달성 시 콜백 호출
export function checkAllAchievements(archive, notifyFn = null) {
  const ac = ensureAchievementArchive(archive);
  if (!ac) return [];
  const unlockedSet = new Set(ac.unlocked);
  const newlyUnlocked = [];

  for (const def of ACHIEVEMENTS_LIST) {
    if (unlockedSet.has(def.id)) continue;
    try {
      if (def.check(ac.stats, archive)) {
        ac.unlocked.push(def.id);
        unlockedSet.add(def.id);
        newlyUnlocked.push(def);
        if (typeof notifyFn === 'function') notifyFn(def);
      }
    } catch (_) {}
  }
  return newlyUnlocked;
}

// 누적 수치 1종 증가 후 즉시 체크
export function trackAchievementStat(archive, statKey, delta = 1, notifyFn = null) {
  const ac = ensureAchievementArchive(archive);
  if (!ac || !delta) return [];
  ac.stats[statKey] = (ac.stats[statKey] || 0) + delta;
  return checkAllAchievements(archive, notifyFn);
}

// 플래그 1종 달성 기록 후 즉시 체크
export function markAchievementFlag(archive, flagKey, notifyFn = null) {
  const ac = ensureAchievementArchive(archive);
  if (!ac || ac.stats.flags[flagKey]) return [];
  ac.stats.flags[flagKey] = true;
  return checkAllAchievements(archive, notifyFn);
}

export function getAchievementSummary(archive) {
  const ac = ensureAchievementArchive(archive);
  const total = ACHIEVEMENTS_LIST.length;
  const unlocked = ac ? ac.unlocked.length : 0;
  return {
    unlocked,
    total,
    pct: total > 0 ? Math.round((unlocked / total) * 100) : 0,
    codexTotal: TOTAL_CODEX_ITEMS
  };
}