interface FlyToCartOptions {
  sourceEl?: HTMLElement | null;
  imageUrl?: string;
  onArrive?: () => void;
}

function findVisibleCartTarget(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const candidates = Array.from(document.querySelectorAll<HTMLElement>('[data-cart-target="true"]'));
  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return el;
  }
  return null;
}

function bumpCartTarget(target: HTMLElement) {
  target.classList.remove('atelier-cart-bump');
  void target.offsetWidth;
  target.classList.add('atelier-cart-bump');
  window.setTimeout(() => {
    target.classList.remove('atelier-cart-bump');
  }, 500);
}

export function animateFlyToCart({ sourceEl, imageUrl, onArrive }: FlyToCartOptions): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    onArrive?.();
    return;
  }

  const prefersReduced =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const target = findVisibleCartTarget();

  if (prefersReduced || !sourceEl || !target) {
    if (target) bumpCartTarget(target);
    onArrive?.();
    return;
  }

  const srcRect = sourceEl.getBoundingClientRect();
  const dstRect = target.getBoundingClientRect();

  const startSize = Math.min(82, Math.max(52, Math.min(srcRect.width, srcRect.height) * 0.42));
  const startX = srcRect.left + srcRect.width / 2 - startSize / 2;
  const startY = srcRect.top + srcRect.height / 2 - startSize / 2;

  const endSize = 22;
  const endX = dstRect.left + dstRect.width / 2 - endSize / 2;
  const endY = dstRect.top + dstRect.height / 2 - endSize / 2;

  const midX = (startX + endX) / 2;
  const midY = Math.min(startY, endY) - Math.max(70, Math.min(140, Math.abs(startY - endY) * 0.35));

  const flyer = document.createElement('div');
  flyer.setAttribute('aria-hidden', 'true');
  flyer.style.position = 'fixed';
  flyer.style.left = `${startX}px`;
  flyer.style.top = `${startY}px`;
  flyer.style.width = `${startSize}px`;
  flyer.style.height = `${startSize}px`;
  flyer.style.borderRadius = '16px';
  flyer.style.overflow = 'hidden';
  flyer.style.pointerEvents = 'none';
  flyer.style.zIndex = '220';
  flyer.style.border = '2px solid rgba(255,255,255,0.92)';
  flyer.style.boxShadow = '0 14px 30px color-mix(in srgb, var(--color-light-primary) 42%, transparent)';
  flyer.style.background = 'var(--color-light-surface-container-lowest, #ffffff)';
  flyer.style.willChange = 'transform, opacity';

  if (imageUrl) {
    const img = document.createElement('img');
    img.src = imageUrl;
    img.alt = '';
    img.style.width = '100%';
    img.style.height = '100%';
    img.style.objectFit = 'cover';
    flyer.appendChild(img);
  } else {
    flyer.style.background = 'linear-gradient(135deg, var(--color-light-primary), var(--color-champagne-cream))';
  }

  document.body.appendChild(flyer);

  if (typeof flyer.animate !== 'function') {
    document.body.removeChild(flyer);
    bumpCartTarget(target);
    onArrive?.();
    return;
  }

  const dxMid = midX - startX;
  const dyMid = midY - startY;
  const dxEnd = endX - startX;
  const dyEnd = endY - startY;
  const endScale = endSize / startSize;

  const anim = flyer.animate(
    [
      { transform: 'translate3d(0, 0, 0) scale(1) rotate(0deg)', opacity: 1, offset: 0 },
      {
        transform: `translate3d(${dxMid}px, ${dyMid}px, 0) scale(0.72) rotate(-10deg)`,
        opacity: 0.96,
        offset: 0.48,
      },
      {
        transform: `translate3d(${dxEnd}px, ${dyEnd}px, 0) scale(${endScale}) rotate(8deg)`,
        opacity: 0.85,
        offset: 1,
      },
    ],
    {
      duration: 680,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'forwards',
    }
  );

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    if (flyer.parentNode) flyer.parentNode.removeChild(flyer);
    bumpCartTarget(target);
    onArrive?.();
  };

  anim.onfinish = finish;
  window.setTimeout(finish, 780);
}
