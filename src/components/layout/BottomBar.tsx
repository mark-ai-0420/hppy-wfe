"use client";

import React, { useState } from "react";
import { Plus, ArrowsClockwise, Tag } from "@phosphor-icons/react";

interface BottomBarProps {
  onOpenAdd: () => void;
  onRefreshAllPrices: () => Promise<void>;
  totalWishlistValue: number;
  totalSavedFromDrops: number;
  currency?: string;
}

export function BottomBar({
  onOpenAdd,
  onRefreshAllPrices,
  totalWishlistValue,
  totalSavedFromDrops,
  currency = "$",
}: BottomBarProps) {
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await onRefreshAllPrices();
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="fixed bottom-0 inset-x-0 z-30 pointer-events-none pb-safe">
      <div className="max-w-md mx-auto px-4 pb-3">
        {/* Floating pill navigation */}
        <div className="pointer-events-auto flex items-center justify-between p-2 pl-4 pr-3 rounded-full bg-white/90 dark:bg-zinc-900/90 backdrop-blur-2xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-lg shadow-black/5 dark:shadow-black/40">
          {/* Left: Financial / Wishlist Stats */}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-600 dark:text-zinc-300">
              <Tag size={16} weight="bold" />
            </div>
            <div>
              <div className="flex items-baseline gap-1">
                <span className="text-[10px] text-zinc-400 font-medium">Total:</span>
                <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-50">
                  {currency}{totalWishlistValue.toLocaleString()}
                </span>
              </div>
              {totalSavedFromDrops > 0 && (
                <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 leading-none">
                  Saved: {currency}{totalSavedFromDrops.toLocaleString()}
                </div>
              )}
            </div>
          </div>

          {/* Right Controls: Refresh + Center-Right Add (+) FAB */}
          <div className="flex items-center gap-2">
            {/* Sync all prices */}
            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              type="button"
              className="p-2.5 rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 active:scale-90 transition-transform"
              title="Refresh all product prices"
            >
              <ArrowsClockwise
                size={18}
                className={isRefreshing ? "animate-spin text-rose-500" : ""}
              />
            </button>

            {/* Main Add Button */}
            <button
              onClick={onOpenAdd}
              type="button"
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-gradient-to-r from-rose-500 to-rose-600 hover:from-rose-600 hover:to-rose-700 text-white font-semibold text-xs shadow-md shadow-rose-500/30 active:scale-95 transition-all"
            >
              <Plus size={16} weight="bold" />
              <span>Add Link</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
