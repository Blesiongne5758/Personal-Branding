import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { gameAudio } from './gameAudio';

type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'ROUND_SUMMARY' | 'GAME_OVER';
type DifficultyKey = 'casual' | 'classic';

interface Point {
  r: number;
  c: number;
}

interface TileSymbol {
  id: number;
  icon: string;
  label: string;
  bg: string;
  border: string;
  text: string;
}

const TILE_SYMBOLS: TileSymbol[] = [
  { id: 1, icon: '👑', label: 'Mahkota', bg: 'bg-amber-50', border: 'border-amber-300', text: 'text-amber-900' },
  { id: 2, icon: '💎', label: 'Berlian', bg: 'bg-sky-50', border: 'border-sky-300', text: 'text-sky-900' },
  { id: 3, icon: '🌹', label: 'Mawar', bg: 'bg-rose-50', border: 'border-rose-300', text: 'text-rose-900' },
  { id: 4, icon: '🎀', label: 'Pita', bg: 'bg-pink-50', border: 'border-pink-300', text: 'text-pink-900' },
  { id: 5, icon: '👠', label: 'Heels', bg: 'bg-fuchsia-50', border: 'border-fuchsia-300', text: 'text-fuchsia-900' },
  { id: 6, icon: '👜', label: 'Tas', bg: 'bg-orange-50', border: 'border-orange-300', text: 'text-orange-900' },
  { id: 7, icon: '🧁', label: 'Cupcake', bg: 'bg-yellow-50', border: 'border-yellow-300', text: 'text-yellow-900' },
  { id: 8, icon: '🦋', label: 'Kupu', bg: 'bg-indigo-50', border: 'border-indigo-300', text: 'text-indigo-900' },
  { id: 9, icon: '🍓', label: 'Stroberi', bg: 'bg-red-50', border: 'border-red-300', text: 'text-red-900' },
  { id: 10, icon: '🌸', label: 'Sakura', bg: 'bg-pink-100', border: 'border-pink-400', text: 'text-pink-950' },
  { id: 11, icon: '🍒', label: 'Ceri', bg: 'bg-rose-100', border: 'border-rose-400', text: 'text-rose-950' },
  { id: 12, icon: '🌙', label: 'Bulan', bg: 'bg-violet-50', border: 'border-violet-300', text: 'text-violet-900' },
  { id: 13, icon: '🍀', label: 'Semanggi', bg: 'bg-emerald-50', border: 'border-emerald-300', text: 'text-emerald-900' },
  { id: 14, icon: '👒', label: 'Topi', bg: 'bg-stone-100', border: 'border-stone-300', text: 'text-stone-900' },
  { id: 15, icon: '💄', label: 'Lipstik', bg: 'bg-red-100', border: 'border-red-300', text: 'text-red-950' },
  { id: 16, icon: '🦄', label: 'Pony', bg: 'bg-purple-50', border: 'border-purple-300', text: 'text-purple-900' },
  { id: 17, icon: '🍰', label: 'Cake', bg: 'bg-amber-100', border: 'border-amber-400', text: 'text-amber-950' },
  { id: 18, icon: '✨', label: 'Bintang', bg: 'bg-yellow-100', border: 'border-yellow-400', text: 'text-yellow-950' },
  { id: 19, icon: '🐚', label: 'Mutiara', bg: 'bg-teal-50', border: 'border-teal-300', text: 'text-teal-900' },
  { id: 20, icon: '🎁', label: 'Kado', bg: 'bg-cyan-50', border: 'border-cyan-300', text: 'text-cyan-900' },
];

const DIFFICULTIES: Record<
  DifficultyKey,
  { label: string; rows: number; cols: number; types: number; initialTime: number }
> = {
  casual: { label: 'Santai (6 × 8)', rows: 6, cols: 8, types: 12, initialTime: 180 },
  classic: { label: 'Klasik (8 × 10)', rows: 8, cols: 10, types: 20, initialTime: 240 },
};

const HIGHSCORE_KEY = 'bunawan_onet_highscore_v1';

