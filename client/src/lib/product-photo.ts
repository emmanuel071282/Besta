import { LARGE_PHOTOS } from "./large-photos";

/**
 * Catalogue photos are 900px wide, which is too small for the product page on
 * phones and high-resolution screens. Photos listed in large-photos.ts also have
 * a 1500px version at <folder>/large/<name>.webp; the browser picks the best fit.
 */
export function productPhotoSrcSet(url: string | null | undefined): string | undefined {
  const match = url?.match(/^\/products\/([^/]+\/)([^/]+)\.jpg$/);
  if (!match || !LARGE_PHOTOS.has(match[1] + match[2])) return undefined;
  return `${url} 900w, /products/${match[1]}large/${match[2]}.webp 1500w`;
}
