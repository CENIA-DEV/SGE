import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Roboto, Roboto_Slab, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { THEME_STORAGE_KEY, isAppTheme, type AppTheme } from "@/lib/theme";
import "./globals.css";

const roboto = Roboto({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-sans",
  display: "swap",
});

const robotoSlab = Roboto_Slab({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-gob-roboto-slab",
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SGE",
  description:
    "Plataforma para la revisión, filtrado y evaluación de postulaciones.",
};

async function getInitialTheme(): Promise<AppTheme> {
  const jar = await cookies();
  const value = jar.get(THEME_STORAGE_KEY)?.value;
  return isAppTheme(value) ? value : "light";
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialTheme = await getInitialTheme();

  return (
    <html
      lang="es"
      className={`${roboto.variable} ${robotoSlab.variable} ${geistMono.variable} h-full antialiased${initialTheme === "dark" ? "dark" : ""}`}
      style={{ colorScheme: initialTheme }}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col font-sans">
        <ThemeProvider initialTheme={initialTheme}>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
