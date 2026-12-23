// Mode 1: 10-Second Blind Gift Exchange Claw (Single-Cycle Derangement)
(() => {
  'use strict';
  window.App = window.App || {};
  const {
    getState,
    getActiveStudents,
    ensureClawCycle,
    getCurrentClawTurn,
    recordClawTurn,
    resetClawProgress,
  } = window.App.state;
  const { drawAvatar, drawNameTag } = window.App.avatar;
  const {
    playPop,
    playShoot,
    playBounce,
    playHit,
    playExplosion,
    playFanfare,
    playTick,
  } = window.App.sfx;

const FONT_STACK = '"Sarabun", "Tahoma", "Noto Sans Thai", "Leelawadee UI", sans-serif';

const GIFT_PALETTES = [
  { body: '#ff4d6d', lid: '#c9184a', ribbon: '#ffd43b' },
  { body: '#4dabf7', lid: '#1971c2', ribbon: '#fff3bf' },
  { body: '#51cf66', lid: '#2b8a3e', ribbon: '#ffec99' },
  { body: '#ff922b', lid: '#d9480f', ribbon: '#ffffff' },
  { body: '#b197fc', lid: '#6741d9', ribbon: '#ffe066' },
  { body: '#ff6b9d', lid: '#c2255c', ribbon: '#a5f3fc' },
  { body: '#ffd43b', lid: '#e67700', ribbon: '#e03131' },
  { body: '#20c997', lid: '#099268', ribbon: '#ff8787' },
];

const BUNTING_COLORS = ['#e63946', '#ffbe0b', '#06d6a0', '#118ab2', '#ff70a6', '#fb5607'];
const CONFETTI_COLORS = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#ff70a6', '#ffffff', '#b197fc'];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function polylineLength(points) {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return len;
}

function trimPolyline(points, targetLen) {
  if (points.length <= 1) return points.slice();
  const out = [{ x: points[0].x, y: points[0].y }];
  let remaining = Math.max(0, targetLen);
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const segLen = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    if (segLen <= 0.001) continue;
    if (remaining >= segLen) {
      out.push({ x: curr.x, y: curr.y });
      remaining -= segLen;
    } else {
      const t = remaining / segLen;
      out.push({
        x: prev.x + (curr.x - prev.x) * t,
        y: prev.y + (curr.y - prev.y) * t,
      });
      remaining = 0;
      break;
    }
  }
  return out;
}

