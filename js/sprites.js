// ============================================================================
// js/sprites.js - 커스텀 PNG 로더 · 폴백 도트 · 외곽선 · 실루엣 캐싱 엔진 (최신)
// ============================================================================

// 개별 PNG가 아직 없는 전직/동료·변종 몬스터용 폴백 별칭 (본인 PNG가 로드되면 자동으로 본인 이미지 우선 사용)
const SPRITE_FALLBACK_ALIAS = {
  s_adventurer: 'adventurer_idle',
  s_knight: 'knight',
  s_archmage: 's_apprentice_mage',
  s_rogue: 's_assassin',
  s_berserker_lord: 's_berserker',
  s_sheriff: 's_gunslinger',
  slime_2: 'slime_1',
  slime_1: 'slime_2',
  bat_closed: 'bat_open',
  bat_open: 'bat_closed',
  skeleton_2: 'skeleton_1',
  skeleton_1: 'skeleton_2',
  goblin_2: 'goblin_1',
  goblin_1: 'goblin_2',
  elite_slime: 'slime_1',
  elite_bat: 'bat_open',
  elite_boar: 'boar_1',
  elite_skeleton: 'skeleton_1',
  elite_goblin: 'goblin_1',
  elite_mummy: 'mummy',
  elite_golem: 'lava_golem',
  elite_demon: 'dark_knight'
};

// 내장 16x16 도트 캐릭터·드랍용 색상 팔레트 (폴백 및 기본 아이콘 생성에 사용)
const CHAR_PAL = {
  h: '#6b4423',
  s: '#f4c7a1',
  S: '#d69f7e',
  k: '#1a1412',
  b: '#3b82f6',
  w: '#f8fafc',
  r: '#ef4444',
  c: '#cbd5e1',
  C: '#64748b',
  y: '#facc15',
  Y: '#ca8a04',
  g: '#4ade80',
  G: '#16a34a',
  p: '#a855f7',
  m: '#94a3b8',
  a: '#38bdf8'
};

