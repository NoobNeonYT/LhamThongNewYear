// App controller: Canvas loop, Lobby Pre-Show, Admin Modal, sound/fullscreen toggles, mode registry.
(() => {
  'use strict';
  window.App = window.App || {};
  const {
    getState,
    subscribe,
    getActiveStudents,
    getEligibleArenaStudents,
    setStudentAbsent,
    setAllPresent,
    replaceStudentsFromText,
    restoreDefaultStudents,
    updateSettings,
    resetClawProgress,
    resetArenaWinners,
  } = window.App.state;
  const { drawAvatar } = window.App.avatar;
  const {
    setMuted,
    isMuted,
    toggleMute,
    playPop,
    playBounce,
    playTick,
  } = window.App.sfx;
  const { createClawController } = window.App.gameClaw;
  const { createArenaController } = window.App.gameArena;

const CONFETTI_COLORS = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#ff70a6', '#ffffff'];
const BUNTING_COLORS = ['#e63946', '#ffbe0b', '#06d6a0', '#118ab2', '#ff70a6', '#fb5607'];

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const stageEl = document.getElementById('stage');
const lobbyOverlay = document.getElementById('lobby-overlay');
const modeOverlay = document.getElementById('mode-overlay');
const headerCountEl = document.getElementById('header-student-count');
const modeButtons = [...document.querySelectorAll('.mode-btn')];
const btnSound = document.getElementById('btn-sound');
const btnFullscreen = document.getElementById('btn-fullscreen');
const btnAdmin = document.getElementById('btn-admin');
const adminModal = document.getElementById('admin-modal');
const btnAdminClose = document.getElementById('btn-admin-close');
const optExcludeWinners = document.getElementById('opt-exclude-winners');
const optFastMode = document.getElementById('opt-fast-mode');
const adminClawStatus = document.getElementById('admin-claw-status');
const adminArenaStatus = document.getElementById('admin-arena-status');
const btnResetClaw = document.getElementById('btn-reset-claw');
const btnResetArena = document.getElementById('btn-reset-arena');
const adminAttendanceSummary = document.getElementById('admin-attendance-summary');
const btnAllPresent = document.getElementById('btn-all-present');
const adminStudentGrid = document.getElementById('admin-student-grid');
const adminNamesInput = document.getElementById('admin-names-input');
const btnSaveNames = document.getElementById('btn-save-names');
const btnRestoreDefault = document.getElementById('btn-restore-default');
const toastEl = document.getElementById('toast');

let viewW = 1280;
let viewH = 720;
let lastTime = 0;
let toastTimer = null;
let currentModeName = 'lobby';
const modeRegistry = new Map();

// Initialize muted state from saved settings
setMuted(getState().settings.muted);

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2400);
}

// ---------- Festive Background Helpers ----------
function drawFestiveBackdrop(context, w, h, elapsed, softMode = false) {
  const grad = context.createLinearGradient(0, 0, 0, h);
  if (softMode) {
    grad.addColorStop(0, '#fff3cd');
    grad.addColorStop(0.55, '#ffe0a3');
    grad.addColorStop(1, '#ffc971');
  } else {
    grad.addColorStop(0, '#fff9db');
    grad.addColorStop(0.45, '#ffefc2');
    grad.addColorStop(1, '#ffd166');
  }
  context.fillStyle = grad;
  context.fillRect(0, 0, w, h);

  // Subtle decorative radial sunburst
  context.save();
  context.translate(w / 2, h * 0.42);
  context.fillStyle = 'rgba(255, 255, 255, 0.22)';
  const rays = 14;
  const maxR = Math.hypot(w, h) * 0.65;
  context.rotate(elapsed * 0.04);
  for (let i = 0; i < rays; i++) {
    const a0 = (i / rays) * Math.PI * 2;
    const a1 = a0 + (Math.PI / rays) * 0.85;
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, maxR, a0, a1);
    context.closePath();
    context.fill();
  }
  context.restore();

  // Top festive bunting flags
  const flagCount = Math.max(10, Math.floor(w / 72));
  const flagW = w / flagCount;
  const sagBase = 14;
  context.save();
  context.strokeStyle = '#6c2432';
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(0, 8);
  context.quadraticCurveTo(w / 2, sagBase + 16, w, 8);
  context.stroke();

  for (let i = 0; i < flagCount; i++) {
    const t0 = i / flagCount;
    const t1 = (i + 1) / flagCount;
    const tm = (t0 + t1) / 2;
    const y0 = 8 + 4 * (sagBase + 8) * t0 * (1 - t0);
    const y1 = 8 + 4 * (sagBase + 8) * t1 * (1 - t1);
    const sway = Math.sin(elapsed * 2.1 + i * 0.7) * 2.5;
    const tipY = Math.max(y0, y1) + 28;
    context.fillStyle = BUNTING_COLORS[i % BUNTING_COLORS.length];
    context.strokeStyle = '#2b1d3d';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(i * flagW + 2, y0);
    context.lineTo((i + 1) * flagW - 2, y1);
    context.lineTo(tm * w + sway, tipY);
    context.closePath();
    context.fill();
    context.stroke();
  }
  context.restore();
}

