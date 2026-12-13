import { ITEMS_BY_ID } from './data.js';

const VFX_PAL = {
  w:'#FFFFFF', l:'#CBD5E1', a:'#94A3B8', s:'#64748B',
  y:'#FACC15', j:'#EA580C', r:'#E11D48', f:'#FB7185',
  t:'#BAE6FD', i:'#38BDF8', q:'#1D4ED8',
  m:'#86EFAC', e:'#22C55E', g:'#15803D',
  z:'#C084FC', p:'#7C3AED', v:'#4C1D95', u:'#D99B58', o:'#1A1412'
};

const VFX_GRIDS = {
  slash:   '................|.........ll.....|........llww....|.......llwwwl...|......llw..wwl..|.....la....wwl..|....la.....www..|...sa......www..|...s.......wwl..|...........ww...|..........lw....|.........l......|................|................|................|................',
  xslash:  '................|..w..........w..|...wm......mw...|....wm....mw....|.....me..em.....|......mwwm......|......mwwm......|.....me..em.....|....gm....mg....|...g........g...|................|................|................|................|................|................',
  stab:    '................|................|................|................|................|..........l.....|....ssaalwww....|..ssaaaalwwwww..|....ssaalwww....|..........l.....|................|................|................|................|................|................',
  arrow:   '................|................|................|...........w....|..........ww....|..ll.....lww....|.laaaaaaawwww...|..wllllllwwwww..|.laaaaaaawwww...|..ll.....lww....|..........ww....|...........w....|................|................|................|................',
  bullet:  '................|................|................|...y............|...jy......uu...|..jjy....uuuyw..|.rjjyy..uuyyyyw.|..jjy....uuuyw..|...jy......uu...|...y............|................|................|................|................|................|................',
  fire:    '................|................|................|........jj......|..r...jjjyy.....|....rrjjyyww....|.r.rjjjyywwww...|..rrjjjyywwww...|....rrjjyyww....|..j...jjjyy.....|........rj......|................|................|................|................|................',
  ice:     '................|.......t........|.....t.w.t......|......twt.......|..t....w....t...|...tt.iwi.tt....|....iwwwwwi.....|..twiwwwwwiwt...|....iwwwwwi.....|...tt.iwi.tt....|..t....w....t...|......twt.......|.....t.w.t......|.......t........|................|................',
  spin:    '................|.......w........|......lwa.......|......lwa.......|......awa.......|..llaawwwaall...|.lwwwwwwwwwwws..|..ssaawwwaass...|......awa.......|......aws.......|......aws.......|.......s........|................|................|................|................',
  beam:    '................|................|................|................|..qqqqqqqqqqqq..|..iiiiiiiiiiii..|.twwwwwwwwwwwwt.|.wwwwwwwwwwwwww.|.twwwwwwwwwwwwt.|..iiiiiiiiiiii..|..qqqqqqqqqqqq..|................|................|................|................|................',
  arcane:  '................|................|....zzzzzzzz....|...zpp....ppz...|..zp..wwww..pz..|..zp.wwwwww.pz..|..zp.wwwwww.pz..|..zp..wwww..pz..|...vpp....ppv...|....vvvvvvvv....|................|................|................|................|................|................',
  void:    '................|.....vvvvvv.....|...vvppppppvv...|..vpzzwwwwzzpv..|.vpzwwwwwwwwzpv.|.vpzwwvvvvwwzpv.|.vpzwwv..vwwzpv.|.vpzwwvvvvwwzpv.|.vpzwwwwwwwwzpv.|..vpzzwwwwzzpv..|...vvppppppvv...|.....vvvvvv.....|................|................|................|................',
  phoenix: '................|......rr........|....rrjjyy......|...rjjyywww.....|..rjjyywwwwy....|..jjyywwwwyy....|.rjjyywwwwyyj...|..jjyywwwwyy....|..rjjyywwwwy....|...rjjyywww.....|....rrjjyy......|......rr........|................|................|................|................',
  ebullet: '................|................|................|................|.....oooooo.....|....oorrrroo....|...oorffrroo....|...oorwwffoo....|...oorffrroo....|....oorrrroo....|.....oooooo.....|................|................|................|................|................'
};

