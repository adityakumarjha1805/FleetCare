import ForgotPasswordClient from "./forgot-password-client";

export const metadata = {
  title: "Forgot Password",
  description: "Reset your Telfay account password.",
  robots: { index: false, follow: true },
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordClient />;
}
