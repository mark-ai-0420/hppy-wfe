"use client";

import React, { useState, useEffect, useMemo } from "react";
import { ItemImage } from "@/components/common/ItemImage";
import {
  WishlistItem,
  ItemStatus,
  PriorityLevel,
  ProductType,
  PRODUCT_TYPES,
  ExtractedProduct,
  inferProductType,
  getCurrencySymbol,
} from "@/types/wishlist";
import {
  Heart,
  Plus,
  Link as LinkIcon,
  Sparkle,
  X,
  Check,
  ArrowsClockwise,
  ArrowUpRight,
  Trash,
  DeviceMobile,
  Star,
  ClipboardText,
  ShareNetwork,
  Sneaker,
  Handbag,
  Diamond,
  TShirt,
  Tag,
} from "@phosphor-icons/react";

const SEQUENTIAL_PATTERNS = [
  // Numbers
  "0123", "1234", "2345", "3456", "4567", "5678", "6789", "7890",
  "9876", "8765", "7654", "6543", "5432", "4321", "3210", "2109",
  // Alphabet ascending
  "abcd", "bcde", "cdef", "defg", "efgh", "fghi", "ghij", "hijk",
  "ijkl", "jklm", "klmn", "lmno", "mnop", "nopq", "opqr", "pqrs",
  "qrst", "rstu", "stuv", "tuvw", "uvwx", "vwxy", "wxyz",
  // Alphabet descending
  "dcba", "edcb", "fedc", "gfed", "hgfe", "ihgf", "jihg", "kjih",
  "lkji", "mlkj", "nmlk", "onml", "ponm", "qpon", "rqpo", "srqp",
  "tsrq", "utsr", "vuts", "wvut", "xwvu", "yxwv", "zyxw",
  // Keyboard walks
  "qwer", "wert", "erty", "rtyu", "tyui", "yuio", "uiop",
  "asdf", "sdfg", "dfgh", "fghj", "ghjk", "hjkl",
  "zxcv", "xcvb", "cvbn", "vbnm",
  // Common keywords
  "password", "welcome", "tracker", "wishlist", "couples",
];

function validateCoupleCode(code: string): string | null {
  const clean = code.trim().toLowerCase();
  if (!clean) return "Please enter a couple code.";
  if (!/^[a-z0-9][a-z0-9_-]{5,49}$/.test(clean)) {
    return "Code must be 6-50 alphanumeric characters (e.g. mark-and-wife or mhhplmv).";
  }
  const reserved = ["default", "none", "null", "admin", "api", "all", "system", "root", "public", "shared"];
  if (reserved.includes(clean)) {
    return `The code '${clean}' is reserved. Please choose another.`;
  }
  for (const seq of SEQUENTIAL_PATTERNS) {
    if (clean.includes(seq)) {
      return "Please choose a more secure, less predictable code.";
    }
  }
  if (/(.)\1{2,}/.test(clean)) {
    return "Please choose a code without repetitive characters.";
  }
  if (/([a-z0-9]{3,})\1+/.test(clean)) {
    return "Please choose a code without repeating patterns.";
  }
  const uniqueChars = new Set(clean.replace(/[-_]/g, "")).size;
  if (uniqueChars < 4) {
    return "Please choose a code with more character variety.";
  }
  return null;
}

