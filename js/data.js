export const GRID_N = 6;
export const MAX_WAVES = 20;
export const START_GOLD = 10;
export const TEMP_SLOTS = 6;
export const MAX_MYTHICS_PER_RUN = 2;
export const CD_SCALE = 1.4;
export const SAVE_KEY = 'pocket_survivor_save_v1';

export const TIERS = {
  common:    { name:'일반',   cls:'tier-common',    badge:'bg-stone-300 text-stone-800',   wCost:4,  rCost:5 },
  rare:      { name:'희귀',   cls:'tier-rare',      badge:'bg-blue-200 text-blue-900',     wCost:7,  rCost:7 },
  unique:    { name:'유니크', cls:'tier-unique',    badge:'bg-purple-200 text-purple-900', wCost:12, rCost:10 },
  legendary: { name:'전설',   cls:'tier-legendary', badge:'bg-amber-200 text-amber-900',   wCost:18, rCost:13 },
  mythic:    { name:'신화',   cls:'tier-mythic',    badge:'bg-rose-200 text-rose-900',     wCost:26, rCost:15 }
};

export const SYNERGIES = {
  전사:   { icon:'⚔️', bonus:['최대HP+25, 방어+2, 근접+12%','최대HP+60, 방어+5, 근접+30%'] },
  광전사: { icon:'💢', bonus:['잃은HP 비례 피해·공속+25%, 흡혈5%','잃은HP 비례 피해·공속+55%, 흡혈12%'] },
  궁수:   { icon:'🏹', bonus:['사거리+15%, 관통+1, 치명+8%','사거리+30%, 관통+2, 치명+18%'] },
  총잡이: { icon:'🔫', bonus:['연사력+15%, 투사체+1','연사력+30%, 투사체+1, 폭발탄'] },
  마법사: { icon:'🪄', bonus:['범위+18%, 쿨감+12%, 원소+15%','범위+35%, 쿨감+25%, 원소+35%'] },
  암살자: { icon:'🗡️', bonus:['치명+15%, 이속+10%','치명+30%, 치명피해+50%, 이속+20%'] },
  공학자: { icon:'⚙️', bonus:['공속+15%, 연쇄+1','공속+30%, 연쇄+2, 광역충격'] },
  화염:   { icon:'🔥', bonus:['적 화상 도트(초당 8피해)','강화 화상(초당 18피해) + 사망폭발'] },
  빙결:   { icon:'❄️', bonus:['적 둔화 30%','강화 빙결(둔화 50% + 추가피해 15%)'] },
  번개:   { icon:'⚡', bonus:['타격 시 25% 연쇄 감전','타격 시 45% 2연쇄 감전'] },
  독출혈: { icon:'☠️', bonus:['중첩 독/출혈 도트','강화 중첩 독/출혈(2배 피해)'] },
  신성:   { icon:'✨', bonus:['웨이브 회복+12, 피해+10%','처치 시 8% HP+2 회복, 피해+25%'] },
  공허:   { icon:'🌌', bonus:['피해+12%, 체력 15%↓ 처형','피해+28%, 체력 25%↓ 즉시 처형'] }
};

export const BIOMES = [
  { name:'초원 투기장', g1:'#32472b', g2:'#2c3f26', gHi:'#3f5936', gSh:'#21301c', wall:'#574434', wallHi:'#78614c', wallLo:'#30241b' },
  { name:'황혼 투기장', g1:'#2d3625', g2:'#262e20', gHi:'#3a4530', gSh:'#1c2117', wall:'#4e4238', wallHi:'#6b5b4e', wallLo:'#29221c' },
  { name:'황무지 결투', g1:'#422a22', g2:'#38231c', gHi:'#54362c', gSh:'#291914', wall:'#5e3c30', wallHi:'#805344', wallLo:'#331f18' },
  { name:'심연 투기장', g1:'#181c2e', g2:'#131626', gHi:'#232942', gSh:'#0d0f1a', wall:'#33364f', wallHi:'#4b4f73', wallLo:'#1a1c2b' }
];

