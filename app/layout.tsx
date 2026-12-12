import type { Metadata, Viewport } from "next";
import "./globals.css";

const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "RoleCall — fair group-project roles",
    template: "%s · RoleCall",
  },
  description:
    "Create a room, share the link, and rank your top three roles. RoleCall assigns fair roles with random tie-breaks as soon as everyone has picked.",
  applicationName: "RoleCall",
  openGraph: {
    title: "RoleCall — fair group-project roles",
    description:
      "No accounts, no spin wheel. Everyone ranks three roles, and the app reveals a fair assignment when the last person picks.",
    type: "website",
    siteName: "RoleCall",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "RoleCall — fair group-project roles",
    description:
      "Everyone ranks three roles. RoleCall assigns them fairly as soon as the last person picks.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#7c3aed",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
