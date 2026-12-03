import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { gameAudio } from './gameAudio';

type LayoutId = 'piramida' | 'pagoda';

interface TileSlot {
  r: number; // half-row units (tile height = 2)
  c: number; // half-col units (tile width = 2)
  z: number; // layer 0, 1, 2...
}

interface TileDef {
  id: string;
  suit: 'wan' | 'pin' | 'bambu' | 'angin' | 'naga' | 'bunga';
  topGlyph: string;
  bottomLabel: string;
  accentColor: string;
  bgTint: string;
}

interface BoardTile extends TileSlot {
  uid: number;
  def: TileDef;
  removed: boolean;
}

interface UndoEntry {
  uidA: number;
  uidB: number;
  prevScore: number;
  prevCombo: number;
}

const HIGHSCORE_KEY = 'bunawan_mahjong_highscore_v1';

const TILE_DEFS: TileDef[] = [
  // Wan (Karakter)
  { id: 'wan1', suit: 'wan', topGlyph: '一', bottomLabel: 'WAN 1', accentColor: '#9f1239', bgTint: '#fff5f5' },
  { id: 'wan2', suit: 'wan', topGlyph: '二', bottomLabel: 'WAN 2', accentColor: '#9f1239', bgTint: '#fff5f5' },
  { id: 'wan3', suit: 'wan', topGlyph: '三', bottomLabel: 'WAN 3', accentColor: '#9f1239', bgTint: '#fff5f5' },
  { id: 'wan5', suit: 'wan', topGlyph: '五', bottomLabel: 'WAN 5', accentColor: '#9f1239', bgTint: '#fff5f5' },
  { id: 'wan8', suit: 'wan', topGlyph: '八', bottomLabel: 'WAN 8', accentColor: '#9f1239', bgTint: '#fff5f5' },
  { id: 'wan9', suit: 'wan', topGlyph: '九', bottomLabel: 'WAN 9', accentColor: '#9f1239', bgTint: '#fff5f5' },
  // Bambu
  { id: 'bam1', suit: 'bambu', topGlyph: '🎋', bottomLabel: 'BAM 1', accentColor: '#166534', bgTint: '#f2fbf5' },
  { id: 'bam2', suit: 'bambu', topGlyph: '🀑', bottomLabel: 'BAM 2', accentColor: '#166534', bgTint: '#f2fbf5' },
  { id: 'bam3', suit: 'bambu', topGlyph: '🀒', bottomLabel: 'BAM 3', accentColor: '#166534', bgTint: '#f2fbf5' },
  { id: 'bam5', suit: 'bambu', topGlyph: '🀔', bottomLabel: 'BAM 5', accentColor: '#166534', bgTint: '#f2fbf5' },
  { id: 'bam7', suit: 'bambu', topGlyph: '🀖', bottomLabel: 'BAM 7', accentColor: '#166534', bgTint: '#f2fbf5' },
  { id: 'bam9', suit: 'bambu', topGlyph: '🀘', bottomLabel: 'BAM 9', accentColor: '#166534', bgTint: '#f2fbf5' },
  // Pin (Bulatan)
  { id: 'pin1', suit: 'pin', topGlyph: '◎', bottomLabel: 'PIN 1', accentColor: '#1d4ed8', bgTint: '#f3f7ff' },
  { id: 'pin2', suit: 'pin', topGlyph: '●●', bottomLabel: 'PIN 2', accentColor: '#1d4ed8', bgTint: '#f3f7ff' },
  { id: 'pin4', suit: 'pin', topGlyph: '❖', bottomLabel: 'PIN 4', accentColor: '#1d4ed8', bgTint: '#f3f7ff' },
  { id: 'pin6', suit: 'pin', topGlyph: '❂', bottomLabel: 'PIN 6', accentColor: '#1d4ed8', bgTint: '#f3f7ff' },
  { id: 'pin8', suit: 'pin', topGlyph: '❋', bottomLabel: 'PIN 8', accentColor: '#1d4ed8', bgTint: '#f3f7ff' },
  // Angin (Winds)
  { id: 'windE', suit: 'angin', topGlyph: '東', bottomLabel: 'TIMUR', accentColor: '#1e293b', bgTint: '#f8fafc' },
  { id: 'windS', suit: 'angin', topGlyph: '南', bottomLabel: 'SELATAN', accentColor: '#1e293b', bgTint: '#f8fafc' },
  { id: 'windW', suit: 'angin', topGlyph: '西', bottomLabel: 'BARAT', accentColor: '#1e293b', bgTint: '#f8fafc' },
  { id: 'windN', suit: 'angin', topGlyph: '北', bottomLabel: 'UTARA', accentColor: '#1e293b', bgTint: '#f8fafc' },
  // Naga (Dragons)
  { id: 'drgR', suit: 'naga', topGlyph: '中', bottomLabel: 'MERAH', accentColor: '#b91c1c', bgTint: '#fff5f5' },
  { id: 'drgG', suit: 'naga', topGlyph: '發', bottomLabel: 'HIJAU', accentColor: '#15803d', bgTint: '#f0fdf4' },
  { id: 'drgW', suit: 'naga', topGlyph: '白', bottomLabel: 'PUTIH', accentColor: '#0369a1', bgTint: '#f0f9ff' },
  // Bunga (Flowers)
  { id: 'flw1', suit: 'bunga', topGlyph: '🌸', bottomLabel: 'SAKURA', accentColor: '#be185d', bgTint: '#fdf2f8' },
  { id: 'flw2', suit: 'bunga', topGlyph: '🪷', bottomLabel: 'TERATAI', accentColor: '#9333ea', bgTint: '#faf5ff' },
  { id: 'flw3', suit: 'bunga', topGlyph: '🍂', bottomLabel: 'GUGUR', accentColor: '#b45309', bgTint: '#fffbeb' },
  { id: 'flw4', suit: 'bunga', topGlyph: '❄️', bottomLabel: 'SALJU', accentColor: '#0f766e', bgTint: '#f0fdfa' },
];