const RAW_CHAR_ART = {
  adventurer_idle: [
    "....hhhhhh......",
    "...hhhhhhhh.....",
    "...hssssssh.....",
    "...hskssksh.....",
    "...hssssssh.....",
    "....sSSSSs......",
    "...bbbbbbbb.....",
    "..bbwwwwwwbb....",
    "..bbwrrrrwbb....",
    "..bbwwwwwwbb....",
    "...bbbbbbbb.....",
    "...hhhhhhhh.....",
    "....hh..hh......",
    "....kk..kk......",
    "................",
    "................"
  ],
  knight: [
    "....cccccc......",
    "...cccccccc.....",
    "...cckkkkcc.....",
    "...ccksskcc.....",
    "...cccccccc.....",
    "....CCCCCC......",
    "..cccccccccc....",
    ".ccccyyyycccc...",
    ".cccccccccccc...",
    "..cccccccccc....",
    "...CCCCCCCC.....",
    "....cc..cc......",
    "....CC..CC......",
    "....kk..kk......",
    "................",
    "................"
  ],
  ranger: [
    ".....gggg.......",
    "....gggggg......",
    "...gggggggg.....",
    "...gsksskgg.....",
    "...gssssssg.....",
    "....sSSSSs......",
    "...GGGGGGGG.....",
    "..GGhhhhhhGG....",
    "..GGGGGGGGGG....",
    "...GGGGGGGG.....",
    "....hh..hh......",
    "....hh..hh......",
    "....kk..kk......",
    "................",
    "................",
    "................"
  ],
  slime_1: [
    "................",
    "................",
    ".....gggggg.....",
    "...gggggggggg...",
    "..ggggwwwwgggg..",
    "..gggwkggkwggg..",
    ".gggggggggggggg.",
    ".gggggggggggggg.",
    ".ggggGGGGGGgggg.",
    "..gggggggggggg..",
    "...kkkkkkkkkk...",
    "................",
    "................",
    "................",
    "................",
    "................"
  ],
  slime_2: [
    "................",
    "................",
    "................",
    "....gggggggg....",
    "..gggggggggggg..",
    ".gggggwwwwggggg.",
    ".ggggwkggkwgggg.",
    "gggggggggggggggg",
    "gggggGGGGGGggggg",
    ".gggggggggggggg.",
    "..kkkkkkkkkkkk..",
    "................",
    "................",
    "................",
    "................",
    "................"
  ],
  boar_1: [
    "................",
    "................",
    "...hhhhhhhh.....",
    "..hhhhhhhhhh....",
    ".hhhkhhhhkhhh...",
    "whhhhhhhhhhhhw..",
    "wwhhhhhhhhhhww..",
    ".hhhhhhhhhhhh...",
    "..hhhhhhhhhh....",
    "...hh....hh.....",
    "...kk....kk.....",
    "................",
    "................",
    "................",
    "................",
    "................"
  ],
  skeleton_1: [
    "....wwwwww......",
    "...wwwwwwww.....",
    "...wwkwwkww.....",
    "...wwwwwwww.....",
    "....wwkkww......",
    ".....wwww.......",
    "...wwwwwwww.....",
    "..ww.wwww.ww....",
    ".....wwww.......",
    "....ww..ww......",
    "....ww..ww......",
    "....kk..kk......",
    "................",
    "................",
    "................",
    "................"
  ],
  skeleton_2: [
    "................",
    "....wwwwww......",
    "...wwwwwwww.....",
    "...wwkwwkww.....",
    "...wwwwwwww.....",
    "....wwkkww......",
    "...wwwwwwww.....",
    "..ww.wwww.ww....",
    ".....wwww.......",
    "...ww....ww.....",
    "...kk....kk.....",
    "................",
    "................",
    "................",
    "................",
    "................"
  ],
  bat_open: [
    "................",
    "................",
    "p..............p",
    "pp....pppp....pp",
    "ppp..pppppp..ppp",
    ".pppppkppkppppp.",
    "..pppppppppppp..",
    "...ppppwwpppp...",
    ".....pppppp.....",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................"
  ],
  bat_closed: [
    "................",
    "................",
    "................",
    "......pppp......",
    "....pppppppp....",
    "...pppkppkppp...",
    "..pppppppppppp..",
    ".pp..ppwwpp..pp.",
    "pp....pppp....pp",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................"
  ],
  goblin_1: [
    "................",
    "....gggggg......",
    "..gggggggggg....",
    "...ggrggrgg.....",
    "...gggggggg.....",
    "....gwwwwg......",
    "...rrrrrrrr.....",
    "..rrggggggrr....",
    "...rrrrrrrr.....",
    "....gg..gg......",
    "....kk..kk......",
    "................",
    "................",
    "................",
    "................",
    "................"
  ],
  goblin_2: [
    "................",
    "................",
    "....gggggg......",
    "..gggggggggg....",
    "...ggrggrgg.....",
    "...gggggggg.....",
    "....gwwwwg......",
    "...rrrrrrrr.....",
    "..rrggggggrr....",
    "...gg....gg.....",
    "...kk....kk.....",
    "................",
    "................",
    "................",
    "................",
    "................"
  ],
  boss_mage: [
    ".....pppppp.....",
    "....pppppppp....",
    "...pppppppppp...",
    "..ppkkkkkkkkpp..",
    "..ppkrrkkrrkpp..",
    "..ppkkkkkkkkpp..",
    ".pppppppppppppp.",
    "pppppyyyyyyppppp",
    "pppppppppppppppp",
    "pppppppppppppppp",
    ".pppppppppppppp.",
    "..pppppppppppp..",
    "...pppp..pppp...",
    "....kk....kk....",
    "................",
    "................"
  ],
  drop_coin: [
    "................",
    "......yyyy......",
    ".....yyyyyy.....",
    "....yyywwyyy....",
    "....yyYyyYyy....",
    "....yyYyyYyy....",
    "....yyyyyyyy....",
    ".....yyyyyy.....",
    "......yyyy......",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................"
  ],
  drop_meat: [
    "................",
    "......rrrr......",
    ".....rrrrrr.....",
    "....rrrwwrrr....",
    "...rrrrrrrrrr...",
    "..wwrrrrrrrr....",
    ".wwwwrrrrrr.....",
    "..ww............",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................"
  ],
  drop_chest: [
    "................",
    "...hhhhhhhhhh...",
    "..hhhhhhhhhhhh..",
    "..hhyyyyyyyyhh..",
    "..hhyywwwwyyhh..",
    "..hhyyyyyyyyhh..",
    "..hhhhhhhhhhhh..",
    "...hhhhhhhhhh...",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................"
  ],
  drop_shrine: [
    ".....mmmmmm.....",
    "....mmmmmmmm....",
    ".....mccccm.....",
    ".....mcaacm.....",
    ".....mcaacm.....",
    ".....mccccm.....",
    "....mmmmmmmm....",
    "...mmmmmmmmmm...",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................"
  ]
};

