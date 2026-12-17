import { AlertCircle, RefreshCw } from "lucide-react";
import Button from "./Button.jsx";

export default function ErrorState({ title = "We couldn't load this right now", message, onRetry }) {
  return (
    <div className="customer-error-state" role="alert">
      <span className="customer-error-state__icon"><AlertCircle size={21} aria-hidden="true" /></span>
      <div>
        <h3>{title}</h3>
        <p>{message || "Please check your connection and try again."}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw size={14} aria-hidden="true" /> Try again
        </Button>
      )}
    </div>
  );
}
