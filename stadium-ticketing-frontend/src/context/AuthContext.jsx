import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { configureApiAuth } from "../services/api.js";
import {
  login as loginRequest,
  register as registerRequest,
  refreshAccessToken,
  logout as logoutRequest,
} from "../services/auth.js";

const AuthContext = createContext(null);

function toSession(response) {
  if (!response?.accessToken) {
    throw new Error("The authentication service returned an incomplete session.");
  }

  const backendUser = response.user;
  if (!backendUser) throw new Error("The authentication service returned an incomplete user.");
  const role = backendUser.accountType === "CUSTOMER"
    ? "CUSTOMER"
    : backendUser.staffRole;
  const roles = role ? [role] : [];
  const user = {
    id: backendUser.id,
    email: backendUser.email,
    fullName: backendUser.fullName,
    phoneNumber: backendUser.phoneNumber,
    accountType: backendUser.accountType,
    staffRole: backendUser.staffRole,
    accountStatus: backendUser.accountStatus,
    roles,
  };

  return {
    accessToken: response.accessToken,
    refreshToken: response.refreshToken ?? null,
    user,
    expiresInSeconds: response.expiresInSeconds ?? null,
  };
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const setActiveSession = useCallback((nextSession) => {
    sessionRef.current = nextSession;
    setSession(nextSession);
  }, []);

  useEffect(() => {
    configureApiAuth({
      accessTokenProvider: () => sessionRef.current?.accessToken ?? null,
      refreshHandler: async () => {
        const currentSession = sessionRef.current;
        if (!currentSession?.refreshToken) return null;
        const nextSession = toSession(
          await refreshAccessToken(currentSession.refreshToken),
        );
        setActiveSession(nextSession);
        return nextSession.accessToken;
      },
      unauthorizedHandler: () => setActiveSession(null),
    });

    return () => configureApiAuth();
  }, [setActiveSession]);

  const signIn = useCallback(async (credentials) => {
    const nextSession = toSession(await loginRequest(credentials));
    setActiveSession(nextSession);
    return nextSession.user;
  }, [setActiveSession]);

  const signUp = useCallback(async (customer) => {
    const nextSession = toSession(await registerRequest(customer));
    if (nextSession.user.accountType !== "CUSTOMER" ||
        nextSession.user.accountStatus !== "ACTIVE") {
      throw new Error("The new account is not authorized for the customer portal.");
    }
    setActiveSession(nextSession);
    return nextSession.user;
  }, [setActiveSession]);

  const signOut = useCallback(async () => {
    const currentSession = sessionRef.current;
    try {
      if (currentSession?.refreshToken) {
        await logoutRequest(currentSession.refreshToken);
      }
    } finally {
      setActiveSession(null);
    }
  }, [setActiveSession]);

  const value = {
    user: session?.user ?? null,
    isAuthenticated: Boolean(session?.accessToken),
    signIn,
    signUp,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
