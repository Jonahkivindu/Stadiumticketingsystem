import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, CameraOff, RotateCcw, ShieldCheck, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import PageHeader from "../../components/common/PageHeader.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { verifyTicketQr } from "../../services/tickets.js";
import { getPublishedMatches } from "../../services/matches.js";
import { addGateSessionScan } from "../../utils/gateSession.js";

function resultTone(result) {
  if (result?.accepted) return "accepted";
  if (["duplicate", "ALREADY_USED", "CANCELLED", "EXPIRED", "WRONG_MATCH"].includes(result?.scanResult)) return "warning";
  if (result?.scanResult === "cancelled" || result?.scanResult === "exchanged") return "warning";
  return "rejected";
}

export default function GateScannerPage() {
  const scannerRef = useRef(null);
  const processingRef = useRef(false);
  const lastPayloadRef = useRef("");
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [result, setResult] = useState(null);
  const [networkError, setNetworkError] = useState("");
  const [matches, setMatches] = useState([]);
  const [matchId, setMatchId] = useState("");
  usePageTitle("Ticket scanner");

  async function stopCamera() {
    const scanner = scannerRef.current;
    if (!scanner) {
      setActive(false);
      return;
    }
    try {
      await scanner.stop();
    } catch {
      // Stop can report that the preview was already inactive.
    }
    try {
      await scanner.clear();
    } catch {
      // Clearing an already-cleaned reader is harmless.
    }
    scannerRef.current = null;
    setActive(false);
  }

  useEffect(() => {
    const controller = new AbortController();
    getPublishedMatches({ signal: controller.signal })
      .then((response) => {
        if (Array.isArray(response)) setMatches(response);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    return () => {
      const scanner = scannerRef.current;
      if (scanner) {
        void scanner.stop().catch(() => {});
        void scanner.clear().catch(() => {});
      }
      scannerRef.current = null;
    };
  }, []);

  async function handleDecoded(payload) {
    if (processingRef.current || !payload || payload === lastPayloadRef.current) return;
    processingRef.current = true;
    lastPayloadRef.current = payload;
    setProcessing(true);
    setNetworkError("");
    setResult(null);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);
    try {
      if (!matchId) {
        throw new Error("Select the match before verifying a ticket.");
      }
      const response = await verifyTicketQr({
        qrToken: payload,
        matchId: Number(matchId),
        deviceReference: null,
      }, { signal: controller.signal });
      if (!response || typeof response.result !== "string") {
        throw new Error("The ticket-verification service returned an unexpected response.");
      }
      const normalized = {
        accepted: response.result === "VALID",
        scanResult: response.result,
        message: response.message || "",
        ticketReference: response.ticketNumber || null,
        ...response,
      };
      setResult(normalized);
      addGateSessionScan({
        id: `${Date.now()}-${response.ticketReference || "unknown"}`,
        accepted: response.accepted,
        scanResult: response.scanResult || "unknown",
        message: response.message || "",
        ticketReference: response.ticketReference || null,
        scannedAt: new Date().toISOString(),
      });
    } catch (error) {
      setNetworkError(
        error?.code === "ERR_CANCELED"
          ? "Verification timed out. The ticket result could not be confirmed."
          : error?.message || "Verification could not be completed.",
      );
    } finally {
      window.clearTimeout(timeoutId);
      setProcessing(false);
      processingRef.current = false;
    }
  }

  async function startCamera() {
    setCameraError("");
    setNetworkError("");
    setResult(null);

    if (window.isSecureContext === false) {
      setCameraError("Camera access requires HTTPS or localhost. Open this page on a secure network URL.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("This browser cannot access the camera. Use an Android Chrome browser that supports camera scanning.");
      return;
    }

    setStarting(true);
    try {
      const scanner = new Html5Qrcode("gate-reader");
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: "environment" },
        { fps: 8, qrbox: { width: 260, height: 260 }, aspectRatio: 1 },
        (decodedText) => { void handleDecoded(decodedText); },
        () => {},
      );
      setActive(true);
    } catch (error) {
      const name = error?.name || "";
      if (name === "NotAllowedError") {
        setCameraError("Camera permission was denied. Allow camera access in Android browser settings, then try again.");
      } else if (name === "NotFoundError") {
        setCameraError("No usable camera was found on this device.");
      } else if (name === "NotReadableError") {
        setCameraError("The camera is in use by another application or cannot currently be opened.");
      } else {
        setCameraError(typeof error === "string" ? error : "The camera could not be started.");
      }
      scannerRef.current = null;
    } finally {
      setStarting(false);
    }
  }

  function scanNext() {
    setResult(null);
    setNetworkError("");
    lastPayloadRef.current = "";
  }

  const tone = result ? resultTone(result) : "";

  return (
    <div className="gate-page gate-scanner-page">
      <PageHeader eyebrow="MATCH-DAY ENTRY" title="Ticket scanner" description="Scan only after the QR code belongs to the person presenting the ticket." />

      <section className="gate-scanner">
        <label className="gate-match-selector">
          <span>Current match</span>
          <select value={matchId} onChange={(event) => setMatchId(event.target.value)} disabled={active}>
            <option value="">Select match</option>
            {matches.map((match) => (
              <option key={match.id || match.matchId} value={match.id || match.matchId}>
                {match.title || match.matchTitle || `Match ${match.id || match.matchId}`}
              </option>
            ))}
          </select>
        </label>
        <div id="gate-reader" className={`gate-reader${active ? " gate-reader--active" : ""}`} aria-label="QR camera preview" />
        {!active && (
          <div className="gate-scanner__idle">
            <span><Camera size={28} /></span>
            <h2>Rear camera ready</h2>
            <p>Camera access starts only when you choose to scan.</p>
          </div>
        )}

        {cameraError && <div className="gate-scanner__message gate-scanner__message--error" role="alert"><TriangleAlert size={20} /><p>{cameraError}</p></div>}
        {processing && <div className="gate-scanner__processing" role="status">Verifying ticket…</div>}

        {(result || networkError) && (
          <div className={`gate-result gate-result--${tone || "network"}`} role="alert" aria-live="assertive">
            <span className="gate-result__icon">
              {networkError ? <TriangleAlert size={28} /> : result.accepted ? <ShieldCheck size={28} /> : <TriangleAlert size={28} />}
            </span>
            <p className="gate-result__label">
              {networkError ? "VERIFICATION UNCONFIRMED" : result.accepted ? "ENTRY ACCEPTED" : result.scanResult === "ALREADY_USED" || result.scanResult === "duplicate" ? "ALREADY USED" : "TICKET REJECTED"}
            </p>
            <h2>{networkError || (result?.message || "The backend did not provide a result message.")}</h2>
            {result?.ticketReference && <p className="gate-result__reference">Ticket reference: {result.ticketReference}</p>}
            {result?.scanResult && <p className="gate-result__status">Backend status: {result.scanResult}</p>}
            <button type="button" className="gate-next-button" onClick={scanNext} disabled={processing}>
              <RotateCcw size={18} /> Scan next ticket
            </button>
          </div>
        )}

        <div className="gate-scanner__controls">
          {!active ? (
            <button type="button" className="gate-primary-control" onClick={() => void startCamera()} disabled={starting || !matchId}>
              <Camera size={22} /> {starting ? "Starting camera…" : "Start scanning"}
            </button>
          ) : (
            <button type="button" className="gate-stop-control" onClick={() => void stopCamera()}>
              <CameraOff size={20} /> Stop camera
            </button>
          )}
        </div>
      </section>
      <div className="gate-scanner__footer"><Link to="/gate/scan-history">View current-session scans</Link></div>
    </div>
  );
}
