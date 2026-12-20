"use client";

import { useRouter } from "next/navigation";

export function LogoutButton() {
  const router = useRouter();
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/portal");
    router.refresh();
  }
  return <button className="workspace-logout" type="button" onClick={logout}>Sign out <span aria-hidden="true">↗</span></button>;
}
