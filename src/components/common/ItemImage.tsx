"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { ProductType, PRODUCT_TYPES } from "@/types/wishlist";

interface ItemImageProps {
  src?: string;
  alt: string;
  productType?: ProductType;
  fill?: boolean;
  className?: string;
  sizes?: string;
  priority?: boolean;
}

export function ItemImage({
  src,
  alt,
  productType = "other",
  fill = true,
  className = "object-cover",
  sizes,
  priority,
}: ItemImageProps) {
  const [hasError, setHasError] = useState(false);

  // Reset error state if the image source changes
  useEffect(() => {
    setHasError(false);
  }, [src]);

  const typeMeta = PRODUCT_TYPES.find((pt) => pt.id === productType) || PRODUCT_TYPES[6];

  if (!src || hasError) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#FAF8F5] border border-[#EAE6DF] p-4 text-center select-none">
        <div className="w-10 h-10 rounded-full bg-white border border-[#EAE6DF] flex items-center justify-center text-lg mb-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          {typeMeta.icon || "🎁"}
        </div>
        <span className="font-serif text-xs text-[#78716C] italic truncate max-w-[90%]">
          {typeMeta.label}
        </span>
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill={fill}
      sizes={sizes}
      priority={priority}
      className={className}
      onError={() => setHasError(true)}
      unoptimized
    />
  );
}
