// Modular cute procedural animal avatars cached to offscreen 64x64 canvases.
(() => {
  'use strict';
  window.App = window.App || {};

  // Fallback polyfill for older browsers without CanvasRenderingContext2D.roundRect
  if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      let rad = typeof r === 'number' ? r : Array.isArray(r) ? r[0] || 0 : 0;
      rad = Math.max(0, Math.min(rad, Math.abs(w) / 2, Math.abs(h) / 2));
      this.moveTo(x + rad, y);
      this.arcTo(x + w, y, x + w, y + h, rad);
      this.arcTo(x + w, y + h, x, y + h, rad);
      this.arcTo(x, y + h, x, y, rad);
      this.arcTo(x, y, x + w, y, rad);
      this.closePath();
      return this;
    };
  }

const ANIMALS = ['dog', 'cat', 'duck', 'dino', 'frog', 'pig', 'bear', 'bunny'];

const COLORS = [
  { id: 'coral', fill: '#ff6b6b', dark: '#c92a2a', light: '#ffc9c9', belly: '#fff0f0' },
  { id: 'sunny', fill: '#ffd43b', dark: '#d97706', light: '#fff3bf', belly: '#fffbe6' },
  { id: 'mint', fill: '#38d9a9', dark: '#087f5b', light: '#c3fae8', belly: '#edfff9' },
  { id: 'sky', fill: '#4dabf7', dark: '#1864ab', light: '#d0ebff', belly: '#f0f8ff' },
  { id: 'grape', fill: '#b197fc', dark: '#5f3dc4', light: '#e5dbff', belly: '#f6f2ff' },
  { id: 'peach', fill: '#ff922b', dark: '#c2410c', light: '#ffe8cc', belly: '#fff5eb' },
];

const PROPS = ['santa', 'crown', 'bow', 'shades', 'party'];

const SPRITE_SIZE = 64;
const spriteCache = new Map();

function createAvatarConfig(index = 0) {
  const i = Math.abs(Math.floor(index));
  return {
    animal: ANIMALS[i % ANIMALS.length],
    color: (i + Math.floor(i / ANIMALS.length)) % COLORS.length,
    prop: (i * 3 + Math.floor(i / ANIMALS.length)) % PROPS.length,
  };
}

function normalizeConfig(config) {
  const animal = ANIMALS.includes(config?.animal) ? config.animal : ANIMALS[0];
  const colorIdx = Number.isInteger(config?.color)
    ? ((config.color % COLORS.length) + COLORS.length) % COLORS.length
    : 0;
  const prop = PROPS.includes(config?.prop)
    ? config.prop
    : Number.isInteger(config?.prop)
      ? PROPS[((config.prop % PROPS.length) + PROPS.length) % PROPS.length]
      : PROPS[0];
  return { animal, color: colorIdx, prop };
}

function drawRoundedTriangle(ctx, x1, y1, x2, y2, x3, y3) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.closePath();
}

