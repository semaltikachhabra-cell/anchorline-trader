export default function Home() {
  const views = [
    { href: "/karthik", t: "Karthik: full view", d: "Every trade, its reason and news, decisions, source trust, emails, and the daily cost of running the system." },
    { href: "/anand", t: "Mr Anand: summary", d: "How the whole portfolio is doing, in plain numbers." },
    { href: "/family/1", t: "Family view (14 families)", d: "Each family's own share of the portfolio. One view is enough as a representative." },
  ];
  return (
    <>
      <h1>News-driven paper-trading pilot</h1>
      <p className="sub">An autonomous system that reads public news, places paper trades on Alpaca, and explains every one. Pilot window: 14 to 22 December 2026 (extended).</p>
      <div className="grid">
        {views.map((v) => (
          <a key={v.href} href={v.href} className="card" style={{ textDecoration: "none", color: "inherit" }}>
            <div className="v" style={{ fontSize: 18 }}>{v.t}</div>
            <div className="sub" style={{ margin: "6px 0 0" }}>{v.d}</div>
          </a>
        ))}
      </div>
    </>
  );
}