export default function WifeMainWishlistPage() {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [showPwaTip, setShowPwaTip] = useState(false);
  const [pwaTab, setPwaTab] = useState<"install" | "share">("install");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>("all");
  const [showCoupleModal, setShowCoupleModal] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);

  // Couple Code & Personalization states
  const [coupleCode, setCoupleCode] = useState<string>("");
  const coupleCodeRef = React.useRef(coupleCode);
  useEffect(() => {
    coupleCodeRef.current = coupleCode;
  }, [coupleCode]);
  const [draftCoupleCode, setDraftCoupleCode] = useState<string>("");
  const [husbandName, setHusbandName] = useState<string>("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [showOnboardingModal, setShowOnboardingModal] = useState(false);
  const [onboardingTab, setOnboardingTab] = useState<"create" | "join">("create");
  const [onboardingCodeInput, setOnboardingCodeInput] = useState("");
  const [onboardingCreatedCode, setOnboardingCreatedCode] = useState<string | null>(null);
  const [onboardingError, setOnboardingError] = useState<string>("");

  // Form states
  const [linkInput, setLinkInput] = useState("");
  const [isExtracting, setIsExtracting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const extractSeqRef = React.useRef(0);
  const [title, setTitle] = useState("");
  const [brandVendor, setBrandVendor] = useState("");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState("$");
  const [imageUrl, setImageUrl] = useState("");
  const [productType, setProductType] = useState<ProductType>("other");
  const [isStarred, setIsStarred] = useState(false);
  const [occasion] = useState("Birthday");
  const [variantNotes, setVariantNotes] = useState("");
  const [availableSizes, setAvailableSizes] = useState<string[]>([]);
  const [extractedOriginalPrice, setExtractedOriginalPrice] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((c) => (c === msg ? null : c));
    }, 3500);
  };

  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchSeqRef = React.useRef(0);

  const fetchWifeItems = React.useCallback(async (codeToUse?: string) => {
    const code = codeToUse !== undefined ? codeToUse : coupleCode;
    const currentSeq = ++fetchSeqRef.current;
    if (!code || !code.trim()) {
      if (currentSeq === fetchSeqRef.current) {
        setItems([]);
        setIsLoading(false);
      }
      return;
    }
    setLoadError(null);
    try {
      const url = `/api/items?role=wife&code=${encodeURIComponent(code)}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        if (currentSeq === fetchSeqRef.current) {
          setItems(data);
          setLoadError(null);
        }
      } else {
        if (currentSeq === fetchSeqRef.current) {
          setLoadError("Failed to load wishlist items from server.");
        }
      }
    } catch (err) {
      console.error("Error loading wife wishlist:", err);
      if (currentSeq === fetchSeqRef.current) {
        setLoadError("Unable to connect to server. Please check your connection.");
      }
    } finally {
      if (currentSeq === fetchSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [coupleCode]);

  // Sync couple code and names on mount, gating fetch until code is resolved
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlCode = params.get("code");
    const storedCode = localStorage.getItem("happywife_couple_code");
    const storedHusband = localStorage.getItem("happywife_husband_name") || "";

    if (urlCode !== null) {
      if (!validateCoupleCode(urlCode)) {
        const active = urlCode.trim().toLowerCase();
        setCoupleCode(active);
        localStorage.setItem("happywife_couple_code", active);
        setShowOnboardingModal(false);
      } else {
        // Explicitly supplied invalid or reserved URL code: do not fall back to old storedCode!
        setCoupleCode("");
        localStorage.removeItem("happywife_couple_code");
        setShowOnboardingModal(true);
      }
    } else if (storedCode) {
      if (!validateCoupleCode(storedCode)) {
        const active = storedCode.trim().toLowerCase();
        setCoupleCode(active);
        setShowOnboardingModal(false);
      } else {
        setCoupleCode("");
        localStorage.removeItem("happywife_couple_code");
        setShowOnboardingModal(true);
      }
    } else {
      // Every user starts with the modal until they create or join a private couple space
      setCoupleCode("");
      setShowOnboardingModal(true);
    }

    if (storedHusband) {
      setHusbandName(storedHusband);
    }
    setIsInitialized(true);
  }, []);

  useEffect(() => {
    if (!isInitialized || !coupleCode) return;
    fetchWifeItems();
    const interval = setInterval(() => fetchWifeItems(), 8000);
    return () => clearInterval(interval);
  }, [isInitialized, coupleCode, fetchWifeItems]);

  const handleExtract = React.useCallback(async (urlToFetch?: string) => {
    const target = urlToFetch || linkInput;
    if (!target.trim()) return;

    const currentSeq = ++extractSeqRef.current;
    setIsExtracting(true);
    setErrorMsg("");

    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target }),
      });

      if (currentSeq !== extractSeqRef.current) return;
      if (!res.ok) throw new Error("Could not extract details.");
      const data: ExtractedProduct = await res.json();

      if (currentSeq !== extractSeqRef.current) return;
      if (typeof data.title === "string") setTitle(data.title.trim());
      else setTitle("");

      if (typeof data.brandVendor === "string") setBrandVendor(data.brandVendor.trim() || "Store");
      else setBrandVendor("Store");

      if (typeof data.price === "number" && Number.isFinite(data.price) && data.price >= 0) {
        setPrice(String(data.price));
      } else {
        setPrice("");
      }

      if (typeof data.originalPrice === "number" && Number.isFinite(data.originalPrice) && data.originalPrice > 0) {
        setExtractedOriginalPrice(data.originalPrice);
      } else {
        setExtractedOriginalPrice(null);
      }

      if (typeof data.currency === "string") setCurrency(getCurrencySymbol(data.currency) || "$");
      if (typeof data.imageUrl === "string") setImageUrl(data.imageUrl);
      if (typeof data.variantNotes === "string") setVariantNotes(data.variantNotes);
      if (Array.isArray(data.availableSizes) && data.availableSizes.length > 0) {
        setAvailableSizes(data.availableSizes);
      } else {
        setAvailableSizes([]);
      }

      const safeTitle = typeof data.title === "string" ? data.title : "";
      const validTypes = ["shoes", "bags", "makeup", "jewelry", "clothing", "fragrance", "other"];
      if (typeof data.productType === "string" && validTypes.includes(data.productType)) {
        setProductType(data.productType as ProductType);
      } else {
        setProductType(inferProductType(safeTitle, target));
      }
    } catch {
      if (currentSeq === extractSeqRef.current) {
        setErrorMsg("Couldn't automatically fetch details. You can enter them below!");
        setProductType(inferProductType(target, target));
      }
    } finally {
      if (currentSeq === extractSeqRef.current) {
        setIsExtracting(false);
      }
    }
  }, [linkInput]);

  // Listen for Web Share Target or external incoming link (?url=... or ?text=...)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const sharedUrl = params.get("url");
    const sharedText = params.get("text");
    const sharedTitle = params.get("title");

    let candidate = "";
    if (sharedUrl && sharedUrl.startsWith("http")) {
      candidate = sharedUrl;
    } else if (sharedText) {
      const match = sharedText.match(/https?:\/\/[^\s]+/i);
      if (match) candidate = match[0];
    } else if (sharedTitle) {
      const match = sharedTitle.match(/https?:\/\/[^\s]+/i);
      if (match) candidate = match[0];
    }

    if (candidate) {
      // Clean query string from browser address bar
      window.history.replaceState({}, "", window.location.pathname);
      setLinkInput(candidate);
      setIsAddOpen(true);
      showToast("✨ Received shared item! Finding product details...");
      handleExtract(candidate);
    }
  }, [handleExtract]);

  const resetAddForm = React.useCallback(() => {
    extractSeqRef.current++;
    setIsExtracting(false);
    setIsAddOpen(false);
    setLinkInput("");
    setTitle("");
    setBrandVendor("");
    setPrice("");
    setCurrency("$");
    setImageUrl("");
    setVariantNotes("");
    setAvailableSizes([]);
    setExtractedOriginalPrice(null);
    setIsStarred(false);
    setProductType("other");
    setErrorMsg("");
  }, []);

  const extractUrlFromText = (text: string): string | null => {
    if (!text) return null;
    const match = text.match(/https?:\/\/[^\s]+/i);
    return match ? match[0] : null;
  };

  const generateRandomCoupleCode = () => {
    const adjectives = [
      "happy", "sweet", "cozy", "golden", "starry", "sunny",
      "lovely", "lucky", "velvet", "blessed", "tender", "warm"
    ];
    const nouns = [
      "hearts", "duo", "spouses", "partners", "nest", "haven",
      "oasis", "bond", "story", "cove", "bloom", "cherish"
    ];
    for (let attempt = 0; attempt < 20; attempt++) {
      const randAdj = adjectives[Math.floor(Math.random() * adjectives.length)];
      const randNoun = nouns[Math.floor(Math.random() * nouns.length)];
      let randHex = "";
      if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
        const arr = new Uint8Array(4);
        window.crypto.getRandomValues(arr);
        randHex = Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
      } else {
        const hexChars = "0123456789abcdef";
        for (let i = 0; i < 8; i++) {
          randHex += hexChars[Math.floor(Math.random() * hexChars.length)];
        }
      }
      const candidate = `${randAdj}-${randNoun}-${randHex}`;
      if (!validateCoupleCode(candidate)) {
        return candidate;
      }
    }
    return "happy-hearts-8f3a2b1c";
  };

  const handleCompleteOnboardingCreate = (code: string) => {
    const clean = code.trim().toLowerCase();
    const err = validateCoupleCode(clean);
    if (err) {
      setOnboardingError(err);
      showToast(err);
      return;
    }
    setOnboardingError("");
    setCoupleCode(clean);
    localStorage.setItem("happywife_couple_code", clean);
    setOnboardingCreatedCode(clean);
    const url = new URL(window.location.href);
    url.searchParams.set("code", clean);
    window.history.replaceState({}, "", url.toString());
    showToast(`✨ Created private space: ${clean}`);
  };

  const handleCompleteOnboardingJoin = (code: string) => {
    const clean = code.trim().toLowerCase();
    const err = validateCoupleCode(clean);
    if (err) {
      setOnboardingError(err);
      showToast(err);
      return;
    }
    setOnboardingError("");
    setCoupleCode(clean);
    localStorage.setItem("happywife_couple_code", clean);
    setShowOnboardingModal(false);
    const url = new URL(window.location.href);
    url.searchParams.set("code", clean);
    window.history.replaceState({}, "", url.toString());
    showToast(`💖 Connected to couple space: ${clean}`);
  };

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const url = extractUrlFromText(linkInput) || linkInput.trim();
    if (url) {
      setLinkInput(url);
      setIsAddOpen(true);
      handleExtract(url);
    } else {
      setIsAddOpen(true);
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      const extracted = extractUrlFromText(clipText);
      if (extracted) {
        setLinkInput(extracted);
        setIsAddOpen(true);
        handleExtract(extracted);
      } else if (clipText && clipText.trim()) {
        const clean = clipText.trim();
        setLinkInput(clean);
        setIsAddOpen(true);
        handleExtract(clean);
      } else {
        showToast("Please copy a product link first!");
      }
    } catch {
      showToast("Tap inside the link box and paste your link.");
    }
  };

  const handleSaveItem = async () => {
    if (isSaving) return;
    if (!title.trim()) {
      setErrorMsg("Please enter a product name.");
      return;
    }

    const numPrice = parseFloat(price) || 0;
    let savedUrl = linkInput.trim() || "#";
    if (savedUrl !== "#" && !savedUrl.startsWith("http://") && !savedUrl.startsWith("https://")) {
      savedUrl = "https://" + savedUrl;
    }

    const activeCodeSnapshot = coupleCode;
    setIsSaving(true);
    try {
      const postUrl = activeCodeSnapshot ? `/api/items?code=${encodeURIComponent(activeCodeSnapshot)}` : "/api/items";
      const res = await fetch(postUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: savedUrl,
          title: title.trim(),
          brandVendor: brandVendor.trim() || "Store",
          productType,
          isStarred,
          currentPrice: numPrice,
          originalPrice:
            extractedOriginalPrice && extractedOriginalPrice > numPrice
              ? extractedOriginalPrice
              : numPrice,
          currency: currency || "$",
          imageUrl:
            imageUrl ||
            "https://images.unsplash.com/photo-1549465220-1a8b9238cd48?q=80&w=800&auto=format&fit=crop",
          status: "idea" as ItemStatus,
          priority: isStarred ? "must_have" : ("nice_to_have" as PriorityLevel),
          isSecret: false,
          variantNotes: variantNotes.trim() || undefined,
          occasion,
        }),
      });

      if (!res.ok) {
        throw new Error("Failed to save item on server");
      }

      if (coupleCodeRef.current !== activeCodeSnapshot) return;

      showToast("💖 Added to your wishlist!");
      fetchWifeItems(activeCodeSnapshot);
      resetAddForm();
    } catch {
      setErrorMsg("Failed to save. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStar = async (item: WishlistItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const newStarred = !item.isStarred;
    const activeCodeSnapshot = coupleCode;

    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, isStarred: newStarred } : i))
    );

    try {
      const patchUrl = activeCodeSnapshot
        ? `/api/items/${item.id}?code=${encodeURIComponent(activeCodeSnapshot)}`
        : `/api/items/${item.id}`;
      const res = await fetch(patchUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isStarred: newStarred,
          priority: newStarred ? "must_have" : "nice_to_have",
        }),
      });

      if (!res.ok) {
        throw new Error("Failed to update item on server");
      }

      // If user switched couple lists during mutation, ignore completion
      if (coupleCodeRef.current !== activeCodeSnapshot) return;

      showToast(newStarred ? "⭐ Favorited as top priority!" : "Removed from top favorites");
      fetchWifeItems(activeCodeSnapshot);
    } catch {
      if (coupleCodeRef.current === activeCodeSnapshot) {
        setItems((prev) =>
          prev.map((i) =>
            i.id === item.id
              ? { ...i, isStarred: !newStarred, priority: !newStarred ? "must_have" : "nice_to_have" }
              : i
          )
        );
        showToast("Error updating favorite status.");
      }
    }
  };

  const handleDeleteItem = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Remove this item from your wishlist?")) {
      const activeCodeSnapshot = coupleCode;

      setItems((prev) => prev.filter((i) => i.id !== id));
      try {
        const deleteUrl = activeCodeSnapshot
          ? `/api/items/${id}?code=${encodeURIComponent(activeCodeSnapshot)}`
          : `/api/items/${id}`;
        const res = await fetch(deleteUrl, { method: "DELETE" });
        if (!res.ok) {
          throw new Error("Failed to delete item on server");
        }

        // If user switched couple lists during deletion, ignore completion
        if (coupleCodeRef.current !== activeCodeSnapshot) return;

        showToast("Removed from wishlist.");
        fetchWifeItems(activeCodeSnapshot);
      } catch {
        if (coupleCodeRef.current === activeCodeSnapshot) {
          fetchWifeItems(activeCodeSnapshot);
          showToast("Failed to delete item.");
        }
      }
    }
  };

  // Filter items by category tab
  const filteredItems = useMemo(() => {
    if (activeTab === "starred") {
      return items.filter((i) => i.isStarred);
    }
    if (activeTab === "all") {
      return items;
    }
    return items.filter((i) => i.productType === activeTab);
  }, [items, activeTab]);

  const starredCount = useMemo(() => items.filter((i) => i.isStarred).length, [items]);
  const commonSizes = ["XS", "S", "M", "L", "6", "6.5", "7", "7.5", "8", "8.5", "9"];

  const getCategoryIcon = (type: ProductType, size = 13) => {
    switch (type) {
      case "shoes":
        return <Sneaker size={size} weight="bold" />;
      case "bags":
        return <Handbag size={size} weight="bold" />;
      case "makeup":
        return <Sparkle size={size} weight="bold" />;
      case "jewelry":
        return <Diamond size={size} weight="bold" />;
      case "clothing":
        return <TShirt size={size} weight="bold" />;
      case "fragrance":
        return <Sparkle size={size} weight="bold" />;
      default:
        return <Tag size={size} weight="bold" />;
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-[100dvh] bg-[#FAF8F5] text-[#1C1917] antialiased pb-24">
      {/* Top Header - Minimalist Editorial */}
      <header className="sticky top-0 z-30 w-full backdrop-blur-xl bg-[#FAF8F5]/90 border-b border-[#EAE6DF] pt-safe">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-[#FDF2F4] text-[#9F2F44] border border-[#F5D0D6] flex items-center justify-center shrink-0">
              <Heart size={16} weight="fill" />
            </div>
            <div>
              <h1 className="font-serif text-xl sm:text-2xl font-normal tracking-tight text-[#1C1917] italic leading-none">
                HappyWife
              </h1>
              <p className="text-[10px] sm:text-[11px] font-sans uppercase tracking-widest text-[#78716C] mt-0.5">
                Her Wishlist Boutique
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Couple Share / Settings Button */}
            <button
              onClick={() => {
                setDraftCoupleCode(coupleCode);
                setShowCoupleModal(true);
              }}
              type="button"
              className="flex items-center gap-1.5 text-xs px-2.5 sm:px-3 py-1.5 rounded-full bg-white border border-[#EAE6DF] hover:border-[#D5D0C7] text-[#1C1917] font-medium active:scale-95 transition-all shadow-none"
              title="Share Couple Link or customize"
            >
              <ShareNetwork size={14} weight="bold" />
              <span className="hidden sm:inline">Couple Link</span>
            </button>

            {/* PWA Install Button */}
            <button
              onClick={() => setShowPwaTip(true)}
              type="button"
              className="flex items-center gap-1.5 text-xs px-2.5 sm:px-3 py-1.5 rounded-full bg-white border border-[#EAE6DF] hover:border-[#D5D0C7] text-[#1C1917] font-medium active:scale-95 transition-all shadow-none"
              title="Save as iPhone/iPad app"
            >
              <DeviceMobile size={14} weight="bold" />
              <span className="hidden sm:inline">Install App</span>
              <span className="sm:hidden">Install</span>
            </button>
          </div>
        </div>
      </header>

      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed top-20 inset-x-0 z-40 flex justify-center px-4 pointer-events-none animate-in fade-in slide-in-from-top-2">
          <div className="px-4 py-2 rounded-full bg-[#1C1917] text-white text-xs font-sans font-medium shadow-sm pointer-events-auto flex items-center gap-1.5">
            <Sparkle size={13} weight="fill" className="text-[#FEF8E7]" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      {/* Hero Paste Bar Section - Editorial White Bento */}
      <section className="max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-8 pb-3">
        <div className="p-5 sm:p-7 rounded-2xl bg-white border border-[#EAE6DF] shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-4">
            <div>
              <h2 className="font-serif text-lg sm:text-xl font-normal text-[#1C1917] tracking-tight">
                What are you wishing for?
              </h2>
              <p className="text-xs sm:text-sm font-sans text-[#78716C] mt-0.5">
                Paste any link from Instagram, Zara, Sephora, Amazon, or boutique shops:
              </p>
            </div>

            <button
              type="button"
              onClick={handlePasteClipboard}
              className="inline-flex items-center gap-1 text-xs text-[#1C1917] hover:text-black font-medium self-start sm:self-auto px-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-[#EAE6DF] hover:bg-[#F2EFE9] active:scale-95 transition-all"
            >
              <ClipboardText size={13} weight="bold" />
              <span>Paste from Clipboard</span>
            </button>
          </div>

          <form onSubmit={handleQuickSubmit} className="flex items-center gap-2 sm:gap-3">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-3.5 flex items-center pointer-events-none text-[#A8A29E]">
                <LinkIcon size={16} />
              </div>
              <input
                type="text"
                inputMode="url"
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData("text");
                  const url = extractUrlFromText(pasted);
                  if (url) {
                    e.preventDefault();
                    setLinkInput(url);
                    setIsAddOpen(true);
                    handleExtract(url);
                  }
                }}
                placeholder="Paste link from Instagram, Zara, Sephora..."
                className="w-full pl-10 pr-4 py-2.5 sm:py-3 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs sm:text-sm text-[#1C1917] placeholder-[#A8A29E] focus:outline-none focus:border-[#1C1917] focus:bg-white transition-all"
              />
            </div>
            <button
              type="submit"
              className="px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-[#1C1917] hover:bg-[#2E2A27] text-white text-xs sm:text-sm font-medium tracking-wide shrink-0 active:scale-98 transition-all flex items-center gap-1.5"
            >
              <Plus size={15} weight="bold" />
              <span>Add Wish</span>
            </button>
          </form>
        </div>
      </section>

      {/* Category Tabs Filter - Clean Muted Pastels */}
      <section className="max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-2">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            onClick={() => setActiveTab("all")}
            type="button"
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all shrink-0 active:scale-95 ${
              activeTab === "all"
                ? "bg-[#1C1917] text-white border border-[#1C1917]"
                : "bg-white text-[#78716C] border border-[#EAE6DF] hover:border-[#D5D0C7]"
            }`}
          >
            All Wishes ({items.length})
          </button>

          <button
            onClick={() => setActiveTab("starred")}
            type="button"
            className={`flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all shrink-0 active:scale-95 ${
              activeTab === "starred"
                ? "bg-[#FEF8E7] text-[#8C6207] border border-[#F2DEAC]"
                : "bg-white text-[#78716C] border border-[#EAE6DF] hover:border-[#D5D0C7]"
            }`}
          >
            <Star size={13} weight="fill" className={activeTab === "starred" ? "text-[#8C6207]" : "text-[#D4AF37]"} />
            <span>Top Favorites ({starredCount})</span>
          </button>

          {PRODUCT_TYPES.map((pt) => {
            const count = items.filter((i) => i.productType === pt.id).length;
            if (count === 0 && activeTab !== pt.id) return null;
            return (
              <button
                key={pt.id}
                onClick={() => setActiveTab(pt.id)}
                type="button"
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all shrink-0 active:scale-95 ${
                  activeTab === pt.id
                    ? "bg-[#FDF2F4] text-[#9F2F44] border border-[#F5D0D6]"
                    : "bg-white text-[#78716C] border border-[#EAE6DF] hover:border-[#D5D0C7]"
                }`}
              >
                <span>{getCategoryIcon(pt.id)}</span>
                <span>{pt.label}</span>
                <span className="text-[10px] opacity-60">({count})</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Wishlist Grid */}
      <main className="max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 flex-1 mt-3">
        {isLoading ? (
          <div className="py-24 flex flex-col items-center justify-center text-[#78716C]">
            <Sparkle size={26} className="animate-spin text-[#9F2F44] mb-2" />
            <p className="font-serif text-sm italic">Loading your wishlist boutique...</p>
          </div>
        ) : loadError ? (
          <div className="py-20 text-center rounded-2xl border border-[#F5D0D6] bg-[#FDF2F4] p-8 my-3">
            <h4 className="font-serif text-lg font-normal text-[#9F2F44]">
              Unable to load wishlist
            </h4>
            <p className="text-xs sm:text-sm font-sans text-[#78716C] mt-1 max-w-sm mx-auto leading-relaxed">
              {loadError}
            </p>
            <button
              type="button"
              onClick={() => {
                setIsLoading(true);
                fetchWifeItems();
              }}
              className="mt-4 px-4 py-2 rounded-xl bg-[#1C1917] hover:bg-[#2E2A27] text-white text-xs font-sans font-medium transition-all"
            >
              Retry
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-20 text-center rounded-2xl border border-dashed border-[#EAE6DF] bg-white p-8 my-3">
            <div className="w-12 h-12 rounded-full bg-[#FAF8F5] text-[#9F2F44] border border-[#EAE6DF] flex items-center justify-center mx-auto mb-3">
              {activeTab === "starred" ? (
                <Star size={22} weight="fill" className="text-[#8C6207]" />
              ) : (
                <Heart size={22} weight="fill" />
              )}
            </div>
            <h4 className="font-serif text-lg font-normal text-[#1C1917]">
              {activeTab === "starred" ? "No top favorites yet" : "No wishes in this category"}
            </h4>
            <p className="text-xs sm:text-sm font-sans text-[#78716C] mt-1 max-w-sm mx-auto leading-relaxed">
              {activeTab === "starred"
                ? `Tap the gold star on any item to highlight the things you love the most for ${husbandName ? husbandName : "your husband"}!`
                : "Whenever you see things you like online, paste the link above to save it!"}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredItems.map((item) => {
              const typeMeta = PRODUCT_TYPES.find((pt) => pt.id === item.productType) || PRODUCT_TYPES[6];

              return (
                <div
                  key={item.id}
                  className={`group flex flex-col justify-between rounded-2xl bg-white border transition-all duration-200 overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.02)] hover:border-[#D5D0C7] ${
                    item.isStarred
                      ? "border-[#E8D49E] ring-1 ring-[#F2DEAC]/60"
                      : "border-[#EAE6DF]"
                  }`}
                >
                  {/* Image container */}
                  <div>
                    <div className="relative aspect-4/3 w-full bg-[#FAF8F5] overflow-hidden">
                      <ItemImage
                        src={item.imageUrl}
                        alt={item.title}
                        productType={item.productType}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 340px"
                        className="object-cover group-hover:scale-102 transition-transform duration-300"
                      />

                      {/* Top Badges Overlay */}
                      <div className="absolute top-3 inset-x-3 flex items-center justify-between pointer-events-none">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] uppercase tracking-wider font-sans font-medium bg-white/95 backdrop-blur-md border border-[#EAE6DF] text-[#78716C]">
                          <span>{getCategoryIcon(item.productType, 12)}</span>
                          <span>{typeMeta.label}</span>
                        </span>

                        <button
                          onClick={(e) => handleToggleStar(item, e)}
                          type="button"
                          className={`pointer-events-auto p-2 rounded-full backdrop-blur-md border transition-all active:scale-90 ${
                            item.isStarred
                              ? "bg-[#FEF8E7] text-[#8C6207] border-[#F2DEAC]"
                              : "bg-white/90 text-[#A8A29E] border-[#EAE6DF] hover:text-[#8C6207]"
                          }`}
                          title={item.isStarred ? "Favorited! Tap to remove star" : "Tap to favorite as top priority"}
                        >
                          <Star size={14} weight={item.isStarred ? "fill" : "bold"} />
                        </button>
                      </div>
                    </div>

                    {/* Card Content Body */}
                    <div className="p-4 sm:p-5 space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[10px] font-sans font-medium uppercase tracking-widest text-[#78716C] truncate">
                          {item.brandVendor}
                        </span>
                        <span className="font-mono text-xs sm:text-sm font-medium text-[#1C1917] shrink-0">
                          {item.currency}{item.currentPrice.toLocaleString()}
                        </span>
                      </div>

                      <h3 className="font-serif text-base sm:text-lg font-normal text-[#1C1917] leading-snug line-clamp-2">
                        {item.title}
                      </h3>

                      {item.variantNotes && (
                        <div className="p-2 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-[11px] font-sans text-[#78716C]">
                          <span className="font-medium text-[#1C1917]">Preference:</span> {item.variantNotes}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Actions Footer */}
                  <div className="p-4 sm:p-5 pt-0 flex items-center justify-between gap-2">
                    <button
                      onClick={(e) => handleDeleteItem(item.id, e)}
                      type="button"
                      className="p-2 rounded-xl text-[#A8A29E] hover:text-[#9F2F44] hover:bg-[#FDF2F4] active:scale-90 transition-colors"
                      title="Remove from wishlist"
                    >
                      <Trash size={15} />
                    </button>

                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EFE9] border border-[#EAE6DF] text-[#1C1917] text-xs font-sans font-medium active:scale-98 transition-all"
                    >
                      <span>Store</span>
                      <ArrowUpRight size={13} weight="bold" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Add Modal - Slide up on Mobile, Centered on Tablet & Desktop */}
      {isAddOpen && (
        <div
          onClick={resetAddForm}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-xs p-0 sm:p-4 transition-opacity"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border-t sm:border border-[#EAE6DF] shadow-xl overflow-hidden pb-safe animate-in slide-in-from-bottom duration-200"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[#EAE6DF]">
              <h3 className="font-serif text-lg font-normal text-[#1C1917] flex items-center gap-2">
                <Heart size={16} weight="fill" className="text-[#9F2F44]" />
                <span>Save to Wishlist</span>
              </h3>
              <button
                onClick={resetAddForm}
                className="p-1 rounded-full text-[#78716C] hover:text-[#1C1917]"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="overflow-y-auto px-5 sm:px-6 py-4 space-y-4 max-h-[calc(92dvh-130px)]">
              {errorMsg && (
                <div className="p-3 rounded-xl bg-[#FDF2F4] border border-[#F5D0D6] text-xs font-sans text-[#9F2F44]">
                  {errorMsg}
                </div>
              )}

              {/* Extraction Preview */}
              {isExtracting ? (
                <div className="p-5 rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] animate-pulse text-center">
                  <ArrowsClockwise size={20} className="animate-spin text-[#9F2F44] mx-auto mb-2" />
                  <p className="font-serif text-xs text-[#78716C] italic">
                    Fetching product details...
                  </p>
                </div>
              ) : (
                imageUrl && (
                  <div className="flex items-center gap-3.5 p-3 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF]">
                    <div className="relative w-16 h-16 rounded-lg overflow-hidden bg-white border border-[#EAE6DF] shrink-0">
                      <ItemImage
                        src={imageUrl}
                        alt="Preview"
                        productType={productType}
                        fill
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-sans font-medium uppercase tracking-wider text-[#78716C]">
                        {brandVendor || "Store"}
                      </p>
                      <p className="font-serif text-sm text-[#1C1917] truncate">
                        {title}
                      </p>
                      <p className="font-mono text-xs font-medium text-[#1C1917]">
                        {currency}{price || "0"}
                      </p>
                    </div>
                  </div>
                )
              )}

              {/* Product Link (Optional) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-sans font-medium text-[#1C1917]">
                    Product Link
                  </label>
                  <button
                    type="button"
                    onClick={handlePasteClipboard}
                    className="inline-flex items-center gap-1 text-[11px] font-sans text-[#78716C] hover:text-[#1C1917]"
                  >
                    <ClipboardText size={12} weight="bold" />
                    <span>Paste Clipboard</span>
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-[#A8A29E]">
                      <LinkIcon size={14} />
                    </div>
                    <input
                      type="text"
                      inputMode="url"
                      value={linkInput}
                      onChange={(e) => setLinkInput(e.target.value)}
                      onPaste={(e) => {
                        const pasted = e.clipboardData.getData("text");
                        const url = extractUrlFromText(pasted);
                        if (url) {
                          e.preventDefault();
                          setLinkInput(url);
                          handleExtract(url);
                        }
                      }}
                      placeholder="Paste link from Instagram, Zara, etc."
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs font-sans text-[#1C1917] placeholder-[#A8A29E] focus:outline-none focus:border-[#1C1917] focus:bg-white transition-all"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const url = extractUrlFromText(linkInput) || linkInput.trim();
                      if (url) handleExtract(url);
                    }}
                    disabled={isExtracting || !linkInput.trim()}
                    className="px-3 py-2 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EFE9] border border-[#EAE6DF] text-xs font-sans font-medium text-[#1C1917] disabled:opacity-40 transition-all shrink-0"
                  >
                    Auto-Fill
                  </button>
                </div>
              </div>

              {/* Product Name */}
              <div>
                <label className="block text-xs font-sans font-medium text-[#1C1917] mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Croissant Dôme Hoops"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs sm:text-sm text-[#1C1917] focus:outline-none focus:border-[#1C1917] focus:bg-white transition-all"
                />
              </div>

              {/* Category / Type Selector */}
              <div>
                <label className="block text-xs font-sans font-medium text-[#1C1917] mb-1.5">
                  Category
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {PRODUCT_TYPES.map((pt) => (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => setProductType(pt.id)}
                      className={`flex items-center gap-1.5 p-2 rounded-xl text-xs font-medium transition-all ${
                        productType === pt.id
                          ? "bg-[#1C1917] text-white border border-[#1C1917]"
                          : "bg-[#FAF8F5] text-[#78716C] border border-[#EAE6DF] hover:bg-[#F2EFE9]"
                      }`}
                    >
                      <span>{getCategoryIcon(pt.id)}</span>
                      <span>{pt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Star / Top Favorite Switch */}
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#FEF8E7] border border-[#F2DEAC]">
                <div className="flex items-center gap-2.5">
                  <Star size={20} weight="fill" className="text-[#8C6207]" />
                  <div>
                    <h4 className="text-xs font-sans font-medium text-[#8C6207]">
                      Top Favorite (I want this most)
                    </h4>
                    <p className="text-[11px] font-sans text-[#A37B1D]">
                      Highlights with gold star for {husbandName ? husbandName : "your husband"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsStarred(!isStarred)}
                  className={`w-11 h-6 rounded-full transition-colors relative focus:outline-none ${
                    isStarred ? "bg-[#8C6207]" : "bg-[#EAE6DF]"
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-xs transform transition-transform ${
                      isStarred ? "translate-x-5.5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>

              {/* Size & Color Notes */}
              <div>
                <label className="block text-xs font-sans font-medium text-[#1C1917] mb-1">
                  Your Size & Color Preference
                </label>
                <input
                  type="text"
                  value={variantNotes}
                  onChange={(e) => setVariantNotes(e.target.value)}
                  placeholder="e.g. Size 7, Black, Small"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs sm:text-sm text-[#1C1917] focus:outline-none focus:border-[#1C1917] focus:bg-white transition-all"
                />

                {/* Available sizes from post */}
                {availableSizes.length > 0 && (
                  <div className="mt-2.5 p-2.5 rounded-xl bg-[#FDF2F4] border border-[#F5D0D6]">
                    <div className="flex items-center gap-1.5 text-xs font-sans font-medium text-[#9F2F44] mb-2">
                      <Sparkle size={13} weight="fill" />
                      <span>Sizes in this post (tap your size):</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {availableSizes.map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setVariantNotes(`US Women ${sz}`)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold tracking-wide transition-all ${
                            variantNotes === `US Women ${sz}` || variantNotes === `Size ${sz}`
                              ? "bg-[#9F2F44] text-white shadow-xs"
                              : "bg-white text-[#9F2F44] border border-[#F5D0D6] hover:bg-[#FBE4E8]"
                          }`}
                        >
                          Size {sz}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Common sizes quick-tap */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {commonSizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setVariantNotes((prev) => (prev ? `${prev}, Size ${sz}` : `Size ${sz}`))}
                      className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#EAE6DF] hover:bg-[#F2EFE9] text-xs font-mono text-[#78716C]"
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              {/* Brand & Price */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-sans font-medium text-[#1C1917] mb-1">
                    Brand / Store
                  </label>
                  <input
                    type="text"
                    value={brandVendor}
                    onChange={(e) => setBrandVendor(e.target.value)}
                    placeholder="Zara, Sephora, etc."
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs text-[#1C1917] focus:outline-none focus:border-[#1C1917] focus:bg-white transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-sans font-medium text-[#1C1917] mb-1">
                    Price & Currency
                  </label>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="px-2 py-2 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs font-medium text-[#1C1917] focus:outline-none focus:border-[#1C1917]"
                    >
                      <option value="$">$ (USD)</option>
                      <option value="₱">₱ (PHP)</option>
                      <option value="€">€ (EUR)</option>
                      <option value="£">£ (GBP)</option>
                      <option value="¥">¥ (JPY)</option>
                      <option value="CA$">CA$ (CAD)</option>
                      <option value="AU$">AU$ (AUD)</option>
                      <option value="SG$">SG$ (SGD)</option>
                      <option value="HK$">HK$ (HKD)</option>
                    </select>
                    <input
                      type="number"
                      step="any"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="129.99"
                      className="flex-1 px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs font-mono text-[#1C1917] focus:outline-none focus:border-[#1C1917] focus:bg-white transition-all"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div className="p-4 sm:p-5 border-t border-[#EAE6DF] flex items-center gap-3">
              <button
                type="button"
                onClick={resetAddForm}
                className="flex-1 py-3 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EFE9] border border-[#EAE6DF] text-[#78716C] text-xs sm:text-sm font-medium active:scale-98 transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveItem}
                disabled={!title.trim() || isSaving || isExtracting}
                className="flex-2 py-3 rounded-xl bg-[#1C1917] hover:bg-[#2E2A27] text-white text-xs sm:text-sm font-medium tracking-wide active:scale-98 transition-all flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <Check size={16} weight="bold" />
                <span>{isSaving ? "Saving..." : isExtracting ? "Extracting..." : "Save to Wishlist"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PWA & Share Target Guide Modal */}
      {showPwaTip && (
        <div
          onClick={() => setShowPwaTip(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md p-6 rounded-2xl bg-white border border-[#EAE6DF] shadow-xl text-center space-y-4 max-h-[90dvh] overflow-y-auto"
          >
            {/* Tab Switcher */}
            <div className="flex items-center justify-center gap-1.5 p-1 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF]">
              <button
                type="button"
                onClick={() => setPwaTab("install")}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium transition-all ${
                  pwaTab === "install"
                    ? "bg-white text-[#1C1917] border border-[#EAE6DF] shadow-none"
                    : "text-[#78716C] hover:text-[#1C1917]"
                }`}
              >
                <DeviceMobile size={14} weight="bold" />
                <span>1. Install App</span>
              </button>
              <button
                type="button"
                onClick={() => setPwaTab("share")}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium transition-all ${
                  pwaTab === "share"
                    ? "bg-[#FDF2F4] text-[#9F2F44] border border-[#F5D0D6]"
                    : "text-[#78716C] hover:text-[#1C1917]"
                }`}
              >
                <ShareNetwork size={14} weight="bold" />
                <span>2. Share from Apps</span>
              </button>
            </div>

            {pwaTab === "install" ? (
              <>
                <div className="w-12 h-12 rounded-full bg-[#FAF8F5] text-[#1C1917] border border-[#EAE6DF] flex items-center justify-center mx-auto">
                  <DeviceMobile size={24} weight="bold" />
                </div>
                <div>
                  <h3 className="font-serif text-lg font-normal text-[#1C1917]">
                    Install on your iPhone or iPad
                  </h3>
                  <p className="text-xs text-[#78716C] mt-1 leading-relaxed">
                    Installs as a standalone full-screen boutique app with zero browser toolbars:
                  </p>
                </div>

                <div className="text-left space-y-3 bg-[#FAF8F5] border border-[#EAE6DF] p-4 rounded-xl text-xs text-[#78716C]">
                  <div className="font-medium text-[#1C1917] flex items-center gap-1.5 text-xs">
                    <span>iPhone & iPad (Safari)</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#1C1917] text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                      1
                    </span>
                    <span>Tap Safari&apos;s <strong>Share</strong> button (box with arrow at the bottom).</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#1C1917] text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                      2
                    </span>
                    <span>Scroll down and tap <strong>Add to Home Screen</strong>.</span>
                  </div>

                  <div className="pt-2 border-t border-[#EAE6DF]">
                    <div className="font-medium text-[#1C1917] mb-1.5">
                      Android (Chrome)
                    </div>
                    <div className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#1C1917] text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                        •
                      </span>
                      <span>Tap Chrome menu (<strong>⋮</strong>) &rarr; tap <strong>Install App</strong> or <strong>Add to Home Screen</strong>.</span>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="w-12 h-12 rounded-full bg-[#FDF2F4] text-[#9F2F44] border border-[#F5D0D6] flex items-center justify-center mx-auto">
                  <ShareNetwork size={24} weight="bold" />
                </div>
                <div>
                  <h3 className="font-serif text-lg font-normal text-[#1C1917]">
                    Share from Instagram & Shops
                  </h3>
                  <p className="text-xs text-[#78716C] mt-1 leading-relaxed">
                    Share directly from other apps into HappyWife:
                  </p>
                </div>

                <div className="text-left space-y-3 bg-[#FAF8F5] border border-[#EAE6DF] p-4 rounded-xl text-xs text-[#78716C]">
                  <div>
                    <div className="font-medium text-[#1C1917] mb-1">
                      iPhone (iOS 1-Tap Workflow)
                    </div>
                    <p className="text-[#78716C] leading-relaxed mb-2">
                      <strong>Why HappyWife isn&apos;t in &quot;Share to apps&quot;:</strong> Apple restricts the iOS Share Sheet exclusively to App Store apps — home-screen web apps (PWAs) cannot appear there.
                    </p>
                    <div className="bg-white p-2.5 rounded-lg border border-[#EAE6DF] space-y-1.5 text-[11px] text-[#1C1917]">
                      <div className="flex items-center gap-2">
                        <span className="w-4 h-4 rounded-full bg-[#1C1917] text-white flex items-center justify-center text-[10px] font-bold shrink-0">1</span>
                        <span>In Instagram / Safari, tap <strong>Share &rarr; Copy Link</strong></span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-4 h-4 rounded-full bg-[#1C1917] text-white flex items-center justify-center text-[10px] font-bold shrink-0">2</span>
                        <span>Open <strong>HappyWife</strong> & tap <strong>Paste from Clipboard</strong></span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#EAE6DF]">
                    <div className="font-medium text-[#1C1917] mb-1">
                      Android (Native Web Share Target)
                    </div>
                    <p className="text-[#78716C] leading-relaxed">
                      On Android Chrome, once HappyWife is installed, tap <strong>Share &rarr; HappyWife</strong> directly in Instagram or Chrome!
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[#EAE6DF]">
                    <button
                      type="button"
                      onClick={() => {
                        setShowPwaTip(false);
                        const sampleUrl = "https://www.instagram.com/p/DeQv3K9z5Oa/?dlrf=M281a3h4bjJldWxt";
                        setLinkInput(sampleUrl);
                        setIsAddOpen(true);
                        showToast("Extracting Instagram product details...");
                        handleExtract(sampleUrl);
                      }}
                      className="w-full py-2.5 px-3 rounded-xl bg-[#FDF2F4] hover:bg-[#F5D0D6] border border-[#F5D0D6] text-[#9F2F44] font-medium text-xs flex items-center justify-center gap-1.5 transition-all"
                    >
                      <Sparkle size={13} weight="fill" />
                      <span>Test Instagram Link (Cloudtilt)</span>
                    </button>
                  </div>
                </div>
              </>
            )}

            <button
              onClick={() => setShowPwaTip(false)}
              className="w-full py-2.5 rounded-xl bg-[#1C1917] hover:bg-[#2E2A27] text-white text-xs font-medium active:scale-98 transition-all"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Couple Connection & Personalization Modal */}
      {showCoupleModal && (
        <div
          onClick={() => setShowCoupleModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-[#EAE6DF] shadow-xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EAE6DF]">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-[#FAF8F5] border border-[#EAE6DF] flex items-center justify-center text-[#1C1917]">
                  <ShareNetwork size={15} weight="bold" />
                </div>
                <div>
                  <h3 className="font-serif text-base sm:text-lg font-normal text-[#1C1917]">
                    Couple Connection & Link
                  </h3>
                  <p className="text-[11px] font-sans text-[#78716C]">
                    Private wishlist synced directly between you and your husband
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCoupleModal(false)}
                className="p-1 rounded-full text-[#78716C] hover:text-[#1C1917]"
              >
                <X size={16} />
              </button>
            </div>

            {/* Couple Code Display & Editor */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-sans font-medium text-[#1C1917] mb-1">
                  Private Couple Code / Nickname
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={draftCoupleCode}
                    onChange={(e) => {
                      const clean = e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "");
                      setDraftCoupleCode(clean);
                    }}
                    placeholder="e.g. sarah-and-alex"
                    className="flex-1 px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs font-mono text-[#1C1917] focus:outline-none focus:border-[#1C1917]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const clean = (draftCoupleCode || "").trim().toLowerCase();
                      const err = validateCoupleCode(clean);
                      if (err) {
                        showToast(err);
                        return;
                      }

                      setIsLoading(true);
                      try {
                        const testRes = await fetch(`/api/items?role=wife&code=${encodeURIComponent(clean)}`);
                        if (!testRes.ok) {
                          showToast("Invalid couple code or server error.");
                          setIsLoading(false);
                          return;
                        }
                        const data = await testRes.json();
                        setItems(data);
                        setCoupleCode(clean);
                        localStorage.setItem("happywife_couple_code", clean);
                        const url = new URL(window.location.href);
                        url.searchParams.set("code", clean);
                        window.history.replaceState({}, "", url.toString());
                        showToast(`Connected to couple list: ${clean}`);
                      } catch {
                        showToast("Failed to connect to couple list. Please check your connection.");
                      } finally {
                        setIsLoading(false);
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-[#1C1917] text-white text-xs font-sans font-medium hover:bg-[#2E2A27] transition-all"
                  >
                    Save Code
                  </button>
                </div>
                <p className="text-[11px] font-sans text-[#78716C] mt-1">
                  Couples with the same code share the same wishlist.
                </p>
              </div>

              {/* Husband's Name Customization */}
              <div>
                <label className="block text-xs font-sans font-medium text-[#1C1917] mb-1">
                  Husband&apos;s Name (Optional)
                </label>
                <input
                  type="text"
                  value={husbandName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setHusbandName(val);
                    if (val.trim()) {
                      localStorage.setItem("happywife_husband_name", val.trim());
                    } else {
                      localStorage.removeItem("happywife_husband_name");
                    }
                  }}
                  placeholder="e.g. Mark, Alex, David"
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs font-sans text-[#1C1917] focus:outline-none focus:border-[#1C1917]"
                />
              </div>

              {/* Shareable Link Box */}
              <div className="pt-2">
                <label className="block text-xs font-sans font-medium text-[#1C1917] mb-1">
                  Shareable Couple Link (Send to your husband)
                </label>
                <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-[#78716C] truncate">
                    {typeof window !== "undefined"
                      ? `${window.location.origin}/husband${coupleCode ? `?code=${coupleCode}` : "?default=true"}`
                      : ""}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const shareUrl = `${window.location.origin}/husband${coupleCode ? `?code=${coupleCode}` : "?default=true"}`;
                      try {
                        if (navigator.share) {
                          await navigator.share({
                            title: "HappyWife Tracker Link",
                            text: "Here is our private wishlist tracker link! 💝",
                            url: shareUrl,
                          });
                          return;
                        }
                        await navigator.clipboard.writeText(shareUrl);
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 2000);
                        showToast("Copied husband's tracker link!");
                      } catch {
                        // ignore
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#EAE6DF] text-[#1C1917] text-xs font-sans font-medium hover:border-[#D5D0C7] shrink-0"
                  >
                    {copiedLink ? "Copied" : "Copy Link"}
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowCoupleModal(false)}
                className="w-full py-2.5 rounded-xl bg-[#1C1917] hover:bg-[#2E2A27] text-white text-xs font-medium active:scale-98 transition-all"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Welcome Onboarding Modal for New Couples */}
      {showOnboardingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-md bg-white rounded-3xl border border-[#EAE6DF] shadow-2xl p-6 sm:p-7 space-y-5 animate-in zoom-in-95 duration-200">
            {onboardingCreatedCode ? (
              <div className="text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-[#FEF8E7] text-[#8C6207] border border-[#F2DEAC] flex items-center justify-center mx-auto text-2xl shadow-sm">
                  🎉
                </div>
                <div>
                  <h3 className="font-serif text-xl sm:text-2xl font-normal text-[#1C1917]">
                    Your Private Space is Ready!
                  </h3>
                  <p className="text-xs text-[#78716C] mt-1.5 leading-relaxed">
                    Your couple code is <strong className="text-[#1C1917] font-mono">{onboardingCreatedCode}</strong>. Send this link to your husband so he can open his private tracker:
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs font-mono text-[#1C1917] break-all select-all">
                  {typeof window !== "undefined" ? `${window.location.origin}/husband?code=${onboardingCreatedCode}` : ""}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const shareUrl = `${window.location.origin}/husband?code=${onboardingCreatedCode}`;
                    navigator.clipboard.writeText(shareUrl);
                    showToast("📋 Husband invite link copied to clipboard!");
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-[#1C1917] hover:bg-[#2E2A27] text-white text-xs sm:text-sm font-medium tracking-wide active:scale-98 transition-all"
                >
                  Copy Husband Invite Link
                </button>

                <button
                  type="button"
                  onClick={() => setShowOnboardingModal(false)}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EFE9] border border-[#EAE6DF] text-[#78716C] text-xs font-medium transition-all"
                >
                  Start Adding Wishes
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="text-center">
                  <div className="w-12 h-12 rounded-2xl bg-[#FDF2F4] text-[#9F2F44] border border-[#F5D0D6] flex items-center justify-center mx-auto mb-3 shadow-sm">
                    <Heart size={24} weight="fill" />
                  </div>
                  <h3 className="font-serif text-xl sm:text-2xl font-normal text-[#1C1917] italic">
                    Welcome to HappyWife
                  </h3>
                  <p className="text-xs text-[#78716C] mt-1 leading-relaxed">
                    A private, synchronized wishlist boutique for you & your spouse.
                  </p>
                </div>

                {/* Tabs: Create vs Join */}
                <div className="flex rounded-xl bg-[#FAF8F5] p-1 border border-[#EAE6DF]">
                  <button
                    type="button"
                    onClick={() => {
                      setOnboardingError("");
                      setOnboardingTab("create");
                    }}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-all ${
                      onboardingTab === "create"
                        ? "bg-white text-[#1C1917] shadow-xs"
                        : "text-[#78716C] hover:text-[#1C1917]"
                    }`}
                  >
                    Create Couple Space
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOnboardingError("");
                      setOnboardingTab("join");
                    }}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-all ${
                      onboardingTab === "join"
                        ? "bg-white text-[#1C1917] shadow-xs"
                        : "text-[#78716C] hover:text-[#1C1917]"
                    }`}
                  >
                    Join with Code
                  </button>
                </div>

                {onboardingTab === "create" ? (
                  <div className="space-y-3 pt-1">
                    <div>
                      <label className="block text-xs font-sans font-medium text-[#1C1917] mb-1">
                        Choose a private Couple Code / Nickname:
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={onboardingCodeInput}
                          onChange={(e) => {
                            setOnboardingError("");
                            setOnboardingCodeInput(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""));
                          }}
                          placeholder="e.g. sarah-and-alex or mhhplmv"
                          className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs font-mono text-[#1C1917] focus:outline-none focus:border-[#1C1917] focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setOnboardingError("");
                            setOnboardingCodeInput(generateRandomCoupleCode());
                          }}
                          className="px-3 py-2.5 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EFE9] border border-[#EAE6DF] text-xs font-sans text-[#78716C] hover:text-[#1C1917] shrink-0"
                          title="Generate random code"
                        >
                          🎲 Auto
                        </button>
                      </div>
                      {onboardingError && (
                        <p className="text-[11px] font-sans text-rose-500 font-medium mt-1.5 leading-snug">
                          ⚠️ {onboardingError}
                        </p>
                      )}
                      <p className="text-[11px] font-sans text-[#78716C] mt-1.5 leading-relaxed">
                        This creates a 100% private, isolated space. No other couple will see your wishes.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCompleteOnboardingCreate(onboardingCodeInput)}
                      className="w-full py-3 rounded-xl bg-[#1C1917] hover:bg-[#2E2A27] text-white text-xs sm:text-sm font-medium tracking-wide active:scale-98 transition-all"
                    >
                      ✨ Create Our Private Space
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1">
                    <div>
                      <label className="block text-xs font-sans font-medium text-[#1C1917] mb-1">
                        Enter Couple Code from your spouse:
                      </label>
                      <input
                        type="text"
                        value={onboardingCodeInput}
                        onChange={(e) => {
                          setOnboardingError("");
                          setOnboardingCodeInput(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""));
                        }}
                        placeholder="e.g. sarah-and-alex or mhhplmv"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs font-mono text-[#1C1917] focus:outline-none focus:border-[#1C1917] focus:bg-white"
                      />
                      {onboardingError && (
                        <p className="text-[11px] font-sans text-rose-500 font-medium mt-1.5 leading-snug">
                          ⚠️ {onboardingError}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCompleteOnboardingJoin(onboardingCodeInput)}
                      className="w-full py-3 rounded-xl bg-[#1C1917] hover:bg-[#2E2A27] text-white text-xs sm:text-sm font-medium tracking-wide active:scale-98 transition-all"
                    >
                      Join Space
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
