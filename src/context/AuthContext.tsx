"use client";

import React, { createContext, useContext, useEffect, useState, Suspense } from "react";
import { usePathname, useRouter } from "next/navigation";
import { UserProfile, UserRole } from "@/lib/types";
import { api } from "@/lib/api";

interface AuthContextType {
  user: UserProfile | null;
  isLoading: boolean;
  role: UserRole | null;
  login: (loginId: string, password: string) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const PUBLIC_ROUTES = ["/", "/login", "/signup", "/verify", "/verify-email", "/forgot-password", "/reset-password", "/activate-account"];

function RouteGuard() {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useContext(AuthContext);
  const user = auth?.user;
  const isLoading = auth?.isLoading;

  useEffect(() => {
    if (isLoading) return;
    const path = pathname || "/";
    const isPublic =
      PUBLIC_ROUTES.includes(path) || path.startsWith("/verify");

    if (!user && !isPublic) {
      router.push(`/login?redirect=${encodeURIComponent(path)}`);
      return;
    }

    if (user && !user.email_verified && !isPublic && path !== "/verify-email") {
      router.push("/verify-email");
      return;
    }

    if (user?.email_verified) {
      if (path.startsWith("/admin") && user.role !== "admin") {
        router.push("/dashboard");
      } else if (path.startsWith("/editor") && user.role !== "editor" && user.role !== "admin") {
        router.push("/dashboard");
      } else if (
        (path.startsWith("/dashboard") || path.startsWith("/projects")) &&
        user.role === "editor"
      ) {
        router.push("/editor");
      } else if (path === "/login" || path === "/signup") {
        const home =
          user.role === "admin" ? "/admin" : user.role === "editor" ? "/editor" : "/dashboard";
        router.push(home);
      }
    }
  }, [user, isLoading, pathname, router]);

  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  const refreshUser = async () => {
    try {
      const data = await api.me();
      setUser(data.user);
    } catch {
      setUser(null);
    }
  };

  useEffect(() => {
    let active = true;
    const initialLoad = window.setTimeout(() => {
      void api.me().then(({ user: currentUser }) => {
        if (active) setUser(currentUser);
      }).catch(() => {
        if (active) setUser(null);
      }).finally(() => {
        if (active) setIsLoading(false);
      });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(initialLoad);
    };
  }, []);

  const login = async (loginId: string, password: string) => {
    const data = await api.login(loginId, password);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
    router.push("/login");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        role: user?.role || null,
        login,
        logout,
        refreshUser,
      }}
    >
      <Suspense fallback={null}>
        <RouteGuard />
      </Suspense>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
