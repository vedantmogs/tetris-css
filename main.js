// ============================================================
// main.js — Game loop, input, scoring, level, hold piece, audio
// ============================================================

// ── DOM references ──────────────────────────────────────────
const boardCanvas   = document.getElementById('board');
const nextCanvas    = document.getElementById('next-canvas');
const holdCanvas    = document.getElementById('hold-canvas');
const scoreEl       = document.getElementById('score-value');
const hiScoreEl     = document.getElementById('hiscore-value');
const levelEl       = document.getElementById('level-value');
const linesEl       = document.getElementById('lines-value');
const overlayEl     = document.getElementById('overlay');
const overlayTitle  = document.getElementById('overlay-title');
const overlayMsg    = document.getElementById('overlay-msg');
const startBtn      = document.getElementById('start-btn');
const pauseBtn      = document.getElementById('pause-btn');

// ── Game state ───────────────────────────────────────────────
let board, bag, currentPiece, nextPiece, heldPiece;
let score, lines, level;
let canHold;          // Can we hold this turn?
let gameRunning;
let gamePaused;
let lastTime;
let dropAccum;        // Accumulated ms since last gravity drop
let lockDelay;        // ms remaining before locking piece
let lockTimer;        // setTimeout handle for lock
let hiScore = parseInt(localStorage.getItem('tetris_hiscore') || '0');

// ── Audio (Web Audio API synthesized sounds) ─────────────────
let audioCtx = null;

function getAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function playTone(freq, type, duration, vol = 0.18) {
  try {
    const ac = getAudio();
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    gain.gain.setValueAtTime(vol, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);
    osc.start(ac.currentTime);
    osc.stop(ac.currentTime + duration);
  } catch(e) {}
}

function sfxMove()      { playTone(220, 'square', 0.05, 0.08); }
function sfxRotate()    { playTone(330, 'square', 0.07, 0.10); }
function sfxLock()      { playTone(110, 'sawtooth', 0.12, 0.15); }
function sfxClear(n)    {
  const freqs = [440, 550, 660, 880];
  freqs.slice(0, n).forEach((f, i) => {
    setTimeout(() => playTone(f, 'sine', 0.18, 0.22), i * 40);
  });
}
function sfxTetris() {
  [440,550,660,770,880].forEach((f, i) => {
    setTimeout(() => playTone(f, 'sine', 0.25, 0.25), i * 50);
  });
}
function sfxHold()      { playTone(280, 'triangle', 0.1, 0.12); }
function sfxGameOver()  {
  [440,330,220,110].forEach((f, i) => {
    setTimeout(() => playTone(f, 'sawtooth', 0.25, 0.20), i * 100);
  });
}

// ── Init / reset ─────────────────────────────────────────────
function initGame() {
  board        = new Board(boardCanvas);
  bag          = new PieceBag();
  currentPiece = new Piece(bag.next());
  nextPiece    = new Piece(bag.peek());
  heldPiece    = null;
  score        = 0;
  lines        = 0;
  level        = 1;
  canHold      = true;
  gameRunning  = true;
  gamePaused   = false;
  lastTime     = null;
  dropAccum    = 0;
  lockTimer    = null;

  hiScore = parseInt(localStorage.getItem('tetris_hiscore') || '0');

  // Validate initial spawn — if the first piece cannot be placed, end game
  const initShape = currentPiece.currentShape();
  let initX = currentPiece.x;
  if (initX < 0) initX = 0;
  if (initX + initShape[0].length > COLS) initX = COLS - initShape[0].length;
  if (!board.isPlaceable(initShape, initX, currentPiece.y)) {
    // Immediately show game over overlay
    gameOver();
    return;
  }

  updateHUD();
  renderNext();
  renderHold();
  hideOverlay();
  pauseBtn.textContent = 'PAUSE';
  pauseBtn.disabled = false;

  requestAnimationFrame(gameLoop);
}