function renderGridToCanvas(grid, pal, w = 16, h = 16) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];
    for (let col = 0; col < row.length; col++) {
      const ch = row[col];
      const color = pal[ch];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(col, r, 1, 1);
      }
    }
  }
  return c;
}

function trimTransparentCanvas(img) {
  const iw = img.naturalWidth || img.width || 32;
  const ih = img.naturalHeight || img.height || 32;
  const tmp = document.createElement('canvas');
  tmp.width = iw;
  tmp.height = ih;
  const ctx = tmp.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);

  try {
    const data = ctx.getImageData(0, 0, iw, ih).data;
    let minX = iw, minY = ih, maxX = -1, maxY = -1;
    for (let y = 0; y < ih; y++) {
      for (let x = 0; x < iw; x++) {
        const a = data[(y * iw + x) * 4 + 3];
        if (a > 12) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX >= minX && maxY >= minY) {
      const cw = maxX - minX + 1;
      const ch = maxY - minY + 1;
      const out = document.createElement('canvas');
      out.width = cw;
      out.height = ch;
      const octx = out.getContext('2d');
      octx.imageSmoothingEnabled = false;
      octx.drawImage(tmp, minX, minY, cw, ch, 0, 0, cw, ch);
      return out;
    }
  } catch (_) {}
  return tmp;
}

