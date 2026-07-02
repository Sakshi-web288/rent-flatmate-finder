import { useEffect, useState } from 'react';
import api from '../api';
import ChatPanel from '../components/ChatPanel';

const TABS = ['Browse', 'My profile', 'My interests', 'Chat'];

export default function TenantDashboard() {
  const [tab, setTab] = useState('Browse');
  const [profile, setProfile] = useState(null);
  const [listings, setListings] = useState([]);
  const [interests, setInterests] = useState([]);
  const [filters, setFilters] = useState({ location: '', min_rent: '', max_rent: '' });
  const [loadingListings, setLoadingListings] = useState(false);
  const [profileForm, setProfileForm] = useState({
    preferred_location: '',
    budget_min: '',
    budget_max: '',
    move_in_date: '',
    notes: '',
  });
  const [msg, setMsg] = useState('');

  const loadProfile = async () => {
    try {
      const { data } = await api.get('/api/tenant-profile/me');
      setProfile(data);
      setProfileForm({
        preferred_location: data.preferred_location,
        budget_min: data.budget_min,
        budget_max: data.budget_max,
        move_in_date: data.move_in_date || '',
        notes: data.notes || '',
      });
    } catch {
      setProfile(null);
    }
  };

  const loadListings = async () => {
    setLoadingListings(true);
    try {
      const params = {};
      if (filters.location) params.location = filters.location;
      if (filters.min_rent) params.min_rent = filters.min_rent;
      if (filters.max_rent) params.max_rent = filters.max_rent;
      const { data } = await api.get('/api/listings', { params });
      setListings(data);
    } catch (err) {
      setMsg(err.response?.data?.error || 'Could not load listings');
    } finally {
      setLoadingListings(false);
    }
  };

  const loadInterests = async () => {
    const { data } = await api.get('/api/interests/mine');
    setInterests(data);
  };

  useEffect(() => {
    loadProfile();
  }, []);

  useEffect(() => {
    if (tab === 'Browse' && profile) loadListings();
    if (tab === 'My interests') loadInterests();
  }, [tab, profile]);

  const saveProfile = async (e) => {
    e.preventDefault();
    setMsg('');
    try {
      const { data } = await api.put('/api/tenant-profile', profileForm);
      setProfile(data);
      setMsg('Profile saved. Switch to Browse to see ranked listings.');
    } catch (err) {
      setMsg(err.response?.data?.error || 'Could not save profile');
    }
  };

  const sendInterest = async (listingId) => {
    try {
      await api.post('/api/interests', { listing_id: listingId });
      setMsg('Interest sent! The owner has been notified.');
    } catch (err) {
      setMsg(err.response?.data?.error || 'Could not send interest');
    }
  };

  return (
    <div className="container">
      <h2 className="section-heading">Tenant dashboard</h2>
      <p className="section-sub">Set your preferences once, then browse ranked, scored listings.</p>

      <div className="tabs">
        {TABS.map((t) => (
          <button key={t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      {msg && <div className="success-banner">{msg}</div>}

      {tab === 'My profile' && (
        <div className="blueprint-card" style={{ maxWidth: 480 }}>
          <h3 style={{ marginTop: 0 }}>Preferred location &amp; budget</h3>
          <form onSubmit={saveProfile}>
            <div className="field">
              <label>Preferred location</label>
              <input
                value={profileForm.preferred_location}
                onChange={(e) => setProfileForm({ ...profileForm, preferred_location: e.target.value })}
                placeholder="e.g. Gomti Nagar, Lucknow"
                required
              />
            </div>
            <div className="field-row">
              <div className="field">
                <label>Min budget (₹/mo)</label>
                <input
                  type="number"
                  value={profileForm.budget_min}
                  onChange={(e) => setProfileForm({ ...profileForm, budget_min: e.target.value })}
                  required
                />
              </div>
              <div className="field">
                <label>Max budget (₹/mo)</label>
                <input
                  type="number"
                  value={profileForm.budget_max}
                  onChange={(e) => setProfileForm({ ...profileForm, budget_max: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="field">
              <label>Move-in date</label>
              <input
                type="date"
                value={profileForm.move_in_date}
                onChange={(e) => setProfileForm({ ...profileForm, move_in_date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Notes (optional)</label>
              <textarea
                rows={3}
                value={profileForm.notes}
                onChange={(e) => setProfileForm({ ...profileForm, notes: e.target.value })}
              />
            </div>
            <button className="btn btn-primary">Save profile</button>
          </form>
        </div>
      )}

      {tab === 'Browse' && (
        <>
          {!profile ? (
            <div className="empty-state">
              Create your tenant profile first &mdash; we need your location and budget to rank listings.
            </div>
          ) : (
            <>
              <div className="row-between" style={{ marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
                <input
                  placeholder="Filter by location"
                  value={filters.location}
                  onChange={(e) => setFilters({ ...filters, location: e.target.value })}
                  style={{ padding: 8, borderRadius: 3, border: '1px solid rgba(255,255,255,0.3)', background: 'transparent', color: '#fff' }}
                />
                <input
                  type="number"
                  placeholder="Min rent"
                  value={filters.min_rent}
                  onChange={(e) => setFilters({ ...filters, min_rent: e.target.value })}
                  style={{ padding: 8, borderRadius: 3, border: '1px solid rgba(255,255,255,0.3)', background: 'transparent', color: '#fff', width: 110 }}
                />
                <input
                  type="number"
                  placeholder="Max rent"
                  value={filters.max_rent}
                  onChange={(e) => setFilters({ ...filters, max_rent: e.target.value })}
                  style={{ padding: 8, borderRadius: 3, border: '1px solid rgba(255,255,255,0.3)', background: 'transparent', color: '#fff', width: 110 }}
                />
                <button className="btn btn-outline" onClick={loadListings}>
                  Apply filters
                </button>
              </div>

              {loadingListings && <p style={{ color: '#fff' }}>Scoring listings...</p>}

              <div className="card-grid">
                {listings.map((l) => (
                  <div key={l.id} className="blueprint-card listing-card" style={{ position: 'relative' }}>
                    <div className={`stamp ${l.compatibility.score < 50 ? 'low' : ''}`}>
                      <span className="score">{l.compatibility.score}</span>
                      <span className="label">Match</span>
                    </div>
                    <h3>{l.location}</h3>
                    <p className="listing-meta">
                      <span>{l.room_type}</span>
                      <span>&middot;</span>
                      <span>{l.furnishing_status}</span>
                      <span>&middot;</span>
                      <span>From {l.available_from}</span>
                    </p>
                    <p className="listing-rent">₹{l.rent}/mo</p>
                    <p className="compat-note">{l.compatibility.explanation}</p>
                    <button className="btn btn-primary" onClick={() => sendInterest(l.id)}>
                      Send interest
                    </button>
                  </div>
                ))}
                {!loadingListings && listings.length === 0 && (
                  <div className="empty-state">No open listings match your filters yet.</div>
                )}
              </div>
            </>
          )}
        </>
      )}

      {tab === 'My interests' && (
        <div className="blueprint-card">
          {interests.length === 0 && <p style={{ color: 'var(--text-muted)' }}>You haven't sent any interest requests yet.</p>}
          {interests.map((i) => (
            <div key={i.id} className="interest-row row-between">
              <div>
                <strong>{i.location}</strong>
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>₹{i.rent}/mo &middot; {i.room_type}</div>
              </div>
              <span className={`badge badge-${i.status}`}>{i.status}</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'Chat' && <ChatPanel />}
    </div>
  );
}
