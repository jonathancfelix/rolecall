import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Rooms are private shared links; keep them out of search results.
      disallow: ["/api/", "/r/"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
