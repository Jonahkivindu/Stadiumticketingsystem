import { ArrowLeft, Construction } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import Card from "../../components/common/Card.jsx";
import PageHeader from "../../components/common/PageHeader.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";

export default function CustomerFeaturePlaceholder({ title }) {
  const location = useLocation();
  const matchId = location.pathname.match(/\/matches\/([^/]+)\/seats/);
  usePageTitle(title);

  return (
    <div className="customer-page-wrap customer-feature-placeholder">
      <PageHeader
        eyebrow="CUSTOMER PORTAL"
        title={title}
        description="This area is being built as part of the next customer experience milestone."
      />
      <Card className="placeholder-card">
        <span className="placeholder-card__icon"><Construction size={22} /></span>
        <h2>Coming in the next release</h2>
        <p>
          {matchId
            ? "Seat selection is not active yet. No seat has been held and no reservation has been created."
            : "This customer feature is not connected yet. No booking or account action has been performed."}
        </p>
        <Link className="customer-text-link" to={matchId ? `/customer/matches/${matchId[1]}` : "/customer"}>
          <ArrowLeft size={15} /> {matchId ? "Return to event details" : "Back to home"}
        </Link>
      </Card>
    </div>
  );
}