export const CHARACTERS = [
  { id:'adventurer', name:'모험가', sub:'밸런스 · 골드+10%', spriteKey:'adventurer_idle', hp:105, spd:106, armor:0, meleeMult:1,    rangeMult:1,   critBonus:0,    goldMult:1.1, startItems:['iron_sword'], desc:'HP 105 · 골드+10% · 철검(1×3)' },
  { id:'knight',     name:'기사',   sub:'전사·광전사 보정',   spriteKey:'knight',          hp:135, spd:98,  armor:3, meleeMult:1.12, rangeMult:1,   critBonus:0,    goldMult:1,   startItems:['w_hand_axe','r_battle_gloves'], desc:'HP 135 · 방어+3 · 손도끼+전투용장갑' },
  { id:'ranger',     name:'레인저', sub:'궁수·총잡이 보정',   spriteKey:'ranger',          hp:92,  spd:118, armor:0, meleeMult:1,    rangeMult:1.15, critBonus:0.10, goldMult:1,   startItems:['w_wood_bow','r_quiver'], desc:'HP 92 · 이속+12% · 나무활+화살통' }
];

export const SHAPES = {
  '1x1': [[0,0]],
  '1x2': [[0,0],[1,0]],
  '1x3': [[0,0],[1,0],[2,0]],
  '1x4': [[0,0],[1,0],[2,0],[3,0]],
  'L':   [[0,0],[1,0],[1,1]],
  '2x2': [[0,0],[1,0],[0,1],[1,1]],
  '2x3': [[0,0],[1,0],[2,0],[0,1],[1,1],[2,1]]
};

export function getRotatedCells(shapeKey, rot = 0) {
  let cells = (SHAPES[shapeKey] || SHAPES['1x1']).map(([r, c]) => [r, c]);
  const steps = ((rot % 4) + 4) % 4;
  for (let s = 0; s < steps; s++) {
    cells = cells.map(([r, c]) => [c, -r]);
    const minR = Math.min(...cells.map(p => p[0])), minC = Math.min(...cells.map(p => p[1]));
    cells = cells.map(([r, c]) => [r - minR, c - minC]);
  }
  return cells;
}

export const WEAPON_SHAPES = {
  greatbow:'1x4', iron_sword:'1x3',
  w_apprentice_staff:'1x2', w_wood_bow:'1x2', w_battle_axe:'1x3', w_boomerang:'1x2',
  w_hand_axe:'1x2', w_ice_staff:'1x3', w_fire_staff:'1x3', w_excalibur:'2x3',
  w_pebble:'1x2', w_slingshot:'1x2', w_viper_dagger:'1x2', w_flint_pistol:'1x2',
  w_shuriken:'1x2', w_lightning_ring:'1x2', w_cat_bell:'1x2',
  w_wood_club:'1x3', w_flame_club:'1x3', w_steel_spear:'1x3', w_katana:'1x3',
  w_crossbow:'1x3', w_vine_staff:'1x3', w_skull_staff:'1x3', w_morningstar:'1x3',
  w_pump_shotgun:'1x3', w_ruby_staff:'1x3', w_sky_longbow:'1x3', w_thunder_halberd:'1x3',
  w_sun_lance:'1x3',
  w_scimitar:'L', w_twin_daggers:'L', w_chakram:'L', w_blunderbuss:'L',
  w_clock_turret:'2x2', w_open_grimoire:'2x2',
  w_flame_gsword:'2x2', w_frost_sword:'2x2', w_earth_hammer:'2x2', w_storm_fan:'2x2',
  w_void_scythe:'2x2',
  w_hwacha:'2x3', w_bronze_cannon:'2x3', w_judge_gatling:'2x3', w_plasma_railgun:'2x3',
  w_dragon_gsword:'2x3', w_phoenix_bow:'2x3', w_astral_scepter:'2x3', w_abyss_blade:'2x3'
};