export const VFX_SPRITES = {};
Object.entries(VFX_GRIDS).forEach(([k, str]) => {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 16;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const rows = str.split('|');
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const ch = rows[y]?.[x];
      if (ch && ch !== '.' && VFX_PAL[ch]) {
        g.fillStyle = VFX_PAL[ch];
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  VFX_SPRITES[k] = c;
});

function buildGreatbowSprite() {
  const c = document.createElement('canvas'); c.width = 16; c.height = 64;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  for (let y = 5; y <= 58; y++) px(12, y, (y % 7 === 0 || y % 11 === 0) ? '#c9c1b2' : '#e6e0d4');
  const limbProfile = [];
  for (let y = 1; y <= 62; y++) {
    let cx, halfW;
    if (y <= 5) { cx = 11.4 + (y - 1) * 0.12; halfW = y <= 2 ? 0.8 : 1.2; }
    else if (y < 27) { const t = (y - 5) / 22; cx = 11.2 - Math.sin(t * Math.PI) * 7.2 - t * 3.8; halfW = 1.45 + Math.sin(t * Math.PI) * 0.45; }
    else if (y <= 36) { cx = 7.4; halfW = 1.8; }
    else if (y < 59) { const t = (y - 36) / 23; cx = 7.4 - Math.sin(t * Math.PI) * 7.2 + t * 3.8; halfW = 1.45 + Math.sin(t * Math.PI) * 0.45; }
    else { cx = 11.8 - (y - 59) * 0.15; halfW = y >= 61 ? 0.8 : 1.2; }
    limbProfile.push({ y, x0: Math.round(cx - halfW), x1: Math.round(cx + halfW), isGrip: y >= 27 && y <= 36 });
  }
  limbProfile.forEach(({ y, x0, x1 }) => { for (let x = x0 - 1; x <= x1 + 1; x++) if (x >= 0 && x < 16) px(x, y, '#301812'); });
  for (let x = 10; x <= 13; x++) { px(x, 0, '#301812'); px(x, 63, '#301812'); }
  limbProfile.forEach(({ y, x0, x1, isGrip }) => {
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || x >= 16) continue;
      if (isGrip) px(x, y, (y === 27 || y === 36) ? '#96541e' : ((x + y) % 3 === 0 ? '#96541e' : (x === x1 ? '#542a10' : '#6d3915')));
      else { const rel = x - x0; px(x, y, rel === 0 ? '#e2a54a' : (rel === 1 ? '#c88432' : (x === x1 ? '#6d3915' : '#96541e'))); }
    }
  });
  [4, 5, 58, 59].forEach(y => { px(11, y, '#e6e0d4'); px(12, y, '#e6e0d4'); px(13, y, '#c9c1b2'); });
  return c;
}

