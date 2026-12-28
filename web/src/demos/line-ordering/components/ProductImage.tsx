"use client";

import React, { useState } from "react";

interface ProductImageProps {
  src: string;
  alt: string;
  fallbackGradient?: string;
  className?: string;
  priority?: boolean;
}

export function ProductImage({
  src,
  alt,
  fallbackGradient = "from-linen via-background to-linen",
  className = "w-full h-full object-cover",
}: ProductImageProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError || !src) {
    // No photo yet: the shop's logo (DEMO CHANGE: the sample shop's logo), faint, so the card looks intentional rather than unloaded.
    return (
      <div
        role="img"
        aria-label={alt}
        className={`w-full h-full bg-gradient-to-br ${fallbackGradient} flex items-center justify-center select-none`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/demos/line-ordering/logo.svg" alt="" aria-hidden="true" className="w-1/3 min-w-10 max-w-32 aspect-square rounded-full object-contain opacity-40 sepia" />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
