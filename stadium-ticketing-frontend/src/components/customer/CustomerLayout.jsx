import { Outlet } from "react-router-dom";
import CustomerFooter from "./CustomerFooter.jsx";
import CustomerNavbar from "./CustomerNavbar.jsx";

export default function CustomerLayout() {
  return (
    <div className="customer-app">
      <a className="customer-skip-link" href="#customer-main">Skip to content</a>
      <CustomerNavbar />
      <main id="customer-main" className="customer-main">
        <Outlet />
      </main>
      <CustomerFooter />
    </div>
  );
}
