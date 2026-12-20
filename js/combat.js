// ... existing code ...
function pushProjectile(p) {
  if (!waveState) return;
  if (waveState.projectiles.length >= MAX_PLAYER_PROJ) waveState.projectiles.shift();
  p.trail = [];
  if (p.sprite === 'shuriken' || p.sprite === 'boomerang' || p.sprite === 'void' || p.sprite === 'spin') {
    p.selfSpin = true;
    p.spinAng = Math.random() * Math.PI * 2;
  }
  waveState.projectiles.push(p);
}
// ... existing code ...
  p.walkT = 0;
  p.dustT = 0;
  p.moving = false;
// ... existing code ...
      t: Math.random() * 0.4,
      rng: def.allyRng || 150,
      facing: 1,
      lungeT: 0,
      lungeAng: 0,
      necroT: 2.2
    };
  });
// ... existing code ...
    for (let j = 0; j < maxJumps && curTarget; j++) {
      hitSet.add(curTarget);
      const isRaikiri = rw.id === 'w_raikiri';
      const drawArcCol = isRaikiri ? '#e0f2fe' : arcCol;
      waveState.arcs.push({
        x1: curX, y1: curY, x2: curTarget.x, y2: curTarget.y,
        color: drawArcCol, life: isRaikiri ? 0.25 : 0.20, maxLife: isRaikiri ? 0.25 : 0.20
      });
      damageEnemy(curTarget, rw.dmg * (j === 0 ? 1.0 : 0.85), rw.crit, rw.id, {
        elem: def.elem, vamp: rw.vamp, philoAmp: rw.philoAmp
      });
      addSparkParticles(curTarget.x, curTarget.y, drawArcCol, isRaikiri ? 5 : 3, isRaikiri ? 95 : 75);
      // 고양이 방울 전용: 금빛 음파 링
      if (rw.id === 'w_cat_bell') {
        waveState.slashes.push({
          x: curTarget.x, y: curTarget.y, r: 24, ang: 0,
          isRing: true, ringColor: '#fde047', life: 0.22, maxLife: 0.22
        });
      }
      curX = curTarget.x;
      curY = curTarget.y;
      const nextTarget = findNearestEnemy(curX, curY, 135, hitSet);
      // 뇌절(전설) 피니시: 연쇄 마지막 적 머리 위로 수직 낙뢰 기둥!
      if (isRaikiri && (!nextTarget || j === maxJumps - 1)) {
        waveState.slashes.push({
          x: curX, y: curY, r: 34, ang: 0,
          vfxKind: 'lightning_pillar', life: 0.28, maxLife: 0.28
        });
        addSparkParticles(curX, curY, '#38bdf8', 7, 115);
      }
      curTarget = nextTarget;
    }
    hooks.sfx.shoot();
    return true;
  }

  // 2) 근접(melee) 무기
  if (def.style === 'melee') {
    const reach = rw.rng;
    const reach2 = reach * reach;
    const sx = p.x + Math.cos(baseAng) * (reach * 0.42);
    const sy = p.y + Math.sin(baseAng) * (reach * 0.42);
    const isBleedMelee = def.elem === '출혈';
    waveState.slashes.push({
      x: sx, y: sy,
      r: reach * 0.78,
      ang: baseAng,
      sprite: def.sprite || 'slash',
      tintColor: isBleedMelee ? '#f43f5e' : (rw.id === 'w_viper_dagger' ? '#4ade80' : null),
      auraTier,
      life: 0.18,
      maxLife: 0.18
    });
    // 일반·희귀·전설·신화 근접 무기별 전용 시그니처 이펙트
    if (rw.id === 'w_wood_club') {
      waveState.slashes.push({
        x: sx, y: sy, r: reach * 0.65, ang: 0,
        isRing: true, ringColor: '#d97706', life: 0.20, maxLife: 0.20
      });
      addSparkParticles(sx, sy, '#d6d3d1', 5, 75);
    } else if (rw.id === 'w_viper_dagger') {
      addSparkParticles(sx, sy, '#4ade80', 5, 85);
    } else if (rw.id === 'w_excalibur') {
      // 엑스칼리버(신화): 황금 이중 대검기 + 하늘에서 꽂히는 빛기둥
      waveState.slashes.push({
        x: sx, y: sy, r: reach * 0.92, ang: baseAng,
        vfxKind: 'excalibur_arc', life: 0.26, maxLife: 0.26
      });
      waveState.slashes.push({
        x: sx, y: sy, r: 42, ang: 0,
        vfxKind: 'holy_pillar', life: 0.30, maxLife: 0.30
      });
      addSparkParticles(sx, sy, '#fef08a', 8, 115);
    } else if (rw.id === 'w_frostmourne') {
      // 서리한(신화): 바닥에 펼쳐지는 육각 눈꽃 얼음 마법진
      waveState.slashes.push({
        x: sx, y: sy, r: reach * 0.76, ang: baseAng,
        vfxKind: 'frost_nova', life: 0.34, maxLife: 0.34
      });
      addSparkParticles(sx, sy, '#7dd3fc', 8, 105);
    } else if (rw.id === 'w_dragon_gsword') {
      // 드래곤 슬레이어(전설): 용암 바닥 균열 + 묵직한 미세 진동
      waveState.slashes.push({
        x: sx, y: sy, r: reach * 0.72, ang: baseAng,
        vfxKind: 'lava_crack', life: 0.32, maxLife: 0.32
      });
      addSparkParticles(sx, sy, '#fb923c', 7, 105);
      waveState.shake = Math.max(waveState.shake || 0, 2.2);
    } else if (rw.id === 'w_blood_kiss') {
      // 핏빛 입맞춤(전설): 진홍 X자 쌍검 참격 + 흡혈 혈구 귀환
      waveState.slashes.push({
        x: sx, y: sy, r: reach * 0.68, ang: baseAng,
        vfxKind: 'blood_cross', life: 0.24, maxLife: 0.24
      });
      waveState.slashes.push({
        x: sx, y: sy, tx: p.x, ty: p.y, r: 16, ang: 0,
        vfxKind: 'blood_drain', life: 0.28, maxLife: 0.28
      });
      addSparkParticles(sx, sy, '#e11d48', 6, 95);
    } else if (isBleedMelee) {
      addSparkParticles(sx, sy, '#fb7185', 4, 80);
    }
    for (let i = 0; i < waveState.enemies.length; i++) {
// ... existing code ...
  if (def.cls === '총잡이') {
    waveState.gunShotCount++;
    if (state.stats.synLevels['총잡이'] >= 2 && waveState.gunShotCount % 4 === 0) {
      forceCrit = true;
    }
    // 총잡이 전용: 총구 화염 + 하얀 화약 연기
    const mx = p.x + Math.cos(baseAng) * 16;
    const my = p.y + Math.sin(baseAng) * 16;
    addSparkParticles(mx, my, '#fde047', 4, 95);
    addSparkParticles(mx, my, '#e2e8f0', 3, 45);
  }
// ... existing code ...
    p.moving = true;
    p.walkT += dt * 10;
    // 이동 시 발밑 흙먼지 파티클
    p.dustT = (p.dustT || 0) - dt;
    if (p.dustT <= 0) {
      p.dustT = 0.17;
      addSparkParticles(p.x - p.facing * 4, p.y + 11, '#d6c7a9', 1, 24);
    }
  } else {
    p.vx = 0; p.vy = 0; p.moving = false;
  }
// ... existing code ...
  // 동료(용병) AI & 공격
  waveState.allies.forEach(al => {
    al.orbitAng += dt * 0.9;
    const tx = p.x + Math.cos(al.orbitAng) * 46;
    const ty = p.y + Math.sin(al.orbitAng) * 46;
    al.x += (tx - al.x) * Math.min(1, dt * 6);
    al.y += (ty - al.y) * Math.min(1, dt * 6);
    al.t -= dt;
    if (al.lungeT > 0) al.lungeT = Math.max(0, al.lungeT - dt);

    if (al.def.allyType === 'necro') {
// ... existing code ...
      if (target) {
        al.t = al.cd;
        al.facing = target.x >= al.x ? 1 : -1;
        const atkAng = Math.atan2(target.y - al.y, target.x - al.x);
        al.lungeT = 0.16;
        al.lungeAng = atkAng;
        if (al.def.allyType === 'healer' && al.def.allyHeal) {
// ... existing code ...
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.life -= dt;
    if (pr.selfSpin) pr.spinAng += dt * 19;
    // 화염/빙결/불사조/공허 투사체 비행 중 잔여 파티클
    if ((pr.sprite === 'fire' || pr.sprite === 'ice') && Math.random() < dt * 16) {
      addSparkParticles(pr.x, pr.y, pr.sprite === 'fire' ? '#fb923c' : '#7dd3fc', 1, 32);
    } else if (pr.sprite === 'phoenix' && Math.random() < dt * 24) {
      addSparkParticles(pr.x, pr.y, Math.random() < 0.5 ? '#fde047' : '#f97316', 1, 46);
    } else if (pr.sprite === 'void' && Math.random() < dt * 22) {
      addSparkParticles(pr.x, pr.y, '#c084fc', 1, 42);
    }
    if (pr.life <= 0 || pr.x < ARENA_L - 20 || pr.x > ARENA_R + 20 || pr.y < ARENA_T - 20 || pr.y > ARENA_B + 20) {
// ... existing code ...
        damageEnemy(e, pr.dmg, pr.crit, pr.wid, {
          elem: pr.elem, forceCrit: pr.forceCrit, vamp: pr.rw?.vamp, philoAmp: pr.rw?.philoAmp
        });
        const hitSparkCol = pr.sprite === 'pebble' ? '#a8a29e'
          : (pr.sprite === 'great_arrow' ? '#86efac'
          : (pr.elem === '화염' ? '#fb923c' : (pr.elem === '빙결' ? '#38bdf8' : '#fef08a')));
        addSparkParticles(pr.x, pr.y, hitSparkCol, pr.sprite === 'pebble' ? 4 : 3, 75);
        // 불사조의 활(신화) 깃털 폭발 · 공허의 낫(신화) 공간 균열 수축파
        if (pr.wid === 'w_phoenix_bow') {
          waveState.slashes.push({
            x: pr.x, y: pr.y, r: 44, ang: Math.random() * Math.PI,
            vfxKind: 'phoenix_burst', life: 0.30, maxLife: 0.30
          });
          addSparkParticles(pr.x, pr.y, '#fde047', 6, 105);
        } else if (pr.wid === 'w_void_scythe') {
          waveState.slashes.push({
            x: pr.x, y: pr.y, r: 48, ang: 0,
            vfxKind: 'void_implode', life: 0.28, maxLife: 0.28
          });
          addSparkParticles(pr.x, pr.y, '#a855f7', 6, 95);
        }
        if (pr.explode) {
// ... existing code ...
function drawAspectSprite(g, spr, cx, cy, targetSize, flipX = 1, scaleY = 1, fitMode = 'max', rotRad = 0, scaleX = 1) {
  if (!spr) return;
  const sw = spr.width || 16;
  const sh = spr.height || 16;
  const scale = fitMode === 'height'
    ? (targetSize / Math.max(1, sh))
    : (targetSize / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale * scaleX));
  const dh = Math.max(1, Math.round(sh * scale * scaleY));
  const isHiRes = !!spr._isCustom && (sw > 48 || sh > 48);
  const drawSrc = isHiRes ? SpriteEngine.getBattleSprite(spr, dw, dh) : spr;

  g.save();
  g.translate(Math.round(cx), Math.round(cy));
  if (rotRad) g.rotate(rotRad);
  if (flipX < 0) g.scale(-1, 1);
  g.imageSmoothingEnabled = isHiRes;
  if (isHiRes) g.imageSmoothingQuality = 'high';
  g.drawImage(drawSrc, -Math.round(dw / 2), -Math.round(dh / 2), dw, dh);
  g.restore();
}
// ... existing code ...
  // 7) 동료 & 미니 해골 (공격 돌진/반동 + 뒤뚱 바운스 모션)
  const nowSec = performance.now() * 0.006;
  waveState.allies.forEach(al => {
    const lungeRatio = al.lungeT > 0 ? Math.sin((al.lungeT / 0.16) * Math.PI) : 0;
    const lungeDist = al.def.allyType === 'melee' ? 9 * lungeRatio : -3.5 * lungeRatio;
    const ax = al.x + Math.cos(al.lungeAng || 0) * lungeDist;
    const ay = al.y + Math.sin(al.lungeAng || 0) * lungeDist;
    const alBob = -Math.abs(Math.sin(nowSec + al.uid)) * 2.2;
    const alTilt = Math.sin(nowSec + al.uid) * 0.09;
    g.fillStyle = 'rgba(0,0,0,0.32)';
    g.beginPath(); g.ellipse(ax, ay + 11, 9, 4, 0, 0, Math.PI * 2); g.fill();
    drawAspectSprite(g, getSafeCutoutSprite(SpriteEngine.getItemSprite(al.id)), ax, ay + alBob, 24, al.facing, 1, 'max', alTilt);
  });
  waveState.miniSkels.forEach(sk => {
    const skTilt = Math.sin(nowSec * 1.4 + sk.x) * 0.12;
    drawAspectSprite(g, SpriteEngine.getCharSprite('skeleton_1'), sk.x, sk.y, 17, 1, 1, 'max', skTilt);
  });

  // 8) 플레이어 & 공전 무기 렌더링 (뒤뚱뒤뚱 걷기 + 숨쉬기)
  g.fillStyle = 'rgba(0,0,0,0.38)';
  g.beginPath(); g.ellipse(p.x, p.y + 13, 11, 4.5, 0, 0, Math.PI * 2); g.fill();
  const heroSpr = p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0
    ? SpriteEngine.getWhiteSilhouette(SpriteEngine.getCharSprite(ch.spriteKey))
    : getSafeCutoutSprite(SpriteEngine.getCharSprite(ch.spriteKey));
  const walkBob = p.moving ? -Math.abs(Math.sin(p.walkT)) * 2.8 : 0;
  const walkTilt = p.moving ? Math.sin(p.walkT) * 0.13 : 0;
  const idleBreath = p.moving ? 1 : (1 + Math.sin(nowSec * 0.8) * 0.03);
  drawAspectSprite(g, heroSpr, p.x, p.y + walkBob, 30, p.facing, idleBreath, 'max', walkTilt);
  drawOrbitWeapons(g, p);
  // 전설·신화 무기 보유 시 공전 전용 오라 링 & 원소 반짝임
  let bestTierRank = 0;
  let mythicElemCol = '#fde047';
  for (let i = 0; i < state.bagItems.length; i++) {
    const wd = ITEMS_BY_ID[state.bagItems[i].id];
    if (!wd || wd.type !== 'weapon') continue;
    if (wd.tier === 'mythic') {
      bestTierRank = 2;
      mythicElemCol = wd.id === 'w_frostmourne' ? '#7dd3fc'
        : (wd.id === 'w_phoenix_bow' ? '#fb923c'
        : (wd.id === 'w_void_scythe' ? '#c084fc' : '#fde047'));
      break;
    } else if (wd.tier === 'legendary' && bestTierRank < 1) {
      bestTierRank = 1;
    }
  }
  if (bestTierRank > 0) {
    g.save();
    g.translate(p.x, p.y);
    g.rotate(nowSec * (bestTierRank === 2 ? 0.35 : 0.22));
    g.strokeStyle = bestTierRank === 2 ? mythicElemCol : '#facc15';
    g.globalAlpha = bestTierRank === 2 ? 0.42 : 0.24;
    g.lineWidth = bestTierRank === 2 ? 2 : 1.4;
    g.setLineDash(bestTierRank === 2 ? [10, 6] : [5, 7]);
    g.beginPath();
    g.arc(0, 0, bestTierRank === 2 ? 32 : 28, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    if (Math.random() < (bestTierRank === 2 ? 0.22 : 0.08)) {
      const spAng = Math.random() * Math.PI * 2;
      const spR = 26 + Math.random() * 8;
      addSparkParticles(p.x + Math.cos(spAng) * spR, p.y + Math.sin(spAng) * spR, bestTierRank === 2 ? mythicElemCol : '#fde047', 1, 22);
    }
  }

  // 9) 근접 슬래시 / 링 / 도장 / 전설·신화 시그니처 이펙트 렌더링
  waveState.slashes.forEach(sl => {
    const alpha = clamp(sl.life / Math.max(0.01, sl.maxLife), 0, 1);
    g.save();
    g.globalAlpha = alpha;
    g.translate(sl.x, sl.y);
    if (sl.isRing) {
      const prog = 1 - alpha;
      g.strokeStyle = sl.ringColor || '#fbbf24';
      g.lineWidth = 2.5 * alpha + 0.8;
      g.beginPath();
      g.arc(0, 0, sl.r * (0.35 + prog * 0.75), 0, Math.PI * 2);
      g.stroke();
    } else if (sl.isStamp) {
      g.strokeStyle = '#ef4444';
      g.fillStyle = 'rgba(220,38,38,0.22)';
      g.lineWidth = 2;
      g.fillRect(-16, -9, 32, 18);
      g.strokeRect(-16, -9, 32, 18);
      g.fillStyle = '#fecaca';
      g.font = 'bold 9px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('결재', 0, 1);
    } else {
      const vfxImg = VFX_SPRITES[sl.sprite] || VFX_SPRITES.slash;
      const sz = Math.max(24, sl.r * 1.15);
      if (sl.vfxKind) {
        const prog = 1 - Math.max(0, sl.life / Math.max(0.01, sl.maxLife));
        const fade = Math.max(0, 1 - prog);
        if (sl.vfxKind === 'excalibur_arc') {
          g.rotate(sl.ang || 0);
          g.shadowColor = '#facc15'; g.shadowBlur = 14;
          g.strokeStyle = '#fde047'; g.lineWidth = 7 * fade + 2;
          g.beginPath(); g.arc(0, 0, sl.r * (0.75 + prog * 0.35), -1.15, 1.15); g.stroke();
          g.strokeStyle = '#ffffff'; g.lineWidth = 3 * fade + 1;
          g.beginPath(); g.arc(0, 0, sl.r * (0.78 + prog * 0.35), -1.0, 1.0); g.stroke();
        } else if (sl.vfxKind === 'holy_pillar') {
          const bw = sl.r * (0.65 - prog * 0.45);
          g.shadowColor = '#fde047'; g.shadowBlur = 14;
          g.fillStyle = `rgba(253,224,71,${(0.45 * fade).toFixed(2)})`;
          g.fillRect(-bw, -160, bw * 2, 166);
          g.fillStyle = `rgba(255,255,255,${(0.8 * fade).toFixed(2)})`;
          g.fillRect(-bw * 0.4, -160, bw * 0.8, 166);
          g.strokeStyle = '#fef08a'; g.lineWidth = 2;
          g.beginPath(); g.ellipse(0, 4, sl.r * (0.4 + prog * 0.7), sl.r * 0.28 * (0.4 + prog * 0.7), 0, 0, Math.PI * 2); g.stroke();
        } else if (sl.vfxKind === 'frost_nova') {
          const rad = sl.r * (0.45 + prog * 0.65);
          g.rotate(prog * 0.45);
          g.shadowColor = '#38bdf8'; g.shadowBlur = 10;
          g.strokeStyle = '#bae6fd'; g.lineWidth = 2.2;
          g.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3;
            const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
            if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
          }
          g.closePath(); g.stroke();
          g.strokeStyle = '#38bdf8'; g.lineWidth = 1.6;
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3;
            g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * rad * 1.1, Math.sin(a) * rad * 1.1); g.stroke();
          }
        } else if (sl.vfxKind === 'lava_crack') {
          g.rotate(sl.ang || 0);
          g.shadowColor = '#ea580c'; g.shadowBlur = 10;
          g.strokeStyle = '#f97316'; g.lineWidth = 3.5 * fade + 1;
          for (let k = -1; k <= 1; k++) {
            const a = k * 0.55;
            const len = sl.r * (0.55 + prog * 0.45);
            g.beginPath();
            g.moveTo(0, 0);
            g.lineTo(Math.cos(a + 0.14) * len * 0.5, Math.sin(a + 0.14) * len * 0.5);
            g.lineTo(Math.cos(a - 0.08) * len, Math.sin(a - 0.08) * len);
            g.stroke();
          }
          g.strokeStyle = '#fef08a'; g.lineWidth = 1.5;
          g.beginPath(); g.arc(0, 0, sl.r * 0.35 * (0.5 + prog), 0, Math.PI * 2); g.stroke();
        } else if (sl.vfxKind === 'blood_cross') {
          const len = sl.r * (0.65 + prog * 0.35);
          g.rotate((sl.ang || 0) + Math.PI / 4);
          g.shadowColor = '#e11d48'; g.shadowBlur = 10;
          g.strokeStyle = '#e11d48'; g.lineWidth = 5 * fade + 1.5;
          g.beginPath(); g.moveTo(-len, 0); g.lineTo(len, 0); g.moveTo(0, -len); g.lineTo(0, len); g.stroke();
          g.strokeStyle = '#ffe4e6'; g.lineWidth = 2 * fade + 0.5;
          g.beginPath(); g.moveTo(-len * 0.8, 0); g.lineTo(len * 0.8, 0); g.moveTo(0, -len * 0.8); g.lineTo(0, len * 0.8); g.stroke();
        } else if (sl.vfxKind === 'blood_drain') {
          const dx = (sl.tx ?? sl.x) - sl.x;
          const dy = (sl.ty ?? sl.y) - sl.y;
          g.shadowColor = '#f43f5e'; g.shadowBlur = 8;
          g.fillStyle = '#fb7185';
          for (let k = 0; k < 3; k++) {
            const t = Math.min(1, prog * 1.15 - k * 0.12);
            if (t <= 0) continue;
            const curve = Math.sin(t * Math.PI) * (k - 1) * 14;
            g.beginPath();
            g.arc(dx * t - dy * 0.08 * (k - 1) + curve, dy * t + dx * 0.08 * (k - 1), 3.2 * (1 - t * 0.4), 0, Math.PI * 2);
            g.fill();
          }
        } else if (sl.vfxKind === 'lightning_pillar') {
          g.shadowColor = '#38bdf8'; g.shadowBlur = 14;
          g.strokeStyle = '#38bdf8'; g.lineWidth = 5 * fade + 1.5;
          g.beginPath();
          g.moveTo(0, -155); g.lineTo(-9, -110); g.lineTo(8, -68); g.lineTo(-7, -30); g.lineTo(0, 4);
          g.stroke();
          g.strokeStyle = '#ffffff'; g.lineWidth = 2 * fade + 1;
          g.stroke();
          g.beginPath(); g.arc(0, 2, sl.r * (0.35 + prog * 0.7), 0, Math.PI * 2); g.stroke();
        } else if (sl.vfxKind === 'phoenix_burst') {
          const rad = sl.r * (0.4 + prog * 0.75);
          g.shadowColor = '#f97316'; g.shadowBlur = 12;
          g.strokeStyle = '#f97316'; g.lineWidth = 3 * fade + 1;
          g.beginPath(); g.arc(0, 0, rad, 0, Math.PI * 2); g.stroke();
          g.strokeStyle = '#fde047'; g.lineWidth = 2;
          for (let k = 0; k < 8; k++) {
            const a = (sl.ang || 0) + (k * Math.PI) / 4;
            g.beginPath();
            g.moveTo(Math.cos(a) * rad * 0.55, Math.sin(a) * rad * 0.55);
            g.lineTo(Math.cos(a) * rad * 1.18, Math.sin(a) * rad * 1.18);
            g.stroke();
          }
        } else if (sl.vfxKind === 'void_implode') {
          const rad = Math.max(4, sl.r * (1.15 - prog * 0.95));
          g.shadowColor = '#a855f7'; g.shadowBlur = 14;
          g.fillStyle = `rgba(30,10,50,${(0.55 * fade).toFixed(2)})`;
          g.beginPath(); g.arc(0, 0, rad * 0.5, 0, Math.PI * 2); g.fill();
          g.strokeStyle = '#c084fc'; g.lineWidth = 3;
          g.beginPath(); g.arc(0, 0, rad, 0, Math.PI * 2); g.stroke();
          g.strokeStyle = '#f472b6'; g.lineWidth = 1.5;
          g.beginPath(); g.arc(0, 0, rad * 0.65, 0, Math.PI * 2); g.stroke();
        }
      } else {
        g.rotate(sl.ang || 0);
        if (sl.auraTier >= 2) { g.shadowColor = '#f43f5e'; g.shadowBlur = 10; }
        else if (sl.auraTier === 1) { g.shadowColor = '#facc15'; g.shadowBlur = 6; }
        else if (sl.tintColor) { g.shadowColor = sl.tintColor; g.shadowBlur = 7; }
        g.drawImage(vfxImg, -sz / 2, -sz / 2, sz, sz);
      }
    }
    g.restore();
  });

  // 10) 적 몬스터 렌더링 (박쥐 세로 높이 고정 · 뒤뚱뒤뚱 걷기 · 피격 탄성 · 보스 예고 떨림)
  waveState.enemies.forEach(e => {
    if (e.hp <= 0) return;
    const frames = e.et.frames || ['slime_1'];
    const animIdx = Math.floor(e.animT) % frames.length;
    const frameKey = e.isElite && e.et.eliteFrame ? e.et.eliteFrame : frames[animIdx];
    let spr = SpriteEngine.getCharSprite(frameKey);
    if (e.hitFlash > 0) spr = SpriteEngine.getWhiteSilhouette(spr);
    else spr = getSafeCutoutSprite(spr);
    const fitMode = e.et.fitMode || 'max';
    const sz = e.isBoss ? 52 : (e.isElite ? 34 : (fitMode === 'height' ? 20 : 26));
    const isFlying = fitMode === 'height';
    const hopY = isFlying
      ? Math.sin(e.animT * 1.8) * 3
      : -Math.abs(Math.sin(e.animT * 1.4)) * (e.isBoss ? 3.5 : 2.6);
    const hitSquashX = e.hitFlash > 0 ? 1.16 : 1.0;
    const hitSquashY = e.hitFlash > 0 ? 0.86 : 1.0;
    const baseSquashY = isFlying
      ? 1
      : (e.isBoss ? (1 + Math.sin(e.animT * 0.9) * 0.045) : (1 + Math.sin(e.animT * 2.8) * 0.06));
    const mobTilt = (isFlying || e.isBoss) ? 0 : Math.sin(e.animT * 1.4) * 0.11;
    const bossTelegraph = e.isBoss && e.patternT > 0 && e.patternT <= 0.35;
    const jitterX = bossTelegraph ? (Math.random() - 0.5) * 5 : 0;

    g.fillStyle = 'rgba(0,0,0,0.34)';
    g.beginPath(); g.ellipse(e.x, e.y + sz * 0.42, sz * 0.36, sz * 0.13, 0, 0, Math.PI * 2); g.fill();
    if (bossTelegraph) {
      g.save();
      g.strokeStyle = '#fb7185';
      g.globalAlpha = 0.65;
      g.lineWidth = 2;
      g.beginPath(); g.arc(e.x, e.y, e.r + 7, 0, Math.PI * 2); g.stroke();
      g.restore();
    }
    drawAspectSprite(g, spr, e.x + jitterX, e.y + hopY, sz, e.facing, baseSquashY * hitSquashY, fitMode, mobTilt, hitSquashX);
// ... existing code ...
      g.strokeStyle = pr.sprite === 'great_arrow' ? '#86efac'
        : (pr.sprite === 'shuriken' ? '#fb7185'
        : (pr.sprite === 'boomerang' ? '#fde047'
        : (pr.sprite === 'pebble' ? '#d6d3d1'
        : (pr.elem === '화염' ? '#fb923c'
        : (pr.elem === '빙결' ? '#38bdf8'
        : (pr.elem === '공허' ? '#c084fc'
        : (pr.auraTier >= 2 ? '#f43f5e' : '#fef08a')))))));
      g.lineWidth = pr.sprite === 'great_arrow' ? 3.0 : (pr.auraTier >= 1 ? 3.2 : 2.2);
// ... existing code ...
    const vfxImg = VFX_SPRITES[pr.sprite] || VFX_SPRITES.arrow;
    const ang = pr.selfSpin ? (pr.spinAng || 0) : Math.atan2(pr.vy, pr.vx);
    const pSz = pr.sprite === 'void' ? 24 : (pr.sprite === 'great_arrow' || pr.sprite === 'boomerang' || pr.sprite === 'phoenix' ? 20 : 16);
    g.save();
    g.translate(pr.x, pr.y);
    g.rotate(ang);
    if (pr.sprite === 'phoenix') {
      // 불사조의 활 전용: V자 화염 날개 궤적
      g.shadowColor = '#f97316'; g.shadowBlur = 10;
      g.strokeStyle = '#fde047'; g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(-14, -10); g.lineTo(4, 0); g.lineTo(-14, 10);
      g.stroke();
    } else if (pr.sprite === 'void') {
      // 공허의 낫 전용: 보라빛 회전 잔상 고리
      g.shadowColor = '#a855f7'; g.shadowBlur = 12;
      g.strokeStyle = '#c084fc'; g.lineWidth = 2.4;
      g.beginPath(); g.arc(0, 0, 12, -1.2, 1.8); g.stroke();
    } else if (pr.sprite === 'peacemaker') {
      g.shadowColor = '#facc15'; g.shadowBlur = 8;
    }
    g.drawImage(vfxImg, -pSz / 2, -pSz / 2, pSz, pSz);
    g.restore();
  });
// ... existing code ...
  // 15) 독립 위성 (고장난 나침반 / 블랙홀)
  waveState.orbs.forEach(orb => {
    const ox = p.x + Math.cos(orb.ang) * orb.r;
    const oy = p.y + Math.sin(orb.ang) * orb.r;
    const spr = orb.wid === 'r_blackhole' ? (VFX_SPRITES.blackhole || VFX_SPRITES.void) : VFX_SPRITES.orbital;
    g.drawImage(spr, ox - 8, oy - 8, 16, 16);
  });
// ... existing code ...