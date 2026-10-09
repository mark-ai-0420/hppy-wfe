"use client";

import React from "react";
import { PricePoint } from "@/types/wishlist";

interface PriceSparklineProps {
  history: PricePoint[];
  currentPrice: number;
  originalPrice: number;
  width?: number;
  height?: number;
}

export function PriceSparkline({
  history,
  currentPrice,
  originalPrice,
  width = 120,
  height = 36,
}: PriceSparklineProps) {
  // If no or only 1 point, create a 2-point line from original to current
  const points =
    history && history.length > 1
      ? history.map((h) => h.price)
      : [originalPrice, currentPrice];

  const min = Math.min(...points) * 0.95;
  const max = Math.max(...points) * 1.05;
  const range = max - min || 1;

  const padding = 4;
  const usableWidth = width - padding * 2;
  const usableHeight = height - padding * 2;

  const isDropping = currentPrice < originalPrice;
  const strokeColor = isDropping ? "#10b981" : "#71717a";
  const fillColor = isDropping ? "rgba(16, 185, 129, 0.12)" : "rgba(113, 113, 122, 0.08)";

  const coordinates = points.map((p, idx) => {
    const x = padding + (idx / (points.length - 1)) * usableWidth;
    const y = height - padding - ((p - min) / range) * usableHeight;
    return { x, y };
  });

  const pathD = coordinates.reduce((acc, coord, idx) => {
    return idx === 0 ? `M ${coord.x} ${coord.y}` : `${acc} L ${coord.x} ${coord.y}`;
  }, "");

  // Area under curve
  const areaD = `${pathD} L ${coordinates[coordinates.length - 1].x} ${height} L ${coordinates[0].x} ${height} Z`;

  const lastCoord = coordinates[coordinates.length - 1];

  return (
    <div className="flex items-center gap-1.5" title={`Price trend: ${points.map(p => `$${p}`).join(" → ")}`}>
      <svg width={width} height={height} className="overflow-visible">
        <path d={areaD} fill={fillColor} />
        <path
          d={pathD}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Pulsing dot on current price */}
        <circle
          cx={lastCoord.x}
          cy={lastCoord.y}
          r="3"
          fill={strokeColor}
          className="animate-pulse"
        />
      </svg>
    </div>
  );
}
