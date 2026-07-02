# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

Classic Tetris implemented in vanilla JavaScript with HTML5 Canvas and CSS. No dependencies, no build process, no package.json — just three files (`index.html`, `style.css`, `game.js`).

## Commands

There is no build/lint/test tooling. To run the game, open `index.html` directly in a browser, or serve it locally:

```bash
python3 -m http.server 8000   # then open http://localhost:8000
npx serve .
```

## Architecture

Everything lives in `game.js`, driven by DOM elements defined in `index.html` and styled by `style.css`.

- **Board model**: `board` is a `ROWS × COLS` matrix (20×10). Each cell is `0` (empty) or a color index `1–7` identifying which piece type locked there.
- **Pieces**: `PIECES` defines the 7 tetrominoes as square matrices (indices 1–7 map to `COLORS`). Rotation (`rotateCW`) is a transpose + column reversal, not per-piece rotation tables.
- **Collision** (`collide`): checks board bounds and existing locked cells for a shape at a given offset. Used for movement, rotation, and gravity.
- **Wall kicks** (`tryRotate`): after rotating, tries offsets `[0, -1, 1, -2, 2]` columns until one doesn't collide, else the rotation is discarded.
- **Game loop** (`loop`): driven by `requestAnimationFrame`, accumulates elapsed time in `dropAccum` and advances the piece one row once `dropInterval` is exceeded, otherwise calls `lockPiece()`.
- **Locking/scoring pipeline**: `lockPiece()` → `merge()` (writes piece into `board`) → `clearLines()` (scans bottom-up, splices full rows, unshifts empty ones, updates score/lines/level via `LINE_SCORES` × `level`) → `spawn()` (promotes `next` to `current`, generates a new `next`; if the new piece immediately collides, calls `endGame()`).
- **Ghost piece** (`ghostY`): projects the current piece straight down until collision, drawn at `globalAlpha = 0.2` in `draw()`.
- **Rendering**: `draw()` clears and redraws the grid, locked board, ghost piece, and current piece each frame onto `#board`; `drawNext()` renders the upcoming piece onto the separate `#next-canvas`.
- **Input**: a single `keydown` listener switches on `e.code` (arrows, `KeyX` for rotate, `Space` for hard drop, `KeyP` for pause), guarded by `paused`/`gameOver` flags.
- All game state (`board`, `current`, `next`, `score`, `lines`, `level`, `dropInterval`, etc.) is module-level mutable state reset by `init()`.

## Tunable constants (in `game.js`)

`COLS`, `ROWS`, `BLOCK` (cell pixel size), `COLORS`, `LINE_SCORES`, initial `dropInterval`. If `COLS`/`ROWS`/`BLOCK` change, update the `#board` canvas `width`/`height` in `index.html` to match (`COLS × BLOCK`, `ROWS × BLOCK`).