function buildLayoutSlots(layout: LayoutId): TileSlot[] {
  const slots: TileSlot[] = [];

  if (layout === 'piramida') {
    // Layer 0: 6 cols x 5 rows = 30 tiles (rows 0,2,4,6,8; cols 0,2,4,6,8,10)
    for (let r = 0; r <= 8; r += 2) {
      for (let c = 0; c <= 10; c += 2) {
        slots.push({ r, c, z: 0 });
      }
    }
    // Layer 1: 4 cols x 3 rows = 12 tiles
    for (let r = 2; r <= 6; r += 2) {
      for (let c = 2; c <= 8; c += 2) {
        slots.push({ r, c, z: 1 });
      }
    }
    // Layer 2: 2 cols x 2 rows = 4 tiles
    for (let r = 3; r <= 5; r += 2) {
      for (let c = 4; c <= 6; c += 2) {
        slots.push({ r, c, z: 2 });
      }
    }
    // Layer 3: 2 cap tiles on center
    slots.push({ r: 4, c: 4, z: 3 });
    slots.push({ r: 4, c: 6, z: 3 });
    // Total = 30 + 12 + 4 + 2 = 48 tiles (24 pairs)
    return slots;
  }

  // Pagoda 72 tiles
  // Layer 0: 8 cols x 5 rows = 40 tiles (r: 0,2,4,6,8; c: 0..14 step 2)
  for (let r = 0; r <= 8; r += 2) {
    for (let c = 0; c <= 14; c += 2) {
      slots.push({ r, c, z: 0 });
    }
  }
  // Layer 1: 6 cols x 3 rows = 18 tiles
  for (let r = 2; r <= 6; r += 2) {
    for (let c = 2; c <= 12; c += 2) {
      slots.push({ r, c, z: 1 });
    }
  }
  // Layer 2: 4 cols x 3 rows = 12 tiles
  for (let r = 2; r <= 6; r += 2) {
    for (let c = 4; c <= 10; c += 2) {
      slots.push({ r, c, z: 2 });
    }
  }
  // Layer 3: 2 crown tiles
  slots.push({ r: 4, c: 6, z: 3 });
  slots.push({ r: 4, c: 8, z: 3 });
  // Total = 40 + 18 + 12 + 2 = 72 tiles (36 pairs)
  return slots;
}

function isSlotFree(slot: TileSlot, activeSlots: TileSlot[]): boolean {
  // Blocked from above if any higher tile overlaps horizontally & vertically
  const blockedTop = activeSlots.some(
    (other) =>
      other.z > slot.z &&
      Math.abs(other.r - slot.r) < 2 &&
      Math.abs(other.c - slot.c) < 2
  );
  if (blockedTop) return false;

  // Blocked horizontally if BOTH left and right immediate neighbors exist on same layer
  const hasLeft = activeSlots.some(
    (other) =>
      other !== slot &&
      other.z === slot.z &&
      other.c === slot.c - 2 &&
      Math.abs(other.r - slot.r) < 2
  );
  const hasRight = activeSlots.some(
    (other) =>
      other !== slot &&
      other.z === slot.z &&
      other.c === slot.c + 2 &&
      Math.abs(other.r - slot.r) < 2
  );
  return !(hasLeft && hasRight);
}

