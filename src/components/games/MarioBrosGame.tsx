import React, { useCallback, useEffect, useRef, useState } from 'react';
import { gameAudio } from './gameAudio';

type Phase = 'TITLE' | 'PLAYING' | 'PAUSED' | 'STAGE_CLEAR' | 'GAME_OVER';

interface RectBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'ground' | 'brick' | 'question' | 'used' | 'pipe';
  reward?: 'coin' | 'power';
  bounceY?: number;
}

interface CoinItem {
  x: number;
  y: number;
  collected: boolean;
  bobOffset: number;
}

interface PowerMushroom {
  x: number;
  y: number;
  vx: number;
  vy: number;
  active: boolean;
}

interface Enemy {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  alive: boolean;
  kind: 'slime' | 'koopa';
}

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  life: number;
}

interface WorldState {
  stage: number;
  score: number;
  coins: number;
  lives: number;
  cameraX: number;
  worldWidth: number;
  flagX: number;
  player: {
    x: number;
    y: number;
    w: number;
    h: number;
    vx: number;
    vy: number;
    onGround: boolean;
    facing: 1 | -1;
    big: boolean;
    invulnTimer: number;
    animTime: number;
  };
  blocks: RectBlock[];
  coinItems: CoinItem[];
  mushrooms: PowerMushroom[];
  enemies: Enemy[];
  popups: FloatingPopup[];
}

const LOGICAL_W = 720;
const LOGICAL_H = 360;
const GROUND_Y = 304;
const HIGHSCORE_KEY = 'bunawan_mariobros_highscore_v1';

function buildStageWorld(stage: number, carryScore: number, carryCoins: number, carryLives: number, carryBig: boolean): WorldState {
  const worldWidth = 2800 + (stage - 1) * 320;
  const blocks: RectBlock[] = [];
  const coinItems: CoinItem[] = [];
  const enemies: Enemy[] = [];

  // Ground segments with strategic pit gaps
  const gaps =
    stage === 1
      ? [
          { start: 680, end: 770 },
          { start: 1440, end: 1550 },
          { start: 2140, end: 2250 },
        ]
      : [
          { start: 560, end: 660 },
          { start: 1180, end: 1300 },
          { start: 1780, end: 1910 },
          { start: 2420, end: 2540 },
        ];

  let cursor = 0;
  for (const gap of gaps) {
    if (gap.start > cursor) {
      blocks.push({ x: cursor, y: GROUND_Y, w: gap.start - cursor, h: LOGICAL_H - GROUND_Y, kind: 'ground' });
    }
    cursor = gap.end;
  }
  blocks.push({ x: cursor, y: GROUND_Y, w: worldWidth - cursor, h: LOGICAL_H - GROUND_Y, kind: 'ground' });

  // Classic pipes
  const pipePositions = [420, 960, 1660, 2360];
  pipePositions.forEach((px, idx) => {
    const h = idx % 2 === 0 ? 54 : 74;
    blocks.push({ x: px, y: GROUND_Y - h, w: 48, h, kind: 'pipe' });
  });

  // Elevated brick & mystery question blocks
  const layouts: Array<{ x: number; y: number; items: Array<'b' | 'q' | 'p'> }> = [
    { x: 250, y: 204, items: ['b', 'q', 'b', 'p', 'b'] },
    { x: 640, y: 196, items: ['b', 'q', 'b'] },
    { x: 1080, y: 198, items: ['b', 'q', 'b', 'q', 'b'] },
    { x: 1210, y: 132, items: ['b', 'q', 'b'] },
    { x: 1460, y: 192, items: ['b', 'b', 'q'] },
    { x: 1840, y: 198, items: ['b', 'p', 'b', 'q', 'b'] },
    { x: 2150, y: 182, items: ['b', 'q', 'b'] },
    { x: 2500, y: 204, items: ['b', 'b', 'q', 'b'] },
  ];

  layouts.forEach((row) => {
    row.items.forEach((t, i) => {
      const bx = row.x + i * 34;
      blocks.push({
        x: bx,
        y: row.y,
        w: 32,
        h: 32,
        kind: t === 'b' ? 'brick' : 'question',
        reward: t === 'p' ? 'power' : 'coin',
        bounceY: 0,
      });
      if (t === 'b' && i % 2 === 0) {
        coinItems.push({ x: bx + 16, y: row.y - 26, collected: false, bobOffset: i * 0.7 });
      }
    });
  });

  // Ground & platform coin arcs
  [320, 355, 390, 725, 860, 895, 1340, 1375, 1740, 2000, 2035, 2200].forEach((cx, i) => {
    const isGap = gaps.some((g) => cx >= g.start && cx <= g.end);
    coinItems.push({
      x: cx,
      y: isGap ? 196 : GROUND_Y - 36,
      collected: false,
      bobOffset: i * 0.5,
    });
  });

  // Enemies patrolling safe ground segments
  const enemySpots = [520, 840, 1140, 1360, 1600, 1960, 2080, 2460, 2640];
  enemySpots.forEach((ex, i) => {
    if (ex < worldWidth - 220) {
      enemies.push({
        id: i + 1,
        x: ex,
        y: GROUND_Y - 30,
        w: 30,
        h: 30,
        vx: (i % 2 === 0 ? -1 : 1) * (62 + stage * 14),
        alive: true,
        kind: i % 3 === 0 ? 'koopa' : 'slime',
      });
    }
  });

  const flagX = worldWidth - 150;
  blocks.push({ x: flagX - 54, y: GROUND_Y - 32, w: 32, h: 32, kind: 'brick' });

  const playerH = carryBig ? 44 : 34;

  return {
    stage,
    score: carryScore,
    coins: carryCoins,
    lives: carryLives,
    cameraX: 0,
    worldWidth,
    flagX,
    player: {
      x: 64,
      y: GROUND_Y - playerH,
      w: 28,
      h: playerH,
      vx: 0,
      vy: 0,
      onGround: true,
      facing: 1,
      big: carryBig,
      invulnTimer: 0,
      animTime: 0,
    },
    blocks,
    coinItems,
    mushrooms: [],
    enemies,
    popups: [],
  };
}

