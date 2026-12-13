import React, { useEffect, useState } from 'react';

interface AtelierImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackIcon?: string;
  loading?: 'lazy' | 'eager';
  decoding?: 'async' | 'sync' | 'auto';
  fetchPriority?: 'high' | 'low' | 'auto';
}

export function AtelierImage({
  src,
  alt,
  className = '',
  fallbackIcon = 'auto_awesome',
  loading = 'lazy',
  decoding = 'async',
  fetchPriority,
}: AtelierImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-glass-surface via-light-primary-container to-light-primary text-champagne-cream p-2 text-center ${className}`}
      >
        <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
          {fallbackIcon}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding={decoding}
      fetchPriority={fetchPriority}
      referrerPolicy="no-referrer"
      draggable={false}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      onError={() => setFailed(true)}
      className={`pointer-events-none select-none ${className}`}
    />
  );
}
