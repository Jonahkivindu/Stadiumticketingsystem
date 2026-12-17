import { ArrowDown, ArrowRight, TicketCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import MatchExplorer from "../../components/customer/MatchExplorer.jsx";
import StadiumImage from "../../components/customer/StadiumImage.jsx";

export default function CustomerHomePage() {
  usePageTitle("Home");

  return (
    <div className="customer-home">
      <section className="customer-hero" aria-labelledby="customer-hero-title">
        <StadiumImage
          index={1}
          loading="eager"
          alt="Football stadium under lights before a match"
          className="customer-hero__photography"
        />
        <div className="customer-hero__shade" />
        <div className="customer-hero__content">
          <span className="customer-hero__eyebrow"><i /> THE STADIUM IS YOURS</span>
          <h1 id="customer-hero-title">Experience Every Moment.<br /><span>Be There Live.</span></h1>
          <p>Discover published events, compare official ticket classes, and make your next match day unforgettable.</p>
          <div className="customer-hero__actions">
            <Link className="customer-button customer-button--teal" to="/customer/matches">
              Explore matches <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link className="customer-button customer-button--glass" to="/customer/tickets">
              <TicketCheck size={17} aria-hidden="true" /> View my tickets
            </Link>
          </div>
          <a className="customer-hero__scroll" href="#upcoming-matches">
            <ArrowDown size={15} aria-hidden="true" /> Scroll to fixtures
          </a>
        </div>
        <div className="customer-hero__side-label" aria-hidden="true">MATCH DAY · KENYA</div>
      </section>

      <div className="customer-home__content" id="upcoming-matches">
        <MatchExplorer home />
        <section className="customer-note-band">
          <span className="customer-note-band__index">01</span>
          <p><strong>Published fixtures. Official prices.</strong> Match details and ticket-class pricing come from the stadium service; prices appear on each event page.</p>
          <Link to="/customer/matches" aria-label="Browse published matches"><ArrowRight size={18} /></Link>
        </section>
      </div>
    </div>
  );
}