// ---------- Lobby Pre-Show Controller ----------
function createLobbyController() {
  let actors = [];
  let sparkles = [];
  let particles = [];
  let elapsed = 0;

  function initSparkles() {
    sparkles = [];
    for (let i = 0; i < 34; i++) {
      sparkles.push({
        x: Math.random() * viewW,
        y: Math.random() * viewH,
        r: 2 + Math.random() * 4.5,
        vy: 14 + Math.random() * 26,
        vx: (Math.random() - 0.5) * 18,
        phase: Math.random() * Math.PI * 2,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      });
    }
  }

  function computeRadius(count) {
    const area = Math.max(1, viewW * viewH);
    const ideal = Math.sqrt(area / Math.max(16, count * 12.5)) * 0.42;
    return Math.max(18, Math.min(30, ideal));
  }

  function syncActors() {
    const active = getActiveStudents();
    const radius = computeRadius(active.length || 40);
    const existing = new Map(actors.map((a) => [a.student.id, a]));
    const minY = Math.min(viewH * 0.34, 215);

    actors = active.map((student, idx) => {
      const prev = existing.get(student.id);
      if (prev) {
        prev.student = student;
        prev.r = radius;
        return prev;
      }
      const cols = Math.max(4, Math.ceil(Math.sqrt(active.length * (viewW / Math.max(1, viewH - minY)))));
      const rows = Math.max(1, Math.ceil(active.length / cols));
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const padX = radius + 24;
      const usableW = Math.max(80, viewW - padX * 2);
      const usableH = Math.max(80, viewH - minY - radius - 26);
      const angle = Math.random() * Math.PI * 2;
      const speed = 38 + Math.random() * 42;
      return {
        student,
        x: padX + ((col + 0.5) / cols) * usableW + (Math.random() - 0.5) * 16,
        y: minY + ((row + 0.5) / rows) * usableH + (Math.random() - 0.5) * 12,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: radius,
        hopPhase: Math.random() * Math.PI * 2,
        hopSpeed: 3.2 + Math.random() * 2.4,
        flash: 0,
      };
    });
  }

  function burstConfetti(x, y, count = 20) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 90 + Math.random() * 220;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 90,
        size: 5 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        life: 0.7 + Math.random() * 0.55,
        maxLife: 1.25,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      });
    }
  }

  return {
    enter() {
      lobbyOverlay.hidden = false;
      modeOverlay.innerHTML = '';
      if (sparkles.length === 0) initSparkles();
      syncActors();
    },
    exit() {
      lobbyOverlay.hidden = true;
    },
    onStateChange() {
      syncActors();
    },
    onResize() {
      initSparkles();
      syncActors();
    },
    onClick(x, y) {
      playPop();
      burstConfetti(x, y, 22);
      let bounced = false;
      for (const a of actors) {
        const dx = a.x - x;
        const dy = a.y - y;
        const dist = Math.hypot(dx, dy);
        if (dist < 170) {
          const safeDist = Math.max(1, dist);
          const force = (1 - dist / 170) * 260;
          a.vx += (dx / safeDist) * force;
          a.vy += (dy / safeDist) * force - 65;
          a.flash = 0.65;
          bounced = true;
        }
      }
      if (bounced) playBounce();
    },
    onKeyDown() {},
    update(dt) {
      elapsed += dt;
      const topWall = Math.min(viewH * 0.31, 195);

      // Drifting sparkles
      for (const sp of sparkles) {
        sp.y += sp.vy * dt;
        sp.x += sp.vx * dt + Math.sin(elapsed * 1.4 + sp.phase) * 10 * dt;
        if (sp.y > viewH + 12) {
          sp.y = -12;
          sp.x = Math.random() * viewW;
        }
        if (sp.x < -12) sp.x = viewW + 12;
        if (sp.x > viewW + 12) sp.x = -12;
      }

      // Move avatars + wall bounce
      for (const a of actors) {
        a.hopPhase += a.hopSpeed * dt;
        a.x += a.vx * dt;
        a.y += a.vy * dt;
        if (a.flash > 0) a.flash = Math.max(0, a.flash - dt * 2.2);

        // Gentle speed cap/nudge so everyone keeps dancing
        const spd = Math.hypot(a.vx, a.vy);
        if (spd > 210) {
          const damp = 1 - dt * 2.6;
          a.vx *= damp;
          a.vy *= damp;
        } else if (spd < 28) {
          const ang = Math.atan2(a.vy, a.vx) || Math.random() * Math.PI * 2;
          a.vx += Math.cos(ang) * 28 * dt;
          a.vy += Math.sin(ang) * 28 * dt;
        }

        const marginX = a.r + 14;
        const marginBottom = a.r + 30;
        const marginTop = Math.max(topWall, a.r + 48);

        if (a.x < marginX) {
          a.x = marginX;
          a.vx = Math.abs(a.vx);
        } else if (a.x > viewW - marginX) {
          a.x = viewW - marginX;
          a.vx = -Math.abs(a.vx);
        }

        if (a.y < marginTop) {
          a.y = marginTop;
          a.vy = Math.abs(a.vy);
        } else if (a.y > viewH - marginBottom) {
          a.y = viewH - marginBottom;
          a.vy = -Math.abs(a.vy);
        }
      }

      // Soft peer-to-peer elastic bounces
      for (let i = 0; i < actors.length; i++) {
        for (let j = i + 1; j < actors.length; j++) {
          const a = actors[i];
          const b = actors[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.r + b.r + 10;
          const distSq = dx * dx + dy * dy;
          if (distSq > 0 && distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = (minDist - dist) * 0.5;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal < 0) {
              const impulse = -0.92 * velAlongNormal;
              a.vx -= nx * impulse;
              a.vy -= ny * impulse;
              b.vx += nx * impulse;
              b.vy += ny * impulse;
            }
          }
        }
      }

      // Update confetti particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        p.vy += 420 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
      }
    },
    render(context, w, h) {
      drawFestiveBackdrop(context, w, h, elapsed, false);

      // Background sparkles
      for (const sp of sparkles) {
        context.save();
        context.globalAlpha = 0.55 + Math.sin(elapsed * 3 + sp.phase) * 0.35;
        context.fillStyle = sp.color;
        context.beginPath();
        context.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }

      // Sort by Y for cute depth layering
      const sorted = [...actors].sort((a, b) => a.y - b.y);
      for (const a of sorted) {
        const hop = Math.abs(Math.sin(a.hopPhase)) * 7;
        const squash = 1 + Math.sin(a.hopPhase * 2) * 0.05;

        // Ground shadow
        context.fillStyle = 'rgba(43, 29, 61, 0.16)';
        context.beginPath();
        context.ellipse(a.x, a.y + a.r * 0.92, a.r * 0.78, a.r * 0.24, 0, 0, Math.PI * 2);
        context.fill();

        drawAvatar(context, a.student, a.x, a.y - hop, a.r, {
          scaleX: 1 / Math.sqrt(squash),
          scaleY: squash,
          rotation: Math.sin(a.hopPhase * 0.5) * 0.08,
          flash: a.flash,
          shortName: true,
          fontSize: Math.max(12, Math.round(a.r * 0.52)),
          nameOffset: a.r + Math.max(10, a.r * 0.48),
        });
      }

      // Empty attendance hint
      if (actors.length === 0) {
        context.save();
        context.font = '800 28px "Sarabun", "Tahoma", "Noto Sans Thai", "Leelawadee UI", sans-serif';
        context.fillStyle = '#7f1224';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText('ยังไม่มีนักเรียนมาเรียน — เปิดแผงควบคุมครูเพื่อเช็กชื่อ', w / 2, h * 0.62);
        context.restore();
      }

      // Confetti particles
      for (const p of particles) {
        context.save();
        context.globalAlpha = Math.max(0, p.life / p.maxLife);
        context.translate(p.x, p.y);
        context.rotate(p.rot);
        context.fillStyle = p.color;
        context.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        context.restore();
      }
    },
  };
}

