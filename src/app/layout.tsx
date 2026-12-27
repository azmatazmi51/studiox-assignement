import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Nexora Manufacturing Intelligence", template: "%s · Nexora MI" },
  description:
    "Production, equipment, delivery, quality and inventory performance across Nexora's 11 factories.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} antialiased`}>
      <body>
        {children}
        <Toaster theme="light" position="bottom-right" style={{ fontFamily: "inherit" }} />
      </body>
    </html>
  );
}
