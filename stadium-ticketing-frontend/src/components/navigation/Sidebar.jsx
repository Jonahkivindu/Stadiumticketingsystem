import { NavLink } from "react-router-dom";
import { ChevronLeft, LogIn } from "lucide-react";
import BrandMark from "../common/BrandMark.jsx";
import { sections } from "../../routes/sectionConfig.js";
import { useAuth } from "../../context/AuthContext.jsx";

export default function Sidebar({ section, open, onClose }) {
  const config = sections[section];
  const SectionIcon = config.icon;
  const { user, signOut } = useAuth();
  const roles = Array.isArray(user?.roles) ? user.roles : [];
  const navigation = section === "admin"
    ? config.navigation.filter((item) => !item.roles || item.roles.some((role) => roles.includes(role)))
    : config.navigation;

  return (
    <>
      {open && <button className="sidebar-backdrop" onClick={onClose} aria-label="Close navigation" />}
      <aside className={`sidebar${open ? " sidebar--open" : ""}`} aria-label={`${config.title} navigation`}>
        <div className="sidebar__brand">
          <BrandMark />
          <button className="icon-button sidebar__close" onClick={onClose} aria-label="Close navigation">
            <ChevronLeft size={18} />
          </button>
        </div>

        <div className="sidebar__section">
          <span className="sidebar__section-icon"><SectionIcon size={16} /></span>
          <span>{config.label}</span>
          <span className="sidebar__section-dot" />
        </div>

        <nav className="sidebar__nav">
          <p className="sidebar__caption">WORKSPACE</p>
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === config.basePath}
                className={({ isActive }) => `nav-link${isActive ? " nav-link--active" : ""}`}
                onClick={onClose}
              >
                <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar__bottom">
          <div className="sidebar__integration">
            <span className="integration-indicator" />
            <div>
              <strong>{user?.fullName || "Signed-in staff"}</strong>
              <span>{roles.join(" · ") || "Staff workspace"}</span>
            </div>
          </div>
          {user ? (
            <button className="nav-link nav-link--quiet" type="button" onClick={() => { onClose(); void signOut(); }}>
              <LogIn size={17} aria-hidden="true" /><span>Sign out</span>
            </button>
          ) : (
            <NavLink to="/login" className="nav-link nav-link--quiet" onClick={onClose}>
              <LogIn size={17} aria-hidden="true" /><span>Sign in</span>
            </NavLink>
          )}
        </div>
      </aside>
    </>
  );
}
