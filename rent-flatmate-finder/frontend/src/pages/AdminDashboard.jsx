import { useEffect, useState } from 'react';
import api from '../api';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [listings, setListings] = useState([]);

  useEffect(() => {
    api.get('/api/admin/activity').then(({ data }) => setStats(data));
    api.get('/api/admin/users').then(({ data }) => setUsers(data));
    api.get('/api/admin/listings').then(({ data }) => setListings(data));
  }, []);

  const removeUser = async (id) => {
    await api.delete(`/api/admin/users/${id}`);
    setUsers((u) => u.filter((x) => x.id !== id));
  };

  const removeListing = async (id) => {
    await api.delete(`/api/admin/listings/${id}`);
    setListings((l) => l.filter((x) => x.id !== id));
  };

  return (
    <div className="container">
      <h2 className="section-heading">Admin dashboard</h2>
      <p className="section-sub">Platform-wide activity, users, and listings.</p>

      {stats && (
        <div className="stat-grid">
          <div className="stat-box">
            <div className="num">{stats.total_users}</div>
            <div className="lbl">Users</div>
          </div>
          <div className="stat-box">
            <div className="num">{stats.open_listings}</div>
            <div className="lbl">Open listings</div>
          </div>
          <div className="stat-box">
            <div className="num">{stats.accepted_interests}</div>
            <div className="lbl">Accepted interests</div>
          </div>
          <div className="stat-box">
            <div className="num">{stats.total_messages}</div>
            <div className="lbl">Chat messages</div>
          </div>
          <div className="stat-box">
            <div className="num">{stats.avg_compatibility_score ? Math.round(stats.avg_compatibility_score) : '—'}</div>
            <div className="lbl">Avg. match score</div>
          </div>
          <div className="stat-box">
            <div className="num">{stats.llm_scored}/{stats.llm_scored + stats.rule_based_scored}</div>
            <div className="lbl">Scored via LLM</div>
          </div>
        </div>
      )}

      <div className="blueprint-card" style={{ marginBottom: 24 }}>
        <h3 style={{ marginTop: 0 }}>Users</h3>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>{u.role}</td>
                <td>
                  {u.role !== 'admin' && (
                    <button className="btn btn-danger" onClick={() => removeUser(u.id)}>
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="blueprint-card">
        <h3 style={{ marginTop: 0 }}>Listings</h3>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Location</th>
              <th>Rent</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {listings.map((l) => (
              <tr key={l.id}>
                <td>{l.location}</td>
                <td>₹{l.rent}</td>
                <td>{l.is_filled ? 'Filled' : 'Open'}</td>
                <td>
                  <button className="btn btn-danger" onClick={() => removeListing(l.id)}>
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