function drawEarsBack(ctx, animal, palette) {
  ctx.fillStyle = palette.fill;
  ctx.strokeStyle = '#241936';
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';

  if (animal === 'dog') {
    // Floppy ears
    ctx.fillStyle = palette.dark;
    ctx.beginPath();
    ctx.ellipse(13, 35, 6.5, 11.5, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(51, 35, 6.5, 11.5, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (animal === 'cat') {
    drawRoundedTriangle(ctx, 14, 29, 13, 13, 27, 22);
    ctx.fill();
    ctx.stroke();
    drawRoundedTriangle(ctx, 50, 29, 51, 13, 37, 22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff8fab';
    drawRoundedTriangle(ctx, 17, 26, 16, 17, 24, 22);
    ctx.fill();
    drawRoundedTriangle(ctx, 47, 26, 48, 17, 40, 22);
    ctx.fill();
  } else if (animal === 'bunny') {
    ctx.beginPath();
    ctx.ellipse(22, 16, 6, 12.5, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(42, 16, 6, 12.5, 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff99b6';
    ctx.beginPath();
    ctx.ellipse(22.2, 16.5, 3.1, 8.2, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(41.8, 16.5, 3.1, 8.2, 0.18, 0, Math.PI * 2);
    ctx.fill();
  } else if (animal === 'bear') {
    ctx.beginPath();
    ctx.arc(17, 20, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(47, 20, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = palette.light;
    ctx.beginPath();
    ctx.arc(17, 20.5, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(47, 20.5, 3.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (animal === 'frog') {
    // Bulging eye bumps
    ctx.beginPath();
    ctx.arc(21, 20, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(43, 20, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (animal === 'pig') {
    ctx.beginPath();
    ctx.ellipse(17, 21, 6.5, 5.5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(47, 21, 6.5, 5.5, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff8fab';
    ctx.beginPath();
    ctx.ellipse(17.5, 21.5, 3.5, 2.7, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(46.5, 21.5, 3.5, 2.7, 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (animal === 'dino') {
    // Little spikes on top/side
    ctx.fillStyle = palette.dark;
    drawRoundedTriangle(ctx, 18, 22, 22, 11, 28, 19);
    ctx.fill();
    ctx.stroke();
    drawRoundedTriangle(ctx, 27, 19, 32, 8, 37, 19);
    ctx.fill();
    ctx.stroke();
    drawRoundedTriangle(ctx, 36, 19, 42, 11, 46, 22);
    ctx.fill();
    ctx.stroke();
  } else if (animal === 'duck') {
    // Cute tuft on head
    ctx.fillStyle = palette.light;
    ctx.beginPath();
    ctx.ellipse(30, 15, 3.8, 6.2, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(35, 16, 3.2, 5.4, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawFace(ctx, animal, palette) {
  // Subtle forehead highlight
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.ellipse(25, 25, 9, 4.5, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // Rosy cheeks
  ctx.fillStyle = 'rgba(255, 107, 129, 0.48)';
  ctx.beginPath();
  ctx.ellipse(19.5, 40, 4.4, 2.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(44.5, 40, 4.4, 2.7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  const eyeY = animal === 'frog' ? 21 : 33;
  const eyeX1 = animal === 'frog' ? 21 : 24;
  const eyeX2 = animal === 'frog' ? 43 : 40;

  if (animal === 'frog') {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#241936';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(eyeX1, eyeY, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(eyeX2, eyeY, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = '#1e162e';
  ctx.beginPath();
  ctx.arc(eyeX1, eyeY, animal === 'frog' ? 2.6 : 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(eyeX2, eyeY, animal === 'frog' ? 2.6 : 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Eye sparkles
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(eyeX1 - 1, eyeY - 1, 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(eyeX2 - 1, eyeY - 1, 1.15, 0, Math.PI * 2);
  ctx.fill();

  // Mouth / snout / beak
  ctx.strokeStyle = '#241936';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (animal === 'duck') {
    ctx.fillStyle = '#ff922b';
    ctx.beginPath();
    ctx.ellipse(32, 41, 8, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(26, 41);
    ctx.quadraticCurveTo(32, 43.2, 38, 41);
    ctx.stroke();
  } else if (animal === 'pig') {
    ctx.fillStyle = '#ff99b6';
    ctx.beginPath();
    ctx.ellipse(32, 41.5, 7.6, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7f1d45';
    ctx.beginPath();
    ctx.arc(29.3, 41.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(34.7, 41.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (animal === 'dog' || animal === 'bear') {
    ctx.fillStyle = palette.belly;
    ctx.beginPath();
    ctx.ellipse(32, 42, 8.2, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#241936';
    ctx.beginPath();
    ctx.ellipse(32, 39.2, 3, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(32, 41.5);
    ctx.lineTo(32, 43.8);
    ctx.moveTo(28.5, 43.8);
    ctx.quadraticCurveTo(30.3, 45.8, 32, 43.8);
    ctx.quadraticCurveTo(33.7, 45.8, 35.5, 43.8);
    ctx.stroke();
  } else if (animal === 'cat') {
    // Nose + cute w mouth + whiskers
    ctx.fillStyle = '#ff6b8b';
    drawRoundedTriangle(ctx, 29.8, 38.2, 34.2, 38.2, 32, 41);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(27.5, 42.6);
    ctx.quadraticCurveTo(29.8, 45.2, 32, 42.4);
    ctx.quadraticCurveTo(34.2, 45.2, 36.5, 42.6);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(15, 38.5);
    ctx.lineTo(20.5, 39.6);
    ctx.moveTo(15, 42.2);
    ctx.lineTo(20.5, 41.5);
    ctx.moveTo(49, 38.5);
    ctx.lineTo(43.5, 39.6);
    ctx.moveTo(49, 42.2);
    ctx.lineTo(43.5, 41.5);
    ctx.stroke();
  } else if (animal === 'bunny') {
    ctx.fillStyle = '#ff6b8b';
    ctx.beginPath();
    ctx.arc(32, 39.2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(28.5, 42.5);
    ctx.quadraticCurveTo(32, 45.5, 35.5, 42.5);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(29.7, 43.2, 2.2, 3.2);
    ctx.fillRect(32.1, 43.2, 2.2, 3.2);
    ctx.lineWidth = 1.1;
    ctx.strokeRect(29.7, 43.2, 2.2, 3.2);
    ctx.strokeRect(32.1, 43.2, 2.2, 3.2);
  } else if (animal === 'dino') {
    ctx.fillStyle = palette.belly;
    ctx.beginPath();
    ctx.arc(32, 43, 6.5, 0, Math.PI);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(24.5, 41.5);
    ctx.quadraticCurveTo(32, 46.5, 39.5, 41.5);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    drawRoundedTriangle(ctx, 27.5, 42.4, 29.5, 45.2, 31, 42.8);
    ctx.fill();
    drawRoundedTriangle(ctx, 33, 42.8, 34.5, 45.2, 36.5, 42.4);
    ctx.fill();
  } else if (animal === 'frog') {
    ctx.beginPath();
    ctx.moveTo(22, 39.5);
    ctx.quadraticCurveTo(32, 46, 42, 39.5);
    ctx.stroke();
  }
}

function drawProp(ctx, prop, animal) {
  ctx.save();
  ctx.strokeStyle = '#241936';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (prop === 'santa') {
    ctx.translate(32, 16);
    ctx.rotate(-0.14);
    ctx.fillStyle = '#e03131';
    ctx.beginPath();
    ctx.moveTo(-14, 5);
    ctx.quadraticCurveTo(-4, -14, 15, -6);
    ctx.lineTo(13, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // White brim
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(-16, 2.5, 31, 7, 3.5);
    ctx.fill();
    ctx.stroke();
    // Pom-pom
    ctx.beginPath();
    ctx.arc(15, -5.5, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (prop === 'crown') {
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath();
    ctx.moveTo(19, 19);
    ctx.lineTo(21, 7);
    ctx.lineTo(27.5, 13.5);
    ctx.lineTo(32, 5.5);
    ctx.lineTo(36.5, 13.5);
    ctx.lineTo(43, 7);
    ctx.lineTo(45, 19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath();
    ctx.arc(32, 15.2, 2.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop === 'bow') {
    ctx.translate(45, 20);
    ctx.rotate(0.32);
    ctx.fillStyle = '#ff4d8d';
    ctx.beginPath();
    ctx.ellipse(-6, 0, 6.2, 4.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(6, 0, 6.2, 4.2, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath();
    ctx.arc(0, 0, 2.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (prop === 'shades') {
    const y = animal === 'frog' ? 21 : 33;
    ctx.fillStyle = '#1b1b2f';
    ctx.beginPath();
    ctx.roundRect(15.5, y - 4.8, 14, 9.2, 3);
    ctx.roundRect(34.5, y - 4.8, 14, 9.2, 3);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(29.5, y - 1.5);
    ctx.lineTo(34.5, y - 1.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(18.5, y - 2);
    ctx.lineTo(22.5, y + 2);
    ctx.moveTo(37.5, y - 2);
    ctx.lineTo(41.5, y + 2);
    ctx.stroke();
  } else if (prop === 'party') {
    ctx.translate(32, 16);
    ctx.rotate(0.18);
    ctx.fillStyle = '#339af0';
    drawRoundedTriangle(ctx, -10.5, 6, 0, -14, 10.5, 6);
    ctx.fill();
    ctx.stroke();
    // Festive stripe
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-6, -1);
    ctx.lineTo(6.5, -1);
    ctx.stroke();
    ctx.strokeStyle = '#241936';
    ctx.lineWidth = 1.8;
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.arc(0, -14, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function getAvatarSprite(avatarConfig) {
  const { animal, color, prop } = normalizeConfig(avatarConfig);
  const key = `${animal}_${color}_${prop}`;
  if (spriteCache.has(key)) {
    return spriteCache.get(key);
  }

  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_SIZE;
  canvas.height = SPRITE_SIZE;
  const ctx = canvas.getContext('2d');
  const palette = COLORS[color];

  // Back ears / features
  drawEarsBack(ctx, animal, palette);

  // Main cute round head/body
  ctx.fillStyle = palette.fill;
  ctx.strokeStyle = '#241936';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(32, 36, 20.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner face
  drawFace(ctx, animal, palette);

  // Festive prop
  drawProp(ctx, prop, animal);

  spriteCache.set(key, canvas);
  return canvas;
}

function drawNameTag(ctx, name, x, y, fontSize = 14) {
  if (!name) return;
  ctx.save();
  ctx.font = `800 ${fontSize}px "Sarabun", "Tahoma", "Noto Sans Thai", "Leelawadee UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.28));
  ctx.strokeStyle = '#1b1228';
  ctx.strokeText(name, x, y);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(name, x, y);
  ctx.restore();
}

function drawAvatar(ctx, student, x, y, radius, opts = {}) {
  const avatarCfg = student?.avatar ?? student;
  const sprite = getAvatarSprite(avatarCfg);
  const rotation = opts.rotation ?? 0;
  const scale = opts.scale ?? 1;
  const scaleX = (opts.scaleX ?? 1) * scale;
  const scaleY = (opts.scaleY ?? 1) * scale;
  const alpha = opts.alpha ?? 1;
  const size = radius * 2.25;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (rotation) ctx.rotate(rotation);
  if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);

  if (opts.ringColor) {
    ctx.beginPath();
    ctx.arc(0, radius * 0.12, radius * 0.96, 0, Math.PI * 2);
    ctx.strokeStyle = opts.ringColor;
    ctx.lineWidth = opts.ringWidth ?? 3;
    ctx.stroke();
  }

  ctx.drawImage(sprite, -size / 2, -size / 2, size, size);

  if (opts.flash && opts.flash > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.85, opts.flash)})`;
    ctx.beginPath();
    ctx.arc(0, radius * 0.1, radius * 0.92, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const showName = opts.showName !== false;
  if (showName && student?.name) {
    const label = opts.shortName ? student.name.split(' ')[0] : student.name;
    const fontSize = opts.fontSize ?? Math.max(12, Math.round(radius * 0.56));
    const offset = opts.nameOffset ?? radius + fontSize * 0.72;
    drawNameTag(ctx, label, x, y + offset, fontSize);
  }
}

  window.App.avatar = {
    ANIMALS,
    COLORS,
    PROPS,
    createAvatarConfig,
    getAvatarSprite,
    drawNameTag,
    drawAvatar,
  };
})();
