import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "Anchorline Capital: News-Driven Pilot",
  description: "Paper-trading pilot dashboard",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="top">
          <a href="/" className="brand">Anchorline Capital <span>pilot</span></a>
          <nav>
            <a href="/karthik">Karthik</a>
            <a href="/anand">Mr Anand</a>
            <a href="/family/1">Families</a>
          </nav>
        </header>
        <main>{children}</main>
        <footer>Paper trading with pretend money. A learning exercise, not investment advice.</footer>
      </body>
    </html>
  );
}
