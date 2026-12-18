import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import {
  getMatchInventory,
  getSeats,
  getSections,
  getStadium,
  getStands,
  getTicketClasses,
  updateSeatStatus,
} from "../../services/admin.js";
import { getPublishedMatches } from "../../services/matches.js";
import { getMatchSalesState } from "../../utils/matchSales.js";
import "./AdminSeatingPage.css";

const INVENTORY_STATUS_LABELS = {
  AVAILABLE: "Available",
  HELD: "Held",
  BOOKED: "Booked",
  UNAVAILABLE: "Disabled",
};

const PHYSICAL_STATUS_LABELS = {
  ACTIVE: "Enabled",
  UNAVAILABLE: "Disabled",
};

function isArrayResponse(value, label) {
  if (!Array.isArray(value)) {
    throw new Error(`The ${label} service returned an unexpected response.`);
  }
  return value;
}

function getSeatIdentity(seat) {
  return seat.seatCode || `Seat ${seat.seatNumber ?? seat.seatId}`;
}

function getStatusError(error) {
  if (
    error?.status === 409 ||
    error?.code === "SEAT_HAS_ACTIVE_RESERVATIONS" ||
    String(error?.message || "").includes("SEAT_HAS_ACTIVE_RESERVATIONS")
  ) {
    return "This seat is held or booked for one or more matches. It was not disabled.";
  }
  return error?.message || "The seat status could not be updated.";
}

