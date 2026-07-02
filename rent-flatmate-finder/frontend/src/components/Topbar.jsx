import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { disconnectSocket } from '../socket';

export default function Topbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    disconnectSocket();
    logout();
    navigate('/');
  };

  return (
    <div className="topbar">
      <Link to="/" className="brand">
        <span className="brand-mark">Nestfit</span>
        <span className="brand-tag">Rent &amp; Flatmate Finder</span>
      </Link>
      <div className="nav-links">
        {!user && (
          <>
            <Link to="/login">Log in</Link>
            <Link to="/register" className="pill">
              Get started
            </Link>
          </>
        )}
        {user && (
          <>
            <span className="pill">{user.role}</span>
            <span>{user.name}</span>
            <button className="linklike" onClick={handleLogout}>
              Log out
            </button>
          </>
        )}
      </div>
    </div>
  );
}
