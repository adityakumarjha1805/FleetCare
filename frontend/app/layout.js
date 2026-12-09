import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import AuthGuard from "../components/auth-guard";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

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
    <html lang="en" className={`${plusJakartaSans.variable} ${jetBrainsMono.variable}`}>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>
        <AuthGuard>{children}</AuthGuard>
      </body>
    </html>
  );
}
