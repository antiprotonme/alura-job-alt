import { Suspense } from "react";
import { AuthPageClient } from "../../components/AuthPageClient";

export const metadata = {
  title: "Acceso | Oficio",
  description: "Inicia sesión o crea tu cuenta exclusiva de Especialista o Cliente en Oficio.",
};

export default function AccesoPage() {
  return (
    <Suspense fallback={<div className="container" style={{ padding: "4rem 1rem" }}>Cargando acceso...</div>}>
      <AuthPageClient />
    </Suspense>
  );
}
