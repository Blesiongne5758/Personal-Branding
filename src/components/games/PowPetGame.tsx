import React, { useCallback, useEffect, useRef, useState } from 'react';
import { gameAudio } from './gameAudio';

type RoomTab = 'kitchen' | 'bath' | 'bedroom' | 'play';
type AccessoryId = 'none' | 'crown' | 'ribbon' | 'glasses' | 'hat';

interface PowSave {
  hunger: number;
  hygiene: number;
  energy: number;
  happiness: number;
  coins: number;
  xp: number;
  level: number;
  accessory: AccessoryId;
  unlocked: AccessoryId[];
}

interface FallingDrop {
  id: number;
  x: number;
  y: number;
  kind: 'coin' | 'star' | 'boot';
  speed: number;
}

const STORAGE_KEY = 'bunawan_pow_pet_v1';

const INITIAL_POW: PowSave = {
  hunger: 82,
  hygiene: 86,
  energy: 90,
  happiness: 84,
  coins: 60,
  xp: 20,
  level: 1,
  accessory: 'none',
  unlocked: ['none'],
};

const FOODS = [
  { id: 'strawberry', name: 'Stroberi', icon: '🍓', cost: 0, hunger: 16, happy: 6, xp: 10 },
  { id: 'cupcake', name: 'Cupcake', icon: '🧁', cost: 12, hunger: 26, happy: 14, xp: 18 },
  { id: 'bento', name: 'Bento', icon: '🍱', cost: 20, hunger: 42, happy: 12, xp: 24 },
  { id: 'matcha', name: 'Matcha', icon: '🍵', cost: 15, hunger: 18, happy: 20, xp: 18 },
];

const ACCESSORIES: Array<{ id: AccessoryId; label: string; icon: string; price: number }> = [
  { id: 'none', label: 'Polos', icon: '✨', price: 0 },
  { id: 'crown', label: 'Mahkota', icon: '👑', price: 40 },
  { id: 'ribbon', label: 'Pita Pink', icon: '🎀', price: 25 },
  { id: 'glasses', label: 'Kacamata', icon: '🕶️', price: 35 },
  { id: 'hat', label: 'Topi Sihir', icon: '🎩', price: 50 },
];

function loadPow(): PowSave {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return { ...INITIAL_POW, ...(JSON.parse(raw) as Partial<PowSave>) };
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_POW;
}

