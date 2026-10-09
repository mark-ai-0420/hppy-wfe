import { WishlistItem, inferProductType } from "@/types/wishlist";

// Pre-seeded sample items illustrating all states: sales, secret gifts, sparklines, priorities
export const INITIAL_WISHLIST_ITEMS: WishlistItem[] = [
  {
    id: "item-1",
    url: "https://www.mejuri.com/shop/products/croissant-dome-hoops",
    title: "Croissant Dôme Hoops - 14k Solid Gold",
    brandVendor: "Mejuri",
    productType: "jewelry",
    isStarred: true,
    currentPrice: 398,
    originalPrice: 475,
    currency: "$",
    imageUrl: "https://images.unsplash.com/photo-1630019852942-f89202989a59?q=80&w=900&auto=format&fit=crop",
    status: "idea",
    priority: "must_have",
    isSecret: false,
    variantNotes: "14k Solid Yellow Gold (not vermeil)",
    occasion: "Birthday",
    targetPrice: 400,
    hasPriceDrop: true,
    priceHistory: [
      { id: "p1", itemId: "item-1", price: 475, date: "2026-09-01" },
      { id: "p2", itemId: "item-1", price: 475, date: "2026-09-12" },
      { id: "p3", itemId: "item-1", price: 440, date: "2026-09-20" },
      { id: "p4", itemId: "item-1", price: 398, date: "2026-09-30" },
    ],
    lastCheckedAt: new Date().toISOString(),
    createdAt: "2026-09-01T10:00:00Z",
    updatedAt: new Date().toISOString(),
  },
  {
    id: "item-2",
    url: "https://www.byredo.com/us_en/gypsy-water-eau-de-parfum-100ml",
    title: "Gypsy Water Eau de Parfum - 100ml",
    brandVendor: "Byredo",
    productType: "fragrance",
    isStarred: true,
    currentPrice: 290,
    originalPrice: 290,
    currency: "$",
    imageUrl: "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?q=80&w=900&auto=format&fit=crop",
    status: "planned",
    priority: "dream_item",
    isSecret: true,
    variantNotes: "100ml bottle with complimentary engraving if available",
    occasion: "Anniversary",
    targetPrice: 260,
    hasPriceDrop: false,
    priceHistory: [
      { id: "p5", itemId: "item-2", price: 290, date: "2026-09-05" },
      { id: "p6", itemId: "item-2", price: 290, date: "2026-09-18" },
      { id: "p7", itemId: "item-2", price: 290, date: "2026-09-28" },
    ],
    lastCheckedAt: new Date().toISOString(),
    createdAt: "2026-09-05T14:30:00Z",
    updatedAt: new Date().toISOString(),
  },
  {
    id: "item-3",
    url: "https://www.polene-paris.com/products/numero-un-nano-noir-graine",
    title: "Numéro Un Nano - Textured Black Calf Leather",
    brandVendor: "Polène Paris",
    productType: "bags",
    isStarred: true,
    currentPrice: 380,
    originalPrice: 420,
    currency: "$",
    imageUrl: "https://images.unsplash.com/photo-1584917865442-de89df76afd3?q=80&w=900&auto=format&fit=crop",
    status: "idea",
    priority: "must_have",
    isSecret: false,
    variantNotes: "Textured Noir (Black) with gold hardware",
    occasion: "Christmas",
    targetPrice: 390,
    hasPriceDrop: true,
    priceHistory: [
      { id: "p8", itemId: "item-3", price: 420, date: "2026-09-01" },
      { id: "p9", itemId: "item-3", price: 420, date: "2026-09-15" },
      { id: "p10", itemId: "item-3", price: 380, date: "2026-09-29" },
    ],
    lastCheckedAt: new Date().toISOString(),
    createdAt: "2026-09-01T08:00:00Z",
    updatedAt: new Date().toISOString(),
  },
  {
    id: "item-4",
    url: "https://www.apple.com/shop/buy-watch/apple-watch-hermes",
    title: "Apple Watch Hermès Single Tour Band - Fauve",
    brandVendor: "Apple",
    productType: "other",
    isStarred: false,
    currentPrice: 349,
    originalPrice: 349,
    currency: "$",
    imageUrl: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=900&auto=format&fit=crop",
    status: "purchased",
    priority: "nice_to_have",
    isSecret: true,
    variantNotes: "41mm / 42mm size, Barénia calfskin leather",
    occasion: "Just Because",
    targetPrice: 320,
    hasPriceDrop: false,
    priceHistory: [
      { id: "p11", itemId: "item-4", price: 349, date: "2026-09-10" },
      { id: "p12", itemId: "item-4", price: 349, date: "2026-09-25" },
    ],
    lastCheckedAt: new Date().toISOString(),
    createdAt: "2026-09-10T12:00:00Z",
    updatedAt: new Date().toISOString(),
  },
];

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
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_WISHLIST_ITEMS;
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
