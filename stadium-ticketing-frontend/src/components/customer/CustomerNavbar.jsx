import { useState } from "react";
import { ChevronDown, LogOut, Menu, Ticket, UserRound, X } from "lucide-react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import BrandMark from "../common/BrandMark.jsx";
import { useAuth } from "../../context/AuthContext.jsx";

const customerLinks = [
  { label: "Home", to: "/customer", end: true },
  { label: "Explore matches", to: "/customer/matches" },
  { label: "My tickets", to: "/customer/tickets", protected: true },
  { label: "Reservations", to: "/customer/reservations", protected: true },
  { label: "Loyalty", to: "/customer/loyalty", protected: true },
  { label: "Ticket wallet", to: "/customer/wallet", protected: true },
];

export default function CustomerNavbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutMessage, setLogoutMessage] = useState("");
  const { user, isAuthenticated, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  async function handleSignOut() {
    setLogoutMessage("");
    try {
      await signOut();
      setProfileOpen(false);
      navigate("/customer");
    } catch (error) {
      setLogoutMessage(error.message || "Your local session ended, but the server could not confirm sign out.");
      setProfileOpen(false);
      navigate("/customer");
    }
  }

  function closeMenus() {
    setMenuOpen(false);
    setProfileOpen(false);
  }

  return (
    <header className="customer-navbar">
      <div className="customer-navbar__inner">
        <Link className="customer-navbar__brand" to="/customer" onClick={closeMenus} aria-label="Stadium Ticketing home">
          <BrandMark />
        </Link>

        <nav className={`customer-navbar__links${menuOpen ? " customer-navbar__links--open" : ""}`} aria-label="Customer navigation">
          {customerLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `customer-navbar__link${isActive ? " customer-navbar__link--active" : ""}`}
              onClick={closeMenus}
            >
              {item.label}
              {item.protected && !isAuthenticated && <span className="customer-navbar__protected">Sign in</span>}
            </NavLink>
          ))}
          <div className="customer-navbar__mobile-auth">
            {!isAuthenticated ? (
              <>
                <Link to="/login" onClick={closeMenus}>Sign in</Link>
                <Link className="customer-navbar__mobile-register" to="/register" onClick={closeMenus}>Create account</Link>
              </>
            ) : (
              <button onClick={() => { closeMenus(); void handleSignOut(); }}><LogOut size={15} /> Sign out</button>
            )}
          </div>
        </nav>

        <div className="customer-navbar__actions">
          {!isAuthenticated ? (
            <>
              <Link className="customer-navbar__sign-in" to="/login" state={{ from: location.pathname }}>Sign in</Link>
              <Link className="customer-navbar__register" to="/register">Create account</Link>
            </>
          ) : (
            <div className="customer-profile">
              <button
                className="customer-profile__trigger"
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                onClick={() => setProfileOpen((open) => !open)}
              >
                <span className="customer-profile__avatar"><UserRound size={16} aria-hidden="true" /></span>
                <span className="customer-profile__name">{user.fullName}</span>
                <ChevronDown size={14} aria-hidden="true" />
              </button>
              {profileOpen && (
                <div className="customer-profile__menu" role="menu">
                  <div className="customer-profile__identity">
                    <strong>{user.fullName}</strong>
                    <span>{user.email}</span>
                  </div>
                  <Link role="menuitem" to="/customer/profile" onClick={closeMenus}>Account profile</Link>
                  <button role="menuitem" onClick={() => void handleSignOut()}><LogOut size={15} /> Sign out</button>
                  {logoutMessage && <p className="customer-profile__error" role="status">{logoutMessage}</p>}
                </div>
              )}
            </div>
          )}
          <button
            className="customer-navbar__menu-button"
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </div>
    </header>
  );
}
