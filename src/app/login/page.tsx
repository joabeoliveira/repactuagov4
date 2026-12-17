import type { Metadata } from "next";
import { LoginScreen } from "./login-screen";

export const metadata: Metadata = {
  title: "Entrar · RepactuaGov",
  description: "Acesso ao painel de planilhas de custos e formação de preços RepactuaGov.",
};

export default function LoginPage() {
  return <LoginScreen />;
}
