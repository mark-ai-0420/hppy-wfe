import net from "net";
import * as cheerio from "cheerio";
import { GoogleGenAI } from "@google/genai";
import { ExtractedProduct, inferProductType } from "@/types/wishlist";

// Clean and normalize URLs
export function normalizeUrl(inputUrl: string): string {
  let url = inputUrl.trim();
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    url = "https://" + url;
  }
  try {
    const parsed = new URL(url);
    // Strip common affiliate and tracking query params
    const trackingParams = [
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_term",
      "utm_content",
      "fbclid",
      "gclid",
      "ref",
      "ref_",
      "tag",
      "igsh",
      "img_index",
      "dlrf",
    ];
    trackingParams.forEach((param) => parsed.searchParams.delete(param));
    return parsed.toString();
  } catch {
    return url;
  }
}

// Extract vendor name from hostname
export function getVendorFromUrl(urlString: string): string {
  try {
    const parsed = new URL(urlString);
    const host = parsed.hostname.replace(/^www\./, "");

    // Handle Instagram usernames in URL
    if (host.includes("instagram.com")) {
      const match = parsed.pathname.match(/^\/([a-zA-Z0-9._]+)\/(?:p|reel|tv)\//i);
      if (match && !["p", "reel", "tv", "explore", "stories"].includes(match[1])) {
        return match[1];
      }
      return "Instagram Boutique";
    }

    const parts = host.split(".");
    if (parts.length > 0 && parts[0]) {
      return parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
    }
    return host;
  } catch {
    return "Store";
  }
}

import dns from "dns/promises";

// Helper to check if an IP address string is private/internal
export function isPrivateIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    if (ip.startsWith("127.")) return true; // Loopback
    if (ip.startsWith("0.")) return true;
    if (ip.startsWith("10.")) return true; // RFC 1918 Class A
    if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(ip)) return true; // RFC 1918 Class B
    if (ip.startsWith("192.168.")) return true; // RFC 1918 Class C
    if (/^100\.(6[4-9]|[7-9][0-9]|1[0-1][0-9]|12[0-7])\./.test(ip)) return true; // CGNAT
    if (ip.startsWith("169.254.")) return true; // Link-local
    return false;
  }
  if (version === 6) {
    if (ip === "::1" || ip === "0:0:0:0:0:0:0:1") return true; // Loopback
    if (ip === "::") return true; // Unspecified
    if (/^fe[89ab]/i.test(ip)) return true; // Link-local
    if (/^f[cd]/i.test(ip)) return true; // ULA
    if (ip.startsWith("::ffff:")) {
      return isPrivateIp(ip.slice(7));
    }
    return false;
  }
  return true;
}