// Register default modes
function registerMode(name, controller) {
  modeRegistry.set(name, controller);
  if (currentModeName === name && controller?.enter) {
    controller.enter({
      canvas,
      ctx,
      overlay: modeOverlay,
      getSize: () => ({ width: viewW, height: viewH }),
      switchMode,
      showToast,
    });
  }
}

registerMode('lobby', createLobbyController());
registerMode('claw', createClawController());
registerMode('arena', createArenaController());

function switchMode(name) {
  if (!modeRegistry.has(name)) return;
  const prev = modeRegistry.get(currentModeName);
  if (prev?.exit) prev.exit();

  currentModeName = name;
  modeButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === name);
  });

  const next = modeRegistry.get(name);
  if (next?.enter) {
    next.enter({
      canvas,
      ctx,
      overlay: modeOverlay,
      getSize: () => ({ width: viewW, height: viewH }),
      switchMode,
      showToast,
    });
  }
}

// ---------- Canvas Resize & Main Loop ----------
function resizeCanvas() {
  const rect = stageEl.getBoundingClientRect();
  const w = Math.max(320, Math.floor(rect.width));
  const h = Math.max(240, Math.floor(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  viewW = w;
  viewH = h;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const active = modeRegistry.get(currentModeName);
  if (active?.onResize) active.onResize(viewW, viewH);
}

function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000 || 0.016));
  lastTime = now;

  const active = modeRegistry.get(currentModeName);
  if (active?.update) active.update(dt);
  if (active?.render) active.render(ctx, viewW, viewH);

  requestAnimationFrame(frame);
}

