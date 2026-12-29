"use client";

import { useEffect, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";

const ROLE_CLAIM = "http://schemas.microsoft.com/ws/2008/06/identity/claims/role";

/** What the token says, until the server has answered who this is. UI only; the backend enforces the role. */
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
  useEffect(() => setIsAdmin(user ? user.role === "ADMIN" : tokenIsAdmin()), [user]);
  return isAdmin;
}
