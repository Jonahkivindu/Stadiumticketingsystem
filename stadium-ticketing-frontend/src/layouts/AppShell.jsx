import { useMemo, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "../components/navigation/Sidebar.jsx";
import Topbar from "../components/layout/Topbar.jsx";
import { sections } from "../routes/sectionConfig.js";

export default function AppShell({ section }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const config = sections[section];

  const currentTitle = useMemo(() => {
    const activePage = config.navigation.find((item) => item.path === location.pathname);
    if (activePage) return activePage.label;
    const pageId = location.pathname.split("/").filter(Boolean).at(-1);
    return config.navigation.find((item) => item.path.endsWith(`/${pageId}`))?.label || config.title;
  }, [config, location.pathname]);

  return (
    <div className={`app-shell app-shell--${section}`}>
      <Sidebar section={section} open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="app-shell__main">
        <Topbar sectionTitle={currentTitle} onMenuClick={() => setSidebarOpen(true)} />
        <main className="page-content" id="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
