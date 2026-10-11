export type ItemStatus = "idea" | "planned" | "purchased" | "delivered";
export type PriorityLevel = "must_have" | "dream_item" | "nice_to_have";

export type ProductType =
  | "shoes"
  | "bags"
  | "makeup"
  | "jewelry"
  | "clothing"
  | "fragrance"
  | "other";

export const PRODUCT_TYPES: { id: ProductType; label: string; icon: string }[] = [
  { id: "shoes", label: "Shoes", icon: "👠" },
  { id: "bags", label: "Bags", icon: "👜" },
  { id: "makeup", label: "Makeup & Beauty", icon: "💄" },
  { id: "jewelry", label: "Jewelry", icon: "💍" },
  { id: "clothing", label: "Clothing", icon: "👗" },
  { id: "fragrance", label: "Fragrance", icon: "✨" },
  { id: "other", label: "Other", icon: "🎁" },
];

export interface PricePoint {
  id: string;
  itemId: string;
  price: number;
  date: string; // ISO date string
}

export interface WishlistItem {
  id: string;
  url: string;
  title: string;
  brandVendor: string;
  productType: ProductType; // "shoes", "bags", "makeup", "jewelry", etc.
  currentPrice: number;
  originalPrice: number;
  currency: string;
  imageUrl: string;
  additionalImages?: string[];
  status: ItemStatus;
  priority: PriorityLevel;
  isStarred: boolean; // Wife favorited/starred for high priority
  isSecret: boolean; // Gift surprise toggle (husband only)
  variantNotes?: string; // e.g. "Size 7, Black"
  targetPrice?: number;
  occasion?: string;
  hasPriceDrop: boolean;
  priceHistory: PricePoint[];
  lastCheckedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExtractedProduct {
  url: string;
  title: string;
  brandVendor: string;
  productType?: ProductType;
  price: number | null;
  originalPrice?: number | null;
  currency: string;
  imageUrl: string;
  additionalImages: string[];
  description?: string;
  availability?: string;
  variantNotes?: string;
  availableSizes?: string[];
}

export type FeedViewMode = "cards" | "list";

export type FilterCategory =
  | "all"
  | "starred"
  | "must_have"
  | "secret"
  | "purchased"
  | "sales"
  | "shoes"
  | "bags"
  | "makeup"
  | "jewelry"
  | "clothing"
  | "fragrance";

export function inferProductType(title: string, url: string = ""): ProductType {
  const text = `${title} ${url}`.toLowerCase();

  if (/\b(shoe|shoes|boot|boots|sandal|sandals|heel|heels|sneaker|sneakers|loafer|loafers|mule|mules|pump|pumps|clog|flats|runner|runners|slides?|salomon|xt-?6|cloudtilt|cloudmonster|on-?running|kickstreet|dunk|jordan|samba|gazelle|asics|yeezy|crocs|birkenstock|solelocale|sole)\b/i.test(text)) {
    return "shoes";
  }
  if (/\b(bag|bags|tote|totes|clutch|clutches|purse|purses|crossbody|backpack|satchel|shoulder bag|wallet|polene|chanel|louis vuitton|goyard|hermes|birkin|kelly|dior|gucci|prada)\b/i.test(text)) {
    return "bags";
  }
  if (/\b(lipstick|serum|cream|makeup|mascara|palette|blush|skincare|gloss|foundation|cleanser|lotion|balm|spf|sunscreen|concealer|powder|bronzer|sephora|charlotte tilbury|dior lip|rhode|fenty|rare beauty)\b/i.test(text)) {
    return "makeup";
  }
  if (/\b(earring|earrings|ring|rings|necklace|necklaces|bracelet|bracelets|gold|silver|diamond|hoop|hoops|pendant|jewel|jewelry|mejuri|tiffany|cartier|van cleef)\b/i.test(text)) {
    return "jewelry";
  }
  if (/\b(dress|dresses|top|tops|pant|pants|sweater|sweaters|jacket|jackets|coat|coats|skirt|skirts|linen|shirt|shirts|blouse|knit|cardigan|jeans|trouser|trousers|tee|hoodie|zara|mango|aritzia)\b/i.test(text)) {
    return "clothing";
  }
  if (/\b(perfume|perfumes|parfum|fragrance|fragrances|cologne|scent|eau de parfum|eau de toilette|byredo|diptyque|le labo|jo malone|maison margiela)\b/i.test(text)) {
    return "fragrance";
  }

  return "other";
}

export function formatAddedDate(dateString: string): string {
  try {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays <= 0) return "Added today";
    if (diffDays === 1) return "Added yesterday";
    if (diffDays < 7) return `Added ${diffDays}d ago`;
    if (diffDays < 30) return `Added ${Math.floor(diffDays / 7)}w ago`;
    return `Added ${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  } catch {
    return "Recently added";
  }
}

export function getCurrencySymbol(curr?: string): string {
  if (!curr) return "$";
  const upper = curr.trim().toUpperCase();
  if (upper === "PHP" || upper === "₱") return "₱";
  if (upper === "USD" || upper === "$") return "$";
  if (upper === "EUR" || upper === "€") return "€";
  if (upper === "GBP" || upper === "£") return "£";
  if (upper === "JPY" || upper === "¥") return "¥";
  if (upper === "CAD") return "CA$";
  if (upper === "AUD") return "AU$";
  if (upper === "SGD") return "SG$";
  if (upper === "HKD") return "HK$";
  if (upper === "MYR") return "RM";
  if (upper === "IDR") return "Rp";
  if (upper === "TWD") return "NT$";
  return curr;
}