// ---------- UI Sync & Admin Modal ----------
function updateSoundButton() {
  const muted = isMuted();
  btnSound.textContent = muted ? '🔇 เสียง: ปิด' : '🔊 เสียง: เปิด';
  btnSound.classList.toggle('muted', muted);
}

function renderAdminModal() {
  const s = getState();
  const activeCount = getActiveStudents().length;
  const totalCount = s.students.length;
  const eligibleCount = getEligibleArenaStudents().length;
  const winnerSet = new Set(s.arena.excludedWinnerIds);

  headerCountEl.textContent = `มาเรียน ${activeCount} / ${totalCount} คน`;
  adminAttendanceSummary.textContent = `มาเรียน ${activeCount} / ${totalCount} คน`;
  adminClawStatus.textContent = `จับแล้ว ${s.claw.history.length} / ${s.claw.cycle.length || activeCount} คน`;
  adminArenaStatus.textContent = `ได้รางวัลแล้ว ${winnerSet.size} คน (เหลือมีสิทธิ์ ${eligibleCount} คน)`;

  optExcludeWinners.checked = s.settings.excludeWinners;
  optFastMode.checked = s.settings.fastMode;

  adminStudentGrid.innerHTML = '';
  for (const student of s.students) {
    const label = document.createElement('label');
    label.className = student.absent ? 'student-item absent' : 'student-item';

    const left = document.createElement('div');
    left.className = 'student-item-left';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = student.absent;
    checkbox.title = 'ติ๊กถ้าขาดเรียน';
    checkbox.addEventListener('change', () => {
      playTick();
      setStudentAbsent(student.id, checkbox.checked);
    });

    const span = document.createElement('span');
    span.className = 'student-name';
    span.textContent = student.name;

    left.append(checkbox, span);
    label.appendChild(left);

    if (winnerSet.has(student.id)) {
      const badge = document.createElement('span');
      badge.className = 'winner-badge';
      badge.textContent = 'ได้รางวัลแล้ว';
      label.appendChild(badge);
    }

    adminStudentGrid.appendChild(label);
  }
}

function openAdminModal() {
  adminNamesInput.value = getState().students.map((s) => s.name).join('\n');
  renderAdminModal();
  adminModal.hidden = false;
  playTick();
}

