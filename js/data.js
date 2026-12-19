// ... existing code ...
export const MAX_WAVES = 20;
export const START_GOLD = 14;
export const START_POP = 8;
// ... existing code ...
  '생산':   { icon:'🌾', bonus:['산출물 판매가 +25% · 최대체력 +20', '산출물 판매가 +50% · [기믹] 매 웨이브 35% 확률로 산출물 +1 추가 생산'] },
  '음식':   { icon:'🍱', bonus:['최대체력 +25 · 웨이브 회복 +10', '최대체력 +55 · 웨이브 회복 +20 · [기믹] 전투 시작 8초간 공속·이속 +20%'] },
  '상인':   { icon:'💰', bonus:['전투 골드 +15% · 리롤 -1G', '전투 골드 +30% · 리롤 -1G · [기믹] 매 웨이브 보유 골드 10% 이자 (최대 +12G)'] }
};
// ... existing code ...
// v10.8 경제 리밸런싱: 인구수 증설 비용 현실화 (14 + wave*6)
export function calcPopUpgradeCost(wave = 1) {
  return 14 + Math.max(1, wave) * 6;
}
// ... existing code ...
export const TIERS = {
  common:    { name:'일반',   cls:'tier-common',    badge:'bg-stone-600 text-white',  wCost:5,  rCost:5,  rank:1 },
  rare:      { name:'희귀',   cls:'tier-rare',      badge:'bg-blue-600 text-white',   wCost:9,  rCost:8,  rank:2 },
  unique:    { name:'유니크', cls:'tier-unique',    badge:'bg-purple-700 text-white', wCost:15, rCost:13, rank:3 },
  legendary: { name:'전설',   cls:'tier-legendary', badge:'bg-amber-600 text-white',  wCost:24, rCost:20, rank:4 },
  mythic:    { name:'신화',   cls:'tier-mythic',    badge:'bg-rose-600 text-white',   wCost:36, rCost:32, rank:5 }
};
// ... existing code ...
  ['r_chicken',       '닭',             'rare',   '생산',   'none',  '🐔', { spdPct:0.06 },              null, '[생산] 매 웨이브 달걀 생산 (★2 추가확률 · ★3 확정+1)', { produces:['r_egg'], shopCat:'special' }],
  ['r_master_key',    '만능 열쇠',      'rare',   '상인',   'none',  '🔑', { crit:0.10, luck:0.08 },     null, '치명 +10%, 행운 +8% · 잠긴 상점 할인 (-2/-3/-5G)', { gimmick:'master_key', shopCat:'special' }],
