"use client";

import React, { useState } from "react";
import Image from "next/image";
import { WishlistItem, ItemStatus, PriorityLevel } from "@/types/wishlist";
import {
  X,
  Star,
  Sparkle,
  Heart,
  LockKey,
  ArrowsClockwise,
  Check,
  ArrowUpRight,
  Trash,
} from "@phosphor-icons/react";
import { PriceSparkline } from "@/components/common/PriceSparkline";

interface EditItemModalProps {
  item: WishlistItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (id: string, updates: Partial<WishlistItem>) => void;
  onDelete: (id: string) => void;
  onCheckPrice: (item: WishlistItem) => Promise<void>;
}

export function EditItemModal({
  item,
  isOpen,
  onClose,
  onSave,
  onDelete,
  onCheckPrice,
}: EditItemModalProps) {
  const [prevItemId, setPrevItemId] = useState<string | null>(null);

  const [title, setTitle] = useState(item?.title || "");
  const [price, setPrice] = useState(item ? String(item.currentPrice) : "");
  const [variantNotes, setVariantNotes] = useState(item?.variantNotes || "");
  const [targetPrice, setTargetPrice] = useState(item?.targetPrice ? String(item.targetPrice) : "");
  const [priority, setPriority] = useState<PriorityLevel>(item?.priority || "must_have");
  const [status, setStatus] = useState<ItemStatus>(item?.status || "idea");
  const [occasion, setOccasion] = useState(item?.occasion || "Birthday");
  const [isSecret, setIsSecret] = useState(item?.isSecret || false);
  const [isChecking, setIsChecking] = useState(false);

  // Synchronize during render when item changes (standard React idiom for props-to-state sync)
  if (item && item.id !== prevItemId) {
    setPrevItemId(item.id);
    setTitle(item.title);
    setPrice(String(item.currentPrice));
    setVariantNotes(item.variantNotes || "");
    setTargetPrice(item.targetPrice ? String(item.targetPrice) : "");
    setPriority(item.priority);
    setStatus(item.status);
    setOccasion(item.occasion || "Birthday");
    setIsSecret(item.isSecret);
  }

  if (!isOpen || !item) return null;

  const handleSave = () => {
    const numPrice = parseFloat(price);
    const numTarget = targetPrice ? parseFloat(targetPrice) : undefined;

    onSave(item.id, {
      title: title.trim() || item.title,
      currentPrice: isNaN(numPrice) ? item.currentPrice : numPrice,
      variantNotes: variantNotes.trim() || undefined,
      targetPrice: numTarget,
      priority,
      status,
      occasion,
      isSecret,
    });
    onClose();
  };

  const handleRecheckPrice = async () => {
    setIsChecking(true);
    try {
      await onCheckPrice(item);
    } finally {
      setIsChecking(false);
    }
  };

  const occasions = ["Birthday", "Anniversary", "Christmas", "Valentine's", "Just Because"];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm transition-opacity"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl border-t sm:border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden pb-safe"
      >
        {/* iOS Drag Handle */}
        <div className="w-12 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mt-3 mb-1 sm:hidden" />

        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-100 dark:border-zinc-800">
          <div>
            <span className="text-[11px] font-semibold text-rose-500 uppercase tracking-wider">
              {item.brandVendor}
            </span>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 leading-tight">
              Edit Wish Details
            </h2>
          </div>
          <button
            onClick={onClose}
            type="button"
            className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto px-5 py-4 space-y-4 max-h-[calc(90dvh-130px)]">
          {/* Product Header Card with Image & Sparkline */}
          <div className="flex gap-3 p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800">
            <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-zinc-200 shrink-0">
              <Image
                src={item.imageUrl}
                alt={item.title}
                fill
                className="object-cover"
                unoptimized
              />
            </div>
            <div className="flex-1 min-w-0 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-50 line-clamp-2">
                  {item.title}
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    {item.currency}{item.currentPrice.toLocaleString()}
                  </span>
                  {item.hasPriceDrop && (
                    <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                      Sale active!
                    </span>
                  )}
                </div>
              </div>

              {/* Sparkline & Re-check button */}
              <div className="flex items-center justify-between pt-1">
                <PriceSparkline
                  history={item.priceHistory}
                  currentPrice={item.currentPrice}
                  originalPrice={item.originalPrice}
                  width={80}
                  height={24}
                />
                <button
                  type="button"
                  onClick={handleRecheckPrice}
                  disabled={isChecking}
                  className="inline-flex items-center gap-1 text-[11px] text-rose-500 hover:text-rose-600 font-medium active:scale-95"
                >
                  <ArrowsClockwise size={12} className={isChecking ? "animate-spin" : ""} />
                  <span>Re-check Price</span>
                </button>
              </div>
            </div>
          </div>

          {/* Title input */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
            />
          </div>

          {/* Pricing & Target */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Current Price ({item.currency})
              </label>
              <input
                type="number"
                step="any"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Target Alert Price ($)
              </label>
              <input
                type="number"
                step="any"
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                placeholder="Alert threshold"
                className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
              />
            </div>
          </div>

          {/* Status selector */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Gifting Status
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {(["idea", "planned", "purchased", "delivered"] as ItemStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={`py-2 px-1 text-center rounded-xl text-xs font-medium capitalize transition-all ${
                    status === st
                      ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold shadow-xs"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Priority selector */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Priority
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPriority("must_have")}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs font-medium transition-all ${
                  priority === "must_have"
                    ? "bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-400 font-semibold"
                    : "bg-zinc-50 dark:bg-zinc-800/60 border-zinc-200/80 dark:border-zinc-700/80 text-zinc-600 dark:text-zinc-400"
                }`}
              >
                <Star size={13} weight="fill" />
                <span>Must-Have</span>
              </button>
              <button
                type="button"
                onClick={() => setPriority("dream_item")}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs font-medium transition-all ${
                  priority === "dream_item"
                    ? "bg-indigo-500/15 border-indigo-500/40 text-indigo-700 dark:text-indigo-400 font-semibold"
                    : "bg-zinc-50 dark:bg-zinc-800/60 border-zinc-200/80 dark:border-zinc-700/80 text-zinc-600 dark:text-zinc-400"
                }`}
              >
                <Sparkle size={13} weight="fill" />
                <span>Dream</span>
              </button>
              <button
                type="button"
                onClick={() => setPriority("nice_to_have")}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs font-medium transition-all ${
                  priority === "nice_to_have"
                    ? "bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-400 font-semibold"
                    : "bg-zinc-50 dark:bg-zinc-800/60 border-zinc-200/80 dark:border-zinc-700/80 text-zinc-600 dark:text-zinc-400"
                }`}
              >
                <Heart size={13} weight="fill" />
                <span>Nice</span>
              </button>
            </div>
          </div>

          {/* Occasion */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Occasion
            </label>
            <div className="flex flex-wrap gap-1.5">
              {occasions.map((occ) => (
                <button
                  key={occ}
                  type="button"
                  onClick={() => setOccasion(occ)}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
                    occasion === occ
                      ? "bg-rose-500 text-white shadow-xs"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  {occ}
                </button>
              ))}
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              Variant Notes (Size, Color, Specifics)
            </label>
            <input
              type="text"
              value={variantNotes}
              onChange={(e) => setVariantNotes(e.target.value)}
              placeholder="e.g. Size Small, 14k Gold"
              className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
            />
          </div>

          {/* Surprise Switch */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-rose-500/5 dark:bg-rose-500/10 border border-rose-500/20">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-rose-500 text-white flex items-center justify-center">
                <LockKey size={16} weight="bold" />
              </div>
              <div>
                <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Surprise Gift Mode
                </h4>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Keep hidden until occasion day
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsSecret(!isSecret)}
              className={`w-11 h-6 rounded-full transition-colors relative focus:outline-none ${
                isSecret ? "bg-rose-500" : "bg-zinc-300 dark:bg-zinc-700"
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-xs transform transition-transform ${
                  isSecret ? "translate-x-5.5" : "translate-x-0.5"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Modal Actions Footer */}
        <div className="p-4 border-t border-zinc-100 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-md flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (confirm("Delete this item from wishlist?")) {
                  onDelete(item.id);
                  onClose();
                }
              }}
              className="p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 hover:text-rose-500 active:scale-95"
              title="Delete item"
            >
              <Trash size={16} />
            </button>

            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-semibold active:scale-95"
            >
              <span>Visit</span>
              <ArrowUpRight size={13} weight="bold" />
            </a>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-semibold active:scale-95"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold shadow-md shadow-rose-500/25 active:scale-95 flex items-center gap-1.5"
            >
              <Check size={16} weight="bold" />
              <span>Save Changes</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