export default function AdminSeatingPage() {
  const [stadium, setStadium] = useState(null);
  const [stands, setStands] = useState([]);
  const [sections, setSections] = useState([]);
  const [seats, setSeats] = useState([]);
  const [ticketClasses, setTicketClasses] = useState([]);
  const [matches, setMatches] = useState([]);
  const [matchesLoaded, setMatchesLoaded] = useState(false);
  const [matchListError, setMatchListError] = useState("");
  const [selectedMatchId, setSelectedMatchId] = useState("");
  const [matchInventory, setMatchInventory] = useState([]);
  const [inventoryMatchId, setInventoryMatchId] = useState("");
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState("");
  const [standId, setStandId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [className, setClassName] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [seatActionError, setSeatActionError] = useState("");
  const [seatActionSuccess, setSeatActionSuccess] = useState("");
  const [updatingSeatId, setUpdatingSeatId] = useState(null);
  const [attempt, setAttempt] = useState(0);
  usePageTitle("Stadium and seats");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setMatchesLoaded(false);
    setMatchListError("");

    Promise.allSettled([
      getStadium(1, { signal: controller.signal }),
      getStands({ signal: controller.signal }),
      getSections({ signal: controller.signal }),
      getSeats({ signal: controller.signal }),
      getTicketClasses({ signal: controller.signal }),
      getPublishedMatches({ signal: controller.signal }),
    ])
      .then((results) => {
        if (controller.signal.aborted) return;

        const [stadiumResult, standsResult, sectionsResult, seatsResult, classesResult, matchesResult] = results;
        if (matchesResult.status === "fulfilled" && Array.isArray(matchesResult.value)) {
          setMatches(matchesResult.value);
        } else {
          setMatches([]);
          setMatchListError(
            matchesResult.status === "rejected"
              ? matchesResult.reason?.message || "Published matches could not be loaded."
              : "The matches service returned an unexpected response.",
          );
        }

        const coreResults = [stadiumResult, standsResult, sectionsResult, seatsResult, classesResult];
        const failedRequest = coreResults.find((result) => result.status === "rejected");
        if (failedRequest) throw failedRequest.reason;

        const nextStands = isArrayResponse(standsResult.value, "stands");
        const nextSections = isArrayResponse(sectionsResult.value, "sections");
        const nextSeats = isArrayResponse(seatsResult.value, "seats");
        const nextClasses = isArrayResponse(classesResult.value, "ticket classes");
        if (!stadiumResult.value || typeof stadiumResult.value !== "object") {
          throw new Error("The stadium service returned an unexpected response.");
        }

        setStadium(stadiumResult.value);
        setStands(nextStands);
        setSections(nextSections);
        setSeats(nextSeats);
        setTicketClasses(nextClasses);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          setMatchesLoaded(true);
        }
      });

    return () => controller.abort();
  }, [attempt]);

  const selectedMatch = matches.find((match) => String(match.id) === String(selectedMatchId));

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setInventoryLoading(false);
    setInventoryError("");
    setMatchInventory([]);
    setInventoryMatchId("");
    setStatusFilter("ALL");

    if (!selectedMatchId || !matchesLoaded) {
      return () => {
        active = false;
        controller.abort();
      };
    }

    if (!selectedMatch) {
      setInventoryError("The selected match is not available in the published match list.");
      return () => {
        active = false;
        controller.abort();
      };
    }

    if (getMatchSalesState(selectedMatch) !== "open") {
      setInventoryError("Match-specific inventory is available only while ticket sales are open.");
      return () => {
        active = false;
        controller.abort();
      };
    }

    setInventoryLoading(true);
    getMatchInventory(selectedMatchId, { signal: controller.signal })
      .then((result) => {
        const inventory = isArrayResponse(result, "match inventory");
        if (active) {
          setMatchInventory(inventory);
          setInventoryMatchId(String(selectedMatchId));
        }
      })
      .catch((requestError) => {
        if (active && !controller.signal.aborted) {
          setInventoryError(
            requestError?.status === 409
              ? "Match-specific inventory is unavailable because sales are not open for this match."
              : requestError?.message || "Match-specific inventory could not be loaded.",
          );
        }
      })
      .finally(() => {
        if (active && !controller.signal.aborted) setInventoryLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [matchesLoaded, selectedMatch, selectedMatchId]);

  const sectionById = useMemo(
    () => new Map(sections.map((section) => [String(section.sectionId), section])),
    [sections],
  );
  const inventoryBySeatId = useMemo(
    () => new Map(matchInventory.map((item) => [String(item.seatId), item])),
    [matchInventory],
  );
  const matchInventoryActive =
    Boolean(selectedMatchId) && inventoryMatchId === String(selectedMatchId);

  const standSections = useMemo(
    () => sections.filter((section) => !standId || String(section.standId) === String(standId)),
    [sections, standId],
  );

  const scopedSeats = useMemo(() => {
    const query = search.trim().toLowerCase();
    return seats.flatMap((seat) => {
      const section = sectionById.get(String(seat.sectionId));
      const inventory = matchInventoryActive ? inventoryBySeatId.get(String(seat.seatId)) : null;
      const inventoryStatus = inventory?.status || (matchInventoryActive ? "UNKNOWN" : null);
      const seatStatus = matchInventoryActive ? inventoryStatus : seat.status;
      const searchableText = [
        getSeatIdentity(seat),
        seat.seatNumber,
        seat.rowLabel,
        seat.sectionName,
        section?.name,
        seat.standName,
        section?.standName,
        section?.ticketClass,
        seat.status,
        inventoryStatus,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (
        (standId && String(section?.standId) !== String(standId)) ||
        (sectionId && String(seat.sectionId) !== String(sectionId)) ||
        (className && section?.ticketClass !== className) ||
        (query && !searchableText.includes(query))
      ) {
        return [];
      }

      return [{ ...seat, section, inventoryStatus, displayStatus: seatStatus }];
    });
  }, [
    className,
    inventoryBySeatId,
    matchInventoryActive,
    search,
    sectionById,
    sectionId,
    seats,
    standId,
  ]);

  const statusOptions = matchInventoryActive
    ? Object.keys(INVENTORY_STATUS_LABELS)
    : Object.keys(PHYSICAL_STATUS_LABELS);
  const visibleSeats = useMemo(
    () =>
      scopedSeats.filter(
        (seat) => statusFilter === "ALL" || seat.displayStatus === statusFilter,
      ),
    [scopedSeats, statusFilter],
  );
  const summaryCounts = useMemo(
    () =>
      scopedSeats.reduce((counts, seat) => {
        const status = seat.displayStatus;
        counts[status] = (counts[status] || 0) + 1;
        return counts;
      }, {}),
    [scopedSeats],
  );
  const rowGroups = useMemo(() => {
    const groups = new Map();
    visibleSeats.forEach((seat) => {
      const rowLabel = seat.rowLabel || "Row not supplied";
      const key = `${seat.sectionId}:${rowLabel}`;
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          rowLabel,
          sectionName: seat.section?.name || seat.sectionName || "Section not supplied",
          seats: [],
        });
      }
      groups.get(key).seats.push(seat);
    });
    return [...groups.values()];
  }, [visibleSeats]);

  async function handleSeatStatusChange(seat) {
    const nextStatus = seat.status === "ACTIVE" ? "UNAVAILABLE" : "ACTIVE";
    if (
      nextStatus === "UNAVAILABLE" &&
      matchInventoryActive &&
      ["HELD", "BOOKED"].includes(seat.inventoryStatus)
    ) {
      setSeatActionError("This seat is held or booked for the selected match. It was not disabled.");
      setSeatActionSuccess("");
      return;
    }

    if (
      nextStatus === "UNAVAILABLE" &&
      !window.confirm(
        `Disable ${getSeatIdentity(seat)} across the stadium? This prevents new bookings, and the change will be rejected if the seat is held or booked for any match.`,
      )
    ) {
      return;
    }

    setUpdatingSeatId(seat.seatId);
    setSeatActionError("");
    setSeatActionSuccess("");
    try {
      const response = await updateSeatStatus(seat.seatId, nextStatus);
      const savedStatus = response?.status;
      if (!["ACTIVE", "UNAVAILABLE"].includes(savedStatus)) {
        throw new Error("The seating service did not confirm the updated seat status.");
      }
      setSeats((currentSeats) =>
        currentSeats.map((item) =>
          String(item.seatId) === String(seat.seatId)
            ? { ...item, status: savedStatus }
            : item,
        ),
      );
      if (matchInventoryActive) {
        setMatchInventory((currentInventory) =>
          currentInventory.map((item) =>
            String(item.seatId) === String(seat.seatId) &&
            ["AVAILABLE", "UNAVAILABLE"].includes(item.status)
              ? { ...item, status: savedStatus === "ACTIVE" ? "AVAILABLE" : "UNAVAILABLE" }
              : item,
          ),
        );
      }
      setSeatActionSuccess(
        `${getSeatIdentity(seat)} is now ${savedStatus === "ACTIVE" ? "enabled" : "disabled"}.`,
      );
    } catch (requestError) {
      setSeatActionError(getStatusError(requestError));
    } finally {
      setUpdatingSeatId(null);
    }
  }

  if (loading) {
    return <LoadingSkeleton count={4} variant="detail" label="Loading stadium seating" />;
  }
  if (error) {
    return (
      <>
        <PageHeader
          eyebrow="STADIUM OPERATIONS"
          title="Stadium and seats"
          description="Inspect the physical seating hierarchy and match inventory."
        />
        <ErrorState
          title="We couldn't load seating data"
          message={error.message}
          onRetry={() => setAttempt((value) => value + 1)}
        />
      </>
    );
  }

  const stadiumDescription = stadium
    ? [
        stadium.stadiumName,
        stadium.location,
        stadium.totalCapacity != null
          ? `${Number(stadium.totalCapacity).toLocaleString()} capacity`
          : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "Backend seating structure";

  return (
    <>
      <PageHeader
        eyebrow="STADIUM OPERATIONS"
        title="Stadium and seats"
        description={stadiumDescription}
      />
      <div className="admin-seating-layout seating-dashboard">
        <aside className="admin-panel admin-seating-tree seating-navigation">
          <div>
            <p className="eyebrow">SEATING HIERARCHY</p>
            <h2>Navigate stadium</h2>
          </div>
          <nav aria-label="Stadium stands" className="seating-navigation__stands">
            <button
              type="button"
              aria-pressed={!standId}
              onClick={() => {
                setStandId("");
                setSectionId("");
              }}
            >
              <span>All stands</span>
              <small>{stands.length} stands</small>
            </button>
            {stands.map((stand) => (
              <button
                type="button"
                key={stand.standId}
                aria-pressed={String(standId) === String(stand.standId)}
                onClick={() => {
                  setStandId(String(stand.standId));
                  setSectionId("");
                }}
              >
                <span>{stand.name}</span>
                <small>
                  {stand.sectionCount ?? sections.filter((section) => String(section.standId) === String(stand.standId)).length} sections
                  {stand.capacity != null ? ` · ${Number(stand.capacity).toLocaleString()} seats` : ""}
                </small>
              </button>
            ))}
          </nav>

          <div className="seating-navigation__sections">
            <h3>{standId ? "Sections in this stand" : "All sections"}</h3>
            <button
              type="button"
              aria-pressed={!sectionId}
              onClick={() => setSectionId("")}
            >
              All sections ({standSections.length})
            </button>
            {standSections.map((section) => (
              <button
                type="button"
                key={section.sectionId}
                aria-pressed={String(sectionId) === String(section.sectionId)}
                onClick={() => setSectionId(String(section.sectionId))}
              >
                <span>{section.name || `Section ${section.sectionNumber || section.sectionId}`}</span>
                <small>
                  {section.ticketClass || "Class not assigned"}
                  {section.capacity != null ? ` · ${Number(section.capacity).toLocaleString()} seats` : ""}
                </small>
              </button>
            ))}
          </div>

          <label>
            <span>Ticket class</span>
            <select value={className} onChange={(event) => setClassName(event.target.value)}>
              <option value="">All classes</option>
              {ticketClasses.map((ticketClass) => (
                <option key={ticketClass.ticketClassId} value={ticketClass.name}>
                  {ticketClass.name}
                  {ticketClass.active === false ? " (inactive)" : ""}
                </option>
              ))}
            </select>
          </label>

          <div className="seating-ticket-classes">
            <h3>Configured ticket classes</h3>
            {ticketClasses.map((ticketClass) => (
              <p key={ticketClass.ticketClassId}>
                <span>{ticketClass.name}</span>
                <small>
                  {ticketClass.capacity == null
                    ? "Capacity not supplied"
                    : `${Number(ticketClass.capacity).toLocaleString()} seats`}
                  {ticketClass.active === false ? " · Inactive" : ""}
                </small>
              </p>
            ))}
          </div>
        </aside>

        <main className="admin-panel seating-inventory">
          <div className="seating-match-selector">
            <label>
              <span>Inventory view</span>
              <select
                aria-label="Inventory view"
                value={selectedMatchId}
                onChange={(event) => setSelectedMatchId(event.target.value)}
              >
                <option value="">Physical seat status</option>
                {matches.map((match) => (
                  <option key={match.id} value={match.id}>
                    {match.title} — {getMatchSalesState(match) === "open" ? "sales open" : "sales closed"}
                  </option>
                ))}
              </select>
            </label>
            {matchesLoaded && matches.length === 0 && (
              <p role={matchListError ? "alert" : "status"}>
                {matchListError || "No published matches are available for match-specific inventory."}
              </p>
            )}
          </div>

          {selectedMatchId && inventoryLoading && (
            <p className="seating-notice" role="status">Loading inventory for {selectedMatch?.title || "selected match"}…</p>
          )}
          {selectedMatchId && inventoryError && (
            <p className="admin-error" role="alert">{inventoryError}</p>
          )}
          {selectedMatchId && matchInventoryActive && (
            <p className="seating-notice" role="status">
              Showing match-specific inventory for <strong>{selectedMatch?.title}</strong>. Held and booked seats cannot be disabled.
            </p>
          )}

          <div className="seating-summary" aria-label="Seat inventory summary">
            <div>
              <span>Seats in scope</span>
              <strong>{scopedSeats.length.toLocaleString()}</strong>
            </div>
            <div>
              <span>Sections</span>
              <strong>{new Set(scopedSeats.map((seat) => String(seat.sectionId))).size.toLocaleString()}</strong>
            </div>
            <div>
              <span>Rows</span>
              <strong>{new Set(scopedSeats.map((seat) => `${seat.sectionId}:${seat.rowLabel || "unknown"}`)).size.toLocaleString()}</strong>
            </div>
            {(matchInventoryActive
              ? Object.entries(INVENTORY_STATUS_LABELS)
              : Object.entries(PHYSICAL_STATUS_LABELS)
            ).map(([status, label]) => (
              <div key={status} className={`seating-summary__${status.toLowerCase()}`}>
                <span>{label}</span>
                <strong>{(summaryCounts[status] || 0).toLocaleString()}</strong>
              </div>
            ))}
          </div>

          {seatActionError && <p className="admin-error" role="alert">{seatActionError}</p>}
          {seatActionSuccess && <p className="admin-success" role="status">{seatActionSuccess}</p>}

          <div className="admin-toolbar seating-filters">
            <label>
              <Search size={16} aria-hidden="true" />
              <span className="visually-hidden">Search seats</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search seat, row or section"
              />
            </label>
            <label className="seating-filters__status">
              <span>Status</span>
              <select
                aria-label="Filter by seat status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option value="ALL">All statuses</option>
                {statusOptions.map((status) => (
                  <option key={status} value={status}>
                    {(matchInventoryActive ? INVENTORY_STATUS_LABELS : PHYSICAL_STATUS_LABELS)[status]}
                  </option>
                ))}
              </select>
            </label>
            <span>{visibleSeats.length.toLocaleString()} seats shown</span>
          </div>

          {visibleSeats.length === 0 ? (
            <p className="admin-empty">No seats match the selected stand, section and filters.</p>
          ) : (
            <div className="seating-rows">
              {rowGroups.map((row) => (
                <section className="seating-row" key={row.key} aria-label={`${row.sectionName}, row ${row.rowLabel}`}>
                  <header>
                    <h3>{row.sectionName} · Row {row.rowLabel}</h3>
                    <span>{row.seats.length} seats</span>
                  </header>
                  <div className="admin-seat-grid seating-seat-grid">
                    {row.seats.map((seat) => {
                      const status = seat.displayStatus || "UNKNOWN";
                      const blockedByInventory =
                        seat.status === "ACTIVE" &&
                        matchInventoryActive &&
                        ["HELD", "BOOKED"].includes(seat.inventoryStatus);
                      const actionLabel = seat.status === "ACTIVE" ? "Disable seat" : "Enable seat";
                      const statusLabel =
                        (matchInventoryActive
                          ? INVENTORY_STATUS_LABELS
                          : PHYSICAL_STATUS_LABELS)[status] || "Inventory not supplied";
                      return (
                        <article
                          key={seat.seatId}
                          className={`seating-seat seating-seat--${String(status).toLowerCase()}`}
                        >
                          <div className="seating-seat__identity">
                            <strong>{getSeatIdentity(seat)}</strong>
                            <span>Row {seat.rowLabel || "—"} · {seat.section?.name || seat.sectionName || "Section not supplied"}</span>
                          </div>
                          <span className={`seating-status seating-status--${String(status).toLowerCase()}`}>
                            {statusLabel}
                          </span>
                          <span className="seating-seat__class">
                            {seat.section?.ticketClass || "Class not supplied"}
                          </span>
                          <button
                            type="button"
                            aria-label={`${getSeatIdentity(seat)}: ${actionLabel}`}
                            disabled={updatingSeatId === seat.seatId || blockedByInventory}
                            onClick={() => handleSeatStatusChange(seat)}
                          >
                            {updatingSeatId === seat.seatId ? "Saving…" : actionLabel}
                          </button>
                          {blockedByInventory && (
                            <small className="seating-seat__restriction">
                              Cannot disable: held or booked for this match.
                            </small>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </main>
      </div>
    </>
  );
}
