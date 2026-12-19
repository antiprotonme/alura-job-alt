"use client";

import { useRouter } from "next/navigation";
import { createClient } from "../lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();
  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/acceso");
    router.refresh();
  }
  return (
    <button type="button" className="btn btn-ghost" onClick={handleSignOut}>
      Cerrar sesión
    </button>
  );
}
