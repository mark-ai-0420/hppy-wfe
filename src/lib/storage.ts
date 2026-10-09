import { WishlistItem, inferProductType } from "@/types/wishlist";

// Clean initial wishlist for user testing
export const INITIAL_WISHLIST_ITEMS: WishlistItem[] = [];

const STORAGE_KEY = "hppy_wishlist_items_v2";

export function getStoredItems(): WishlistItem[] {
  if (typeof window === "undefined") {
    return INITIAL_WISHLIST_ITEMS;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_WISHLIST_ITEMS));
      return INITIAL_WISHLIST_ITEMS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : INITIAL_WISHLIST_ITEMS;
  } catch (err) {
    console.error("Error reading stored items:", err);
    return INITIAL_WISHLIST_ITEMS;
  }
}

export function saveStoredItems(items: WishlistItem[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event("wishlist_updated"));
  } catch (err) {
    console.error("Error saving items to localStorage:", err);
  }
}

export function addItem(item: Omit<WishlistItem, "id" | "createdAt" | "updatedAt" | "priceHistory" | "hasPriceDrop" | "lastCheckedAt">): WishlistItem {
  const current = getStoredItems();
  const now = new Date().toISOString();
  const newItem: WishlistItem = {
    ...item,
    id: "item-" + Date.now(),
    productType: item.productType || inferProductType(item.title, item.url),
    isStarred: Boolean(item.isStarred),
    priceHistory: [
      {
        id: "p-" + Date.now(),
        itemId: "item-" + Date.now(),
        price: item.currentPrice,
        date: now.split("T")[0],
      },
    ],
    hasPriceDrop: item.currentPrice < item.originalPrice,
    lastCheckedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  const updated = [newItem, ...current];
  saveStoredItems(updated);
  return newItem;
}

export function updateItem(id: string, updates: Partial<WishlistItem>): WishlistItem | null {
  const current = getStoredItems();
  const idx = current.findIndex((i) => i.id === id);
  if (idx === -1) return null;

  const existing = current[idx];
  const now = new Date().toISOString();

  let newHistory = existing.priceHistory;
  let hasDrop = existing.hasPriceDrop;

  if (updates.currentPrice !== undefined && updates.currentPrice !== existing.currentPrice) {
    newHistory = [
      ...existing.priceHistory,
      {
        id: "p-" + Date.now(),
        itemId: id,
        price: updates.currentPrice,
        date: now.split("T")[0],
      },
    ];
    hasDrop = updates.currentPrice < existing.originalPrice;
  }

  const updatedItem: WishlistItem = {
    ...existing,
    ...updates,
    priceHistory: newHistory,
    hasPriceDrop: hasDrop,
    updatedAt: now,
  };

  current[idx] = updatedItem;
  saveStoredItems(current);
  return updatedItem;
}

export function deleteItem(id: string): void {
  const current = getStoredItems();
  const filtered = current.filter((i) => i.id !== id);
  saveStoredItems(filtered);
}
