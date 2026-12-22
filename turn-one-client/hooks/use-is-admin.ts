"use client";

import { useEffect, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";

const ROLE_CLAIM = "http://schemas.microsoft.com/ws/2008/06/identity/claims/role";

/** True when the stored JWT carries the ADMIN role. UI only; the backend enforces [Authorize(Roles = "Admin")]. */
function tokenIsAdmin(): boolean {
  const token = localStorage.getItem("token");
  if (!token) return false;
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload.role === "ADMIN" || payload[ROLE_CLAIM] === "ADMIN";
  } catch {
    return false;
  }
}

/** Read after mount, so the server's page and the browser's first one match. */
export function useIsAdmin(): boolean {
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => setIsAdmin(user?.role === "ADMIN" || tokenIsAdmin()), [user]);
  return isAdmin;
}
