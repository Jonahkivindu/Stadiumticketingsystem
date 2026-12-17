import { Link } from "react-router-dom";
import BrandMark from "../common/BrandMark.jsx";

export default function CustomerFooter() {
  return (
    <footer className="customer-footer">
      <div className="customer-footer__inner">
        <div className="customer-footer__brand">
          <Link to="/customer" aria-label="Stadium Ticketing home"><BrandMark /></Link>
          <p>One stadium. Every moment.</p>
        </div>
        <nav className="customer-footer__links" aria-label="Footer navigation">
          <Link to="/customer">Home</Link>
          <Link to="/customer/matches">Explore matches</Link>
          <Link to="/customer/tickets">My tickets</Link>
        </nav>
        <div className="customer-footer__legal">
          <span>Terms <small>Coming soon</small></span>
          <span>Privacy <small>Coming soon</small></span>
        </div>
      </div>
      <div className="customer-footer__bottom">
        <span>© {new Date().getFullYear()} Stadium Ticketing</span>
        <span>Made for match day · Kenya</span>
      </div>
    </footer>
  );
}