function shuffleArr<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateSolvableBoard(layout: LayoutId): BoardTile[] {
  const templateSlots = buildLayoutSlots(layout);
  const pairCount = templateSlots.length / 2;

  // Build pair definitions (repeat defs neatly in balanced pairs)
  const shuffledDefs = shuffleArr(TILE_DEFS);
  const pairDefs: TileDef[] = [];
  for (let i = 0; i < pairCount; i++) {
    pairDefs.push(shuffledDefs[i % shuffledDefs.length]);
  }
  const randomizedPairs = shuffleArr(pairDefs);

  // Reverse-play solver guarantees 100% solvable layout
  for (let attempt = 0; attempt < 25; attempt++) {
    const working = templateSlots.map((s, idx) => ({ ...s, slotIdx: idx }));
    const assigned = new Array<TileDef | null>(templateSlots.length).fill(null);
    let pairCursor = 0;
    let failed = false;

    while (working.length > 0) {
      const free = working.filter((s) => isSlotFree(s, working));
      if (free.length < 2) {
        failed = true;
        break;
      }
      const picked = shuffleArr(free).slice(0, 2);
      const def = randomizedPairs[pairCursor++];
      assigned[picked[0].slotIdx] = def;
      assigned[picked[1].slotIdx] = def;

      const idxA = working.indexOf(picked[0]);
      working.splice(idxA, 1);
      const idxB = working.indexOf(picked[1]);
      working.splice(idxB, 1);
    }

    if (!failed && assigned.every(Boolean)) {
      return templateSlots.map((s, idx) => ({
        ...s,
        uid: idx + 1,
        def: assigned[idx] as TileDef,
        removed: false,
      }));
    }
  }

  // Fallback balanced assignment
  const fallbackPool = shuffleArr([...pairDefs, ...pairDefs]);
  return templateSlots.map((s, idx) => ({
    ...s,
    uid: idx + 1,
    def: fallbackPool[idx],
    removed: false,
  }));
}