function buildIronSwordSprite() {
  const c = document.createElement('canvas'); c.width = 16; c.height = 48;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const bx = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  bx(3, 2, 10, 1, '#f2eccb');
  for (let y = 3; y <= 33; y++) {
    bx(3, y, 1, 1, y < 12 ? '#f2eccb' : '#d3deda');
    bx(4, y, 1, 1, y < 16 ? '#f2eccb' : '#d3deda');
    bx(5, y, 2, 1, y < 10 ? '#d3deda' : '#a3b8c2');
    bx(7, y, 1, 1, (y >= 6 && y <= 30) ? '#333e52' : '#6e8399');
    bx(8, y, 2, 1, y < 10 ? '#a3b8c2' : '#6e8399');
    bx(10, y, 2, 1, '#4f6177');
    bx(12, y, 1, 1, '#333e52');
  }
  bx(4, 3, 2, 1, '#f2eccb'); bx(6, 4, 1, 1, '#f2eccb'); bx(7, 5, 1, 1, '#d3deda'); bx(11, 3, 1, 2, '#333e52');
  bx(0, 33, 2, 4, '#4a2c15'); bx(14, 33, 2, 4, '#4a2c15'); bx(1, 34, 14, 4, '#4a2c15');
  bx(1, 33, 2, 2, '#f0d47a'); bx(13, 33, 2, 2, '#d4a243'); bx(1, 35, 14, 2, '#d4a243');
  bx(2, 34, 12, 1, '#f0d47a'); bx(2, 36, 12, 1, '#9c6a24');
  bx(6, 34, 4, 4, '#9c6a24'); bx(7, 35, 2, 2, '#f0d47a');
  bx(5, 38, 6, 7, '#33180e');
  for (let y = 38; y <= 44; y++) for (let x = 6; x <= 9; x++) bx(x, y, 1, 1, x === 6 ? '#b0652e' : ((x + y) % 2 === 0 ? '#8c4a21' : '#5c2c14'));
  bx(5, 45, 6, 3, '#4a2c15'); bx(6, 45, 4, 2, '#d4a243'); bx(6, 45, 2, 1, '#f0d47a');
  return c;
}

