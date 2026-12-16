export default function Home() {
  const views = [
    { href: "/karthik", t: "Karthik: full view", d: "Every trade, its reason and news, decisions, source trust, emails, and the daily cost of running the system." },
    { href: "/anand", t: "Mr Anand: summary", d: "How the whole portfolio is doing, in plain numbers." },
    { href: "/family/1", t: "Family view (14 families)", d: "Each family's own share of the portfolio. One view is enough as a representative." },
  ];
  return (
    <div className="page">
      <section className="hero">
        <div className="hero-top">
          <div className="avatar">A</div>
          <div className="hero-title">Anchorline Capital ▾</div>
        </div>
        <div className="hero-value" style={{ fontSize: 34 }}>News-driven paper-trading pilot</div>
        <div className="chipwrap"><span className="chip">14 to 22 December 2026 (extended)</span></div>
      </section>
      <div className="sheet">
        <p className="sub">An autonomous system that reads public news, places paper trades on Alpaca with pretend money, and explains every one. Pick a view.</p>
        {views.map((v) => (
          <a key={v.href} href={v.href} className="tile"><b>{v.t}</b><p>{v.d}</p></a>
        ))}
        <p className="foot">Paper trading with pretend money. A learning exercise, not investment advice.</p>
      </div>
    </div>
  );
}
