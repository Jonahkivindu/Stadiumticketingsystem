import { useEffect, useMemo, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { AlertTriangle, ArrowLeft, Camera, CameraOff, CheckCircle2, Clock3, QrCode, RotateCcw, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import PageHeader from "../../components/common/PageHeader.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { verifyTicketQr } from "../../services/tickets.js";
import { getPublishedMatches } from "../../services/matches.js";
import { formatGateScanTime, getGateScanLabel, getGateScanTone } from "../../utils/gateScans.js";
import "./GateAttendance.css";

const REQUEST_TIMEOUT_MS = 12_000;

function cameraErrorMessage(error) {
  const name = error?.name;
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Camera permission was denied. Allow camera access for this site in your browser settings, then try again.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No usable camera was found on this device.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "The camera is in use by another application or could not be opened.";
  }
  if (name === "OverconstrainedError" || name === "ConstraintNotSatisfiedError") {
    return "The rear camera is unavailable. Try closing other camera apps and start again.";
  }
  if (name === "SecurityError") {
    return "The browser blocked camera access. Open this site using HTTPS or localhost.";
  }
  return "The camera could not be started. Check browser permissions and try again.";
}

function resultHeading(result) {
  switch (String(result?.status || "").toUpperCase()) {
    case "VALID": return "ENTRY ACCEPTED";
    case "ALREADY_USED": return "DUPLICATE — ALREADY USED";
    case "CANCELLED":
    case "MATCH_CANCELLED": return "CANCELLED";
    case "INVALID_TICKET": return "INVALID TICKET";
    default: return getGateScanLabel(result?.status).toUpperCase();
  }
}

function resultGuidance(result) {
  switch (String(result?.status || "").toUpperCase()) {
    case "VALID": return "The backend confirmed this ticket for the selected match. Admit the guest.";
    case "ALREADY_USED": return "Entry was already recorded. Do not admit this ticket again; follow venue procedures.";
    case "CANCELLED":
    case "MATCH_CANCELLED": return "Do not admit the guest using this ticket. Refer the case to a supervisor.";
    case "INVALID_TICKET": return "The backend could not validate this ticket. Do not admit the guest.";
    default: return "Entry was not authorized by the backend. Do not admit the guest; refer the case to a supervisor.";
  }
}

function verificationDetails(result) {
  const location = [result.stand, result.section, result.row, result.seatNumber]
    .filter((value) => value != null && String(value).trim() !== "")
    .join(" · ");
  return [
    ["Ticket reference", result.ticketNumber],
    ["Match", result.match],
    ["Ticket class", result.ticketClass],
    ["Seat", location],
    ["Ticket status", result.ticketStatus],
  ].filter(([, value]) => value != null && String(value).trim() !== "");
}

async function disposeScanner(scanner) {
  try {
    await scanner.stop();
  } catch {
    // The scanner may not have acquired a camera before cleanup.
  }
  try {
    await scanner.clear();
  } catch {
    // The preview may already have been cleared by the scanner library.
  }
}

export default function GateScannerPage() {
  const scannerRef = useRef(null);
  const processingRef = useRef(false);
  const verificationAttemptedRef = useRef(false);
  const startingRef = useRef(false);
  const stoppingRef = useRef(false);
  const mountedRef = useRef(false);
  const verificationControllerRef = useRef(null);
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [result, setResult] = useState(null);
  const [networkError, setNetworkError] = useState("");
  const [matchState, setMatchState] = useState({ status: "loading", matches: [], error: null });
  const [matchAttempt, setMatchAttempt] = useState(0);
  const [matchId, setMatchId] = useState("");
  usePageTitle("QR Scanner");

  const scheduledMatches = useMemo(
    () => matchState.matches.filter((match) => String(match?.matchStatus || "").toUpperCase() === "SCHEDULED"),
    [matchState.matches],
  );
  const selectedMatch = scheduledMatches.find((match) => String(match.id) === matchId);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      verificationControllerRef.current?.abort();
      const scanner = scannerRef.current;
      scannerRef.current = null;
      if (scanner) void disposeScanner(scanner);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setMatchState({ status: "loading", matches: [], error: null });
    getPublishedMatches({ signal: controller.signal })
      .then((response) => {
        if (!Array.isArray(response)) {
          throw new Error("The published-match service returned an unexpected response.");
        }
        if (!controller.signal.aborted) {
          setMatchState({ status: "loaded", matches: response, error: null });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setMatchState({ status: "error", matches: [], error });
        }
      });
    return () => controller.abort();
  }, [matchAttempt]);

  async function stopCamera() {
    const scanner = scannerRef.current;
    if (!scanner || stoppingRef.current) return Boolean(!scanner);

    stoppingRef.current = true;
    setStopping(true);
    try {
      await scanner.stop();
      scannerRef.current = null;
      if (mountedRef.current) {
        setActive(false);
        setCameraError("");
      }
      try {
        await scanner.clear();
      } catch {
        if (mountedRef.current) {
          setCameraError("The camera stopped, but its preview could not be fully cleared. Leave the page before another scan.");
        }
      }
      return true;
    } catch {
      if (mountedRef.current) {
        setCameraError("The camera could not be confirmed as stopped. Try Stop Camera again before leaving this device unattended.");
      }
      return false;
    } finally {
      stoppingRef.current = false;
      if (mountedRef.current) setStopping(false);
    }
  }

  async function handleDecoded(payload) {
    if (processingRef.current || verificationAttemptedRef.current || !payload || !matchId) return;
    processingRef.current = true;
    verificationAttemptedRef.current = true;
    setProcessing(true);
    setCameraError("");
    setNetworkError("");
    setResult(null);

    if (scannerRef.current) await stopCamera();
    if (!mountedRef.current) return;

    const controller = new AbortController();
    verificationControllerRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
      const response = await verifyTicketQr({
        qrToken: payload,
        matchId: Number(matchId),
        deviceReference: null,
      }, { signal: controller.signal });
      if (!response || typeof response.result !== "string") {
        throw new Error("The ticket-verification service returned an unexpected response.");
      }
      if (mountedRef.current) {
        setResult({
          status: response.result,
          message: typeof response.message === "string" ? response.message : "",
          ticketNumber: response.ticketNumber || null,
          match: response.match || null,
          ticketClass: response.ticketClass || null,
          stand: response.stand || null,
          section: response.section || null,
          row: response.row || null,
          seatNumber: response.seatNumber ?? null,
          ticketStatus: response.ticketStatus || null,
          verifiedAt: new Date().toISOString(),
        });
      }
    } catch (error) {
      if (mountedRef.current) {
        const statusCode = Number.isInteger(error?.response?.status) ? ` (HTTP ${error.response.status})` : "";
        setNetworkError(timedOut || error?.code === "ERR_CANCELED"
          ? "Verification timed out without a confirmed result. Check Scan History before attempting this same ticket again."
          : `Verification could not be confirmed${statusCode}. Check Scan History before attempting this same ticket again.`);
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (verificationControllerRef.current === controller) verificationControllerRef.current = null;
      processingRef.current = false;
      if (mountedRef.current) setProcessing(false);
    }
  }

  async function startCamera() {
    if (startingRef.current || stoppingRef.current || scannerRef.current || !matchId) return;
    setCameraError("");
    setNetworkError("");
    setResult(null);

    if (window.isSecureContext === false) {
      setCameraError("Camera access requires HTTPS or localhost. Deployed HTTP pages cannot use the phone camera.");
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
      setCameraError("This browser does not support camera access. Use an up-to-date Android Chrome or iPhone Safari browser.");
      return;
    }

    startingRef.current = true;
    setStarting(true);
    const scanner = new Html5Qrcode("gate-qr-reader");
    scannerRef.current = scanner;
    try {
      await scanner.start(
        { facingMode: "environment" },
        {
          fps: 8,
          aspectRatio: 4 / 3,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const size = Math.max(1, Math.floor(Math.min(viewfinderWidth, viewfinderHeight) * 0.72));
            return { width: size, height: size };
          },
        },
        (decodedText) => { void handleDecoded(decodedText); },
        () => {},
      );
      if (!mountedRef.current) {
        scannerRef.current = null;
        await disposeScanner(scanner);
        return;
      }
      setActive(true);
    } catch (error) {
      scannerRef.current = null;
      await disposeScanner(scanner);
      if (mountedRef.current) {
        setActive(false);
        setCameraError(cameraErrorMessage(error));
      }
    } finally {
      startingRef.current = false;
      if (mountedRef.current) setStarting(false);
    }
  }

  async function scanNext() {
    if (processingRef.current || startingRef.current) return;
    if (scannerRef.current && !(await stopCamera())) return;
    verificationAttemptedRef.current = false;
    setResult(null);
    setNetworkError("");
    setCameraError("");
    await startCamera();
  }

  const resultTone = result ? getGateScanTone(result.status) : "network";
  const details = result ? verificationDetails(result) : [];
  const cameraStatus = active ? "Camera active · rear camera" : starting ? "Starting camera" : stopping ? "Stopping camera" : "Camera inactive";

  return (
    <div className="gate-page gate-ops gate-scanner-page">
      <PageHeader
        eyebrow="GATE ATTENDANCE"
        title="QR Scanner"
        description="A successful verification records an entry. Only the backend can authorize admission."
        action={<Link className="gate-ops__text-link" to="/gate"><ArrowLeft size={16} aria-hidden="true" /> Gate dashboard</Link>}
      />

      <div className="gate-scanner-layout">
        <section className="gate-scanner-match" aria-label="Match selection">
          <label htmlFor="gate-match">Match to verify against</label>
          <select
            id="gate-match"
            value={matchId}
            onChange={(event) => setMatchId(event.target.value)}
            disabled={active || starting || processing}
          >
            <option value="">
              {matchState.status === "loading" ? "Loading published matches…" : "Select a scheduled match"}
            </option>
            {scheduledMatches.map((match) => (
              <option key={match.id} value={match.id}>
                {match.title || `Match ${match.id}`} · {formatGateScanTime(match.kickoffAt)}
              </option>
            ))}
          </select>
          <small>
            Only published matches with backend status SCHEDULED can be selected. Keep the ticket QR code inside the camera frame.
          </small>
          {matchState.status === "error" && (
            <div className="gate-scanner-error" role="alert">
              <AlertTriangle size={18} aria-hidden="true" />
              <p>{matchState.error?.message || "Published matches could not be loaded."}</p>
              <button type="button" className="gate-ops__button gate-ops__button--secondary" onClick={() => setMatchAttempt((value) => value + 1)}>
                Retry
              </button>
            </div>
          )}
          {matchState.status === "loaded" && scheduledMatches.length === 0 && (
            <p className="gate-scanner-error" role="status">No published scheduled matches are available for ticket verification.</p>
          )}
        </section>

        <div className="gate-scanner-stage" aria-label="Ticket QR scanner">
          <div
            id="gate-qr-reader"
            className="gate-scanner-stage__reader"
            style={{ display: active ? "block" : "none" }}
          />
          {!active && !result && !networkError && (
            <div className="gate-scanner-stage__idle">
              <span className="gate-scanner-stage__idle-icon"><QrCode size={30} aria-hidden="true" /></span>
              <h2>Ready to scan</h2>
              <p>Select the match, then start scanning. Your phone’s rear camera is preferred.</p>
            </div>
          )}
          {active && <div className="gate-scanner-stage__frame" aria-hidden="true" />}
          {active && <p className="gate-scanner-stage__frame-help">Fit the complete QR code inside the frame</p>}
          <span className={`gate-scanner-stage__status gate-scanner-stage__status--${active ? "active" : starting ? "starting" : "inactive"}`} role="status">
            <span className="gate-scanner-stage__status-dot" aria-hidden="true" />
            {cameraStatus}
          </span>
          {processing && (
            <p className="gate-scanner-live" role="status">Verifying with the backend…</p>
          )}
        </div>

        {cameraError && (
          <div className="gate-scanner-error" role="alert">
            <AlertTriangle size={20} aria-hidden="true" />
            <p>{cameraError}</p>
          </div>
        )}

        {result && (
          <section className={`gate-scanner-result gate-scanner-result--${resultTone}`} aria-live="assertive" aria-label="Ticket verification result">
            <div className="gate-scanner-result__top">
              <span className="gate-scanner-result__icon">
                {result.status === "VALID" ? <CheckCircle2 size={26} aria-hidden="true" /> : <ShieldAlert size={26} aria-hidden="true" />}
              </span>
              <p>{resultHeading(result)}</p>
            </div>
            <h2>{result.message || getGateScanLabel(result.status)}</h2>
            <p className="gate-scanner-result__guidance">{resultGuidance(result)}</p>
            {details.length > 0 && (
              <dl className="gate-scanner-result__details">
                {details.map(([label, value]) => (
                  <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            )}
            <p className="gate-scanner-result__time">Verification received on this device · {formatGateScanTime(result.verifiedAt)}</p>
            <button type="button" className="gate-ops__button gate-ops__button--primary" onClick={() => void scanNext()} disabled={processing || starting || stopping || !matchId}>
              <RotateCcw size={19} aria-hidden="true" /> Scan next ticket
            </button>
            <Link className="gate-ops__text-link gate-scanner-history-link" to="/gate/scan-history">
              Review backend scan history <ArrowLeft size={16} aria-hidden="true" />
            </Link>
          </section>
        )}

        {networkError && (
          <section className="gate-scanner-result gate-scanner-result--network" role="alert" aria-live="assertive">
            <div className="gate-scanner-result__top">
              <span className="gate-scanner-result__icon"><AlertTriangle size={26} aria-hidden="true" /></span>
              <p>RESULT UNCONFIRMED</p>
            </div>
            <h2>Do not assume entry was accepted</h2>
            <p className="gate-scanner-result__guidance">{networkError}</p>
            <Link className="gate-ops__button gate-ops__button--secondary" to="/gate/scan-history">
              Check Scan History
            </Link>
            <button type="button" className="gate-ops__button gate-ops__button--primary" onClick={() => void scanNext()} disabled={processing || starting || stopping || !matchId}>
              <RotateCcw size={19} aria-hidden="true" /> Scan next ticket
            </button>
          </section>
        )}

        {!result && !networkError && (
          <div className="gate-scanner-actions">
            {!active ? (
              <button
                type="button"
                className="gate-ops__button gate-ops__button--primary"
                onClick={() => void startCamera()}
                disabled={starting || stopping || processing || !matchId || matchState.status !== "loaded"}
              >
                <Camera size={21} aria-hidden="true" /> {starting ? "Requesting camera access…" : "Start Scanning"}
              </button>
            ) : (
              <button type="button" className="gate-ops__button gate-ops__button--danger" onClick={() => void stopCamera()} disabled={stopping}>
                <CameraOff size={20} aria-hidden="true" /> {stopping ? "Stopping camera…" : "Stop Scanning"}
              </button>
            )}
            <p className="gate-scanner-actions__help">
              Hold the ticket steady, keep the full code in frame, and avoid glare. Camera access requires HTTPS or localhost.
            </p>
          </div>
        )}
        {active && (result || networkError) && (
          <button type="button" className="gate-ops__button gate-ops__button--danger" onClick={() => void stopCamera()} disabled={stopping}>
            <CameraOff size={20} aria-hidden="true" /> {stopping ? "Stopping camera…" : "Stop Scanning"}
          </button>
        )}
        {!active && !processing && !result && !networkError && (
          <Link className="gate-ops__text-link gate-scanner-history-link" to="/gate/scan-history">
            <Clock3 size={16} aria-hidden="true" /> View Scan History
          </Link>
        )}
      </div>
    </div>
  );
}
