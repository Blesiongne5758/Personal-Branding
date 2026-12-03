import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { gameAudio } from './gameAudio';

type Disc = 0 | 1 | 2; // 0 = empty, 1 = Black (Player 1), 2 = Champagne/White (Bot or Player 2)
type GameMode = 'bot-santai' | 'bot-master' | 'pvp';

interface OthelloStats {
  wins: number;
  losses: number;
  draws: number;
  bestMargin: number;
}

interface MoveOption {
  r: number;
  c: number;
  flips: Array<[number, number]>;
}

const STATS_KEY = 'bunawan_othello_stats_v1';
const BOARD_SIZE = 8;
const DIRS: Array<[number, number]> = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

// Classic Reversi/Othello positional evaluation matrix
const POS_WEIGHTS = [
  [120, -25, 20, 5, 5, 20, -25, 120],
  [-25, -45, -5, -5, -5, -5, -45, -25],
  [20, -5, 15, 3, 3, 15, -5, 20],
  [5, -5, 3, 3, 3, 3, -5, 5],
  [5, -5, 3, 3, 3, 3, -5, 5],
  [20, -5, 15, 3, 3, 15, -5, 20],
  [-25, -45, -5, -5, -5, -5, -45, -25],
  [120, -25, 20, 5, 5, 20, -25, 120],
];

function createInitialBoard(): Disc[][] {
  const b: Disc[][] = Array.from({ length: BOARD_SIZE }, () =>
    Array<Disc>(BOARD_SIZE).fill(0)
  );
  b[3][3] = 2;
  b[3][4] = 1;
  b[4][3] = 1;
  b[4][4] = 2;
  return b;
}

function cloneBoard(board: Disc[][]): Disc[][] {
  return board.map((row) => [...row]);
}

function getFlipsForMove(board: Disc[][], r: number, c: number, player: 1 | 2): Array<[number, number]> {
  if (board[r][c] !== 0) return [];
  const opp: 1 | 2 = player === 1 ? 2 : 1;
  const totalFlips: Array<[number, number]> = [];

  for (const [dr, dc] of DIRS) {
    let nr = r + dr;
    let nc = c + dc;
    const line: Array<[number, number]> = [];

    while (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc] === opp) {
      line.push([nr, nc]);
      nr += dr;
      nc += dc;
    }

    if (
      line.length > 0 &&
      nr >= 0 &&
      nr < BOARD_SIZE &&
      nc >= 0 &&
      nc < BOARD_SIZE &&
      board[nr][nc] === player
    ) {
      totalFlips.push(...line);
    }
  }

  return totalFlips;
}

function getLegalMoves(board: Disc[][], player: 1 | 2): MoveOption[] {
  const moves: MoveOption[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] === 0) {
        const flips = getFlipsForMove(board, r, c, player);
        if (flips.length > 0) {
          moves.push({ r, c, flips });
        }
      }
    }
  }
  return moves;
}

function applyMoveToBoard(board: Disc[][], move: MoveOption, player: 1 | 2): Disc[][] {
  const next = cloneBoard(board);
  next[move.r][move.c] = player;
  for (const [fr, fc] of move.flips) {
    next[fr][fc] = player;
  }
  return next;
}

function evaluateBoardForBot(board: Disc[][], botPlayer: 1 | 2): number {
  const human: 1 | 2 = botPlayer === 1 ? 2 : 1;
  let score = 0;
  let empty = 0;

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = board[r][c];
      if (cell === botPlayer) score += POS_WEIGHTS[r][c];
      else if (cell === human) score -= POS_WEIGHTS[r][c];
      else empty++;
    }
  }

  // Endgame disc count matters heavily when fewer than 14 squares remain
  if (empty <= 14) {
    let diff = 0;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (board[r][c] === botPlayer) diff += 6;
        else if (board[r][c] === human) diff -= 6;
      }
    }
    score += diff;
  }

  // Mobility factor
  const botMob = getLegalMoves(board, botPlayer).length;
  const humMob = getLegalMoves(board, human).length;
  score += (botMob - humMob) * 5;

  return score;
}

