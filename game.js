'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const SKINS = {
  retro: {
    mode: 'flat',
    boardBg: '#1a1a25',
    grid: '#22222e',
    colors: [null, '#4dd0e1', '#ffd54f', '#ba68c8', '#81c784', '#e57373', '#7986cb', '#ffb74d'],
  },
  neon: {
    mode: 'glow',
    boardBg: '#050507',
    grid: '#111119',
    colors: [null, '#00e5ff', '#ffee00', '#e000ff', '#00ff6a', '#ff0033', '#3d5cff', '#ff9100'],
  },
  pastel: {
    mode: 'rounded',
    boardBg: '#26262f',
    grid: '#33333f',
    colors: [null, '#a8dee6', '#fff0b3', '#d9b8e8', '#b8e6bd', '#f3b8b8', '#bcc4ef', '#f7d1a3'],
  },
  pixel: {
    mode: 'pixel',
    boardBg: '#1a1a25',
    grid: '#22222e',
    colors: [null, '#26c6da', '#fdd835', '#ab47bc', '#66bb6a', '#ef5350', '#5c6bc0', '#ffa726'],
  },
};

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const STORAGE_KEYS = {
  scores: 'tetris:highscores',
  stats: 'tetris:stats',
  skin: 'tetris:skin',
  startLevel: 'tetris:startLevel',
};

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');

const startScreen = document.getElementById('start-screen');
const pauseMenu = document.getElementById('pause-menu');
const gameoverScreen = document.getElementById('gameover-screen');

const pauseMain = document.getElementById('pause-main');
const pauseControls = document.getElementById('pause-controls');

const startBtn = document.getElementById('start-btn');
const resetScoresBtn = document.getElementById('reset-scores-btn');
const skinSelect = document.getElementById('skin-select');
const startLevelSelect = document.getElementById('start-level-select');
const startBestCombo = document.getElementById('start-best-combo');
const startMaxLines = document.getElementById('start-max-lines');
const startScoresEl = document.getElementById('start-scores');

const resumeBtn = document.getElementById('resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const showControlsBtn = document.getElementById('show-controls-btn');
const backBtn = document.getElementById('back-btn');
const pauseLevelSelect = document.getElementById('pause-level-select');

const finalScoreEl = document.getElementById('final-score');
const nameEntry = document.getElementById('name-entry');
const playerNameInput = document.getElementById('player-name');
const saveScoreBtn = document.getElementById('save-score-btn');
const finalBestCombo = document.getElementById('final-best-combo');
const finalMaxLines = document.getElementById('final-max-lines');
const gameoverScores = document.getElementById('gameover-scores');
const restartBtn = document.getElementById('restart-btn');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let started, combo, bestComboThisGame, maxLinesThisGame, currentSkin, startLevel, scoreSaved;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function computeDropInterval(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    combo++;
    bestComboThisGame = Math.max(bestComboThisGame, combo);
    maxLinesThisGame = Math.max(maxLinesThisGame, cleared);
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = computeDropInterval(level);
    updateHUD();
  } else {
    combo = 0;
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function activeSkin() {
  return SKINS[currentSkin] || SKINS.retro;
}

function roundRectPath(context, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  context.beginPath();
  context.moveTo(x + rad, y);
  context.lineTo(x + w - rad, y);
  context.arcTo(x + w, y, x + w, y + rad, rad);
  context.lineTo(x + w, y + h - rad);
  context.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  context.lineTo(x + rad, y + h);
  context.arcTo(x, y + h, x, y + h - rad, rad);
  context.lineTo(x, y + rad);
  context.arcTo(x, y, x + rad, y, rad);
  context.closePath();
}

function drawBlockFlat(context, px, py, size, color) {
  context.fillStyle = color;
  context.fillRect(px + 1, py + 1, size - 2, size - 2);
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(px + 1, py + 1, size - 2, 4);
}

function drawBlockGlow(context, px, py, size, color) {
  context.save();
  context.shadowColor = color;
  context.shadowBlur = size * 0.5;
  context.fillStyle = color;
  context.fillRect(px + 2, py + 2, size - 4, size - 4);
  context.restore();
  context.strokeStyle = 'rgba(255,255,255,0.5)';
  context.lineWidth = 1;
  context.strokeRect(px + 2.5, py + 2.5, size - 5, size - 5);
}

function drawBlockRounded(context, px, py, size, color) {
  roundRectPath(context, px + 1, py + 1, size - 2, size - 2, 6);
  context.fillStyle = color;
  context.fill();
  roundRectPath(context, px + 1, py + 1, size - 2, (size - 2) * 0.4, 6);
  context.fillStyle = 'rgba(255,255,255,0.18)';
  context.fill();
}

function drawBlockPixel(context, px, py, size, color) {
  context.fillStyle = color;
  context.fillRect(px + 1, py + 1, size - 2, size - 2);
  const sub = (size - 2) / 4;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      context.fillStyle = (i + j) % 2 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.08)';
      context.fillRect(px + 1 + i * sub, py + 1 + j * sub, sub, sub);
    }
  }
  context.strokeStyle = 'rgba(0,0,0,0.35)';
  context.lineWidth = 1;
  context.strokeRect(px + 1.5, py + 1.5, size - 3, size - 3);
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const skin = activeSkin();
  const color = skin.colors[colorIndex];
  const px = x * size, py = y * size;
  context.globalAlpha = alpha ?? 1;
  switch (skin.mode) {
    case 'glow': drawBlockGlow(context, px, py, size, color); break;
    case 'rounded': drawBlockRounded(context, px, py, size, color); break;
    case 'pixel': drawBlockPixel(context, px, py, size, color); break;
    default: drawBlockFlat(context, px, py, size, color);
  }
  context.globalAlpha = 1;
}