function buildBuiltinSprite(key) {
  if (key === 'greatbow') return buildGreatbowSprite();
  if (key === 'iron_sword') return buildIronSwordSprite();

  const isBoss = key === 'boss_mage', sz = isBoss ? 24 : 16;
  const c = document.createElement('canvas'); c.width = sz; c.height = sz;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const bx = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const ink = '#1a1412';

  if (key.startsWith('adventurer') || key === 'knight' || key === 'ranger') {
    const body = key === 'knight' ? '#e2e8f0' : (key === 'ranger' ? '#4ade80' : '#f5ecda');
    const hair = key === 'knight' ? '#94a3b8' : (key === 'ranger' ? '#166534' : '#854d0e');
    bx(4,2,8,5,hair); bx(5,5,6,4,'#fde6c4'); bx(6,6,1,2,ink); bx(9,6,1,2,ink);
    bx(4,9,8,4,body); if (key.startsWith('adventurer')) bx(4,9,8,1,'#dc2626');
    bx(5,13,2,2,'#593822'); bx(9,13,2,2,'#593822');
  } else if (key.startsWith('slime')) {
    bx(3,6,10,7,'#84cc16'); bx(4,5,8,2,'#d9f99d'); bx(5,8,1,2,ink); bx(10,8,1,2,ink); bx(4,10,2,1,'#fb7185'); bx(10,10,2,1,'#fb7185');
  } else if (key.startsWith('boar')) {
    bx(3,6,10,6,'#b45309'); bx(4,5,7,2,'#451a03'); bx(2,8,3,3,'#fda4af'); bx(2,7,1,2,'#fef3c7'); bx(4,12,2,2,'#451a03'); bx(10,12,2,2,'#451a03');
  } else if (key.startsWith('skeleton')) {
    bx(4,2,8,6,'#f8fafc'); bx(5,4,2,2,ink); bx(9,4,2,2,ink); bx(5,9,6,4,'#cbd5e1'); bx(6,13,1,2,'#f8fafc'); bx(9,13,1,2,'#f8fafc');
  } else if (key.startsWith('bat')) {
    const up = key === 'bat_closed';
    bx(1,up?3:6,14,4,'#7c3aed'); bx(6,5,4,6,'#4c1d95'); bx(7,7,1,1,'#fde047'); bx(9,7,1,1,'#fde047');
  } else if (key.startsWith('goblin')) {
    bx(3,4,10,5,'#86efac'); bx(1,5,2,2,'#86efac'); bx(13,5,2,2,'#86efac'); bx(5,6,1,1,ink); bx(10,6,1,1,ink); bx(5,9,6,4,'#92400e'); bx(5,13,2,2,'#86efac'); bx(9,13,2,2,'#86efac');
  } else if (isBoss) {
    bx(5,2,14,18,'#312e81'); bx(6,4,12,15,'#4338ca'); bx(8,6,8,6,ink); bx(9,8,2,2,'#a3e635'); bx(13,8,2,2,'#a3e635');
    bx(6,18,12,3,'#facc15'); bx(19,4,2,16,'#854d0e'); bx(18,2,4,4,'#a3e635');
  } else if (key === 'drop_meat') { bx(2,7,12,2,'#f5ebd6'); bx(4,5,8,6,'#ea580c'); bx(6,6,4,2,'#fdba74'); }
  else if (key === 'drop_coin') { bx(4,4,8,8,'#eab308'); bx(5,5,6,6,'#fef08a'); bx(7,6,2,4,'#ca8a04'); }
  else if (key === 'drop_chest') { bx(3,5,10,7,'#92400e'); bx(3,7,10,2,'#facc15'); bx(7,7,2,3,'#fef08a'); }
  else if (key === 'drop_red_potion' || key === 'drop_blue_potion') { bx(6,3,4,2,'#a16207'); bx(4,6,8,7,key==='drop_red_potion'?'#ef4444':'#38bdf8'); bx(6,7,2,2,'#ffffff'); }
  else if (key === 'drop_shrine') { bx(4,3,8,10,'#cbd5e1'); bx(6,5,4,6,'#38bdf8'); bx(3,12,10,2,'#64748b'); }
  else {
    const def = ITEMS_BY_ID[key];
    const col = def?.col ? def.col : (def?.type === 'relic' ? '#eab308' : '#e2e8f0');
    if (key === 'r_source_of_life' || key === 'r_wounded_heart') {
      bx(3,5,4,4,'#dc2626'); bx(9,5,4,4,'#dc2626'); bx(4,8,8,4,'#b91c1c'); bx(6,12,4,2,'#991b1b'); bx(4,6,2,2,'#fca5a5');
      if (key === 'r_wounded_heart') { bx(7,1,2,14,'#94a3b8'); bx(5,3,6,2,'#cbd5e1'); }
    } else if (key === 'r_quiver') {
      bx(5,5,6,9,'#92400e'); bx(6,6,4,7,'#b45309'); bx(5,3,2,3,'#f5ecda'); bx(8,2,2,4,'#ef4444'); bx(10,3,2,3,'#f5ecda');
    } else if (key === 'r_battle_gloves') {
      bx(4,3,8,7,'#b45309'); bx(5,4,1,5,'#94a3b8'); bx(7,4,1,5,'#94a3b8'); bx(9,4,1,5,'#94a3b8'); bx(5,10,6,4,'#78350f');
    } else if (key === 'w_excalibur') {
      bx(6,1,4,10,'#38bdf8'); bx(7,2,2,8,'#bae6fd'); bx(3,10,10,2,'#f59e0b'); bx(7,10,2,2,'#ef4444'); bx(7,12,2,3,'#78350f');
    } else if (def?.type === 'relic') {
      bx(3,3,10,10,'#57534e'); bx(4,4,8,8,col); bx(6,6,4,4,'#fef3c7');
    } else if (def && (def.cls === '궁수' || def.vfx === 'arrow')) {
      bx(4,2,2,12,'#96541e'); bx(6,3,2,2,'#e2a54a'); bx(6,11,2,2,'#e2a54a'); bx(9,3,1,10,'#e6e0d4');
    } else if (def?.cls === '총잡이') {
      bx(3,6,9,3,col); bx(3,9,3,4,'#78350f'); bx(11,6,2,2,'#cbd5e1');
    } else if (def?.cls === '마법사') {
      for (let i = 0; i < 8; i++) bx(4 + i, 12 - i, 2, 2, '#78350f');
      bx(10,3,4,4,col); bx(11,4,2,2,'#ffffff');
    } else {
      for (let i = 0; i < 9; i++) bx(3 + i, 11 - i, 2, 2, i < 3 ? '#78350f' : col);
      bx(5,8,3,3,'#eab308');
    }
  }

  const imgData = g.getImageData(0, 0, sz, sz), d = imgData.data, cp = new Uint8ClampedArray(d);
  const has = (x, y) => x >= 0 && x < sz && y >= 0 && y < sz && cp[(y * sz + x) * 4 + 3] > 0;
  for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) {
    if (!has(x, y) && (has(x-1,y) || has(x+1,y) || has(x,y-1) || has(x,y+1))) {
      const p = (y * sz + x) * 4; d[p] = 26; d[p+1] = 20; d[p+2] = 18; d[p+3] = 255;
    }
  }
  g.putImageData(imgData, 0, 0);
  return c;
}

