import { createContext, useContext, useMemo } from "react";

const AppContext = createContext(null);

export function AppContextProvider({ children }) {
  const value = useMemo(() => ({ isPreviewMode: true }), []);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext() {
  const context = useContext(AppContext);

  if (!context) {
    throw new Error("useAppContext must be used within AppContextProvider");
  }

  return context;
}
