import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { RoleSwitcherBar } from "@/components/layout/RoleSwitcherBar";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "NYMT Videos — Video Editing Client Portal & Review Suite",
  description:
    "The browser-based client portal for NYMT Videos. Submit video requests, stream drafts, submit timestamped revisions, and download 4K deliverables.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased dark">
      <body className="min-h-full flex flex-col bg-[#050505] text-zinc-100 selection:bg-[#FFCC00] selection:text-black font-sans">
        <AuthProvider>
          <Suspense fallback={null}>
            <RoleSwitcherBar />
            <Navbar />
          </Suspense>
          <main className="flex-1 flex flex-col">{children}</main>
          <Footer />
        </AuthProvider>
      </body>
    </html>
  );
}