// 칸 수(1x2 < 1x3/L < 2x2 < 2x3) 및 등급에 비례한 정밀 DPS·사거리 밸런싱
export const WEAPON_TUPLES = [
  ['w_apprentice_staff','견습마법사의 지팡이','common','마법사','신성','proj',10,0.72,145,'arcane','#4ade80',{spd:220,homing:1},'초록 보석에서 마법탄을 발사하는 1×2 지팡이.'],
  ['w_wood_bow','나무활','common','궁수','','proj',11,0.82,165,'arrow','#cbd5e1',{spd:260,pierce:1},'적을 꿰뚫는 가벼운 1×2 나무활.'],
  ['w_boomerang','부메랑','common','궁수','','boom',12,0.96,145,'spin','#eab308',{spd:205,pierce:3},'다수 적을 관통하고 되돌아오는 1×2 부메랑.'],
  ['w_hand_axe','손도끼','common','광전사','','melee',14,0.86,42,'slam','#94a3b8',{kb:18},'전방을 강하게 내려찍는 1×2 손도끼.'],
  ['w_pebble','돌멩이','common','궁수','독출혈','proj',9,0.72,135,'stone','#78716c',{spd:210},'빠르게 던지는 1×2 돌멩이.'],
  ['w_flint_pistol','부싯돌 권총','common','총잡이','화염','proj',15,0.92,155,'bullet','#fbbf24',{spd:285},'정확한 단발 화약 권총 (1×2).'],
  ['w_wood_club','나무 몽둥이','common','광전사','화염','melee',17,1.02,42,'slam','#854d0e',{kb:24},'강한 넉백의 1×3 나무 몽둥이.'],

  ['w_viper_dagger','독사의 비수','rare','암살자','독출혈','melee',14,0.52,40,'xslash','#22c55e',{crit:0.20},'초고속 독액 베기 (1×2).'],
  ['w_slingshot','강화 새총','rare','궁수','번개','proj',11,0.76,150,'stone','#b45309',{spd:240,cnt:2},'2발의 돌탄을 동시에 발사하는 1×2 새총.'],
  ['w_shuriken','은빛 표창','rare','암살자','빙결','proj',15,0.60,150,'spin','#e2e8f0',{spd:260,pierce:1},'고속 회전 수리검 (1×2).'],
  ['w_cat_bell','고양이 방울','rare','마법사','신성','proj',13,0.78,155,'arcane','#f59e0b',{spd:210,cnt:2,homing:1},'추적하는 신성 음파탄 (1×2).'],
  ['iron_sword','철검','rare','전사','','melee',24,0.84,48,'slash','#cbd5e1',{kb:16},'넓은 강철 검기로 전방을 베는 1×3 정통 철검.'],
  ['w_battle_axe','배틀엑스','rare','광전사','독출혈','melee',29,0.96,48,'slash','#94a3b8',{kb:22},'넓은 호로 주변을 베는 1×3 쌍날 도끼.'],
  ['w_ice_staff','얼음술사의 지팡이','rare','마법사','빙결','proj',21,0.76,170,'ice','#38bdf8',{spd:240,homing:1,slow:1},'서리 결정을 날려 둔화시키는 1×3 지팡이.'],
  ['w_fire_staff','화염술사의 지팡이','rare','마법사','화염','proj',24,0.86,170,'fire','#ef4444',{spd:225,explode:26},'착탄 시 화염 폭발을 남기는 1×3 지팡이.'],
  ['w_flame_club','화염 몽둥이','rare','광전사','화염','melee',27,0.94,46,'fire','#ea580c',{kb:26},'타격 시 화염 파동을 일으키는 1×3 몽둥이.'],
  ['w_steel_spear','강철 창','rare','전사','신성','melee',23,0.78,56,'stab','#cbd5e1',{},'전방을 길게 찌르는 1×3 창.'],
  ['w_vine_staff','덩굴 지팡이','rare','마법사','독출혈','proj',22,0.80,160,'arcane','#4ade80',{spd:215,homing:1},'자연 독성 유도탄을 날리는 1×3 지팡이.'],
  ['w_crossbow','중형 석궁','rare','궁수','공허','proj',28,0.90,180,'arrow','#cbd5e1',{spd:315,pierce:2},'강력한 관통 볼트를 쏘는 1×3 석궁.'],
  ['w_morningstar','모닝스타','rare','광전사','독출혈','melee',28,0.90,46,'slam','#94a3b8',{kb:30},'묵직한 가시 철구로 내려치는 1×3 둔기.'],
  ['w_scimitar','시미터','rare','암살자','독출혈','melee',22,0.64,46,'slash','#e2e8f0',{crit:0.18},'유려한 곡선 치명 베기 (L형 3칸).'],
  ['w_blunderbuss','나팔 산탄총','rare','총잡이','화염','proj',12,1.06,130,'bullet','#f59e0b',{spd:255,cnt:3,spread:0.36},'넓은 3발 화약 산탄 (L형 3칸).'],

  ['w_lightning_ring','번개 반지','unique','마법사','번개','chain',26,0.88,155,'bolt','#facc15',{chains:4},'적 4명 연쇄 감전 번개 (1×2).'],
  ['w_twin_daggers','암살자 쌍단검','unique','암살자','공허','melee',24,0.48,42,'xslash','#cbd5e1',{crit:0.26},'초고속 쌍수 연속 베기 (L형 3칸).'],
  ['w_chakram','회전 차크람','unique','암살자','번개','boom',32,0.82,160,'spin','#cbd5e1',{spd:255,pierce:5},'다수 관통 회전 원륜 (L형 3칸).'],
  ['w_skull_staff','스컬 케인','unique','마법사','공허','proj',34,0.84,165,'arcane','#a855f7',{spd:205,pierce:2,homing:1},'관통하는 공허 영혼탄 (1×3).'],
  ['w_pump_shotgun','펌프 샷건','unique','총잡이','화염','proj',14,1.02,135,'bullet','#fbbf24',{spd:270,cnt:4,spread:0.38},'전방 4발 산탄 (1×3).'],
  ['w_katana','카타나','unique','암살자','빙결','melee',38,0.58,52,'slash','#f8fafc',{crit:0.30},'예리한 일섬 치명 베기 (1×3).'],
  ['greatbow','대궁','unique','궁수','','proj',48,0.84,205,'arrow','#e2a54a',{spd:315,pierce:3,kb:20},'적 3명을 꿰뚫는 1×4 리커브 대궁.'],
  ['w_clock_turret','태엽 포탑','unique','공학자','번개','proj',34,0.52,175,'bullet','#f59e0b',{spd:285},'자동 고속 연사 포탑 (2×2 4칸).'],
  ['w_open_grimoire','마법서','unique','마법사','신성','proj',26,0.78,175,'arcane','#fbbf24',{spd:225,cnt:3,spread:0.28,homing:1},'3발 성광 유도탄을 펼치는 2×2 마법서.'],
  ['w_hwacha','화차','unique','공학자','화염','proj',24,1.06,180,'fire','#f97316',{spd:240,cnt:5,spread:0.42},'불화살 5발 일제 사격 (2×3 6칸).'],
  ['w_bronze_cannon','청동 대포','unique','공학자','화염','proj',86,1.18,175,'fire','#ea580c',{spd:230,explode:42},'착탄 시 거대 광역 폭발을 일으키는 2×3 대포.'],

  ['w_sky_longbow','천공의 장궁','legendary','궁수','번개','proj',54,0.70,205,'arrow','#7dd3fc',{spd:330,pierce:4},'번개 관통 장궁 (1×3).'],
  ['w_thunder_halberd','뇌전 할버드','legendary','전사','번개','melee',54,0.80,62,'bolt','#38bdf8',{},'긴 리치와 전격 충격파 (1×3).'],
  ['w_ruby_staff','루비 화염 지팡이','legendary','마법사','화염','proj',52,0.78,180,'fire','#ef4444',{spd:235,explode:36},'폭발하는 거대 화염구 (1×3).'],
  ['w_flame_gsword','화염 대검','legendary','전사','화염','melee',74,0.82,60,'fire','#f97316',{kb:28},'거대한 화염 검기 (2×2 4칸).'],
  ['w_frost_sword','서리 결정검','legendary','전사','빙결','melee',66,0.74,58,'ice','#38bdf8',{slow:1},'적을 얼리는 빙결 검기 (2×2 4칸).'],
  ['w_earth_hammer','대지분쇄 망치','legendary','광전사','번개','melee',88,0.96,56,'slam','#d97706',{kb:38},'묵직한 지진 충격파 (2×2 4칸).'],
  ['w_storm_fan','폭풍의 철선','legendary','마법사','빙결','aoe',58,0.86,78,'ice','#bae6fd',{kb:36,slow:1},'주변 적을 밀어내는 한파 (2×2 4칸).'],
  ['w_excalibur','엑스칼리버','legendary','전사','신성','melee',118,0.74,70,'slash','#38bdf8',{kb:32},'초대형 성광 검기로 전장을 가르는 2×3 전설 성검.'],

  ['w_sun_lance','태양의 황금랜스','mythic','전사','신성','melee',96,0.66,74,'stab','#facc15',{},'[진화전용] 태양빛 관통 돌격 창 (1×3).'],
  ['w_void_scythe','공허의 사신낫','mythic','암살자','공허','melee',112,0.62,66,'void','#c084fc',{crit:0.40},'[진화전용] 공허 균열을 가르는 사신낫 (2×2).'],
  ['w_judge_gatling','심판의 개틀링','mythic','총잡이','화염','proj',36,0.18,195,'bullet','#f43f5e',{spd:340},'[진화전용] 초고속 신화 탄막 개틀링 (2×3).'],
  ['w_plasma_railgun','플라즈마 레일건','mythic','공학자','번개','proj',148,0.76,220,'beam','#38bdf8',{spd:410,pierce:9},'[진화전용] 모든 적을 꿰뚫는 플라즈마 빔 (2×3).'],
  ['w_dragon_gsword','용아 화염대검','mythic','광전사','화염','melee',156,0.74,72,'phoenix','#ef4444',{kb:36},'[진화전용] 불사조 화염파 신화 대검 (2×3).'],
  ['w_phoenix_bow','불사조 화염궁','mythic','궁수','화염','proj',54,0.68,205,'phoenix','#fb923c',{spd:335,cnt:3,spread:0.22,pierce:3},'[진화전용] 불사조 화염파 3발 일제 사격 (2×3).'],
  ['w_astral_scepter','성광 궤도셉터','mythic','마법사','신성','chain',116,0.76,190,'orbital','#7dd3fc',{chains:6},'[진화전용] 궤도 레이저 6연쇄 강타 (2×3).'],
  ['w_abyss_blade','심연의 흑요석검','mythic','암살자','공허','melee',144,0.56,66,'void','#a855f7',{crit:0.35},'[진화전용] 심연의 공허 균열 신화 검 (2×3).']
];

