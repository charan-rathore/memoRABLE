import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/story"].map((path) => ({ url: `https://memo-rable.vercel.app${path}` }));
}
