import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";

export default function RequireCustomer() {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (user?.accountType !== "CUSTOMER" || user?.accountStatus !== "ACTIVE") {
    return <Navigate to="/customer" replace />;
  }

  return <Outlet />;
}