function getGravityLabel(level: number): string {
  const mode = (level - 1) % 4;
  if (mode === 0) return 'Normal';
  if (mode === 1) return 'Turun';
  if (mode === 2) return 'Geser Kiri';
  return 'Geser Kanan';
}

function createBoard(rows: number, cols: number, numTypes: number): number[][] {
  const total = rows * cols;
  const pairs = total / 2;
  const deck: number[] = [];
  for (let i = 0; i < pairs; i++) {
    const symId = (i % numTypes) + 1;
    deck.push(symId, symId);
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const grid: number[][] = [];
  for (let r = 0; r < rows; r++) {
    grid.push(deck.slice(r * cols, (r + 1) * cols));
  }
  return grid;
}

function isEmptyAt(board: number[][], r: number, c: number): boolean {
  const rows = board.length;
  const cols = board[0]?.length || 0;
  if (r < 0 || r >= rows || c < 0 || c >= cols) return true;
  return board[r][c] === 0;
}

function isClearLine(board: number[][], a: Point, b: Point): boolean {
  if (a.r === b.r) {
    const minC = Math.min(a.c, b.c);
    const maxC = Math.max(a.c, b.c);
    for (let c = minC + 1; c < maxC; c++) {
      if (!isEmptyAt(board, a.r, c)) return false;
    }
    return true;
  }
  if (a.c === b.c) {
    const minR = Math.min(a.r, b.r);
    const maxR = Math.max(a.r, b.r);
    for (let r = minR + 1; r < maxR; r++) {
      if (!isEmptyAt(board, r, a.c)) return false;
    }
    return true;
  }
  return false;
}

// Classic Onet connection check: 0, 1, or 2 bends (max 3 straight segments) through empty/outer-border cells
function findOnetPath(board: number[][], a: Point, b: Point): Point[] | null {
  if (a.r === b.r && a.c === b.c) return null;
  if (board[a.r]?.[a.c] === 0 || board[a.r]?.[a.c] !== board[b.r]?.[b.c]) return null;

  const rows = board.length;
  const cols = board[0]?.length || 0;

  // 0 turns (straight line)
  if ((a.r === b.r || a.c === b.c) && isClearLine(board, a, b)) {
    return [a, b];
  }

  // 1 turn (L-shape)
  const corner1: Point = { r: a.r, c: b.c };
  if (isEmptyAt(board, corner1.r, corner1.c) && isClearLine(board, a, corner1) && isClearLine(board, corner1, b)) {
    return [a, corner1, b];
  }
  const corner2: Point = { r: b.r, c: a.c };
  if (isEmptyAt(board, corner2.r, corner2.c) && isClearLine(board, a, corner2) && isClearLine(board, corner2, b)) {
    return [a, corner2, b];
  }

  // 2 turns (Z or U shape, searching padded boundary -1 .. rows/cols)
  for (let r = -1; r <= rows; r++) {
    if (r === a.r || r === b.r) continue;
    const p1: Point = { r, c: a.c };
    const p2: Point = { r, c: b.c };
    if (
      isEmptyAt(board, p1.r, p1.c) &&
      isEmptyAt(board, p2.r, p2.c) &&
      isClearLine(board, a, p1) &&
      isClearLine(board, p1, p2) &&
      isClearLine(board, p2, b)
    ) {
      return [a, p1, p2, b];
    }
  }

  for (let c = -1; c <= cols; c++) {
    if (c === a.c || c === b.c) continue;
    const p1: Point = { r: a.r, c };
    const p2: Point = { r: b.r, c };
    if (
      isEmptyAt(board, p1.r, p1.c) &&
      isEmptyAt(board, p2.r, p2.c) &&
      isClearLine(board, a, p1) &&
      isClearLine(board, p1, p2) &&
      isClearLine(board, p2, b)
    ) {
      return [a, p1, p2, b];
    }
  }

  return null;
}

function findAnyValidPair(board: number[][]): { a: Point; b: Point; path: Point[] } | null {
  const rows = board.length;
  const cols = board[0]?.length || 0;
  const positions = new Map<number, Point[]>();

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const val = board[r][c];
      if (val > 0) {
        const list = positions.get(val) || [];
        list.push({ r, c });
        positions.set(val, list);
      }
    }
  }

  for (const pts of positions.values()) {
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const path = findOnetPath(board, pts[i], pts[j]);
        if (path) {
          return { a: pts[i], b: pts[j], path };
        }
      }
    }
  }
  return null;
}

