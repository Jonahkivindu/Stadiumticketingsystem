export default function LoadingSkeleton({ count = 3, variant = "match", label = "Loading matches" }) {
  return (
    <div className={`skeleton-grid skeleton-grid--${variant}`} aria-label="Loading">
      {Array.from({ length: count }, (_, index) => (
        <div className="skeleton-card" key={index} aria-hidden="true">
          <span className="skeleton-card__image" />
          <span className="skeleton-card__line skeleton-card__line--short" />
          <span className="skeleton-card__line" />
          <span className="skeleton-card__line skeleton-card__line--medium" />
        </div>
      ))}
      <span className="visually-hidden" role="status">{label}</span>
    </div>
  );
}
