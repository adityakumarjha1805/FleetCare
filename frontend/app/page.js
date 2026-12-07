import HomePageClient from "./HomePageClient";

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Telfay",
  url: "https://telfay.vercel.app",
};

const webSiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Telfay",
  url: "https://telfay.vercel.app",
};

const softwareApplicationSchema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Telfay",
  applicationCategory: "Fleet Management Software",
  operatingSystem: "Web",
  url: "https://telfay.vercel.app",
};

export const metadata = {
  title: "Fleet Management Software | Telfay",
  description:
    "Telfay is fleet management software for vehicle diagnostics, maintenance tracking, and fleet monitoring. Manage your fleet operations, diagnostics, and maintenance in one workspace.",
  openGraph: {
    title: "Fleet Management Software | Telfay",
    description:
      "Telfay is fleet management software for vehicle diagnostics, maintenance tracking, and fleet monitoring.",
    url: "https://telfay.vercel.app/",
    siteName: "Telfay",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Fleet Management Software | Telfay",
    description:
      "Telfay is fleet management software for vehicle diagnostics, maintenance tracking, and fleet monitoring.",
    creator: "@telfay",
  },
  alternates: {
    canonical: "https://telfay.vercel.app/",
  },
  keywords: [
    "fleet management software",
    "fleet maintenance software",
    "vehicle diagnostics",
    "fleet monitoring",
    "predictive vehicle maintenance",
    "telematics diagnostics",
    "fleet maintenance management system",
  ],
  robots: {
    index: true,
    follow: true,
  },
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webSiteSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareApplicationSchema) }}
      />
      <HomePageClient />
    </>
  );
}
