import type { Metadata, Viewport } from "next";
import { Red_Hat_Display, Red_Hat_Mono, Red_Hat_Text } from "next/font/google";
import { CursorGlow } from "@/components/shell/cursor-glow";
import { TopBar } from "@/components/shell/top-bar";
import { THEME_BOOT } from "@/lib/theme-boot";
import "./globals.css";

const head = Red_Hat_Display({ subsets: ["latin"], weight: ["600"], variable: "--font-head" });
const text = Red_Hat_Text({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-text" });
const figure = Red_Hat_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-figure" });

const DESCRIPTION =
  "A multi-chain token risk scanner. Paste a token contract or ticker from any chain and get a 0 to 100 risk score with the evidence behind every flag, read from free public sources.";

export const metadata: Metadata = {
  title: "Tripwire",
  description: DESCRIPTION,
  applicationName: "Tripwire",
  keywords: [
    "token risk scanner",
    "rug pull checker",
    "honeypot check",
    "memecoin",
    "Solana",
    "Base",
    "Ethereum",
    "BNB Chain",
    "DexScreener",
    "whale tracker",
  ],
  openGraph: { type: "website", siteName: "Tripwire", title: "Tripwire", description: DESCRIPTION },
  twitter: { card: "summary", title: "Tripwire", description: DESCRIPTION },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f4f6" },
    { media: "(prefers-color-scheme: dark)", color: "#16181b" },
  ],
  colorScheme: "light dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${head.variable} ${text.variable} ${figure.variable}`} suppressHydrationWarning>
      <head>
        {/* Sets the stored colour mode and look before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body>
        <CursorGlow />
        <TopBar />
        <main id="main" className="mx-auto w-full max-w-[1280px] px-4 pb-24 sm:px-6 lg:px-10">
          {children}
        </main>
        <footer className="border-rule text-muted-foreground mx-auto w-full max-w-[1280px] border-t px-4 py-8 text-sm sm:px-6 lg:px-10">
          <p className="max-w-[75ch]">
            Tripwire reads a token&apos;s condition from public data. It never calls a token safe and cannot see the
            future. Not financial advice. Data: DexScreener, RugCheck, GoPlus Security, honeypot.is, GeckoTerminal,
            Blockscout and the Solana RPC. The optional AI read calls Anthropic with your own key, from your browser.
          </p>
        </footer>
      </body>
    </html>
  );
}