export function PowPetGame() {
  const [pet, setPet] = useState<PowSave>(loadPow);
  const [room, setRoom] = useState<RoomTab>('kitchen');
  const [sleeping, setSleeping] = useState(false);
  const [soapy, setSoapy] = useState(0);
  const [reaction, setReaction] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  // Mini-game (Catch Coins) state
  const [miniActive, setMiniActive] = useState(false);
  const [miniTime, setMiniTime] = useState(20);
  const [miniScore, setMiniScore] = useState(0);
  const [powX, setPowX] = useState(50);
  const [drops, setDrops] = useState<FallingDrop[]>([]);
  const powXRef = useRef(50);
  const dropsRef = useRef<FallingDrop[]>([]);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pet));
    } catch {
      // ignore storage failure
    }
  }, [pet]);

  useEffect(() => {
    powXRef.current = powX;
  }, [powX]);

  const showBubble = useCallback((msg: string) => {
    setReaction(msg);
  }, []);

  useEffect(() => {
    if (!reaction) return;
    const t = window.setTimeout(() => setReaction(null), 1600);
    return () => window.clearTimeout(t);
  }, [reaction]);

  // Passive pet needs tick & sleep regen
  useEffect(() => {
    const timer = window.setInterval(() => {
      setPet((prev) => {
        if (sleeping) {
          return {
            ...prev,
            energy: Math.min(100, prev.energy + 6),
            hunger: Math.max(5, prev.hunger - 1),
          };
        }
        return {
          ...prev,
          hunger: Math.max(0, prev.hunger - 1),
          hygiene: Math.max(0, prev.hygiene - 1),
          energy: Math.max(0, prev.energy - 1),
          happiness: Math.max(0, prev.happiness - 1),
        };
      });
    }, 3500);
    return () => window.clearInterval(timer);
  }, [sleeping]);

  const grantProgress = (prev: PowSave, addXp: number): { xp: number; level: number } => {
    const totalXp = prev.xp + addXp;
    const needed = prev.level * 100;
    if (totalXp >= needed) {
      return { xp: totalXp - needed, level: prev.level + 1 };
    }
    return { xp: totalXp, level: prev.level };
  };

  const feedPow = (food: (typeof FOODS)[number]) => {
    if (sleeping) setSleeping(false);
    if (pet.coins < food.cost) {
      showBubble('Koin kurang! Main dulu yuk!');
      gameAudio.mismatch(muted);
      return;
    }
    setPet((prev) => {
      const prog = grantProgress(prev, food.xp);
      return {
        ...prev,
        coins: prev.coins - food.cost,
        hunger: Math.min(100, prev.hunger + food.hunger),
        happiness: Math.min(100, prev.happiness + food.happy),
        xp: prog.xp,
        level: prog.level,
      };
    });
    gameAudio.coin(muted);
    showBubble(`Nyam! ${food.name} enak!`);
  };

  const scrubSoap = () => {
    if (sleeping) setSleeping(false);
    setSoapy((s) => Math.min(3, s + 1));
    gameAudio.bubble(muted);
    showBubble('Busa sabun melimpah!');
  };

  const rinseShower = () => {
    if (sleeping) setSleeping(false);
    const bonus = soapy > 0 ? 35 : 15;
    setSoapy(0);
    setPet((prev) => {
      const prog = grantProgress(prev, 18);
      return {
        ...prev,
        hygiene: Math.min(100, prev.hygiene + bonus),
        happiness: Math.min(100, prev.happiness + 8),
        xp: prog.xp,
        level: prog.level,
      };
    });
    gameAudio.match(muted, 1);
    showBubble('Segar & wangi!');
  };

  const petPow = () => {
    if (sleeping) setSleeping(false);
    setPet((prev) => ({
      ...prev,
      happiness: Math.min(100, prev.happiness + 6),
      coins: prev.coins + 1,
    }));
    gameAudio.select(muted);
    showBubble('Pow senang banget! ♥');
  };

  const selectAccessory = (acc: (typeof ACCESSORIES)[number]) => {
    if (pet.unlocked.includes(acc.id)) {
      setPet((prev) => ({ ...prev, accessory: acc.id }));
      gameAudio.select(muted);
      return;
    }
    if (pet.coins < acc.price) {
      showBubble(`Butuh ${acc.price} koin untuk ${acc.label}`);
      gameAudio.mismatch(muted);
      return;
    }
    setPet((prev) => ({
      ...prev,
      coins: prev.coins - acc.price,
      accessory: acc.id,
      unlocked: [...prev.unlocked, acc.id],
    }));
    gameAudio.win(muted);
    showBubble(`${acc.label} terpasang!`);
  };

  // Coin Catch Mini-Game Loop
  const startMiniGame = () => {
    if (sleeping) setSleeping(false);
    setMiniScore(0);
    setMiniTime(20);
    dropsRef.current = [];
    setDrops([]);
    setPowX(50);
    setMiniActive(true);
  };

  useEffect(() => {
    if (!miniActive) return;
    let remaining = 20;
    const countdown = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        setMiniTime(0);
        setMiniActive(false);
        dropsRef.current = [];
        setDrops([]);
        gameAudio.win(mutedRef.current);
      } else {
        setMiniTime(remaining);
      }
    }, 1000);

    const spawner = window.setInterval(() => {
      const roll = Math.random();
      const kind: FallingDrop['kind'] = roll < 0.62 ? 'coin' : roll < 0.84 ? 'star' : 'boot';
      const nextDrops = [
        ...dropsRef.current.slice(-14),
        {
          id: Date.now() + Math.random(),
          x: 10 + Math.random() * 80,
          y: -6,
          kind,
          speed: kind === 'star' ? 2.8 : 2.1,
        },
      ];
      dropsRef.current = nextDrops;
      setDrops(nextDrops);
    }, 520);

    const tick = window.setInterval(() => {
      const next: FallingDrop[] = [];
      let scoreDelta = 0;
      let coinDelta = 0;
      let bootHits = 0;

      for (const d of dropsRef.current) {
        const ny = d.y + d.speed;
        const hit = ny >= 74 && ny <= 92 && Math.abs(d.x - powXRef.current) < 13;
        if (hit) {
          if (d.kind === 'boot') {
            bootHits += 1;
            scoreDelta -= 3;
          } else {
            const pts = d.kind === 'star' ? 5 : 2;
            scoreDelta += pts;
            coinDelta += pts;
          }
          continue;
        }
        if (ny < 102) next.push({ ...d, y: ny });
      }

      dropsRef.current = next;
      setDrops(next);

      if (bootHits > 0) {
        gameAudio.mismatch(mutedRef.current);
      }
      if (coinDelta > 0) {
        gameAudio.coin(mutedRef.current);
      }
      if (scoreDelta !== 0) {
        setMiniScore((s) => Math.max(0, s + scoreDelta));
      }
      if (coinDelta > 0) {
        setPet((p) => {
          const prog = grantProgress(p, coinDelta * 2);
          return {
            ...p,
            coins: p.coins + coinDelta,
            happiness: Math.min(100, p.happiness + 3),
            energy: Math.max(5, p.energy - 1),
            xp: prog.xp,
            level: prog.level,
          };
        });
      }
    }, 45);

    return () => {
      window.clearInterval(countdown);
      window.clearInterval(spawner);
      window.clearInterval(tick);
    };
  }, [miniActive]);

  const activeAccIcon = ACCESSORIES.find((a) => a.id === pet.accessory)?.icon;
  const moodLabel = sleeping
    ? 'Sedang Tidur Nyenyak 💤'
    : pet.hunger < 25
      ? 'Lapar! Beri Makan'
      : pet.hygiene < 30
        ? 'Kotor! Saatnya Mandi'
        : pet.energy < 25
          ? 'Mengantuk...'
          : 'Ceria & Sehat ✨';

  return (
    <div className="rounded-2xl bg-glass-surface text-on-glass-surface p-3.5 md:p-5 border border-champagne-cream/30 shadow-xl flex flex-col gap-3.5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-body text-label-sm text-champagne-cream">Virtual Pet Care</p>
          <h3 className="font-headline text-headline-md text-on-glass-surface">
            Pow Atelier Pet · Lv.{pet.level}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm tabular-nums font-semibold">
            🪙 {pet.coins} Koin
          </span>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'}
            className="w-8 h-8 rounded-full bg-on-glass-surface/15 flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              {muted ? 'volume_off' : 'volume_up'}
            </span>
          </button>
        </div>
      </div>

      {/* 4 Needs Bars */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { label: 'Lapar', val: pet.hunger, color: 'bg-amber-400', icon: '🍽️' },
          { label: 'Bersih', val: pet.hygiene, color: 'bg-sky-400', icon: '🫧' },
          { label: 'Energi', val: pet.energy, color: 'bg-emerald-400', icon: '⚡' },
          { label: 'Bahagia', val: pet.happiness, color: 'bg-pink-400', icon: '💖' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl bg-on-glass-surface/10 border border-on-glass-surface/15 px-3 py-2 flex flex-col gap-1"
          >
            <div className="flex items-center justify-between font-body text-label-sm">
              <span>
                {stat.icon} {stat.label}
              </span>
              <span className="tabular-nums">{stat.val}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-black/30 overflow-hidden">
              <div className={`h-full rounded-full transition-all ${stat.color}`} style={{ width: `${stat.val}%` }} />
            </div>
          </div>
        ))}
      </div>

      {/* Room Switcher */}
      <div className="grid grid-cols-4 gap-1.5 p-1 rounded-full bg-black/25 max-w-xl mx-auto w-full">
        {(
          [
            { id: 'kitchen', label: 'Dapur', icon: 'restaurant' },
            { id: 'bath', label: 'Mandi', icon: 'bathtub' },
            { id: 'bedroom', label: 'Tidur', icon: 'bedtime' },
            { id: 'play', label: 'Main', icon: 'sports_esports' },
          ] as Array<{ id: RoomTab; label: string; icon: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setRoom(t.id);
              if (t.id !== 'play') setMiniActive(false);
            }}
            className={`py-1.5 px-2 rounded-full font-body text-label-sm inline-flex items-center justify-center gap-1 transition-colors ${
              room === t.id
                ? 'bg-champagne-cream text-on-champagne-cream shadow-sm'
                : 'text-on-glass-surface/80 hover:text-on-glass-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              {t.icon}
            </span>
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Main Pet Stage */}
      <div
        onPointerMove={(e) => {
          if (!miniActive) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * 100;
          setPowX(Math.max(10, Math.min(90, relX)));
        }}
        className={`relative w-full max-w-2xl mx-auto h-64 sm:h-72 rounded-2xl border border-champagne-cream/30 overflow-hidden flex flex-col items-center justify-center transition-colors select-none touch-none ${
          sleeping
            ? 'bg-gradient-to-b from-[#110824] to-[#26123B]'
            : room === 'bath'
              ? 'bg-gradient-to-b from-[#1C4E68] to-[#133247]'
              : room === 'play'
                ? 'bg-gradient-to-b from-[#2E1040] to-[#4A142C]'
                : 'bg-gradient-to-b from-[#5E2140] to-[#3B1024]'
        }`}
      >
        {/* Top mood pill */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
          <span className="px-3 py-1 rounded-full bg-black/35 text-champagne-cream font-body text-label-sm">
            {moodLabel}
          </span>
          {miniActive && (
            <span className="px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold tabular-nums">
              ⏱ {miniTime}s · +{miniScore} 🪙
            </span>
          )}
        </div>

        {/* Mini-Game Falling Drops */}
        {miniActive &&
          drops.map((d) => (
            <span
              key={d.id}
              className="absolute text-2xl pointer-events-none -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${d.x}%`, top: `${d.y}%` }}
            >
              {d.kind === 'coin' ? '🪙' : d.kind === 'star' ? '⭐' : '🥾'}
            </span>
          ))}

        {/* Reaction speech bubble */}
        {reaction && (
          <div className="absolute top-12 px-3.5 py-1 rounded-full bg-white text-[#2B0A1A] font-body text-label-sm font-semibold shadow-lg animate-bounce z-20">
            {reaction}
          </div>
        )}

        {/* Pow Character */}
        <button
          type="button"
          onClick={petPow}
          aria-label="Elus Pow"
          style={
            miniActive
              ? { position: 'absolute', bottom: '14px', left: `${powX}%`, transform: 'translateX(-50%)' }
              : undefined
          }
          className="relative group focus:outline-none transition-transform active:scale-95"
        >
          {/* Accessory */}
          {activeAccIcon && pet.accessory !== 'none' && pet.accessory !== 'glasses' && (
            <span className="absolute -top-8 left-1/2 -translate-x-1/2 text-3xl drop-shadow">
              {activeAccIcon}
            </span>
          )}

          {/* Squishy Pow Body */}
          <div
            className={`relative w-32 h-28 rounded-t-[60px] rounded-b-[42px] border-4 shadow-2xl flex flex-col items-center justify-center transition-all ${
              sleeping ? 'scale-95' : 'animate-[bounce_3s_ease-in-out_infinite]'
            }`}
            style={{
              background: 'radial-gradient(circle at 35% 28%, #FCE7C8, #D9A76A 78%)',
              borderColor: '#7C4A21',
            }}
          >
            {/* Mud spots when dirty */}
            {pet.hygiene < 45 && (
              <>
                <span className="absolute bottom-3 left-4 w-4 h-3 rounded-full bg-amber-950/60" />
                <span className="absolute top-10 right-3 w-3 h-3 rounded-full bg-amber-950/55" />
              </>
            )}

            {/* Soap bubbles when scrubbing */}
            {soapy > 0 && (
              <div className="absolute -inset-2 pointer-events-none flex flex-wrap justify-between opacity-90">
                <span className="text-xl">🫧</span>
                <span className="text-2xl">🫧</span>
                <span className="text-xl">🫧</span>
              </div>
            )}

            {/* Eyes */}
            {pet.accessory === 'glasses' ? (
              <span className="text-3xl leading-none mt-1">🕶️</span>
            ) : (
              <div className="flex items-center gap-6 mt-1">
                {sleeping ? (
                  <>
                    <span className="w-5 h-1 rounded-full bg-[#3A1D0A]" />
                    <span className="w-5 h-1 rounded-full bg-[#3A1D0A]" />
                  </>
                ) : (
                  <>
                    <div className="w-5 h-5 rounded-full bg-white border-2 border-[#3A1D0A] flex items-center justify-center">
                      <div className="w-2.5 h-2.5 rounded-full bg-[#1F1209]" />
                    </div>
                    <div className="w-5 h-5 rounded-full bg-white border-2 border-[#3A1D0A] flex items-center justify-center">
                      <div className="w-2.5 h-2.5 rounded-full bg-[#1F1209]" />
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Mouth */}
            <div
              className={`mt-2 ${
                pet.happiness >= 55 && !sleeping
                  ? 'w-7 h-3.5 border-b-4 border-[#3A1D0A] rounded-b-full'
                  : 'w-4 h-2 rounded-full bg-[#3A1D0A]/80'
              }`}
            />
          </div>
        </button>

        {/* Mini-game quick arrow buttons */}
        {miniActive && (
          <div className="absolute bottom-3 inset-x-3 flex justify-between pointer-events-none">
            <button
              type="button"
              onClick={() => setPowX((x) => Math.max(10, x - 14))}
              className="pointer-events-auto px-3 py-1.5 rounded-full bg-black/45 text-white font-body text-label-sm"
            >
              ◀ Geser
            </button>
            <button
              type="button"
              onClick={() => setPowX((x) => Math.min(90, x + 14))}
              className="pointer-events-auto px-3 py-1.5 rounded-full bg-black/45 text-white font-body text-label-sm"
            >
              Geser ▶
            </button>
          </div>
        )}
      </div>

      {/* Room Action Tray */}
      {room === 'kitchen' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-w-2xl mx-auto w-full">
          {FOODS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => feedPow(f)}
              className="rounded-xl bg-on-glass-surface/10 hover:bg-on-glass-surface/20 border border-on-glass-surface/15 p-2.5 flex items-center gap-2 text-left transition-colors"
            >
              <span className="text-2xl shrink-0">{f.icon}</span>
              <div className="min-w-0">
                <p className="font-body text-label-lg truncate">{f.name}</p>
                <p className="font-body text-label-sm text-champagne-cream">
                  {f.cost === 0 ? 'Gratis' : `${f.cost} 🪙`}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {room === 'bath' && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={scrubSoap}
            className="px-5 py-2.5 rounded-full bg-sky-400 text-sky-950 font-body text-label-lg shadow-md flex items-center gap-2"
          >
            <span>🧽</span>
            <span>Gosok Sabun ({soapy}/3)</span>
          </button>
          <button
            type="button"
            onClick={rinseShower}
            className="px-5 py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg shadow-md flex items-center gap-2"
          >
            <span>🚿</span>
            <span>Bilas Air Bersih</span>
          </button>
        </div>
      )}

      {room === 'bedroom' && (
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSleeping((s) => !s);
              gameAudio.select(muted);
            }}
            className="px-6 py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg shadow-md flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {sleeping ? 'light_mode' : 'bedtime'}
            </span>
            <span>{sleeping ? 'Nyalakan Lampu (Bangunkan)' : 'Matikan Lampu (Tidurkan Pow)'}</span>
          </button>

          {/* Accessories Wardrobe */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
            {ACCESSORIES.map((acc) => {
              const owned = pet.unlocked.includes(acc.id);
              const equipped = pet.accessory === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => selectAccessory(acc)}
                  className={`px-3 py-1 rounded-full font-body text-label-sm border transition-colors ${
                    equipped
                      ? 'bg-champagne-cream text-on-champagne-cream border-champagne-cream'
                      : 'bg-on-glass-surface/10 text-on-glass-surface border-on-glass-surface/20'
                  }`}
                >
                  {acc.icon} {acc.label} {!owned ? `(${acc.price}🪙)` : ''}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {room === 'play' && (
        <div className="flex flex-col items-center gap-2 text-center">
          <p className="font-body text-label-sm text-on-glass-surface/80">
            Geser Pow ke kiri/kanan di arena untuk menangkap 🪙 Koin &amp; ⭐ Bintang sambil menghindari 🥾 Sepatu!
          </p>
          <button
            type="button"
            disabled={miniActive}
            onClick={startMiniGame}
            className="px-6 py-2.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-lg shadow-md disabled:opacity-50"
          >
            {miniActive ? `Bermain (${miniTime}s)...` : 'Main Tangkap Koin (20 Detik)'}
          </button>
        </div>
      )}
    </div>
  );
}
