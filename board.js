// ============================================================
// board.js — Board grid management, collision, rendering
// ============================================================

class Board {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    // Set canvas pixel dimensions
    this.canvas.width  = COLS * BLOCK_SIZE;
    this.canvas.height = ROWS * BLOCK_SIZE;

    // The grid: 2D array [row][col]
    // null = empty, string = color hex of locked piece
    this.grid = this.createGrid();

    // Rows currently flashing for clear animation
    this.flashingRows = [];
    this.flashFrame = 0;
  }

  // Create a blank grid
  createGrid() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  // Reset board (new game)
  reset() {
    this.grid = this.createGrid();
    this.flashingRows = [];
    this.flashFrame = 0;
  }

  // Check if a shape at (col, row) position is valid (no collision)
  isValid(shape, offsetX, offsetY) {
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue; // empty cell in shape

        const newX = offsetX + c;
        const newY = offsetY + r;

        // Out of bounds horizontally
        if (newX < 0 || newX >= COLS) return false;
        // Below the floor
        if (newY >= ROWS) return false;
        // Above the top (allowed during spawn)
        if (newY < 0) continue;
        // Occupied cell
        if (this.grid[newY][newX]) return false;
      }
    }
    return true;
  }

  // More explicit placement check used for spawn validation:
  // Returns true if placing `shape` at (offsetX, offsetY) does NOT overlap locked cells
  // and horizontally fits into the board. Cells with newY < 0 are ignored (hidden rows).
  isPlaceable(shape, offsetX, offsetY) {
    const cols = COLS, rows = ROWS;
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const newX = offsetX + c;
        const newY = offsetY + r;

        // If horizontally out of bounds, placement invalid
        if (newX < 0 || newX >= cols) return false;

        // If below floor, invalid
        if (newY >= rows) return false;

        // Ignore cells above visible area (hidden spawn rows)
        if (newY < 0) continue;

        // Overlaps locked cell
        if (this.grid[newY][newX]) return false;
      }
    }
    return true;
  }

  // Lock a piece into the board grid permanently
  lockPiece(piece) {
    const shape = piece.currentShape();
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const x = piece.x + c;
        const y = piece.y + r;
        if (y >= 0) {
          this.grid[y][x] = piece.color;
        }
      }
    }
  }

  // Check and clear completed rows; return count cleared
  clearLines() {
    // Correct line-clear implementation: iterate from bottom to top,
    // splice each full row and unshift an empty row to the top.
    let cleared = 0;
    for (let y = ROWS - 1; y >= 0; y--) {
      if (this.grid[y].every(cell => cell !== null)) {
        this.grid.splice(y, 1);
        this.grid.unshift(Array(COLS).fill(null));
        cleared++;
        // After splicing, the row index now points to the row above,
        // so increment y to re-check the same index.
        y++;
      }
    }
    return cleared;
  }

  // Start flash animation for cleared rows (returns promise resolving after anim)
  flashLines() {
    return new Promise(resolve => {
      const full = [];
      for (let r = ROWS - 1; r >= 0; r--) {
        if (this.grid[r].every(cell => cell !== null)) full.push(r);
      }
      if (full.length === 0) { resolve(); return; }

      this.flashingRows = full;
      this.flashFrame = 0;

      const FLASHES = 6;
      const INTERVAL = 60; // ms per flash frame

      const tick = setInterval(() => {
        this.flashFrame++;
        if (this.flashFrame >= FLASHES) {
          clearInterval(tick);
          this.flashingRows = [];
          resolve();
        }
      }, INTERVAL);
    });
  }

  // Draw a single block cell with neon glow
  drawCell(ctx, x, y, color, alpha = 1.0, size = BLOCK_SIZE) {
    if (!color) return;
    const px = x * size;
    const py = y * size;
    const pad = 1;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Outer glow
    ctx.shadowBlur = 12;
    ctx.shadowColor = color;

    // Main fill
    ctx.fillStyle = color;
    ctx.fillRect(px + pad, py + pad, size - pad * 2, size - pad * 2);

    // Bright top-left highlight
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(px + pad, py + pad, size - pad * 2, 4);
    ctx.fillRect(px + pad, py + pad, 4, size - pad * 2);

    // Dark bottom-right shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(px + pad, py + size - pad - 4, size - pad * 2, 4);
    ctx.fillRect(px + size - pad - 4, py + pad, 4, size - pad * 2);

    ctx.restore();
  }

  // Render board grid, ghost, active piece, and overlay effects
  render(piece, ghostY) {
    const ctx = this.ctx;
    const W = COLS * BLOCK_SIZE;
    const H = ROWS * BLOCK_SIZE;

    // Background
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0a0a12';
    ctx.fillRect(0, 0, W, H);

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 0.5;
    for (let c = 0; c <= COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * BLOCK_SIZE, 0);
      ctx.lineTo(c * BLOCK_SIZE, H);
      ctx.stroke();
    }
    for (let r = 0; r <= ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * BLOCK_SIZE);
      ctx.lineTo(W, r * BLOCK_SIZE);
      ctx.stroke();
    }

    // Draw locked cells (with flashing override)
    for (let r = 0; r < ROWS; r++) {
      const isFlashing = this.flashingRows.includes(r);
      for (let c = 0; c < COLS; c++) {
        if (this.grid[r][c]) {
          if (isFlashing) {
            // Alternate white flash
            const flash = this.flashFrame % 2 === 0;
            this.drawCell(ctx, c, r, flash ? '#ffffff' : this.grid[r][c]);
          } else {
            this.drawCell(ctx, c, r, this.grid[r][c]);
          }
        }
      }
    }

    // Draw ghost piece
    if (piece && ghostY !== undefined) {
      const shape = piece.currentShape();
      for (let r = 0; r < shape.length; r++) {
        for (let c = 0; c < shape[r].length; c++) {
          if (shape[r][c]) {
            const x = piece.x + c;
            const y = ghostY + r;
            if (y >= 0) {
              ctx.save();
              ctx.globalAlpha = GHOST_ALPHA;
              ctx.fillStyle = piece.color;
              ctx.shadowBlur = 6;
              ctx.shadowColor = piece.color;
              ctx.fillRect(
                x * BLOCK_SIZE + 2,
                y * BLOCK_SIZE + 2,
                BLOCK_SIZE - 4,
                BLOCK_SIZE - 4
              );
              // Ghost border
              ctx.globalAlpha = 0.4;
              ctx.strokeStyle = piece.color;
              ctx.lineWidth = 1.5;
              ctx.strokeRect(
                x * BLOCK_SIZE + 1.5,
                y * BLOCK_SIZE + 1.5,
                BLOCK_SIZE - 3,
                BLOCK_SIZE - 3
              );
              ctx.restore();
            }
          }
        }
      }
    }

    // Draw active piece
    if (piece) {
      const shape = piece.currentShape();
      for (let r = 0; r < shape.length; r++) {
        for (let c = 0; c < shape[r].length; c++) {
          if (shape[r][c]) {
            this.drawCell(ctx, piece.x + c, piece.y + r, piece.color);
          }
        }
      }
    }
  }

  // Render a mini preview of a piece onto a small canvas
  static renderPreview(canvas, piece, cellSize = 20) {
    if (!canvas || !piece) return;
    const ctx = canvas.getContext('2d');
    const shape = piece.currentShape();
    const cols = shape[0].length;
    const rows = shape.length;
    canvas.width  = cols * cellSize;
    canvas.height = rows * cellSize;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0a0a12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (shape[r][c]) {
          const px = c * cellSize;
          const py = r * cellSize;
          const pad = 1;
          ctx.save();
          ctx.shadowBlur = 10;
          ctx.shadowColor = piece.color;
          ctx.fillStyle = piece.color;
          ctx.fillRect(px + pad, py + pad, cellSize - pad * 2, cellSize - pad * 2);
          ctx.restore();
        }
      }
    }
  }
}