function buildFallbackItemCanvas(id) {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = ((hash << 5) - hash) + id.charCodeAt(i);
  const hues = ['#f59e0b', '#38bdf8', '#ef4444', '#22c55e', '#a855f7', '#ec4899', '#eab308', '#14b8a6'];
  const mainCol = hues[Math.abs(hash) % hues.length];
  const isSummon = id.startsWith('s_') || id.startsWith('ally_');
  const isRelic = id.startsWith('r_');

  if (isSummon) {
    ctx.fillStyle = '#1a1412';
    ctx.fillRect(4, 2, 8, 12);
    ctx.fillStyle = mainCol;
    ctx.fillRect(5, 3, 6, 4);
    ctx.fillStyle = '#f4c7a1';
    ctx.fillRect(5, 5, 6, 3);
    ctx.fillStyle = '#1a1412';
    ctx.fillRect(6, 6, 1, 1);
    ctx.fillRect(9, 6, 1, 1);
    ctx.fillStyle = mainCol;
    ctx.fillRect(4, 8, 8, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(7, 9, 2, 2);
  } else if (isRelic) {
    ctx.fillStyle = '#57534e';
    ctx.fillRect(3, 2, 10, 12);
    ctx.fillStyle = '#a8a29e';
    ctx.fillRect(4, 3, 8, 10);
    ctx.fillStyle = mainCol;
    ctx.fillRect(6, 5, 4, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(7, 6, 2, 2);
  } else {
    ctx.fillStyle = '#78350f';
    ctx.fillRect(7, 11, 2, 4);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(5, 10, 6, 2);
    ctx.fillStyle = mainCol;
    ctx.fillRect(6, 2, 4, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(7, 3, 1, 6);
  }
  return c;
}

function createVfxSprites() {
  const mk = (fn) => {
    const c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    fn(g);
    return c;
  };
  return {
    slash: mk(g => { g.fillStyle = '#f8fafc'; g.fillRect(3, 2, 8, 2); g.fillRect(9, 4, 3, 8); g.fillRect(3, 12, 8, 2); }),
    slash_basic: mk(g => { g.fillStyle = '#bae6fd'; g.fillRect(3, 2, 8, 2); g.fillRect(9, 4, 3, 8); g.fillRect(3, 12, 8, 2); g.fillStyle = '#ffffff'; g.fillRect(8, 4, 2, 8); }),
    slash_fire: mk(g => { g.fillStyle = '#ea580c'; g.fillRect(2, 2, 10, 3); g.fillRect(9, 4, 4, 8); g.fillRect(2, 11, 10, 3); g.fillStyle = '#fde047'; g.fillRect(8, 5, 3, 6); }),
    shockwave: mk(g => {
      g.fillStyle = '#fbbf24';
      g.fillRect(4, 2, 8, 2); g.fillRect(4, 12, 8, 2);
      g.fillRect(2, 4, 2, 8); g.fillRect(12, 4, 2, 8);
      g.fillStyle = '#fef3c7'; g.fillRect(5, 5, 6, 6);
    }),
    thrust_poison: mk(g => { g.fillStyle = '#22c55e'; g.fillRect(1, 6, 10, 4); g.fillStyle = '#bef264'; g.fillRect(4, 7, 11, 2); }),
    hit_spark: mk(g => { g.fillStyle = '#facc15'; g.fillRect(7, 1, 2, 14); g.fillRect(1, 7, 14, 2); g.fillStyle = '#ffffff'; g.fillRect(5, 5, 6, 6); }),
    muzzle_fan: mk(g => { g.fillStyle = '#f97316'; g.fillRect(1, 6, 6, 4); g.fillRect(5, 3, 7, 10); g.fillStyle = '#fef08a'; g.fillRect(2, 6, 8, 4); }),
    boom_fire: mk(g => { g.fillStyle = '#dc2626'; g.fillRect(3, 3, 10, 10); g.fillStyle = '#f97316'; g.fillRect(4, 4, 8, 8); g.fillStyle = '#fef08a'; g.fillRect(6, 6, 4, 4); }),
    boom_ice: mk(g => { g.fillStyle = '#0284c7'; g.fillRect(7, 1, 2, 14); g.fillRect(1, 7, 14, 2); g.fillStyle = '#7dd3fc'; g.fillRect(4, 4, 8, 8); g.fillStyle = '#f0f9ff'; g.fillRect(6, 6, 4, 4); }),
    excalibur: mk(g => { g.fillStyle = '#eab308'; g.fillRect(3, 1, 9, 3); g.fillRect(10, 4, 4, 8); g.fillRect(3, 12, 9, 3); g.fillStyle = '#fef9c3'; g.fillRect(9, 4, 3, 8); }),
    frost_nova: mk(g => { g.fillStyle = '#38bdf8'; g.fillRect(7, 1, 2, 14); g.fillRect(1, 7, 14, 2); g.fillRect(3, 3, 10, 2); g.fillRect(3, 11, 10, 2); g.fillStyle = '#e0f2fe'; g.fillRect(6, 6, 4, 4); }),
    blood_cross: mk(g => { g.fillStyle = '#be123c'; for (let i = 2; i < 14; i++) { g.fillRect(i, i, 2, 2); g.fillRect(14 - i, i, 2, 2); } g.fillStyle = '#ffe4e6'; g.fillRect(7, 7, 2, 2); }),
    stamp: mk(g => { g.fillStyle = '#dc2626'; g.fillRect(2, 2, 12, 12); g.fillStyle = '#450a0a'; g.fillRect(4, 4, 8, 8); g.fillStyle = '#fecaca'; g.fillRect(6, 6, 4, 4); }),
    arrow: mk(g => { g.fillStyle = '#a16207'; g.fillRect(2, 7, 10, 2); g.fillStyle = '#e2e8f0'; g.fillRect(11, 6, 3, 4); }),
    great_arrow: mk(g => {
      g.fillStyle = '#22c55e'; g.fillRect(1, 5, 3, 2); g.fillRect(1, 9, 3, 2);
      g.fillStyle = '#78350f'; g.fillRect(2, 7, 10, 2);
      g.fillStyle = '#e2e8f0'; g.fillRect(11, 5, 4, 6);
      g.fillStyle = '#ffffff'; g.fillRect(12, 7, 3, 2);
    }),
    pebble: mk(g => {
      g.fillStyle = '#57534e'; g.fillRect(4, 5, 8, 6); g.fillRect(5, 4, 6, 8);
      g.fillStyle = '#a8a29e'; g.fillRect(5, 5, 5, 5);
      g.fillStyle = '#e7e5e4'; g.fillRect(6, 6, 2, 2);
    }),
    shuriken: mk(g => {
      g.fillStyle = '#475569'; g.fillRect(7, 1, 2, 14); g.fillRect(1, 7, 14, 2);
      g.fillStyle = '#e2e8f0'; g.fillRect(7, 2, 2, 12); g.fillRect(2, 7, 12, 2);
      g.fillStyle = '#ef4444'; g.fillRect(6, 6, 4, 4);
      g.fillStyle = '#1e293b'; g.fillRect(7, 7, 2, 2);
    }),
    boomerang: mk(g => {
      g.fillStyle = '#92400e'; g.fillRect(3, 3, 10, 3); g.fillRect(10, 3, 3, 10);
      g.fillStyle = '#f59e0b'; g.fillRect(4, 4, 8, 2); g.fillRect(10, 4, 2, 8);
      g.fillStyle = '#dc2626'; g.fillRect(9, 4, 3, 3);
    }),
    bullet: mk(g => { g.fillStyle = '#fde047'; g.fillRect(5, 6, 6, 4); g.fillStyle = '#ffffff'; g.fillRect(7, 7, 3, 2); }),
    peacemaker: mk(g => {
      g.fillStyle = '#f97316'; g.fillRect(2, 6, 5, 4);
      g.fillStyle = '#facc15'; g.fillRect(6, 5, 7, 6);
      g.fillStyle = '#ffffff'; g.fillRect(8, 7, 5, 2);
    }),
    fire: mk(g => { g.fillStyle = '#ea580c'; g.fillRect(4, 4, 8, 8); g.fillStyle = '#facc15'; g.fillRect(6, 6, 4, 4); }),
    ice: mk(g => { g.fillStyle = '#38bdf8'; g.fillRect(4, 5, 8, 6); g.fillStyle = '#e0f2fe'; g.fillRect(6, 6, 4, 4); }),
    poison: mk(g => { g.fillStyle = '#16a34a'; g.fillRect(5, 5, 6, 6); g.fillStyle = '#86efac'; g.fillRect(6, 6, 3, 3); }),
    arcane: mk(g => { g.fillStyle = '#9333ea'; g.fillRect(4, 4, 8, 8); g.fillStyle = '#f3e8ff'; g.fillRect(6, 6, 4, 4); }),
    spin: mk(g => { g.fillStyle = '#cbd5e1'; g.fillRect(7, 2, 2, 12); g.fillRect(2, 7, 12, 2); g.fillStyle = '#f59e0b'; g.fillRect(6, 6, 4, 4); }),
    void: mk(g => { g.fillStyle = '#581c87'; g.fillRect(3, 3, 10, 10); g.fillStyle = '#c084fc'; g.fillRect(5, 5, 6, 6); }),
    blackhole: mk(g => {
      g.fillStyle = '#9333ea'; g.fillRect(2, 4, 12, 8); g.fillRect(4, 2, 8, 12);
      g.fillStyle = '#f472b6'; g.fillRect(4, 4, 8, 8);
      g.fillStyle = '#09090b'; g.fillRect(5, 5, 6, 6);
    }),
    phoenix: mk(g => { g.fillStyle = '#dc2626'; g.fillRect(2, 4, 12, 8); g.fillStyle = '#fde047'; g.fillRect(5, 6, 6, 4); }),
    stone: mk(g => { g.fillStyle = '#78716c'; g.fillRect(5, 5, 6, 6); g.fillStyle = '#d6d3d1'; g.fillRect(6, 6, 3, 3); }),
    bolt: mk(g => { g.fillStyle = '#facc15'; g.fillRect(4, 3, 8, 10); g.fillStyle = '#ffffff'; g.fillRect(6, 5, 4, 6); }),
    beam: mk(g => { g.fillStyle = '#38bdf8'; g.fillRect(1, 6, 14, 4); g.fillStyle = '#ffffff'; g.fillRect(1, 7, 14, 2); }),
    orbital: mk(g => { g.fillStyle = '#7dd3fc'; g.fillRect(4, 4, 8, 8); g.fillStyle = '#ffffff'; g.fillRect(6, 6, 4, 4); }),
    ebullet: mk(g => { g.fillStyle = '#e11d48'; g.fillRect(4, 4, 8, 8); g.fillStyle = '#fda4af'; g.fillRect(6, 6, 4, 4); })
  };
}

export const VFX_SPRITES = createVfxSprites();

// 커스텀 개별 도트 이미지 목록 (./assets/sprites/{key}.png)
export const CUSTOM_SPRITE_MANIFEST = new Set([
  // 아군 플레이어블 & 동료 (s_knight / s_berserker_lord 는 파일 추가 시 주석 해제)
  'adventurer_idle', 'knight', 'ranger',
  's_adventurer', 's_archmage', 's_rogue', 's_sheriff',
  // 's_knight', 's_berserker_lord',
  's_apprentice_mage', 's_cleric', 's_gunslinger',
  's_grand_archer', 's_necromancer', 's_assassin', 's_paladin', 's_berserker',

  // 기본 & 바이옴 몬스터 (slime_2 는 파일 추가 시 주석 해제)
  'slime_1', /* 'slime_2', */ 'bat_open', 'bat_closed', 'boar_1',
  'skeleton_1', 'skeleton_2', 'skeleton_lich',
  'goblin_1', 'goblin_2', 'goblin_archer', 'goblin_shaman',
  'gold_goblin', 'scorpion', 'mummy', 'fire_bat', 'lava_golem', 'abyss_eye', 'dark_knight',

  // 엘리트 8종
  'elite_slime', 'elite_goblin', 'elite_skeleton', 'elite_boar',
  'elite_bat', 'elite_mummy', 'elite_golem', 'elite_demon',

  // 4대 바이옴 보스 (4종)
  'boss_slime', 'boss_anubis', 'boss_ifrit', 'boss_mage',

  // 4대 바이옴 바닥 타일 (4종) & 환경 구조물 (16종)
  'tile_grass', 'tile_desert', 'tile_volcano', 'tile_abyss',
  'prop_grass_bush', 'prop_grass_sign', 'prop_grass_stump', 'prop_grass_flowers',
  'prop_desert_cactus', 'prop_desert_pillar', 'prop_desert_pot', 'prop_desert_tumbleweed',
  'prop_volcano_rock', 'prop_volcano_brazier', 'prop_volcano_magma', 'prop_volcano_bones',
  'prop_abyss_obelisk', 'prop_abyss_skulls', 'prop_abyss_candelabra', 'prop_abyss_rune',

  // 제단 & 드랍 (4종)
  'drop_shrine', 'drop_coin', 'drop_meat', 'drop_chest',

  // 전투 VFX & 투사체 시트 1~5 (26종 · 업로드 시 폴백에서 자동 교체)
  'vfx_arrow', 'vfx_great_arrow', 'vfx_pebble', 'vfx_shuriken',
  'vfx_boomerang', 'vfx_bullet', 'vfx_fire', 'vfx_ice',
  'vfx_arcane', 'vfx_peacemaker', 'vfx_phoenix', 'vfx_void',
  'vfx_orbital', 'vfx_blackhole',
  'vfx_excalibur', 'vfx_frost_nova', 'vfx_blood_cross', 'vfx_stamp',
  'vfx_slash_basic', 'vfx_slash_fire', 'vfx_shockwave', 'vfx_thrust_poison',
  'vfx_hit_spark', 'vfx_muzzle_fan', 'vfx_boom_fire', 'vfx_boom_ice',

  // 신규 커스텀 무기 (28종 · greatbow 포함)
  'greatbow', 'iron_sword', 'w_apprentice_staff', 'w_battle_axe', 'w_boomerang',
  'w_fire_staff', 'w_excalibur', 'w_cat_bell', 'w_ice_staff', 'w_pebble',
  'w_dragon_gsword', 'w_flint_pistol', 'w_shuriken', 'w_frostmourne', 'w_frost_sword',
  'w_hand_axe', 'w_flame_gsword', 'w_scimitar', 'w_slingshot', 'w_viper_dagger',
  'w_void_scythe', 'w_phoenix_bow', 'w_blood_kiss', 'w_wood_bow', 'w_arcana_ring',
  'w_peacemaker', 'w_raikiri', 'w_wood_club',

  // 신규 커스텀 석판 · 유물 · 재료 (66종 · 유물 4종 추가 완료)
  'r_aether_core', 'r_philo_stone', 'r_bomb_pouch', 'r_valhalla_flag',
  'r_americano', 'r_ancient_arrow', 'r_angel_feather', 'r_anvil', 'r_bean',
  'r_blackhole', 'r_breakfast', 'r_broken_compass', 'r_chalice', 'r_chicken',
  'r_clover', 'r_coin', 'r_contract_kill', 'r_death_sentence', 'r_diamond',
  'r_dice', 'r_egg', 'r_elem_prism', 'r_fire_essence', 'r_fried_egg',
  'r_gambler_coin', 'r_greed_king', 'r_guild_master', 'r_horseshoe', 'r_ice_essence',
  'r_iron_helm', 'r_iron_shield', 'r_leather_boot', 'r_life_seed', 'r_magnet',
  'r_mana_battery', 'r_mana_thread', 'r_master_key', 'r_merc_contract', 'r_mirror_shield',
  'r_paper_pen', 'r_pickaxe', 'r_piggy_bank', 'r_powder_keg', 'r_quiver',
  'r_reaper_touch', 'r_rune_slab', 'r_scope', 'r_stimulant', 'r_venom_vial',
  'r_whetstone', 'r_wing_boots', 'r_wood_shield', 'r_yggdrasil', 'r_apple',
  'r_archer_mark', 'r_chili', 'r_approved', 'r_decree', 'r_buldak',
  'r_blood_contract', 'r_fafnir_scale', 'r_copier', 'r_loaded_dice', 'r_fat_piggy',
  'r_vending_fish', 'r_rps'
]);

class SpriteManager {
  constructor() {
    this.cache = new Map();
    this.rotatedCache = new Map();
    this.cutoutCache = new WeakMap();
    this.battleMipCache = new WeakMap();
    this.loadedCustom = new Set();
    this.failedCustom = new Set();
    this.onCustomLoad = null;

    // 내장 16x16 도트 기본 캐시 생성
    Object.entries(RAW_CHAR_ART).forEach(([k, grid]) => {
      this.cache.set(k, renderGridToCanvas(grid, CHAR_PAL, 16, 16));
    });

    // 매니페스트 등록 커스텀 PNG 선로딩
    this.preloadKeys([...CUSTOM_SPRITE_MANIFEST]);
  }

  preloadKeys(keys) {
    keys.forEach(k => this.tryLoadCustom(k));
  }

  tryLoadCustom(key) {
    if (!key || this.loadedCustom.has(key)) return;
    if (!CUSTOM_SPRITE_MANIFEST.has(key)) return;
    this.loadedCustom.add(key);

    const img = new Image();
    img.onload = () => {
      let processed;
      // 바닥 타일은 정사각형 이음새를 유지하기 위해 투명 여백 트림을 생략
      if (key.startsWith('tile_')) {
        const iw = img.naturalWidth || img.width || 64;
        const ih = img.naturalHeight || img.height || 64;
        processed = document.createElement('canvas');
        processed.width = iw;
        processed.height = ih;
        const pctx = processed.getContext('2d');
        pctx.imageSmoothingEnabled = false;
        pctx.drawImage(img, 0, 0);
      } else {
        processed = trimTransparentCanvas(img);
      }
      processed._isCustom = true;
      if (key.startsWith('vfx_')) {
        const vk = key.slice(4);
        VFX_SPRITES[vk] = processed;
      } else {
        this.cache.set(key, processed);
      }
      this.rotatedCache.clear();
      if (typeof this.onCustomLoad === 'function') this.onCustomLoad(key);
    };
    img.onerror = () => {
      this.failedCustom.add(key);
    };
    img.src = `./assets/sprites/${key}.png`;
  }

  isCustomLoaded(key) {
    const spr = this.cache.get(key);
    return !!(spr && spr._isCustom);
  }

  // 커스텀 PNG가 로드된 경우에만 반환 (배경 타일/환경 구조물 전용, 폴백 사각형 방지)
  getCustomOnly(key) {
    this.tryLoadCustom(key);
    const spr = this.cache.get(key);
    return (spr && spr._isCustom) ? spr : null;
  }

  getCharSprite(key) {
    this.tryLoadCustom(key);
    const cur = this.cache.get(key);
    if (cur && cur._isCustom) return cur;
    const alias = SPRITE_FALLBACK_ALIAS[key];
    if (alias && alias !== key) {
      this.tryLoadCustom(alias);
      const aliasSpr = this.cache.get(alias);
      if (aliasSpr && aliasSpr._isCustom) return aliasSpr;
    }
    if (cur) return cur;
    if (alias && this.cache.has(alias)) return this.cache.get(alias);
    const fb = buildFallbackItemCanvas(key || 'char');
    this.cache.set(key, fb);
    return fb;
  }

  getItemSprite(id) {
    this.tryLoadCustom(id);
    if (this.cache.has(id)) return this.cache.get(id);
    const alias = SPRITE_FALLBACK_ALIAS[id];
    if (alias) return this.getCharSprite(alias);
    const fb = buildFallbackItemCanvas(id || 'item');
    this.cache.set(id, fb);
    return fb;
  }

  getRotatedSprite(srcCanvas, rot = 0) {
    const r = ((rot % 4) + 4) % 4;
    if (r === 0) return srcCanvas;
    const w = srcCanvas.width, h = srcCanvas.height;
    const out = document.createElement('canvas');
    out.width = (r % 2 === 1) ? h : w;
    out.height = (r % 2 === 1) ? w : h;
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate(r * Math.PI / 2);
    ctx.drawImage(srcCanvas, -w / 2, -h / 2);
    return out;
  }

  getWhiteSilhouette(srcCanvas) {
    const out = document.createElement('canvas');
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(srcCanvas, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    return out;
  }

  // 도감 미발견 항목용 어두운 실루엣 생성 (반투명 미러 그림자에도 재활용)
  getDarkSilhouette(srcCanvas, color = '#2a1f18') {
    if (!srcCanvas) return null;
    const out = document.createElement('canvas');
    out.width = srcCanvas.width || 16;
    out.height = srcCanvas.height || 16;
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(srcCanvas, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, out.width, out.height);
    return out;
  }

  getPaperCutoutSprite(srcCanvas) {
    if (!srcCanvas || srcCanvas._isCustom) return srcCanvas;
    if (this.cutoutCache.has(srcCanvas)) return this.cutoutCache.get(srcCanvas);
    const w = srcCanvas.width || 16;
    const h = srcCanvas.height || 16;
    const pad = 1;
    const out = document.createElement('canvas');
    out.width = w + pad * 2;
    out.height = h + pad * 2;
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    const sil = this.getWhiteSilhouette(srcCanvas);
    const offsets = [
      [-1, 0], [1, 0], [0, -1], [0, 1],
      [-1, -1], [1, -1], [-1, 1], [1, 1]
    ];
    offsets.forEach(([ox, oy]) => {
      ctx.drawImage(sil, pad + ox, pad + oy);
    });
    ctx.drawImage(srcCanvas, pad, pad);
    this.cutoutCache.set(srcCanvas, out);
    return out;
  }

  getBattleSprite(srcCanvas, dw, dh) {
    if (!srcCanvas || !srcCanvas._isCustom) return srcCanvas;
    const sw = srcCanvas.width || 16;
    const sh = srcCanvas.height || 16;
    if (sw <= Math.max(48, dw * 1.5) && sh <= Math.max(48, dh * 1.5)) return srcCanvas;

    const tw = Math.max(1, Math.round(dw));
    const th = Math.max(1, Math.round(dh));
    const key = `${tw}x${th}`;
    let perSrc = this.battleMipCache.get(srcCanvas);
    if (!perSrc) {
      perSrc = new Map();
      this.battleMipCache.set(srcCanvas, perSrc);
    }
    if (perSrc.has(key)) return perSrc.get(key);

    let cur = srcCanvas;
    let cw = sw, ch = sh;
    while (cw * 0.5 > tw * 1.25 && ch * 0.5 > th * 1.25) {
      const nw = Math.max(tw, Math.round(cw * 0.5));
      const nh = Math.max(th, Math.round(ch * 0.5));
      const step = document.createElement('canvas');
      step.width = nw;
      step.height = nh;
      const sctx = step.getContext('2d');
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(cur, 0, 0, nw, nh);
      cur = step;
      cw = nw;
      ch = nh;
    }

    const out = document.createElement('canvas');
    out.width = tw;
    out.height = th;
    const octx = out.getContext('2d');
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(cur, 0, 0, tw, th);
    out._isCustom = true;
    perSrc.set(key, out);
    return out;
  }
}

export const SpriteEngine = new SpriteManager();

export function drawSpriteFit(canvas, src, opts = {}) {
  if (!canvas || !src) return;
  const ctx = canvas.getContext('2d');
  const sw = src.width || 16;
  const sh = src.height || 16;
  canvas.style.imageRendering = 'pixelated';
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const aspect = Math.max(sw / Math.max(1, sh), sh / Math.max(1, sw));
  if (opts.diagonal && aspect >= 1.55) {
    const diagAvail = (Math.min(canvas.width, canvas.height) - 4) * 1.18;
    const scale = Math.min(diagAvail / Math.max(sw, sh), (Math.min(canvas.width, canvas.height) * 0.55) / Math.min(sw, sh));
    const dw = Math.max(1, Math.round(sw * scale));
    const dh = Math.max(1, Math.round(sh * scale));
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(sw >= sh ? -Math.PI / 4 : Math.PI / 4);
    ctx.drawImage(src, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
    return;
  }

  const scale = Math.min((canvas.width - 2) / sw, (canvas.height - 2) / sh);
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));
  const dx = Math.floor((canvas.width - dw) / 2);
  const dy = Math.floor((canvas.height - dh) / 2);
  ctx.drawImage(src, dx, dy, dw, dh);
}