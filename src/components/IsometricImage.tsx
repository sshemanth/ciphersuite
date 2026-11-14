import { Layers } from 'lucide-react';
import { useEffect, useState } from 'react';

interface IsometricImageProps {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  fallbackLabel?: string;
}

export function IsometricImage({
  src,
  alt,
  className = '',
  imgClassName = 'w-full h-full object-contain',
  fallbackLabel = 'CipherSuite floor',
}: IsometricImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#EDF2F7] to-[#E2E8F0] text-[#0F2A4A] p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Layers className="w-8 h-8 text-[#186777] mb-2" aria-hidden="true" />
        <span className="font-display text-xs font-semibold">{fallbackLabel}</span>
      </div>
    );
  }

  return (
    <div className={`overflow-hidden relative ${className}`}>
      {!loaded && (
        <div
          className="absolute inset-0 bg-[#E2E8F0]/50 animate-pulse rounded"
          aria-hidden="true"
        />
      )}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`${imgClassName} transition-opacity duration-200 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