function drawGrid() {
  const skin = activeSkin();
  ctx.strokeStyle = skin.grid;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  const skin = activeSkin();
  ctx.fillStyle = skin.boardBg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  const skin = activeSkin();
  nextCtx.fillStyle = skin.boardBg;
  nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function drawEmptyBoard() {
  const skin = activeSkin();
  ctx.fillStyle = skin.boardBg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  nextCtx.fillStyle = skin.boardBg;
  nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function loadHighScores() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.scores);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHighScore(name, points, clearedLines) {
  const list = loadHighScores();
  const entry = { id: Date.now() + Math.random(), name: name || 'JUGADOR', score: points, lines: clearedLines };
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  const trimmed = list.slice(0, 5);
  localStorage.setItem(STORAGE_KEYS.scores, JSON.stringify(trimmed));
  return entry;
}

function qualifiesForTop(points) {
  const list = loadHighScores();
  return list.length < 5 || points > list[list.length - 1].score;
}

function loadStats() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.stats);
    const parsed = raw ? JSON.parse(raw) : null;
    return { bestCombo: parsed?.bestCombo || 0, maxLines: parsed?.maxLines || 0 };
  } catch {
    return { bestCombo: 0, maxLines: 0 };
  }
}

function updateStats(newBestCombo, newMaxLines) {
  const stats = loadStats();
  stats.bestCombo = Math.max(stats.bestCombo, newBestCombo);
  stats.maxLines = Math.max(stats.maxLines, newMaxLines);
  localStorage.setItem(STORAGE_KEYS.stats, JSON.stringify(stats));
  return stats;
}

function resetRecords() {
  localStorage.removeItem(STORAGE_KEYS.scores);
  localStorage.removeItem(STORAGE_KEYS.stats);
}

function loadSkin() {
  const s = localStorage.getItem(STORAGE_KEYS.skin);
  return SKINS[s] ? s : 'retro';
}

function saveSkin(id) {
  localStorage.setItem(STORAGE_KEYS.skin, id);
}

function loadStartLevel() {
  const v = parseInt(localStorage.getItem(STORAGE_KEYS.startLevel), 10);
  return Number.isInteger(v) && v >= 1 && v <= 10 ? v : 1;
}

function saveStartLevel(n) {
  localStorage.setItem(STORAGE_KEYS.startLevel, String(n));
}

function renderScoresTable(container, highlightId) {
  const list = loadHighScores();
  if (!list.length) {
    container.innerHTML = '<p class="scores-empty">Aún no hay puntuaciones registradas.</p>';
    return;
  }
  container.innerHTML = list.map((entry, i) => `
    <div class="score-row${entry.id === highlightId ? ' highlight' : ''}">
      <span class="score-rank">${i + 1}</span>
      <span class="score-name">${escapeHtml(entry.name)}</span>
      <span class="score-points">${entry.score.toLocaleString()}</span>
      <span class="score-lines">${entry.lines} líneas</span>
    </div>
  `).join('');
}

function renderRecordsSummary(comboEl, maxLinesEl) {
  const stats = loadStats();
  comboEl.textContent = stats.bestCombo;
  maxLinesEl.textContent = stats.maxLines;
}