function shuffleRemainingTiles(board: number[][]): number[][] {
  const rows = board.length;
  const cols = board[0]?.length || 0;
  const activeVals: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (board[r][c] > 0) activeVals.push(board[r][c]);
    }
  }
  if (activeVals.length <= 2) return board.map((row) => [...row]);

  for (let attempt = 0; attempt < 15; attempt++) {
    for (let i = activeVals.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [activeVals[i], activeVals[j]] = [activeVals[j], activeVals[i]];
    }
    const next = board.map((row) => [...row]);
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (next[r][c] > 0) {
          next[r][c] = activeVals[idx++];
        }
      }
    }
    if (findAnyValidPair(next)) return next;
  }

  return board.map((row) => [...row]);
}

function applyLevelGravity(board: number[][], level: number): number[][] {
  const mode = (level - 1) % 4;
  if (mode === 0) return board;
  const rows = board.length;
  const cols = board[0]?.length || 0;
  const next = Array.from({ length: rows }, () => Array(cols).fill(0));

  if (mode === 1) {
    // Drop down within columns
    for (let c = 0; c < cols; c++) {
      let writeR = rows - 1;
      for (let r = rows - 1; r >= 0; r--) {
        if (board[r][c] > 0) {
          next[writeR--][c] = board[r][c];
        }
      }
    }
  } else if (mode === 2) {
    // Slide left within rows
    for (let r = 0; r < rows; r++) {
      let writeC = 0;
      for (let c = 0; c < cols; c++) {
        if (board[r][c] > 0) {
          next[r][writeC++] = board[r][c];
        }
      }
    }
  } else {
    // Slide right within rows
    for (let r = 0; r < rows; r++) {
      let writeC = cols - 1;
      for (let c = cols - 1; c >= 0; c--) {
        if (board[r][c] > 0) {
          next[r][writeC--] = board[r][c];
        }
      }
    }
  }
  return next;
}

