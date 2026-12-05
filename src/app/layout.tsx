import type { Metadata } from "next";
import { Geist_Mono, Inter, Sacramento } from "next/font/google";
import { ThemeProvider } from "next-themes";
// Astryx cascade layer order MUST be the first stylesheet in the bundle
// (Next.js hoists imported CSS above inline CSS, so the @layer statement
// cannot live inside globals.css).
import "./layers.css";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { GOOGLE_FONTS_HREF } from "@/lib/types";

// Apple typography (uploaded DESIGN.md) is wired in globals.css:
// -apple-system/BlinkMacSystemFont resolves to real SF Pro Display/Text on
// Apple devices; Inter is the closest open substitute elsewhere. The Google
// Fonts stylesheet below additionally serves the live-preview font options
// (Manrope, Poppins, Sora, ...) used by generated previews.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Sacramento - the MrDesign.md identity font. A monoline calligraphy script
// that matches the signature-style logo; reserved for brand moments only
// (landing hero headline, footer wordmark) at display sizes. UI and body
// text stay on Inter - script faces never carry functional text.
const sacramento = Sacramento({
  variable: "--font-sacramento",
  subsets: ["latin"],
  weight: "400",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MrDesign.md",
  description:
    "Turn your logo into an agent-ready design system: AI logo analysis, audience psychology research, color palettes, live component preview.",
  // Favicon/tab icon comes from src/app/icon.ico (file convention).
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
      data-accent="graphite"
      data-radius="soft"
      data-density="comfortable"
      data-uistyle="classic"
      className={`${inter.variable} ${geistMono.variable} ${sacramento.variable}`}
    >
      <head>
        <link rel="stylesheet" href={GOOGLE_FONTS_HREF} />
        {/* Apply the stored appearance preferences (style / accent / radius /
            density) before first paint so there is no flash of the defaults.
            Mirrors src/lib/client/appearance.ts. Color mode is handled by
            next-themes. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var a=JSON.parse(localStorage.getItem('mrdesign-appearance')||'{}');var e=document.documentElement;if(a.uiStyle)e.dataset.uistyle=a.uiStyle;if(a.accent)e.dataset.accent=a.accent;if(a.radius)e.dataset.radius=a.radius;if(a.density)e.dataset.density=a.density;}catch(_){}})()",
          }}
        />
      </head>
      <body className="antialiased bg-background text-foreground">
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          {children}
          <Toaster richColors />
        </ThemeProvider>
      </body>
    </html>
  );
}
