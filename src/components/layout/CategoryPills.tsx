"use client";

import React from "react";
import { FilterCategory } from "@/types/wishlist";
import { Sparkle, TrendDown, Star, LockKey, CheckCircle } from "@phosphor-icons/react";

interface CategoryPillsProps {
  activeCategory: FilterCategory;
  onSelectCategory: (cat: FilterCategory) => void;
  priceDropCount: number;
  mustHaveCount: number;
  secretCount: number;
  purchasedCount: number;
  totalCount: number;
}

export function CategoryPills({
  activeCategory,
  onSelectCategory,
  priceDropCount,
  mustHaveCount,
  secretCount,
  purchasedCount,
  totalCount,
}: CategoryPillsProps) {
  const pills: {
    id: FilterCategory;
    label: string;
    count: number;
    icon: React.ReactNode;
    color?: string;
  }[] = [
    {
      id: "all",
      label: "All Wishes",
      count: totalCount,
      icon: <Sparkle size={14} weight={activeCategory === "all" ? "fill" : "regular"} />,
    },
    {
      id: "sales",
      label: "Price Drops",
      count: priceDropCount,
      icon: <TrendDown size={14} weight="bold" />,
      color: "emerald",
    },
    {
      id: "must_have",
      label: "Must-Haves",
      count: mustHaveCount,
      icon: <Star size={14} weight={activeCategory === "must_have" ? "fill" : "regular"} />,
      color: "amber",
    },
    {
      id: "secret",
      label: "Surprise Stash",
      count: secretCount,
      icon: <LockKey size={14} weight={activeCategory === "secret" ? "fill" : "regular"} />,
      color: "rose",
    },
    {
      id: "purchased",
      label: "Purchased",
      count: purchasedCount,
      icon: <CheckCircle size={14} weight={activeCategory === "purchased" ? "fill" : "regular"} />,
    },
  ];

  return (
    <div className="w-full overflow-x-auto no-scrollbar py-3 px-4">
      <div className="flex items-center gap-2 max-w-md mx-auto min-w-max">
        {pills.map((pill) => {
          const isActive = activeCategory === pill.id;
          return (
            <button
              key={pill.id}
              onClick={() => onSelectCategory(pill.id)}
              type="button"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all active:scale-95 ${
                isActive
                  ? pill.color === "emerald"
                    ? "bg-emerald-500 text-white shadow-sm shadow-emerald-500/20"
                    : pill.color === "rose"
                    ? "bg-rose-500 text-white shadow-sm shadow-rose-500/20"
                    : "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-sm"
                  : "bg-zinc-100 dark:bg-zinc-800/90 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/70"
              }`}
            >
              <span>{pill.icon}</span>
              <span>{pill.label}</span>
              {pill.count > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300"
                  }`}
                >
                  {pill.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
