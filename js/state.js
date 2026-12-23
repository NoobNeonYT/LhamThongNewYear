// Student roster, localStorage auto-save/restore, Mode 1 single-cycle derangement, Mode 2 winner tracking.
(() => {
  'use strict';
  window.App = window.App || {};
  const { createAvatarConfig } = window.App.avatar;

const STORAGE_KEY = 'lhamthong_newyear_state_v1';

const DEFAULT_STUDENT_NAMES = [
  'น้องต้น อ.1',
  'น้องมะลิ อ.1',
  'น้องปั้น อ.1',
  'น้องขวัญ อ.2',
  'น้องภูมิ อ.2',
  'น้องอิง อ.2',
  'น้องก้อง อ.3',
  'น้องแพร อ.3',
  'น้องใบบัว อ.3',
  'น้องวิน ป.1',
  'น้องน้ำตาล ป.1',
  'น้องบีม ป.1',
  'น้องข้าวปั้น ป.1',
  'น้องเจมส์ ป.1',
  'น้องปาย ป.2',
  'น้องอาร์ม ป.2',
  'น้องนัท ป.2',
  'น้องแก้ว ป.2',
  'น้องโฟกัส ป.2',
  'น้องไนท์ ป.3',
  'น้องมุก ป.3',
  'น้องพลอย ป.3',
  'น้องเต้ ป.3',
  'น้องฟิล์ม ป.3',
  'น้องบอล ป.4',
  'น้องมายด์ ป.4',
  'น้องนิว ป.4',
  'น้องออม ป.4',
  'น้องซัน ป.4',
  'น้องจีจี้ ป.4',
  'น้องต้า ป.5',
  'น้องแป้ง ป.5',
  'น้องพีท ป.5',
  'น้องฝ้าย ป.5',
  'น้องเบสท์ ป.5',
  'น้องกานต์ ป.6',
  'น้องฟ้า ป.6',
  'น้องแบงค์ ป.6',
  'น้องเมย์ ป.6',
  'น้องดิว ป.6',
];

const listeners = new Set();

function makeStudent(name, index, id = `s_${index + 1}`) {
  return {
    id,
    name: name.trim(),
    absent: false,
    avatar: createAvatarConfig(index),
  };
}

function createDefaultState() {
  return {
    students: DEFAULT_STUDENT_NAMES.map((name, i) => makeStudent(name, i)),
    settings: {
      excludeWinners: true,
      fastMode: false,
      muted: false,
    },
    claw: {
      cycle: [],
      currentIndex: 0,
      history: [],
    },
    arena: {
      excludedWinnerIds: [],
      roundCount: 0,
      history: [],
    },
  };
}

function sanitizeState(raw) {
  const fallback = createDefaultState();
  if (!raw || typeof raw !== 'object') return fallback;

  const students = Array.isArray(raw.students) && raw.students.length > 0
    ? raw.students
        .filter((s) => s && typeof s.name === 'string' && s.name.trim().length > 0)
        .map((s, i) => ({
          id: typeof s.id === 'string' && s.id ? s.id : `s_${i + 1}`,
          name: s.name.trim(),
          absent: Boolean(s.absent),
          avatar: s.avatar && typeof s.avatar === 'object' ? s.avatar : createAvatarConfig(i),
        }))
    : fallback.students;

  if (students.length === 0) return fallback;

  const validIds = new Set(students.map((s) => s.id));
  const settings = {
    excludeWinners: raw.settings?.excludeWinners !== false,
    fastMode: Boolean(raw.settings?.fastMode),
    muted: Boolean(raw.settings?.muted),
  };

  const clawCycle = Array.isArray(raw.claw?.cycle)
    ? raw.claw.cycle.filter((id) => validIds.has(id))
    : [];
  const clawIndex = Number.isInteger(raw.claw?.currentIndex)
    ? Math.max(0, Math.min(raw.claw.currentIndex, clawCycle.length))
    : 0;
  const clawHistory = Array.isArray(raw.claw?.history) ? raw.claw.history : [];

  const excludedWinnerIds = Array.isArray(raw.arena?.excludedWinnerIds)
    ? [...new Set(raw.arena.excludedWinnerIds.filter((id) => validIds.has(id)))]
    : [];
  const roundCount = Number.isInteger(raw.arena?.roundCount) ? Math.max(0, raw.arena.roundCount) : 0;
  const arenaHistory = Array.isArray(raw.arena?.history) ? raw.arena.history : [];

  return {
    students,
    settings,
    claw: {
      cycle: clawCycle,
      currentIndex: clawIndex,
      history: clawHistory,
    },
    arena: {
      excludedWinnerIds,
      roundCount,
      history: arenaHistory,
    },
  };
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return createDefaultState();
    return sanitizeState(JSON.parse(saved));
  } catch {
    return createDefaultState();
  }
}

let state = loadState();

function getState() {
  return state;
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage quota or restricted privacy mode
  }
}

function emitChange() {
  saveState();
  listeners.forEach((fn) => {
    try {
      fn(state);
    } catch {
      // Keep notifying other subscribers
    }
  });
}

