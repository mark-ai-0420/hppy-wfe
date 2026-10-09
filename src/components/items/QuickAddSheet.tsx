"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  WishlistItem,
  PriorityLevel,
  ItemStatus,
  ExtractedProduct,
  inferProductType,
} from "@/types/wishlist";
import {
  X,
  Link as LinkIcon,
  Sparkle,
  Star,
  Heart,
  LockKey,
  ArrowsClockwise,
  Check,
  Gift,
} from "@phosphor-icons/react";

interface QuickAddSheetProps {
  isOpen: boolean;
  initialUrl?: string;
  onClose: () => void;
  onItemAdded: (item: Omit<WishlistItem, "id" | "createdAt" | "updatedAt" | "priceHistory" | "hasPriceDrop" | "lastCheckedAt">) => void;
}

export function QuickAddSheet({
  isOpen,
  initialUrl,
  onClose,
  onItemAdded,
}: QuickAddSheetProps) {
  const [url, setUrl] = useState("");
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState("");

  // Extracted/Edited form values
  const [title, setTitle] = useState("");
  const [brandVendor, setBrandVendor] = useState("");
  const [price, setPrice] = useState<string>("");
  const [currency, setCurrency] = useState("$");
  const [imageUrl, setImageUrl] = useState("");
  const [alternativeImages, setAlternativeImages] = useState<string[]>([]);
  const [priority, setPriority] = useState<PriorityLevel>("must_have");
  const [occasion, setOccasion] = useState<string>("Birthday");
  const [variantNotes, setVariantNotes] = useState("");
  const [targetPrice, setTargetPrice] = useState<string>("");
  const [isSecret, setIsSecret] = useState(false);
  const [hasExtracted, setHasExtracted] = useState(false);

  const handleExtract = React.useCallback(async (linkToScrape?: string) => {
    const target = linkToScrape || url;
    if (!target.trim()) return;

    setIsExtracting(true);
    setExtractError("");

    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target }),
      });

      if (!res.ok) {
        throw new Error("Unable to extract metadata from this link.");
      }

      const data: ExtractedProduct = await res.json();
      setTitle(data.title || "");
      setBrandVendor(data.brandVendor || "Store");
      setPrice(data.price !== null ? String(data.price) : "");
      setCurrency(data.currency || "$");
      setImageUrl(data.imageUrl || "");
      setAlternativeImages(data.additionalImages || []);
      setHasExtracted(true);
    } catch (err: unknown) {
      setExtractError(err instanceof Error ? err.message : "Error extracting details. You can still fill it manually.");
      setHasExtracted(true);
    } finally {
      setIsExtracting(false);
    }
  }, [url]);

  React.useEffect(() => {
    if (initialUrl && isOpen) {
      setUrl(initialUrl);
      handleExtract(initialUrl);
    }
  }, [initialUrl, isOpen, handleExtract]);

  if (!isOpen) return null;

  const handlePasteClipboard = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (clipText && (clipText.startsWith("http://") || clipText.startsWith("https://"))) {
        setUrl(clipText);
        handleExtract(clipText);
      }
    } catch {
      // Clipboard access blocked or not supported
    }
  };

  const handleSave = () => {
    if (!title.trim()) {
      setExtractError("Please provide a product title.");
      return;
    }

    const numPrice = parseFloat(price) || 0;
    const numTarget = targetPrice ? parseFloat(targetPrice) : undefined;

    onItemAdded({
      url: url.trim() || "#",
      title: title.trim(),
      brandVendor: brandVendor.trim() || "Store",
      currentPrice: numPrice,
      originalPrice: numPrice,
      currency: currency || "$",
      imageUrl: imageUrl || "https://images.unsplash.com/photo-1549465220-1a8b9238cd48?q=80&w=800&auto=format&fit=crop",
      additionalImages: alternativeImages,
      status: "idea" as ItemStatus,
      priority,
      productType: inferProductType(title.trim(), url.trim()),
      isStarred: priority === "must_have",
      isSecret,
      variantNotes: variantNotes.trim() || undefined,
      targetPrice: numTarget,
      occasion,
    });

    // Reset and close
    setUrl("");
    setTitle("");
    setBrandVendor("");
    setPrice("");
    setImageUrl("");
    setVariantNotes("");
    setTargetPrice("");
    setIsSecret(false);
    setHasExtracted(false);
    onClose();
  };

  const occasions = ["Birthday", "Anniversary", "Christmas", "Valentine's", "Just Because"];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm transition-opacity"
    >
      {/* Bottom Sheet Modal Container */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl border-t sm:border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-200 pb-safe"
      >
        {/* iOS Drag Handle */}
        <div className="w-12 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mt-3 mb-1 sm:hidden" />

        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-100 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center">
              <Gift size={16} weight="fill" />
            </div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
              Add to Her Wishlist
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

        {/* Scrollable Content */}
        <div className="overflow-y-auto px-5 py-4 space-y-4 max-h-[calc(90dvh-120px)]">
          {/* URL Input Bar */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Paste Product Link
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-zinc-400">
                  <LinkIcon size={16} />
                </div>
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://brand.com/product/..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200/80 dark:border-zinc-700/80 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                />
              </div>

              <button
                type="button"
                onClick={() => handleExtract()}
                disabled={isExtracting || !url.trim()}
                className="px-3.5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-semibold transition-all active:scale-95 disabled:opacity-40 shrink-0"
              >
                {isExtracting ? (
                  <span className="flex items-center gap-1.5">
                    <ArrowsClockwise size={14} className="animate-spin text-rose-500" />
                    Fetching...
                  </span>
                ) : (
                  "Extract"
                )}
              </button>
            </div>

            {/* Quick paste helper */}
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400">
              <span>Supports Zara, Sephora, Amazon, Mejuri, Shopify, etc.</span>
              <button
                type="button"
                onClick={handlePasteClipboard}
                className="text-rose-500 hover:underline font-medium"
              >
                Paste from Clipboard
              </button>
            </div>
          </div>

          {extractError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-600 dark:text-rose-400">
              {extractError}
            </div>
          )}

          {/* Extraction Shimmer Loading Indicator */}
          {isExtracting && (
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800 animate-pulse space-y-3">
              <div className="h-4 bg-zinc-200 dark:bg-zinc-700 rounded-md w-3/4" />
              <div className="h-28 bg-zinc-200 dark:bg-zinc-700 rounded-xl w-full" />
              <div className="h-4 bg-zinc-200 dark:bg-zinc-700 rounded-md w-1/3" />
            </div>
          )}

          {/* Extracted Details & Customization (Visible immediately or after extraction) */}
          {(!isExtracting || hasExtracted) && (
            <div className="space-y-4 pt-1">
              {/* Product Preview Box if image found */}
              {imageUrl && (
                <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/70 dark:border-zinc-800">
                  <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-zinc-200 shrink-0">
                    <Image
                      src={imageUrl}
                      alt="Preview"
                      fill
                      className="object-cover"
                      unoptimized
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-rose-500 uppercase tracking-wider">
                      {brandVendor || "Store"}
                    </p>
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                      {title || "Product preview"}
                    </p>
                    <p className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      {currency}{price || "0.00"}
                    </p>
                  </div>
                </div>
              )}

              {/* Title & Brand fields */}
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Product Title *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Croissant Dôme Hoops"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Brand / Store
                  </label>
                  <input
                    type="text"
                    value={brandVendor}
                    onChange={(e) => setBrandVendor(e.target.value)}
                    placeholder="Mejuri"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                  />
                </div>
              </div>

              {/* Price & Currency */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Current Price
                  </label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-3 flex items-center font-mono text-zinc-400 text-xs">
                      {currency}
                    </span>
                    <input
                      type="number"
                      step="any"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="129.99"
                      className="w-full pl-7 pr-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Target Price Alert ($)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={targetPrice}
                    onChange={(e) => setTargetPrice(e.target.value)}
                    placeholder="e.g. 100"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                  />
                </div>
              </div>

              {/* Priority Selector */}
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Priority Level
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

              {/* Occasion Tags */}
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Occasion / Event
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
                          : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                      }`}
                    >
                      {occ}
                    </button>
                  ))}
                </div>
              </div>

              {/* Variant Notes (Size, Color, Specifics) */}
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Variant Notes (Size, Color, Model)
                </label>
                <input
                  type="text"
                  value={variantNotes}
                  onChange={(e) => setVariantNotes(e.target.value)}
                  placeholder="e.g. Size Small, 14k Gold, Almond Milk shade"
                  className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                />
              </div>

              {/* Secret / Surprise Toggle Switch */}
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
                      Hide from regular view to keep it a secret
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
          )}
        </div>

        {/* Modal Action Bar */}
        <div className="p-4 border-t border-zinc-100 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-md flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-semibold active:scale-98 transition-all"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!title.trim() && !url.trim()}
            className="flex-2 py-3 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold shadow-md shadow-rose-500/25 active:scale-98 transition-all flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Check size={16} weight="bold" />
            <span>Save to Wishlist</span>
          </button>
        </div>
      </div>
    </div>
  );
}