function pickBotMove(board: Disc[][], mode: GameMode): MoveOption | null {
  const moves = getLegalMoves(board, 2);
  if (moves.length === 0) return null;

  if (mode === 'bot-santai') {
    // Santai: favors good flip count + avoids giving free corners most of the time
    const scored = moves.map((m) => ({
      move: m,
      score: POS_WEIGHTS[m.r][m.c] * 0.5 + m.flips.length * 4 + Math.random() * 14,
    }));
    scored.sort((a, b) => b.score - a.score);
    return scored[0].move;
  }

  // Master: 2-ply minimax with positional + mobility heuristic
  let bestMove = moves[0];
  let bestScore = -Infinity;

  for (const m of moves) {
    const afterBot = applyMoveToBoard(board, m, 2);
    const humanMoves = getLegalMoves(afterBot, 1);

    let replyWorst = Infinity;
    if (humanMoves.length === 0) {
      replyWorst = evaluateBoardForBot(afterBot, 2) + 25;
    } else {
      for (const hm of humanMoves) {
        const afterHum = applyMoveToBoard(afterBot, hm, 1);
        const val = evaluateBoardForBot(afterHum, 2);
        if (val < replyWorst) replyWorst = val;
      }
    }

    if (replyWorst > bestScore) {
      bestScore = replyWorst;
      bestMove = m;
    }
  }

  return bestMove;
}

