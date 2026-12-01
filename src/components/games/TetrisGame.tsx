import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { gameAudio } from './gameAudio';

type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';
type PieceKey = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

interface ActivePiece {
  type: PieceKey;
  matrix: number[][];
  row: number;
  col: number;
}

const COLS = 10;
const ROWS = 20;
const HIGHSCORE_KEY = 'bunawan_tetris_highscore_v1';

const SHAPES: Record<PieceKey, number[][]> = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
};

const PIECE_COLORS: Record<PieceKey, { fill: string; border: string }> = {
  I: { fill: 'bg-cyan-400', border: 'border-cyan-200' },
  O: { fill: 'bg-amber-300', border: 'border-amber-100' },
  T: { fill: 'bg-fuchsia-400', border: 'border-fuchsia-200' },
  S: { fill: 'bg-emerald-400', border: 'border-emerald-200' },
  Z: { fill: 'bg-rose-400', border: 'border-rose-200' },
  J: { fill: 'bg-indigo-400', border: 'border-indigo-200' },
  L: { fill: 'bg-orange-400', border: 'border-orange-200' },
};

function emptyBoard(): (PieceKey | null)[][] {
  return Array.from({ length: ROWS }, () => Array<PieceKey | null>(COLS).fill(null));
}

function createBag(): PieceKey[] {
  const bag: PieceKey[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

function spawnPiece(type: PieceKey): ActivePiece {
  const matrix = SHAPES[type].map((row) => [...row]);
  const col = Math.floor((COLS - matrix[0].length) / 2);
  return { type, matrix, row: 0, col };
}

function rotateMatrix(matrix: number[][], dir: 1 | -1): number[][] {
  const n = matrix.length;
  const out = Array.from({ length: n }, () => Array(n).fill(0));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (dir === 1) {
        out[c][n - 1 - r] = matrix[r][c];
      } else {
        out[n - 1 - c][r] = matrix[r][c];
      }
    }
  }
  return out;
}

function collides(
  board: (PieceKey | null)[][],
  matrix: number[][],
  row: number,
  col: number
): boolean {
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (!matrix[r][c]) continue;
      const br = row + r;
      const bc = col + c;
      if (bc < 0 || bc >= COLS || br >= ROWS) return true;
      if (br >= 0 && board[br][bc] !== null) return true;
    }
  }
  return false;
}

function PiecePreview({ type, label }: { type: PieceKey | null; label: string }) {
  return (
    <div className="rounded-lg bg-[#2B0A1A] border border-on-glass-surface/15 p-2.5 flex flex-col items-center gap-1.5">
      <span className="font-body text-[10px] text-champagne-cream">{label}</span>
      <div className="w-16 h-12 flex items-center justify-center">
        {type ? (
          <div
            className="grid gap-0.5"
            style={{
              gridTemplateColumns: `repeat(${SHAPES[type][0].length}, 12px)`,
            }}
          >
            {SHAPES[type].map((row, r) =>
              row.map((cell, c) => (
                <div
                  key={`${r}-${c}`}
                  className={`w-3 h-3 rounded-[2px] ${
                    cell
                      ? `${PIECE_COLORS[type].fill} border ${PIECE_COLORS[type].border}`
                      : 'bg-transparent'
                  }`}
                />
              ))
            )}
          </div>
        ) : (
          <span className="font-body text-[10px] text-on-glass-surface/40">Kosong</span>
        )}
      </div>
    </div>
  );
}

