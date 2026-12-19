import { useEffect, useState } from 'react';
import { Coffee } from 'lucide-react';

interface SmartImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function SmartImage({ src, alt, className = '', fallbackTitle }: SmartImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F4EDE2] to-[#EAE0D0] text-[#665B53] p-4 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Coffee className="w-7 h-7 stroke-[1.5] text-[#B45309]/70 mb-1.5" aria-hidden="true" />
        {fallbackTitle && (
          <span className="text-xs font-medium text-center line-clamp-2 text-[#4D433B]">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
}
