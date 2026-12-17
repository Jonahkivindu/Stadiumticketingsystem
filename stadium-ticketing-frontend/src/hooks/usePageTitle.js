import { useEffect } from "react";

export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | Stadium` : "Stadium | Match day, made simple";
  }, [title]);
}
