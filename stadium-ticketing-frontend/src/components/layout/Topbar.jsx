import { Menu, MoveUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";

export default function Topbar({ sectionTitle, onMenuClick }) {
  const { user, signOut } = useAuth();
  return (
    <header className="topbar">
      <div className="topbar__leading">
        <button className="icon-button topbar__menu" onClick={onMenuClick} aria-label="Open navigation">
          <Menu size={21} />
        </button>
        <span className="topbar__section">{sectionTitle}</span>
      </div>
      <div className="topbar__actions">
        {user ? (
          <>
            <span className="preview-pill"><span />{Array.isArray(user.roles) ? user.roles.join(" · ") : "Staff"}</span>
            <button className="topbar__signin" type="button" onClick={() => void signOut()}>
              {user.fullName || user.email} <MoveUpRight size={14} aria-hidden="true" />
            </button>
          </>
        ) : (
          <Link className="topbar__signin" to="/login">Sign in <MoveUpRight size={14} aria-hidden="true" /></Link>
        )}
      </div>
    </header>
  );
}
