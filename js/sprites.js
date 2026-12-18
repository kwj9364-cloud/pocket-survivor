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
  slime_3: [
    "................",
    "......gggg......",
    "....gggggggg....",
    "...gggggggggg...",
    "...gggwwwwggg...",
    "...ggwkggkwgg...",
    "..gggggggggggg..",
    "..gggggggggggg..",
    "..ggggGGGGgggg..",
    "...gggggggggg...",
    "....kkkkkkkk....",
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
  boar_2: [
    "................",
    "...hhhhhhhh.....",
    "..hhhhhhhhhh....",
    ".hhhkhhhhkhhh...",
    "whhhhhhhhhhhhw..",
    "wwhhhhhhhhhhww..",
    ".hhhhhhhhhhhh...",
    "..hhhhhhhhhh....",
    "..hh......hh....",
    "..kk......kk....",
    "................",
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
  drop_red_potion: [
    "......hh........",
    "......hh........",
    ".....cccc.......",
    "....crrrrc......",
    "...crrrrrrc.....",
    "...crrwwrrc.....",
    "...crrrrrrc.....",
    "....cccccc......",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................"
  ],
  drop_blue_potion: [
    "......hh........",
    "......hh........",
    ".....cccc.......",
    "....caaaac......",
    "...caaaaaac.....",
    "...caawwaac.....",
    "...caaaaaac.....",
    "....cccccc......",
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
    shockwave: mk(g => {
      g.fillStyle = '#fbbf24';
      g.fillRect(4, 2, 8, 2); g.fillRect(4, 12, 8, 2);
      g.fillRect(2, 4, 2, 8); g.fillRect(12, 4, 2, 8);
      g.fillStyle = '#fef3c7'; g.fillRect(5, 5, 6, 6);
    }),
    arrow: mk(g => { g.fillStyle = '#a16207'; g.fillRect(2, 7, 10, 2); g.fillStyle = '#e2e8f0'; g.fillRect(11, 6, 3, 4); }),
    bullet: mk(g => { g.fillStyle = '#fde047'; g.fillRect(5, 6, 6, 4); g.fillStyle = '#ffffff'; g.fillRect(7, 7, 3, 2); }),
    fire: mk(g => { g.fillStyle = '#ea580c'; g.fillRect(4, 4, 8, 8); g.fillStyle = '#facc15'; g.fillRect(6, 6, 4, 4); }),
    ice: mk(g => { g.fillStyle = '#38bdf8'; g.fillRect(4, 5, 8, 6); g.fillStyle = '#e0f2fe'; g.fillRect(6, 6, 4, 4); }),
    poison: mk(g => { g.fillStyle = '#16a34a'; g.fillRect(5, 5, 6, 6); g.fillStyle = '#86efac'; g.fillRect(6, 6, 3, 3); }),
    arcane: mk(g => { g.fillStyle = '#9333ea'; g.fillRect(4, 4, 8, 8); g.fillStyle = '#f3e8ff'; g.fillRect(6, 6, 4, 4); }),
    spin: mk(g => { g.fillStyle = '#cbd5e1'; g.fillRect(7, 2, 2, 12); g.fillRect(2, 7, 12, 2); g.fillStyle = '#f59e0b'; g.fillRect(6, 6, 4, 4); }),
    void: mk(g => { g.fillStyle = '#581c87'; g.fillRect(3, 3, 10, 10); g.fillStyle = '#c084fc'; g.fillRect(5, 5, 6, 6); }),
    phoenix: mk(g => { g.fillStyle = '#dc2626'; g.fillRect(2, 4, 12, 8); g.fillStyle = '#fde047'; g.fillRect(5, 6, 6, 4); }),
    stone: mk(g => { g.fillStyle = '#78716c'; g.fillRect(5, 5, 6, 6); g.fillStyle = '#d6d3d1'; g.fillRect(6, 6, 3, 3); }),
    bolt: mk(g => { g.fillStyle = '#facc15'; g.fillRect(4, 3, 8, 10); g.fillStyle = '#ffffff'; g.fillRect(6, 5, 4, 6); }),
    beam: mk(g => { g.fillStyle = '#38bdf8'; g.fillRect(1, 6, 14, 4); g.fillStyle = '#ffffff'; g.fillRect(1, 7, 14, 2); }),
    orbital: mk(g => { g.fillStyle = '#7dd3fc'; g.fillRect(4, 4, 8, 8); g.fillStyle = '#ffffff'; g.fillRect(6, 6, 4, 4); }),
    ebullet: mk(g => { g.fillStyle = '#e11d48'; g.fillRect(4, 4, 8, 8); g.fillStyle = '#fda4af'; g.fillRect(6, 6, 4, 4); })
  };
}

export const VFX_SPRITES = createVfxSprites();

// 커스텀 개별 도트 이미지를 ./assets/sprites/{key}.png 에 추가한 경우, 아래 목록에 키를 등록하세요.
// 방금 분할기로 쪼갠 42종 + 직접 만드신 동료 모험가/기사 스프라이트 키가 등록되어 있습니다!
export const CUSTOM_SPRITE_MANIFEST = new Set([
  // 아군 플레이어블 & 동료 (13종)
  'adventurer_idle', 'knight', 'ranger',
  's_adventurer', 's_knight',
  's_apprentice_mage', 's_cleric', 's_gunslinger',
  's_grand_archer', 's_necromancer', 's_assassin', 's_paladin', 's_berserker',
  // 기본 & 바이옴 몬스터 (19종)
  'slime_1', 'slime_2', 'bat_open', 'bat_closed', 'boar_1',
  'skeleton_1', 'skeleton_2', 'skeleton_lich',
  'goblin_1', 'goblin_2', 'goblin_archer', 'goblin_shaman',
  'gold_goblin', 'scorpion', 'mummy', 'fire_bat', 'lava_golem', 'abyss_eye', 'dark_knight',
  // 엘리트 8종
  'elite_slime', 'elite_goblin', 'elite_skeleton', 'elite_boar',
  'elite_bat', 'elite_mummy', 'elite_golem', 'elite_demon',
  // 4대 바이옴 보스 (4종)
  'boss_slime', 'boss_anubis', 'boss_ifrit', 'boss_mage',
  // 4대 바이옴 바닥 타일 (4종)
  'tile_grass', 'tile_desert', 'tile_volcano', 'tile_abyss',
  // 환경 구조물 16종 (각 바이옴 4종)
  'prop_grass_bush', 'prop_grass_sign', 'prop_grass_stump', 'prop_grass_flowers',
  'prop_desert_cactus', 'prop_desert_pillar', 'prop_desert_pot', 'prop_desert_tumbleweed',
  'prop_volcano_rock', 'prop_volcano_brazier', 'prop_volcano_magma', 'prop_volcano_bones',
  'prop_abyss_obelisk', 'prop_abyss_skulls', 'prop_abyss_candelabra', 'prop_abyss_rune',
  // 고대 성소(제단) & 전투 드랍 (4종)
  'drop_shrine', 'drop_coin', 'drop_meat', 'drop_chest'
]);

// Phase 3: 커스텀 스프라이트 시트 매니페스트
// 시트 이미지 파일을 ./assets/sprites/ 폴더에 배치한 뒤 enabled: true로 켜면 자동으로 격자 분할·여백 트림 후 등록됩니다.
export const SHEET_MANIFEST = [
  {
    enabled: false,
    src: './assets/sprites/sheet_allies.png',
    cols: 4,
    rows: 4,
    keys: [
      'adventurer_idle', 'knight', 'ranger', 's_adventurer',
      's_knight', 's_grand_archer', 's_apprentice_mage', 's_archmage',
      's_necromancer', 's_rogue', 's_assassin', 's_cleric',
      's_paladin', 's_berserker', 's_gunslinger', 's_phoenix'
    ]
  },
  {
    enabled: false,
    src: './assets/sprites/sheet_enemies.png',
    cols: 4,
    rows: 4,
    keys: [
      'slime_1', 'slime_2', 'slime_3', 'bat_open',
      'bat_closed', 'boar_1', 'boar_2', 'skeleton_1',
      'skeleton_2', 'goblin_1', 'goblin_2', 'boss_mage'
    ]
  },
  {
    enabled: false,
    src: './assets/sprites/sheet_creative_items.png',
    cols: 4,
    rows: 3,
    keys: [
      'w_peacemaker', 'w_blood_kiss', 'w_raikiri', 'w_arcana_ring',
      'r_fat_piggy', 'r_approved', 'r_broken_compass', 'r_buldak',
      'r_americano', 'r_yggdrasil', 'r_fafnir_scale', 'r_copier'
    ]
  }
];

class SpriteManager {
  constructor() {
    this.cache = new Map();
    this.rotatedCache = new Map();
    this.cutoutCache = new WeakMap();
    this.loadedCustom = new Set();
    this.failedCustom = new Set();
    this.onCustomLoad = null;

    Object.entries(RAW_CHAR_ART).forEach(([k, grid]) => {
      this.cache.set(k, renderGridToCanvas(grid, CHAR_PAL, 16, 16));
    });
    Object.keys(VFX_SPRITES).forEach(vk => this.tryLoadCustom(`vfx_${vk}`));
    // 등록된 커스텀 PNG 전체를 시작 시 선로딩하여 전투 중 구버전 도트 깜빡임 방지
    this.preloadKeys([...CUSTOM_SPRITE_MANIFEST]);
    SHEET_MANIFEST.forEach(cfg => {
      if (cfg.enabled) this.loadSpriteSheet(cfg);
    });
  }

  // 격자형 스프라이트 시트 PNG를 자동 슬라이싱하여 각 키에 캐싱
  loadSpriteSheet(cfg) {
    if (!cfg || !cfg.src || !cfg.cols || !cfg.rows || !Array.isArray(cfg.keys)) return;
    const img = new Image();
    img.onload = () => {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const cellW = Math.floor(iw / cfg.cols);
      const cellH = Math.floor(ih / cfg.rows);
      if (cellW <= 0 || cellH <= 0) return;

      cfg.keys.forEach((key, idx) => {
        if (!key) return;
        const col = idx % cfg.cols;
        const row = Math.floor(idx / cfg.cols);
        if (row >= cfg.rows) return;
        const cellCanvas = document.createElement('canvas');
        cellCanvas.width = cellW;
        cellCanvas.height = cellH;
        const ctx = cellCanvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, col * cellW, row * cellH, cellW, cellH, 0, 0, cellW, cellH);
        const trimmed = trimTransparentCanvas(cellCanvas);
        trimmed._isCustom = true;
        this.cache.set(key, trimmed);
      });
      this.rotatedCache.clear();
      if (typeof this.onCustomLoad === 'function') this.onCustomLoad(cfg.src);
    };
    img.src = cfg.src;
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
    // 본인 커스텀 PNG가 성공적으로 로드되었으면 최우선 반환
    if (cur && cur._isCustom) return cur;
    // 본인 커스텀 PNG가 없거나 실패했다면, 짝꿍 커스텀 PNG가 있을 때 그것을 우선 사용 (구버전 도트 혼용 방지)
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

  // 도감 미발견 항목용 어두운 실루엣 생성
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

  // 페이퍼 컷아웃 보드게임 스타일: 1px 순백색 스티커 외곽선 자동 생성 및 캐싱
  // (이미 흰색 스티커 외곽선이 포함된 커스텀 PNG에는 이중 테두리를 씌우지 않음)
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
}

export const SpriteEngine = new SpriteManager();

export function drawSpriteFit(canvas, src) {
  if (!canvas || !src) return;
  const ctx = canvas.getContext('2d');
  const isHiRes = !!src._isCustom && (src.width > 48 || src.height > 48);
  ctx.imageSmoothingEnabled = isHiRes;
  if (isHiRes) ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const sw = src.width || 16;
  const sh = src.height || 16;
  const scale = Math.min((canvas.width - 2) / sw, (canvas.height - 2) / sh);
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));
  const dx = Math.floor((canvas.width - dw) / 2);
  const dy = Math.floor((canvas.height - dh) / 2);
  ctx.drawImage(src, dx, dy, dw, dh);
}