"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { ItemImage } from "@/components/common/ItemImage";
import {
  WishlistItem,
  ItemStatus,
  ProductType,
  PRODUCT_TYPES,
  ExtractedProduct,
  formatAddedDate,
  getCurrencySymbol,
  inferProductType,
} from "@/types/wishlist";
import {
  Gift,
  Star,
  ArrowUpRight,
  ShareNetwork,
  Check,
  ArrowsClockwise,
  Trash,
  CheckCircle,
  Sparkle,
  TrendDown,
  Sneaker,
  Handbag,
  Diamond,
  TShirt,
  Tag,
  Plus,
  LockKey,
  Link as LinkIcon,
  X,
  ClipboardText,
  DeviceMobile,
} from "@phosphor-icons/react";
import confetti from "canvas-confetti";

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
      return "Please enter a valid, non-trivial couple code.";
    }
  }
  if (/(.)\1{2,}/.test(clean)) {
    return "Please enter a code without repetitive characters.";
  }
  if (/([a-z0-9]{3,})\1+/.test(clean)) {
    return "Please enter a code without repeating patterns.";
  }
  const uniqueChars = new Set(clean.replace(/[-_]/g, "")).size;
  if (uniqueChars < 4) {
    return "Code lacks sufficient character variety.";
  }
  return null;
}

