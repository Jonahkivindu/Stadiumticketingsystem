import { Construction } from "lucide-react";
import PageHeader from "../../components/common/PageHeader.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";

export default function AdminUnavailablePage({ title, capability }) {
  usePageTitle(title);
  return (
    <>
      <PageHeader eyebrow="ADMINISTRATION" title={title} description="This module has no verified frontend contract in the current backend." />
      <section className="admin-unavailable">
        <span><Construction size={22} /></span>
        <h2>Backend capability unavailable</h2>
        <p>{capability} No mock records or simulated mutations are shown.</p>
      </section>
    </>
  );
}