export const RELIC_1X2_IDS = new Set([
  'r_wounded_heart', 'r_source_of_life', 'r_quiver', 'r_battle_gloves',
  'r_smith_anvil', 'r_res_core', 'r_lone_crown', 'r_astrolabe',
  'r_wood_shield', 'r_guard_shield'
]);

export const RELIC_2X2_IDS = new Set([
  'r_earthshaker_shield'
]);

export const RELIC_TUPLES = [
  ['r_wounded_heart','불안한 자의 상처받은 마음','rare','cross','+',{maxHp:-10},{dmgPct:0.22,crit:0.18},'[1×2] 최대HP-10 · + 인접 무기 공+22% · 치명+18%'],
  ['r_source_of_life','생명의 근원','rare','cross','+',{maxHp:35,waveHeal:12},{vamp:0.04},'[1×2] 최대HP+35 · 웨이브회복+12 · + 인접 무기 흡혈+4%'],
  ['r_quiver','화살통','common','cross','+',null,{cdrPct:0.25,bonusProj:1,onlyRanged:true},'[1×2] + 인접 원거리/궁수 무기 공속+25% · 투사체+1'],
  ['r_battle_gloves','전투용장갑','rare','cross','+',null,{dmgPct:0.28,cdrPct:0.15,onlyMelee:true},'[1×2] + 인접 근접/전사/광전사 무기 공+28% · 공속+15%'],
  ['r_iron_helm','철제투구','common','down','↓',{maxHp:20},{dmgPct:0.25},'최대HP+20 · ↓ 아래 1칸 무기 공+25%'],
  ['r_wood_shield','나무방패','common','lr','↔',{armor:1,maxHp:18},{dmgPct:0.16},'[1×2] HP+18 방어+1 · ↔ 좌우 무기 공+16%'],
  ['r_guard_shield','철제방패','rare','lr','↔',{armor:3,maxHp:28},{dmgPct:0.24},'[1×2] HP+28 방어+3 · ↔ 좌우 무기 공+24%'],
  ['r_earthshaker_shield','어스쉐이커','unique','cross','+',{armor:6,maxHp:55},{dmgPct:0.32},'[2×2] HP+55 방어+6 · + 십자 인접 무기 공+32%'],
  ['r_viper_vial','독사의 약병','rare','up','↑',null,{dmgPct:0.35},'↑ 위 1칸 무기 공+35%'],
  ['r_powder_keg','화약통','rare','cross','+',{aoePct:0.20},{dmgPct:0.18},'범위+20% · + 십자 4칸 무기 공+18%'],
  ['r_gold_compass','황금 나침반','common','rowR','→',{goldPct:0.18},{cdrPct:0.15},'골드+18% · → 오른쪽 줄 공속+15%'],
  ['r_holy_chalice','성배','rare','up','↑',{waveHeal:12},{cdrPct:0.25},'웨이브 회복+12 · ↑ 위 1칸 공속+25%'],
  ['r_ancient_tome','고대 마도서','unique','ud','↕',{cdrPct:0.08},{cdrPct:0.24},'↕ 상하 1칸 무기 공속+24%'],
  ['r_smith_anvil','대장장이 모루','unique','cross','★',null,{dmgPct:0.22,crit:0.12,ampRelic:1.2},'[1×2] ★ 인접 무기 공+22% · 치명+12% & 석판 1.2배'],
  ['r_lone_crown','고독한 왕관','legendary','diag','✕',{critDmg:0.35},{crit:0.20},'[1×2] 치명피해+35% · ✕ 대각선 치명+20%'],
  ['r_gold_gear','황금 톱니바퀴','unique','down','↓',{cdrPct:0.08},{cdrPct:0.32},'↓ 아래 1칸 무기 공속+32%'],
  ['r_res_core','공명 증폭 코어','legendary','cross','★',null,{cdrPct:0.18,ampRelic:1.65},'[1×2] ★ 인접 무기 공속+18% & 인접 석판 1.65배 증폭!'],
  ['r_vamp_fang','흡혈 송곳니','unique','lr','↔',{vamp:0.08},{dmgPct:0.22},'흡혈 8% · ↔ 좌우 1칸 무기 공+22%'],
  ['r_lucky_clover','행운의 클로버','rare','diag','✕',{luck:0.20},{crit:0.15},'드랍률+20% · ✕ 대각선 4칸 치명+15%'],
  ['r_elem_conv','원소 변환기','unique','ring8','□',{elemDmgPct:0.15},{dmgPct:0.14},'□ 주변 8칸 공+14% & 원소+15%'],
  ['r_wing_boots','날개 부츠','rare','rowL','←',{spdPct:0.18},{cdrPct:0.18},'이속+18% · ← 왼쪽 줄 공속+18%'],
  ['r_hourglass','고대 모래시계','unique','ring8','□',{buffDur:4},{cdrPct:0.14},'□ 주변 8칸 공속+14% & 포션+4초'],
  ['r_rune_tablet','룬 석판','common','up','↑',{maxHp:10},{dmgPct:0.22,cdrPct:0.12},'↑ 위 1칸 공+22% · 공속+12%'],
  ['r_dragon_scale','붉은 용비늘','legendary','cross','+',{maxHp:30,armor:3},{dmgPct:0.20},'HP+30 방어+3 · + 십자 4칸 공+20%'],
  ['r_gold_horseshoe','황금 편자','common','lr','↔',{rerollDisc:1},{crit:0.14},'리롤-1G · ↔ 좌우 1칸 치명+14%'],
  ['r_astrolabe','천체 관측기','legendary','ring8','□',{rngPct:0.22},{dmgPct:0.16,cdrPct:0.12},'[1×2] 사거리+22% · □ 주변 공+16% 공속+12%']
];

