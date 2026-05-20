// ============================================================
// block.js — Tetromino piece: generation, movement, rotation
// ============================================================

class Piece {
  constructor(type) {
    this.type = type;
    this.color = COLORS[type];
    this.rotation = 0;                  // Current rotation index (0–3)
    this.shapes = TETROMINOES[type];    // All 4 rotation states

    // Spawn position: center top
    const shape = this.currentShape();
    this.x = Math.floor((COLS - shape[0].length) / 2);
    this.y = type === 'I' ? -1 : 0;    // I spawns slightly higher
  }

  // Return the shape matrix for the current rotation
  currentShape() {
    return this.shapes[this.rotation];
  }

  // Move left
  moveLeft(board) {
    if (board.isValid(this.currentShape(), this.x - 1, this.y)) {
      this.x--;
      return true;
    }
    return false;
  }

  // Move right
  moveRight(board) {
    if (board.isValid(this.currentShape(), this.x + 1, this.y)) {
      this.x++;
      return true;
    }
    return false;
  }

  // Move down one row; returns false if blocked
  moveDown(board) {
    if (board.isValid(this.currentShape(), this.x, this.y + 1)) {
      this.y++;
      return true;
    }
    return false;
  }

  // Rotate clockwise (+1) or counter-clockwise (-1)
  rotate(board, dir = 1) {
    const oldRotation = this.rotation;
    const newRotation = ((this.rotation + dir) % 4 + 4) % 4;
    const newShape = this.shapes[newRotation];

    const key = `${oldRotation}->${newRotation}`;
    const kicks = this.type === 'I'
      ? WALL_KICKS_I[key]
      : this.type === 'O'
        ? [[0, 0]]            // O piece never needs kicks
        : WALL_KICKS_JLSTZ[key];

    if (!kicks) return false;

    for (const [dx, dy] of kicks) {
      if (board.isValid(newShape, this.x + dx, this.y + dy)) {
        this.rotation = newRotation;
        this.x += dx;
        this.y += dy;
        return true;
      }
    }
    return false; // No valid rotation found
  }

  // Rotate clockwise
  rotateCW(board) {
    return this.rotate(board, 1);
  }

  // Rotate counter-clockwise
  rotateCCW(board) {
    return this.rotate(board, -1);
  }

  // Hard drop: move as far down as possible instantly; return rows dropped
  hardDrop(board) {
    let dropped = 0;
    while (this.moveDown(board)) {
      dropped++;
    }
    return dropped;
  }

  // Calculate ghost piece Y position (where piece would land)
  ghostY(board) {
    let gy = this.y;
    while (board.isValid(this.currentShape(), this.x, gy + 1)) {
      gy++;
    }
    return gy;
  }

  // Clone this piece (used for hold system)
  clone() {
    const p = new Piece(this.type);
    p.rotation = this.rotation;
    p.x = this.x;
    p.y = this.y;
    return p;
  }
}

// ============================================================
// PieceBag — 7-bag randomizer (ensures all 7 types appear
//            in each set of 7 pieces, like official Tetris)
// ============================================================
class PieceBag {
  constructor() {
    this.bag = [];
    this.fillBag();
  }

  fillBag() {
    const types = Object.keys(TETROMINOES); // ['I','O','T','S','Z','J','L']
    // Shuffle via Fisher-Yates
    for (let i = types.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [types[i], types[j]] = [types[j], types[i]];
    }
    this.bag = types;
  }

  // Pop the next piece type; refill bag if empty
  next() {
    if (this.bag.length === 0) this.fillBag();
    return this.bag.pop();
  }

  // Peek at the next piece without consuming it
  peek() {
    if (this.bag.length === 0) this.fillBag();
    return this.bag[this.bag.length - 1];
  }
}