// Validate that a URL is strictly HTTP(S) and does not point to internal/private hostnames or IPs
export async function isSafePublicUrl(urlString: string): Promise<boolean> {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }

    let hostname = parsed.hostname.toLowerCase();
    if (
      hostname === "localhost" ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      hostname.endsWith(".localhost")
    ) {
      return false;
    }

    if (hostname.startsWith("[") && hostname.endsWith("]")) {
      hostname = hostname.slice(1, -1);
    }

    // Direct IP literal check
    if (net.isIP(hostname)) {
      return !isPrivateIp(hostname);
    }

    // DNS lookup check to prevent DNS rebinding / private hostname resolution
    try {
      const records = await dns.lookup(hostname, { all: true });
      if (!records || records.length === 0) return false;
      for (const record of records) {
        if (isPrivateIp(record.address)) {
          return false;
        }
      }
    } catch {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

import http from "http";
import https from "https";

export interface SafeFetchResponse {
  ok: boolean;
  status: number;
  headers: Headers;
  text: () => Promise<string>;
}

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2MB limit to prevent memory exhaustion
const ABSOLUTE_TIMEOUT_MS = 10000; // 10s hard deadline

// Low-level fetch that pins connection to a validated public IP while preserving TLS SNI
function fetchPinnedUrl(
  targetUrl: string,
  pinnedIp: string,
  headers: Record<string, string>
): Promise<SafeFetchResponse> {
  return new Promise((resolve, reject) => {
    let isSettled = false;
    let absoluteTimer: NodeJS.Timeout | null = null;

    const cleanup = () => {
      if (absoluteTimer) {
        clearTimeout(absoluteTimer);
        absoluteTimer = null;
      }
    };

    const safeReject = (err: Error) => {
      if (isSettled) return;
      isSettled = true;
      cleanup();
      reject(err);
    };

    const safeResolve = (val: SafeFetchResponse) => {
      if (isSettled) return;
      isSettled = true;
      cleanup();
      resolve(val);
    };

    try {
      const parsed = new URL(targetUrl);
      const isHttps = parsed.protocol === "https:";
      const lib = isHttps ? https : http;
      const port = parsed.port ? parseInt(parsed.port, 10) : (isHttps ? 443 : 80);

      const reqHeaders = {
        ...headers,
        Host: parsed.host,
      };

      const req = lib.request(
        {
          host: pinnedIp,
          port,
          path: parsed.pathname + parsed.search,
          method: "GET",
          headers: reqHeaders,
          servername: isHttps ? parsed.hostname : undefined, // Crucial for TLS SNI and cert verification
          timeout: 5000,
        },
        (res) => {
          const resHeaders = new Headers();
          for (const [key, value] of Object.entries(res.headers)) {
            if (value !== undefined) {
              if (Array.isArray(value)) {
                value.forEach((v) => resHeaders.append(key, v));
              } else {
                resHeaders.set(key, value);
              }
            }
          }

          let body = "";
          let receivedBytes = 0;
          res.setEncoding("utf-8");

          res.on("data", (chunk: string) => {
            receivedBytes += Buffer.byteLength(chunk, "utf-8");
            if (receivedBytes > MAX_RESPONSE_BYTES) {
              req.destroy(new Error(`Response exceeded maximum size limit of ${MAX_RESPONSE_BYTES} bytes`));
              safeReject(new Error("Response size limit exceeded"));
              return;
            }
            body += chunk;
          });

          res.on("end", () => {
            safeResolve({
              ok: (res.statusCode || 0) >= 200 && (res.statusCode || 0) < 300,
              status: res.statusCode || 0,
              headers: resHeaders,
              text: async () => body,
            });
          });

          res.on("error", (err) => {
            safeReject(err);
          });

          res.on("close", () => {
            if (!res.complete && !isSettled) {
              safeReject(new Error("Response stream closed prematurely before completion"));
            }
          });
        }
      );

      // Enforce hard absolute deadline across connect + header + body streaming
      absoluteTimer = setTimeout(() => {
        req.destroy(new Error("Request exceeded absolute timeout deadline"));
        safeReject(new Error("Request timed out"));
      }, ABSOLUTE_TIMEOUT_MS);

      req.on("timeout", () => {
        req.destroy(new Error("Socket inactivity timeout"));
        safeReject(new Error("Socket inactivity timeout"));
      });

      req.on("error", (err) => {
        safeReject(err);
      });

      req.end();
    } catch (err) {
      safeReject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

// Safe fetch wrapper that validates every redirect target against SSRF and pins to resolved public IP
export async function safeFetchWithRedirects(
  targetUrl: string,
  headers: Record<string, string> = {},
  maxRedirects: number = 5
): Promise<SafeFetchResponse | null> {
  let currentUrl = targetUrl;
  let redirectsCount = 0;

  while (redirectsCount <= maxRedirects) {
    let parsed: URL;
    try {
      parsed = new URL(currentUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return null;
      }
    } catch {
      return null;
    }

    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === "localhost" ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      hostname.endsWith(".localhost")
    ) {
      return null;
    }

    let pinnedIp = "";
    if (net.isIP(hostname)) {
      if (isPrivateIp(hostname)) return null;
      pinnedIp = hostname;
    } else {
      try {
        const records = await dns.lookup(hostname, { all: true });
        const safe = records.filter((r) => !isPrivateIp(r.address));
        if (safe.length === 0) return null;
        pinnedIp = safe[0].address;
      } catch {
        return null;
      }
    }

    try {
      const res = await fetchPinnedUrl(currentUrl, pinnedIp, headers);
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location) return res;
        try {
          currentUrl = new URL(location, currentUrl).toString();
        } catch {
          return null;
        }
        redirectsCount++;
        continue;
      }
      return res;
    } catch (err) {
      console.warn("safeFetchWithRedirects connection error:", err);
      return null;
    }
  }

  return null;
}

// Clean price strings into numeric value and canonical currency
export function parsePriceString(priceStr: string | null | undefined): {
  price: number | null;
  currency: string;
} {
  if (!priceStr) return { price: null, currency: "USD" };

  const cleaned = priceStr.trim();

  // Detect currency symbol or standard code (check qualified symbols like CA$, AU$, SG$, HK$ first)
  let currency = "USD";
  if (cleaned.includes("CA$") || cleaned.toUpperCase().includes("CAD")) currency = "CAD";
  else if (cleaned.includes("AU$") || cleaned.toUpperCase().includes("AUD")) currency = "AUD";
  else if (cleaned.includes("SG$") || cleaned.toUpperCase().includes("SGD")) currency = "SGD";
  else if (cleaned.includes("HK$") || cleaned.toUpperCase().includes("HKD")) currency = "HKD";
  else if (cleaned.includes("€") || cleaned.toUpperCase().includes("EUR")) currency = "EUR";
  else if (cleaned.includes("£") || cleaned.toUpperCase().includes("GBP")) currency = "GBP";
  else if (cleaned.includes("₱") || cleaned.toUpperCase().includes("PHP")) currency = "PHP";
  else if (cleaned.includes("¥") || cleaned.toUpperCase().includes("JPY")) currency = "JPY";
  else if (cleaned.includes("$") || cleaned.toUpperCase().includes("USD")) currency = "USD";

  // Match numbers with possible comma/dot decimal
  const match = cleaned.match(/[\d,.]+/);
  if (!match) return { price: null, currency };

  let numStr = match[0];
  const hasComma = numStr.includes(",");
  const hasDot = numStr.includes(".");

  if (hasComma && hasDot) {
    if (numStr.lastIndexOf(",") > numStr.lastIndexOf(".")) {
      // European format: 1.299,00 -> remove dots, replace comma with dot
      numStr = numStr.replace(/\./g, "").replace(",", ".");
    } else {
      // Standard format: 1,299.00 -> remove commas
      numStr = numStr.replace(/,/g, "");
    }
  } else if (hasComma && !hasDot) {
    // Only comma present. E.g.: "10,000", "$1,299" (thousands) vs "12,50" (decimal)
    const parts = numStr.split(",");
    // If exactly 2 parts and the last part has 2 digits, it is likely a decimal comma (e.g. 12,50)
    // If the last part has 3 digits, or there are multiple commas, it's thousands (e.g. 10,000 or 1,200,000)
    if (parts.length === 2 && parts[1].length === 2) {
      numStr = numStr.replace(",", ".");
    } else {
      numStr = numStr.replace(/,/g, "");
    }
  } else if (!hasComma && hasDot) {
    // Only dot present. E.g.: "129.99" (standard decimal) vs "1.299" or "1.299.000" (European thousands)
    const parts = numStr.split(".");
    if (parts.length > 2) {
      // Multiple dots: definitely thousands grouping (e.g. 1.200.000)
      numStr = numStr.replace(/\./g, "");
    } else if (parts.length === 2 && parts[1].length === 3) {
      // Single dot with exactly 3 digits after it: check context or assume thousands if currency is EUR/IDR/etc.
      // or whole integer pricing without decimals (e.g. 1.299 EUR)
      if (currency === "EUR" || currency === "JPY" || currency === "IDR" || currency === "VND") {
        numStr = parts[0] + parts[1];
      }
    }
  }

  const parsedNum = parseFloat(numStr);
  return {
    price: isNaN(parsedNum) ? null : parsedNum,
    currency,
  };
}

// Dedicated parser for social platforms (Instagram, TikTok, Threads)
export function parseSocialPost(
  ogTitle: string,
  ogDesc: string,
  ogImage: string,
  targetUrl: string
): {
  title: string;
  brandVendor: string;
  price: number | null;
  currency: string;
  imageUrl: string;
  additionalImages: string[];
  variantNotes?: string;
  availableSizes?: string[];
  captionText: string;
} {
  let brand = "";
  const onIgMatch = ogTitle.match(/^(.+?)\s+on\s+Instagram\s*:/i);
  if (onIgMatch) {
    brand = onIgMatch[1].trim();
  } else {
    const postByMatch = ogTitle.match(/by\s+([^•:\n]+)/i);
    if (postByMatch) {
      brand = postByMatch[1].trim();
    } else {
      const urlMatch = targetUrl.match(/instagram\.com\/([a-zA-Z0-9._]+)\/(?:p|reel|tv)\//i);
      if (urlMatch && !["p", "reel", "tv", "explore", "stories"].includes(urlMatch[1])) {
        brand = urlMatch[1];
      }
    }
  }

  let caption = "";
  const quoteMatch = ogTitle.match(/["“]([\s\S]*)["”]$/);
  if (quoteMatch) {
    caption = quoteMatch[1];
  } else {
    const descQuoteMatch = ogDesc.match(/["“]([\s\S]*)["”]$/);
    caption = descQuoteMatch ? descQuoteMatch[1] : ogDesc || ogTitle;
  }

  const lines = caption
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const isPhilippineContext =
    /(\bph\b|philippines|manila|metro\s*manila|nationwide|gcash|bdo|bpi|lalamove|solelocale|kickstreet)/i.test(
      `${brand} ${targetUrl} ${caption}`
    );

  const promoRegex =
    /^(?:price\s*drop|price\s*update|markdown|clearance|restock(?:ed)?|back\s*in\s*stock|pre-?order|new\s*arrival(?:s)?|just\s*in|just\s*landed|latest\s*drop|new\s*color(?:way)?(?:s)?|new\s*colour(?:way)?(?:s)?|fresh\s*color(?:way)?|on\s*hand|ready\s*to\s*ship|sale|for\s*sale|wts|fs|available(?:\s*now)?|up\s*for\s*grabs|hot\s*item|authentic|100%\s*authentic|original|flash\s*sale|payday\s*sale|limited(?:\s*stock)?|steal(?:\s*price|\s*deal)?|instock|in\s*stock)[\s!🚨‼️✨🔥⚡️🎉🖤📢💥👟📦]*$/i;

  const ctaRegex =
    /^(?:message\s*us|dm\s*us|pm\s*us|comment|how\s*to\s*order|order\s*via|shipping|eta|prices?\s*may\s*change|sizes?\s*(?:are|is)\s*subject|no\s*return|viber|whatsapp|we\s*ship|nationwide|metro\s*manila|terms|inquire|inquiries|all\s*sales\s*final)[\s\S]*/i;

  let productTitle = "";
  let price: number | null = null;
  let currency = isPhilippineContext ? "PHP" : "USD";
  let detectedSizes = "";
  let conditionNote = "";
  let parsedSizes: string[] = [];

  for (const line of lines) {
    // 1. Detect price
    if (price === null) {
      // A. Standard currency symbol + number: e.g. ₱10,990 or $120
      const standardMatch = line.match(
        /(?:price|srp|starts?\s+at|selling\s+for|now)?\s*[:\s-]*([₱$€£¥]|(?:php|usd|eur|gbp|aud|cad|sgd|hkd|jpy))\s*([\d,]+(?:\.\d{1,2})?)/i
      );
      if (standardMatch) {
        const parsed = parsePriceString(`${standardMatch[1]} ${standardMatch[2]}`);
        if (parsed.price !== null) {
          price = parsed.price;
          currency = parsed.currency;
        }
      }

      // B. Price tag emoji: e.g. 🏷️ 10,990 or 🏷 10,990 or &#x1f3f7;&#xfe0f; 10,990
      if (price === null) {
        const emojiMatch = line.match(
          /(?:🏷️?|&#x1f3f7;(?:&#xfe0f;)?|\uD83C\uDFF7(?:\uFE0F)?)\s*[:\s-]*([₱$€£¥]|(?:php|usd|eur|gbp|aud|cad|sgd|hkd|jpy))?\s*([\d,]+(?:\.\d{1,2})?)/iu
        );
        if (emojiMatch) {
          const rawCurr = emojiMatch[1];
          const rawNum = emojiMatch[2]?.replace(/,/g, "");
          const num = parseFloat(rawNum);
          if (Number.isFinite(num) && num > 0) {
            price = num;
            if (rawCurr) {
              const parsed = parsePriceString(`${rawCurr} ${rawNum}`);
              currency = parsed.currency;
            } else {
              currency = isPhilippineContext ? "PHP" : "USD";
            }
          }
        }
      }

      // C. Explicit "Price: 10,990" or "SRP 10,990"
      if (price === null) {
        const wordMatch = line.match(
          /\b(?:price|srp|steals?|selling\s+for|now)\s*[:\s-]+\s*([₱$€£¥]|(?:php|usd|eur|gbp|aud|cad|sgd|hkd|jpy))?\s*([\d,]+(?:\.\d{1,2})?)/i
        );
        if (wordMatch) {
          const rawCurr = wordMatch[1];
          const rawNum = wordMatch[2]?.replace(/,/g, "");
          const num = parseFloat(rawNum);
          if (Number.isFinite(num) && num > 0) {
            price = num;
            if (rawCurr) {
              const parsed = parsePriceString(`${rawCurr} ${rawNum}`);
              currency = parsed.currency;
            } else {
              currency = isPhilippineContext ? "PHP" : "USD";
            }
          }
        }
      }

      // D. Number with PHP / pesos suffix: e.g. "10,990 PHP" or "10,990 pesos"
      if (price === null) {
        const suffixMatch = line.match(
          /\b([\d,]+(?:\.\d{1,2})?)\s*(?:php|pesos?|usd|eur|gbp|sgd)\b/i
        );
        if (suffixMatch) {
          const rawNum = suffixMatch[1]?.replace(/,/g, "");
          const num = parseFloat(rawNum);
          if (Number.isFinite(num) && num > 0) {
            price = num;
            const matchCurr = line.match(/\b(php|pesos?|usd|eur|gbp|sgd)\b/i)?.[1]?.toLowerCase();
            currency =
              matchCurr === "php" || matchCurr?.startsWith("peso")
                ? "PHP"
                : (matchCurr?.toUpperCase() || "USD");
          }
        }
      }
    }

    // 2. Detect size / variant / color
    const isDedicatedSizeLine =
      /\b(?:us\s*(?:women|womens|men|mens|wmns|grade\s*school|gs)?|uk|eu)\s*(?:\d(?:\.5)?(?:\s*[\/,]\s*\d(?:\.5)?)+)\b|\b(?:sizes?|size)\s*[:\s-]\s*[\d\w\s\.\/,]+/i.test(
        line
      );

    if (isDedicatedSizeLine && !detectedSizes && !ctaRegex.test(line)) {
      detectedSizes = line.trim();
      const numMatch = line.match(/\b(?:\d(?:\.5)?(?:\s*[\/,]\s*\d(?:\.5)?)+)\b/);
      if (numMatch) {
        parsedSizes = numMatch[0]
          .split(/[\/,]/)
          .map((s) => s.trim())
          .filter(Boolean);
      }
    }

    const isConditionLine =
      /\b(?:condition|bnib|bnds|brand\s*new|on\s*hand|authentic|flawless|deadstock)\b/i.test(
        line
      );

    if (isConditionLine && !conditionNote && !isDedicatedSizeLine && !ctaRegex.test(line)) {
      conditionNote = line.trim();
    }

    // 3. Detect product title
    const isPriceLine =
      /(?:🏷️?|&#x1f3f7;|price|srp|[\d,]{3,})/i.test(line) &&
      /([\d,]+(?:\.\d{1,2})?)/.test(line);

    if (
      !productTitle &&
      !promoRegex.test(line) &&
      !ctaRegex.test(line) &&
      !isDedicatedSizeLine &&
      !isConditionLine &&
      !isPriceLine &&
      line.length > 2
    ) {
      let cleanedLine = line.trim();
      if (
        (cleanedLine.startsWith('"') && cleanedLine.endsWith('"')) ||
        (cleanedLine.startsWith("“") && cleanedLine.endsWith("”")) ||
        (cleanedLine.startsWith("'") && cleanedLine.endsWith("'"))
      ) {
        cleanedLine = cleanedLine.slice(1, -1).trim();
      }
      productTitle = cleanedLine;
    }
  }

  const variantNotes = detectedSizes
    ? conditionNote
      ? `${detectedSizes} • ${conditionNote}`
      : detectedSizes
    : conditionNote || undefined;

  return {
    title: productTitle || (brand ? `${brand} Item` : "Instagram Boutique Item"),
    brandVendor: brand || "Instagram Boutique",
    price,
    currency,
    imageUrl: ogImage || "",
    additionalImages: ogImage ? [ogImage] : [],
    variantNotes,
    availableSizes: parsedSizes.length > 0 ? parsedSizes : undefined,
    captionText: caption,
  };
}

// Dedicated parser for Zalora e-commerce pages
export function extractZaloraProduct(
  $: cheerio.CheerioAPI,
  targetUrl: string
): Partial<ExtractedProduct> | null {
  const nextDataScript = $("script#__NEXT_DATA__").html();
  if (!nextDataScript) return null;
  try {
    const nextData = JSON.parse(nextDataScript);
    const p = nextData.props?.pageProps?.preloadedState?.pdv?.product;
    if (!p) return null;

    const rawBrand = (p.Brand || "").trim();
    const brand = rawBrand
      ? rawBrand
          .split(" ")
          .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join(" ")
      : "";

    const rawName = (p.Name || "").trim();
    let title = rawName;
    if (brand && !title.toLowerCase().includes(brand.toLowerCase())) {
      title = `${brand} ${title}`;
    }

    const specialPrice = p.SpecialPrice ? parseFloat(p.SpecialPrice) : null;
    const regularPrice = p.Price ? parseFloat(p.Price) : null;
    const price =
      specialPrice && Number.isFinite(specialPrice) && specialPrice > 0
        ? specialPrice
        : regularPrice;
    const originalPrice =
      specialPrice && regularPrice && regularPrice > specialPrice ? regularPrice : undefined;

    let currency = "PHP";
    if (targetUrl.includes(".sg")) currency = "SGD";
    else if (targetUrl.includes(".my")) currency = "MYR";
    else if (targetUrl.includes(".co.id")) currency = "IDR";
    else if (targetUrl.includes(".hk")) currency = "HKD";
    else if (targetUrl.includes(".tw")) currency = "TWD";

    const additionalImages: string[] = [];
    if (p.MainImageUrl) additionalImages.push(p.MainImageUrl);
    $('meta[property="og:image"]').each((_, el) => {
      const src = $(el).attr("content");
      if (src && !additionalImages.includes(src)) additionalImages.push(src);
    });
    const imageUrl = additionalImages[0] || "";

    const allSizes: string[] = [];
    const inStockSizes: string[] = [];
    if (Array.isArray(p.Simples)) {
      p.Simples.forEach((s: Record<string, unknown>) => {
        if (s.Size) {
          const sizeStr = String(s.Size).trim();
          if (sizeStr && !allSizes.includes(sizeStr)) {
            allSizes.push(sizeStr);
          }
          const quantity = Number(s.Quantity) || 0;
          const stockStatus = Number(s.StockStatus) || 0;
          if ((quantity > 0 || stockStatus === 1) && !inStockSizes.includes(sizeStr)) {
            inStockSizes.push(sizeStr);
          }
        }
      });
    }

    let variantNotes = "";
    if (p.Color) {
      variantNotes = `Color: ${p.Color}`;
    }
    if (inStockSizes.length > 0) {
      variantNotes = variantNotes
        ? `${variantNotes} • In stock: ${inStockSizes.join(", ")}`
        : `In stock: ${inStockSizes.join(", ")}`;
    }

    return {
      title,
      brandVendor: brand || "Zalora",
      price,
      originalPrice,
      currency,
      imageUrl,
      additionalImages,
      variantNotes,
      availableSizes: allSizes.length > 0 ? allSizes : undefined,
    };
  } catch {
    return null;
  }
}

// Generic parser for Next.js e-commerce sites embedding catalog in __NEXT_DATA__
export function extractNextDataProduct(
  $: cheerio.CheerioAPI
): Partial<ExtractedProduct> | null {
  const nextDataScript = $("script#__NEXT_DATA__").html();
  if (!nextDataScript) return null;
  try {
    const nextData = JSON.parse(nextDataScript);
    const pp = nextData.props?.pageProps;
    if (!pp) return null;

    let foundProduct: Record<string, unknown> | null = null;
    if (pp.product && typeof pp.product === "object") {
      foundProduct = pp.product as Record<string, unknown>;
    } else if (pp.initialState?.product && typeof pp.initialState.product === "object") {
      foundProduct = pp.initialState.product as Record<string, unknown>;
    } else if (pp.preloadedState?.product && typeof pp.preloadedState.product === "object") {
      foundProduct = pp.preloadedState.product as Record<string, unknown>;
    }

    if (!foundProduct) return null;

    const title = foundProduct.title || foundProduct.name || foundProduct.productName;
    const brandObj = foundProduct.brand;
    const brand =
      typeof brandObj === "object" && brandObj !== null
        ? (brandObj as Record<string, unknown>).name
        : brandObj || foundProduct.vendor;
    const priceObj = foundProduct.price;
    const priceRaw =
      typeof priceObj === "object" && priceObj !== null
        ? (priceObj as Record<string, unknown>).amount
        : priceObj || foundProduct.currentPrice || foundProduct.salePrice;
    const currRaw =
      typeof priceObj === "object" && priceObj !== null
        ? (priceObj as Record<string, unknown>).currency
        : foundProduct.currency || foundProduct.priceCurrency;

    let parsedPrice: number | null = null;
    if (typeof priceRaw === "number") parsedPrice = priceRaw;
    else if (typeof priceRaw === "string")
      parsedPrice = parseFloat(priceRaw.replace(/[^0-9.]/g, ""));

    return {
      title: typeof title === "string" ? title.trim() : undefined,
      brandVendor: typeof brand === "string" ? brand.trim() : undefined,
      price: parsedPrice,
      currency: typeof currRaw === "string" ? currRaw.toUpperCase() : undefined,
    };
  } catch {
    return null;
  }
}

export async function extractProductMetadata(
  rawUrl: string
): Promise<ExtractedProduct> {
  const targetUrl = normalizeUrl(rawUrl);
  const vendorFallback = getVendorFromUrl(targetUrl);

  const result: ExtractedProduct = {
    url: targetUrl,
    title: "",
    brandVendor: vendorFallback,
    price: null,
    currency: "$",
    imageUrl: "",
    additionalImages: [],
  };

  // SSRF Protection: Reject private/internal IP ranges and non-HTTP protocols
  const isSafe = await isSafePublicUrl(targetUrl);
  if (!isSafe) {
    return result;
  }

  const isSocial = /instagram\.com|threads\.net|tiktok\.com|facebook\.com/i.test(targetUrl);

  let html = "";
  let captionText = "";

  // 1. Fetching strategy:
  // Social sites (Instagram, Threads, TikTok, Facebook) gate non-logged-in browser requests,
  // but unfurl rich metadata when requested by social crawler bots.
  const crawlerUA = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
  const browserUA =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";

  const primaryUA = isSocial ? crawlerUA : browserUA;

  try {
    const res = await safeFetchWithRedirects(targetUrl, {
      "User-Agent": primaryUA,
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
    });

    if (res && res.ok) {
      html = await res.text();
    }
  } catch (err) {
    console.warn("Failed to direct fetch URL, trying fallback crawler:", err);
  }

  // If standard fetch returned empty or anti-bot shell on an e-commerce site, retry with crawler UA
  if (
    !html ||
    (!isSocial &&
      (html.includes("Robot Check") ||
        html.includes("Access Denied") ||
        html.includes("Attention Required")))
  ) {
    try {
      const retryRes = await safeFetchWithRedirects(targetUrl, {
        "User-Agent": crawlerUA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      });
      if (retryRes && retryRes.ok) {
        html = await retryRes.text();
      }
    } catch {
      // Ignore retry error
    }
  }

  if (html) {
    const $ = cheerio.load(html);

    const ogTitle = $('meta[property="og:title"]').attr("content") || "";
    const ogDesc = $('meta[property="og:description"]').attr("content") || "";
    const ogImage = $('meta[property="og:image"]').attr("content") || "";
    const twitterTitle = $('meta[name="twitter:title"]').attr("content") || "";
    const twitterImage = $('meta[name="twitter:image"]').attr("content") || "";

    // 2. Specialized Social Parser for Instagram / Threads
    if (isSocial || /instagram|solelocale/i.test(ogTitle)) {
      const socialExtracted = parseSocialPost(
        ogTitle || twitterTitle,
        ogDesc,
        ogImage || twitterImage,
        targetUrl
      );

      result.title = socialExtracted.title;
      result.brandVendor = socialExtracted.brandVendor;
      result.price = socialExtracted.price;
      result.currency = socialExtracted.currency;
      result.imageUrl = socialExtracted.imageUrl;
      result.additionalImages = socialExtracted.additionalImages;
      result.variantNotes = socialExtracted.variantNotes;
      result.availableSizes = socialExtracted.availableSizes;
      captionText = socialExtracted.captionText;
    } else {
      // 3. E-Commerce Platforms & Hydration Parsers
      const isZalora = /zalora\.(?:com\.ph|com\.my|sg|co\.id|com|hk|tw)/i.test(targetUrl);
      const zaloraData = isZalora ? extractZaloraProduct($, targetUrl) : null;
      if (zaloraData) {
        if (zaloraData.title) result.title = zaloraData.title;
        if (zaloraData.brandVendor) result.brandVendor = zaloraData.brandVendor;
        if (zaloraData.price !== undefined && zaloraData.price !== null) result.price = zaloraData.price;
        if (zaloraData.originalPrice) result.originalPrice = zaloraData.originalPrice;
        if (zaloraData.currency) result.currency = zaloraData.currency;
        if (zaloraData.imageUrl) result.imageUrl = zaloraData.imageUrl;
        if (zaloraData.additionalImages && zaloraData.additionalImages.length > 0) {
          result.additionalImages = zaloraData.additionalImages;
        }
        if (zaloraData.variantNotes) result.variantNotes = zaloraData.variantNotes;
        if (zaloraData.availableSizes && zaloraData.availableSizes.length > 0) {
          result.availableSizes = zaloraData.availableSizes;
        }
      }

      // Standard Fallbacks if title is still missing
      const docTitle = $("title").text();
      const h1Title = $("h1").first().text();

      if (!result.title) {
        result.title = (ogTitle || twitterTitle || h1Title || docTitle || "")
          .replace(/\s+/g, " ")
          .trim();
      }

      // Vendor / Brand
      if (result.brandVendor === vendorFallback || !result.brandVendor) {
        const ogSiteName = $('meta[property="og:site_name"]').attr("content");
        const metaBrand = $('meta[name="brand"], meta[property="product:brand"]').attr("content");
        if (ogSiteName?.trim()) {
          result.brandVendor = ogSiteName.trim();
        } else if (metaBrand?.trim()) {
          result.brandVendor = metaBrand.trim();
        }
      }

      // Images
      if (!result.imageUrl || result.additionalImages.length === 0) {
        const images: string[] = [];
        const linkImage = $('link[rel="image_src"]').attr("href");

        if (ogImage) images.push(ogImage);
        if (twitterImage && !images.includes(twitterImage)) images.push(twitterImage);
        if (linkImage && !images.includes(linkImage)) images.push(linkImage);

        $('img[src*="product"], img[id*="landingImage"], img[class*="product"]').each((_, el) => {
          const src = $(el).attr("src") || $(el).attr("data-src") || $(el).attr("data-old-hires");
          if (src && !images.includes(src) && !src.includes(".svg") && !src.includes("icon")) {
            images.push(src);
          }
        });

        const formatted = images.map((img) => {
          try {
            return new URL(img, targetUrl).toString();
          } catch {
            return img;
          }
        });

        if (formatted.length > 0) {
          result.additionalImages = Array.from(new Set([...(result.additionalImages || []), ...formatted]));
          if (!result.imageUrl) {
            result.imageUrl = result.additionalImages[0];
          }
        }
      }

      // JSON-LD Microdata schema parsing
      $('script[type="application/ld+json"]').each((_, elem) => {
        try {
          const text = $(elem).html();
          if (!text) return;
          const data = JSON.parse(text);

          const items = Array.isArray(data)
            ? data
            : Array.isArray(data["@graph"])
            ? data["@graph"]
            : [data];
          const productObj = items.find(
            (item: Record<string, unknown>) =>
              item &&
              (item["@type"] === "Product" ||
                (Array.isArray(item["@type"]) && (item["@type"] as unknown[]).includes("Product")))
          );

          if (productObj) {
            if (!result.title && productObj.name) {
              result.title = String(productObj.name).trim();
            }
            if (productObj.brand?.name) {
              result.brandVendor = String(productObj.brand.name).trim();
            }
            if (productObj.image) {
              const schemaImg = Array.isArray(productObj.image)
                ? productObj.image[0]
                : typeof productObj.image === "object"
                ? productObj.image.url
                : productObj.image;
              if (schemaImg && !result.imageUrl) {
                result.imageUrl = String(schemaImg);
              }
            }

            const offers = Array.isArray(productObj.offers)
              ? productObj.offers[0]
              : productObj.offers;
            if (offers && offers.price !== undefined) {
              const { price, currency } = parsePriceString(String(offers.price));
              result.price = price;
              if (offers.priceCurrency) {
                result.currency = offers.priceCurrency.toUpperCase();
              } else {
                result.currency = currency;
              }
            }
          }
        } catch {
          // Ignore json-ld syntax errors
        }
      });

      // OpenGraph & Meta Price Fallbacks
      if (result.price === null) {
        const ogPrice =
          $('meta[property="product:price:amount"]').attr("content") ||
          $('meta[property="og:price:amount"]').attr("content") ||
          $('meta[name="price"]').attr("content");

        const ogCurrency =
          $('meta[property="product:price:currency"]').attr("content") ||
          $('meta[property="og:price:currency"]').attr("content");

        if (ogPrice) {
          const parsed = parsePriceString(ogPrice);
          result.price = parsed.price;
          if (ogCurrency) {
            result.currency = ogCurrency.toUpperCase();
          } else {
            result.currency = parsed.currency;
          }
        }
      }

      // Common HTML Price classes fallback
      if (result.price === null) {
        const priceText = $(
          ".price, .product-price, .a-price .a-offscreen, [data-price], [itemprop='price']"
        )
          .first()
          .text();
        if (priceText) {
          const parsed = parsePriceString(priceText);
          result.price = parsed.price;
          result.currency = parsed.currency;
        }
      }

      // Next.js generic hydration state fallback
      if (result.price === null || !result.title) {
        const nextData = extractNextDataProduct($);
        if (nextData) {
          if (!result.title && nextData.title) result.title = nextData.title;
          if ((result.brandVendor === vendorFallback || !result.brandVendor) && nextData.brandVendor) {
            result.brandVendor = nextData.brandVendor;
          }
          if (result.price === null && nextData.price !== null && nextData.price !== undefined) {
            result.price = nextData.price;
            if (nextData.currency) result.currency = nextData.currency;
          }
        }
      }
    }
  }

  // 4. Gemini API Fallback if crucial data (title or price) is missing and API key exists
  const isDataIncomplete = !result.title || result.price === null || !result.imageUrl;
  const apiKey = process.env.GEMINI_API_KEY;

  if (isDataIncomplete && apiKey && html) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const $ = cheerio.load(html);
      $("script, style, noscript, svg, path, iframe").remove();

      // For social or empty pages, pass the caption or og text, else body text
      const textToAnalyze = captionText || $("body").text().slice(0, 4000);

      const prompt = `Extract product details from this webpage content into JSON format.
URL: ${targetUrl}
Content snippet:
${textToAnalyze}

Respond strictly with valid JSON conforming to:
{
  "title": "Clean concise product name",
  "price": 129.99 (number only, or null if unknown),
  "currency": "$" (or "€", "£", "₱"),
  "brand": "Brand or store name",
  "variantNotes": "e.g. Size 7, Black" (optional string)
}`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      const responseText = response.text;
      if (responseText) {
        const parsedAI = JSON.parse(responseText);
        if (!result.title && parsedAI.title) result.title = parsedAI.title;
        if (result.price === null && typeof parsedAI.price === "number") {
          result.price = parsedAI.price;
          if (parsedAI.currency) result.currency = parsedAI.currency;
        }
        if ((result.brandVendor === vendorFallback || !result.brandVendor) && parsedAI.brand)
          result.brandVendor = parsedAI.brand;
        if (!result.variantNotes && parsedAI.variantNotes)
          result.variantNotes = parsedAI.variantNotes;
      }
    } catch (geminiError) {
      console.warn("Gemini extraction fallback error:", geminiError);
    }
  }

  // 5. Final sanitization & category inference
  if (!result.title || result.title === "Instagram") {
    result.title = `${vendorFallback} Item`;
  }
  if (!result.imageUrl) {
    result.imageUrl =
      "https://images.unsplash.com/photo-1549465220-1a8b9238cd48?q=80&w=800&auto=format&fit=crop";
  }

  result.productType = inferProductType(
    `${result.title} ${result.variantNotes || ""} ${captionText}`,
    targetUrl
  );

  return result;
}
