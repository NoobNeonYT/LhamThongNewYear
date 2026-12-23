# Project: Rural School New Year Party Game (40 Students, K–G6)

## Hard Constraints (STRICT)
- Stack: Vanilla HTML5, CSS3, ES Modules (JavaScript), Canvas 2D, Web Audio API.
- 100% Offline: ZERO external libraries, ZERO npm/build steps, ZERO CDN fonts/assets. Use system Thai-friendly sans-serif fonts (`"Sarabun", "Tahoma", "Noto Sans Thai", sans-serif`).
- All visible UI text, buttons, labels, kill feeds, and sample names MUST be in **Thai**.
- Layout: Fullscreen 16:9 projector-friendly, bright festive theme, chunky readable typography, high visual clarity.
- Agent Rules: Do NOT install packages, do NOT run servers/browsers/screenshots, do NOT create test files. Write clean, concise, bug-free modular code only.

## Architecture (Separate Files)
- `index.html` & `style.css`: Top nav/mode switch, fullscreen Canvas stage, overlays, Admin modal (`Ctrl+Shift+A` or small corner gear button).
- `js/state.js`: Student list (default 40 mock Thai names like `น้องต้น ป.1`..`น้องฟ้า ป.6`), `localStorage` auto-save/restore, absent toggle, Mode 1 Single-Cycle Derangement generator, Mode 2 excluded-winners tracking.
- `js/avatar.js`: Procedural modular cute animal avatars (8 animals: dog, cat, duck, dino, frog, pig, bear, bunny × 6 vibrant colors × 5 props: santa hat, crown, bow, shades, party hat) rendered & cached to offscreen canvases (64x64) for 60 FPS performance. Helper to draw avatar + bold white-text/black-outline Thai name tag.
- `js/sfx.js`: Web Audio API procedural sound effects (no audio files): `playPop`, `playShoot`, `playBounce`, `playHit`, `playExplosion`, `playFanfare`, `playBossAlarm`, `playTick`. Includes mute toggle.
- `js/gameClaw.js`: Mode 1 — 10-Second Blind Gift Exchange Claw.
- `js/gameArena.js`: Mode 2 — 40-Man Chaos Auto-Battler + Boss Sudden Death.
- `js/main.js`: App controller, Lobby Pre-Show (40 avatars wandering/bouncing playfully on canvas), mode switching, keyboard shortcuts.

## Feature Specs

### Admin Panel (Modal)
- Paste student names (one per line) to replace list, plus quick checkbox per student to mark `ขาดเรียน` (absent).
- Reset Mode 1 Gift Exchange progress / Reset Mode 2 Grand Prize winner exclusions.
- Toggle `ตัดคนที่ได้รางวัลใหญ่แล้วออกในรอบถัดไป` (default: ON).
- Toggle `โหมดเร่งเวลา` (Fast Mode for Mode 1).

### Mode 1: จับฉลากของขวัญ (10s Blind Claw)
- **Zero Self-Gift Algorithm**: Before round 1, shuffle active students into a single closed Hamiltonian cycle (`A -> B -> C -> ... -> Last -> A`) saved in `localStorage`. Player A plays, receives B's gift, then B immediately becomes the next active player. Last player gets A's gift.
- **Gameplay**: Active player's avatar sits at top center operating a fast-swinging claw/hook. Below are 10–14 moving mystery gift boxes/Santa sacks (different colors/sizes/speeds, NO student names shown).
- **Controls**: Single `Spacebar` press or canvas click fires hook (auto-fires after 4s idle so shy kindergarteners don't stall).
- **1 Shot = Guaranteed Catch**: If hook misses and hits side wall or floor, it ricochets (max 2 bounces) and activates magnetic homing straight onto the nearest gift box.
- **Late Binding Reveal**: Only when reeled to top does the box burst with confetti + fanfare, revealing the pre-assigned giver's Avatar & Name (`ได้ของขวัญจาก: [ชื่อ]`). Total pacing: ~8–10s (3s in Fast Mode). Big `คนต่อไป (Space)` button.
- Show progress bar (`จับแล้ว X / 40 คน`) and scrollable history log button.

### Mode 2: ชิงรางวัลใหญ่จากครู (40-Man Chaos Auto-Battler)
- **Setup**: Spawn all eligible students as physics circles (radius ~22px, cached avatar + short bold name) inside a framed 2D arena box. Button `เริ่มศึก! (Space)` and `เริ่มรอบใหม่`.
- **Custom 2D Circle Physics**: Circle-circle elastic collision, wall bounce, knockback impulse, hit flashes, screen shake, floating particles, damage numbers.
- **HUD**: Large `เหลือรอด: X / 40`, live scrolling Thai Kill Feed (last 5 events, e.g., `น้องต้น (ลูกข่าง) ซัด น้องฟ้า ปลิว!`), match timer.
- **8 Balanced Chaos Classes** (randomly assigned to each student every round, distinct small weapon/visual icon):
  1. `ผู้เสกเป็ด` (Summoner): periodically spawns small ducklings that chase & bite enemies.
  2. `คุณยายคลั่ง` (Berserker): below 35% HP turns red, enlarges 1.3x, spins broom/weapon 3x faster.
  3. `ลูกข่างสายฟ้า` (Spinner): high-speed wall-bouncing beyblade; gains bonus damage after bouncing.
  4. `มือระเบิด` (Bomber): drops timed bombs while moving + explodes on death.
  5. `สไนเปอร์ชิ่ง` (Ricochet): fires bouncing projectiles off walls.
  6. `รถถังพินบอล` (Bumper): heavier mass, massive knockback; enemies slammed into walls take extra damage.
  7. `แวมไพร์` (Lifesteal): lower max HP, heals on dealing damage.
  8. `จูงหมาฟาด` (Tether): swings an orbiting tethered ball/pet around itself dealing knockback.
- **Phase 2 — Sudden Death Boss** (triggers at 25s OR when `<= 12` remain): Arena walls steadily shrink inward AND a Giant Boss (`บอสซานต้าคลั่ง`) spawns in center. Every 3.5s the boss telegraphs (red warning line/circle for 0.8s) then executes an attack (sweeping laser, AoE slam, or dash) knocking back and damaging fighters so matches always finish within 45–60s.
- **Phase 3 — Finish**: When `<= 2` remain, subtle camera zoom onto remaining fighters. Killing blow triggers 0.3s hitstop + brief slow-mo + victory overlay with winner's big avatar, class badge, confetti, and button to start next prize round.