// ── Game loop ─────────────────────────────────────────────────
function gameLoop(timestamp) {
  if (!gameRunning) return;
  if (gamePaused)  { requestAnimationFrame(gameLoop); return; }

  if (!lastTime) lastTime = timestamp;
  const delta = timestamp - lastTime;
  lastTime = timestamp;

  dropAccum += delta;
  const speed = SPEEDS[Math.min(level - 1, SPEEDS.length - 1)];

  if (dropAccum >= speed) {
    dropAccum -= speed;
    gravityTick();
  }

  const ghost = currentPiece.ghostY(board);
  board.render(currentPiece, ghost);

  requestAnimationFrame(gameLoop);
}

// ── Gravity tick: move piece down one step ────────────────────
function gravityTick() {
  if (!currentPiece.moveDown(board)) {
    // Piece can't move down — start lock delay
    scheduleLock();
  }
}

let lockDelayMs = 500;
function scheduleLock() {
  if (lockTimer) return; // Already scheduled
  lockTimer = setTimeout(() => {
    lockTimer = null;
    lockPiece();
  }, lockDelayMs);
}

// ── Lock current piece ────────────────────────────────────────
async function lockPiece() {
  sfxLock();
  board.lockPiece(currentPiece);

  // Flash & clear lines
  const cleared = await (async () => {
    const full = countFullRows();
    if (full > 0) {
      await board.flashLines();
    }
    return board.clearLines();
  })();

  if (cleared > 0) {
    addScore(cleared);
    if (cleared === 4) sfxTetris();
    else sfxClear(cleared);
  }

  // Spawn next piece
  currentPiece = new Piece(bag.next());
  nextPiece    = new Piece(bag.peek());
  canHold      = true;

  renderNext();
  renderHold();
  updateHUD();

  // Check game over: only if the new piece actually overlaps locked cells
  // Normalize horizontal position to avoid false out-of-bounds failures
  const shape = currentPiece.currentShape();
  let spawnX = currentPiece.x;
  if (spawnX < 0) spawnX = 0;
  if (spawnX + shape[0].length > COLS) spawnX = COLS - shape[0].length;
  if (!board.isPlaceable(shape, spawnX, currentPiece.y)) {
    gameOver();
  }
}

function countFullRows() {
  return board.grid.filter(row => row.every(c => c !== null)).length;
}

// ── Scoring ───────────────────────────────────────────────────
function addScore(linesCleared) {
  const pts = (SCORE_TABLE[linesCleared] || 0) * level;
  score += pts;
  lines += linesCleared;

  // Level up every LINES_PER_LEVEL lines
  const newLevel = Math.floor(lines / LINES_PER_LEVEL) + 1;
  if (newLevel > level) {
    level = newLevel;
    showLevelUpFlash();
  }

  if (score > hiScore) {
    hiScore = score;
    localStorage.setItem('tetris_hiscore', hiScore);
  }

  updateHUD();
}

function addDropScore(rows, isHard) {
  score += rows * (isHard ? HARD_DROP_POINTS : SOFT_DROP_POINTS);
  if (score > hiScore) {
    hiScore = score;
    localStorage.setItem('tetris_hiscore', hiScore);
  }
  updateHUD();
}

// ── Hold piece ────────────────────────────────────────────────
function holdPiece() {
  if (!canHold) return;
  sfxHold();
  canHold = false;

  if (lockTimer) { clearTimeout(lockTimer); lockTimer = null; }

  if (heldPiece) {
    const temp = heldPiece;
    heldPiece = new Piece(currentPiece.type); // reset rotation on hold
    currentPiece = new Piece(temp.type);
  } else {
    heldPiece = new Piece(currentPiece.type);
    currentPiece = new Piece(bag.next());
    nextPiece    = new Piece(bag.peek());
    renderNext();
  }

  renderHold();
}

// ── HUD updates ───────────────────────────────────────────────
function updateHUD() {
  scoreEl.textContent   = score.toLocaleString();
  hiScoreEl.textContent = hiScore.toLocaleString();
  levelEl.textContent   = level;
  linesEl.textContent   = lines;
  // Display current fall speed (ms) based on level
  const speed = SPEEDS[Math.min(level - 1, SPEEDS.length - 1)];
  const speedEl = document.getElementById('speed-value');
  if (speedEl) speedEl.textContent = `speed: ${speed}ms`;
}

function renderNext() {
  Board.renderPreview(nextCanvas, nextPiece, 22);
}

