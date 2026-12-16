"use client";
import { usePathname } from "next/navigation";

const items = [
  { href: "/karthik", label: "Karthik", match: "/karthik", d: "M3 12l9-8 9 8M5 10v10h14V10" },
  { href: "/anand", label: "Mr Anand", match: "/anand", d: "M4 20V10m6 10V4m6 16v-7m4 7H2" },
  { href: "/family/1", label: "Families", match: "/family", d: "M16 11a3 3 0 100-6 3 3 0 000 6zM8 12a3 3 0 100-6 3 3 0 000 6zM2 20c0-3 3-5 6-5m6 0c3 0 6 2 6 5" },
];

export default function Nav() {
  const path = usePathname() || "";
  return (
    <nav className="nav" aria-label="Views">
      {items.map((i) => (
        <a key={i.href} href={i.href} className={path.startsWith(i.match) ? "on" : ""}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={i.d} /></svg>
          <span>{i.label}</span>
        </a>
      ))}
    </nav>
  );
}
