// Mode 2: 40-Man Chaos Auto-Battler + Boss Sudden Death (บอสซานต้าคลั่ง)
(() => {
  'use strict';
  window.App = window.App || {};
  const {
    getState,
    getEligibleArenaStudents,
    recordArenaWinner,
    resetArenaWinners,
    updateSettings,
  } = window.App.state;
  const { drawAvatar, drawNameTag } = window.App.avatar;
  const {
    playPop,
    playShoot,
    playBounce,
    playHit,
    playExplosion,
    playFanfare,
    playBossAlarm,
    playTick,
  } = window.App.sfx;

const FONT_STACK = '"Sarabun", "Tahoma", "Noto Sans Thai", "Leelawadee UI", sans-serif';
const CONFETTI_COLORS = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#ff70a6', '#ffffff', '#b197fc'];

const MAX_PARTICLES = 160;
const MAX_FLOATERS = 36;
const MAX_MINIONS = 36;
const MAX_PROJECTILES = 60;
const MAX_BOMBS = 24;

const CHAOS_CLASSES = [
  { id: 'summoner', name: 'ผู้เสกเป็ด', icon: '🦆', color: '#ffd43b', hp: 100, mass: 1.0, speed: 145 },
  { id: 'berserker', name: 'คุณยายคลั่ง', icon: '🧹', color: '#ff4d6d', hp: 115, mass: 1.1, speed: 140 },
  { id: 'spinner', name: 'ลูกข่างสายฟ้า', icon: '⚡', color: '#339af0', hp: 100, mass: 1.05, speed: 235 },
  { id: 'bomber', name: 'มือระเบิด', icon: '💣', color: '#ff922b', hp: 100, mass: 1.0, speed: 138 },
  { id: 'ricochet', name: 'สไนเปอร์ชิ่ง', icon: '🎯', color: '#20c997', hp: 95, mass: 0.95, speed: 136 },
  { id: 'bumper', name: 'รถถังพินบอล', icon: '🛡️', color: '#748ffc', hp: 135, mass: 1.85, speed: 148 },
  { id: 'lifesteal', name: 'แวมไพร์', icon: '🦇', color: '#b197fc', hp: 82, mass: 0.95, speed: 158 },
  { id: 'tether', name: 'จูงหมาฟาด', icon: '🐕', color: '#f783ac', hp: 105, mass: 1.05, speed: 142 },
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function formatTimer(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function createArenaController() {
  let getSize = () => ({ width: 1280, height: 720 });
  let switchMode = () => {};
  let showToast = () => {};
  let overlayEl = null;

  let active = false;
  let w = 1280;
  let h = 720;

  // Base & shrinking arena bounds
  let baseL = 24;
  let baseR = 1256;
  let baseT = 84;
  let baseB = 698;
  let arenaL = 24;
  let arenaR = 1256;
  let arenaT = 84;
  let arenaB = 698;

  // Phase: 'ready' | 'battle' | 'finish_slowmo' | 'victory' | 'empty'
  let phase = 'ready';
  let elapsed = 0;
  let matchTime = 0;
  let hitstopTimer = 0;
  let slowMoTimer = 0;
  let shakeTime = 0;
  let shakePower = 0;
  let bossBannerTimer = 0;
  let recordingWinner = false;
  let winnerRecorded = false;
  let startDebounce = 0;

  // Camera zoom for Phase 3
  let camZoom = 1;
  let camX = 640;
  let camY = 360;

  // Entities
  let fighters = [];
  let initialCount = 0;
  let aliveCount = 0;
  let winner = null;
  let boss = null;
  let minions = [];
  let projectiles = [];
  let bombs = [];
  let particles = [];
  let floaters = [];
  let killFeed = [];
  let hazardPattern = null;

  // DOM refs for cheap per-second updates
  let aliveEl = null;
  let timerEl = null;
  let bossPillEl = null;
  let killFeedEl = null;
  let lastHudSec = -1;
  let lastHudAlive = -1;
  let lastHudBoss = false;

  function buildHazardPattern(ctx) {
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 28;
    pCanvas.height = 28;
    const pCtx = pCanvas.getContext('2d');
    pCtx.fillStyle = '#5c1420';
    pCtx.fillRect(0, 0, 28, 28);
    pCtx.fillStyle = 'rgba(255, 107, 107, 0.32)';
    pCtx.beginPath();
    pCtx.moveTo(0, 28);
    pCtx.lineTo(14, 28);
    pCtx.lineTo(28, 14);
    pCtx.lineTo(28, 0);
    pCtx.closePath();
    pCtx.fill();
    pCtx.beginPath();
    pCtx.moveTo(0, 0);
    pCtx.lineTo(14, 0);
    pCtx.lineTo(0, 14);
    pCtx.closePath();
    pCtx.fill();
    hazardPattern = ctx.createPattern(pCanvas, 'repeat');
  }

  function updateBounds() {
    const size = getSize();
    w = Math.max(320, size.width);
    h = Math.max(240, size.height);
    baseL = 22;
    baseR = w - 22;
    baseT = 84;
    baseB = h - 20;
    if (phase === 'ready' || !boss) {
      arenaL = baseL;
      arenaR = baseR;
      arenaT = baseT;
      arenaB = baseB;
      camX = (baseL + baseR) / 2;
      camY = (baseT + baseB) / 2;
    } else {
      arenaL = clamp(arenaL, baseL, w / 2 - 110);
      arenaR = clamp(arenaR, w / 2 + 110, baseR);
      arenaT = clamp(arenaT, baseT, h / 2 - 90);
      arenaB = clamp(arenaB, h / 2 + 90, baseB);
    }
  }

  function addShake(power, dur) {
    shakePower = Math.max(shakePower, power);
    shakeTime = Math.max(shakeTime, dur);
  }

  function spawnParticles(x, y, count, color, speed = 220, kind = 'spark', life = 0.45) {
    for (let i = 0; i < count; i++) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.7) * speed;
      particles.push({
        kind,
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - (kind === 'confetti' ? 150 : 0),
        size: kind === 'confetti' ? 6 + Math.random() * 6 : 3 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
        life: life * (0.65 + Math.random() * 0.55),
        maxLife: life * 1.2,
        color: Array.isArray(color) ? color[i % color.length] : color,
      });
    }
  }

  function spawnFloater(x, y, text, color = '#ffffff', size = 16) {
    if (floaters.length >= MAX_FLOATERS) floaters.shift();
    floaters.push({
      x: x + (Math.random() - 0.5) * 14,
      y,
      vy: -58 - Math.random() * 22,
      text,
      color,
      size,
      life: 0.72,
      maxLife: 0.72,
    });
  }

  function pushKillFeed(text, isBoss = false) {
    killFeed.unshift({ text, isBoss, id: Math.random() });
    if (killFeed.length > 5) killFeed.length = 5;
    renderKillFeed();
  }

  function renderKillFeed() {
    if (!killFeedEl) return;
    killFeedEl.innerHTML = '';
    for (const item of killFeed) {
      const div = document.createElement('div');
      div.className = item.isBoss ? 'arena-killfeed-item boss' : 'arena-killfeed-item';
      div.textContent = item.text;
      killFeedEl.appendChild(div);
    }
  }

  function updateHudFast() {
    if (aliveEl && aliveCount !== lastHudAlive) {
      lastHudAlive = aliveCount;
      aliveEl.textContent = `เหลือรอด: ${aliveCount} / ${initialCount}`;
    }
    const sec = Math.floor(matchTime);
    if (timerEl && sec !== lastHudSec) {
      lastHudSec = sec;
      timerEl.textContent = `⏱️ ${formatTimer(sec)}`;
    }
    const hasBoss = Boolean(boss);
    if (bossPillEl && hasBoss !== lastHudBoss) {
      lastHudBoss = hasBoss;
      bossPillEl.hidden = !hasBoss;
    }
  }

  function setupRound() {
    updateBounds();
    const eligible = getEligibleArenaStudents();

    matchTime = 0;
    hitstopTimer = 0;
    slowMoTimer = 0;
    shakeTime = 0;
    shakePower = 0;
    bossBannerTimer = 0;
    winner = null;
    winnerRecorded = false;
    boss = null;
    minions = [];
    projectiles = [];
    bombs = [];
    particles = [];
    floaters = [];
    killFeed = [];
    camZoom = 1;
    camX = (baseL + baseR) / 2;
    camY = (baseT + baseB) / 2;
    arenaL = baseL;
    arenaR = baseR;
    arenaT = baseT;
    arenaB = baseB;
    lastHudSec = -1;
    lastHudAlive = -1;
    lastHudBoss = false;

    if (eligible.length === 0) {
      fighters = [];
      initialCount = 0;
      aliveCount = 0;
      phase = 'empty';
      renderOverlay();
      return;
    }

    const area = Math.max(1, (baseR - baseL) * (baseB - baseT));
    const baseRSize = clamp(Math.sqrt(area / Math.max(16, eligible.length * 14)) * 0.43, 18, 23);

    const cols = Math.max(2, Math.ceil(Math.sqrt(eligible.length * ((baseR - baseL) / Math.max(1, baseB - baseT)))));
    const rows = Math.max(1, Math.ceil(eligible.length / cols));
    const padX = baseRSize + 24;
    const padY = baseRSize + 24;
    const cellW = Math.max(36, (baseR - baseL - padX * 2) / cols);
    const cellH = Math.max(36, (baseB - baseT - padY * 2) / rows);

    fighters = eligible.map((student, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cls = CHAOS_CLASSES[Math.floor(Math.random() * CHAOS_CLASSES.length)];
      const angle = Math.random() * Math.PI * 2;
      const x = baseL + padX + (col + 0.5) * cellW + (Math.random() - 0.5) * 14;
      const y = baseT + padY + (row + 0.5) * cellH + (Math.random() - 0.5) * 14;
      return {
        id: student.id,
        student,
        shortName: student.name.split(' ')[0],
        cls,
        x: clamp(x, baseL + baseRSize + 8, baseR - baseRSize - 8),
        y: clamp(y, baseT + baseRSize + 8, baseB - baseRSize - 8),
        vx: Math.cos(angle) * cls.speed,
        vy: Math.sin(angle) * cls.speed,
        baseR: baseRSize,
        r: baseRSize,
        mass: cls.mass,
        hp: cls.hp,
        maxHp: cls.hp,
        alive: true,
        kills: 0,
        flash: 0,
        hitCd: 0,
        abilityCd: 0.6 + Math.random() * 1.4,
        orbitAngle: Math.random() * Math.PI * 2,
        spinnerCharge: 0,
        wallSlamTimer: 0,
        enraged: false,
        lastHitBy: null,
        lastHitClass: '',
        lastHitTimer: 0,
      };
    });

    initialCount = fighters.length;
    aliveCount = fighters.length;
    phase = 'ready';
    renderOverlay();
  }

  function startBattle() {
    if (phase !== 'ready' || fighters.length === 0) return;
    playPop();
    if (fighters.length === 1) {
      declareWinner(fighters[0]);
      return;
    }
    phase = 'battle';
    matchTime = 0;
    pushKillFeed('🔥 ศึกชิงรางวัลใหญ่เริ่มต้นแล้ว! สู้ให้เต็มที่!');
    renderOverlay();
  }

  function spawnBoss() {
    if (boss) return;
    playBossAlarm();
    bossBannerTimer = 3.2;
    addShake(14, 0.55);
    boss = {
      x: (arenaL + arenaR) / 2,
      y: (arenaT + arenaB) / 2,
      vx: 0,
      vy: 0,
      r: 44,
      state: 'idle', // 'idle' | 'telegraph' | 'attack'
      attackType: 'slam', // 'laser' | 'slam' | 'dash'
      timer: 2.0,
      telegraphTimer: 0,
      attackTimer: 0,
      angle: 0,
      dashDirX: 1,
      dashDirY: 0,
      slamRadius: 175,
      flash: 0,
      hitSet: new Set(),
    };
    spawnParticles(boss.x, boss.y, 30, ['#ff4d6d', '#ffd43b', '#ffffff'], 320, 'spark', 0.6);
    pushKillFeed('🎅 บอสซานต้าคลั่งบุกสนาม! กำแพงกำลังบีบ!', true);
    updateHudFast();
  }

  function findNearestEnemy(x, y, excludeId) {
    let best = null;
    let bestDistSq = Infinity;
    for (const f of fighters) {
      if (!f.alive || f.id === excludeId) continue;
      const dx = f.x - x;
      const dy = f.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = f;
      }
    }
    return best;
  }

  function applyDamage(victim, amount, attacker, labelOverride = '', kbX = 0, kbY = 0, bypassCd = false) {
    if (!victim.alive || amount <= 0) return false;
    if (!bypassCd && victim.hitCd > 0) return false;

    const dmg = Math.max(1, Math.round(amount));
    const preHp = victim.hp;
    victim.hp -= dmg;
    victim.flash = 0.85;
    if (!bypassCd) victim.hitCd = 0.24;

    if (kbX || kbY) {
      victim.vx += kbX / victim.mass;
      victim.vy += kbY / victim.mass;
    }

    if (attacker && attacker !== 'boss') {
      victim.lastHitBy = attacker;
      victim.lastHitClass = attacker.cls.name;
      victim.lastHitTimer = 4.5;

      // Vampire lifesteal!
      if (attacker.alive && attacker.cls.id === 'lifesteal' && attacker.hp < attacker.maxHp) {
        const heal = Math.max(1, Math.round(dmg * 0.45));
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
        spawnFloater(attacker.x, attacker.y - attacker.r - 8, `+${heal}`, '#69db7c', 13);
      }
    } else if (attacker === 'boss') {
      victim.lastHitBy = 'boss';
      victim.lastHitClass = 'บอสซานต้าคลั่ง';
      victim.lastHitTimer = 4.5;
    }

    spawnFloater(
      victim.x,
      victim.y - victim.r - 4,
      labelOverride ? `${labelOverride} -${dmg}` : `-${dmg}`,
      attacker === 'boss' ? '#ff8787' : '#fff3bf',
      dmg >= 18 ? 19 : 14
    );
    spawnParticles(victim.x, victim.y, 4, '#ffd43b', 140, 'spark', 0.28);

    // Berserker rage trigger
    if (victim.hp > 0 && victim.cls.id === 'berserker' && !victim.enraged && victim.hp <= victim.maxHp * 0.35) {
      victim.enraged = true;
      victim.r = victim.baseR * 1.3;
      spawnFloater(victim.x, victim.y - victim.r - 14, '🔥 คลั่ง!', '#ff4d6d', 18);
      spawnParticles(victim.x, victim.y, 14, ['#ff4d6d', '#ffd43b'], 220, 'spark', 0.45);
    }

    if (victim.hp <= 0) {
      victim.hp = 0;
      victim._preKoHp = preHp;
      handleKO(victim);
      return true;
    }
    return false;
  }

  function handleKO(victim) {
    if (!victim.alive) return;
    victim.alive = false;
    aliveCount = Math.max(0, aliveCount - 1);

    spawnParticles(victim.x, victim.y, 18, [victim.cls.color, '#ffffff', '#ffd43b'], 260, 'confetti', 0.9);
    playHit();
    addShake(6, 0.16);

    // Bomber explodes on death!
    if (victim.cls.id === 'bomber') {
      spawnBombExplosion(victim.x, victim.y, 96, 22, victim);
    }

    // Build Thai Kill Feed text
    if (victim.lastHitBy === 'boss') {
      pushKillFeed(`🎅 บอสซานต้าคลั่ง ฟาด ${victim.shortName} กระเด็น!`, true);
    } else if (victim.lastHitBy && victim.lastHitBy.id) {
      victim.lastHitBy.kills += 1;
      pushKillFeed(`${victim.lastHitBy.shortName} (${victim.lastHitClass}) ซัด ${victim.shortName} ปลิว!`);
    } else {
      pushKillFeed(`💥 ${victim.shortName} (${victim.cls.name}) พลาดท่าตกเวที!`);
    }

    updateHudFast();
  }

  function spawnBombExplosion(x, y, radius, dmg, owner) {
    playExplosion();
    addShake(10, 0.25);
    spawnParticles(x, y, 22, ['#ff922b', '#ff4d6d', '#ffd43b', '#ffffff'], 320, 'spark', 0.5);
    for (const f of fighters) {
      if (!f.alive) continue;
      if (owner && f.id === owner.id) continue;
      const dx = f.x - x;
      const dy = f.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist <= radius + f.r) {
        const safeDist = Math.max(1, dist);
        const kb = (1 - dist / (radius + f.r + 12)) * 380 + 140;
        applyDamage(f, dmg, owner, '💥', (dx / safeDist) * kb, (dy / safeDist) * kb, true);
      }
    }
  }

  function checkMatchEnd() {
    if (phase !== 'battle') return;
    const aliveList = fighters.filter((f) => f.alive);
    aliveCount = aliveList.length;

    if (aliveList.length === 1) {
      triggerFinishSlowMo(aliveList[0]);
    } else if (aliveList.length === 0 && fighters.length > 0) {
      // Safe tie-breaker: champion is the one with highest pre-KO HP
      const sorted = [...fighters].sort((a, b) => (b._preKoHp ?? 0) - (a._preKoHp ?? 0));
      const champ = sorted[0];
      champ.alive = true;
      champ.hp = 1;
      aliveCount = 1;
      triggerFinishSlowMo(champ);
    }
  }

  function triggerFinishSlowMo(champ) {
    winner = champ;
    phase = 'finish_slowmo';
    hitstopTimer = 0.3;
    slowMoTimer = 1.0;
    addShake(14, 0.35);
    playExplosion();
    playFanfare();
    spawnParticles(champ.x, champ.y, 65, CONFETTI_COLORS, 380, 'confetti', 2.2);
    pushKillFeed(`🏆 ${champ.student.name} (${champ.cls.name}) เป็นผู้ชนะ!`, true);
    updateHudFast();
  }

  function declareWinner(champ) {
    winner = champ;
    phase = 'victory';
    startDebounce = 0.45;
    spawnParticles(w / 2, h * 0.38, 90, CONFETTI_COLORS, 420, 'confetti', 2.4);
    playFanfare();

    if (!winnerRecorded && champ?.student?.id) {
      winnerRecorded = true;
      recordingWinner = true;
      try {
        recordArenaWinner(champ.student.id, champ.cls.name);
      } finally {
        recordingWinner = false;
      }
    }
    renderOverlay();
  }

  // ---------- Overlay UI ----------
  function renderOverlay() {
    if (!overlayEl || !active) return;
    overlayEl.innerHTML = '';
    aliveEl = null;
    timerEl = null;
    bossPillEl = null;
    killFeedEl = null;

    if (phase === 'empty') {
      const card = document.createElement('div');
      card.className = 'placeholder-card arena-empty-card';
      const h2 = document.createElement('h2');
      h2.textContent = '🎉 ทุกคนได้รางวัลใหญ่ครบแล้ว!';
      const p = document.createElement('p');
      p.textContent = 'ไม่มีนักเรียนเหลืออยู่ในรายชื่อผู้มีสิทธิ์รอบนี้ (หรือทุกคนขาดเรียน)';
      const row = document.createElement('div');
      row.className = 'claw-done-actions';

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'cta-btn arena-btn-reset';
      resetBtn.textContent = '🔄 รีเซ็ตรายชื่อผู้ได้รางวัลใหญ่';
      resetBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        playPop();
        resetArenaWinners();
        setupRound();
        showToast('รีเซ็ตรายชื่อผู้ได้รางวัลใหญ่เรียบร้อย');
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

      row.append(resetBtn, homeBtn);
      card.append(h2, p, row);
      overlayEl.appendChild(card);
      return;
    }

    // Top HUD Bar
    const hud = document.createElement('div');
    hud.className = 'arena-hud';

    const left = document.createElement('div');
    left.className = 'arena-hud-left';

    aliveEl = document.createElement('div');
    aliveEl.className = 'arena-alive-pill';
    aliveEl.textContent = `เหลือรอด: ${aliveCount} / ${initialCount}`;

    timerEl = document.createElement('div');
    timerEl.className = 'arena-timer-pill';
    timerEl.textContent = `⏱️ ${formatTimer(matchTime)}`;

    bossPillEl = document.createElement('div');
    bossPillEl.className = 'arena-boss-pill';
    bossPillEl.textContent = '⚠️ บอสซานต้าคลั่ง!';
    bossPillEl.hidden = !boss;

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'arena-restart-btn';
    restartBtn.textContent = '🔄 เริ่มรอบใหม่';
    restartBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      playTick();
      setupRound();
    });

    left.append(aliveEl, timerEl, bossPillEl, restartBtn);

    // Live Thai Kill Feed (right side)
    killFeedEl = document.createElement('div');
    killFeedEl.className = 'arena-killfeed';
    renderKillFeed();

    hud.append(left, killFeedEl);
    overlayEl.appendChild(hud);

    lastHudSec = Math.floor(matchTime);
    lastHudAlive = aliveCount;
    lastHudBoss = Boolean(boss);

    if (phase === 'ready') {
      const bar = document.createElement('div');
      bar.className = 'arena-bottom-bar';
      const startBtn = document.createElement('button');
      startBtn.type = 'button';
      startBtn.className = 'cta-btn arena-start-btn';
      startBtn.textContent = fighters.length === 1
        ? `🏆 มอบรางวัลให้ ${fighters[0].shortName} (Space)`
        : '⚔️ เริ่มศึก! (Space)';
      startBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        startBattle();
      });
      bar.appendChild(startBtn);
      overlayEl.appendChild(bar);
    } else if (phase === 'victory' && winner) {
      const bar = document.createElement('div');
      bar.className = 'arena-victory-bar';

      const toggleLabel = document.createElement('label');
      toggleLabel.className = 'arena-exclude-toggle';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = getState().settings.excludeWinners;
      checkbox.addEventListener('change', (e) => {
        e.stopPropagation();
        playTick();
        updateSettings({ excludeWinners: checkbox.checked });
      });
      const span = document.createElement('span');
      span.textContent = 'ตัดคนที่ได้รางวัลใหญ่แล้วออกในรอบถัดไป';
      toggleLabel.append(checkbox, span);

      const btnRow = document.createElement('div');
      btnRow.className = 'arena-victory-actions';

      const nextRoundBtn = document.createElement('button');
      nextRoundBtn.type = 'button';
      nextRoundBtn.className = 'cta-btn arena-start-btn';
      nextRoundBtn.textContent = '🏆 เริ่มรอบชิงรางวัลถัดไป (Space)';
      nextRoundBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        playPop();
        setupRound();
      });

      const homeBtn = document.createElement('button');
      homeBtn.type = 'button';
      homeBtn.className = 'cta-btn arena-home-btn';
      homeBtn.textContent = '🏠 กลับหน้าหลัก';
      homeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        playTick();
        switchMode('lobby');
      });

      btnRow.append(nextRoundBtn, homeBtn);
      bar.append(toggleLabel, btnRow);
      overlayEl.appendChild(bar);
    }
  }

  // ---------- Simulation Update ----------
  function updateBoss(dt) {
    if (!boss) return;
    if (boss.flash > 0) boss.flash = Math.max(0, boss.flash - dt * 3);

    const cx = (arenaL + arenaR) / 2;
    const cy = (arenaT + arenaB) / 2;
    const interval = matchTime >= 45 ? 2.7 : 3.5;

    if (boss.state === 'idle') {
      // Gently drift toward arena center
      boss.vx += (cx - boss.x) * 2.2 * dt;
      boss.vy += (cy - boss.y) * 2.2 * dt;
      boss.vx *= 0.94;
      boss.vy *= 0.94;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;

      boss.timer -= dt;
      if (boss.timer <= 0) {
        const types = ['laser', 'slam', 'dash'];
        boss.attackType = types[Math.floor(Math.random() * types.length)];
        boss.state = 'telegraph';
        boss.telegraphTimer = 0.8;
        boss.hitSet.clear();
        playTick();

        const target = findNearestEnemy(boss.x, boss.y, null);
        if (target) {
          boss.angle = Math.atan2(target.y - boss.y, target.x - boss.x);
          boss.dashDirX = Math.cos(boss.angle);
          boss.dashDirY = Math.sin(boss.angle);
        } else {
          boss.angle = Math.random() * Math.PI * 2;
          boss.dashDirX = Math.cos(boss.angle);
          boss.dashDirY = Math.sin(boss.angle);
        }
      }
    } else if (boss.state === 'telegraph') {
      boss.vx *= 0.86;
      boss.vy *= 0.86;
      boss.telegraphTimer -= dt;
      if (boss.telegraphTimer <= 0) {
        boss.state = 'attack';
        if (boss.attackType === 'laser') {
          boss.attackTimer = 0.95;
          playShoot();
        } else if (boss.attackType === 'slam') {
          boss.attackTimer = 0.35;
          playExplosion();
          addShake(14, 0.35);
          spawnParticles(boss.x, boss.y, 28, ['#ff4d6d', '#ffd43b', '#ffffff'], 360, 'spark', 0.55);
          for (const f of fighters) {
            if (!f.alive) continue;
            const dx = f.x - boss.x;
            const dy = f.y - boss.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= boss.slamRadius + f.r) {
              const sd = Math.max(1, dist);
              const kb = 440;
              applyDamage(f, 24, 'boss', 'ทุบ!', (dx / sd) * kb, (dy / sd) * kb, true);
            }
          }
        } else if (boss.attackType === 'dash') {
          boss.attackTimer = 0.65;
          boss.vx = boss.dashDirX * 760;
          boss.vy = boss.dashDirY * 760;
          playShoot();
        }
      }
    } else if (boss.state === 'attack') {
      boss.attackTimer -= dt;
      if (boss.attackType === 'laser') {
        // Sweeping laser beam
        boss.angle += dt * 1.95;
        const bx = Math.cos(boss.angle);
        const by = Math.sin(boss.angle);
        const beamLen = Math.hypot(w, h);
        for (const f of fighters) {
          if (!f.alive) continue;
          const fx = f.x - boss.x;
          const fy = f.y - boss.y;
          const proj = fx * bx + fy * by;
          if (proj < 0 || proj > beamLen) continue;
          const perp = Math.abs(fx * -by + fy * bx);
          if (perp <= f.r + 14) {
            const side = fx * -by + fy * bx >= 0 ? 1 : -1;
            applyDamage(f, 16, 'boss', 'เลเซอร์!', -by * side * 260, bx * side * 260, false);
          }
        }
      } else if (boss.attackType === 'dash') {
        boss.x += boss.vx * dt;
        boss.y += boss.vy * dt;
        if (boss.x - boss.r < arenaL) {
          boss.x = arenaL + boss.r;
          boss.vx = Math.abs(boss.vx);
          playBounce();
          addShake(8, 0.16);
        } else if (boss.x + boss.r > arenaR) {
          boss.x = arenaR - boss.r;
          boss.vx = -Math.abs(boss.vx);
          playBounce();
          addShake(8, 0.16);
        }
        if (boss.y - boss.r < arenaT) {
          boss.y = arenaT + boss.r;
          boss.vy = Math.abs(boss.vy);
          playBounce();
          addShake(8, 0.16);
        } else if (boss.y + boss.r > arenaB) {
          boss.y = arenaB - boss.r;
          boss.vy = -Math.abs(boss.vy);
          playBounce();
          addShake(8, 0.16);
        }

        for (const f of fighters) {
          if (!f.alive || boss.hitSet.has(f.id)) continue;
          const dx = f.x - boss.x;
          const dy = f.y - boss.y;
          const minD = boss.r + f.r;
          if (dx * dx + dy * dy <= minD * minD) {
            boss.hitSet.add(f.id);
            const sd = Math.max(1, Math.hypot(dx, dy));
            applyDamage(f, 26, 'boss', 'พุ่งชน!', (dx / sd) * 520, (dy / sd) * 520, true);
          }
        }
      }

      if (boss.attackTimer <= 0) {
        boss.state = 'idle';
        boss.timer = interval;
      }
    }

    // Push fighters away from boss body gently
    for (const f of fighters) {
      if (!f.alive) continue;
      const dx = f.x - boss.x;
      const dy = f.y - boss.y;
      const minD = boss.r + f.r;
      const dSq = dx * dx + dy * dy;
      if (dSq > 0 && dSq < minD * minD) {
        const dist = Math.sqrt(dSq);
        const nx = dx / dist;
        const ny = dy / dist;
        f.x += nx * (minD - dist);
        f.y += ny * (minD - dist);
        f.vx += nx * 160;
        f.vy += ny * 160;
      }
    }
  }

  function stepSimulation(simDt) {
    matchTime += simDt;

    // Trigger Phase 2 Sudden Death Boss at 25s OR <= 12 alive
    if (!boss && (matchTime >= 25 || aliveCount <= 12)) {
      spawnBoss();
    }

    // Shrink arena walls steadily during Sudden Death
    if (boss) {
      const baseW = baseR - baseL;
      const baseH = baseB - baseT;
      const minW = Math.min(280, baseW * 0.42);
      const minH = Math.min(220, baseH * 0.42);
      const curW = arenaR - arenaL;
      const curH = arenaB - arenaT;
      if (curW > minW) {
        const stepX = ((baseW - minW) * 0.5 / 28) * simDt;
        arenaL = Math.min((baseL + baseR) / 2 - minW / 2, arenaL + stepX);
        arenaR = Math.max((baseL + baseR) / 2 + minW / 2, arenaR - stepX);
      }
      if (curH > minH) {
        const stepY = ((baseH - minH) * 0.5 / 28) * simDt;
        arenaT = Math.min((baseT + baseB) / 2 - minH / 2, arenaT + stepY);
        arenaB = Math.max((baseT + baseB) / 2 + minH / 2, arenaB - stepY);
      }
    }

    // Update fighters
    for (const f of fighters) {
      if (!f.alive) continue;
      if (f.flash > 0) f.flash = Math.max(0, f.flash - simDt * 3.5);
      if (f.hitCd > 0) f.hitCd = Math.max(0, f.hitCd - simDt);
      if (f.spinnerCharge > 0) f.spinnerCharge = Math.max(0, f.spinnerCharge - simDt);
      if (f.wallSlamTimer > 0) f.wallSlamTimer = Math.max(0, f.wallSlamTimer - simDt);
      if (f.lastHitTimer > 0) {
        f.lastHitTimer = Math.max(0, f.lastHitTimer - simDt);
        if (f.lastHitTimer === 0) {
          f.lastHitBy = null;
          f.lastHitClass = '';
        }
      }

      // Orbit weapons spin
      if (f.cls.id === 'berserker') {
        f.orbitAngle += (f.enraged ? 12.6 : 4.2) * simDt;
      } else if (f.cls.id === 'tether') {
        f.orbitAngle += 4.8 * simDt;
      } else if (f.cls.id === 'spinner') {
        f.orbitAngle += 10 * simDt;
      }

      // Gentle chase steering toward nearest enemy so action stays lively
      const target = findNearestEnemy(f.x, f.y, f.id);
      if (target && f.cls.id !== 'spinner') {
        const dx = target.x - f.x;
        const dy = target.y - f.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const steer = f.cls.id === 'ricochet' ? 40 : f.enraged ? 175 : 105;
        f.vx += (dx / dist) * steer * simDt;
        f.vy += (dy / dist) * steer * simDt;
      }

      // Maintain dynamic speed bounds
      const maxSpd = f.cls.speed * (f.enraged ? 1.35 : 1.0) * (f.spinnerCharge > 0 ? 1.25 : 1.0) * 1.45;
      const minSpd = f.cls.speed * 0.52;
      const spd = Math.hypot(f.vx, f.vy);
      if (spd > maxSpd) {
        const damp = 1 - Math.min(0.4, simDt * 3.2);
        f.vx *= damp;
        f.vy *= damp;
      } else if (spd < minSpd) {
        const ang = spd > 1 ? Math.atan2(f.vy, f.vx) : Math.random() * Math.PI * 2;
        f.vx = Math.cos(ang) * minSpd;
        f.vy = Math.sin(ang) * minSpd;
      }

      f.x += f.vx * simDt;
      f.y += f.vy * simDt;

      // Wall bounce + Bumper wall-slam bonus + Spinner electric charge
      let hitWall = false;
      if (f.x - f.r < arenaL) {
        f.x = arenaL + f.r;
        f.vx = Math.abs(f.vx) * 0.96;
        hitWall = true;
      } else if (f.x + f.r > arenaR) {
        f.x = arenaR - f.r;
        f.vx = -Math.abs(f.vx) * 0.96;
        hitWall = true;
      }
      if (f.y - f.r < arenaT) {
        f.y = arenaT + f.r;
        f.vy = Math.abs(f.vy) * 0.96;
        hitWall = true;
      } else if (f.y + f.r > arenaB) {
        f.y = arenaB - f.r;
        f.vy = -Math.abs(f.vy) * 0.96;
        hitWall = true;
      }

      if (hitWall) {
        if (f.cls.id === 'spinner') {
          f.spinnerCharge = 2.8;
          spawnParticles(f.x, f.y, 5, ['#74c0fc', '#ffffff'], 160, 'spark', 0.25);
        }
        if (f.wallSlamTimer > 0) {
          f.wallSlamTimer = 0;
          applyDamage(f, 16, f.lastHitBy, '💥กำแพง!', 0, 0, true);
          playBounce();
        } else if (boss && (arenaR - arenaL < (baseR - baseL) * 0.92)) {
          // Mild hazard wall pressure during sudden death
          applyDamage(f, 4, 'boss', '', 0, 0, false);
        }
      }

      // Class periodic abilities
      f.abilityCd -= simDt;
      if (f.abilityCd <= 0 && target) {
        if (f.cls.id === 'summoner') {
          const ownCount = minions.filter((m) => m.ownerId === f.id).length;
          if (ownCount < 3 && minions.length < MAX_MINIONS) {
            minions.push({
              ownerId: f.id,
              owner: f,
              x: f.x + (Math.random() - 0.5) * 20,
              y: f.y + (Math.random() - 0.5) * 20,
              vx: 0,
              vy: 0,
              r: 10,
              life: 10,
              biteCd: 0,
              wobble: Math.random() * Math.PI * 2,
            });
            playPop();
          }
          f.abilityCd = 3.4;
        } else if (f.cls.id === 'bomber') {
          if (bombs.length < MAX_BOMBS) {
            bombs.push({
              owner: f,
              x: f.x,
              y: f.y,
              fuse: 1.45,
              maxFuse: 1.45,
              radius: 72,
              dmg: 18,
            });
          }
          f.abilityCd = 3.2;
        } else if (f.cls.id === 'ricochet') {
          if (projectiles.length < MAX_PROJECTILES) {
            const dx = target.x - f.x;
            const dy = target.y - f.y;
            const sd = Math.max(1, Math.hypot(dx, dy));
            projectiles.push({
              owner: f,
              x: f.x + (dx / sd) * (f.r + 6),
              y: f.y + (dy / sd) * (f.r + 6),
              vx: (dx / sd) * 410,
              vy: (dy / sd) * 410,
              r: 6.5,
              bounces: 2,
              dmg: 12,
              life: 3.4,
            });
            playShoot();
          }
          f.abilityCd = 2.1;
        } else {
          f.abilityCd = 2.5;
        }
      }
    }

    // Circle-circle elastic collisions & melee damage
    for (let i = 0; i < fighters.length; i++) {
      const a = fighters[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < fighters.length; j++) {
        const b = fighters[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.r + b.r;
        const distSq = dx * dx + dy * dy;
        if (distSq > 0 && distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;
          const totalMass = a.mass + b.mass;
          a.x -= nx * overlap * (b.mass / totalMass);
          a.y -= ny * overlap * (b.mass / totalMass);
          b.x += nx * overlap * (a.mass / totalMass);
          b.y += ny * overlap * (a.mass / totalMass);

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal < 0) {
            const impulse = (-(1 + 0.92) * velAlongNormal) / (1 / a.mass + 1 / b.mass);
            const kbA = b.cls.id === 'bumper' ? 1.75 : 1.0;
            const kbB = a.cls.id === 'bumper' ? 1.75 : 1.0;
            a.vx -= (nx * impulse * kbA) / a.mass;
            a.vy -= (ny * impulse * kbA) / a.mass;
            b.vx += (nx * impulse * kbB) / b.mass;
            b.vy += (ny * impulse * kbB) / b.mass;

            // Extra knockback if charging spinner or bumper
            const dmgToB =
              (a.cls.id === 'spinner' ? (a.spinnerCharge > 0 ? 15 : 6) :
               a.cls.id === 'lifesteal' ? 9 :
               a.cls.id === 'bumper' ? 7 : 5);
            const dmgToA =
              (b.cls.id === 'spinner' ? (b.spinnerCharge > 0 ? 15 : 6) :
               b.cls.id === 'lifesteal' ? 9 :
               b.cls.id === 'bumper' ? 7 : 5);

            if (a.cls.id === 'bumper') b.wallSlamTimer = 1.1;
            if (b.cls.id === 'bumper') a.wallSlamTimer = 1.1;

            applyDamage(b, dmgToB, a, a.cls.id === 'spinner' && a.spinnerCharge > 0 ? '⚡' : '', nx * 90 * kbB, ny * 90 * kbB, false);
            applyDamage(a, dmgToA, b, b.cls.id === 'spinner' && b.spinnerCharge > 0 ? '⚡' : '', -nx * 90 * kbA, -ny * 90 * kbA, false);
          }
        }
      }
    }

    // Orbiting weapon hit checks (Berserker broom & Tether puppy)
    for (const f of fighters) {
      if (!f.alive) continue;
      if (f.cls.id === 'berserker' || f.cls.id === 'tether') {
        const orbitR = f.cls.id === 'tether' ? f.r + 26 : f.r + 20;
        const wx = f.x + Math.cos(f.orbitAngle) * orbitR;
        const wy = f.y + Math.sin(f.orbitAngle) * orbitR;
        const wHitR = f.cls.id === 'berserker' ? (f.enraged ? 15 : 11) : 12;
        const dmg = f.cls.id === 'berserker' ? (f.enraged ? 13 : 8) : 13;
        for (const e of fighters) {
          if (!e.alive || e.id === f.id || e.hitCd > 0) continue;
          const dx = e.x - wx;
          const dy = e.y - wy;
          const rSum = e.r + wHitR;
          if (dx * dx + dy * dy <= rSum * rSum) {
            const sd = Math.max(1, Math.hypot(dx, dy));
            const kb = f.cls.id === 'tether' ? 310 : 250;
            applyDamage(e, dmg, f, '', (dx / sd) * kb, (dy / sd) * kb, false);
          }
        }
      }
    }

    // Update duckling minions
    for (let i = minions.length - 1; i >= 0; i--) {
      const m = minions[i];
      m.life -= simDt;
      m.wobble += simDt * 12;
      if (m.biteCd > 0) m.biteCd = Math.max(0, m.biteCd - simDt);
      if (m.life <= 0) {
        minions.splice(i, 1);
        continue;
      }
      const target = findNearestEnemy(m.x, m.y, m.ownerId);
      if (target) {
        const dx = target.x - m.x;
        const dy = target.y - m.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        m.vx = (dx / dist) * 195;
        m.vy = (dy / dist) * 195;
        m.x += m.vx * simDt;
        m.y += m.vy * simDt;
        if (dist <= target.r + m.r + 2 && m.biteCd <= 0) {
          m.biteCd = 0.55;
          applyDamage(target, 9, m.owner, 'ก๊าบ!', (dx / dist) * 150, (dy / dist) * 150, false);
        }
      }
      m.x = clamp(m.x, arenaL + m.r, arenaR - m.r);
      m.y = clamp(m.y, arenaT + m.r, arenaB - m.r);
    }

    // Update bombs
    for (let i = bombs.length - 1; i >= 0; i--) {
      const b = bombs[i];
      b.fuse -= simDt;
      b.x = clamp(b.x, arenaL + 12, arenaR - 12);
      b.y = clamp(b.y, arenaT + 12, arenaB - 12);
      if (b.fuse <= 0) {
        spawnBombExplosion(b.x, b.y, b.radius, b.dmg, b.owner);
        bombs.splice(i, 1);
      }
    }

    // Update ricochet projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.life -= simDt;
      p.x += p.vx * simDt;
      p.y += p.vy * simDt;
      let hitWall = false;
      if (p.x - p.r < arenaL) {
        p.x = arenaL + p.r;
        p.vx = Math.abs(p.vx);
        hitWall = true;
      } else if (p.x + p.r > arenaR) {
        p.x = arenaR - p.r;
        p.vx = -Math.abs(p.vx);
        hitWall = true;
      }
      if (p.y - p.r < arenaT) {
        p.y = arenaT + p.r;
        p.vy = Math.abs(p.vy);
        hitWall = true;
      } else if (p.y + p.r > arenaB) {
        p.y = arenaB - p.r;
        p.vy = -Math.abs(p.vy);
        hitWall = true;
      }
      if (hitWall) {
        p.bounces -= 1;
        if (p.bounces < 0) {
          projectiles.splice(i, 1);
          continue;
        }
      }
      if (p.life <= 0) {
        projectiles.splice(i, 1);
        continue;
      }

      let hit = false;
      for (const f of fighters) {
        if (!f.alive || f.id === p.owner?.id) continue;
        const dx = f.x - p.x;
        const dy = f.y - p.y;
        const rSum = f.r + p.r;
        if (dx * dx + dy * dy <= rSum * rSum) {
          const sp = Math.max(1, Math.hypot(p.vx, p.vy));
          applyDamage(f, p.dmg, p.owner, '', (p.vx / sp) * 200, (p.vy / sp) * 200, false);
          hit = true;
          break;
        }
      }
      if (hit) projectiles.splice(i, 1);
    }

    // Update Sudden Death Boss
    updateBoss(simDt);

    // Phase 3 camera zoom when <= 2 remain
    const aliveList = fighters.filter((f) => f.alive);
    if (aliveList.length > 0 && aliveList.length <= 2) {
      let mx = 0;
      let my = 0;
      for (const f of aliveList) {
        mx += f.x;
        my += f.y;
      }
      mx /= aliveList.length;
      my /= aliveList.length;
      camX += (mx - camX) * Math.min(1, simDt * 3.5);
      camY += (my - camY) * Math.min(1, simDt * 3.5);
      camZoom += (1.36 - camZoom) * Math.min(1, simDt * 2.4);
    } else {
      camX += ((baseL + baseR) / 2 - camX) * Math.min(1, simDt * 4);
      camY += ((baseT + baseB) / 2 - camY) * Math.min(1, simDt * 4);
      camZoom += (1 - camZoom) * Math.min(1, simDt * 4);
    }

    checkMatchEnd();
  }

  // ---------- Rendering Helpers ----------
  function drawArenaFloor(ctx) {
    // Outer frame background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#ffe8b6');
    bgGrad.addColorStop(1, '#ffbe6b');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Hazard stripe zone outside shrinking arena walls
    if (boss && hazardPattern) {
      ctx.fillStyle = hazardPattern;
      ctx.fillRect(baseL, baseT, baseR - baseL, baseB - baseT);
    }

    // Active arena floor
    ctx.save();
    ctx.fillStyle = '#fff9e8';
    ctx.fillRect(arenaL, arenaT, arenaR - arenaL, arenaB - arenaT);

    // Subtle gym-court circle markings
    const cx = (arenaL + arenaR) / 2;
    const cy = (arenaT + arenaB) / 2;
    ctx.strokeStyle = boss ? 'rgba(224, 49, 49, 0.22)' : 'rgba(255, 146, 43, 0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(arenaR - arenaL, arenaB - arenaT) * 0.24, 0, Math.PI * 2);
    ctx.stroke();

    // Arena border walls
    ctx.strokeStyle = boss ? '#e03131' : '#241936';
    ctx.lineWidth = boss ? 7 : 6;
    ctx.strokeRect(arenaL, arenaT, arenaR - arenaL, arenaB - arenaT);
    ctx.restore();
  }

  function drawBossEntity(ctx) {
    if (!boss) return;

    // Telegraphs behind boss
    if (boss.state === 'telegraph') {
      const pulse = 0.45 + Math.sin(elapsed * 28) * 0.35;
      ctx.save();
      if (boss.attackType === 'slam') {
        ctx.fillStyle = `rgba(224, 49, 49, ${pulse * 0.45})`;
        ctx.strokeStyle = `rgba(224, 49, 49, ${pulse + 0.2})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(boss.x, boss.y, boss.slamRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (boss.attackType === 'laser' || boss.attackType === 'dash') {
        const len = Math.hypot(w, h);
        ctx.translate(boss.x, boss.y);
        ctx.rotate(boss.angle);
        ctx.fillStyle = `rgba(255, 49, 49, ${pulse * 0.48})`;
        ctx.fillRect(0, -16, len, 32);
        ctx.strokeStyle = '#ff0033';
        ctx.lineWidth = 3;
        ctx.setLineDash([16, 10]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len, 0);
        ctx.stroke();
      }
      ctx.restore();
    } else if (boss.state === 'attack' && boss.attackType === 'laser') {
      const len = Math.hypot(w, h);
      ctx.save();
      ctx.translate(boss.x, boss.y);
      ctx.rotate(boss.angle);
      ctx.fillStyle = 'rgba(255, 56, 56, 0.85)';
      ctx.fillRect(0, -18, len, 36);
      ctx.fillStyle = '#fff3bf';
      ctx.fillRect(0, -7, len, 14);
      ctx.restore();
    }

    // Angry Santa Boss Body
    ctx.save();
    ctx.translate(boss.x, boss.y);
    const r = boss.r;

    // Ground shadow
    ctx.fillStyle = 'rgba(43, 29, 61, 0.26)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.9, r * 0.92, r * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();

    // Red coat body
    ctx.fillStyle = '#d90429';
    ctx.strokeStyle = '#241936';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // White fluffy beard
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, r * 0.34, r * 0.68, 0, Math.PI);
    ctx.fill();
    ctx.stroke();

    // Face
    ctx.fillStyle = '#ffd6ba';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.06, r * 0.52, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Angry glowing eyes
    ctx.fillStyle = '#ffea00';
    ctx.beginPath();
    ctx.arc(-r * 0.2, -r * 0.08, 6.5, 0, Math.PI * 2);
    ctx.arc(r * 0.2, -r * 0.08, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#241936';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.28);
    ctx.lineTo(-r * 0.06, -r * 0.14);
    ctx.moveTo(r * 0.36, -r * 0.28);
    ctx.lineTo(r * 0.06, -r * 0.14);
    ctx.stroke();

    // Santa hat
    ctx.fillStyle = '#e03131';
    ctx.beginPath();
    ctx.moveTo(-r * 0.68, -r * 0.45);
    ctx.quadraticCurveTo(0, -r * 1.45, r * 0.72, -r * 0.85);
    ctx.lineTo(r * 0.58, -r * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.roundRect(-r * 0.76, -r * 0.58, r * 1.48, r * 0.26, 8);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.72, -r * 0.82, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    drawNameTag(ctx, '🎅 บอสซานต้าคลั่ง', boss.x, boss.y + boss.r + 18, 17);
  }

  function drawFighter(ctx, f) {
    if (!f.alive) return;

    // Class visual rings & orbiting weapons
    if (f.cls.id === 'spinner') {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.orbitAngle);
      ctx.strokeStyle = f.spinnerCharge > 0 ? '#ffd43b' : '#339af0';
      ctx.lineWidth = f.spinnerCharge > 0 ? 5 : 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, f.r + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (f.cls.id === 'bumper') {
      ctx.save();
      ctx.strokeStyle = '#4c6ef5';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (f.cls.id === 'berserker') {
      // Spinning broom weapon
      const wx = f.x + Math.cos(f.orbitAngle) * (f.r + 20);
      const wy = f.y + Math.sin(f.orbitAngle) * (f.r + 20);
      ctx.save();
      ctx.strokeStyle = f.enraged ? '#e03131' : '#8d5524';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(wx, wy);
      ctx.stroke();
      ctx.fillStyle = f.enraged ? '#ff4d6d' : '#ffd43b';
      ctx.strokeStyle = '#241936';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(wx, wy, f.enraged ? 9 : 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (f.cls.id === 'tether') {
      const wx = f.x + Math.cos(f.orbitAngle) * (f.r + 26);
      const wy = f.y + Math.sin(f.orbitAngle) * (f.r + 26);
      ctx.save();
      ctx.strokeStyle = '#241936';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(wx, wy);
      ctx.stroke();
      ctx.fillStyle = '#ff6b9d';
      ctx.beginPath();
      ctx.arc(wx, wy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (f.cls.id === 'lifesteal') {
      ctx.save();
      ctx.strokeStyle = 'rgba(151, 117, 250, 0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r + 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Ground shadow
    ctx.fillStyle = 'rgba(43, 29, 61, 0.16)';
    ctx.beginPath();
    ctx.ellipse(f.x, f.y + f.r * 0.9, f.r * 0.8, f.r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cached Avatar Sprite
    drawAvatar(ctx, f.student, f.x, f.y, f.r, {
      showName: false,
      flash: f.flash,
      ringColor: f.enraged ? '#ff0033' : f.cls.color,
      ringWidth: f.enraged ? 4 : 2.5,
    });

    // Angry red tint for enraged berserker
    if (f.enraged) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 0, 40, 0.26)';
      ctx.beginPath();
      ctx.arc(f.x, f.y + f.r * 0.06, f.r * 0.92, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Mini class icon badge on top-right
    ctx.save();
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(f.cls.icon, f.x + f.r * 0.78, f.y - f.r * 0.72);
    ctx.restore();

    // Tiny crisp HP bar
    const bw = Math.max(28, f.r * 1.45);
    const bh = 5;
    const bx = f.x - bw / 2;
    const by = f.y + f.r + 2;
    const hpPct = clamp(f.hp / f.maxHp, 0, 1);
    ctx.fillStyle = 'rgba(36, 25, 54, 0.75)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = hpPct > 0.5 ? '#51cf66' : hpPct > 0.25 ? '#fcc419' : '#ff4d6d';
    ctx.fillRect(bx, by, bw * hpPct, bh);

    // Bold short Thai name
    drawNameTag(ctx, f.shortName, f.x, by + 13, Math.max(11, Math.round(f.baseR * 0.54)));
  }

  function drawVictorySpotlight(ctx) {
    if (phase !== 'victory' || !winner) return;

    ctx.save();
    ctx.fillStyle = 'rgba(28, 17, 42, 0.66)';
    ctx.fillRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h * 0.44;
    const bounce = Math.sin(elapsed * 5) * 9;

    const glow = ctx.createRadialGradient(cx, cy - 10, 20, cx, cy - 10, Math.min(w, h) * 0.45);
    glow.addColorStop(0, 'rgba(255, 224, 102, 0.94)');
    glow.addColorStop(0.55, 'rgba(255, 146, 43, 0.35)');
    glow.addColorStop(1, 'rgba(255, 146, 43, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy - 10, Math.min(w, h) * 0.45, 0, Math.PI * 2);
    ctx.fill();

    const cardW = Math.min(w - 44, 620);
    const cardH = Math.min(h - 210, 355);
    ctx.fillStyle = '#fffdf2';
    ctx.strokeStyle = '#241936';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(cx - cardW / 2, cy - cardH / 2, cardW, cardH, 32);
    ctx.fill();
    ctx.stroke();

    ctx.font = `900 28px ${FONT_STACK}`;
    ctx.fillStyle = '#b81d33';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🏆 ผู้ชนะรางวัลใหญ่จากครู! 🏆', cx, cy - cardH / 2 + 42);

    const avR = clamp(cardH * 0.19, 44, 64);
    drawAvatar(ctx, winner.student, cx, cy - 22 + bounce, avR, {
      showName: false,
      ringColor: '#ffd43b',
      ringWidth: 6,
    });

    drawNameTag(ctx, winner.student.name, cx, cy + avR + 28, Math.round(clamp(cardW * 0.08, 32, 48)));

    const badgeText = `${winner.cls.icon} สายอาชีพ: ${winner.cls.name}  |  ซัดปลิว: ${winner.kills} คน  |  ${formatTimer(matchTime)}`;
    ctx.font = `800 18px ${FONT_STACK}`;
    ctx.fillStyle = '#087f5b';
    ctx.fillText(badgeText, cx, cy + cardH / 2 - 36);

    ctx.restore();
  }

  // ---------- Controller Lifecycle ----------
  return {
    enter(ctxInfo) {
      active = true;
      getSize = ctxInfo.getSize;
      switchMode = ctxInfo.switchMode;
      showToast = ctxInfo.showToast;
      overlayEl = ctxInfo.overlay || document.getElementById('mode-overlay');
      buildHazardPattern(ctxInfo.ctx);
      setupRound();
    },
    exit() {
      active = false;
      if (overlayEl) overlayEl.innerHTML = '';
    },
    onResize() {
      updateBounds();
      if (phase === 'ready') {
        setupRound();
      }
    },
    onStateChange() {
      if (!active || recordingWinner) return;
      if (phase === 'ready' || phase === 'empty') {
        setupRound();
      } else if (phase === 'victory') {
        renderOverlay();
      }
    },
    onClick() {
      if (phase === 'ready') {
        startBattle();
      }
    },
    onKeyDown(e) {
      if (e.code !== 'Space') return;
      e.preventDefault();
      if (phase === 'ready') {
        startBattle();
      } else if (phase === 'victory' && startDebounce <= 0) {
        playPop();
        setupRound();
      }
    },
    update(dt) {
      elapsed += dt;
      if (startDebounce > 0) startDebounce = Math.max(0, startDebounce - dt);
      if (bossBannerTimer > 0) bossBannerTimer = Math.max(0, bossBannerTimer - dt);
      if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        if (shakeTime === 0) shakePower = 0;
      }

      // Particles & floaters always animate smoothly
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
          p.vx *= 0.92;
          p.vy *= 0.92;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (let i = floaters.length - 1; i >= 0; i--) {
        const fl = floaters[i];
        fl.life -= dt;
        if (fl.life <= 0) {
          floaters.splice(i, 1);
          continue;
        }
        fl.y += fl.vy * dt;
        fl.vy *= 0.94;
      }

      if (phase === 'battle') {
        stepSimulation(dt);
        updateHudFast();
      } else if (phase === 'finish_slowmo') {
        if (hitstopTimer > 0) {
          hitstopTimer = Math.max(0, hitstopTimer - dt);
        } else {
          slowMoTimer -= dt;
          const simDt = dt * 0.25;
          for (const f of fighters) {
            if (!f.alive) continue;
            f.x += f.vx * simDt;
            f.y += f.vy * simDt;
          }
          if (winner) {
            camX += (winner.x - camX) * Math.min(1, dt * 4);
            camY += (winner.y - camY) * Math.min(1, dt * 4);
            camZoom += (1.55 - camZoom) * Math.min(1, dt * 3);
          }
          if (slowMoTimer <= 0) {
            declareWinner(winner);
          }
        }
      } else if (phase === 'victory') {
        if (Math.random() < 0.22) {
          spawnParticles(Math.random() * w, -10, 2, CONFETTI_COLORS, 180, 'confetti', 2.4);
        }
      }
    },
    render(ctx) {
      ctx.save();
      if (shakeTime > 0 && shakePower > 0) {
        ctx.translate((Math.random() - 0.5) * shakePower * 2, (Math.random() - 0.5) * shakePower * 2);
      }

      // Dynamic camera zoom for Phase 3
      if (camZoom !== 1) {
        ctx.translate(w / 2, h / 2);
        ctx.scale(camZoom, camZoom);
        ctx.translate(-camX, -camY);
      }

      drawArenaFloor(ctx);

      // Bombs
      for (const b of bombs) {
        const blink = b.fuse < 0.5 && Math.floor(elapsed * 20) % 2 === 0;
        ctx.save();
        ctx.fillStyle = blink ? '#ff4d6d' : '#241936';
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Danger ring
        ctx.strokeStyle = `rgba(255, 77, 109, ${0.25 + (1 - b.fuse / b.maxFuse) * 0.55})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Duckling minions
      for (const m of minions) {
        ctx.save();
        ctx.translate(m.x, m.y + Math.sin(m.wobble) * 2.5);
        ctx.fillStyle = '#ffd43b';
        ctx.strokeStyle = '#241936';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, m.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ff922b';
        ctx.beginPath();
        ctx.arc(m.r * 0.65, 2, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Fighters sorted by Y
      const sorted = [...fighters].filter((f) => f.alive).sort((a, b) => a.y - b.y);
      for (const f of sorted) {
        drawFighter(ctx, f);
      }

      // Ricochet projectiles
      for (const p of projectiles) {
        ctx.save();
        ctx.fillStyle = '#20c997';
        ctx.strokeStyle = '#241936';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Boss
      drawBossEntity(ctx);

      // Floaters
      for (const fl of floaters) {
        ctx.save();
        ctx.globalAlpha = clamp(fl.life / fl.maxLife, 0, 1);
        ctx.font = `900 ${fl.size}px ${FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#241936';
        ctx.strokeText(fl.text, fl.x, fl.y);
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, fl.x, fl.y);
        ctx.restore();
      }

      // World particles
      for (const p of particles) {
        if (phase === 'victory' && p.kind === 'confetti') continue;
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

      ctx.restore();

      // Screen-space boss alert banner
      if (bossBannerTimer > 0 && phase === 'battle') {
        ctx.save();
        const alpha = Math.min(1, bossBannerTimer);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(224, 49, 49, 0.92)';
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 4;
        const bw = Math.min(w - 40, 560);
        ctx.beginPath();
        ctx.roundRect(w / 2 - bw / 2, h * 0.24 - 28, bw, 56, 28);
        ctx.fill();
        ctx.stroke();
        ctx.font = `900 26px ${FONT_STACK}`;
        ctx.fillStyle = '#fff9db';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⚠️ บอสซานต้าคลั่งบุกสนาม! กำแพงบีบแล้ว!', w / 2, h * 0.24 + 1);
        ctx.restore();
      }

      // Screen-space victory spotlight & confetti
      if (phase === 'victory') {
        drawVictorySpotlight(ctx);
        for (const p of particles) {
          if (p.kind !== 'confetti') continue;
          ctx.save();
          ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
          ctx.restore();
        }
      }
    },
  };
}

  window.App.gameArena = { CHAOS_CLASSES, createArenaController };
})();