export function MarioBrosGame() {
  const [phase, setPhase] = useState<Phase>('TITLE');
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState({ stage: 1, score: 0, coins: 0, lives: 3 });
  const [highScore, setHighScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(HIGHSCORE_KEY) || 0) || 0;
    } catch {
      return 0;
    }
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<WorldState>(buildStageWorld(1, 0, 0, 3, false));
  const phaseRef = useRef<Phase>('TITLE');
  const mutedRef = useRef(muted);
  const keysRef = useRef({ left: false, right: false, jump: false });

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const updateHighScore = useCallback((nextScore: number) => {
    setHighScore((prev) => {
      if (nextScore <= prev) return prev;
      try {
        localStorage.setItem(HIGHSCORE_KEY, String(nextScore));
      } catch {
        // ignore storage failure
      }
      return nextScore;
    });
  }, []);

  const startNewGame = useCallback(() => {
    worldRef.current = buildStageWorld(1, 0, 0, 3, false);
    setHud({ stage: 1, score: 0, coins: 0, lives: 3 });
    setPhase('PLAYING');
  }, []);

  const startNextStage = useCallback(() => {
    const w = worldRef.current;
    const nextStage = w.stage + 1;
    worldRef.current = buildStageWorld(nextStage, w.score, w.coins, w.lives, w.player.big);
    setHud({ stage: nextStage, score: w.score, coins: w.coins, lives: w.lives });
    setPhase('PLAYING');
  }, []);

  const triggerJump = useCallback(() => {
    keysRef.current.jump = true;
    const w = worldRef.current;
    if (phaseRef.current === 'PLAYING' && w.player.onGround) {
      w.player.vy = -515;
      w.player.onGround = false;
      gameAudio.jump(mutedRef.current);
    }
  }, []);

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space', ' '].includes(e.key)) {
        if (phaseRef.current === 'PLAYING') e.preventDefault();
      }
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') keysRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') keysRef.current.right = true;
      if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w' || e.key === ' ') {
        if (!keysRef.current.jump) triggerJump();
      }
      if (e.key.toLowerCase() === 'p') {
        setPhase((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') keysRef.current.right = false;
      if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w' || e.key === ' ') {
        keysRef.current.jump = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [triggerJump]);

  // Game Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let hudTick = 0;

    const aabb = (
      ax: number,
      ay: number,
      aw: number,
      ah: number,
      bx: number,
      by: number,
      bw: number,
      bh: number
    ) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

    const stepPhysics = (dt: number) => {
      const w = worldRef.current;
      const p = w.player;

      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);

      // Horizontal acceleration & friction
      const moveAccel = 1450;
      const maxSpeed = 235;
      if (keysRef.current.left && !keysRef.current.right) {
        p.vx = Math.max(-maxSpeed, p.vx - moveAccel * dt);
        p.facing = -1;
      } else if (keysRef.current.right && !keysRef.current.left) {
        p.vx = Math.min(maxSpeed, p.vx + moveAccel * dt);
        p.facing = 1;
      } else {
        const friction = 1300 * dt;
        if (Math.abs(p.vx) <= friction) p.vx = 0;
        else p.vx -= Math.sign(p.vx) * friction;
      }

      if (Math.abs(p.vx) > 10 && p.onGround) {
        p.animTime += dt * 10;
      }

      // Gravity
      const gravity = keysRef.current.jump && p.vy < 0 ? 1150 : 1550;
      p.vy = Math.min(680, p.vy + gravity * dt);

      // Horizontal Move + Block Collision
      p.x += p.vx * dt;
      if (p.x < 0) {
        p.x = 0;
        p.vx = 0;
      }
      if (p.x + p.w > w.worldWidth) {
        p.x = w.worldWidth - p.w;
        p.vx = 0;
      }
      for (const b of w.blocks) {
        if (aabb(p.x, p.y, p.w, p.h, b.x, b.y, b.w, b.h)) {
          if (p.vx > 0) p.x = b.x - p.w;
          else if (p.vx < 0) p.x = b.x + b.w;
          p.vx = 0;
        }
      }

      // Vertical Move + Block Collision
      p.y += p.vy * dt;
      p.onGround = false;
      for (const b of w.blocks) {
        if (b.bounceY && b.bounceY < 0) {
          b.bounceY = Math.min(0, b.bounceY + 90 * dt);
        }
        if (aabb(p.x, p.y, p.w, p.h, b.x, b.y, b.w, b.h)) {
          if (p.vy > 0) {
            p.y = b.y - p.h;
            p.vy = 0;
            p.onGround = true;
          } else if (p.vy < 0) {
            p.y = b.y + b.h;
            p.vy = 0;
            if (b.kind === 'question') {
              b.kind = 'used';
              b.bounceY = -8;
              if (b.reward === 'power') {
                w.mushrooms.push({ x: b.x + 2, y: b.y - 28, vx: 85, vy: -120, active: true });
                gameAudio.bubble(mutedRef.current);
              } else {
                w.coins += 1;
                w.score += 100;
                w.popups.push({ x: b.x + 12, y: b.y - 12, text: '+100', life: 0.7 });
                gameAudio.coin(mutedRef.current);
              }
            } else if (b.kind === 'brick') {
              b.bounceY = -5;
              gameAudio.select(mutedRef.current);
            }
          }
        }
      }

      // Pit fall
      if (p.y > LOGICAL_H + 50) {
        w.lives -= 1;
        gameAudio.gameOver(mutedRef.current);
        if (w.lives <= 0) {
          updateHighScore(w.score);
          setHud({ stage: w.stage, score: w.score, coins: w.coins, lives: 0 });
          setPhase('GAME_OVER');
          return;
        }
        // Respawn at safe ground near camera
        p.x = Math.max(48, w.cameraX + 48);
        p.y = 120;
        p.vx = 0;
        p.vy = 0;
        p.big = false;
        p.h = 34;
        p.invulnTimer = 2.0;
      }

      // Coins pickup
      for (const c of w.coinItems) {
        if (!c.collected && aabb(p.x, p.y, p.w, p.h, c.x - 10, c.y - 10, 20, 20)) {
          c.collected = true;
          w.coins += 1;
          w.score += 50;
          w.popups.push({ x: c.x, y: c.y - 8, text: '+50', life: 0.55 });
          gameAudio.coin(mutedRef.current);
        }
      }

      // Power Mushrooms
      for (const m of w.mushrooms) {
        if (!m.active) continue;
        m.vy = Math.min(500, m.vy + 1100 * dt);
        m.x += m.vx * dt;
        for (const b of w.blocks) {
          if (aabb(m.x, m.y, 26, 26, b.x, b.y, b.w, b.h)) {
            m.vx *= -1;
            m.x += m.vx * dt * 2;
          }
        }
        m.y += m.vy * dt;
        for (const b of w.blocks) {
          if (aabb(m.x, m.y, 26, 26, b.x, b.y, b.w, b.h) && m.vy > 0) {
            m.y = b.y - 26;
            m.vy = 0;
          }
        }
        if (aabb(p.x, p.y, p.w, p.h, m.x, m.y, 26, 26)) {
          m.active = false;
          if (!p.big) {
            p.big = true;
            p.y -= 10;
            p.h = 44;
          }
          w.score += 250;
          w.popups.push({ x: p.x, y: p.y - 12, text: 'SUPER +250', life: 0.9 });
          gameAudio.match(mutedRef.current, 2);
        }
      }

      // Enemies patrol + stomp check
      for (const e of w.enemies) {
        if (!e.alive) continue;
        e.x += e.vx * dt;
        // Turn around on pipes, block walls, or edges
        let onSupport = false;
        const aheadX = e.vx > 0 ? e.x + e.w + 2 : e.x - 2;
        for (const b of w.blocks) {
          if (aabb(e.x, e.y, e.w, e.h, b.x, b.y, b.w, b.h)) {
            e.vx *= -1;
            e.x += e.vx * dt * 2;
          }
          if (aheadX >= b.x && aheadX <= b.x + b.w && Math.abs(e.y + e.h - b.y) <= 4) {
            onSupport = true;
          }
        }
        if (!onSupport) {
          e.vx *= -1;
        }

        if (aabb(p.x, p.y, p.w, p.h, e.x, e.y, e.w, e.h)) {
          const stompHit = p.vy > 30 && p.y + p.h - p.vy * dt <= e.y + 14;
          if (stompHit) {
            e.alive = false;
            p.vy = -340;
            w.score += 150;
            w.popups.push({ x: e.x, y: e.y - 10, text: '+150', life: 0.7 });
            gameAudio.stomp(mutedRef.current);
          } else if (p.invulnTimer <= 0) {
            if (p.big) {
              p.big = false;
              p.h = 34;
              p.invulnTimer = 1.6;
              gameAudio.mismatch(mutedRef.current);
            } else {
              w.lives -= 1;
              p.invulnTimer = 1.8;
              p.vy = -300;
              gameAudio.mismatch(mutedRef.current);
              if (w.lives <= 0) {
                updateHighScore(w.score);
                setHud({ stage: w.stage, score: w.score, coins: w.coins, lives: 0 });
                setPhase('GAME_OVER');
                return;
              }
            }
          }
        }
      }

      // Popups decay
      w.popups = w.popups
        .map((pop) => ({ ...pop, y: pop.y - 28 * dt, life: pop.life - dt }))
        .filter((pop) => pop.life > 0);

      // Flagpole Win check
      if (p.x + p.w >= w.flagX) {
        w.score += 500 + w.lives * 100;
        updateHighScore(w.score);
        setHud({ stage: w.stage, score: w.score, coins: w.coins, lives: w.lives });
        gameAudio.win(mutedRef.current);
        setPhase('STAGE_CLEAR');
        return;
      }

      // Smooth camera tracking
      const targetCam = Math.max(0, Math.min(w.worldWidth - LOGICAL_W, p.x - LOGICAL_W * 0.36));
      w.cameraX += (targetCam - w.cameraX) * Math.min(1, dt * 8);
    };

    const drawScene = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = worldRef.current;
      const camX = w.cameraX;

      // Sky gradient (Atelier Sunset / Day sky per stage)
      const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      if (w.stage % 2 === 1) {
        grad.addColorStop(0, '#5B8EE6');
        grad.addColorStop(1, '#BDE0FE');
      } else {
        grad.addColorStop(0, '#3C1438');
        grad.addColorStop(1, '#D8839D');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Parallax Hills
      ctx.fillStyle = w.stage % 2 === 1 ? '#80B972' : '#58254D';
      for (let i = 0; i < 8; i++) {
        const hx = ((i * 260 - camX * 0.35) % (LOGICAL_W + 300)) - 100;
        ctx.beginPath();
        ctx.arc(hx, GROUND_Y + 12, 90, Math.PI, 0);
        ctx.fill();
      }

      // Parallax Clouds
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      for (let i = 0; i < 7; i++) {
        const cx = ((i * 220 - camX * 0.2) % (LOGICAL_W + 240)) - 60;
        const cy = 48 + (i % 3) * 34;
        ctx.beginPath();
        ctx.arc(cx, cy, 18, 0, Math.PI * 2);
        ctx.arc(cx + 18, cy - 6, 22, 0, Math.PI * 2);
        ctx.arc(cx + 38, cy, 18, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(-camX, 0);

      // Flagpole & Boutique Castle
      ctx.fillStyle = '#E5E7EB';
      ctx.fillRect(w.flagX, GROUND_Y - 170, 6, 170);
      ctx.fillStyle = '#F5D9AE';
      ctx.beginPath();
      ctx.arc(w.flagX + 3, GROUND_Y - 174, 8, 0, Math.PI * 2);
      ctx.fill();
      // Flag banner
      ctx.fillStyle = '#E11D48';
      ctx.beginPath();
      ctx.moveTo(w.flagX + 6, GROUND_Y - 166);
      ctx.lineTo(w.flagX + 52, GROUND_Y - 148);
      ctx.lineTo(w.flagX + 6, GROUND_Y - 130);
      ctx.closePath();
      ctx.fill();

      // Castle
      const castleX = w.flagX + 68;
      ctx.fillStyle = '#9D174D';
      ctx.fillRect(castleX, GROUND_Y - 84, 72, 84);
      ctx.fillStyle = '#F5D9AE';
      ctx.fillRect(castleX + 24, GROUND_Y - 40, 24, 40);

      // Blocks
      for (const b of w.blocks) {
        if (b.x + b.w < camX - 40 || b.x > camX + LOGICAL_W + 40) continue;
        const by = b.y + (b.bounceY || 0);
        if (b.kind === 'ground') {
          ctx.fillStyle = '#92400E';
          ctx.fillRect(b.x, by, b.w, b.h);
          ctx.fillStyle = '#16A34A';
          ctx.fillRect(b.x, by, b.w, 10);
        } else if (b.kind === 'pipe') {
          ctx.fillStyle = '#15803D';
          ctx.fillRect(b.x + 4, by + 14, b.w - 8, b.h - 14);
          ctx.fillStyle = '#22C55E';
          ctx.fillRect(b.x, by, b.w, 16);
          ctx.strokeStyle = '#052E16';
          ctx.lineWidth = 2;
          ctx.strokeRect(b.x, by, b.w, 16);
        } else if (b.kind === 'brick') {
          ctx.fillStyle = '#B45309';
          ctx.fillRect(b.x, by, b.w, b.h);
          ctx.strokeStyle = '#78350F';
          ctx.lineWidth = 2;
          ctx.strokeRect(b.x, by, b.w, b.h);
          ctx.beginPath();
          ctx.moveTo(b.x, by + b.h / 2);
          ctx.lineTo(b.x + b.w, by + b.h / 2);
          ctx.stroke();
        } else if (b.kind === 'question') {
          ctx.fillStyle = '#F59E0B';
          ctx.fillRect(b.x, by, b.w, b.h);
          ctx.strokeStyle = '#78350F';
          ctx.lineWidth = 2;
          ctx.strokeRect(b.x, by, b.w, b.h);
          ctx.fillStyle = '#FFFBEB';
          ctx.font = 'bold 18px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('?', b.x + b.w / 2, by + 23);
        } else {
          ctx.fillStyle = '#78716C';
          ctx.fillRect(b.x, by, b.w, b.h);
          ctx.strokeStyle = '#44403C';
          ctx.lineWidth = 2;
          ctx.strokeRect(b.x, by, b.w, b.h);
        }
      }

      // Coins
      for (const c of w.coinItems) {
        if (c.collected || c.x < camX - 24 || c.x > camX + LOGICAL_W + 24) continue;
        const bob = Math.sin(now * 0.005 + c.bobOffset) * 4;
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.ellipse(c.x, c.y + bob, 9, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#B45309';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Power Mushrooms
      for (const m of w.mushrooms) {
        if (!m.active) continue;
        ctx.fillStyle = '#FEF3C7';
        ctx.fillRect(m.x + 6, m.y + 13, 14, 13);
        ctx.fillStyle = '#E11D48';
        ctx.beginPath();
        ctx.arc(m.x + 13, m.y + 14, 13, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(m.x + 9, m.y + 8, 3, 0, Math.PI * 2);
        ctx.arc(m.x + 17, m.y + 8, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Enemies
      for (const e of w.enemies) {
        if (!e.alive || e.x + e.w < camX - 40 || e.x > camX + LOGICAL_W + 40) continue;
        ctx.fillStyle = e.kind === 'koopa' ? '#059669' : '#7C2D12';
        ctx.beginPath();
        ctx.roundRect(e.x, e.y + 4, e.w, e.h - 4, 8);
        ctx.fill();
        // Eyes
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(e.x + 6, e.y + 11, 6, 7);
        ctx.fillRect(e.x + 18, e.y + 11, 6, 7);
        ctx.fillStyle = '#111827';
        ctx.fillRect(e.x + 8, e.y + 13, 3, 4);
        ctx.fillRect(e.x + 19, e.y + 13, 3, 4);
      }

      // Player (Atelier Mario)
      const p = w.player;
      if (p.invulnTimer <= 0 || Math.floor(now / 80) % 2 === 0) {
        // Overalls
        ctx.fillStyle = '#1D4ED8';
        ctx.fillRect(p.x + 3, p.y + p.h * 0.5, p.w - 6, p.h * 0.38);
        // Shirt
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(p.x + 4, p.y + p.h * 0.34, p.w - 8, p.h * 0.24);
        // Head
        ctx.fillStyle = '#FDBA74';
        ctx.fillRect(p.x + 5, p.y + 6, p.w - 10, p.h * 0.3);
        // Cap
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(p.x + 2, p.y, p.w - 4, 9);
        ctx.fillRect(p.facing === 1 ? p.x + 12 : p.x - 1, p.y + 5, 16, 4);
        // Boots animated
        const legShift = p.onGround ? Math.sin(p.animTime) * 3 : 3;
        ctx.fillStyle = '#451A03';
        ctx.fillRect(p.x + 4 + legShift, p.y + p.h - 6, 8, 6);
        ctx.fillRect(p.x + p.w - 12 - legShift, p.y + p.h - 6, 8, 6);
      }

      // Score popups
      for (const pop of w.popups) {
        ctx.fillStyle = '#FEF08A';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pop.text, pop.x, pop.y);
      }

      ctx.restore();
    };

    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - lastTime) / 1000);
      lastTime = now;

      if (phaseRef.current === 'PLAYING') {
        stepPhysics(dt);
        hudTick += dt;
        if (hudTick > 0.12) {
          hudTick = 0;
          const w = worldRef.current;
          setHud({ stage: w.stage, score: w.score, coins: w.coins, lives: w.lives });
        }
      }

      drawScene(now);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [updateHighScore]);

  return (
    <div className="rounded-2xl bg-glass-surface text-on-glass-surface p-3.5 md:p-5 border border-champagne-cream/30 shadow-xl flex flex-col gap-3.5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-body text-label-sm text-champagne-cream">Arcade Platformer</p>
          <h3 className="font-headline text-headline-md text-on-glass-surface">
            Super Atelier Bros
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-1 rounded-full bg-on-glass-surface/10 font-body text-label-sm tabular-nums">
            Stage {hud.stage} · ❤️ {hud.lives} · 🪙 {hud.coins} · Skor {hud.score}
          </div>
          <span className="px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm tabular-nums">
            Rekor: {highScore}
          </span>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Nyalakan suara game' : 'Matikan suara game'}
            className="w-8 h-8 rounded-full bg-on-glass-surface/15 flex items-center justify-center hover:bg-on-glass-surface/25"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              {muted ? 'volume_off' : 'volume_up'}
            </span>
          </button>
          {phase === 'PLAYING' || phase === 'PAUSED' ? (
            <button
              type="button"
              onClick={() => setPhase((p) => (p === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
              className="px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm"
            >
              {phase === 'PAUSED' ? 'Lanjut' : 'Jeda'}
            </button>
          ) : null}
        </div>
      </div>

      {/* Canvas Viewport */}
      <div className="relative w-full max-w-4xl mx-auto rounded-xl overflow-hidden border-2 border-champagne-cream/40 bg-[#1B0812] shadow-inner">
        <canvas
          ref={canvasRef}
          width={LOGICAL_W}
          height={LOGICAL_H}
          className="w-full aspect-[2/1] block"
        />

        {phase !== 'PLAYING' && (
          <div className="absolute inset-0 bg-[#1B0812]/80 backdrop-blur-xs flex flex-col items-center justify-center p-4 text-center gap-3">
            {phase === 'TITLE' && (
              <>
                <span className="px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm">
                  Lompati Pipa &amp; Kumpulkan Koin
                </span>
                <h4 className="font-headline text-headline-lg text-on-glass-surface">
                  Super Atelier Bros
                </h4>
                <p className="font-body text-body-md text-on-glass-surface/85 max-w-md text-pretty">
                  Sundul kotak (?) untuk koin &amp; jamur power-up, injak musuh dari atas, dan capai bendera istana!
                </p>
                <button
                  type="button"
                  onClick={startNewGame}
                  className="px-6 py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg shadow-lg hover:opacity-95"
                >
                  Mulai Petualangan
                </button>
              </>
            )}

            {phase === 'PAUSED' && (
              <>
                <h4 className="font-headline text-headline-lg text-on-glass-surface">Permainan Dijeda</h4>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPhase('PLAYING')}
                    className="px-5 py-2 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg"
                  >
                    Lanjutkan
                  </button>
                  <button
                    type="button"
                    onClick={startNewGame}
                    className="px-5 py-2 rounded-full bg-on-glass-surface/15 text-on-glass-surface font-body text-label-lg"
                  >
                    Ulangi
                  </button>
                </div>
              </>
            )}

            {phase === 'STAGE_CLEAR' && (
              <>
                <span className="px-3 py-1 rounded-full bg-emerald-400 text-emerald-950 font-body text-label-sm font-semibold">
                  STAGE {hud.stage} SELESAI!
                </span>
                <h4 className="font-headline text-headline-lg text-champagne-cream">
                  Skor Sementara: {hud.score}
                </h4>
                <button
                  type="button"
                  onClick={startNextStage}
                  className="px-6 py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg shadow-lg"
                >
                  Lanjut ke Stage {hud.stage + 1} →
                </button>
              </>
            )}

            {phase === 'GAME_OVER' && (
              <>
                <span className="px-3 py-1 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm">
                  GAME OVER
                </span>
                <h4 className="font-headline text-headline-lg text-on-glass-surface">
                  Skor Akhir: {hud.score}
                </h4>
                <button
                  type="button"
                  onClick={startNewGame}
                  className="px-6 py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg shadow-lg"
                >
                  Main Lagi
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* On-Screen Mobile Arcade Controls + Desktop Keyboard Legend */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 max-w-4xl mx-auto w-full pt-1">
        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-start touch-none select-none">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onPointerDown={() => {
                keysRef.current.left = true;
              }}
              onPointerUp={() => {
                keysRef.current.left = false;
              }}
              onPointerLeave={() => {
                keysRef.current.left = false;
              }}
              onPointerCancel={() => {
                keysRef.current.left = false;
              }}
              aria-label="Jalan Kiri"
              className="w-14 h-12 rounded-xl bg-on-glass-surface/15 active:bg-champagne-cream active:text-on-champagne-cream flex items-center justify-center border border-on-glass-surface/20"
            >
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <button
              type="button"
              onPointerDown={() => {
                keysRef.current.right = true;
              }}
              onPointerUp={() => {
                keysRef.current.right = false;
              }}
              onPointerLeave={() => {
                keysRef.current.right = false;
              }}
              onPointerCancel={() => {
                keysRef.current.right = false;
              }}
              aria-label="Jalan Kanan"
              className="w-14 h-12 rounded-xl bg-on-glass-surface/15 active:bg-champagne-cream active:text-on-champagne-cream flex items-center justify-center border border-on-glass-surface/20"
            >
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>

          <button
            type="button"
            onPointerDown={() => triggerJump()}
            onPointerUp={() => {
              keysRef.current.jump = false;
            }}
            onPointerLeave={() => {
              keysRef.current.jump = false;
            }}
            onPointerCancel={() => {
              keysRef.current.jump = false;
            }}
            className="px-6 h-12 rounded-xl bg-champagne-cream text-on-champagne-cream active:scale-95 font-body text-label-lg shadow-md flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              arrow_upward
            </span>
            <span>LOMPAT</span>
          </button>
        </div>

        <p className="font-body text-label-sm text-on-glass-surface/75 text-center sm:text-right">
          Keyboard: A / D atau ← / → untuk bergerak · Spasi / W untuk lompat
        </p>
      </div>
    </div>
  );
}