function populateLevelOptions(select) {
  select.innerHTML = '';
  for (let i = 1; i <= 10; i++) {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = `Nivel ${i}`;
    select.appendChild(opt);
  }
}

function syncLevelSelects() {
  startLevelSelect.value = String(startLevel);
  pauseLevelSelect.value = String(startLevel);
}

function setStartLevel(n) {
  startLevel = n;
  saveStartLevel(n);
  syncLevelSelects();
}

function setSkin(id) {
  currentSkin = SKINS[id] ? id : 'retro';
  saveSkin(currentSkin);
  skinSelect.value = currentSkin;
  if (started) {
    draw();
    drawNext();
  } else {
    drawEmptyBoard();
  }
}

function refreshScreen() {
  if (!started) { showScreen(startScreen); return; }
  if (gameOver) { showScreen(gameoverScreen); return; }
  if (paused) { showScreen(pauseMenu); return; }
  showScreen(null);
}

function showScreen(el) {
  [startScreen, pauseMenu, gameoverScreen].forEach(s => s.classList.add('hidden'));
  if (el) el.classList.remove('hidden');
}

function renderGameOverScreen() {
  finalScoreEl.textContent = `Puntuación: ${score.toLocaleString()}`;
  renderRecordsSummary(finalBestCombo, finalMaxLines);
  renderScoresTable(gameoverScores);
  if (qualifiesForTop(score)) {
    nameEntry.classList.remove('hidden');
    playerNameInput.value = '';
    playerNameInput.focus();
  } else {
    nameEntry.classList.add('hidden');
  }
}

function handleSaveScore() {
  if (scoreSaved) return;
  scoreSaved = true;
  const name = playerNameInput.value.trim().slice(0, 12) || 'JUGADOR';
  const entry = saveHighScore(name, score, lines);
  nameEntry.classList.add('hidden');
  playerNameInput.blur();
  renderScoresTable(gameoverScores, entry.id);
}

function endGame() {
  gameOver = true;
  scoreSaved = false;
  cancelAnimationFrame(animId);
  updateStats(bestComboThisGame, maxLinesThisGame);
  renderGameOverScreen();
  refreshScreen();
}

function togglePause() {
  if (!started || gameOver) return;
  paused = !paused;
  if (paused) {
    cancelAnimationFrame(animId);
    pauseControls.classList.add('hidden');
    pauseMain.classList.remove('hidden');
  } else {
    lastTime = performance.now();
    animId = requestAnimationFrame(loop);
  }
  refreshScreen();
}

function loop(ts) {
  if (gameOver || paused) return;
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  if (!gameOver) {
    animId = requestAnimationFrame(loop);
  }
}

function startGame() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = startLevel;
  paused = false;
  gameOver = false;
  started = true;
  combo = 0;
  bestComboThisGame = 0;
  maxLinesThisGame = 0;
  dropInterval = computeDropInterval(level);
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  refreshScreen();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;

  if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
  if (!started || paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

playerNameInput.addEventListener('keydown', e => {
  if (e.code === 'Enter') handleSaveScore();
});

startBtn.addEventListener('click', startGame);
resetScoresBtn.addEventListener('click', () => {
  resetRecords();
  renderRecordsSummary(startBestCombo, startMaxLines);
  renderScoresTable(startScoresEl);
});
skinSelect.addEventListener('change', e => setSkin(e.target.value));
startLevelSelect.addEventListener('change', e => setStartLevel(parseInt(e.target.value, 10)));

resumeBtn.addEventListener('click', togglePause);
pauseRestartBtn.addEventListener('click', startGame);
showControlsBtn.addEventListener('click', () => {
  pauseMain.classList.add('hidden');
  pauseControls.classList.remove('hidden');
});
backBtn.addEventListener('click', () => {
  pauseControls.classList.add('hidden');
  pauseMain.classList.remove('hidden');
});
pauseLevelSelect.addEventListener('change', e => setStartLevel(parseInt(e.target.value, 10)));

saveScoreBtn.addEventListener('click', handleSaveScore);
restartBtn.addEventListener('click', startGame);

currentSkin = loadSkin();
startLevel = loadStartLevel();
started = false;

populateLevelOptions(startLevelSelect);
populateLevelOptions(pauseLevelSelect);
syncLevelSelects();
skinSelect.value = currentSkin;

renderRecordsSummary(startBestCombo, startMaxLines);
renderScoresTable(startScoresEl);

drawEmptyBoard();
refreshScreen();
