# ◈ TETRIS — Neon Arcade Clone

A fully-featured, browser-based Tetris clone built with pure HTML, CSS, and Vanilla JavaScript.  
No frameworks. No dependencies. Just drop the files and play.

---

## 📁 File Structure

```
tetris/
├── index.html      — Game layout and DOM structure
├── style.css       — Neon arcade visual theme, responsive layout
├── constants.js    — Board size, colors, tetromino shapes, SRS kick tables, speeds, scoring
├── board.js        — Board grid, collision detection, row clearing, canvas rendering
├── block.js        — Piece class (movement, rotation, ghost), 7-bag randomizer
├── main.js         — Game loop, input handling, score, hold system, audio, mobile controls
└── README.md       — This file
```

---

## 🕹️ Controls

| Key               | Action              |
|-------------------|---------------------|
| ← →               | Move left / right   |
| ↑ or X            | Rotate clockwise    |
| Z                 | Rotate counter-CW   |
| ↓                 | Soft drop           |
| Space             | Hard drop           |
| C or Shift        | Hold piece          |
| P or Escape       | Pause / Resume      |
| Enter             | Start / Resume      |

**Mobile**: Swipe left/right to move, swipe down to soft drop, tap to rotate.  
On-screen buttons are shown on small screens.

---

## ⚙️ Game Mechanics

### Board
- 10 columns × 20 rows (classic standard)
- Internally a 2D array; `null` = empty, color string = locked cell

### Tetrominoes
All 7 standard pieces (I, O, T, S, Z, J, L) with full SRS (Super Rotation System) wall-kick tables. Pieces are generated using a **7-bag randomizer** to ensure each set of 7 always contains all types.

### Rotation
Uses the official **SRS** rotation system with per-piece wall-kick offset tables. Both clockwise (↑/X) and counter-clockwise (Z) rotation are supported.

### Ghost Piece
A translucent preview shows exactly where the active piece will land.

### Hold System
Press C or Shift to save the current piece. You can only hold once per piece placement. The held piece is shown in the top-left panel.

### Scoring
| Lines Cleared | Base Points |
|---------------|-------------|
| 1 (Single)    | 100 × level |
| 2 (Double)    | 300 × level |
| 3 (Triple)    | 500 × level |
| 4 (Tetris!)   | 800 × level |

- Soft drop: **+1 point per row**
- Hard drop: **+2 points per row**

### Level Progression
- Every **10 lines** cleared advances the level
- Speed increases with each level (up to level 20 = 30ms drop)
- Level-up triggers a flash animation on the level display

### High Score
Saved automatically to `localStorage` — persists across sessions.

### Line Clear Animation
Completed rows flash white before disappearing.

### Audio
Synthesized sounds via the Web Audio API (no files needed):
- Move, rotate, lock, line clear, Tetris!, hold, game over

---

## 🚀 How to Run Locally

1. **Download / clone** all files into one folder
2. Open `index.html` directly in any modern browser  
   *(Chrome, Firefox, Edge, Safari all work)*

No build step, no server, no npm install required.

> **Tip**: For audio to work on first interaction, click the START button rather than pressing Enter — browsers require a user gesture before enabling the Web Audio API.

---

## 🎨 Visual Design

- Font: **Press Start 2P** (pixel) + **Rajdhani** (HUD labels)
- Theme: dark background (`#080810`) with cyan/purple neon glows
- Animated CRT scanline overlay and background grid
- Neon block shadows with highlight/shadow bevels
- Responsive layout scales for mobile (≤640px)

---

## 🔧 Architecture Notes

- **`constants.js`** is loaded first and exposes all global constants used by other modules
- **`board.js`** `Board` class manages the grid and renders everything to `<canvas>`
- **`block.js`** `Piece` class handles all movement/rotation; `PieceBag` handles 7-bag randomization
- **`main.js`** drives the `requestAnimationFrame` game loop and ties everything together
- No global state except the variables declared in `main.js`

---

*Built for fun. Inspired by the original Tetris (1984) by Alexey Pajitnov.*
