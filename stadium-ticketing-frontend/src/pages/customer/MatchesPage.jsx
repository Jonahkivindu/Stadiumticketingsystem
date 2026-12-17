import MatchExplorer from "../../components/customer/MatchExplorer.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";

export default function MatchesPage() {
  usePageTitle("Explore matches");

  return (
    <div className="customer-page-wrap customer-matches-page">
      <MatchExplorer />
    </div>
  );
}