export function TetrisGame({
  onHighScoreChange,
}: {
  onHighScoreChange?: (score: number) => void;
}) {
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [board, setBoard] = useState<(PieceKey | null)[][]>(() => emptyBoard());
  const [active, setActive] = useState<ActivePiece | null>(null);
  const [nextQueue, setNextQueue] = useState<PieceKey[]>(() => createBag());
  const [holdType, setHoldType] = useState<PieceKey | null>(null);
  const [canHold, setCanHold] = useState(true);
  const [score, setScore] = useState(0);
  const [lines, setLines] = useState(0);
  const [level, setLevel] = useState(1);
  const [highScore, setHighScore] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(HIGHSCORE_KEY);
      return saved ? Number(saved) || 0 : 0;
    } catch {
      return 0;
    }
  });
  const [muted, setMuted] = useState(false);

  const stateRef = useRef({
    phase,
    board,
    active,
    nextQueue,
    holdType,
    canHold,
    score,
    lines,
    level,
    muted,
  });

  stateRef.current = {
    phase,
    board,
    active,
    nextQueue,
    holdType,
    canHold,
    score,
    lines,
    level,
    muted,
  };

  const commitScore = useCallback(
    (nextScore: number) => {
      stateRef.current.score = nextScore;
      setScore(nextScore);
      if (nextScore > highScore) {
        setHighScore(nextScore);
        onHighScoreChange?.(nextScore);
        try {
          localStorage.setItem(HIGHSCORE_KEY, String(nextScore));
        } catch {
          // ignore
        }
      }
    },
    [highScore, onHighScoreChange]
  );

  const pullNextPiece = useCallback((queue: PieceKey[]): { type: PieceKey; rest: PieceKey[] } => {
    const working = queue.length <= 3 ? [...queue, ...createBag()] : [...queue];
    const [first, ...rest] = working;
    return { type: first, rest };
  }, []);

  const startNewGame = useCallback(() => {
    const freshBoard = emptyBoard();
    const bag = createBag();
    const { type, rest } = pullNextPiece(bag);
    const firstPiece = spawnPiece(type);

    stateRef.current = {
      ...stateRef.current,
      phase: 'PLAYING',
      board: freshBoard,
      active: firstPiece,
      nextQueue: rest,
      holdType: null,
      canHold: true,
      score: 0,
      lines: 0,
      level: 1,
    };

    setBoard(freshBoard);
    setActive(firstPiece);
    setNextQueue(rest);
    setHoldType(null);
    setCanHold(true);
    setScore(0);
    setLines(0);
    setLevel(1);
    setPhase('PLAYING');
  }, [pullNextPiece]);

  const lockActivePiece = useCallback(
    (pieceToLock: ActivePiece, bonusPoints = 0) => {
      const s = stateRef.current;
      if (s.phase !== 'PLAYING' || !s.active) return;

      const merged = s.board.map((row) => [...row]);

      for (let r = 0; r < pieceToLock.matrix.length; r++) {
        for (let c = 0; c < pieceToLock.matrix[r].length; c++) {
          if (!pieceToLock.matrix[r][c]) continue;
          const br = pieceToLock.row + r;
          const bc = pieceToLock.col + c;
          if (br < 0) {
            stateRef.current.phase = 'GAME_OVER';
            stateRef.current.active = null;
            gameAudio.gameOver(s.muted);
            setActive(null);
            setPhase('GAME_OVER');
            return;
          }
          if (br < ROWS && bc >= 0 && bc < COLS) {
            merged[br][bc] = pieceToLock.type;
          }
        }
      }

      // Clear completed lines
      const kept = merged.filter((row) => row.some((cell) => cell === null));
      const clearedCount = ROWS - kept.length;
      const freshRows = Array.from({ length: clearedCount }, () =>
        Array<PieceKey | null>(COLS).fill(null)
      );
      const nextBoard = [...freshRows, ...kept];

      const linePoints =
        clearedCount === 1
          ? 100
          : clearedCount === 2
            ? 300
            : clearedCount === 3
              ? 500
              : clearedCount >= 4
                ? 800
                : 0;

      const nextLines = s.lines + clearedCount;
      const nextLevel = Math.floor(nextLines / 10) + 1;
      const nextScore = s.score + linePoints * s.level + bonusPoints;

      if (clearedCount > 0) {
        gameAudio.lineClear(s.muted, clearedCount);
      } else {
        gameAudio.drop(s.muted);
      }

      const { type: upcoming, rest } = pullNextPiece(s.nextQueue);
      const spawned = spawnPiece(upcoming);

      stateRef.current.board = nextBoard;
      stateRef.current.lines = nextLines;
      stateRef.current.level = nextLevel;
      stateRef.current.nextQueue = rest;
      stateRef.current.canHold = true;

      setBoard(nextBoard);
      setLines(nextLines);
      setLevel(nextLevel);
      commitScore(nextScore);
      setNextQueue(rest);
      setCanHold(true);

      if (collides(nextBoard, spawned.matrix, spawned.row, spawned.col)) {
        stateRef.current.active = null;
        stateRef.current.phase = 'GAME_OVER';
        setActive(null);
        gameAudio.gameOver(s.muted);
        setPhase('GAME_OVER');
      } else {
        stateRef.current.active = spawned;
        setActive(spawned);
      }
    },
    [commitScore, pullNextPiece]
  );

  const moveHorizontal = useCallback((dx: number) => {
    const s = stateRef.current;
    if (s.phase !== 'PLAYING' || !s.active) return;
    if (!collides(s.board, s.active.matrix, s.active.row, s.active.col + dx)) {
      gameAudio.move(s.muted);
      const moved = { ...s.active, col: s.active.col + dx };
      stateRef.current.active = moved;
      setActive(moved);
    }
  }, []);

  const rotateActive = useCallback((dir: 1 | -1 = 1) => {
    const s = stateRef.current;
    if (s.phase !== 'PLAYING' || !s.active || s.active.type === 'O') return;
    const rotated = rotateMatrix(s.active.matrix, dir);
    const kicks = [0, -1, 1, -2, 2];
    for (const offset of kicks) {
      if (!collides(s.board, rotated, s.active.row, s.active.col + offset)) {
        gameAudio.rotate(s.muted);
        const nextPiece = { ...s.active, matrix: rotated, col: s.active.col + offset };
        stateRef.current.active = nextPiece;
        setActive(nextPiece);
        return;
      }
    }
  }, []);

  const softDrop = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'PLAYING' || !s.active) return;
    if (!collides(s.board, s.active.matrix, s.active.row + 1, s.active.col)) {
      const nextPiece = { ...s.active, row: s.active.row + 1 };
      stateRef.current.active = nextPiece;
      setActive(nextPiece);
      commitScore(s.score + 1);
    } else {
      lockActivePiece(s.active, 0);
    }
  }, [commitScore, lockActivePiece]);

  const hardDrop = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'PLAYING' || !s.active) return;
    let targetRow = s.active.row;
    while (!collides(s.board, s.active.matrix, targetRow + 1, s.active.col)) {
      targetRow++;
    }
    const distance = targetRow - s.active.row;
    lockActivePiece({ ...s.active, row: targetRow }, distance * 2);
  }, [lockActivePiece]);

  const handleHold = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'PLAYING' || !s.active || !s.canHold) return;
    const currentType = s.active.type;

    if (s.holdType) {
      const swapped = spawnPiece(s.holdType);
      if (collides(s.board, swapped.matrix, swapped.row, swapped.col)) {
        gameAudio.mismatch(s.muted);
        return;
      }
      gameAudio.select(s.muted);
      stateRef.current.holdType = currentType;
      stateRef.current.active = swapped;
      stateRef.current.canHold = false;
      setHoldType(currentType);
      setActive(swapped);
      setCanHold(false);
    } else {
      const { type: upcoming, rest } = pullNextPiece(s.nextQueue);
      const spawned = spawnPiece(upcoming);
      if (collides(s.board, spawned.matrix, spawned.row, spawned.col)) {
        gameAudio.mismatch(s.muted);
        return;
      }
      gameAudio.select(s.muted);
      stateRef.current.holdType = currentType;
      stateRef.current.nextQueue = rest;
      stateRef.current.active = spawned;
      stateRef.current.canHold = false;
      setHoldType(currentType);
      setNextQueue(rest);
      setActive(spawned);
      setCanHold(false);
    }
  }, [pullNextPiece]);

  // Gravity tick loop
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const intervalMs = Math.max(110, 760 - (level - 1) * 65);
    const id = window.setInterval(() => {
      const s = stateRef.current;
      if (s.phase !== 'PLAYING' || !s.active) return;
      if (!collides(s.board, s.active.matrix, s.active.row + 1, s.active.col)) {
        const nextPiece = { ...s.active, row: s.active.row + 1 };
        stateRef.current.active = nextPiece;
        setActive(nextPiece);
      } else {
        lockActivePiece(s.active, 0);
      }
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [phase, level, lockActivePiece]);

  // Keyboard controls when actively playing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const s = stateRef.current;
      if (s.phase !== 'PLAYING' && s.phase !== 'PAUSED') return;

      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        setPhase((p) => (p === 'PLAYING' ? 'PAUSED' : 'PLAYING'));
        return;
      }

      if (s.phase !== 'PLAYING') return;

      switch (e.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          e.preventDefault();
          moveHorizontal(-1);
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          e.preventDefault();
          moveHorizontal(1);
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          e.preventDefault();
          softDrop();
          break;
        case 'ArrowUp':
        case 'w':
        case 'W':
        case 'x':
        case 'X':
          e.preventDefault();
          rotateActive(1);
          break;
        case 'z':
        case 'Z':
          e.preventDefault();
          rotateActive(-1);
          break;
        case ' ':
          e.preventDefault();
          hardDrop();
          break;
        case 'c':
        case 'C':
        case 'Shift':
          e.preventDefault();
          handleHold();
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleHold, hardDrop, moveHorizontal, rotateActive, softDrop]);

  const ghostRow = useMemo(() => {
    if (!active) return null;
    let r = active.row;
    while (!collides(board, active.matrix, r + 1, active.col)) {
      r++;
    }
    return r;
  }, [active, board]);

  // Compose render matrix with locked cells, ghost shadow, and active piece
  const renderedGrid = useMemo(() => {
    const cells: ({ type: PieceKey; ghost?: boolean } | null)[][] = board.map((row) =>
      row.map((cell) => (cell ? { type: cell } : null))
    );

    if (active && ghostRow !== null) {
      for (let r = 0; r < active.matrix.length; r++) {
        for (let c = 0; c < active.matrix[r].length; c++) {
          if (!active.matrix[r][c]) continue;
          const gr = ghostRow + r;
          const gc = active.col + c;
          if (gr >= 0 && gr < ROWS && gc >= 0 && gc < COLS && !cells[gr][gc]) {
            cells[gr][gc] = { type: active.type, ghost: true };
          }
        }
      }
    }

    if (active) {
      for (let r = 0; r < active.matrix.length; r++) {
        for (let c = 0; c < active.matrix[r].length; c++) {
          if (!active.matrix[r][c]) continue;
          const br = active.row + r;
          const bc = active.col + c;
          if (br >= 0 && br < ROWS && bc >= 0 && bc < COLS) {
            cells[br][bc] = { type: active.type };
          }
        }
      }
    }

    return cells;
  }, [active, board, ghostRow]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Main Tetris Cabinet */}
      <div className="lg:col-span-8 rounded-xl bg-glass-surface text-on-glass-surface p-3 md:p-4 shadow-lg border border-champagne-cream/25 flex flex-col gap-3">
        {/* Top HUD */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-on-glass-surface/15">
          <div className="flex items-center gap-4 font-body text-label-sm">
            <div>
              <span className="text-on-glass-surface/70 block text-[10px]">Skor</span>
              <span className="font-mono text-title-md text-champagne-cream tabular-nums">
                {score}
              </span>
            </div>
            <div>
              <span className="text-on-glass-surface/70 block text-[10px]">Terbaik</span>
              <span className="font-mono text-title-md text-on-glass-surface tabular-nums">
                {highScore}
              </span>
            </div>
            <div>
              <span className="text-on-glass-surface/70 block text-[10px]">Baris</span>
              <span className="font-mono text-title-md text-on-glass-surface tabular-nums">
                {lines}
              </span>
            </div>
            <div>
              <span className="text-on-glass-surface/70 block text-[10px]">Level</span>
              <span className="font-mono text-title-md text-on-glass-surface tabular-nums">
                {level}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Aktifkan suara' : 'Bisukan suara'}
              className="w-9 h-9 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 flex items-center justify-center transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {muted ? 'volume_off' : 'volume_up'}
              </span>
            </button>
            {(phase === 'PLAYING' || phase === 'PAUSED') && (
              <>
                <button
                  type="button"
                  onClick={() => setPhase((p) => (p === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
                  className="px-3 py-1.5 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 font-body text-label-sm inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {phase === 'PAUSED' ? 'play_arrow' : 'pause'}
                  </span>
                  <span>{phase === 'PAUSED' ? 'Lanjut' : 'Jeda'}</span>
                </button>
                <button
                  type="button"
                  onClick={startNewGame}
                  className="px-3 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold whitespace-nowrap shrink-0"
                >
                  Ulang
                </button>
              </>
            )}
          </div>
        </div>

        {/* Playfield + Hold / Next Rail */}
        <div className="flex flex-col sm:flex-row items-center sm:items-start justify-center gap-3 md:gap-5">
          {/* Hold & Next on top row on small screens, side column on sm+ */}
          <div className="grid grid-cols-2 sm:grid-cols-1 gap-2 w-full sm:w-24 shrink-0">
            <PiecePreview type={holdType} label="Hold (C)" />
            <PiecePreview type={nextQueue[0] || null} label="Berikutnya" />
          </div>

          {/* 10x20 Tetris Board */}
          <div className="relative rounded-xl bg-[#1F0712] p-2 border-2 border-champagne-cream/35 shadow-inner">
            <div
              className="grid gap-[2px]"
              style={{
                gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
              }}
            >
              {renderedGrid.map((row, r) =>
                row.map((cell, c) => {
                  const style = cell ? PIECE_COLORS[cell.type] : null;
                  return (
                    <div
                      key={`${r}-${c}`}
                      className={`w-[22px] h-[22px] sm:w-[23px] sm:h-[23px] md:w-[24px] md:h-[24px] rounded-[3px] ${
                        cell && style
                          ? cell.ghost
                            ? `border border-dashed ${style.border} opacity-35`
                            : `${style.fill} border ${style.border} shadow-sm`
                          : 'bg-on-glass-surface/[0.04]'
                      }`}
                    />
                  );
                })
              )}
            </div>

            {phase !== 'PLAYING' && (
              <div className="absolute inset-0 z-20 rounded-xl bg-glass-surface/92 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-3">
                {phase === 'TITLE_MENU' && (
                  <>
                    <span className="material-symbols-outlined text-[40px] text-champagne-cream" aria-hidden="true">
                      extension
                    </span>
                    <h3 className="font-display italic text-headline-lg text-champagne-cream">
                      Classic Tetris
                    </h3>
                    <p className="font-body text-body-md text-on-glass-surface/90 max-w-[230px]">
                      Susun balok klasik agar membentuk garis horizontal penuh dan raih skor tertinggi.
                    </p>
                    <button
                      type="button"
                      onClick={startNewGame}
                      className="px-6 py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg font-semibold shadow-lg"
                    >
                      Mulai Game
                    </button>
                  </>
                )}

                {phase === 'PAUSED' && (
                  <>
                    <h3 className="font-headline text-headline-lg text-champagne-cream">
                      Permainan Dijeda
                    </h3>
                    <div className="flex flex-col gap-2 w-full max-w-[180px]">
                      <button
                        type="button"
                        onClick={() => setPhase('PLAYING')}
                        className="py-2 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg font-semibold"
                      >
                        Lanjutkan
                      </button>
                      <button
                        type="button"
                        onClick={startNewGame}
                        className="py-2 rounded-full bg-on-glass-surface/15 text-on-glass-surface font-body text-label-lg"
                      >
                        Mulai Ulang
                      </button>
                    </div>
                  </>
                )}

                {phase === 'GAME_OVER' && (
                  <>
                    <span className="material-symbols-outlined text-[40px] text-royal-glow" aria-hidden="true">
                      sports_score
                    </span>
                    <h3 className="font-display italic text-headline-lg text-champagne-cream">
                      Game Over
                    </h3>
                    <p className="font-body text-body-md text-on-glass-surface/90">
                      Skor: <strong className="font-mono text-champagne-cream">{score}</strong> ·{' '}
                      {lines} Baris
                    </p>
                    <button
                      type="button"
                      onClick={startNewGame}
                      className="px-6 py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg font-semibold"
                    >
                      Main Lagi
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Touch & Mobile/Tablet Arcade Controls (>= 44px targets) */}
        <div className="grid grid-cols-5 gap-2 pt-1 max-w-md mx-auto w-full">
          <button
            type="button"
            disabled={phase !== 'PLAYING'}
            onClick={() => moveHorizontal(-1)}
            aria-label="Geser kiri"
            className="min-h-[46px] rounded-xl bg-on-glass-surface/15 hover:bg-on-glass-surface/25 active:scale-95 disabled:opacity-40 flex flex-col items-center justify-center"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              arrow_back
            </span>
            <span className="font-body text-[10px]">Kiri</span>
          </button>

          <button
            type="button"
            disabled={phase !== 'PLAYING'}
            onClick={() => rotateActive(1)}
            aria-label="Putar balok"
            className="min-h-[46px] rounded-xl bg-on-glass-surface/15 hover:bg-on-glass-surface/25 active:scale-95 disabled:opacity-40 flex flex-col items-center justify-center"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              rotate_right
            </span>
            <span className="font-body text-[10px]">Putar</span>
          </button>

          <button
            type="button"
            disabled={phase !== 'PLAYING'}
            onClick={softDrop}
            aria-label="Turun cepat"
            className="min-h-[46px] rounded-xl bg-on-glass-surface/15 hover:bg-on-glass-surface/25 active:scale-95 disabled:opacity-40 flex flex-col items-center justify-center"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              arrow_downward
            </span>
            <span className="font-body text-[10px]">Turun</span>
          </button>

          <button
            type="button"
            disabled={phase !== 'PLAYING'}
            onClick={() => moveHorizontal(1)}
            aria-label="Geser kanan"
            className="min-h-[46px] rounded-xl bg-on-glass-surface/15 hover:bg-on-glass-surface/25 active:scale-95 disabled:opacity-40 flex flex-col items-center justify-center"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              arrow_forward
            </span>
            <span className="font-body text-[10px]">Kanan</span>
          </button>

          <button
            type="button"
            disabled={phase !== 'PLAYING'}
            onClick={hardDrop}
            aria-label="Jatuhkan langsung"
            className="min-h-[46px] rounded-xl bg-champagne-cream text-on-champagne-cream active:scale-95 disabled:opacity-40 flex flex-col items-center justify-center font-semibold"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              vertical_align_bottom
            </span>
            <span className="font-body text-[10px]">Drop</span>
          </button>
        </div>

        <div className="flex justify-center">
          <button
            type="button"
            disabled={phase !== 'PLAYING' || !canHold}
            onClick={handleHold}
            className="px-4 py-1.5 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 disabled:opacity-40 font-body text-label-sm inline-flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px] text-champagne-cream" aria-hidden="true">
              swap_horiz
            </span>
            <span>Simpan Balok (Hold)</span>
          </button>
        </div>
      </div>

      {/* Right Side Guide */}
      <aside className="lg:col-span-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 shadow-sm flex flex-col gap-3">
        <div>
          <p className="font-body text-label-sm text-light-primary">Arcade Klasik</p>
          <h3 className="font-headline text-headline-md text-light-on-surface">
            Kontrol Classic Tetris
          </h3>
        </div>
        <div className="flex flex-col gap-1.5 font-body text-body-md text-light-on-surface-variant">
          <div className="flex items-center justify-between py-1 border-b border-light-outline-variant/30">
            <span>Geser Kiri / Kanan</span>
            <span className="font-mono text-label-sm text-light-on-surface">← / →</span>
          </div>
          <div className="flex items-center justify-between py-1 border-b border-light-outline-variant/30">
            <span>Putar Balok</span>
            <span className="font-mono text-label-sm text-light-on-surface">↑ / Z / X</span>
          </div>
          <div className="flex items-center justify-between py-1 border-b border-light-outline-variant/30">
            <span>Turun Cepat</span>
            <span className="font-mono text-label-sm text-light-on-surface">↓</span>
          </div>
          <div className="flex items-center justify-between py-1 border-b border-light-outline-variant/30">
            <span>Jatuhkan Langsung</span>
            <span className="font-mono text-label-sm text-light-on-surface">Space</span>
          </div>
          <div className="flex items-center justify-between py-1 border-b border-light-outline-variant/30">
            <span>Simpan Balok (Hold)</span>
            <span className="font-mono text-label-sm text-light-on-surface">C / Shift</span>
          </div>
          <div className="flex items-center justify-between py-1">
            <span>Jeda Permainan</span>
            <span className="font-mono text-label-sm text-light-on-surface">P</span>
          </div>
        </div>
        <p className="font-body text-label-sm text-light-on-surface-variant">
          Pada perangkat sentuh, gunakan tombol kontrol arcade di bawah papan permainan.
        </p>
      </aside>
    </div>
  );
}
