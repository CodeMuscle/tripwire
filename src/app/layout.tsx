import type { Metadata, Viewport } from "next";
import { Red_Hat_Display, Red_Hat_Mono, Red_Hat_Text } from "next/font/google";
import { TopBar } from "@/components/shell/top-bar";
import "./globals.css";

const head = Red_Hat_Display({ subsets: ["latin"], weight: ["600"], variable: "--font-head" });
const text = Red_Hat_Text({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-text" });
const figure = Red_Hat_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-figure" });

export const metadata: Metadata = {
  title: "Tripwire, a token risk scanner",
  description:
    "Paste a token contract or ticker from any chain and get a 0 to 100 risk score with the evidence behind every flag, read from free public sources.",
};

export const viewport: Viewport = {
  themeColor: "#f5f1ea",
  colorScheme: "light",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${head.variable} ${text.variable} ${figure.variable}`}>
      <body>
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
