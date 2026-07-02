import { useEffect, useState } from 'react';
import api from '../api';
import ChatPanel from '../components/ChatPanel';

const TABS = ['My listings', 'New listing', 'Interests received', 'Chat'];

export default function OwnerDashboard() {
  const [tab, setTab] = useState('My listings');
  const [listings, setListings] = useState([]);
  const [interests, setInterests] = useState([]);
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({
    location: '',
    rent: '',
    available_from: '',
    room_type: 'single',
    furnishing_status: 'furnished',
    description: '',
  });

  const loadListings = async () => {
    const { data } = await api.get('/api/listings/mine');
    setListings(data);
  };

  const loadInterests = async () => {
    const { data } = await api.get('/api/interests/received');
    setInterests(data);
  };

  useEffect(() => {
    if (tab === 'My listings') loadListings();
    if (tab === 'Interests received') loadInterests();
  }, [tab]);

  const createListing = async (e) => {
    e.preventDefault();
    setMsg('');
    try {
      await api.post('/api/listings', { ...form, rent: Number(form.rent) });
      setMsg('Listing published.');
      setForm({
        location: '',
        rent: '',
        available_from: '',
        room_type: 'single',
        furnishing_status: 'furnished',
        description: '',
      });
      setTab('My listings');
    } catch (err) {
      setMsg(err.response?.data?.error || 'Could not create listing');
    }
  };

  const markFilled = async (id) => {
    await api.patch(`/api/listings/${id}/fill`);
    loadListings();
  };

  const respond = async (interestId, decision) => {
    await api.patch(`/api/interests/${interestId}`, { decision });
    loadInterests();
  };

  return (
    <div className="container">
      <h2 className="section-heading">Owner dashboard</h2>
      <p className="section-sub">Publish rooms, review scored interest requests, and chat once you accept.</p>

      <div className="tabs">
        {TABS.map((t) => (
          <button key={t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      {msg && <div className="success-banner">{msg}</div>}

      {tab === 'My listings' && (
        <div className="card-grid">
          {listings.map((l) => (
            <div key={l.id} className="blueprint-card listing-card">
              <h3>{l.location}</h3>
              <p className="listing-meta">
                <span>{l.room_type}</span>
                <span>&middot;</span>
                <span>{l.furnishing_status}</span>
                <span>&middot;</span>
                <span>From {l.available_from}</span>
              </p>
              <p className="listing-rent">₹{l.rent}/mo</p>
              {l.is_filled ? (
                <span className="badge badge-filled">Filled</span>
              ) : (
                <button className="btn btn-outline" style={{ borderColor: 'var(--text-muted)', color: 'var(--text-ink)' }} onClick={() => markFilled(l.id)}>
                  Mark as filled
                </button>
              )}
            </div>
          ))}
          {listings.length === 0 && <div className="empty-state">You haven't listed a room yet.</div>}
        </div>
      )}

      {tab === 'New listing' && (
        <div className="blueprint-card" style={{ maxWidth: 480 }}>
          <h3 style={{ marginTop: 0 }}>Publish a room</h3>
          <form onSubmit={createListing}>
            <div className="field">
              <label>Location</label>
              <input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="e.g. Gomti Nagar, Lucknow"
                required
              />
            </div>
            <div className="field-row">
              <div className="field">
                <label>Rent (₹/mo)</label>
                <input type="number" value={form.rent} onChange={(e) => setForm({ ...form, rent: e.target.value })} required />
              </div>
              <div className="field">
                <label>Available from</label>
                <input type="date" value={form.available_from} onChange={(e) => setForm({ ...form, available_from: e.target.value })} required />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Room type</label>
                <select value={form.room_type} onChange={(e) => setForm({ ...form, room_type: e.target.value })}>
                  <option value="single">Single</option>
                  <option value="shared">Shared</option>
                  <option value="1bhk">1BHK</option>
                  <option value="2bhk">2BHK</option>
                </select>
              </div>
              <div className="field">
                <label>Furnishing</label>
                <select value={form.furnishing_status} onChange={(e) => setForm({ ...form, furnishing_status: e.target.value })}>
                  <option value="furnished">Furnished</option>
                  <option value="semi-furnished">Semi-furnished</option>
                  <option value="unfurnished">Unfurnished</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label>Description (optional)</label>
              <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <button className="btn btn-primary">Publish listing</button>
          </form>
        </div>
      )}

      {tab === 'Interests received' && (
        <div className="blueprint-card">
          {interests.length === 0 && <p style={{ color: 'var(--text-muted)' }}>No interest requests yet.</p>}
          {interests.map((i) => (
            <div key={i.id} className="interest-row row-between">
              <div>
                <strong>{i.tenant_name}</strong>
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  {i.location} &middot; ₹{i.rent}/mo
                  {i.score != null && <> &middot; Compatibility {i.score}/100</>}
                </div>
                {i.explanation && <div className="compat-note" style={{ marginTop: 6 }}>{i.explanation}</div>}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {i.status === 'pending' ? (
                  <>
                    <button className="btn btn-primary" onClick={() => respond(i.id, 'accepted')}>
                      Accept
                    </button>
                    <button className="btn btn-danger" onClick={() => respond(i.id, 'declined')}>
                      Decline
                    </button>
                  </>
                ) : (
                  <span className={`badge badge-${i.status}`}>{i.status}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'Chat' && <ChatPanel />}
    </div>
  );
}
