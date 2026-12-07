import AuthPage from "../../components/auth-page";

export const metadata = {
  title: "Sign in",
  description:
    "Sign in to your Telfay fleet management workspace to manage vehicles, diagnostics, and maintenance.",
  openGraph: {
    title: "Sign in | Telfay Fleet Management",
    description:
      "Sign in to your Telfay fleet management workspace.",
    url: "https://telfay.vercel.app/login",
    type: "website",
  },
  robots: {
    index: false,
    follow: true,
  },
};
export const instant = false;

export default function LoginPage() {
  return <AuthPage mode="login" />;
}
