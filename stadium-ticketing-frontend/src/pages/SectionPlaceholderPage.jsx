import { ArrowLeft, ArrowRight, Construction } from "lucide-react";
import { Link, Navigate, useParams } from "react-router-dom";
import Card from "../components/common/Card.jsx";
import PageHeader from "../components/common/PageHeader.jsx";
import SampleDataNote from "../components/common/SampleDataNote.jsx";
import { getSectionPage, sections } from "../routes/sectionConfig.js";
import { usePageTitle } from "../hooks/usePageTitle.js";

export default function SectionPlaceholderPage({ section }) {
  const { pageId } = useParams();
  const page = getSectionPage(section, pageId);
  usePageTitle(page?.label || "Coming soon");

  if (!page) return <Navigate to={sections[section].basePath} replace />;

  return (
    <>
      <PageHeader
        eyebrow={sections[section].title.toUpperCase()}
        title={page.label}
        description="This area is part of the application foundation and will be connected in a later milestone."
      />
      <SampleDataNote>Preview only. This page does not call or imply an implemented backend feature.</SampleDataNote>
      <Card className="placeholder-card">
        <span className="placeholder-card__icon"><Construction size={22} /></span>
        <h2>Coming in a later milestone</h2>
        <p>Live data and actions will be added after this area is connected to its documented backend API.</p>
        <Link className="text-link" to={sections[section].basePath}><ArrowLeft size={15} /> Back to overview</Link>
      </Card>
      <div className="next-areas">
        <p className="eyebrow">MORE IN {sections[section].title.toUpperCase()}</p>
        <div>
          {sections[section].navigation.filter((item) => item.path !== page.path).slice(0, 3).map((item) => (
            <Link className="next-area-link" to={item.path} key={item.path}>
              {item.label}<ArrowRight size={15} />
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
