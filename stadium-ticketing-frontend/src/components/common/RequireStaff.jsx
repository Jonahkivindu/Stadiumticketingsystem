import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";

export const STAFF_ROLES = [
  "SUPER_ADMIN",
  "STADIUM_ADMIN",
  "TICKETING_MANAGER",
  "FINANCE_OFFICER",
  "GATE_ATTENDANT",
  "CUSTOMER_SUPPORT",
  "REPORTING_OFFICER",
];

export function hasAnyRole(user, roles) {
  const assigned = Array.isArray(user?.roles) ? user.roles : [];
  return roles.some((role) => assigned.includes(role));
}

export default function RequireStaff({ roles = STAFF_ROLES }) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (!hasAnyRole(user, roles)) {
    return <Navigate to="/customer" replace />;
  }
  return <Outlet />;
}
