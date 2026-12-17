import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getSeats, getSections, getStadium } from "../../services/admin.js";

export default function AdminSeatingPage() {
  const [stadium, setStadium] = useState(null);
  const [sections, setSections] = useState([]);
  const [seats, setSeats] = useState([]);
  const [standId, setStandId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [className, setClassName] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  usePageTitle("Stadium and seats");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      getStadium(1, { signal: controller.signal }),
      getSections({ signal: controller.signal }),
      getSeats({ signal: controller.signal }),
    ])
      .then(([stadiumResponse, sectionResponse, seatResponse]) => {
        if (!Array.isArray(sectionResponse) || !Array.isArray(seatResponse)) throw new Error("The seating service returned an unexpected response.");
        if (!controller.signal.aborted) {
          setStadium(stadiumResponse);
          setSections(sectionResponse);
          setSeats(seatResponse);
        }
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  const stands = useMemo(() => {
    const map = new Map();
    sections.forEach((section) => map.set(section.standId, section.standName));
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [sections]);

  const standSections = sections.filter((section) => !standId || String(section.standId) === String(standId));
  const visibleSections = standSections.filter((section) => !sectionId || String(section.sectionId) === String(sectionId));
  const sectionIds = new Set(visibleSections.map((section) => String(section.sectionId)));
  const visibleSeats = seats.filter((seat) =>
    (!standId || String(sections.find((section) => String(section.sectionId) === String(seat.sectionId))?.standId) === String(standId)) &&
    (!sectionId || String(seat.sectionId) === String(sectionId)) &&
    (!className || sections.find((section) => String(section.sectionId) === String(seat.sectionId))?.ticketClass === className) &&
    (!search.trim() || [seat.seatNumber, seat.rowLabel, seat.sectionName, seat.standName, sections.find((section) => String(section.sectionId) === String(seat.sectionId))?.ticketClass]
      .filter(Boolean).join(" ").toLowerCase().includes(search.trim().toLowerCase())),
  );
  const classes = [...new Set(sections.map((section) => section.ticketClass).filter(Boolean))];

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading stadium seating" />;
  if (error) return (
    <>
      <PageHeader eyebrow="STADIUM OPERATIONS" title="Stadium and seats" description="Inspect the physical seating hierarchy." />
      <ErrorState title="We couldn't load seating data" message={error.message} onRetry={() => setAttempt((value) => value + 1)} />
    </>
  );

  return (
    <>
      <PageHeader
        eyebrow="STADIUM OPERATIONS"
        title="Stadium and seats"
        description={stadium ? `${stadium.stadiumName} · ${stadium.location} · ${stadium.totalCapacity?.toLocaleString()} capacity` : "Backend seating structure"}
      />
      <div className="admin-seating-layout">
        <aside className="admin-panel admin-seating-tree">
          <p className="eyebrow">SEATING HIERARCHY</p>
          <label><span>Stand</span><select value={standId} onChange={(event) => { setStandId(event.target.value); setSectionId(""); }}><option value="">All stands</option>{stands.map((stand) => <option key={stand.id} value={stand.id}>{stand.name}</option>)}</select></label>
          <label><span>Section</span><select value={sectionId} onChange={(event) => setSectionId(event.target.value)}><option value="">All sections</option>{standSections.map((section) => <option key={section.sectionId} value={section.sectionId}>{section.sectionName}</option>)}</select></label>
          <label><span>Ticket class</span><select value={className} onChange={(event) => setClassName(event.target.value)}><option value="">All classes</option>{classes.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
        </aside>
        <main className="admin-panel">
          <div className="admin-toolbar">
            <label><Search size={16} /><span className="visually-hidden">Search seats</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search seat, row or stand" /></label>
            <span>{visibleSeats.length} seats · {sectionIds.size} sections</span>
          </div>
          {visibleSeats.length === 0 ? <p className="admin-empty">No seats match the selected hierarchy and filters.</p> : (
            <div className="admin-seat-grid">
              {visibleSeats.map((seat) => (
                <article key={seat.seatId}>
                  <strong>{seat.seatNumber}</strong>
                  <span>{sections.find((section) => String(section.sectionId) === String(seat.sectionId))?.ticketClass || "Class not supplied"}</span>
                  <span>{seat.rowLabel || "Row not supplied"}</span>
                  <small>{seat.status || "Status not supplied"}</small>
                </article>
              ))}
            </div>
          )}
        </main>
      </div>
    </>
  );
}