function createClawController() {
  let getSize = () => ({ width: 1280, height: 720 });
  let switchMode = () => {};
  let showToast = () => {};
  let overlayEl = null;

  let w = 1280;
  let h = 720;
  let pivotX = 640;
  let pivotY = 176;

  // Phase: 'swing' | 'extend' | 'reel' | 'burst' | 'reveal' | 'all_done' | 'not_enough'
  let phase = 'swing';
  let currentTurn = null;
  let revealData = null;
  let recordingTurn = false;
  let historyOpen = false;

  // Timers & animations
  let elapsed = 0;
  let swingTime = 0;
  let idleTimer = 0;
  let lastTickCeil = 99;
  let extendTimer = 0;
  let reelTimer = 0;
  let burstTimer = 0;
  let revealTimer = 0;
  let shakeTime = 0;
  let shakePower = 0;

  // Claw state
  let clawAngle = 0;
  let hookX = 640;
  let hookY = 230;
  let hookVx = 0;
  let hookVy = 0;
  let bounces = 0;
  let homing = false;
  let targetBox = null;
  let caughtBox = null;
  let ropePoints = [];
  let reelStartPoints = [];
  let reelStartLen = 0;
  let nextBoxId = 1;

  // World entities
  let boxes = [];
  let particles = [];
  let sparkles = [];
  let active = false;

  function isFast() {
    return Boolean(getState().settings.fastMode);
  }

  function updateLayout() {
    const size = getSize();
    w = Math.max(320, size.width);
    h = Math.max(240, size.height);
    pivotX = w / 2;
    pivotY = Math.max(150, Math.min(205, h * 0.25));
    if (phase === 'swing') {
      hookX = pivotX + Math.sin(clawAngle) * 56;
      hookY = pivotY + Math.cos(clawAngle) * 56;
    }
  }

  function makeBox(laneIdx, totalLanes, xOverride) {
    const topBound = Math.max(pivotY + 125, h * 0.44);
    const botBound = h - 62;
    const laneH = Math.max(60, (botBound - topBound) / totalLanes);
    const baseY = topBound + laneH * (laneIdx + 0.5);
    const r = 26 + Math.random() * 10;
    const dir = Math.random() < 0.5 ? -1 : 1;
    const speed = 65 + Math.random() * 100;
    const palette = GIFT_PALETTES[Math.floor(Math.random() * GIFT_PALETTES.length)];
    return {
      id: nextBoxId++,
      type: Math.random() < 0.34 ? 'sack' : 'box',
      x: xOverride ?? (r + 36 + Math.random() * Math.max(80, w - (r + 36) * 2)),
      baseY: clamp(baseY, topBound + r, Math.max(topBound + r, h - r - 28)),
      y: clamp(baseY, topBound + r, Math.max(topBound + r, h - r - 28)),
      r,
      laneIdx,
      vx: dir * speed,
      bobPhase: Math.random() * Math.PI * 2,
      bobSpeed: 2.2 + Math.random() * 1.8,
      bobAmp: 4 + Math.random() * 5,
      tilt: (Math.random() - 0.5) * 0.14,
      palette,
    };
  }

  function spawnBoxes() {
    boxes = [];
    const totalLanes = 3;
    const perLane = 4;
    const usableW = Math.max(200, w - 120);
    for (let lane = 0; lane < totalLanes; lane++) {
      for (let col = 0; col < perLane; col++) {
        const x = 60 + ((col + 0.5) / perLane) * usableW + (Math.random() - 0.5) * 44;
        boxes.push(makeBox(lane, totalLanes, clamp(x, 48, w - 48)));
      }
    }
  }

  function initSparkles() {
    sparkles = [];
    for (let i = 0; i < 28; i++) {
      sparkles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 2 + Math.random() * 4,
        vy: 12 + Math.random() * 20,
        vx: (Math.random() - 0.5) * 14,
        phase: Math.random() * Math.PI * 2,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      });
    }
  }

  function addShake(power, duration) {
    shakePower = Math.max(shakePower, power);
    shakeTime = Math.max(shakeTime, duration);
  }

  function spawnSparks(x, y, count = 14, colorList = ['#ffd43b', '#ffffff', '#ff922b']) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 80 + Math.random() * 240;
      particles.push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 3 + Math.random() * 5,
        rot: 0,
        vrot: 0,
        life: 0.25 + Math.random() * 0.35,
        maxLife: 0.6,
        color: colorList[i % colorList.length],
      });
    }
  }

  function spawnConfetti(x, y, count = 75) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 140 + Math.random() * 420;
      particles.push({
        kind: 'confetti',
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 180,
        size: 6 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
        life: 1.4 + Math.random() * 1.4,
        maxLife: 2.8,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      });
    }
  }

  function resetClawForSwing() {
    phase = 'swing';
    swingTime = Math.random() * Math.PI;
    idleTimer = 0;
    lastTickCeil = 99;
    extendTimer = 0;
    reelTimer = 0;
    burstTimer = 0;
    revealTimer = 0;
    clawAngle = 0;
    bounces = 0;
    homing = false;
    targetBox = null;
    caughtBox = null;
    ropePoints = [{ x: pivotX, y: pivotY }];
    reelStartPoints = [];
    reelStartLen = 0;
    hookX = pivotX;
    hookY = pivotY + 56;
    hookVx = 0;
    hookVy = 0;
    if (boxes.length < 10) spawnBoxes();
  }

  function syncTurn(forceResetBoxes = false) {
    updateLayout();
    const activeCount = getActiveStudents().length;
    if (activeCount < 2) {
      currentTurn = null;
      revealData = null;
      phase = 'not_enough';
      renderOverlay();
      return;
    }

    ensureClawCycle();
    const turn = getCurrentClawTurn();
    if (!turn || !turn.receiver || !turn.giver) {
      currentTurn = null;
      phase = 'all_done';
      if (forceResetBoxes || boxes.length === 0) spawnBoxes();
      renderOverlay();
      return;
    }

    currentTurn = turn;
    revealData = null;
    if (forceResetBoxes || boxes.length === 0) spawnBoxes();
    resetClawForSwing();
    renderOverlay();
  }

  function fireClaw() {
    if (phase !== 'swing' || historyOpen || !currentTurn) return;
    playShoot();
    phase = 'extend';
    extendTimer = 0;
    bounces = 0;
    homing = false;
    targetBox = null;
    const speed = isFast() ? 1100 : 740;
    const dirX = Math.sin(clawAngle);
    const dirY = Math.cos(clawAngle);
    hookX = pivotX + dirX * 56;
    hookY = pivotY + dirY * 56;
    hookVx = dirX * speed;
    hookVy = dirY * speed;
    ropePoints = [{ x: pivotX, y: pivotY }];
    spawnSparks(hookX, hookY, 10, ['#ffffff', '#ffd43b']);
  }

  function findNearestBox(x, y) {
    let best = null;
    let bestDistSq = Infinity;
    for (const box of boxes) {
      const dx = box.x - x;
      const dy = box.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = box;
      }
    }
    return best;
  }

  function grabBox(box) {
    caughtBox = box;
    phase = 'reel';
    reelTimer = 0;
    hookX = box.x;
    hookY = box.y;
    reelStartPoints = [...ropePoints, { x: hookX, y: hookY }];
    reelStartLen = Math.max(40, polylineLength(reelStartPoints));
    playPop();
    playHit();
    addShake(7, 0.22);
    spawnSparks(box.x, box.y, 20, ['#ffd43b', '#ff6b6b', '#ffffff']);
  }

  function completeRevealAndSave() {
    const turn = currentTurn;
    if (!turn || !turn.receiver || !turn.giver) return;

    const bx = pivotX;
    const by = pivotY + 34;
    spawnConfetti(bx, by, 85);
    playExplosion();
    playFanfare();
    addShake(11, 0.32);

    // Replace caught box so arena stays full (12 moving targets)
    if (caughtBox) {
      const idx = boxes.findIndex((b) => b.id === caughtBox.id);
      if (idx !== -1) {
        const lane = caughtBox.laneIdx;
        boxes.splice(idx, 1);
        const sideX = Math.random() < 0.5 ? 48 : w - 48;
        boxes.push(makeBox(lane, 3, sideX));
      }
    }
    caughtBox = null;

    revealData = {
      receiver: turn.receiver,
      giver: turn.giver,
      order: turn.index + 1,
      total: turn.total,
      isLast: turn.index + 1 >= turn.total,
    };

    recordingTurn = true;
    try {
      recordClawTurn();
    } finally {
      recordingTurn = false;
    }

    phase = 'reveal';
    revealTimer = 0;
    renderOverlay();
  }

  function goToNextPlayer() {
    if (phase !== 'reveal' || historyOpen) return;
    playTick();
    syncTurn(false);
  }

  function startFreshRound() {
    playPop();
    resetClawProgress();
    ensureClawCycle();
    syncTurn(true);
    showToast('เริ่มรอบจับฉลากของขวัญรอบใหม่แล้ว!');
  }

  // ---------- Overlay UI (HUD, Reveal Button, History Modal) ----------
  function renderOverlay() {
    if (!overlayEl || !active) return;
    const s = getState();
    const activeCount = getActiveStudents().length;
    const total = s.claw.cycle.length || activeCount;
    const done = s.claw.history.length;
    const pct = total > 0 ? clamp((done / total) * 100, 0, 100) : 0;

    overlayEl.innerHTML = '';

    // Top HUD bar
    const hud = document.createElement('div');
    hud.className = 'claw-hud';

    const progressBox = document.createElement('div');
    progressBox.className = 'claw-progress-box';

    const progressText = document.createElement('div');
    progressText.className = 'claw-progress-label';
    progressText.textContent = `จับแล้ว ${done} / ${total} คน`;

    const track = document.createElement('div');
    track.className = 'claw-progress-track';
    const fill = document.createElement('div');
    fill.className = 'claw-progress-fill';
    fill.style.width = `${pct}%`;
    track.appendChild(fill);

    progressBox.append(progressText, track);
    hud.appendChild(progressBox);

    const hudRight = document.createElement('div');
    hudRight.className = 'claw-hud-right';

    if (s.settings.fastMode) {
      const fastPill = document.createElement('div');
      fastPill.className = 'claw-fast-pill';
      fastPill.textContent = '⚡ โหมดเร่งเวลา';
      hudRight.appendChild(fastPill);
    }

    const histBtn = document.createElement('button');
    histBtn.type = 'button';
    histBtn.className = 'claw-history-btn';
    histBtn.textContent = `📜 ประวัติการจับ (${done})`;
    histBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      playTick();
      historyOpen = !historyOpen;
      renderOverlay();
    });
    hudRight.appendChild(histBtn);
    hud.appendChild(hudRight);
    overlayEl.appendChild(hud);

    // Phase-specific bottom buttons
    if (phase === 'reveal' && revealData) {
      const bar = document.createElement('div');
      bar.className = 'claw-bottom-bar';
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'cta-btn claw-next-btn';
      nextBtn.textContent = revealData.isLast
        ? '🎊 ดูสรุปทั้งหมด (Space)'
        : 'คนต่อไป (Space) ➡️';
      nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        goToNextPlayer();
      });
      bar.appendChild(nextBtn);
      overlayEl.appendChild(bar);
    } else if (phase === 'all_done') {
      const card = document.createElement('div');
      card.className = 'placeholder-card claw-done-card';

      const h2 = document.createElement('h2');
      h2.textContent = '🎉 จับฉลากของขวัญครบทุกคนแล้ว! 🎉';
      const p = document.createElement('p');
      p.textContent = `แลกของขวัญครบทั้ง ${done} คน ไม่มีใครได้ของตัวเองเลย!`;

      const btnRow = document.createElement('div');
      btnRow.className = 'claw-done-actions';

      const viewHistBtn = document.createElement('button');
      viewHistBtn.type = 'button';
      viewHistBtn.className = 'cta-btn claw-btn-hist-lg';
      viewHistBtn.textContent = '📜 ดูประวัติทั้งหมด';
      viewHistBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        playTick();
        historyOpen = true;
        renderOverlay();
      });

      const restartBtn = document.createElement('button');
      restartBtn.type = 'button';
      restartBtn.className = 'cta-btn claw-btn-restart';
      restartBtn.textContent = '🔄 เริ่มรอบใหม่';
      restartBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        startFreshRound();
      });

      const homeBtn = document.createElement('button');
      homeBtn.type = 'button';
      homeBtn.className = 'cta-btn';
      homeBtn.textContent = '🏠 กลับหน้าหลัก';
      homeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        playTick();
        switchMode('lobby');
      });

      btnRow.append(viewHistBtn, restartBtn, homeBtn);
      card.append(h2, p, btnRow);
      overlayEl.appendChild(card);
    } else if (phase === 'not_enough') {
      const card = document.createElement('div');
      card.className = 'placeholder-card';
      const h2 = document.createElement('h2');
      h2.textContent = '🎁 จับฉลากของขวัญ';
      const p = document.createElement('p');
      p.textContent = 'ต้องมีนักเรียนมาเรียนอย่างน้อย 2 คน เพื่อจับฉลากของขวัญ';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cta-btn';
      btn.textContent = '🏠 กลับหน้าหลัก';
      btn.addEventListener('click', () => {
        playTick();
        switchMode('lobby');
      });
      card.append(h2, p, btn);
      overlayEl.appendChild(card);
    }

    // History Modal
    if (historyOpen) {
      const backdrop = document.createElement('div');
      backdrop.className = 'claw-history-backdrop';
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          playTick();
          historyOpen = false;
          renderOverlay();
        }
      });

      const modal = document.createElement('div');
      modal.className = 'claw-history-card';

      const head = document.createElement('div');
      head.className = 'claw-history-header';
      const title = document.createElement('h3');
      title.textContent = `📜 ประวัติการจับฉลากของขวัญ (${done} / ${total} คน)`;
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'close-btn';
      closeBtn.textContent = '✕';
      closeBtn.addEventListener('click', () => {
        playTick();
        historyOpen = false;
        renderOverlay();
      });
      head.append(title, closeBtn);

      const list = document.createElement('div');
      list.className = 'claw-history-list';
      if (s.claw.history.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'claw-history-empty';
        empty.textContent = 'ยังไม่มีประวัติการจับฉลาก — เริ่มคีบกล่องของขวัญคนแรกได้เลย!';
        list.appendChild(empty);
      } else {
        const items = [...s.claw.history].reverse();
        for (const item of items) {
          const row = document.createElement('div');
          row.className = 'claw-history-item';

          const orderEl = document.createElement('span');
          orderEl.className = 'claw-hist-order';
          orderEl.textContent = `#${item.order}`;

          const textEl = document.createElement('span');
          textEl.className = 'claw-hist-text';
          textEl.textContent = `${item.receiverName} 🎁 ได้ของขวัญจาก ${item.giverName}`;

          row.append(orderEl, textEl);
          list.appendChild(row);
        }
      }

      modal.append(head, list);
      backdrop.appendChild(modal);
      overlayEl.appendChild(backdrop);
    }
  }

  // ---------- Drawing Helpers ----------
  function drawBackground(ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#ffe8f0');
    grad.addColorStop(0.28, '#fff4d4');
    grad.addColorStop(0.65, '#ffe194');
    grad.addColorStop(1, '#ffb86b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle festive rays behind stage
    ctx.save();
    ctx.translate(pivotX, h * 0.48);
    ctx.rotate(elapsed * 0.05);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    const rays = 14;
    const maxR = Math.hypot(w, h) * 0.72;
    for (let i = 0; i < rays; i++) {
      const a0 = (i / rays) * Math.PI * 2;
      const a1 = a0 + (Math.PI / rays) * 0.85;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, maxR, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Soft side arcade walls for visual ricochet boundary
    ctx.save();
    ctx.fillStyle = '#c92a2a';
    ctx.strokeStyle = '#2b1d3d';
    ctx.lineWidth = 3;
    ctx.fillRect(0, 0, 14, h);
    ctx.strokeRect(-2, -2, 16, h + 4);
    ctx.fillRect(w - 14, 0, 14, h);
    ctx.strokeRect(w - 14, -2, 16, h + 4);

    // Bottom floor stage
    ctx.fillStyle = '#a61e4d';
    ctx.fillRect(0, h - 18, w, 18);
    ctx.strokeRect(-2, h - 18, w + 4, 20);
    ctx.restore();

    // Lane tracks for mystery boxes
    const topBound = Math.max(pivotY + 125, h * 0.44);
    const botBound = h - 62;
    const laneH = Math.max(60, (botBound - topBound) / 3);
    ctx.save();
    ctx.strokeStyle = 'rgba(130, 62, 20, 0.16)';
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 10]);
    for (let lane = 0; lane < 3; lane++) {
      const ly = topBound + laneH * (lane + 0.5) + 22;
      ctx.beginPath();
      ctx.moveTo(22, ly);
      ctx.lineTo(w - 22, ly);
      ctx.stroke();
    }
    ctx.restore();

    // Top festive bunting flags
    const flagCount = Math.max(10, Math.floor(w / 76));
    const flagW = w / flagCount;
    ctx.save();
    for (let i = 0; i < flagCount; i++) {
      const sway = Math.sin(elapsed * 2 + i * 0.65) * 2;
      ctx.fillStyle = BUNTING_COLORS[i % BUNTING_COLORS.length];
      ctx.strokeStyle = '#2b1d3d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(i * flagW + 2, 0);
      ctx.lineTo((i + 1) * flagW - 2, 0);
      ctx.lineTo((i + 0.5) * flagW + sway, 24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Floating background sparkles
    for (const sp of sparkles) {
      ctx.save();
      ctx.globalAlpha = 0.45 + Math.sin(elapsed * 3.1 + sp.phase) * 0.3;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawMysteryBox(ctx, box, drawX, drawY, scale = 1, rot = 0) {
    const r = box.r;
    const p = box.palette;

    ctx.save();
    ctx.translate(drawX, drawY);
    ctx.rotate(rot);
    ctx.scale(scale, scale);

    // Subtle ground shadow when moving in arena
    if (scale === 1) {
      ctx.fillStyle = 'rgba(43, 29, 61, 0.16)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.96, r * 0.82, r * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = '#241936';
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';

    if (box.type === 'sack') {
      // Santa Mystery Sack
      ctx.fillStyle = p.body;
      ctx.beginPath();
      ctx.moveTo(-r * 0.32, -r * 0.56);
      ctx.bezierCurveTo(-r * 1.02, -r * 0.1, -r * 0.96, r * 0.88, 0, r * 0.9);
      ctx.bezierCurveTo(r * 0.96, r * 0.88, r * 1.02, -r * 0.1, r * 0.32, -r * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Frilly top ruffle
      ctx.fillStyle = p.lid;
      ctx.beginPath();
      ctx.moveTo(-r * 0.44, -r * 0.9);
      ctx.quadraticCurveTo(0, -r * 0.65, r * 0.44, -r * 0.9);
      ctx.lineTo(r * 0.3, -r * 0.52);
      ctx.lineTo(-r * 0.3, -r * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Golden tie cord
      ctx.fillStyle = p.ribbon;
      ctx.beginPath();
      ctx.roundRect(-r * 0.4, -r * 0.62, r * 0.8, r * 0.18, 4);
      ctx.fill();
      ctx.stroke();
    } else {
      // Festive Gift Box
      const bw = r * 1.72;
      const bh = r * 1.48;
      ctx.fillStyle = p.body;
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bh / 2 + 5, bw, bh, 7);
      ctx.fill();
      ctx.stroke();

      // Vertical ribbon
      ctx.fillStyle = p.ribbon;
      ctx.fillRect(-r * 0.22, -bh / 2 + 5, r * 0.44, bh);
      ctx.strokeRect(-r * 0.22, -bh / 2 + 5, r * 0.44, bh);

      // Horizontal ribbon
      ctx.fillRect(-bw / 2, -r * 0.08, bw, r * 0.34);
      ctx.strokeRect(-bw / 2, -r * 0.08, bw, r * 0.34);

      // Lid
      const lw = bw + 8;
      const lh = r * 0.42;
      ctx.fillStyle = p.lid;
      ctx.beginPath();
      ctx.roundRect(-lw / 2, -bh / 2 - 4, lw, lh, 5);
      ctx.fill();
      ctx.stroke();

      // Lid center ribbon
      ctx.fillStyle = p.ribbon;
      ctx.fillRect(-r * 0.24, -bh / 2 - 4, r * 0.48, lh);
      ctx.strokeRect(-r * 0.24, -bh / 2 - 4, r * 0.48, lh);

      // Cute bow on top
      ctx.fillStyle = p.ribbon;
      ctx.beginPath();
      ctx.ellipse(-r * 0.32, -bh / 2 - 11, r * 0.28, r * 0.18, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(r * 0.32, -bh / 2 - 11, r * 0.28, r * 0.18, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -bh / 2 - 9, r * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Mystery "?" badge (never show student names!)
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#241936';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, r * 0.16, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = `900 ${Math.round(r * 0.56)}px ${FONT_STACK}`;
    ctx.fillStyle = '#a61c30';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, r * 0.18);

    ctx.restore();
  }

  function drawActivePlayerPlatform(ctx) {
    // Festive semi-circular perch at top center
    ctx.save();
    ctx.fillStyle = '#ff6b6b';
    ctx.strokeStyle = '#241936';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(pivotX - 132, pivotY - 122, 264, 122, 26);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff9e6';
    ctx.beginPath();
    ctx.roundRect(pivotX - 122, pivotY - 113, 244, 104, 20);
    ctx.fill();
    ctx.restore();

    if (!currentTurn?.receiver) return;

    const bob = phase === 'swing' ? Math.sin(elapsed * 4.5) * 3.5 : 0;
    // Active student avatar
    drawAvatar(ctx, currentTurn.receiver, pivotX, pivotY - 68 + bob, 32, {
      showName: false,
      ringColor: '#ffd43b',
      ringWidth: 4,
    });

    // Bold Thai label for active player
    drawNameTag(ctx, `ตาของ: ${currentTurn.receiver.name}`, pivotX, pivotY - 22, 20);

    // Claw axle gear housing
    ctx.save();
    ctx.fillStyle = '#ffd43b';
    ctx.strokeStyle = '#241936';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawClawHead(ctx, x, y, angle, closed = false, showMagnet = false) {
    ctx.save();
    ctx.translate(x, y);

    // Golden magnetic homing aura when active
    if (showMagnet) {
      const pulse = 26 + Math.sin(elapsed * 22) * 6;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 212, 59, 0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 230, 109, 0.28)';
      ctx.fill();
      ctx.restore();
    }

    ctx.rotate(-angle);
    ctx.strokeStyle = '#241936';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const spread = closed ? 0.34 : 0.72;

    // Left prong
    ctx.save();
    ctx.rotate(spread);
    ctx.fillStyle = '#dee2e6';
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(-10, 18);
    ctx.lineTo(-2, 28);
    ctx.lineTo(4, 18);
    ctx.lineTo(2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Right prong
    ctx.save();
    ctx.rotate(-spread);
    ctx.fillStyle = '#dee2e6';
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(10, 18);
    ctx.lineTo(2, 28);
    ctx.lineTo(-4, 18);
    ctx.lineTo(-2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Claw knuckle cap
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawRopeAndClaw(ctx) {
    if (phase === 'swing') {
      // Aim guide dotted line
      ctx.save();
      ctx.strokeStyle = 'rgba(166, 28, 48, 0.45)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 10]);
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(pivotX + Math.sin(clawAngle) * 260, pivotY + Math.cos(clawAngle) * 260);
      ctx.stroke();
      ctx.restore();

      // Short rope
      ctx.save();
      ctx.strokeStyle = '#3b2a4d';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(hookX, hookY);
      ctx.stroke();
      ctx.restore();

      drawClawHead(ctx, hookX, hookY, clawAngle, false, false);
    } else if (phase === 'extend' || phase === 'reel' || phase === 'burst') {
      // Rope polyline (supports wall ricochet bends!)
      const pts = phase === 'burst'
        ? [{ x: pivotX, y: pivotY }, { x: pivotX, y: pivotY + 34 }]
        : [...ropePoints, { x: hookX, y: hookY }];

      ctx.save();
      ctx.strokeStyle = homing ? '#f59f00' : '#241936';
      ctx.lineWidth = homing ? 7 : 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();

      ctx.strokeStyle = homing ? '#fff3bf' : '#ffd43b';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();

      // Draw bounce node pins
      for (let i = 1; i < ropePoints.length; i++) {
        ctx.fillStyle = '#ff922b';
        ctx.strokeStyle = '#241936';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ropePoints[i].x, ropePoints[i].y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      const lastPt = pts.length >= 2 ? pts[pts.length - 2] : { x: pivotX, y: pivotY };
      const tipPt = pts[pts.length - 1];
      const segAngle = Math.atan2(tipPt.x - lastPt.x, tipPt.y - lastPt.y);

      if (phase === 'extend') {
        drawClawHead(ctx, hookX, hookY, segAngle, false, homing);
      } else if (phase === 'reel') {
        drawClawHead(ctx, hookX, hookY, segAngle, true, false);
        if (caughtBox) {
          const wobble = Math.sin(elapsed * 22) * 0.14;
          drawMysteryBox(ctx, caughtBox, hookX, hookY + caughtBox.r * 0.62, 1.08, wobble);
        }
      } else if (phase === 'burst' && caughtBox) {
        const dur = isFast() ? 0.18 : 0.45;
        const p = clamp(burstTimer / dur, 0, 1);
        const swell = 1 + p * 0.45;
        const shakeX = (Math.random() - 0.5) * (6 + p * 14);
        const shakeY = (Math.random() - 0.5) * (6 + p * 14);
        drawClawHead(ctx, pivotX, pivotY + 28, 0, true, false);
        drawMysteryBox(ctx, caughtBox, pivotX + shakeX, pivotY + 54 + shakeY, swell, Math.sin(elapsed * 55) * 0.2);
      }
    }
  }

  function drawPromptBanner(ctx) {
    if (phase !== 'swing' || !currentTurn) return;
    const limit = isFast() ? 1.8 : 4.0;
    const remain = Math.max(0, limit - idleTimer);
    const label = `กด Space หรือคลิกเพื่อคีบ! (อัตโนมัติใน ${remain.toFixed(1)} วิ)`;

    ctx.save();
    ctx.font = `800 21px ${FONT_STACK}`;
    const textW = ctx.measureText(label).width;
    const pillW = Math.min(w - 40, textW + 40);
    const pillY = pivotY + 122;

    ctx.fillStyle = remain <= 1.5 ? 'rgba(224, 49, 49, 0.92)' : 'rgba(36, 25, 54, 0.86)';
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(pivotX - pillW / 2, pillY - 22, pillW, 44, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff9db';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pivotX, pillY + 1);
    ctx.restore();
  }

  function drawRevealSpotlight(ctx) {
    if (phase !== 'reveal' || !revealData) return;

    // Warm dark-tinted festive spotlight backdrop
    ctx.save();
    ctx.fillStyle = 'rgba(28, 17, 42, 0.62)';
    ctx.fillRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h * 0.48;
    const popScale = Math.min(1, revealTimer / 0.24);
    const bounce = Math.sin(elapsed * 5.2) * 8;

    // Glowing radial burst behind giver
    const glow = ctx.createRadialGradient(cx, cy - 20, 20, cx, cy - 20, Math.min(w, h) * 0.44);
    glow.addColorStop(0, 'rgba(255, 224, 102, 0.92)');
    glow.addColorStop(0.55, 'rgba(255, 146, 43, 0.35)');
    glow.addColorStop(1, 'rgba(255, 146, 43, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy - 20, Math.min(w, h) * 0.44, 0, Math.PI * 2);
    ctx.fill();

    // Spotlight card
    const cardW = Math.min(w - 48, 620);
    const cardH = Math.min(h - 190, 380);
    ctx.translate(cx, cy);
    ctx.scale(0.65 + 0.35 * popScale, 0.65 + 0.35 * popScale);
    ctx.fillStyle = '#fffdf2';
    ctx.strokeStyle = '#241936';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 32);
    ctx.fill();
    ctx.stroke();

    // Header text: Receiver
    ctx.font = `800 22px ${FONT_STACK}`;
    ctx.fillStyle = '#5f3dc4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🎉 ${revealData.receiver.name} ได้ของขวัญจาก:`, 0, -cardH / 2 + 40);

    // Big bouncing Giver Avatar
    const avR = clamp(Math.min(cardH * 0.2, 66), 46, 68);
    drawAvatar(ctx, revealData.giver, 0, -24 + bounce, avR, {
      showName: false,
      ringColor: '#ffd43b',
      ringWidth: 6,
    });

    // Big bold Giver Name
    drawNameTag(ctx, revealData.giver.name, 0, avR + 28, Math.round(clamp(cardW * 0.082, 34, 52)));

    // Next-turn cue badge
    const nextText = revealData.isLast
      ? '✨ ครบทุกคนแล้ว! ยอดเยี่ยมมาก! ✨'
      : `👉 คนต่อไป: ${revealData.giver.name} 🎁`;
    ctx.font = `800 22px ${FONT_STACK}`;
    const pillW = Math.min(cardW - 44, ctx.measureText(nextText).width + 40);
    const pillY = cardH / 2 - 42;
    ctx.fillStyle = revealData.isLast ? '#ffd43b' : '#e6fcf5';
    ctx.strokeStyle = revealData.isLast ? '#d9480f' : '#087f5b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-pillW / 2, pillY - 22, pillW, 44, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = revealData.isLast ? '#4d2100' : '#087f5b';
    ctx.fillText(nextText, 0, pillY + 1);

    ctx.restore();
  }

  function drawParticles(ctx) {
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.kind === 'confetti') {
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // ---------- Controller Lifecycle ----------
  return {
    enter(ctxInfo) {
      active = true;
      getSize = ctxInfo.getSize;
      switchMode = ctxInfo.switchMode;
      showToast = ctxInfo.showToast;
      overlayEl = ctxInfo.overlay || document.getElementById('mode-overlay');
      historyOpen = false;
      updateLayout();
      initSparkles();
      syncTurn(true);
    },
    exit() {
      active = false;
      historyOpen = false;
      if (overlayEl) overlayEl.innerHTML = '';
    },
    onResize() {
      updateLayout();
      initSparkles();
      // Keep boxes inside resized bounds
      const topBound = Math.max(pivotY + 125, h * 0.44);
      const botBound = h - 62;
      const laneH = Math.max(60, (botBound - topBound) / 3);
      for (const b of boxes) {
        b.x = clamp(b.x, b.r + 22, Math.max(b.r + 22, w - b.r - 22));
        b.baseY = clamp(topBound + laneH * (b.laneIdx + 0.5), topBound + b.r, Math.max(topBound + b.r, h - b.r - 28));
      }
    },
    onStateChange() {
      if (!active || recordingTurn) return;
      const s = getState();
      const activeCount = getActiveStudents().length;

      if (activeCount < 2) {
        syncTurn(false);
        return;
      }
      if (s.claw.history.length === 0 && s.claw.currentIndex === 0 && phase !== 'swing') {
        syncTurn(true);
        return;
      }
      renderOverlay();
    },
    onClick() {
      if (historyOpen) return;
      if (phase === 'swing') {
        fireClaw();
      }
    },
    onKeyDown(e) {
      if (e.code === 'Escape' && historyOpen) {
        e.preventDefault();
        historyOpen = false;
        renderOverlay();
        return;
      }
      if (e.code !== 'Space' || historyOpen) return;
      e.preventDefault();
      if (phase === 'swing') {
        fireClaw();
      } else if (phase === 'reveal' && revealTimer >= 0.45) {
        goToNextPlayer();
      }
    },
    update(dt) {
      elapsed += dt;
      if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        if (shakeTime === 0) shakePower = 0;
      }

      // Drifting background sparkles
      for (const sp of sparkles) {
        sp.y += sp.vy * dt;
        sp.x += sp.vx * dt + Math.sin(elapsed * 1.3 + sp.phase) * 10 * dt;
        if (sp.y > h + 12) {
          sp.y = -12;
          sp.x = Math.random() * w;
        }
        if (sp.x < -12) sp.x = w + 12;
        if (sp.x > w + 12) sp.x = -12;
      }

      // Move mystery boxes (keep bobbing softly except caught box)
      for (const b of boxes) {
        if (caughtBox && b.id === caughtBox.id) continue;
        b.bobPhase += b.bobSpeed * dt;
        b.x += b.vx * dt;
        b.y = b.baseY + Math.sin(b.bobPhase) * b.bobAmp;
        const leftWall = b.r + 22;
        const rightWall = w - b.r - 22;
        if (b.x < leftWall) {
          b.x = leftWall;
          b.vx = Math.abs(b.vx);
        } else if (b.x > rightWall) {
          b.x = rightWall;
          b.vx = -Math.abs(b.vx);
        }
      }

      // Particles update
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        if (p.kind === 'confetti') {
          p.vy += 420 * dt;
          p.rot += p.vrot * dt;
        } else {
          p.vx *= 0.94;
          p.vy *= 0.94;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      if (phase === 'swing') {
        const fast = isFast();
        const swingSpeed = fast ? 3.3 : 2.3;
        swingTime += dt;
        clawAngle = Math.sin(swingTime * swingSpeed) * (0.40 * Math.PI);
        hookX = pivotX + Math.sin(clawAngle) * 56;
        hookY = pivotY + Math.cos(clawAngle) * 56;

        if (!historyOpen && currentTurn) {
          idleTimer += dt;
          const limit = fast ? 1.8 : 4.0;
          const remain = limit - idleTimer;
          const ceilSec = Math.ceil(remain);
          if (remain <= 2.0 && ceilSec > 0 && ceilSec < lastTickCeil) {
            lastTickCeil = ceilSec;
            playTick();
          }
          if (idleTimer >= limit) {
            fireClaw();
          }
        }
      } else if (phase === 'extend') {
        extendTimer += dt;
        const speed = isFast() ? 1100 : 740;

        // Magnetic homing after wall/floor bounce (guarantees 1 shot = 1 catch!)
        if (homing) {
          if (!targetBox || !boxes.some((b) => b.id === targetBox.id)) {
            targetBox = findNearestBox(hookX, hookY);
          }
          if (targetBox) {
            const dx = targetBox.x - hookX;
            const dy = targetBox.y - hookY;
            const dist = Math.max(1, Math.hypot(dx, dy));
            const desiredVx = (dx / dist) * speed * 1.15;
            const desiredVy = (dy / dist) * speed * 1.15;
            const forceLock = bounces >= 2 || extendTimer > 1.8;
            if (forceLock) {
              hookVx = desiredVx;
              hookVy = desiredVy;
            } else {
              const steer = Math.min(1, dt * 11);
              hookVx += (desiredVx - hookVx) * steer;
              hookVy += (desiredVy - hookVy) * steer;
              const curSpd = Math.max(1, Math.hypot(hookVx, hookVy));
              hookVx = (hookVx / curSpd) * speed * 1.05;
              hookVy = (hookVy / curSpd) * speed * 1.05;
            }
            if (Math.random() < 0.65) {
              spawnSparks(hookX, hookY, 1, ['#ffd43b', '#fff3bf']);
            }
          }
        }

        hookX += hookVx * dt;
        hookY += hookVy * dt;

        // Hit check against mystery boxes
        for (const box of boxes) {
          const dx = box.x - hookX;
          const dy = box.y - hookY;
          const hitR = box.r + 18;
          if (dx * dx + dy * dy <= hitR * hitR) {
            grabBox(box);
            break;
          }
        }

        if (phase === 'extend') {
          let bounced = false;
          const leftEdge = 20;
          const rightEdge = w - 20;
          const floorEdge = h - 22;

          if (hookX <= leftEdge) {
            hookX = leftEdge;
            hookVx = Math.abs(hookVx);
            bounced = true;
          } else if (hookX >= rightEdge) {
            hookX = rightEdge;
            hookVx = -Math.abs(hookVx);
            bounced = true;
          }

          if (hookY >= floorEdge) {
            hookY = floorEdge;
            hookVy = -Math.abs(hookVy);
            bounced = true;
          } else if (hookY <= pivotY - 12) {
            hookY = pivotY - 12;
            hookVy = Math.abs(hookVy);
            bounced = true;
          }

          if (bounced) {
            playBounce();
            addShake(5, 0.14);
            spawnSparks(hookX, hookY, 14, ['#ffd43b', '#ffffff', '#ff922b']);
            bounces += 1;
            homing = true;
            if (ropePoints.length < 4) {
              ropePoints.push({ x: hookX, y: hookY });
            }
            targetBox = findNearestBox(hookX, hookY);
          }

          // Fail-safe direct homing if somehow still extending too long
          if (extendTimer > 1.8 && !homing) {
            homing = true;
            targetBox = findNearestBox(hookX, hookY);
          }
        }
      } else if (phase === 'reel') {
        const dur = isFast() ? 0.5 : 1.35;
        reelTimer += dt;
        const t = clamp(reelTimer / dur, 0, 1);
        // Smooth ease-in-out
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const targetLen = reelStartLen * (1 - eased) + 34 * eased;
        const trimmed = trimPolyline(reelStartPoints, targetLen);
        const tip = trimmed[trimmed.length - 1] || { x: pivotX, y: pivotY + 34 };
        hookX = tip.x;
        hookY = tip.y;
        ropePoints = trimmed.slice(0, -1);
        if (ropePoints.length === 0) ropePoints = [{ x: pivotX, y: pivotY }];

        if (Math.random() < 0.45) {
          spawnSparks(hookX, hookY + 14, 1, ['#ffd43b', '#ffffff']);
        }

        if (t >= 1) {
          hookX = pivotX;
          hookY = pivotY + 34;
          ropePoints = [{ x: pivotX, y: pivotY }];
          phase = 'burst';
          burstTimer = 0;
        }
      } else if (phase === 'burst') {
        const dur = isFast() ? 0.18 : 0.45;
        burstTimer += dt;
        if (burstTimer >= dur) {
          completeRevealAndSave();
        }
      } else if (phase === 'reveal') {
        revealTimer += dt;
      }
    },
    render(ctx) {
      ctx.save();
      if (shakeTime > 0 && shakePower > 0) {
        const sx = (Math.random() - 0.5) * shakePower * 2;
        const sy = (Math.random() - 0.5) * shakePower * 2;
        ctx.translate(sx, sy);
      }

      drawBackground(ctx);

      // Draw moving mystery gift boxes (skip caughtBox so it renders on the claw)
      for (const box of boxes) {
        if (caughtBox && box.id === caughtBox.id) continue;
        drawMysteryBox(ctx, box, box.x, box.y, 1, box.tilt + Math.sin(box.bobPhase * 0.8) * 0.04);
      }

      // Draw rope, claw, and active player platform
      drawRopeAndClaw(ctx);
      drawActivePlayerPlatform(ctx);
      drawPromptBanner(ctx);

      // Draw reveal spotlight + particles on top
      drawRevealSpotlight(ctx);
      drawParticles(ctx);

      ctx.restore();
    },
  };
}

  window.App.gameClaw = { createClawController };
})();