export function MahjongGame() {
  const [layout, setLayout] = useState<LayoutId>('piramida');
  const [tiles, setTiles] = useState<BoardTile[]>(() => generateSolvableBoard('piramida'));
  const [selectedUid, setSelectedUid] = useState<number | null>(null);
  const [hintUids, setHintUids] = useState<[number, number] | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [shufflesLeft, setShufflesLeft] = useState(3);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [highScore, setHighScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(HIGHSCORE_KEY) || '0') || 0;
    } catch {
      return 0;
    }
  });
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const lastMatchAtRef = useRef<number>(0);

  const activeTiles = useMemo(() => tiles.filter((t) => !t.removed), [tiles]);

  const freeUidSet = useMemo(() => {
    const set = new Set<number>();
    for (const t of activeTiles) {
      if (isSlotFree(t, activeTiles)) {
        set.add(t.uid);
      }
    }
    return set;
  }, [activeTiles]);

  const availablePairs = useMemo(() => {
    const pairs: Array<[BoardTile, BoardTile]> = [];
    const freeList = activeTiles.filter((t) => freeUidSet.has(t.uid));
    for (let i = 0; i < freeList.length; i++) {
      for (let j = i + 1; j < freeList.length; j++) {
        if (freeList[i].def.id === freeList[j].def.id) {
          pairs.push([freeList[i], freeList[j]]);
        }
      }
    }
    return pairs;
  }, [activeTiles, freeUidSet]);

  const isVictory = activeTiles.length === 0;
  const isDeadlocked = activeTiles.length > 0 && availablePairs.length === 0;

  // Game clock
  useEffect(() => {
    if (isVictory) return;
    const id = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isVictory]);

  // Persist high score
  useEffect(() => {
    if (score > highScore) {
      setHighScore(score);
      try {
        localStorage.setItem(HIGHSCORE_KEY, String(score));
      } catch {
        // Ignore storage restrictions
      }
    }
  }, [score, highScore]);

  const startNewGame = useCallback(
    (nextLayout: LayoutId = layout) => {
      setLayout(nextLayout);
      setTiles(generateSolvableBoard(nextLayout));
      setSelectedUid(null);
      setHintUids(null);
      setScore(0);
      setCombo(0);
      setSeconds(0);
      setShufflesLeft(3);
      setUndoStack([]);
      setStatusBanner(null);
      lastMatchAtRef.current = 0;
    },
    [layout]
  );

  const handleTileClick = (tile: BoardTile) => {
    if (tile.removed) return;
    if (!freeUidSet.has(tile.uid)) {
      gameAudio.mismatch(muted);
      setStatusBanner('Batu masih terkunci (tertutup atau terhimpit kiri & kanan).');
      return;
    }

    setStatusBanner(null);
    setHintUids(null);

    if (selectedUid === null) {
      setSelectedUid(tile.uid);
      gameAudio.select(muted);
      return;
    }

    if (selectedUid === tile.uid) {
      setSelectedUid(null);
      return;
    }

    const first = activeTiles.find((t) => t.uid === selectedUid);
    if (!first) {
      setSelectedUid(tile.uid);
      return;
    }

    if (first.def.id === tile.def.id) {
      const now = Date.now();
      const withinCombo = now - lastMatchAtRef.current <= 5500;
      const nextCombo = withinCombo ? combo + 1 : 1;
      lastMatchAtRef.current = now;

      const gained = 100 + (nextCombo - 1) * 25;
      const nextScore = score + gained;

      setUndoStack((prev) => [
        ...prev,
        { uidA: first.uid, uidB: tile.uid, prevScore: score, prevCombo: combo },
      ]);
      setTiles((prev) =>
        prev.map((t) =>
          t.uid === first.uid || t.uid === tile.uid ? { ...t, removed: true } : t
        )
      );
      setSelectedUid(null);
      setCombo(nextCombo);
      setScore(nextScore);

      const remainingAfter = activeTiles.length - 2;
      if (remainingAfter === 0) {
        const timeBonus = Math.max(0, 600 - seconds * 3);
        setScore(nextScore + timeBonus);
        gameAudio.win(muted);
      } else {
        gameAudio.match(muted, nextCombo);
      }
    } else {
      gameAudio.mismatch(muted);
      setSelectedUid(tile.uid);
      setCombo(0);
    }
  };

  const handleHint = () => {
    if (availablePairs.length === 0) {
      setStatusBanner('Tidak ada pasangan bebas. Gunakan tombol Acak untuk mengocok ulang.');
      return;
    }
    const [a, b] = availablePairs[0];
    setHintUids([a.uid, b.uid]);
    setSelectedUid(null);
    setScore((s) => Math.max(0, s - 20));
    gameAudio.select(muted);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setTiles((prev) =>
      prev.map((t) =>
        t.uid === last.uidA || t.uid === last.uidB ? { ...t, removed: false } : t
      )
    );
    setScore(last.prevScore);
    setCombo(last.prevCombo);
    setSelectedUid(null);
    setHintUids(null);
    gameAudio.move(muted);
  };

  const handleShuffle = () => {
    if (shufflesLeft <= 0 || activeTiles.length < 2) return;
    // Reassign remaining defs so at least one free pair exists
    const remainingDefs = shuffleArr(activeTiles.map((t) => t.def));
    const freeIds = activeTiles.filter((t) => freeUidSet.has(t.uid)).map((t) => t.uid);

    // Ensure two free slots get a matching pair if possible
    let orderedDefs = remainingDefs;
    if (freeIds.length >= 2) {
      const counts = new Map<string, number>();
      remainingDefs.forEach((d) => counts.set(d.id, (counts.get(d.id) || 0) + 1));
      const dupId = Array.from(counts.entries()).find(([, cnt]) => cnt >= 2)?.[0];
      if (dupId) {
        const pairItems = remainingDefs.filter((d) => d.id === dupId).slice(0, 2);
        const rest: TileDef[] = [];
        let skipped = 0;
        for (const d of remainingDefs) {
          if (d.id === dupId && skipped < 2) {
            skipped++;
          } else {
            rest.push(d);
          }
        }
        orderedDefs = [pairItems[0], pairItems[1], ...shuffleArr(rest)];
      }
    }

    let cursor = 0;
    const freeFirst = [
      ...activeTiles.filter((t) => freeUidSet.has(t.uid)),
      ...activeTiles.filter((t) => !freeUidSet.has(t.uid)),
    ];
    const defMap = new Map<number, TileDef>();
    freeFirst.forEach((t) => {
      defMap.set(t.uid, orderedDefs[cursor++]);
    });

    setTiles((prev) =>
      prev.map((t) => (!t.removed && defMap.has(t.uid) ? { ...t, def: defMap.get(t.uid)! } : t))
    );
    setShufflesLeft((s) => s - 1);
    setSelectedUid(null);
    setHintUids(null);
    setStatusBanner('Batu yang tersisa berhasil diacak.');
    gameAudio.rotate(muted);
  };

  // Compute responsive board metrics
  const maxColUnits = layout === 'piramida' ? 12 : 16;
  const maxRowUnits = 10;

  const sortedForRender = useMemo(
    () =>
      [...activeTiles].sort((a, b) => {
        if (a.z !== b.z) return a.z - b.z;
        if (a.r !== b.r) return a.r - b.r;
        return a.c - b.c;
      }),
    [activeTiles]
  );

  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');

  return (
    <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-3.5 sm:p-5 shadow-sm flex flex-col gap-4">
      {/* Header & Layout Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="font-body text-label-sm text-light-primary">
            Mahjong Solitaire · Susunan 3D Klasik
          </p>
          <h3 className="font-headline text-headline-md text-light-on-surface">
            Atelier Mahjong
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-0.5 rounded-full bg-light-surface-container-high">
            <button
              type="button"
              onClick={() => startNewGame('piramida')}
              className={`px-3 py-1 rounded-full font-body text-label-sm transition-colors ${
                layout === 'piramida'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant'
              }`}
            >
              Piramida 48
            </button>
            <button
              type="button"
              onClick={() => startNewGame('pagoda')}
              className={`px-3 py-1 rounded-full font-body text-label-sm transition-colors ${
                layout === 'pagoda'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant'
              }`}
            >
              Pagoda 72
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

      {/* Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <div className="rounded-lg bg-light-surface-container-low px-3 py-2">
          <p className="font-body text-[11px] text-light-on-surface-variant">Skor</p>
          <p className="font-headline text-title-md text-light-on-surface tabular-nums">{score}</p>
        </div>
        <div className="rounded-lg bg-light-surface-container-low px-3 py-2">
          <p className="font-body text-[11px] text-light-on-surface-variant">Rekor</p>
          <p className="font-headline text-title-md text-light-primary tabular-nums">{highScore}</p>
        </div>
        <div className="rounded-lg bg-light-surface-container-low px-3 py-2">
          <p className="font-body text-[11px] text-light-on-surface-variant">Sisa Batu</p>
          <p className="font-headline text-title-md text-light-on-surface tabular-nums">
            {activeTiles.length}
          </p>
        </div>
        <div className="rounded-lg bg-light-surface-container-low px-3 py-2">
          <p className="font-body text-[11px] text-light-on-surface-variant">Pasangan Bebas</p>
          <p className="font-headline text-title-md text-light-on-surface tabular-nums">
            {availablePairs.length}
          </p>
        </div>
        <div className="rounded-lg bg-light-surface-container-low px-3 py-2 col-span-2 sm:col-span-1 flex items-center justify-between sm:block">
          <p className="font-body text-[11px] text-light-on-surface-variant">Waktu</p>
          <p className="font-headline text-title-md text-light-on-surface tabular-nums">
            {mins}:{secs}
          </p>
        </div>
      </div>

      {/* Action Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleHint}
            disabled={isVictory || availablePairs.length === 0}
            className="px-3 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm inline-flex items-center gap-1 disabled:opacity-45"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              lightbulb
            </span>
            <span>Hint (-20)</span>
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="px-3 py-1.5 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-label-sm inline-flex items-center gap-1 disabled:opacity-45"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              undo
            </span>
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={handleShuffle}
            disabled={shufflesLeft <= 0 || isVictory}
            className="px-3 py-1.5 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-label-sm inline-flex items-center gap-1 disabled:opacity-45"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              shuffle
            </span>
            <span>Acak ({shufflesLeft})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => startNewGame(layout)}
          className="px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm inline-flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            refresh
          </span>
          <span>Permainan Baru</span>
        </button>
      </div>

      {statusBanner && (
        <div className="rounded-lg bg-light-surface-container-high px-3 py-1.5 font-body text-label-sm text-light-on-surface">
          {statusBanner}
        </div>
      )}

      {/* 3D Layered Mahjong Board */}
      <div className="relative rounded-xl bg-gradient-to-br from-[#0f3b2e] via-[#134e3a] to-[#0a2920] p-3 sm:p-5 border border-emerald-900/60 shadow-inner overflow-x-auto">
        {isVictory ? (
          <div className="min-h-[300px] flex flex-col items-center justify-center text-center gap-3 py-8 text-white">
            <span className="material-symbols-outlined text-[48px] text-amber-300" aria-hidden="true">
              emoji_events
            </span>
            <h4 className="font-headline text-headline-md">Papan Selesai!</h4>
            <p className="font-body text-body-md text-emerald-100 max-w-sm">
              Semua batu Mahjong berhasil dipasangkan dalam {mins}:{secs} dengan skor akhir {score}.
            </p>
            <button
              type="button"
              onClick={() => startNewGame(layout)}
              className="px-5 py-2 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg"
            >
              Mainkan Ronde Baru
            </button>
          </div>
        ) : (
          <div className="mx-auto w-full flex flex-col items-center">
            <div
              className="relative select-none"
              style={{
                width: '100%',
                maxWidth: layout === 'piramida' ? '560px' : '680px',
                aspectRatio: `${maxColUnits} / ${maxRowUnits}`,
              }}
            >
              {sortedForRender.map((tile) => {
                const isFree = freeUidSet.has(tile.uid);
                const isSelected = selectedUid === tile.uid;
                const isHinted = hintUids ? hintUids[0] === tile.uid || hintUids[1] === tile.uid : false;

                const leftPct = (tile.c / maxColUnits) * 100;
                const topPct = (tile.r / maxRowUnits) * 100;
                const widthPct = (2 / maxColUnits) * 100;
                const heightPct = (2 / maxRowUnits) * 100;

                // Subtle 3D elevation offset per z-layer
                const liftPx = tile.z * 3.5;

                return (
                  <button
                    key={tile.uid}
                    type="button"
                    onClick={() => handleTileClick(tile)}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      width: `${widthPct}%`,
                      height: `${heightPct}%`,
                      transform: `translate(${-liftPx}px, ${-liftPx}px)`,
                      zIndex: tile.z * 20 + tile.r,
                      backgroundColor: isFree ? tile.def.bgTint : '#d6d3cb',
                    }}
                    className={`absolute p-0.5 transition-all duration-150 focus:outline-none ${
                      isSelected ? 'scale-105' : isFree ? 'hover:-translate-y-0.5 cursor-pointer' : 'cursor-not-allowed'
                    }`}
                    aria-label={`${tile.def.bottomLabel}${isFree ? '' : ' (terkunci)'}`}
                  >
                    <div
                      className={`w-full h-full rounded-md flex flex-col items-center justify-center relative border transition-all ${
                        isSelected
                          ? 'border-amber-500 ring-2 ring-amber-400 shadow-[0_4px_0_#b45309]'
                          : isHinted
                            ? 'border-emerald-400 ring-2 ring-emerald-300 animate-pulse shadow-[0_4px_0_#0f766e]'
                            : isFree
                              ? 'border-stone-300 shadow-[3px_4px_0_#78716c]'
                              : 'border-stone-500/80 opacity-75 shadow-[2px_3px_0_#57534e]'
                      }`}
                    >
                      <span
                        className="font-bold leading-none select-none"
                        style={{
                          color: isFree ? tile.def.accentColor : '#57534e',
                          fontSize: layout === 'piramida' ? 'clamp(14px, 2.8vw, 24px)' : 'clamp(12px, 2.3vw, 21px)',
                        }}
                      >
                        {tile.def.topGlyph}
                      </span>
                      <span
                        className="font-body font-bold tracking-tight leading-none mt-0.5 select-none hidden sm:block"
                        style={{
                          color: isFree ? tile.def.accentColor : '#57534e',
                          fontSize: '9px',
                        }}
                      >
                        {tile.def.bottomLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {isDeadlocked && (
              <div className="mt-4 rounded-lg bg-black/60 text-white px-4 py-2.5 flex flex-wrap items-center justify-center gap-3">
                <span className="font-body text-label-sm">
                  Tidak ada pasangan terbuka yang tersisa.
                </span>
                {shufflesLeft > 0 ? (
                  <button
                    type="button"
                    onClick={handleShuffle}
                    className="px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm"
                  >
                    Acak Ulang ({shufflesLeft})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => startNewGame(layout)}
                    className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm"
                  >
                    Mulai Ulang
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <p className="font-body text-label-sm text-light-on-surface-variant">
        Pasangkan dua batu dengan simbol identik yang tidak tertutup batu di atasnya dan memiliki sisi kiri atau kanan yang terbuka.
      </p>
    </div>
  );
}
