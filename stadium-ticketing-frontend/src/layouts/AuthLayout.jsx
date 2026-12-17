import BrandMark from "../components/common/BrandMark.jsx";

export default function AuthLayout({ children }) {
  return (
    <main className="auth-layout">
      <section className="auth-panel">
        <div className="auth-panel__inner">
          <BrandMark />
          {children}
          <p className="auth-panel__footer">A better match day starts here.</p>
        </div>
      </section>
      <aside className="auth-aside" aria-label="Stadium ticketing">
        <div className="auth-aside__content">
          <span className="auth-aside__label">THE HOME OF MATCH DAY</span>
          <div className="auth-aside__rule" />
          <p>Every seat has a story.</p>
          <span className="auth-aside__caption">Your next one starts at the turnstile.</span>
        </div>
        <div className="auth-aside__footer">
          <span>STADIUM TICKETING</span>
          <span>NAIROBI · KENYA</span>
        </div>
      </aside>
    </main>
  );
}
