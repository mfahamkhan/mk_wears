import React, { useState } from 'react';
import { Shirt } from 'lucide-react';

interface ResilientImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src?: string;
  alt: string;
  fallbackLabel?: string;
  containerClassName?: string;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  alt,
  fallbackLabel,
  className = '',
  containerClassName = '',
  ...rest
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-zinc-100 via-stone-100 to-zinc-200 text-zinc-500 p-4 text-center ${containerClassName} ${className}`}
      >
        <Shirt className="w-7 h-7 stroke-[1.5]" aria-hidden="true" />
        <span className="text-xs font-medium text-zinc-600 line-clamp-2 max-w-[16ch]">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={rest.loading || 'lazy'}
      onError={() => setFailed(true)}
      className={className}
      {...rest}
    />
  );
};
