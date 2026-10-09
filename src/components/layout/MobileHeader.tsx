"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Gift,
  Eye,
  EyeSlash,
  SquaresFour,
  ListBullets,
  ShareNetwork,
  Check,
} from "@phosphor-icons/react";
import { FeedViewMode } from "@/types/wishlist";

interface MobileHeaderProps {
  viewMode: FeedViewMode;
  onViewModeChange: (mode: FeedViewMode) => void;
  secretMode: boolean;
  onToggleSecretMode: () => void;
  secretItemCount: number;
}

export function MobileHeader({
  viewMode,
  onViewModeChange,
  secretMode,
  onToggleSecretMode,
  secretItemCount,
}: MobileHeaderProps) {
  const [copied, setCopied] = useState(false);

  const handleShareWithWife = async () => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const wifeUrl = `${origin}/wife`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: "My Wishlist",
          text: "Here is where you can add things you love so I can track prices and gift them! 💝",
          url: wifeUrl,
        });
        return;
      } catch {
        // User cancelled or fallback
      }
    }

    try {
      await navigator.clipboard.writeText(wifeUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard error
    }
  };

  return (
    <header className="sticky top-0 z-30 w-full backdrop-blur-xl bg-[#fbfbfd]/80 dark:bg-black/80 border-b border-zinc-200/60 dark:border-zinc-800/60 transition-colors pt-safe">
      <div className="max-w-md mx-auto px-4 h-14 flex items-center justify-between">
        {/* App Title & Subtitle */}
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-rose-500 to-rose-400 flex items-center justify-center shadow-sm shadow-rose-500/20 text-white">
            <Gift size={18} weight="fill" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 leading-tight">
                Gift Tracker
              </h1>
              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-rose-500/10 text-rose-500">
                Husband
              </span>
            </div>
            <Link
              href="/wife"
              className="text-[11px] font-medium text-zinc-400 hover:text-rose-500 transition-colors"
              title="Preview Her View"
            >
              Preview Her View ↗
            </Link>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5">
          {/* Share with Wife Button */}
          <button
            onClick={handleShareWithWife}
            type="button"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium bg-rose-50 dark:bg-zinc-800/80 text-rose-600 dark:text-rose-300 border border-rose-200/60 dark:border-zinc-700 active:scale-95 transition-all shadow-xs"
            title="Send invite link to your wife"
          >
            {copied ? (
              <>
                <Check size={13} weight="bold" className="text-emerald-500" />
                <span className="text-emerald-600 font-semibold">Copied!</span>
              </>
            ) : (
              <>
                <ShareNetwork size={13} weight="bold" />
                <span>Send to Wife</span>
              </>
            )}
          </button>

          {/* Secret / Surprise Mode Toggle */}
          <button
            onClick={onToggleSecretMode}
            type="button"
            className={`flex items-center gap-1 px-2 py-1.5 rounded-full text-xs font-medium transition-all active:scale-95 ${
              secretMode
                ? "bg-rose-500 text-white shadow-xs"
                : "bg-zinc-100 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-700/80"
            }`}
            title={secretMode ? "Secret Mode Enabled: Showing hidden surprise gifts" : "Secret Mode Off: Surprise gifts hidden"}
          >
            {secretMode ? (
              <Eye size={14} weight="bold" />
            ) : (
              <EyeSlash size={14} weight="regular" />
            )}
            <span className="hidden sm:inline">Secrets</span>
            {secretItemCount > 0 && <span>({secretItemCount})</span>}
          </button>

          {/* View Mode Toggle: Cards vs Compact List */}
          <div className="flex items-center bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-full border border-zinc-200/80 dark:border-zinc-700/80">
            <button
              onClick={() => onViewModeChange("cards")}
              type="button"
              className={`p-1.5 rounded-full transition-all active:scale-95 ${
                viewMode === "cards"
                  ? "bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs"
                  : "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              }`}
              title="Large Image Cards"
              aria-label="Large Image Cards View"
            >
              <SquaresFour size={15} weight={viewMode === "cards" ? "fill" : "regular"} />
            </button>
            <button
              onClick={() => onViewModeChange("list")}
              type="button"
              className={`p-1.5 rounded-full transition-all active:scale-95 ${
                viewMode === "list"
                  ? "bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs"
                  : "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              }`}
              title="Compact Quick List"
              aria-label="Compact List View"
            >
              <ListBullets size={15} weight={viewMode === "list" ? "bold" : "regular"} />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