function renderHold() {
  if (heldPiece) {
    Board.renderPreview(holdCanvas, heldPiece, 22);
  } else {
    const ctx = holdCanvas.getContext('2d');
    holdCanvas.width = 88; holdCanvas.height = 66;
    ctx.fillStyle = '#0a0a12';
    ctx.fillRect(0, 0, 88, 66);
  }
}

function showLevelUpFlash() {
  const el = document.getElementById('level-flash');
  if (!el) return;
  el.classList.remove('flash-anim');
  void el.offsetWidth;
  el.classList.add('flash-anim');
}

// ── Pause ─────────────────────────────────────────────────────
function togglePause() {
  if (!gameRunning) return;
  gamePaused = !gamePaused;
  pauseBtn.textContent = gamePaused ? 'RESUME' : 'PAUSE';
  if (gamePaused) {
    showOverlay('PAUSED', 'Press P or click RESUME to continue');
    startBtn.textContent = 'RESUME';
    startBtn.style.display = 'block';
  } else {
    hideOverlay();
    lastTime = null;
  }
}

// ── Game over ─────────────────────────────────────────────────
function gameOver() {
  gameRunning = false;
  sfxGameOver();
  pauseBtn.disabled = true;
  const msg = score >= hiScore
    ? `New High Score: ${score.toLocaleString()}! 🎉`
    : `Score: ${score.toLocaleString()} — High Score: ${hiScore.toLocaleString()}`;
  showOverlay('GAME OVER', msg);
  startBtn.textContent = 'PLAY AGAIN';
  startBtn.style.display = 'block';
}

function showOverlay(title, msg) {
  overlayTitle.textContent = title;
  overlayMsg.textContent   = msg;
  overlayEl.classList.remove('hidden');
}

function hideOverlay() {
  overlayEl.classList.add('hidden');
}

// ── Keyboard controls ─────────────────────────────────────────
const keyRepeat = {}; // For DAS (delayed auto shift)
const DAS_DELAY = 170;
const DAS_RATE  = 50;

document.addEventListener('keydown', e => {
  if (!gameRunning && e.code !== 'Enter') return;

  switch(e.code) {
    case 'ArrowLeft':
      e.preventDefault();
      if (!keyRepeat['ArrowLeft']) {
        handleLeft();
        keyRepeat['ArrowLeft'] = setTimeout(function repeat() {
          handleLeft();
          keyRepeat['ArrowLeft'] = setTimeout(repeat, DAS_RATE);
        }, DAS_DELAY);
      }
      break;

    case 'ArrowRight':
      e.preventDefault();
      if (!keyRepeat['ArrowRight']) {
        handleRight();
        keyRepeat['ArrowRight'] = setTimeout(function repeat() {
          handleRight();
          keyRepeat['ArrowRight'] = setTimeout(repeat, DAS_RATE);
        }, DAS_DELAY);
      }
      break;

    case 'ArrowDown':
      e.preventDefault();
      if (!gamePaused) {
        // Soft drop: move piece down faster but do NOT award score here.
        if (currentPiece.moveDown(board)) {
          sfxMove();
          dropAccum = 0;
          if (lockTimer) { clearTimeout(lockTimer); lockTimer = null; }
        }
      }
      break;

    case 'ArrowUp':
    case 'KeyX':
      e.preventDefault();
      if (!gamePaused) {
        if (currentPiece.rotateCW(board)) {
          sfxRotate();
          if (lockTimer) { clearTimeout(lockTimer); lockTimer = null; }
        }
      }
      break;

    case 'KeyZ':
      e.preventDefault();
      if (!gamePaused) {
        if (currentPiece.rotateCCW(board)) {
          sfxRotate();
          if (lockTimer) { clearTimeout(lockTimer); lockTimer = null; }
        }
      }
      break;

    case 'Space':
      e.preventDefault();
      if (!gamePaused) {
        if (lockTimer) { clearTimeout(lockTimer); lockTimer = null; }
        const dropped = currentPiece.hardDrop(board);
        addDropScore(dropped, true);
        lockPiece();
      }
      break;

    case 'KeyC':
    case 'ShiftLeft':
    case 'ShiftRight':
      e.preventDefault();
      if (!gamePaused) holdPiece();
      break;

    case 'KeyP':
    case 'Escape':
      e.preventDefault();
      togglePause();
      break;

    case 'Enter':
      if (!gameRunning || (gamePaused && overlayEl.classList.contains('hidden') === false)) {
        if (gamePaused) togglePause();
        else initGame();
      }
      break;
  }
});

