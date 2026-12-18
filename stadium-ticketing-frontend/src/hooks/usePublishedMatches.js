import { useCallback, useEffect, useState } from "react";
import { getPublishedMatches } from "../services/matches.js";

export function usePublishedMatches() {
  const [matches, setMatches] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [requestNumber, setRequestNumber] = useState(0);

  const retry = useCallback(() => setRequestNumber((number) => number + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    getPublishedMatches({ signal: controller.signal })
      .then((result) => {
        if (!Array.isArray(result)) {
          throw new Error("The match service returned an unexpected response.");
        }
        setMatches(result.filter((match) =>
          match?.publicationStatus === "PUBLISHED" &&
          match?.matchStatus === "SCHEDULED",
        ));
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [requestNumber]);

  return { matches, isLoading, error, retry };
}