export default function HusbandTrackerPage() {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeType, setActiveType] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"starred" | "recent" | "price_desc" | "price_asc">("starred");
  const [copied, setCopied] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [coupleCode, setCoupleCode] = useState<string>("");
  const [husbandCodeError, setHusbandCodeError] = useState<string>("");
  const [showPwaTip, setShowPwaTip] = useState(false);
  const coupleCodeRef = React.useRef(coupleCode);
  useEffect(() => {
    coupleCodeRef.current = coupleCode;
  }, [coupleCode]);
  const [isInitialized, setIsInitialized] = useState(false);

  // Security PIN Lock States (Defense against spouse peeking)
  const [isLocked, setIsLocked] = useState(true);
  const [pinInput, setPinInput] = useState("");
  const [savedPin, setSavedPin] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [isSettingPin, setIsSettingPin] = useState(false);

  // Add Surprise Gift Form States
  const [isAddOpen, setIsAddOpen] = useState(false);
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



  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlCode = params.get("code");
    const storedCode = localStorage.getItem("happywife_couple_code");

    if (urlCode !== null) {
      if (!validateCoupleCode(urlCode)) {
        const active = urlCode.trim().toLowerCase();
        setCoupleCode(active);
        localStorage.setItem("happywife_couple_code", active);
      } else {
        setCoupleCode("");
        localStorage.removeItem("happywife_couple_code");
      }
    } else if (storedCode) {
      if (!validateCoupleCode(storedCode)) {
        const active = storedCode.trim().toLowerCase();
        setCoupleCode(active);
      } else {
        setCoupleCode("");
        localStorage.removeItem("happywife_couple_code");
      }
    } else {
      setCoupleCode("");
    }

    // Check device PIN lock status
    const storedUnlocked = localStorage.getItem("happywife_hq_unlocked");
    const storedPin = localStorage.getItem("happywife_hq_pin");
    setSavedPin(storedPin);

    if (storedPin) {
      if (storedUnlocked === "true") {
        setIsLocked(false);
      } else {
        setIsLocked(true);
      }
    } else {
      // First visit on this device: prompt husband to set his private 4-digit PIN
      setIsSettingPin(true);
      setIsLocked(true);
    }

    setIsInitialized(true);
  }, []);

  // Sync server PIN status when coupleCode changes
  useEffect(() => {
    if (!coupleCode) return;
    fetch(`/api/pin?code=${encodeURIComponent(coupleCode)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.hasPin === false) {
          setIsSettingPin(true);
          setIsLocked(true);
        } else {
          setIsSettingPin(false);
        }
      })
      .catch(() => {});
  }, [coupleCode]);

  const [loadError, setLoadError] = useState<string | null>(null);
  const fetchSeqRef = React.useRef(0);

  const fetchItems = useCallback(
    async (pinOverride?: string) => {
      const currentSeq = ++fetchSeqRef.current;
      if (!coupleCode || !coupleCode.trim()) {
        if (currentSeq === fetchSeqRef.current) {
          setItems([]);
          setIsLoading(false);
        }
        return;
      }
      setLoadError(null);
      try {
        const pinToUse =
          pinOverride ||
          savedPin ||
          (typeof window !== "undefined" ? localStorage.getItem("happywife_hq_pin") : null) ||
          "";
        const url = `/api/items?role=husband&code=${encodeURIComponent(coupleCode)}`;
        const headers: Record<string, string> = {};
        if (pinToUse) {
          headers["x-husband-pin"] = pinToUse;
        }
        const res = await fetch(url, { headers });
        if (res.ok) {
          const data: WishlistItem[] = await res.json();
          if (currentSeq === fetchSeqRef.current) {
            setItems(data);
            setLoadError(null);
          }
        } else if (res.status === 401) {
          if (currentSeq === fetchSeqRef.current) {
            setIsLocked(true);
            localStorage.removeItem("happywife_hq_unlocked");
          }
        } else {
          if (currentSeq === fetchSeqRef.current) {
            setLoadError("Failed to load wishlist items from server.");
          }
        }
      } catch (err) {
        console.error("Error fetching tracker items:", err);
        if (currentSeq === fetchSeqRef.current) {
          setLoadError("Unable to connect to server. Please check your connection.");
        }
      } finally {
        if (currentSeq === fetchSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [coupleCode, savedPin]
  );

  const handlePinDigit = useCallback(
    (digit: string) => {
      setPinInput((prev) => {
        if (prev.length >= 4) return prev;
        const nextPin = prev + digit;
        setPinError(null);

        if (nextPin.length === 4) {
          (async () => {
            try {
              if (isSettingPin) {
                const res = await fetch(`/api/pin?code=${encodeURIComponent(coupleCode)}`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "set", pin: nextPin }),
                });
                if (res.ok) {
                  localStorage.setItem("happywife_hq_pin", nextPin);
                  localStorage.setItem("happywife_hq_unlocked", "true");
                  setSavedPin(nextPin);
                  setIsSettingPin(false);
                  setIsLocked(false);
                  setPinInput("");
                  showToast("HQ Passcode set! Your phone is unlocked.");
                  fetchItems(nextPin);
                  return;
                } else {
                  const data = await res.json().catch(() => ({}));
                  setPinError(data.error || "Failed to set PIN on server.");
                  setTimeout(() => setPinInput(""), 600);
                  return;
                }
              } else {
                const res = await fetch(`/api/pin?code=${encodeURIComponent(coupleCode)}`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "verify", pin: nextPin }),
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok && data.valid) {
                  localStorage.setItem("happywife_hq_pin", nextPin);
                  localStorage.setItem("happywife_hq_unlocked", "true");
                  setSavedPin(nextPin);
                  setIsLocked(false);
                  setPinInput("");
                  showToast("Welcome back to HQ!");
                  fetchItems(nextPin);
                  return;
                }
                setPinError("Incorrect PIN. Please try again.");
                setTimeout(() => setPinInput(""), 600);
              }
            } catch {
              if (savedPin && nextPin === savedPin) {
                localStorage.setItem("happywife_hq_unlocked", "true");
                setIsLocked(false);
                setPinInput("");
                showToast("Welcome back to HQ (offline)!");
                fetchItems(nextPin);
                return;
              }
              setPinError("Connection error. Please try again.");
              setTimeout(() => setPinInput(""), 600);
            }
          })();
        }
        return nextPin;
      });
    },
    [coupleCode, isSettingPin, savedPin, fetchItems]
  );

  const handlePinBackspace = useCallback(() => {
    setPinInput((prev) => prev.slice(0, -1));
    setPinError(null);
  }, []);

  useEffect(() => {
    if (!isLocked || !coupleCode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        handlePinDigit(e.key);
      } else if (e.key === "Backspace") {
        handlePinBackspace();
      } else if (e.key === "Escape") {
        setPinInput("");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isLocked, coupleCode, handlePinDigit, handlePinBackspace]);

  const handleLockHq = () => {
    localStorage.removeItem("happywife_hq_unlocked");
    setIsLocked(true);
    setPinInput("");
    showToast("HQ locked. Passcode required to re-enter.");
  };

  useEffect(() => {
    if (!isInitialized || isLocked || !coupleCode) return;
    fetchItems();
    const interval = setInterval(() => fetchItems(), 6000);
    return () => clearInterval(interval);
  }, [isInitialized, isLocked, coupleCode, fetchItems]);

  const handleShareWithWife = async () => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const wifeUrl = coupleCode
      ? `${origin}/?code=${encodeURIComponent(coupleCode)}`
      : `${origin}/?default=true`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: "My Wishlist",
          text: "Here is your wishlist app where you can add anything you like! 💝",
          url: wifeUrl,
        });
        return;
      } catch {
        // Fallback
      }
    }

    try {
      await navigator.clipboard.writeText(wifeUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      showToast("Copied link to your wife's wishlist!");
    } catch {
      showToast("Link: " + wifeUrl);
    }
  };

  const handleTogglePurchased = async (item: WishlistItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const newStatus: ItemStatus = item.status === "purchased" ? "idea" : "purchased";

    if (newStatus === "purchased") {
      confetti({
        particleCount: 70,
        spread: 60,
        origin: { y: 0.6 },
        colors: ["#f43f5e", "#10b981", "#fbbf24"],
      });
    }

    const activeCodeSnapshot = coupleCode;
    const pinToUse =
      savedPin ||
      (typeof window !== "undefined" ? localStorage.getItem("happywife_hq_pin") : null) ||
      "";

    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, status: newStatus } : i))
    );

    try {
      const patchUrl = activeCodeSnapshot
        ? `/api/items/${item.id}?code=${encodeURIComponent(activeCodeSnapshot)}`
        : `/api/items/${item.id}`;
      const patchHeaders: Record<string, string> = { "Content-Type": "application/json" };
      if (pinToUse) patchHeaders["x-husband-pin"] = pinToUse;
      const res = await fetch(patchUrl, {
        method: "PATCH",
        headers: patchHeaders,
        body: JSON.stringify({ status: newStatus }),
      });

      if (!res.ok) {
        throw new Error("Server responded with error");
      }

      if (coupleCodeRef.current !== activeCodeSnapshot) return;

      showToast(newStatus === "purchased" ? "🎉 Marked as Purchased (Hidden from her)!" : "Marked back as unpurchased");
      fetchItems();
    } catch {
      if (coupleCodeRef.current === activeCodeSnapshot) {
        setItems((prev) =>
          prev.map((i) => (i.id === item.id ? { ...i, status: item.status } : i))
        );
        showToast("Error updating status. Please try again.");
      }
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Remove this item from the tracker?")) {
      const activeCodeSnapshot = coupleCode;
      const pinToUse =
        savedPin ||
        (typeof window !== "undefined" ? localStorage.getItem("happywife_hq_pin") : null) ||
        "";

      try {
        setItems((prev) => prev.filter((i) => i.id !== id));
        const deleteUrl = activeCodeSnapshot
          ? `/api/items/${id}?code=${encodeURIComponent(activeCodeSnapshot)}`
          : `/api/items/${id}`;
        const delHeaders: Record<string, string> = {};
        if (pinToUse) delHeaders["x-husband-pin"] = pinToUse;
        const res = await fetch(deleteUrl, { method: "DELETE", headers: delHeaders });

        if (!res.ok) {
          throw new Error("Failed to delete item");
        }

        if (coupleCodeRef.current !== activeCodeSnapshot) return;

        showToast("Removed from wishlist.");
        fetchItems();
      } catch {
        if (coupleCodeRef.current === activeCodeSnapshot) {
          fetchItems();
          showToast("Error removing item. Please try again.");
        }
      }
    }
  };

  const handleRefreshPrices = async () => {
    setIsRefreshing(true);
    showToast("Re-checking live prices across all stores...");
    let updated = 0;
    let failed = 0;
    let skipped = 0;
    const activeCodeSnapshot = coupleCode;
    const pinToUse =
      savedPin ||
      (typeof window !== "undefined" ? localStorage.getItem("happywife_hq_pin") : null) ||
      "";

    for (const item of items) {
      if (item.url && item.url.startsWith("http")) {
        try {
          const refreshUrl = activeCodeSnapshot
            ? `/api/cron/check-prices?code=${encodeURIComponent(activeCodeSnapshot)}`
            : "/api/cron/check-prices";
          const cronHeaders: Record<string, string> = { "Content-Type": "application/json" };
          if (pinToUse) cronHeaders["x-husband-pin"] = pinToUse;
          const res = await fetch(refreshUrl, {
            method: "POST",
            headers: cronHeaders,
            body: JSON.stringify({
              url: item.url,
              previousPrice: item.currentPrice,
              currency: item.currency,
              code: activeCodeSnapshot,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            // Validate matching currency and finite nonnegative price
            const itemSym = getCurrencySymbol(item.currency);
            const dataSym = getCurrencySymbol(data.currency);

            if (
              typeof data.currentPrice === "number" &&
              Number.isFinite(data.currentPrice) &&
              data.currentPrice >= 0 &&
              dataSym === itemSym
            ) {
              const patchUrl = activeCodeSnapshot
                ? `/api/items/${item.id}?code=${encodeURIComponent(activeCodeSnapshot)}`
                : `/api/items/${item.id}`;
              const patchHeaders: Record<string, string> = { "Content-Type": "application/json" };
              if (pinToUse) patchHeaders["x-husband-pin"] = pinToUse;
              const patchRes = await fetch(patchUrl, {
                method: "PATCH",
                headers: patchHeaders,
                body: JSON.stringify({ currentPrice: data.currentPrice }),
              });
              if (patchRes.ok) {
                updated++;
              } else {
                failed++;
              }
            } else {
              skipped++;
            }
          } else {
            failed++;
          }
        } catch {
          failed++;
        }
      }
    }
    setIsRefreshing(false);
    fetchItems();
    if (failed > 0) {
      showToast(`Price check complete: ${updated} updated, ${failed} failed, ${skipped} skipped.`);
    } else {
      showToast(`Price check complete. Checked ${updated} stores (${skipped} unchanged/skipped).`);
    }
  };

  const handleToggleSecret = async (item: WishlistItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const newSecret = !item.isSecret;
    const activeCodeSnapshot = coupleCode;
    const pinToUse =
      savedPin ||
      (typeof window !== "undefined" ? localStorage.getItem("happywife_hq_pin") : null) ||
      "";

    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, isSecret: newSecret } : i))
    );

    try {
      const patchUrl = activeCodeSnapshot
        ? `/api/items/${item.id}?code=${encodeURIComponent(activeCodeSnapshot)}`
        : `/api/items/${item.id}`;
      const patchHeaders: Record<string, string> = { "Content-Type": "application/json" };
      if (pinToUse) patchHeaders["x-husband-pin"] = pinToUse;
      const res = await fetch(patchUrl, {
        method: "PATCH",
        headers: patchHeaders,
        body: JSON.stringify({ isSecret: newSecret }),
      });

      if (!res.ok) {
        throw new Error("Server responded with error");
      }

      if (coupleCodeRef.current !== activeCodeSnapshot) return;

      showToast(
        newSecret
          ? "🤫 Marked as Secret Surprise (Hidden from her wishlist)!"
          : "Visible to her wishlist now."
      );
      fetchItems();
    } catch {
      if (coupleCodeRef.current === activeCodeSnapshot) {
        setItems((prev) =>
          prev.map((i) => (i.id === item.id ? { ...i, isSecret: !newSecret } : i))
        );
        showToast("Error updating surprise status. Please try again.");
      }
    }
  };

  const resetAddForm = useCallback(() => {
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
    setProductType("other");
    setErrorMsg("");
  }, []);

  const handleExtract = useCallback(
    async (urlToFetch?: string) => {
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
    },
    [linkInput]
  );

  // Handle incoming shared links from iOS/Android Web Share Target
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const sharedUrl = params.get("url");
    const sharedText = params.get("text");
    const incomingLink =
      sharedUrl ||
      (sharedText && (sharedText.startsWith("http://") || sharedText.startsWith("https://"))
        ? sharedText
        : null);

    if (incomingLink) {
      setLinkInput(incomingLink);
      setIsAddOpen(true);
      handleExtract(incomingLink);
    }
  }, [handleExtract]);

  const extractUrlFromText = (text: string): string | null => {
    if (!text) return null;
    const match = text.match(/https?:\/\/[^\s]+/i);
    return match ? match[0] : null;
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

  const handleSaveSurpriseItem = async () => {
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
    const pinToUse =
      savedPin ||
      (typeof window !== "undefined" ? localStorage.getItem("happywife_hq_pin") : null) ||
      "";
    setIsSaving(true);
    try {
      const postUrl = activeCodeSnapshot
        ? `/api/items?code=${encodeURIComponent(activeCodeSnapshot)}`
        : "/api/items";
      const postHeaders: Record<string, string> = { "Content-Type": "application/json" };
      if (pinToUse) postHeaders["x-husband-pin"] = pinToUse;
      const res = await fetch(postUrl, {
        method: "POST",
        headers: postHeaders,
        body: JSON.stringify({
          url: savedUrl,
          title: title.trim(),
          brandVendor: brandVendor.trim() || "Store",
          productType,
          isStarred: false,
          currentPrice: numPrice,
          originalPrice:
            extractedOriginalPrice && extractedOriginalPrice > numPrice
              ? extractedOriginalPrice
              : numPrice,
          currency: currency || "$",
          imageUrl:
            imageUrl ||
            "https://images.unsplash.com/photo-1549465220-1a8b9238cd48?q=80&w=800&auto=format&fit=crop",
          status: "planned" as ItemStatus,
          priority: "must_have",
          isSecret: true,
          variantNotes: variantNotes.trim() || undefined,
          occasion: "Surprise",
        }),
      });

      if (!res.ok) {
        throw new Error("Failed to save surprise item on server");
      }

      if (coupleCodeRef.current !== activeCodeSnapshot) return;

      showToast("🎁 Secret surprise gift added (Hidden from her wishlist)!");
      fetchItems();
      resetAddForm();
    } catch {
      setErrorMsg("Failed to save. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const filteredAndSortedItems = useMemo(() => {
    let result = [...items];

    if (activeType === "starred") {
      result = result.filter((i) => i.isStarred);
    } else if (activeType === "secret") {
      result = result.filter((i) => i.isSecret);
    } else if (activeType !== "all") {
      result = result.filter((i) => i.productType === activeType);
    }

    result.sort((a, b) => {
      if (sortBy === "starred") {
        if (a.isStarred && !b.isStarred) return -1;
        if (!a.isStarred && b.isStarred) return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === "recent") {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === "price_desc") {
        return b.currentPrice - a.currentPrice;
      }
      if (sortBy === "price_asc") {
        return a.currentPrice - b.currentPrice;
      }
      return 0;
    });

    return result;
  }, [items, activeType, sortBy]);

  const starredCount = useMemo(() => items.filter((i) => i.isStarred).length, [items]);
  const secretCount = useMemo(() => items.filter((i) => i.isSecret).length, [items]);

  // Group totals separately by currency to prevent cross-currency summation errors
  const currencyTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      const sym = getCurrencySymbol(item.currency);
      const current = map.get(sym) || 0;
      map.set(sym, current + (item.currentPrice || 0));
    }
    return Array.from(map.entries()).map(([sym, sum]) => ({
      currency: sym,
      total: sum,
    }));
  }, [items]);

  const getCategoryIcon = (type: ProductType, size = 12) => {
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

  if (!coupleCode) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[100dvh] bg-[#090D16] text-white px-4 py-8 select-none relative">
        {toastMessage && (
          <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-[#1C1917] text-white px-4 py-2.5 rounded-full shadow-lg text-xs font-sans font-medium flex items-center gap-2 border border-[#334155] animate-in fade-in slide-in-from-top-2">
            <Sparkle size={14} weight="fill" className="text-[#FDE68A]" />
            <span>{toastMessage}</span>
          </div>
        )}

        <div className="max-w-xs w-full flex flex-col items-center text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-[#0F172A] border border-[#334155] flex items-center justify-center text-[#FDE68A] shadow-xl">
            <LockKey size={32} weight="fill" />
          </div>

          <div className="flex items-center gap-2">
            <h1 className="font-serif text-2xl font-normal tracking-tight text-white italic">
              HappyWife
            </h1>
            <span className="text-[10px] font-sans font-semibold tracking-wider px-2 py-0.5 rounded-full bg-[#1E293B] text-[#FDE68A] border border-[#334155]">
              HQ
            </span>
          </div>

          <p className="text-xs font-sans text-[#94A3B8] leading-relaxed">
            Please enter your private Couple Code to connect to your wife&apos;s wishlist:
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const el = document.getElementById("husband-couple-code-input") as HTMLInputElement;
              const val = (el?.value || "").trim().toLowerCase();
              const err = validateCoupleCode(val);
              if (err) {
                setHusbandCodeError(err);
                showToast(err);
                return;
              }
              setHusbandCodeError("");
              setCoupleCode(val);
              localStorage.setItem("happywife_couple_code", val);
              const url = new URL(window.location.href);
              url.searchParams.set("code", val);
              window.location.href = url.toString();
            }}
            className="w-full space-y-2.5"
          >
            <input
              type="text"
              id="husband-couple-code-input"
              onChange={() => setHusbandCodeError("")}
              placeholder="e.g. mark-and-wife or mhhplmv"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-[#334155] text-xs font-mono text-white text-center placeholder-[#64748B] focus:outline-none focus:border-[#FDE68A]"
            />
            {husbandCodeError && (
              <p className="text-[11px] font-sans text-rose-400 font-medium text-center">
                ⚠️ {husbandCodeError}
              </p>
            )}
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#FDE68A] hover:bg-[#FCD34D] text-[#090D16] text-xs font-sans font-semibold tracking-wide transition-all active:scale-98"
            >
              Connect to Wishlist
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (isLocked) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[100dvh] bg-[#090D16] text-white px-4 py-8 select-none">
        <div className="max-w-xs w-full flex flex-col items-center text-center">
          <div className="w-16 h-16 rounded-2xl bg-[#0F172A] border border-[#334155] flex items-center justify-center mb-5 text-[#FDE68A] shadow-xl">
            <LockKey size={32} weight="fill" />
          </div>

          <div className="flex items-center gap-2 mb-1.5">
            <h1 className="font-serif text-2xl font-normal tracking-tight text-white italic">
              HappyWife
            </h1>
            <span className="text-[10px] font-sans font-semibold tracking-wider px-2 py-0.5 rounded-full bg-[#1E293B] text-[#FDE68A] border border-[#334155]">
              HQ
            </span>
          </div>

          <p className="text-xs font-sans text-[#94A3B8] mb-6">
            {isSettingPin
              ? "Create a 4-digit PIN for husband access:"
              : "Private husband dashboard. Enter 4-digit PIN:"}
          </p>

          {/* 4-digit PIN indicators */}
          <div className="flex items-center justify-center gap-4 mb-6">
            {[0, 1, 2, 3].map((idx) => {
              const isFilled = pinInput.length > idx;
              return (
                <div
                  key={idx}
                  className={`w-4 h-4 rounded-full transition-all duration-200 ${
                    pinError
                      ? "bg-red-500 border-red-400"
                      : isFilled
                      ? "bg-[#FDE68A] scale-110 shadow-[0_0_10px_rgba(253,230,138,0.5)]"
                      : "border-2 border-[#334155] bg-transparent"
                  }`}
                />
              );
            })}
          </div>

          {pinError && (
            <p className="text-xs text-rose-400 font-sans mb-4 animate-in fade-in">
              {pinError}
            </p>
          )}

          {/* Keypad */}
          <div className="grid grid-cols-3 gap-3 w-full max-w-[260px] mx-auto">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => handlePinDigit(num)}
                className="h-14 rounded-2xl bg-[#0F172A] border border-[#1E293B] hover:border-[#475569] active:bg-[#1E293B] text-lg font-medium text-white transition-all flex items-center justify-center active:scale-95 shadow-sm"
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPinInput("");
                setPinError(null);
              }}
              className="h-14 rounded-2xl text-xs font-sans text-[#64748B] hover:text-white transition-all flex items-center justify-center active:scale-95"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => handlePinDigit("0")}
              className="h-14 rounded-2xl bg-[#0F172A] border border-[#1E293B] hover:border-[#475569] active:bg-[#1E293B] text-lg font-medium text-white transition-all flex items-center justify-center active:scale-95 shadow-sm"
            >
              0
            </button>
            <button
              type="button"
              onClick={handlePinBackspace}
              className="h-14 rounded-2xl text-base font-sans text-[#94A3B8] hover:text-white transition-all flex items-center justify-center active:scale-95"
              title="Delete"
            >
              ⌫
            </button>
          </div>

          {/* Reset PIN option & Couple Code Switcher */}
          <div className="mt-8 flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => {
                const code = prompt(
                  "Enter the private Couple Code from your wife:",
                  coupleCode || ""
                );
                if (code !== null) {
                  const clean = code.trim().toLowerCase();
                  const err = validateCoupleCode(clean);
                  if (err) {
                    alert(err);
                    return;
                  }
                  localStorage.setItem("happywife_couple_code", clean);
                  const url = new URL(window.location.href);
                  url.searchParams.set("code", clean);
                  window.location.href = url.toString();
                }
              }}
              className="text-xs text-[#94A3B8] hover:text-[#FDE68A] underline transition-colors"
            >
              {coupleCode ? `Couple Space: ${coupleCode} (Tap to change)` : "Connect to Wife's Couple Code"}
            </button>

            {!isSettingPin && savedPin && (
              <button
                type="button"
                onClick={() => {
                  if (confirm("Reset PIN passcode on this device?")) {
                    localStorage.removeItem("happywife_hq_pin");
                    localStorage.removeItem("happywife_hq_unlocked");
                    setSavedPin(null);
                    setIsSettingPin(true);
                    setPinInput("");
                    setPinError(null);
                  }
                }}
                className="text-[11px] text-[#64748B] hover:text-[#94A3B8] transition-colors"
              >
                Reset PIN
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-[100dvh] bg-[#FAF8F5] text-[#1C1917] antialiased pb-20">
      {/* Responsive Header - Minimalist Editorial */}
      <header className="sticky top-0 z-30 w-full backdrop-blur-xl bg-[#FAF8F5]/90 border-b border-[#EAE6DF] pt-safe">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-8 h-8 rounded-full bg-white text-[#1C1917] border border-[#EAE6DF] flex items-center justify-center shrink-0">
              <Gift size={16} weight="fill" />
            </div>
            <div className="min-w-0 flex items-center gap-1.5 sm:gap-2">
              <h1 className="font-serif text-base sm:text-lg font-normal tracking-tight text-[#1C1917] italic leading-tight truncate">
                HappyWife
              </h1>
              <span className="text-[9px] font-sans font-semibold tracking-wider px-1.5 sm:px-2 py-0.5 rounded-full bg-[#1C1917] text-white shrink-0">
                HQ
              </span>
              <span className="text-[10px] font-sans font-medium uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#EAE6DF] text-[#78716C] whitespace-nowrap hidden md:inline-flex">
                Husband Tracker
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={() => setIsAddOpen(true)}
              type="button"
              className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-sans font-medium bg-[#1C1917] hover:bg-[#2E2A27] text-white active:scale-95 transition-all shadow-none shrink-0"
              title="Add a secret surprise gift for her"
            >
              <Plus size={13} weight="bold" />
              <span className="hidden sm:inline">Add Surprise Gift</span>
              <span className="sm:hidden">Surprise</span>
            </button>

            <button
              onClick={handleShareWithWife}
              type="button"
              className="flex items-center gap-1 p-2 sm:px-3 sm:py-1.5 rounded-full text-xs font-sans font-medium bg-white text-[#1C1917] border border-[#EAE6DF] hover:border-[#D5D0C7] active:scale-95 transition-all shadow-none shrink-0"
              title="Send wishlist link to your wife"
            >
              {copied ? (
                <>
                  <Check size={14} weight="bold" className="text-[#2D5837]" />
                  <span className="text-[#2D5837] hidden sm:inline">Copied</span>
                </>
              ) : (
                <>
                  <ShareNetwork size={14} weight="bold" />
                  <span className="hidden sm:inline">Send to Wife</span>
                </>
              )}
            </button>

            <button
              onClick={() => setShowPwaTip(true)}
              type="button"
              className="flex items-center gap-1 p-2 sm:px-3 sm:py-1.5 rounded-full text-xs font-sans font-medium bg-white text-[#1C1917] border border-[#EAE6DF] hover:border-[#D5D0C7] active:scale-95 transition-all shadow-none shrink-0"
              title="Install HappyWife HQ to home screen"
            >
              <DeviceMobile size={14} weight="bold" />
              <span className="hidden sm:inline">Install HQ</span>
            </button>

            <button
              onClick={handleRefreshPrices}
              disabled={isRefreshing}
              type="button"
              className="p-2 rounded-full bg-white text-[#78716C] hover:text-[#1C1917] border border-[#EAE6DF] hover:border-[#D5D0C7] active:scale-90 transition-transform shrink-0"
              title="Re-check store prices"
            >
              <ArrowsClockwise size={14} className={isRefreshing ? "animate-spin text-[#9F2F44]" : ""} />
            </button>

            <button
              onClick={handleLockHq}
              type="button"
              className="p-2 rounded-full bg-white text-[#78716C] hover:text-[#1C1917] border border-[#EAE6DF] hover:border-[#D5D0C7] active:scale-90 transition-transform shrink-0"
              title="Lock HQ screen"
            >
              <LockKey size={14} weight="bold" />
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

      {/* Summary KPI Strip */}
      <section className="max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-6 pb-2">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#EAE6DF] shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
            <div className="text-xs font-sans font-medium text-[#78716C]">Total Wishes</div>
            <div className="font-serif text-xl sm:text-2xl font-normal text-[#1C1917] mt-1">
              {items.length} items
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#EAE6DF] shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
            <div className="text-xs font-sans font-medium text-[#78716C]">Total Value</div>
            <div className="font-mono text-base sm:text-lg font-medium text-[#1C1917] mt-1 flex flex-wrap gap-x-2 gap-y-0.5 items-baseline">
              {currencyTotals.length === 0 ? (
                <span>$0</span>
              ) : (
                currencyTotals.map((ct) => (
                  <span key={ct.currency}>
                    {ct.currency}{ct.total.toLocaleString()}
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 p-4 sm:p-5 rounded-2xl bg-[#FEF8E7] border border-[#F2DEAC]">
            <div className="text-xs font-sans font-medium text-[#8C6207] flex items-center gap-1">
              <Star size={13} weight="fill" />
              <span>Favorited by Her</span>
            </div>
            <div className="font-serif text-xl sm:text-2xl font-normal text-[#8C6207] mt-1">
              {starredCount} Top Priority
            </div>
          </div>
        </div>
      </section>

      {/* Filter and Sort Row */}
      <section className="max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Category Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
            <button
              onClick={() => setActiveType("all")}
              type="button"
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all shrink-0 ${
                activeType === "all"
                  ? "bg-[#1C1917] text-white border border-[#1C1917]"
                  : "bg-white text-[#78716C] border border-[#EAE6DF] hover:border-[#D5D0C7]"
              }`}
            >
              All Types ({items.length})
            </button>

            <button
              onClick={() => setActiveType("starred")}
              type="button"
              className={`flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all shrink-0 ${
                activeType === "starred"
                  ? "bg-[#FEF8E7] text-[#8C6207] border border-[#F2DEAC]"
                  : "bg-white text-[#78716C] border border-[#EAE6DF] hover:border-[#D5D0C7]"
              }`}
            >
              <Star size={13} weight="fill" className={activeType === "starred" ? "text-[#8C6207]" : "text-[#D4AF37]"} />
              <span>Starred ({starredCount})</span>
            </button>

            <button
              onClick={() => setActiveType("secret")}
              type="button"
              className={`flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all shrink-0 ${
                activeType === "secret"
                  ? "bg-[#FDF2F4] text-[#9F2F44] border border-[#F5D0D6]"
                  : "bg-white text-[#78716C] border border-[#EAE6DF] hover:border-[#D5D0C7]"
              }`}
            >
              <LockKey size={13} weight="fill" className={activeType === "secret" ? "text-[#9F2F44]" : "text-[#78716C]"} />
              <span>Surprises ({secretCount})</span>
            </button>

            {PRODUCT_TYPES.map((pt) => {
              const count = items.filter((i) => i.productType === pt.id).length;
              if (count === 0 && activeType !== pt.id) return null;
              return (
                <button
                  key={pt.id}
                  onClick={() => setActiveType(pt.id)}
                  type="button"
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all shrink-0 ${
                    activeType === pt.id
                      ? "bg-[#1C1917] text-white border border-[#1C1917]"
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

          {/* Sort Selector */}
          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            <span className="text-xs font-sans text-[#78716C]">Sort by:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "starred" | "recent" | "price_desc" | "price_asc")}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#EAE6DF] text-xs font-sans font-medium text-[#1C1917] focus:outline-none cursor-pointer"
            >
              <option value="starred">⭐ Starred First</option>
              <option value="recent">Recently Added</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="price_asc">Price: Low to High</option>
            </select>
          </div>
        </div>
      </section>

      {/* Main Responsive Grid List */}
      <main className="max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 flex-1 mt-2">
        {isLoading ? (
          <div className="py-24 flex flex-col items-center justify-center text-[#78716C]">
            <Sparkle size={26} className="animate-spin text-[#9F2F44] mb-2" />
            <p className="font-serif text-sm italic">Loading tracker items...</p>
          </div>
        ) : loadError ? (
          <div className="py-20 text-center rounded-2xl border border-[#F5D0D6] bg-[#FDF2F4] p-8">
            <h4 className="font-serif text-lg font-normal text-[#9F2F44]">
              Unable to load tracker
            </h4>
            <p className="text-xs sm:text-sm font-sans text-[#78716C] mt-1 max-w-sm mx-auto leading-relaxed">
              {loadError}
            </p>
            <button
              type="button"
              onClick={() => {
                setIsLoading(true);
                fetchItems();
              }}
              className="mt-4 px-4 py-2 rounded-xl bg-[#1C1917] hover:bg-[#2E2A27] text-white text-xs font-sans font-medium transition-all"
            >
              Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-20 text-center rounded-2xl border border-dashed border-[#EAE6DF] bg-white p-8 sm:p-12">
            <div className="w-14 h-14 rounded-2xl bg-[#0F172A] text-[#FDE68A] flex items-center justify-center mx-auto mb-4 shadow-sm border border-[#334155]">
              <Gift size={26} weight="fill" />
            </div>
            <h4 className="font-serif text-xl font-normal text-[#1C1917]">
              Your Gift Tracker is Empty
            </h4>
            <p className="text-xs sm:text-sm font-sans text-[#78716C] mt-1.5 max-w-sm mx-auto leading-relaxed">
              Send the wishlist link to your wife so she can start adding gifts, or tap below to plan a secret surprise she won&apos;t see!
            </p>
            <div className="mt-6 flex items-center justify-center gap-3 flex-wrap">
              <button
                onClick={() => setIsAddOpen(true)}
                type="button"
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1C1917] hover:bg-[#2E2A27] text-white text-xs font-sans font-medium transition-all"
              >
                <Plus size={14} weight="bold" />
                <span>Add Surprise Gift</span>
              </button>
              <button
                onClick={handleShareWithWife}
                type="button"
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-[#EAE6DF] hover:border-[#D5D0C7] text-[#1C1917] text-xs font-sans font-medium transition-all"
              >
                <ShareNetwork size={14} weight="bold" />
                <span>Share Link with Wife</span>
              </button>
            </div>
          </div>
        ) : filteredAndSortedItems.length === 0 ? (
          <div className="py-20 text-center rounded-2xl border border-dashed border-[#EAE6DF] bg-white p-8">
            <p className="font-serif text-sm text-[#78716C] italic">
              No items match this category filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredAndSortedItems.map((item) => {
              const typeMeta = PRODUCT_TYPES.find((pt) => pt.id === item.productType) || PRODUCT_TYPES[6];
              const isPurchased = item.status === "purchased" || item.status === "delivered";

              return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between p-4 sm:p-5 rounded-2xl bg-white border transition-all shadow-[0_1px_3px_rgba(0,0,0,0.02)] hover:border-[#D5D0C7] ${
                    item.isStarred
                      ? "border-[#E8D49E] ring-1 ring-[#F2DEAC]/60"
                      : "border-[#EAE6DF]"
                  }`}
                >
                  <div>
                    {/* Top status bar */}
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {item.isSecret ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FDF2F4] text-[#9F2F44] text-[10px] font-sans font-medium border border-[#F5D0D6]">
                            <LockKey size={11} weight="fill" />
                            <span>Secret Surprise</span>
                          </span>
                        ) : item.isStarred ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF8E7] text-[#8C6207] text-[10px] font-sans font-medium border border-[#F2DEAC]">
                            <Star size={11} weight="fill" className="text-[#8C6207]" />
                            <span>Favorited by Her</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF8F5] text-[#78716C] text-[10px] font-sans border border-[#EAE6DF]">
                            Standard Wish
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF8F5] text-[#78716C] text-[10px] font-sans border border-[#EAE6DF]">
                          <span>{getCategoryIcon(item.productType, 11)}</span>
                          <span>{typeMeta.label}</span>
                        </span>
                      </div>

                      <span className="text-[11px] font-sans text-[#A8A29E]">
                        {formatAddedDate(item.createdAt)}
                      </span>
                    </div>

                    {/* Product Media & Info */}
                    <div className="flex items-start gap-3.5">
                      <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-[#FAF8F5] border border-[#EAE6DF] shrink-0">
                        <ItemImage
                          src={item.imageUrl}
                          alt={item.title}
                          productType={item.productType}
                          fill
                          className="object-cover"
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="text-[10px] font-sans font-medium uppercase tracking-widest text-[#78716C] truncate">
                          {item.brandVendor}
                        </div>
                        <h3 className="font-serif text-sm sm:text-base font-normal text-[#1C1917] leading-snug line-clamp-2 mt-0.5">
                          {item.title}
                        </h3>

                        <div className="flex items-baseline gap-1.5 mt-1.5">
                          <span className="font-mono text-sm sm:text-base font-medium text-[#1C1917]">
                            {item.currency}{item.currentPrice.toLocaleString()}
                          </span>
                          {item.hasPriceDrop && item.originalPrice > item.currentPrice && (
                            <span className="text-[10px] font-sans font-medium text-[#2D5837] flex items-center gap-0.5 bg-[#F0F6F2] px-1.5 py-0.5 rounded-md border border-[#CDE3D2]">
                              <TrendDown size={11} weight="bold" />
                              <span>Sale</span>
                            </span>
                          )}
                        </div>

                        {item.variantNotes && (
                          <div className="mt-1 text-[11px] font-sans text-[#78716C]">
                            <span className="text-[#1C1917] font-medium">Notes:</span> {item.variantNotes}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Actions Footer */}
                  <div className="flex items-center justify-between pt-3 mt-3 border-t border-[#EAE6DF] gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        onClick={(e) => handleTogglePurchased(item, e)}
                        type="button"
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-sans font-medium transition-all active:scale-95 ${
                          isPurchased
                            ? "bg-[#F0F6F2] text-[#2D5837] border border-[#CDE3D2]"
                            : "bg-[#FAF8F5] hover:bg-[#F2EFE9] text-[#1C1917] border border-[#EAE6DF]"
                        }`}
                      >
                        <CheckCircle size={14} weight={isPurchased ? "fill" : "bold"} />
                        <span>{isPurchased ? "Purchased! 🎉" : "Mark as Bought"}</span>
                      </button>

                      <button
                        onClick={(e) => handleToggleSecret(item, e)}
                        type="button"
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-sans font-medium transition-all active:scale-95 ${
                          item.isSecret
                            ? "bg-[#FDF2F4] text-[#9F2F44] border border-[#F5D0D6]"
                            : "bg-[#FAF8F5] text-[#78716C] hover:text-[#1C1917] border border-[#EAE6DF]"
                        }`}
                        title={
                          item.isSecret
                            ? "Secret surprise gift (hidden from her). Tap to unhide"
                            : "Tap to hide from her as a secret surprise gift"
                        }
                      >
                        <LockKey size={13} weight={item.isSecret ? "fill" : "bold"} />
                        <span>{item.isSecret ? "Surprise" : "Make Secret"}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={(e) => handleDelete(item.id, e)}
                        type="button"
                        className="p-2 rounded-xl text-[#A8A29E] hover:text-[#9F2F44] hover:bg-[#FDF2F4] active:scale-90 transition-colors"
                        title="Delete item"
                      >
                        <Trash size={15} />
                      </button>

                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1C1917] hover:bg-[#2E2A27] text-white text-xs font-sans font-medium active:scale-95 transition-all"
                      >
                        <span>Store</span>
                        <ArrowUpRight size={12} weight="bold" />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Add Secret Surprise Gift Modal */}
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
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-[#FDF2F4] text-[#9F2F44] border border-[#F5D0D6] flex items-center justify-center">
                  <LockKey size={15} weight="fill" />
                </div>
                <div>
                  <h3 className="font-serif text-lg font-normal text-[#1C1917] leading-tight">
                    Add Secret Surprise Gift
                  </h3>
                  <p className="text-[11px] font-sans text-[#78716C]">
                    Completely hidden from her wishlist
                  </p>
                </div>
              </div>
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

              {/* Paste link & extraction */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-sans font-medium text-[#1C1917]">
                    Product Link (Optional)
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
                    onClick={() => handleExtract()}
                    disabled={isExtracting || !linkInput.trim()}
                    className="px-3 py-2 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EFE9] border border-[#EAE6DF] text-xs font-sans font-medium text-[#1C1917] disabled:opacity-40 transition-all shrink-0"
                  >
                    {isExtracting ? (
                      <ArrowsClockwise size={14} className="animate-spin text-[#9F2F44]" />
                    ) : (
                      "Fetch Details"
                    )}
                  </button>
                </div>
              </div>

              {/* Extraction Preview */}
              {isExtracting ? (
                <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] animate-pulse text-center">
                  <ArrowsClockwise size={18} className="animate-spin text-[#9F2F44] mx-auto mb-1.5" />
                  <p className="font-serif text-xs text-[#78716C] italic">
                    Fetching product details...
                  </p>
                </div>
              ) : (
                imageUrl && (
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF]">
                    <div className="relative w-14 h-14 rounded-lg overflow-hidden bg-white border border-[#EAE6DF] shrink-0">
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
                      <p className="font-serif text-xs text-[#1C1917] truncate">
                        {title}
                      </p>
                      <p className="font-mono text-xs font-medium text-[#1C1917]">
                        {currency}{price || "0"}
                      </p>
                    </div>
                  </div>
                )
              )}

              {/* Product Name */}
              <div>
                <label className="block text-xs font-sans font-medium text-[#1C1917] mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Polène Numéro Dix Bag"
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs font-sans text-[#1C1917] focus:outline-none focus:border-[#1C1917] focus:bg-white transition-all"
                />
              </div>

              {/* Category */}
              <div>
                <label className="block text-xs font-sans font-medium text-[#1C1917] mb-1">
                  Category
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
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
                      <span>{getCategoryIcon(pt.id, 12)}</span>
                      <span>{pt.label}</span>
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
                    placeholder="e.g. Polène, Zara, Tiffany"
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs font-sans text-[#1C1917] focus:outline-none focus:border-[#1C1917] focus:bg-white transition-all"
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
                      className="px-2 py-2 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs font-sans font-medium text-[#1C1917] focus:outline-none focus:border-[#1C1917]"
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

              {/* Secret Gift Notice Box */}
              <div className="p-3 rounded-xl bg-[#FDF2F4] border border-[#F5D0D6] flex items-start gap-2.5">
                <LockKey size={16} weight="fill" className="text-[#9F2F44] shrink-0 mt-0.5" />
                <div className="text-[11px] font-sans text-[#9F2F44] leading-relaxed">
                  <strong>Surprise mode active:</strong> This gift will be saved with secret status and never appears in her view.
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-sans font-medium text-[#1C1917] mb-1">
                  Private Notes (Size, Color, Occasion)
                </label>
                <input
                  type="text"
                  value={variantNotes}
                  onChange={(e) => setVariantNotes(e.target.value)}
                  placeholder="e.g. Ordered in Black, for anniversary surprise"
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-xs font-sans text-[#1C1917] focus:outline-none focus:border-[#1C1917] focus:bg-white transition-all"
                />

                {/* Available sizes from post */}
                {availableSizes.length > 0 && (
                  <div className="mt-2 p-2.5 rounded-xl bg-[#FDF2F4] border border-[#F5D0D6]">
                    <div className="flex items-center gap-1.5 text-xs font-sans font-medium text-[#9F2F44] mb-2">
                      <Sparkle size={13} weight="fill" />
                      <span>Sizes available from post (tap to set):</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {availableSizes.map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setVariantNotes(`US Women ${sz}`)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold tracking-wide transition-all ${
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
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div className="p-4 sm:p-5 border-t border-[#EAE6DF] flex items-center gap-3">
              <button
                type="button"
                onClick={resetAddForm}
                className="flex-1 py-2.5 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EFE9] border border-[#EAE6DF] text-[#78716C] text-xs font-sans font-medium active:scale-98 transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSurpriseItem}
                disabled={!title.trim() || isSaving || isExtracting}
                className="flex-2 py-2.5 rounded-xl bg-[#1C1917] hover:bg-[#2E2A27] text-white text-xs font-sans font-medium tracking-wide active:scale-98 transition-all flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <LockKey size={15} weight="bold" />
                <span>{isSaving ? "Saving..." : isExtracting ? "Extracting..." : "Save Secret Surprise"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HappyWife HQ PWA Install Modal */}
      {showPwaTip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 text-center shadow-2xl relative border border-[#EAE6DF]">
            <button
              onClick={() => setShowPwaTip(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full text-[#78716C] hover:text-[#1C1917] hover:bg-[#FAF8F5]"
            >
              <X size={18} weight="bold" />
            </button>

            <div className="w-14 h-14 rounded-2xl bg-[#0F172A] text-[#FDE68A] flex items-center justify-center mx-auto mb-4 shadow-md border border-[#334155]">
              <Gift size={28} weight="fill" />
            </div>

            <h3 className="font-serif text-xl font-normal text-[#1C1917]">
              Install HappyWife HQ
            </h3>
            <p className="text-xs text-[#78716C] mt-1.5 leading-relaxed">
              Installs your husband gift tracker as a standalone home screen app with stealth dark icon and zero browser toolbars:
            </p>

            <div className="mt-5 text-left space-y-3.5 bg-[#FAF8F5] border border-[#EAE6DF] p-4 rounded-xl text-xs text-[#78716C]">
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

              <div className="pt-2.5 border-t border-[#EAE6DF]">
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

            <button
              onClick={() => setShowPwaTip(false)}
              type="button"
              className="mt-5 w-full py-2.5 rounded-xl bg-[#1C1917] hover:bg-[#2E2A27] text-white text-xs font-sans font-medium transition-all"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