document.addEventListener('keyup', e => {
  if (keyRepeat[e.code]) {
    clearTimeout(keyRepeat[e.code]);
    delete keyRepeat[e.code];
  }
});

function handleLeft() {
  if (gamePaused) return;
  if (currentPiece.moveLeft(board)) {
    sfxMove();
    if (lockTimer) { clearTimeout(lockTimer); lockTimer = null; }
  }
}

function handleRight() {
  if (gamePaused) return;
  if (currentPiece.moveRight(board)) {
    sfxMove();
    if (lockTimer) { clearTimeout(lockTimer); lockTimer = null; }
  }
}

// ── Button handlers ───────────────────────────────────────────
startBtn.addEventListener('click', () => {
  if (gamePaused) togglePause();
  else initGame();
});

pauseBtn.addEventListener('click', togglePause);

// ── Mobile touch controls ─────────────────────────────────────
let touchStartX = 0, touchStartY = 0;
let touchMoved  = false;
let swipeThresh = 18;

boardCanvas.addEventListener('touchstart', e => {
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
  touchMoved  = false;
}, { passive: true });

boardCanvas.addEventListener('touchmove', e => {
  e.preventDefault();
  if (!gameRunning || gamePaused) return;
  const dx = e.touches[0].clientX - touchStartX;
  const dy = e.touches[0].clientY - touchStartY;

  if (Math.abs(dx) > swipeThresh && Math.abs(dx) > Math.abs(dy)) {
    touchMoved = true;
    if (dx > 0) currentPiece.moveRight(board);
    else        currentPiece.moveLeft(board);
    touchStartX = e.touches[0].clientX;
  }

  if (dy > swipeThresh * 1.5 && Math.abs(dy) > Math.abs(dx)) {
    touchMoved = true;
    // Soft drop via swipe: move piece, reset gravity accumulator, do NOT award soft-drop points
    if (currentPiece.moveDown(board)) {
      sfxMove();
      dropAccum = 0;
    }
    touchStartY = e.touches[0].clientY;
  }
}, { passive: false });

boardCanvas.addEventListener('touchend', e => {
  if (!gameRunning || gamePaused) return;
  if (!touchMoved) {
    // Tap = rotate
    currentPiece.rotateCW(board);
    sfxRotate();
  }
}, { passive: true });

// Mobile button bar
document.getElementById('btn-left')?.addEventListener('click', () => {
  if (!gamePaused) { currentPiece.moveLeft(board); sfxMove(); }
});
document.getElementById('btn-right')?.addEventListener('click', () => {
  if (!gamePaused) { currentPiece.moveRight(board); sfxMove(); }
});
document.getElementById('btn-rotate')?.addEventListener('click', () => {
  if (!gamePaused) { currentPiece.rotateCW(board); sfxRotate(); }
});
document.getElementById('btn-down')?.addEventListener('click', () => {
  if (!gamePaused) {
    if (currentPiece.moveDown(board)) { sfxMove(); dropAccum = 0; }
  }
});
document.getElementById('btn-drop')?.addEventListener('click', () => {
  if (!gamePaused) {
    if (lockTimer) { clearTimeout(lockTimer); lockTimer = null; }
    const dropped = currentPiece.hardDrop(board);
    addDropScore(dropped, true);
    lockPiece();
  }
});
document.getElementById('btn-hold')?.addEventListener('click', () => {
  if (!gamePaused) holdPiece();
});

// ── Boot screen ───────────────────────────────────────────────
window.addEventListener('load', () => {
  hiScoreEl.textContent = hiScore.toLocaleString();
  showOverlay('TETRIS', 'Press START or Enter to play');
  startBtn.textContent = 'START GAME';
  startBtn.style.display = 'block';
  if (pauseBtn) pauseBtn.disabled = true;

  // Draw empty board bg
  board = new Board(boardCanvas);
  board.render(null, null);
});
