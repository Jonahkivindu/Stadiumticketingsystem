import { useState } from "react";
import { Flag } from "lucide-react";

const stadiumPhotos = [
  "https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=1400&q=82",
];

export function getStadiumPhoto(index = 0) {
  return stadiumPhotos[Math.abs(Number(index) || 0) % stadiumPhotos.length];
}

export default function StadiumImage({ index = 0, alt, className = "", loading = "lazy" }) {
  const [hasError, setHasError] = useState(false);

  return (
    <div className={`stadium-image ${className}${hasError ? " stadium-image--fallback" : ""}`}>
      {!hasError ? (
        <img
          src={getStadiumPhoto(index)}
          alt={alt}
          loading={loading}
          onError={() => setHasError(true)}
        />
      ) : (
        <div className="stadium-image__fallback" role="img" aria-label="Stadium photography unavailable">
          <Flag size={28} aria-hidden="true" />
          <span>STADIUM TICKETING</span>
        </div>
      )}
    </div>
  );
}