function closeAdminModal() {
  adminModal.hidden = true;
}

function toggleAdminModal() {
  if (adminModal.hidden) openAdminModal();
  else closeAdminModal();
}

// ---------- Event Listeners ----------
modeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    playTick();
    switchMode(btn.dataset.mode);
  });
});

document.querySelectorAll('[data-goto-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    playPop();
    switchMode(btn.dataset.gotoMode);
  });
});

btnSound.addEventListener('click', () => {
  const muted = toggleMute();
  updateSettings({ muted });
  updateSoundButton();
  if (!muted) playPop();
});

btnFullscreen.addEventListener('click', () => {
  playTick();
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {
      showToast('เบราว์เซอร์นี้ไม่อนุญาตให้เปิดเต็มจออัตโนมัติ');
    });
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

document.addEventListener('fullscreenchange', () => {
  btnFullscreen.textContent = document.fullscreenElement ? '🗗 ออกเต็มจอ' : '⛶ เต็มจอ';
  resizeCanvas();
});

btnAdmin.addEventListener('click', openAdminModal);
btnAdminClose.addEventListener('click', closeAdminModal);
adminModal.addEventListener('click', (e) => {
  if (e.target === adminModal) closeAdminModal();
});

optExcludeWinners.addEventListener('change', () => {
  playTick();
  updateSettings({ excludeWinners: optExcludeWinners.checked });
  showToast(optExcludeWinners.checked ? 'เปิดตัดคนที่ได้รางวัลใหญ่แล้ว' : 'ปิดตัดคนที่ได้รางวัลใหญ่แล้ว');
});

optFastMode.addEventListener('change', () => {
  playTick();
  updateSettings({ fastMode: optFastMode.checked });
  showToast(optFastMode.checked ? 'เปิดโหมดเร่งเวลาแล้ว' : 'ปิดโหมดเร่งเวลาแล้ว');
});

btnResetClaw.addEventListener('click', () => {
  playTick();
  resetClawProgress();
  showToast('รีเซ็ตความคืบหน้าจับฉลากของขวัญเรียบร้อย');
});

btnResetArena.addEventListener('click', () => {
  playTick();
  resetArenaWinners();
  showToast('รีเซ็ตรายชื่อผู้ได้รางวัลใหญ่เรียบร้อย');
});

btnAllPresent.addEventListener('click', () => {
  playPop();
  setAllPresent();
  showToast('ตั้งค่ามาครบทุกคนเรียบร้อย');
});

btnSaveNames.addEventListener('click', () => {
  const result = replaceStudentsFromText(adminNamesInput.value);
  if (!result.ok) {
    showToast('กรุณาใส่รายชื่อนักเรียนอย่างน้อย 1 คน');
    return;
  }
  playPop();
  showToast(`บันทึกรายชื่อใหม่แล้ว (${result.count} คน)`);
});

btnRestoreDefault.addEventListener('click', () => {
  playPop();
  restoreDefaultStudents();
  adminNamesInput.value = getState().students.map((s) => s.name).join('\n');
  showToast('คืนค่ารายชื่อเริ่มต้น 40 คนเรียบร้อย');
});

canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const active = modeRegistry.get(currentModeName);
  if (active?.onClick) active.onClick(x, y);
});

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && (e.key === 'A' || e.key === 'a' || e.code === 'KeyA')) {
    e.preventDefault();
    toggleAdminModal();
    return;
  }

  if (e.key === 'Escape' && !adminModal.hidden) {
    e.preventDefault();
    closeAdminModal();
    return;
  }

  if (!adminModal.hidden) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  const active = modeRegistry.get(currentModeName);
  if (e.code === 'Space' && currentModeName !== 'lobby') {
    e.preventDefault();
  }
  if (active?.onKeyDown) active.onKeyDown(e);
});

window.addEventListener('resize', resizeCanvas);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(resizeCanvas).observe(stageEl);
}

subscribe(() => {
  renderAdminModal();
  const active = modeRegistry.get(currentModeName);
  if (active?.onStateChange) active.onStateChange();
});

// Boot
updateSoundButton();
renderAdminModal();
resizeCanvas();
switchMode('lobby');
lastTime = performance.now();
requestAnimationFrame(frame);

  window.App.main = { registerMode, switchMode };
})();
