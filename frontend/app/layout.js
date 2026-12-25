import { JetBrains_Mono } from "next/font/google";
import "@fontsource-variable/plus-jakarta-sans";
import AuthGuard from "../components/auth-guard";
import CookieConsent from "../components/cookie-consent";
import "./globals.css";

const jetBrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
});

export const metadata = {
  metadataBase: new URL("https://telfay.vercel.app"),
  title: {
    template: "%s | Telfay",
    default: "Fleet Management Software",
  },
  description: "Telfay - Fleet management software for vehicle diagnostics, maintenance tracking, and fleet monitoring.",
  openGraph: {
    title: "Telfay - Fleet Management Software",
    description: "Fleet management software for vehicle diagnostics, maintenance tracking, and fleet monitoring.",
    url: "https://telfay.vercel.app",
    siteName: "Telfay",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Telfay - Fleet Management Software",
    description: "Fleet management software for vehicle diagnostics, maintenance tracking, and fleet monitoring.",
    creator: "@telfay",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={jetBrainsMono.variable}>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style dangerouslySetInnerHTML={{ __html: ":root { --font-jakarta: 'Plus Jakarta Sans Variable'; }" }} />
      </head>
      <body>
        <AuthGuard>{children}</AuthGuard>
        <CookieConsent />
      </body>
    </html>
  );
}
