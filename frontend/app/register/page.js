import AuthPage from "../../components/auth-page";

export const metadata = {
  title: "Create Account",
  description:
    "Create your Telfay account to manage your fleet's vehicles, diagnostics, and maintenance.",
  openGraph: {
    title: "Create Account | Telfay Fleet Management",
    description:
      "Create your Telfay account to manage your fleet's vehicles, diagnostics, and maintenance.",
    url: "https://telfay.vercel.app/signup",
    type: "website",
  },
  alternates: {
    canonical: "https://telfay.vercel.app/signup",
  },
  robots: {
    index: false,
    follow: true,
  },
};

export default function RegisterPage() {
  return <AuthPage mode="signup" />;
}