export const SpriteEngine = {
  cache: new Map(),
  rotatedCache: new Map(),
  whiteCache: new WeakMap(),
  customImgs: new Map(),
  failedKeys: new Set(),
  onCustomLoad: null,

  loadCustomImage(key, exts = ['png', 'webp', 'jpg']) {
    if (!key || this.customImgs.has(key) || this.failedKeys.has(key)) return;
    let idx = 0;
    const tryNext = () => {
      if (idx >= exts.length) { this.failedKeys.add(key); return; }
      const ext = exts[idx++];
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (!img.naturalWidth || !img.naturalHeight) return tryNext();
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight; c._id = key;
        const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
        g.drawImage(img, 0, 0);
        this.customImgs.set(key, c);
        this.cache.set(key, c);
        this.rotatedCache.clear();
        if (typeof this.onCustomLoad === 'function') this.onCustomLoad(key);
      };
      img.onerror = tryNext;
      img.src = `./assets/sprites/${key}.${ext}`;
    };
    tryNext();
  },

  preloadKeys(keys = []) {
    keys.forEach(k => this.loadCustomImage(k));
  },

  getWhiteSilhouette(srcCanvas) {
    if (this.whiteCache.has(srcCanvas)) return this.whiteCache.get(srcCanvas);
    const c = document.createElement('canvas'); c.width = srcCanvas.width; c.height = srcCanvas.height;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(srcCanvas, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
    this.whiteCache.set(srcCanvas, c);
    return c;
  },

  getRotatedSprite(srcCanvas, rot = 0) {
    const steps = ((rot % 4) + 4) % 4;
    if (steps === 0) return srcCanvas;
    const key = `${srcCanvas.width}x${srcCanvas.height}_${steps}_${srcCanvas._id || ''}`;
    if (this.rotatedCache.has(key)) return this.rotatedCache.get(key);
    const swap = steps % 2 === 1;
    const c = document.createElement('canvas');
    c.width = swap ? srcCanvas.height : srcCanvas.width;
    c.height = swap ? srcCanvas.width : srcCanvas.height;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.translate(c.width / 2, c.height / 2);
    g.rotate(steps * Math.PI / 2);
    g.drawImage(srcCanvas, -srcCanvas.width / 2, -srcCanvas.height / 2);
    this.rotatedCache.set(key, c);
    return c;
  },

  getCharSprite(key) { return this.getSprite(key); },
  getItemSprite(id) { return this.getSprite(id); },

  getSprite(key) {
    if (this.customImgs.has(key)) return this.customImgs.get(key);
    if (!this.failedKeys.has(key)) this.loadCustomImage(key);
    if (this.cache.has(key)) return this.cache.get(key);
    const built = buildBuiltinSprite(key);
    built._id = key;
    this.cache.set(key, built);
    return built;
  }
};

export function drawSpriteFit(el, spr) {
  if (!el || !spr) return;
  const g = el.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, el.width, el.height);
  const scale = Math.min(el.width / spr.width, el.height / spr.height);
  const dw = Math.max(1, Math.round(spr.width * scale));
  const dh = Math.max(1, Math.round(spr.height * scale));
  g.drawImage(spr, Math.floor((el.width - dw) / 2), Math.floor((el.height - dh) / 2), dw, dh);
}