function subscribe(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function getStudentById(id) {
  return state.students.find((s) => s.id === id) || null;
}

function getActiveStudents() {
  return state.students.filter((s) => !s.absent);
}

function getEligibleArenaStudents() {
  const active = getActiveStudents();
  if (!state.settings.excludeWinners) return active;
  const excluded = new Set(state.arena.excludedWinnerIds);
  return active.filter((s) => !excluded.has(s.id));
}

function setStudentAbsent(id, absent) {
  const student = getStudentById(id);
  if (!student) return;
  const next = Boolean(absent);
  if (student.absent === next) return;
  student.absent = next;
  if (state.claw.currentIndex === 0) {
    state.claw.cycle = [];
  }
  emitChange();
}

function setAllPresent() {
  let changed = false;
  for (const s of state.students) {
    if (s.absent) {
      s.absent = false;
      changed = true;
    }
  }
  if (state.claw.currentIndex === 0) {
    state.claw.cycle = [];
  }
  if (changed) emitChange();
}

function replaceStudentsFromText(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return { ok: false, count: 0 };

  state.students = lines.map((name, i) => makeStudent(name, i, `s_${Date.now()}_${i + 1}`));
  state.claw = { cycle: [], currentIndex: 0, history: [] };
  state.arena = { excludedWinnerIds: [], roundCount: 0, history: [] };
  emitChange();
  return { ok: true, count: state.students.length };
}

function restoreDefaultStudents() {
  state.students = DEFAULT_STUDENT_NAMES.map((name, i) => makeStudent(name, i));
  state.claw = { cycle: [], currentIndex: 0, history: [] };
  state.arena = { excludedWinnerIds: [], roundCount: 0, history: [] };
  emitChange();
}

function updateSettings(partial) {
  if (!partial || typeof partial !== 'object') return;
  Object.assign(state.settings, partial);
  emitChange();
}

// Fisher-Yates shuffle forming a single closed Hamiltonian cycle:
// cycle[i] gives to/from cycle[(i + 1) % n] — guarantees zero self-gifts for n >= 2.
function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateClawCycle() {
  const activeIds = getActiveStudents().map((s) => s.id);
  const shuffled = activeIds.length >= 2 ? shuffle(activeIds) : activeIds;
  state.claw = {
    cycle: shuffled,
    currentIndex: 0,
    history: [],
  };
  emitChange();
  return state.claw.cycle;
}

function ensureClawCycle() {
  const activeIds = getActiveStudents().map((s) => s.id);
  const activeSet = new Set(activeIds);
  const needsFresh =
    state.claw.cycle.length === 0 ||
    (state.claw.currentIndex === 0 &&
      (state.claw.cycle.length !== activeIds.length ||
        state.claw.cycle.some((id) => !activeSet.has(id))));

  if (needsFresh) {
    generateClawCycle();
  }
  return state.claw.cycle;
}

function getCurrentClawTurn() {
  ensureClawCycle();
  const { cycle, currentIndex } = state.claw;
  if (cycle.length === 0 || currentIndex >= cycle.length) {
    return null;
  }
  const receiverId = cycle[currentIndex];
  const giverId = cycle[(currentIndex + 1) % cycle.length];
  return {
    index: currentIndex,
    total: cycle.length,
    receiver: getStudentById(receiverId),
    giver: getStudentById(giverId),
    done: false,
  };
}

function recordClawTurn() {
  const turn = getCurrentClawTurn();
  if (!turn || !turn.receiver || !turn.giver) return null;

  const entry = {
    order: turn.index + 1,
    receiverId: turn.receiver.id,
    receiverName: turn.receiver.name,
    giverId: turn.giver.id,
    giverName: turn.giver.name,
    time: Date.now(),
  };

  state.claw.history.push(entry);
  state.claw.currentIndex += 1;
  emitChange();
  return entry;
}

function resetClawProgress() {
  state.claw = {
    cycle: [],
    currentIndex: 0,
    history: [],
  };
  emitChange();
}

function recordArenaWinner(studentId, className = '') {
  const student = getStudentById(studentId);
  if (!student) return null;

  state.arena.roundCount += 1;
  if (!state.arena.excludedWinnerIds.includes(studentId)) {
    state.arena.excludedWinnerIds.push(studentId);
  }
  const entry = {
    round: state.arena.roundCount,
    winnerId: student.id,
    winnerName: student.name,
    className,
    time: Date.now(),
  };
  state.arena.history.push(entry);
  emitChange();
  return entry;
}

function resetArenaWinners() {
  state.arena.excludedWinnerIds = [];
  state.arena.roundCount = 0;
  state.arena.history = [];
  emitChange();
}

  window.App.state = {
    DEFAULT_STUDENT_NAMES,
    getState,
    saveState,
    subscribe,
    getStudentById,
    getActiveStudents,
    getEligibleArenaStudents,
    setStudentAbsent,
    setAllPresent,
    replaceStudentsFromText,
    restoreDefaultStudents,
    updateSettings,
    generateClawCycle,
    ensureClawCycle,
    getCurrentClawTurn,
    recordClawTurn,
    resetClawProgress,
    recordArenaWinner,
    resetArenaWinners,
  };
})();
