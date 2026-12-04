"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { invalidateClientCache } from "@/lib/client-cache";

export type RoleType = "ADMIN" | "CONTRACTOR" | "ENGINEER" | "PROJECT_MANAGER";

export interface ClientUser {
  id: string;
  email: string;
  name: string;
  role: RoleType;
  companyId: string | null;
  companyName: string | null;
}

export interface CachedPackage {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  startChainage: number;
  endChainage: number;
  isActive: boolean;
  assignments?: any[];
  _count?: { rfis: number };
}

export interface CachedLayer {
  id: string;
  code: string;
  name: string;
  orderIndex: number;
  description?: string | null;
  isActive: boolean;
}

interface AuthContextValue {
  user: ClientUser | null;
  loading: boolean;
  unreadCount: number;
  packages: CachedPackage[];
  layers: CachedLayer[];
  metadataLoaded: boolean;
  refreshUser: () => Promise<ClientUser | null>;
  refreshUnreadCount: () => Promise<void>;
  refreshMetadata: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [packages, setPackages] = useState<CachedPackage[]>([]);
  const [layers, setLayers] = useState<CachedLayer[]>([]);
  const [metadataLoaded, setMetadataLoaded] = useState(false);

  const router = useRouter();
  const pathname = usePathname();

  const refreshMetadata = useCallback(async () => {
    try {
      const [pkgRes, layerRes, notifRes] = await Promise.all([
        fetch("/api/packages"),
        fetch("/api/layers"),
        fetch("/api/notifications?unreadOnly=true"),
      ]);
      const [pkgData, layerData, notifData] = await Promise.all([
        pkgRes.ok ? pkgRes.json() : null,
        layerRes.ok ? layerRes.json() : null,
        notifRes.ok ? notifRes.json() : null,
      ]);
      if (pkgData?.packages) setPackages(pkgData.packages);
      if (layerData?.layers) setLayers(layerData.layers);
      if (notifData && typeof notifData.unreadCount === "number") {
        setUnreadCount(notifData.unreadCount);
      }
      setMetadataLoaded(true);
    } catch {
      // Ignore background preload errors
    }
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications?unreadOnly=true", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (typeof data.unreadCount === "number") {
          setUnreadCount(data.unreadCount);
        }
      }
    } catch {
      // Ignore
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        return data.user as ClientUser;
      }
      setUser(null);
      setPackages([]);
      setLayers([]);
      setMetadataLoaded(false);
      return null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (pathname === "/login") {
      setLoading(false);
      return;
    }
    if (!user) {
      refreshUser();
    }
  }, [pathname, user, refreshUser]);

  useEffect(() => {
    if (user && !metadataLoaded) {
      refreshMetadata();
    }
  }, [user, metadataLoaded, refreshMetadata]);

  useEffect(() => {
    if (!loading && !user && pathname !== "/login") {
      router.replace("/login");
    }
  }, [loading, user, pathname, router]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    invalidateClientCache();
    setUser(null);
    setPackages([]);
    setLayers([]);
    setUnreadCount(0);
    setMetadataLoaded(false);
    router.replace("/login");
  }, [router]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        unreadCount,
        packages,
        layers,
        metadataLoaded,
        refreshUser,
        refreshUnreadCount,
        refreshMetadata,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
