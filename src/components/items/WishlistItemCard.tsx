"use client";

import React, { useState } from "react";
import Image from "next/image";
import { WishlistItem, ItemStatus } from "@/types/wishlist";
import { PriceSparkline } from "@/components/common/PriceSparkline";
import {
  ArrowUpRight,
  Star,
  Sparkle,
  Heart,
  LockKey,
  CheckCircle,
  PencilSimple,
  Trash,
  ArrowsClockwise,
} from "@phosphor-icons/react";
import confetti from "canvas-confetti";

interface WishlistItemCardProps {
  item: WishlistItem;
  onUpdateStatus: (id: string, newStatus: ItemStatus) => void;
  onEdit: (item: WishlistItem) => void;
  onDelete: (id: string) => void;
  onCheckPrice: (item: WishlistItem) => Promise<void>;
}

export function WishlistItemCard({
  item,
  onUpdateStatus,
  onEdit,
  onDelete,
  onCheckPrice,
}: WishlistItemCardProps) {
  const [imageError, setImageError] = useState(false);
  const [isCheckingPrice, setIsCheckingPrice] = useState(false);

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
      // Celebrate gift purchase!
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ["#f43f5e", "#10b981", "#fbbf24", "#60a5fa"],
      });
    }
    onUpdateStatus(item.id, nextStatus);
  };

  const handlePriceRecheck = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsCheckingPrice(true);
    try {
      await onCheckPrice(item);
    } finally {
      setIsCheckingPrice(false);
    }
  };

  const priorityMeta = {
    must_have: {
      label: "Must-Have",
      color: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
      icon: <Star size={12} weight="fill" />,
    },
    dream_item: {
      label: "Dream Item",
      color: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20",
      icon: <Sparkle size={12} weight="fill" />,
    },
    nice_to_have: {
      label: "Nice-to-Have",
      color: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
      icon: <Heart size={12} weight="fill" />,
    },
  }[item.priority];

  const statusMeta: Record<
    ItemStatus,
    { label: string; bg: string; text: string }
  > = {
    idea: { label: "Idea", bg: "bg-zinc-100 dark:bg-zinc-800", text: "text-zinc-600 dark:text-zinc-400" },
    planned: { label: "Planned 🎯", bg: "bg-blue-500/15", text: "text-blue-600 dark:text-blue-400" },
    purchased: { label: "Purchased 🎉", bg: "bg-emerald-500/15", text: "text-emerald-600 dark:text-emerald-400" },
    delivered: { label: "Delivered 🎁", bg: "bg-purple-500/15", text: "text-purple-600 dark:text-purple-400" },
  };

  return (
    <div className="group relative rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden shadow-xs hover:shadow-md transition-all">
      {/* Product Image Box */}
      <div className="relative aspect-4/3 w-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
        {imageError ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-zinc-400 p-4 text-center">
            <Heart size={32} weight="light" className="mb-2" />
            <span className="text-xs">No image preview available</span>
          </div>
        ) : (
          <Image
            src={item.imageUrl}
            alt={item.title}
            fill
            sizes="(max-width: 640px) 100vw, 420px"
            className="object-cover group-hover:scale-102 transition-transform duration-300"
            onError={() => setImageError(true)}
            unoptimized
          />
        )}

        {/* Top Badges Overlay */}
        <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between pointer-events-none">
          {/* Priority pill */}
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-md border ${priorityMeta.color}`}
          >
            {priorityMeta.icon}
            <span>{priorityMeta.label}</span>
          </span>

          <div className="flex items-center gap-1.5">
            {/* Surprise Gift badge */}
            {item.isSecret && (
              <span className="inline-flex items-center gap-1 px-2 py-0.8 rounded-full text-[10px] font-medium bg-rose-500/90 text-white backdrop-blur-md shadow-xs">
                <LockKey size={11} weight="bold" />
                <span>Secret</span>
              </span>
            )}
            {/* Occasion pill */}
            {item.occasion && (
              <span className="inline-flex items-center px-2 py-0.8 rounded-full text-[10px] font-medium bg-black/60 dark:bg-zinc-800/80 text-white backdrop-blur-md">
                {item.occasion}
              </span>
            )}
          </div>
        </div>

        {/* Live Recheck Button on Image */}
        <button
          onClick={handlePriceRecheck}
          disabled={isCheckingPrice}
          title="Re-check live price"
          className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border border-zinc-200/60 dark:border-zinc-700/60 flex items-center justify-center text-zinc-700 dark:text-zinc-200 active:scale-90 transition-transform shadow-xs"
        >
          <ArrowsClockwise
            size={14}
            className={isCheckingPrice ? "animate-spin text-rose-500" : ""}
          />
        </button>
      </div>

      {/* Card Content Body */}
      <div className="p-4 space-y-3">
        {/* Brand & Title */}
        <div>
          <span className="text-[11px] font-semibold text-rose-500 uppercase tracking-wider">
            {item.brandVendor}
          </span>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 leading-snug line-clamp-2 mt-0.5">
            {item.title}
          </h3>
        </div>

        {/* Variant Notes (Size, Color, etc.) */}
        {item.variantNotes && (
          <div className="px-2.5 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-100 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-300">
            <span className="font-semibold text-zinc-400 dark:text-zinc-500 mr-1.5">Note:</span>
            {item.variantNotes}
          </div>
        )}

        {/* Price & Sparkline Area */}
        <div className="flex items-center justify-between pt-1 border-t border-zinc-100 dark:border-zinc-800/60">
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-lg font-bold text-zinc-900 dark:text-zinc-50">
                {item.currency}
                {item.currentPrice.toLocaleString()}
              </span>

              {discountPercent !== null && discountPercent > 0 && (
                <span className="font-mono text-xs text-zinc-400 line-through">
                  {item.currency}
                  {item.originalPrice.toLocaleString()}
                </span>
              )}
            </div>

            {/* Price Drop Alert Tag */}
            {discountPercent !== null && discountPercent > 0 ? (
              <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                <span>📉 {discountPercent}% Price Drop!</span>
              </div>
            ) : item.targetPrice && item.currentPrice <= item.targetPrice ? (
              <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                🎯 At target price
              </span>
            ) : (
              <span className="text-[10px] text-zinc-400">
                Tracked price
              </span>
            )}
          </div>

          {/* Mini Sparkline Chart */}
          <div className="flex flex-col items-end">
            <PriceSparkline
              history={item.priceHistory}
              currentPrice={item.currentPrice}
              originalPrice={item.originalPrice}
              width={100}
              height={32}
            />
            <span className="text-[9px] text-zinc-400 font-mono mt-0.5">
              Price trend
            </span>
          </div>
        </div>

        {/* Action Controls Footer */}
        <div className="flex items-center justify-between pt-2">
          {/* Status Cycle Button */}
          <button
            onClick={handleStatusCycle}
            type="button"
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium transition-all active:scale-95 ${
              statusMeta[item.status].bg
            } ${statusMeta[item.status].text}`}
            title="Tap to advance status: Idea → Planned → Purchased → Delivered"
          >
            <CheckCircle size={13} weight="bold" />
            <span>{statusMeta[item.status].label}</span>
          </button>

          {/* Edit, Delete & Open Store */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => onEdit(item)}
              type="button"
              className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 active:scale-90"
              title="Edit item notes or price"
            >
              <PencilSimple size={16} />
            </button>

            <button
              onClick={() => onDelete(item.id)}
              type="button"
              className="p-1.5 rounded-full text-zinc-400 hover:text-rose-500 active:scale-90"
              title="Delete from wishlist"
            >
              <Trash size={16} />
            </button>

            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-semibold active:scale-95 transition-all shadow-xs"
            >
              <span>Store</span>
              <ArrowUpRight size={13} weight="bold" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