// ... existing code ...
  // === 진화 전용 규칙 비틀기 기믹 유물 ===
  ['r_fat_piggy',     '배부른 돼지저금통','unique','상인',  'none',  '🐖', { goldPct:0.20 },             null, '[경제 기믹] 매 웨이브 보유 골드 15% 적립(상한 15/20/28G)! 판매 시 폭발!', { evoOnly:true, gimmick:'fat_piggy' }],
  ['r_death_sentence','사형선고',       'unique', '암살자', 'none',  '⏳', { crit:0.10 },                null, '[배수진] 체력이 낮을수록 모든 무기 쿨타임 가속 (★상승 시 최대 +105%)!', { evoOnly:true, gimmick:'death_sentence' }],
  ['r_approved',      '결재완료',       'unique', '전사',   'none',  '💮', { dmgPct:0.12 },              null, '[타격 기믹] 10/8/6회 타격마다 붉은 도장 300% 확정 치명타!', { evoOnly:true, gimmick:'approved' }],
  ['r_reaper_touch',  '저승사자의 손길','legendary','암살자','none', '☠️', { dmgPct:0.18, crit:0.12 },   null, '[연쇄 기믹] 10/8/6타 도장 시 HP 25% 이하 즉시 처형 + 배수진 가속!', { evoOnly:true, gimmick:'reaper_touch' }],
  ['r_decree',        '칙령',           'legendary','전사', 'none',  '👑', { dmgPct:0.24, crit:0.10 },   null, '[광역 도장] 10/8/6번째 타격마다 화면 전체 적에게 300% 치명타 도장!', { evoOnly:true, gimmick:'decree' }],
  ['r_broken_compass','고장난 나침반',  'unique', '공학자', 'none',  '🌀', { bonusProj:1 },              null, '[독립 위성] 고유 위성 탄막 2/3/4발이 주변 회전!', { evoOnly:true, gimmick:'broken_compass' }],
  ['r_blackhole',     '블랙홀',         'legendary','공학자','none', '🕳️', { bonusProj:1, aoePct:0.20 }, null, '[중력 위성] 고유 위성 탄막 4/5/6발 + 주변 적들을 중력으로 끌어당겨 분쇄!', { evoOnly:true, gimmick:'blackhole' }],
  ['r_americano',     '아이스아메리카노','rare',  '음식',   'none',  '☕', { spdPct:0.22, cdrPct:0.18 }, null, '[버프] 얼죽아! 이속 +22%, 공속 +18%', { evoOnly:true }],
  ['r_buldak',        '불닭',           'rare',   '음식',   'none',  '🔥', { elemDmgPct:0.20 },          null, '[화염 기믹] 모든 원거리 투사체에 화염 추가 피해 +25/40/60% & 확정 화상!', { evoOnly:true, gimmick:'buldak' }],
  ['r_stimulant',     '각성제',         'unique', '음식',   'none',  '💉', { spdPct:0.32, cdrPct:0.35, vamp:0.06, waveHeal:15 }, null, '[극한 각성] 이속 +32%, 공속 +35%, 흡혈 +6% + 체력 재생!', { evoOnly:true }],
  ['r_loaded_dice',   '사기주사위',     'unique', '상인',   'none',  '🎰', { crit:0.14, luck:0.20, goldPct:0.15 }, null, '[조작] 치명 +14%, 행운 +20%, 전투 코인·고기 드랍률 대폭 보정!', { evoOnly:true, gimmick:'loaded_dice' }],
  ['r_gambler_coin',  '도박사의 동전',  'rare',   '상인',   'none',  '🪙', { luck:0.08 },                null, '[하이리스크] 웨이브 종료 시 50% 확률로 +8/13/20G & 무료 리롤 +1', { evoOnly:true, gimmick:'gambler_coin' }],
  ['r_rps',           '가위바위보',     'unique', '투척',   'none',  '✌️', { crit:0.08 },                null, '[삼위일체] 근접·원거리·마법 동시 장착 시 전체 공격력 +45/70/100%!', { evoOnly:true, gimmick:'rps' }],
  ['r_contract_kill', '암살의뢰서',     'unique', '암살자', 'none',  '🎯', { crit:0.12 },                null, '[표적 암살] 보스 및 엘리트 대상 추가 피해 +35/55/80%!', { evoOnly:true, gimmick:'contract_kill' }],
  ['r_greed_king',    '탐욕왕',         'legendary','상인', 'none',  '🤴', { goldPct:0.30 },             null, '[하이리스크] 상점 가격 +20%, 보유 아이템 1개당 모든 피해량 +8/12/17%!', { evoOnly:true, gimmick:'greed_king' }],
  ['r_merc_contract', '용병 계약서',    'rare',   '용병',   'none',  '📝', { goldPct:0.10 },             null, '[용병 메타] 상점 용병 재료 등장 55% + 용병 공격력 +25/40/60%', { evoOnly:true, gimmick:'merc_contract' }],
  ['r_blood_contract','피의 계약서',    'unique', '용병',   'none',  '🩸', { vamp:0.06 },                null, '[피의 서약] 전투 시작 HP -15%, 용병 공격력 +40/60/85% & 흡혈 강화!', { evoOnly:true, gimmick:'blood_contract' }],
  ['r_guild_master',  '용병 길드장',    'legendary','용병', 'none',  '🏛️', { goldPct:0.20 },             null, '[골드 비례] 보유 골드 10G당 모든 용병 공격력 +6/9/13% 증폭!', { evoOnly:true, gimmick:'guild_master' }],
  ['r_copier',        '복사기',         'unique', '공학자', 'rowR',  '→', {},                            { copyRight:true }, '[규칙 변형] 오른쪽 무기/동료 1개를 70/90/115% 위력으로 복제 출격!', { evoOnly:true, gimmick:'copier' }],
  ['r_vending_fish',  '자판기 낚시',    'rare',   '상인',   'none',  '🎣', { luck:0.08 },                null, '[상점 꼼수] 상점 구매 시 25/35/48% 확률로 골드가 공짜로 환급!', { evoOnly:true, gimmick:'vending_fish' }],
// ... existing code ...