import type { ReactNode } from "react";
import "./globals.css";
import Nav from "./nav";

export const metadata = {
  title: "Anchorline Capital: News-Driven Pilot",
  description: "Paper-trading pilot dashboard",
};

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#e5f88f" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Nav />
      </body>
    </html>
  );
}