export function OnetGame({
  onHighScoreChange,
}: {
  onHighScoreChange?: (score: number) => void;
}) {
  const [difficulty, setDifficulty] = useState<DifficultyKey>('casual');
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(HIGHSCORE_KEY);
      return saved ? Number(saved) || 0 : 0;
    } catch {
      return 0;
    }
  });
  const [combo, setCombo] = useState(0);
  const [hintsLeft, setHintsLeft] = useState(3);
  const [shufflesLeft, setShufflesLeft] = useState(3);
  const [muted, setMuted] = useState(false);

  const cfg = DIFFICULTIES[difficulty];
  const [board, setBoard] = useState<number[][]>(() =>
    createBoard(cfg.rows, cfg.cols, cfg.types)
  );
  const [timeLeft, setTimeLeft] = useState(cfg.initialTime);
  const [selected, setSelected] = useState<Point | null>(null);
  const [hintPair, setHintPair] = useState<{ a: Point; b: Point } | null>(null);
  const [activePath, setActivePath] = useState<Point[] | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const pathTimerRef = useRef<number | null>(null);
  const boardRef = useRef(board);
  const timeLeftRef = useRef(timeLeft);
  const mutedRef = useRef(muted);
  boardRef.current = board;
  timeLeftRef.current = timeLeft;
  mutedRef.current = muted;

  const remainingTiles = useMemo(
    () => board.reduce((acc, row) => acc + row.filter((v) => v > 0).length, 0),
    [board]
  );

  const saveHighScore = useCallback(
    (nextScore: number) => {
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

  const startNewGame = useCallback(
    (diff: DifficultyKey = difficulty) => {
      if (pathTimerRef.current) {
        window.clearTimeout(pathTimerRef.current);
        pathTimerRef.current = null;
      }
      const nextCfg = DIFFICULTIES[diff];
      let fresh = createBoard(nextCfg.rows, nextCfg.cols, nextCfg.types);
      if (!findAnyValidPair(fresh)) fresh = shuffleRemainingTiles(fresh);
      boardRef.current = fresh;
      timeLeftRef.current = nextCfg.initialTime;
      setDifficulty(diff);
      setBoard(fresh);
      setLevel(1);
      setScore(0);
      setCombo(0);
      setHintsLeft(3);
      setShufflesLeft(3);
      setTimeLeft(nextCfg.initialTime);
      setSelected(null);
      setHintPair(null);
      setActivePath(null);
      setStatusNotice(null);
      setPhase('PLAYING');
    },
    [difficulty]
  );

  const startNextLevel = useCallback(() => {
    if (pathTimerRef.current) {
      window.clearTimeout(pathTimerRef.current);
      pathTimerRef.current = null;
    }
    const nextLevel = level + 1;
    let fresh = createBoard(cfg.rows, cfg.cols, cfg.types);
    if (!findAnyValidPair(fresh)) fresh = shuffleRemainingTiles(fresh);
    const nextTime = Math.max(110, cfg.initialTime - (nextLevel - 1) * 15);
    boardRef.current = fresh;
    timeLeftRef.current = nextTime;
    setLevel(nextLevel);
    setBoard(fresh);
    setTimeLeft(nextTime);
    setHintsLeft((h) => Math.min(5, h + 1));
    setShufflesLeft((s) => Math.min(5, s + 1));
    setSelected(null);
    setHintPair(null);
    setActivePath(null);
    setStatusNotice(`Level ${nextLevel} · Gravitasi: ${getGravityLabel(nextLevel)}`);
    setPhase('PLAYING');
  }, [cfg.cols, cfg.initialTime, cfg.rows, cfg.types, level]);

  // Countdown Timer (clean outside state updater)
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const id = window.setInterval(() => {
      const current = timeLeftRef.current;
      if (current <= 1) {
        timeLeftRef.current = 0;
        setTimeLeft(0);
        gameAudio.gameOver(mutedRef.current);
        setPhase('GAME_OVER');
      } else {
        const next = current - 1;
        timeLeftRef.current = next;
        setTimeLeft(next);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    return () => {
      if (pathTimerRef.current) window.clearTimeout(pathTimerRef.current);
    };
  }, []);

  const handleTileClick = (r: number, c: number) => {
    if (phase !== 'PLAYING' || activePath) return;
    const val = board[r]?.[c];
    if (!val) return;

    setHintPair(null);
    setStatusNotice(null);

    if (!selected) {
      gameAudio.select(muted);
      setSelected({ r, c });
      return;
    }

    if (selected.r === r && selected.c === c) {
      setSelected(null);
      return;
    }

    const path = findOnetPath(board, selected, { r, c });
    if (path) {
      const nextCombo = combo + 1;
      const gained = 20 + Math.min(40, (nextCombo - 1) * 5);
      const nextScore = score + gained;
      gameAudio.match(muted, nextCombo);

      setCombo(nextCombo);
      setScore(nextScore);
      saveHighScore(nextScore);
      const nextTime = Math.min(cfg.initialTime, timeLeftRef.current + 3);
      timeLeftRef.current = nextTime;
      setTimeLeft(nextTime);
      setActivePath(path);

      const first = selected;
      setSelected(null);

      pathTimerRef.current = window.setTimeout(() => {
        pathTimerRef.current = null;
        const currentBoard = boardRef.current;
        const cleared = currentBoard.map((row) => [...row]);
        cleared[first.r][first.c] = 0;
        cleared[r][c] = 0;
        const shifted = applyLevelGravity(cleared, level);
        const leftCount = shifted.reduce(
          (sum, row) => sum + row.filter((v) => v > 0).length,
          0
        );

        if (leftCount === 0) {
          const timeBonus = timeLeftRef.current * 3;
          const total = nextScore + timeBonus;
          boardRef.current = shifted;
          setBoard(shifted);
          setScore(total);
          saveHighScore(total);
          gameAudio.win(mutedRef.current);
          setPhase('ROUND_SUMMARY');
          setActivePath(null);
          return;
        }

        if (!findAnyValidPair(shifted)) {
          const reshuffled = shuffleRemainingTiles(shifted);
          boardRef.current = reshuffled;
          setBoard(reshuffled);
          setStatusNotice('Tidak ada pasangan tersisa — papan diacak otomatis.');
        } else {
          boardRef.current = shifted;
          setBoard(shifted);
        }

        setActivePath(null);
      }, 210);
    } else {
      gameAudio.mismatch(muted);
      setCombo(0);
      setSelected({ r, c });
    }
  };

  const handleHint = () => {
    if (phase !== 'PLAYING' || hintsLeft <= 0) return;
    const found = findAnyValidPair(board);
    if (!found) {
      setBoard((prev) => shuffleRemainingTiles(prev));
      setStatusNotice('Papan diacak ulang.');
      return;
    }
    gameAudio.select(muted);
    setHintsLeft((h) => h - 1);
    setHintPair({ a: found.a, b: found.b });
    setSelected(null);
  };

  const handleShuffle = () => {
    if (phase !== 'PLAYING' || shufflesLeft <= 0) return;
    gameAudio.rotate(muted);
    setShufflesLeft((s) => s - 1);
    setBoard((prev) => shuffleRemainingTiles(prev));
    setSelected(null);
    setHintPair(null);
    setStatusNotice('Posisi kartu diacak ulang.');
  };

  const formatSec = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const timePct = Math.max(0, Math.min(100, Math.round((timeLeft / cfg.initialTime) * 100)));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Main Onet Arena */}
      <div className="lg:col-span-8 rounded-xl bg-glass-surface text-on-glass-surface p-3 md:p-4 shadow-lg border border-champagne-cream/25 flex flex-col gap-3">
        {/* Top Game HUD */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-on-glass-surface/15">
          <div className="flex items-center gap-3 md:gap-4 font-body text-label-sm">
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
              <span className="text-on-glass-surface/70 block text-[10px]">Level</span>
              <span className="font-mono text-title-md text-on-glass-surface tabular-nums">
                {level} · {getGravityLabel(level)}
              </span>
            </div>
            <div>
              <span className="text-on-glass-surface/70 block text-[10px]">Sisa Pasang</span>
              <span className="font-mono text-title-md text-on-glass-surface tabular-nums">
                {remainingTiles / 2}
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
            {phase === 'PLAYING' || phase === 'PAUSED' ? (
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
                  onClick={() => startNewGame(difficulty)}
                  className="px-3 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold whitespace-nowrap shrink-0"
                >
                  Ulang
                </button>
              </>
            ) : null}
          </div>
        </div>

        {/* Time Progress Bar */}
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-label-sm text-champagne-cream tabular-nums shrink-0">
            {formatSec(timeLeft)}
          </span>
          <div className="flex-1 h-2 rounded-full bg-on-glass-surface/15 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                timePct <= 20 ? 'bg-light-error' : 'bg-champagne-cream'
              }`}
              style={{ width: `${timePct}%` }}
            />
          </div>
          {combo > 1 && (
            <span className="font-mono text-label-sm text-royal-glow tabular-nums shrink-0">
              Combo ×{combo}
            </span>
          )}
        </div>

        {statusNotice && (
          <p className="font-body text-label-sm text-champagne-cream px-2 py-1 rounded-md bg-on-glass-surface/10">
            {statusNotice}
          </p>
        )}

        {/* Board Viewport + Overlays */}
        <div className="relative rounded-xl bg-[#2B0A1A] p-2 sm:p-3 border border-on-glass-surface/15">
          <div
            className="relative grid gap-1 sm:gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${cfg.cols}, minmax(0, 1fr))`,
            }}
          >
            {board.map((row, r) =>
              row.map((val, c) => {
                const sym = TILE_SYMBOLS[val - 1];
                const isSelected = selected?.r === r && selected?.c === c;
                const isHint =
                  (hintPair?.a.r === r && hintPair?.a.c === c) ||
                  (hintPair?.b.r === r && hintPair?.b.c === c);

                if (val === 0 || !sym) {
                  return <div key={`${r}-${c}`} className="aspect-square rounded-md" />;
                }

                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    onClick={() => handleTileClick(r, c)}
                    aria-label={sym.label}
                    className={`aspect-square rounded-md border flex items-center justify-center transition-transform duration-150 select-none ${
                      sym.bg
                    } ${sym.border} ${
                      isSelected
                        ? 'ring-2 ring-champagne-cream scale-105 shadow-lg z-10'
                        : isHint
                          ? 'ring-2 ring-emerald-400 animate-pulse z-10'
                          : 'hover:scale-[1.04] active:scale-95 shadow-sm'
                    }`}
                  >
                    <span className="text-lg sm:text-xl md:text-2xl leading-none" aria-hidden="true">
                      {sym.icon}
                    </span>
                  </button>
                );
              })
            )}

            {/* SVG Line Overlay showing Onet 0/1/2-bend match path */}
            {activePath && activePath.length >= 2 && (
              <svg
                viewBox={`0 0 ${cfg.cols} ${cfg.rows}`}
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible"
              >
                <polyline
                  fill="none"
                  stroke="#F5DFBB"
                  strokeWidth="0.16"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={activePath
                    .map((p) => `${p.c + 0.5},${p.r + 0.5}`)
                    .join(' ')}
                />
              </svg>
            )}
          </div>

          {/* State Machine Overlays */}
          {phase !== 'PLAYING' && (
            <div className="absolute inset-0 z-30 rounded-xl bg-glass-surface/92 backdrop-blur-sm flex flex-col items-center justify-center p-5 text-center gap-3">
              {phase === 'TITLE_MENU' && (
                <>
                  <span className="material-symbols-outlined text-[40px] text-champagne-cream" aria-hidden="true">
                    grid_view
                  </span>
                  <h3 className="font-display italic text-headline-lg text-champagne-cream">
                    Classic Onet Connect
                  </h3>
                  <p className="font-body text-body-md text-on-glass-surface/90 max-w-md">
                    Hubungkan 2 ikon identik dengan jalur maksimal 3 garis lurus (2 belokan) sebelum waktu habis.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                    {(['casual', 'classic'] as DifficultyKey[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setDifficulty(k)}
                        className={`px-3.5 py-1.5 rounded-full font-body text-label-lg border transition-colors whitespace-nowrap shrink-0 ${
                          difficulty === k
                            ? 'bg-champagne-cream text-on-champagne-cream border-champagne-cream font-semibold'
                            : 'bg-on-glass-surface/10 text-on-glass-surface border-on-glass-surface/30'
                        }`}
                      >
                        {DIFFICULTIES[k].label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => startNewGame(difficulty)}
                    className="mt-1 px-6 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-title-md shadow-lg hover:bg-light-primary-container transition-colors whitespace-nowrap shrink-0"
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
                  <p className="font-body text-body-md text-on-glass-surface/85">
                    Ambil jeda sejenak atau lanjutkan mencocokkan pasangan kartu.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPhase('PLAYING')}
                      className="px-5 py-2 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg font-semibold"
                    >
                      Lanjutkan
                    </button>
                    <button
                      type="button"
                      onClick={() => startNewGame(difficulty)}
                      className="px-4 py-2 rounded-full bg-on-glass-surface/15 text-on-glass-surface font-body text-label-lg"
                    >
                      Mulai Ulang
                    </button>
                  </div>
                </>
              )}

              {phase === 'ROUND_SUMMARY' && (
                <>
                  <span className="material-symbols-outlined text-[40px] text-champagne-cream" aria-hidden="true">
                    emoji_events
                  </span>
                  <h3 className="font-display italic text-headline-lg text-champagne-cream">
                    Level {level} Selesai!
                  </h3>
                  <p className="font-body text-body-md text-on-glass-surface/90">
                    Total Skor: <strong className="font-mono text-champagne-cream">{score}</strong>
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={startNextLevel}
                      className="px-5 py-2 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg font-semibold"
                    >
                      Lanjut Level {level + 1}
                    </button>
                    <button
                      type="button"
                      onClick={() => startNewGame(difficulty)}
                      className="px-4 py-2 rounded-full bg-on-glass-surface/15 text-on-glass-surface font-body text-label-lg"
                    >
                      Main Lagi
                    </button>
                  </div>
                </>
              )}

              {phase === 'GAME_OVER' && (
                <>
                  <span className="material-symbols-outlined text-[40px] text-royal-glow" aria-hidden="true">
                    timer_off
                  </span>
                  <h3 className="font-display italic text-headline-lg text-champagne-cream">
                    Waktu Habis
                  </h3>
                  <p className="font-body text-body-md text-on-glass-surface/90">
                    Skor Akhir: <strong className="font-mono text-champagne-cream">{score}</strong> · Level {level}
                  </p>
                  <button
                    type="button"
                    onClick={() => startNewGame(difficulty)}
                    className="px-6 py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg font-semibold"
                  >
                    Main Lagi
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Action Bar: Hint & Shuffle */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={phase !== 'PLAYING' || hintsLeft <= 0}
              onClick={handleHint}
              className="px-3.5 py-2 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 disabled:opacity-40 font-body text-label-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[17px] text-champagne-cream" aria-hidden="true">
                lightbulb
              </span>
              <span>Hint ({hintsLeft})</span>
            </button>
            <button
              type="button"
              disabled={phase !== 'PLAYING' || shufflesLeft <= 0}
              onClick={handleShuffle}
              className="px-3.5 py-2 rounded-full bg-on-glass-surface/15 hover:bg-on-glass-surface/25 disabled:opacity-40 font-body text-label-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[17px] text-champagne-cream" aria-hidden="true">
                shuffle
              </span>
              <span>Acak ({shufflesLeft})</span>
            </button>
          </div>
          <span className="font-body text-label-sm text-on-glass-surface/75 hidden sm:inline">
            +3 dtk setiap pasangan cocok
          </span>
        </div>
      </div>

      {/* Right Side Guide & Mode Selector */}
      <aside className="lg:col-span-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 shadow-sm flex flex-col gap-3">
        <div>
          <p className="font-body text-label-sm text-light-primary">Arcade Klasik</p>
          <h3 className="font-headline text-headline-md text-light-on-surface">
            Panduan Classic Onet
          </h3>
        </div>
        <div className="flex flex-col gap-2 font-body text-body-md text-light-on-surface-variant">
          <p>1. Ketuk 2 ubin bergambar sama yang terhubung lurus atau berbelok maksimal 2 kali.</p>
          <p>2. Setiap pasangan cocok menambah skor combo serta ekstra +3 detik waktu bermain.</p>
          <p>3. Mulai Level 2, papan menerapkan pergeseran gravitasi (Turun, Kiri, Kanan) agar lebih menantang.</p>
        </div>

        <div className="pt-2 border-t border-light-outline-variant/40 flex flex-col gap-2">
          <span className="font-body text-label-sm text-light-on-surface-variant">
            Ukuran Papan
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(['casual', 'classic'] as DifficultyKey[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => startNewGame(k)}
                className={`py-2 px-3 rounded-lg font-body text-label-sm border transition-colors ${
                  difficulty === k
                    ? 'bg-light-primary text-light-on-primary border-light-primary'
                    : 'bg-light-surface-container-high text-light-on-surface border-light-outline-variant/60'
                }`}
              >
                {DIFFICULTIES[k].label}
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