export const WEAPONS_LIST = WEAPON_TUPLES.map(t => ({
  id:t[0], name:t[1], tier:t[2], cls:t[3], elem:t[4], style:t[5],
  dmg:t[6], cd:Number((t[7] * CD_SCALE).toFixed(2)), rng:t[8], vfx:t[9], col:t[10], ...t[11], desc:t[12],
  shape: WEAPON_SHAPES[t[0]] || '1x2', type:'weapon'
}));

export const RELICS_LIST = RELIC_TUPLES.map(t => ({
  id:t[0], name:t[1], tier:t[2], dirType:t[3], dirSym:t[4], stat:t[5], dirBuff:t[6], desc:t[7],
  shape: RELIC_2X2_IDS.has(t[0]) ? '2x2' : (RELIC_1X2_IDS.has(t[0]) ? '1x2' : '1x1'), type:'relic'
}));

export const ITEMS_BY_ID = {};
WEAPONS_LIST.forEach(w => ITEMS_BY_ID[w.id] = w);
RELICS_LIST.forEach(r => ITEMS_BY_ID[r.id] = r);
export const TOTAL_CODEX_ITEMS = WEAPONS_LIST.length + RELICS_LIST.length;

// 계단식 2재료 진화(각성 +15%) 및 3재료 대진화(대각성 +30%, 치명+10%) + 성급 계승
export const RECIPES = [
  // 1단계: 일반 -> 희귀 (2재료 / 3재료)
  { mats:['w_hand_axe','w_pebble'], res:'iron_sword', tier:'rare' },
  { mats:['w_wood_bow','w_pebble'], res:'w_crossbow', tier:'rare' },
  { mats:['w_pebble','w_boomerang'], res:'w_slingshot', tier:'rare' },
  { mats:['w_flint_pistol','w_pebble'], res:'w_blunderbuss', tier:'rare' },
  { mats:['w_apprentice_staff','w_pebble'], res:'w_vine_staff', tier:'rare' },
  { mats:['w_wood_club','w_hand_axe'], res:'w_battle_axe', tier:'rare' },
  { mats:['w_wood_club','w_hand_axe','w_pebble'], res:'w_morningstar', tier:'rare' },
  { mats:['w_wood_club','w_flint_pistol','w_pebble'], res:'w_flame_club', tier:'rare' },

  // 2단계: 희귀 -> 유니크 (2재료 / 3재료)
  { mats:['w_viper_dagger','w_scimitar'], res:'w_twin_daggers', tier:'unique' },
  { mats:['w_shuriken','w_ice_staff'], res:'w_chakram', tier:'unique' },
  { mats:['w_crossbow','w_slingshot'], res:'greatbow', tier:'unique' },
  { mats:['iron_sword','w_scimitar'], res:'w_katana', tier:'unique' },
  { mats:['w_vine_staff','w_ice_staff'], res:'w_skull_staff', tier:'unique' },
  { mats:['w_blunderbuss','w_slingshot','w_fire_staff'], res:'w_pump_shotgun', tier:'unique' },
  { mats:['w_apprentice_staff','w_vine_staff','w_cat_bell'], res:'w_open_grimoire', tier:'unique' },
  { mats:['w_blunderbuss','w_flame_club','w_crossbow'], res:'w_hwacha', tier:'unique' },

  // 3단계: 유니크 -> 전설 (2재료 / 3재료)
  { mats:['w_katana','w_ice_staff'], res:'w_frost_sword', tier:'legendary' },
  { mats:['w_steel_spear','w_lightning_ring'], res:'w_thunder_halberd', tier:'legendary' },
  { mats:['w_skull_staff','w_fire_staff'], res:'w_ruby_staff', tier:'legendary' },
  { mats:['w_morningstar','w_battle_axe','w_lightning_ring'], res:'w_earth_hammer', tier:'legendary' },
  { mats:['iron_sword','w_fire_staff','w_flame_club'], res:'w_flame_gsword', tier:'legendary' },
  { mats:['iron_sword','w_open_grimoire','w_steel_spear'], res:'w_excalibur', tier:'legendary' },
  { mats:['greatbow','w_lightning_ring','w_slingshot'], res:'w_sky_longbow', tier:'legendary' },
  { mats:['w_chakram','w_ice_staff','w_open_grimoire'], res:'w_storm_fan', tier:'legendary' },

  // 4단계: 신화 전용 (3재료 대진화)
  { mats:['w_pump_shotgun','w_hwacha','w_clock_turret'], res:'w_judge_gatling', tier:'mythic' },
  { mats:['w_clock_turret','w_bronze_cannon','w_lightning_ring'], res:'w_plasma_railgun', tier:'mythic' },
  { mats:['w_flame_gsword','w_ruby_staff','w_bronze_cannon'], res:'w_dragon_gsword', tier:'mythic' },
  { mats:['w_skull_staff','w_storm_fan','w_twin_daggers'], res:'w_void_scythe', tier:'mythic' },
  { mats:['w_excalibur','w_thunder_halberd','w_steel_spear'], res:'w_sun_lance', tier:'mythic' },
  { mats:['w_sky_longbow','w_ruby_staff','w_hwacha'], res:'w_phoenix_bow', tier:'mythic' },
  { mats:['w_open_grimoire','w_lightning_ring','w_storm_fan'], res:'w_astral_scepter', tier:'mythic' },
  { mats:['w_twin_daggers','w_frost_sword','w_katana'], res:'w_abyss_blade', tier:'mythic' }
];

