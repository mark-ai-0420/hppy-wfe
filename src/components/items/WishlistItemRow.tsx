"use client";

import React, { useState } from "react";
import Image from "next/image";
import { WishlistItem, ItemStatus } from "@/types/wishlist";
import {
  ArrowUpRight,
  Star,
  Sparkle,
  Heart,
  LockKey,
  CheckCircle,
} from "@phosphor-icons/react";
import confetti from "canvas-confetti";

interface WishlistItemRowProps {
  item: WishlistItem;
  onUpdateStatus: (id: string, newStatus: ItemStatus) => void;
  onEdit: (item: WishlistItem) => void;
}

export function WishlistItemRow({
  item,
  onUpdateStatus,
  onEdit,
}: WishlistItemRowProps) {
  const [imgError, setImgError] = useState(false);

  const discountPercent =
    item.hasPriceDrop && item.originalPrice > item.currentPrice
      ? Math.round(((item.originalPrice - item.currentPrice) / item.originalPrice) * 100)
      : null;

  const handleStatusCycle = (e: React.MouseEvent) => {
    e.stopPropagation();
    const cycle: Record<ItemStatus, ItemStatus> = {
      idea: "planned",
      planned: "purchased",
      purchased: "delivered",
      delivered: "idea",
    };
    const nextStatus = cycle[item.status];
    if (nextStatus === "purchased") {
      confetti({
        particleCount: 60,
        spread: 60,
        origin: { y: 0.6 },
        colors: ["#f43f5e", "#10b981", "#fbbf24"],
      });
    }
    onUpdateStatus(item.id, nextStatus);
  };

  const priorityIcon = {
    must_have: <Star size={12} weight="fill" className="text-amber-500" />,
    dream_item: <Sparkle size={12} weight="fill" className="text-indigo-500" />,
    nice_to_have: <Heart size={12} weight="fill" className="text-rose-400" />,
  }[item.priority];

  return (
    <div
      onClick={() => onEdit(item)}
      className="group flex items-center justify-between p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700 transition-all cursor-pointer shadow-xs active:scale-[0.99]"
    >
      {/* Left: Thumbnail & Info */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {/* Thumbnail */}
        <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 shrink-0">
          {imgError ? (
            <div className="w-full h-full flex items-center justify-center text-zinc-400">
              <Heart size={20} />
            </div>
          ) : (
            <Image
              src={item.imageUrl}
              alt={item.title}
              fill
              className="object-cover"
              onError={() => setImgError(true)}
              unoptimized
            />
          )}
          {item.isSecret && (
            <div className="absolute top-1 left-1 w-4 h-4 rounded-full bg-rose-500 text-white flex items-center justify-center">
              <LockKey size={10} weight="bold" />
            </div>
          )}
        </div>

        {/* Title & Brand */}
        <div className="min-w-0 pr-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold text-rose-500 uppercase tracking-wider">
              {item.brandVendor}
            </span>
            {priorityIcon}
            {item.occasion && (
              <span className="text-[10px] text-zinc-400 font-medium">
                • {item.occasion}
              </span>
            )}
          </div>

          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-50 truncate">
            {item.title}
          </h4>

          {item.variantNotes ? (
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              {item.variantNotes}
            </p>
          ) : (
            <p className="text-[11px] text-zinc-400 capitalize">
              Status: {item.status}
            </p>
          )}
        </div>
      </div>

      {/* Right: Pricing & Quick Actions */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="text-right">
          <div className="font-mono text-sm font-bold text-zinc-900 dark:text-zinc-50">
            {item.currency}
            {item.currentPrice.toLocaleString()}
          </div>
          {discountPercent !== null && discountPercent > 0 ? (
            <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
              -{discountPercent}%
            </div>
          ) : (
            <button
              type="button"
              onClick={handleStatusCycle}
              className="text-[10px] text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 flex items-center gap-0.5"
              title="Cycle status"
            >
              <CheckCircle size={10} weight="bold" />
              <span>{item.status}</span>
            </button>
          )}
        </div>

        {/* Quick Direct Link */}
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="p-2 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white active:scale-90 transition-transform"
          title="Open product link"
        >
          <ArrowUpRight size={14} weight="bold" />
        </a>
      </div>
    </div>
  );
}