export function OthelloGame() {
  const [mode, setMode] = useState<GameMode>('bot-santai');
  const [board, setBoard] = useState<Disc[][]>(() => createInitialBoard());
  const [turn, setTurn] = useState<1 | 2>(1);
  const [history, setHistory] = useState<Array<{ board: Disc[][]; turn: 1 | 2 }>>([]);
  const [lastMove, setLastMove] = useState<[number, number] | null>(null);
  const [flippedCells, setFlippedCells] = useState<Set<string>>(new Set());
  const [passNotice, setPassNotice] = useState<string | null>(null);
  const [gameOver, setGameOver] = useState(false);
  const [muted, setMuted] = useState(false);
  const [stats, setStats] = useState<OthelloStats>(() => {
    try {
      const raw = localStorage.getItem(STATS_KEY);
      if (raw) return JSON.parse(raw) as OthelloStats;
    } catch {
      // ignore
    }
    return { wins: 0, losses: 0, draws: 0, bestMargin: 0 };
  });

  const recordedEndRef = useRef(false);

  const counts = useMemo(() => {
    let black = 0;
    let white = 0;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (board[r][c] === 1) black++;
        else if (board[r][c] === 2) white++;
      }
    }
    return { black, white };
  }, [board]);

  const legalMoves = useMemo(
    () => (gameOver ? [] : getLegalMoves(board, turn)),
    [board, turn, gameOver]
  );

  const legalMap = useMemo(() => {
    const map = new Map<string, MoveOption>();
    legalMoves.forEach((m) => map.set(`${m.r}-${m.c}`, m));
    return map;
  }, [legalMoves]);

  const resetGame = useCallback((nextMode: GameMode = mode) => {
    setMode(nextMode);
    setBoard(createInitialBoard());
    setTurn(1);
    setHistory([]);
    setLastMove(null);
    setFlippedCells(new Set());
    setPassNotice(null);
    setGameOver(false);
    recordedEndRef.current = false;
  }, [mode]);

  const commitMove = useCallback(
    (move: MoveOption, actor: 1 | 2, snapshotHistory: boolean) => {
      if (snapshotHistory) {
        setHistory((prev) => [...prev, { board: cloneBoard(board), turn: actor }]);
      }

      const nextBoard = applyMoveToBoard(board, move, actor);
      setBoard(nextBoard);
      setLastMove([move.r, move.c]);
      setFlippedCells(new Set(move.flips.map(([fr, fc]) => `${fr}-${fc}`)));
      gameAudio.flip(muted);

      const opp: 1 | 2 = actor === 1 ? 2 : 1;
      const oppMoves = getLegalMoves(nextBoard, opp);
      if (oppMoves.length > 0) {
        setTurn(opp);
        setPassNotice(null);
        return;
      }

      const selfMoves = getLegalMoves(nextBoard, actor);
      if (selfMoves.length > 0) {
        setTurn(actor);
        const oppLabel =
          opp === 1 ? 'Hitam' : mode === 'pvp' ? 'Champagne (P2)' : 'Bot Champagne';
        setPassNotice(`${oppLabel} tidak memiliki langkah sah — giliran dilewati!`);
        return;
      }

      setGameOver(true);
      setPassNotice(null);
    },
    [board, mode, muted]
  );

  // Record end-of-game stats once
  useEffect(() => {
    if (!gameOver || recordedEndRef.current) return;
    recordedEndRef.current = true;

    const margin = counts.black - counts.white;
    if (margin > 0) gameAudio.win(muted);
    else if (margin < 0 && mode !== 'pvp') gameAudio.gameOver(muted);

    if (mode !== 'pvp') {
      setStats((prev) => {
        const next: OthelloStats = {
          wins: prev.wins + (margin > 0 ? 1 : 0),
          losses: prev.losses + (margin < 0 ? 1 : 0),
          draws: prev.draws + (margin === 0 ? 1 : 0),
          bestMargin: margin > prev.bestMargin ? margin : prev.bestMargin,
        };
        try {
          localStorage.setItem(STATS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
  }, [gameOver, counts.black, counts.white, mode, muted]);

  // Bot turn trigger
  useEffect(() => {
    if (gameOver || mode === 'pvp' || turn !== 2) return;
    const timer = window.setTimeout(() => {
      const botMove = pickBotMove(board, mode);
      if (botMove) {
        commitMove(botMove, 2, false);
      }
    }, 480);
    return () => window.clearTimeout(timer);
  }, [turn, mode, gameOver, board, commitMove]);

  const handleCellClick = (r: number, c: number) => {
    if (gameOver) return;
    if (mode !== 'pvp' && turn === 2) return;
    const option = legalMap.get(`${r}-${c}`);
    if (!option) return;
    commitMove(option, turn, true);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setBoard(last.board);
    setTurn(last.turn);
    setLastMove(null);
    setFlippedCells(new Set());
    setPassNotice(null);
    setGameOver(false);
    recordedEndRef.current = false;
    gameAudio.move(muted);
  };

  const winnerText = useMemo(() => {
    if (!gameOver) return '';
    if (counts.black > counts.white) {
      return mode === 'pvp' ? 'Pemain Hitam Menang!' : 'Kamu Menang!';
    }
    if (counts.white > counts.black) {
      return mode === 'pvp' ? 'Pemain Champagne Menang!' : 'Bot Champagne Menang!';
    }
    return 'Pertandingan Seri!';
  }, [gameOver, counts.black, counts.white, mode]);

  return (
    <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-3.5 sm:p-5 shadow-sm flex flex-col gap-4">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="font-body text-label-sm text-light-primary">
            Strategi Klasik 8×8 · Reversi
          </p>
          <h3 className="font-headline text-headline-md text-light-on-surface">
            Atelier Othello
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-0.5 rounded-full bg-light-surface-container-high">
            <button
              type="button"
              onClick={() => resetGame('bot-santai')}
              className={`px-3 py-1 rounded-full font-body text-label-sm transition-colors ${
                mode === 'bot-santai'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant'
              }`}
            >
              Bot Santai
            </button>
            <button
              type="button"
              onClick={() => resetGame('bot-master')}
              className={`px-3 py-1 rounded-full font-body text-label-sm transition-colors ${
                mode === 'bot-master'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant'
              }`}
            >
              Bot Master
            </button>
            <button
              type="button"
              onClick={() => resetGame('pvp')}
              className={`px-3 py-1 rounded-full font-body text-label-sm transition-colors ${
                mode === 'pvp'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant'
              }`}
            >
              2 Pemain
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Nyalakan Suara' : 'Bisukan Suara'}
            className="w-8 h-8 rounded-full bg-light-surface-container-high text-light-on-surface flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              {muted ? 'volume_off' : 'volume_up'}
            </span>
          </button>
        </div>
      </div>

      {/* Score & Turn Status */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-stretch">
        <div
          className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between transition-all ${
            !gameOver && turn === 1
              ? 'bg-stone-900 text-white border-amber-400 ring-2 ring-amber-300/60'
              : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant/60'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-stone-950 border-2 border-stone-500 shadow-inner shrink-0" />
            <div>
              <p className="font-body text-[11px] opacity-80">
                {mode === 'pvp' ? 'Pemain 1' : 'Kamu (Hitam)'}
              </p>
              <p className="font-body text-label-sm font-semibold">
                {!gameOver && turn === 1 ? 'Giliran Jalan' : 'Menunggu'}
              </p>
            </div>
          </div>
          <span className="font-headline text-headline-md tabular-nums">{counts.black}</span>
        </div>

        <div className="rounded-xl px-3.5 py-2.5 bg-light-surface-container-low border border-light-outline-variant/60 flex flex-col items-center justify-center text-center">
          <p className="font-body text-[11px] text-light-on-surface-variant">
            {gameOver ? 'Hasil Akhir' : 'Rekor Vs Bot'}
          </p>
          <p className="font-body text-label-lg font-semibold text-light-on-surface">
            {gameOver ? winnerText : `${stats.wins}M · ${stats.draws}S · ${stats.losses}K`}
          </p>
        </div>

        <div
          className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between transition-all ${
            !gameOver && turn === 2
              ? 'bg-amber-50 text-stone-900 border-light-primary ring-2 ring-light-primary/40'
              : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant/60'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-amber-100 border-2 border-amber-400 shadow-inner shrink-0" />
            <div>
              <p className="font-body text-[11px] opacity-80">
                {mode === 'pvp' ? 'Pemain 2' : mode === 'bot-master' ? 'Bot Master' : 'Bot Santai'}
              </p>
              <p className="font-body text-label-sm font-semibold">
                {!gameOver && turn === 2
                  ? mode === 'pvp'
                    ? 'Giliran Jalan'
                    : 'Sedang berpikir...'
                  : 'Menunggu'}
              </p>
            </div>
          </div>
          <span className="font-headline text-headline-md tabular-nums">{counts.white}</span>
        </div>
      </div>

      {passNotice && (
        <div className="rounded-lg bg-champagne-cream/40 border border-light-primary/30 px-3 py-1.5 font-body text-label-sm text-light-on-surface text-center">
          {passNotice}
        </div>
      )}

      {/* 8x8 Board */}
      <div className="flex flex-col items-center gap-3">
        <div className="w-full max-w-[440px] aspect-square rounded-xl bg-[#0e4b35] p-2 sm:p-2.5 border-4 border-[#093223] shadow-lg grid grid-cols-8 grid-rows-8 gap-1">
          {board.map((row, r) =>
            row.map((cell, c) => {
              const option = legalMap.get(`${r}-${c}`);
              const isHumanTurn = mode === 'pvp' || turn === 1;
              const isPlayable = Boolean(option) && isHumanTurn && !gameOver;
              const isLast = lastMove?.[0] === r && lastMove?.[1] === c;
              const justFlipped = flippedCells.has(`${r}-${c}`);

              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => handleCellClick(r, c)}
                  disabled={!isPlayable && cell === 0}
                  aria-label={`Baris ${r + 1} Kolom ${c + 1}${isPlayable ? ' (langkah sah)' : ''}`}
                  className={`relative rounded-[4px] flex items-center justify-center transition-colors ${
                    isPlayable
                      ? 'bg-[#176b4c] hover:bg-[#1e815c] cursor-pointer'
                      : 'bg-[#135c41]'
                  } ${isLast ? 'ring-2 ring-amber-300' : ''}`}
                >
                  {cell !== 0 ? (
                    <span
                      className={`w-[78%] h-[78%] rounded-full shadow-md transition-transform duration-300 ${
                        justFlipped ? 'scale-105' : 'scale-100'
                      } ${
                        cell === 1
                          ? 'bg-gradient-to-br from-stone-700 via-stone-900 to-black border border-stone-600'
                          : 'bg-gradient-to-br from-white via-[#f7ead7] to-[#dfcaa7] border border-amber-300'
                      }`}
                    />
                  ) : isPlayable && option ? (
                    <span className="w-[34%] h-[34%] rounded-full bg-amber-300/70 flex items-center justify-center text-[9px] font-bold text-emerald-950">
                      {option.flips.length}
                    </span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        {/* Bottom Action Bar */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0 || (mode !== 'pvp' && turn === 2)}
            className="px-4 py-1.5 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-label-sm inline-flex items-center gap-1 disabled:opacity-45"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              undo
            </span>
            <span>Undo Langkah</span>
          </button>
          <button
            type="button"
            onClick={() => resetGame(mode)}
            className="px-4 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm inline-flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              refresh
            </span>
            <span>Main Ulang</span>
          </button>
        </div>
      </div>

      <p className="font-body text-label-sm text-light-on-surface-variant text-center">
        Apit keping lawan secara horizontal, vertikal, atau diagonal untuk membaliknya menjadi warnamu. Angka pada titik kuning menunjukkan jumlah keping yang akan berbalik.
      </p>
    </div>
  );
}