// 보유 아이템 목록에서 특정 레시피의 재료(2개 또는 3개)가 모두 있는지 탐색
export function findRecipeMaterials(recipe, ownedEntries = [], currentMythicCount = 0) {
  if (!recipe || !ITEMS_BY_ID[recipe.res]) return null;
  const isMythic = recipe.tier === 'mythic' || ITEMS_BY_ID[recipe.res].tier === 'mythic';
  if (isMythic && currentMythicCount >= MAX_MYTHICS_PER_RUN) return null;

  const used = [];
  const usedKeys = new Set();
  for (const matId of recipe.mats) {
    const found = ownedEntries.find(e => e && e.item && e.item.id === matId && !usedKeys.has(e.key));
    if (!found) return null;
    usedKeys.add(found.key);
    used.push(found);
  }
  const inheritedStar = Math.max(1, ...used.map(u => u.item.star || 1));
  const evoTier = recipe.mats.length >= 3 ? 2 : 1;
  return { id: recipe.res, isMythic, evoTier, inheritedStar, used };
}

// 드래그로 겹친 두 아이템(itemA, itemB)으로 발동 가능한 2재료 또는 3재료 레시피 매칭
export function evaluateRecipeMatch(itemA, itemB, currentMythicCount = 0, ownedEntries = []) {
  if (!itemA || !itemB || itemA.id === itemB.id) return null;

  // 3재료 레시피 우선 검사 (보유 목록에 3번째 재료가 있는 경우)
  if (ownedEntries.length > 0) {
    for (const rec of RECIPES) {
      if (rec.mats.length !== 3) continue;
      if (!rec.mats.includes(itemA.id) || !rec.mats.includes(itemB.id)) continue;
      const resDef = ITEMS_BY_ID[rec.res];
      if (!resDef) continue;
      const isMythic = rec.tier === 'mythic' || resDef.tier === 'mythic';
      if (isMythic && currentMythicCount >= MAX_MYTHICS_PER_RUN) continue;

      const thirdId = rec.mats.find(id => id !== itemA.id && id !== itemB.id);
      const thirdEntry = ownedEntries.find(e =>
        e && e.item && e.item.id === thirdId &&
        e.item !== itemA && e.item !== itemB &&
        (!itemA.uid || e.item.uid !== itemA.uid) &&
        (!itemB.uid || e.item.uid !== itemB.uid)
      );
      if (thirdEntry) {
        const inheritedStar = Math.max(itemA.star || 1, itemB.star || 1, thirdEntry.item.star || 1);
        return { id: rec.res, isMythic, evoTier: 2, inheritedStar, thirdEntry };
      }
    }
  }

  // 2재료 레시피 검사
  for (const rec of RECIPES) {
    if (rec.mats.length !== 2) continue;
    const [a, b] = rec.mats;
    if ((a === itemA.id && b === itemB.id) || (a === itemB.id && b === itemA.id)) {
      const resDef = ITEMS_BY_ID[rec.res];
      if (!resDef) continue;
      const isMythic = rec.tier === 'mythic' || resDef.tier === 'mythic';
      if (isMythic && currentMythicCount >= MAX_MYTHICS_PER_RUN) continue;
      const inheritedStar = Math.max(itemA.star || 1, itemB.star || 1);
      return { id: rec.res, isMythic, evoTier: 1, inheritedStar, thirdEntry: null };
    }
  }
  return null;
}

// 한 방 컷 방지 및 타격감 향상을 위한 몬스터 HP 상향
export const ENEMY_TYPES = {
  slime:    { name:'초원 슬라임',       frames:['slime_1','slime_2','slime_3'], hp:62,   spd:36, dmg:8,  r:7,  gold:2 },
  boar:     { name:'뿔멧돼지',          frames:['boar_1','boar_2'],             hp:105,  spd:50, dmg:12, r:8,  gold:3 },
  skeleton: { name:'해골 병사',         frames:['skeleton_1','skeleton_2'],     hp:86,   spd:42, dmg:11, r:8,  gold:3 },
  bat:      { name:'동굴 박쥐',         frames:['bat_open','bat_closed'],       hp:52,   spd:66, dmg:9,  r:7,  gold:2 },
  goblin:   { name:'몽둥이 고블린',     frames:['goblin_1','goblin_2'],         hp:115,  spd:46, dmg:13, r:8,  gold:3, ranged:true },
  boss:     { name:'심연의 다크 메이지', frames:['boss_mage'],                   hp:1480, spd:44, dmg:17, r:14, gold:20, isBoss:true }
};