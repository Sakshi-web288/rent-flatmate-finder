import { Link } from 'react-router-dom';

export default function Landing() {
  return (
    <div className="hero">
      <p className="brand-tag" style={{ marginBottom: 16 }}>
        Compatibility-scored room matching
      </p>
      <h1>
        Find a room, <span className="accent">not just a listing.</span>
      </h1>
      <p>
        Owners list rooms. Tenants set a location and budget. Our compatibility
        engine scores every match out of 100 and explains why &mdash; then chat
        opens up the moment there's real interest on both sides.
      </p>
      <div className="hero-actions">
        <Link to="/register?role=tenant" className="btn btn-primary">
          I'm looking for a room
        </Link>
        <Link to="/register?role=owner" className="btn btn-outline">
          I have a room to list
        </Link>
      </div>
    </div>
  );
}
