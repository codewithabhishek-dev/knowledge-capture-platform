import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { AuthRouteGuard, AuthRouteStatus } from "@/features/auth/auth-route-guard";
import { AppThemeProvider } from "@/components/providers/app-theme-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Knowledge Capture Platform",
    template: "%s | Knowledge Capture",
  },
  description:
    "Capture useful text from the web, preserve its source, and organize it in personal workspaces.",
  openGraph: {
    type: "website",
    title: "Knowledge Capture Platform",
    description:
      "Save useful ideas from the web and organize them in your personal knowledge workspace.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`dark ${geistSans.variable} ${geistMono.variable} h-full scroll-pt-[96px] antialiased max-[600px]:scroll-pt-[96px]`}
    >
      <body className="min-h-full flex flex-col bg-background font-sans text-foreground antialiased">
        <Suspense fallback={<AuthRouteStatus />}>
          <AppThemeProvider>
            <AuthRouteGuard>{children}</AuthRouteGuard>
          </AppThemeProvider>
        </Suspense>
      </body>
    </html>
  );
}
