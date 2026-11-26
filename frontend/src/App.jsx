import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, CircleHelp, Database, Edit3,
  Plus, RefreshCw, Search,
  ShieldCheck, Users, X, LogOut,
  Trash2, Power, Layers, ArrowRight, Shield, Calendar, Trophy, Gavel
} from 'lucide-react';

import { signOut } from 'firebase/auth';
import { auth } from './firebase';
import CreateAuction from './components/CreateAuction';
import AuctionLobby from './components/AuctionLobby';
import LiveAuctionRoom from './components/LiveAuctionRoom';
import AuctionResults from './components/AuctionResults';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const roles = ['Batter', 'Bowler', 'All-rounder', 'Wicketkeeper', 'Unspecified'];

function App({ user }) {
  const isAdmin = user?.role === 'admin';

  // Navigation State: only admins can view players; users default to auctions
  const [activePage, setActivePage] = useState(isAdmin ? 'players' : 'auctions');

  // Players State
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'

  // Add / Edit Modal States
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState(null);

  const [form, setForm] = useState({
    name: '',
    role: 'Unspecified',
    basePrice: 50,
    phone: ''
  });

  // Auctions State
  const [auctions, setAuctions] = useState([]);
  const [loadingAuctions, setLoadingAuctions] = useState(false);
  const [auctionView, setAuctionView] = useState('list'); // 'list' | 'create' | 'lobby' | 'live' | 'results'
  const [currentAuction, setCurrentAuction] = useState(null);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [joiningRoom, setJoiningRoom] = useState(false);

  // Non-admins can only see auctions page
  useEffect(() => {
    if (!isAdmin && activePage === 'players') {
      setActivePage('auctions');
    }
  }, [isAdmin, activePage]);

  // Load Players from API (Admin only)
  const loadPlayers = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${API}/api/players?status=${statusFilter}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Could not load players');
      }

      setPlayers(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(`${e.message}. Make sure the backend is running on ${API}.`);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  // Load Auctions from API
  const loadAuctions = useCallback(async () => {
    if (!user) return;
    setLoadingAuctions(true);

    try {
      const token = await user.getIdToken();
      const response = await fetch(`${API}/api/auctions`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Could not load auctions');
      }

      setAuctions(Array.isArray(data) ? data : []);
    } catch (e) {
      console.warn('Could not load auctions list:', e.message);
    } finally {
      setLoadingAuctions(false);
    }
  }, [user]);

  useEffect(() => {
    loadPlayers();
  }, [loadPlayers]);

  useEffect(() => {
    if (activePage === 'auctions') {
      loadAuctions();
    }
  }, [activePage, loadAuctions]);

  // Client-side filtering
  const filteredPlayers = useMemo(() => {
    const q = query.trim().toLowerCase();

    return players.filter(p => {
      const matchesQuery =
        !q ||
        (p.name || '').toLowerCase().includes(q) ||
        (p.role || '').toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q);

      const matchesRole = roleFilter === 'All' || p.role === roleFilter;

      return matchesQuery && matchesRole;
    });
  }, [players, query, roleFilter]);

  // Open Modals
  const openAdd = () => {
    setForm({
      name: '',
      role: 'Unspecified',
      basePrice: 50,
      phone: ''
    });
    setShowAddForm(true);
  };

  const openEdit = (player) => {
    setEditingPlayer({
      _id: player._id,
      name: player.name || '',
      role: player.role || 'Unspecified',
      basePrice: player.basePrice ?? 50,
      phone: player.phone || '',
      isActive: player.isActive !== false
    });
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      setError('Could not log out. Please try again.');
    }
  };

  // Save New Player
  const savePlayer = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');

    try {
      const token = await user.getIdToken();

      const response = await fetch(`${API}/api/players`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: form.name.trim(),
          role: form.role,
          basePrice: Number(form.basePrice),
          phone: form.phone.trim() || undefined
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Could not save player');
      }

      setNotice(`${data.name} added to the permanent player database.`);
      setShowAddForm(false);
      await loadPlayers();
    } catch (e) {
      setError(e.message);
    }
  };

  // Update Existing Player
  const updatePlayer = async (event) => {
    event.preventDefault();
    if (!editingPlayer) return;

    setError('');
    setNotice('');

    try {
      const token = await user.getIdToken();

      const response = await fetch(`${API}/api/players/${editingPlayer._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: editingPlayer.name.trim(),
          role: editingPlayer.role,
          basePrice: Number(editingPlayer.basePrice),
          phone: editingPlayer.phone?.trim() || null,
          isActive: Boolean(editingPlayer.isActive)
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Could not update player');
      }

      setNotice(`Player "${data.name}" updated successfully.`);
      setEditingPlayer(null);
      await loadPlayers();
    } catch (e) {
      setError(e.message);
    }
  };

  // Toggle Active / Inactive
  const togglePlayerStatus = async (player) => {
    setError('');
    setNotice('');

    try {
      const token = await user.getIdToken();
      const newStatus = !player.isActive;

      const response = await fetch(`${API}/api/players/${player._id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ isActive: newStatus })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Could not update player status');
      }

      setNotice(`Player "${player.name}" is now ${newStatus ? 'Active' : 'Inactive'}.`);
      await loadPlayers();
    } catch (e) {
      setError(e.message);
    }
  };

  // Delete Player
  const deletePlayer = async (player) => {
    setError('');
    setNotice('');

    if (!window.confirm(`Are you sure you want to delete "${player.name}"?`)) {
      return;
    }

    try {
      const token = await user.getIdToken();

      const response = await fetch(`${API}/api/players/${player._id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Could not delete player');
      }

      setNotice(`Player "${player.name}" deleted.`);
      await loadPlayers();
    } catch (e) {
      setError(e.message);
    }
  };

  // Enter Auction Lobby
  const openAuctionLobby = async (auctionId) => {
    setError('');
    try {
      const response = await fetch(`${API}/api/auctions/${auctionId}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load auction');
      setCurrentAuction(data);
      setAuctionView('lobby');
    } catch (err) {
      setError(err.message);
    }
  };

  // Enter Live Auction Stage
  const openLiveAuction = async (auctionId) => {
    setError('');
    try {
      const response = await fetch(`${API}/api/auctions/${auctionId}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load auction');
      setCurrentAuction(data);
      setAuctionView('live');
    } catch (err) {
      setError(err.message);
    }
  };

  // Open Results View
  const openAuctionResults = async (auctionId) => {
    setError('');
    try {
      const response = await fetch(`${API}/api/auctions/${auctionId}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load auction');
      setCurrentAuction(data);
      setAuctionView('results');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleJoinByRoomCode = useCallback(async (codeToJoin) => {
    const code = (codeToJoin || roomCodeInput).trim().toUpperCase();
    if (!code) {
      return setError('Enter a valid room code');
    }

    setJoiningRoom(true);
    setError('');

    try {
      const response = await fetch(`${API}/api/auctions/code/${code}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || `Room code "${code}" not found`);
      }

      setCurrentAuction(data);
      setActivePage('auctions');
      setRoomCodeInput('');

      if (data.status === 'completed') {
        setAuctionView('results');
      } else if (data.status === 'live' || data.status === 'paused') {
        setAuctionView('live');
      } else {
        setAuctionView('lobby');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setJoiningRoom(false);
    }
  }, [roomCodeInput]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room') || params.get('join');
    if (code) {
      handleJoinByRoomCode(code);
    }
  }, [handleJoinByRoomCode]);

  const handleAuctionCreated = (createdAuction) => {
    setCurrentAuction(createdAuction);
    setAuctionView('lobby');
    loadAuctions();
  };

  const stats = [
    {
      label: 'Total in database',
      value: players.length,
      icon: Users
    },
    {
      label: 'Active players',
      value: players.filter(p => p.isActive).length,
      icon: Activity
    },
    {
      label: 'Default base price',
      value: '₹50',
      icon: Database
    }
  ];

  return (
    <div className={`app-shell ${activePage === 'auctions' && auctionView === 'live' ? 'in-live-room' : ''}`}>

      {/* SIDEBAR */}
      <aside className="sidebar">

        <div className="brand">
          <div className="brand-mark">CA</div>
          <div>
            <b>CrickAuction</b>
            <span>PRIVATE CRICKET LEAGUE</span>
          </div>
        </div>

        <div className="side-label">WORKSPACE</div>

        {isAdmin && (
          <div
            className={`nav-item ${activePage === 'players' ? 'active' : ''}`}
            onClick={() => { setActivePage('players'); setError(''); setNotice(''); }}
          >
            <Users size={18}/>
            Players
            <span className="nav-count">{players.length}</span>
          </div>
        )}

        <div
          className={`nav-item ${activePage === 'auctions' ? 'active' : ''}`}
          onClick={() => { setActivePage('auctions'); setAuctionView('list'); setError(''); setNotice(''); }}
        >
          <Activity size={18}/>
          Auctions
          <span className="nav-count">{auctions.length}</span>
        </div>

        <div className="nav-item disabled">
          <ShieldCheck size={18}/>
          Teams
          <small>PHASE 3</small>
        </div>

        <div className="sidebar-bottom">
          <div className="status-dot"></div>
          <div>
            <b>{user?.displayName || user?.email || 'User'}</b>
            <span style={{ textTransform: 'capitalize' }}>
              {user?.role ? `${user.role} • ` : ''}Firebase verified
            </span>
          </div>
        </div>

        <button className="nav-item" onClick={handleLogout}>
          <LogOut size={18}/>
          Logout
        </button>

      </aside>

      {/* MAIN CONTENT */}
      <main className="main">

        {/* NOTICES & ERRORS */}
        {notice && (
          <div className="notice">
            <ShieldCheck size={17}/>
            {notice}
            <button onClick={() => setNotice('')}>
              <X size={15}/>
            </button>
          </div>
        )}

        {error && (
          <div className="error">
            <CircleHelp size={17}/>
            {error}
            <button onClick={() => setError('')}>
              <X size={15}/>
            </button>
          </div>
        )}

        {/* 1. PLAYERS TAB (ADMIN ONLY) */}
        {isAdmin && activePage === 'players' && (
          <>
            <header className="topbar">
              <div>
                <div className="eyebrow">CRICKAUCTION / MASTER RECORDS</div>
                <h1>Player Management</h1>
              </div>

              <div className="top-actions">
                <span className="connection">
                  <i/> API connected at :4000
                </span>

                <button
                  className="icon-btn"
                  onClick={loadPlayers}
                  title="Refresh player database"
                >
                  <RefreshCw size={17}/>
                </button>
              </div>
            </header>

            <section className="intro">
              <div>
                <div className="pill">
                  <span/> PLAYER DATABASE
                </div>

                <h2>
                  Your players.<br/>
                  <em>Your auction.</em>
                </h2>

                <p>
                  Register and maintain your cricket group once. Select these players
                  for any auction with custom base prices and playing roles.
                </p>
              </div>

              <div className="hero-ball">
                <div className="ball-seam"></div>
                <span>CA</span>
              </div>
            </section>

            <section className="stats">
              {stats.map(({ label, value, icon: Icon }) => (
                <div className="stat-card" key={label}>
                  <div className="stat-icon">
                    <Icon size={18}/>
                  </div>

                  <div>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                </div>
              ))}
            </section>

            <section className="section-head">
              <div>
                <div className="eyebrow">MASTER RECORDS</div>
                <h2>
                  Players Directory <span>{filteredPlayers.length}</span>
                </h2>
              </div>

              {isAdmin ? (
                <button className="primary-btn" onClick={openAdd}>
                  <Plus size={18}/> Add player
                </button>
              ) : (
                <span className="subtle-note">View-only mode (Admin required to add/edit)</span>
              )}
            </section>

            <section className="table-card">

              {/* TOOLBAR FILTERS */}
              <div className="table-toolbar">
                <div className="search">
                  <Search size={17}/>
                  <input
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Search by player name, role, or phone..."
                  />
                </div>

                <div className="toolbar-filters">
                  {/* ROLE FILTER */}
                  <select
                    className="filter-select"
                    value={roleFilter}
                    onChange={e => setRoleFilter(e.target.value)}
                  >
                    <option value="All">All Roles</option>
                    {roles.map(r => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>

                  {/* STATUS FILTER */}
                  <select
                    className="filter-select"
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active Only</option>
                    <option value="inactive">Inactive Only</option>
                  </select>

                  <button className="subtle-btn" onClick={loadPlayers}>
                    <RefreshCw size={14}/> Refresh
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="empty">
                  <div className="loader"></div>
                  <b>Loading player database...</b>
                </div>
              ) : filteredPlayers.length === 0 ? (

                <div className="empty">
                  <div className="empty-icon">
                    <Users size={24}/>
                  </div>

                  <b>
                    {players.length
                      ? 'No matching players'
                      : 'No players registered yet'}
                  </b>

                  <p>
                    {players.length
                      ? 'Try another search or reset your role/status filters.'
                      : 'Add your first player to start building your permanent database.'}
                  </p>

                  {!players.length && isAdmin && (
                    <button className="primary-btn" onClick={openAdd}>
                      <Plus size={17}/> Register first player
                    </button>
                  )}
                </div>

              ) : (

                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>PLAYER</th>
                        <th>PHONE</th>
                        <th>PLAYING ROLE</th>
                        <th>BASE PRICE</th>
                        <th>STATUS</th>
                        <th style={{ textAlign: 'right' }}>ACTIONS</th>
                      </tr>
                    </thead>

                    <tbody>
                      {filteredPlayers.map((p, i) => (
                        <tr key={p._id}>
                          <td>
                            <div className="player-cell">
                              <div className="avatar">
                                {p.name.slice(0, 1).toUpperCase()}
                              </div>

                              <div>
                                <b>{p.name}</b>
                                <span>
                                  PLAYER-{String(i + 1).padStart(3, '0')}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td>
                            <span style={{ color: p.phone ? '#cbd5e1' : '#64748b' }}>
                              {p.phone || '—'}
                            </span>
                          </td>

                          <td>
                            <span className="role-tag">{p.role}</span>
                          </td>

                          <td className="price">
                            ₹{Number(p.basePrice).toLocaleString('en-IN')}
                          </td>

                          <td>
                            {p.isActive ? (
                              <span className="active-tag">
                                <i/> Active
                              </span>
                            ) : (
                              <span className="inactive-tag">
                                <i/> Inactive
                              </span>
                            )}
                          </td>

                          <td>
                            <div className="row-actions-cell">
                              {/* Edit Player Button */}
                              <button
                                className="table-action-btn edit-btn"
                                title={isAdmin ? "Edit player details" : "Admin role required to edit"}
                                onClick={() => openEdit(p)}
                                disabled={!isAdmin}
                              >
                                <Edit3 size={15}/>
                              </button>

                              {/* Deactivate / Reactivate Toggle */}
                              <button
                                className="table-action-btn toggle-btn"
                                title={isAdmin ? (p.isActive ? "Deactivate player" : "Reactivate player") : "Admin role required"}
                                onClick={() => togglePlayerStatus(p)}
                                disabled={!isAdmin}
                              >
                                <Power size={15}/>
                              </button>

                              {/* Delete Player */}
                              <button
                                className="table-action-btn delete-btn"
                                title={isAdmin ? "Delete player permanently" : "Admin role required to delete"}
                                onClick={() => deletePlayer(p)}
                                disabled={!isAdmin}
                              >
                                <Trash2 size={15}/>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

            </section>

            <footer>
              <span>CRICKAUCTION © 2026</span>
              <span>Built for your cricket circle <b>♥</b></span>
            </footer>
          </>
        )}

        {/* 2. AUCTIONS TAB */}
        {activePage === 'auctions' && (
          <>
            {auctionView === 'list' && (
              <>
                <header className="topbar">
                  <div>
                    <div className="eyebrow">CRICKAUCTION / LEAGUE WORKSPACE</div>
                    <h1>Auctions & Room Lobbies</h1>
                  </div>

                  <div className="top-actions">
                    {/* ROOM CODE DIRECT JOIN */}
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <input
                        value={roomCodeInput}
                        onChange={e => setRoomCodeInput(e.target.value.toUpperCase())}
                        placeholder="Room Code (e.g. 6D8A2F)"
                        maxLength={8}
                        style={{
                          height: '34px',
                          background: '#132030',
                          border: '1px solid #283e56',
                          borderRadius: '7px',
                          padding: '0 10px',
                          color: '#fff',
                          fontFamily: 'Space Grotesk, monospace',
                          fontSize: '11px',
                          width: '160px'
                        }}
                      />
                      <button
                        className="subtle-btn"
                        onClick={() => handleJoinByRoomCode(roomCodeInput)}
                        disabled={joiningRoom || !roomCodeInput.trim()}
                        title="Join auction by room code"
                      >
                        {joiningRoom ? 'Joining...' : 'Join Room'}
                      </button>
                    </div>

                    {isAdmin && (
                      <button className="primary-btn" onClick={() => setAuctionView('create')}>
                        <Plus size={17} /> Create Auction
                      </button>
                    )}

                    <button
                      className="icon-btn"
                      onClick={loadAuctions}
                      title="Refresh auctions"
                    >
                      <RefreshCw size={17}/>
                    </button>
                  </div>
                </header>

                <div className="section-head" style={{ marginTop: '2rem' }}>
                  <div>
                    <div className="eyebrow">ACTIVE & UPCOMING LEAGUES</div>
                    <h2>Created Auctions ({auctions.length})</h2>
                  </div>
                </div>

                {loadingAuctions ? (
                  <div className="empty">
                    <div className="loader"></div>
                    <b>Loading auctions...</b>
                  </div>
                ) : auctions.length === 0 ? (
                  <div className="empty">
                    <div className="empty-icon"><Activity size={24} /></div>
                    <b>No auctions created yet</b>
                    <p>Create your first auction to assign captains, set squad limits, and start bidding.</p>
                    {isAdmin && (
                      <button className="primary-btn" onClick={() => setAuctionView('create')}>
                        <Plus size={17} /> Create First Auction
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="auctions-grid">
                    {auctions.map(auc => (
                      <div className="auction-overview-card" key={auc._id}>
                        <div className="auction-card-head">
                          <div>
                            <h3>{auc.name}</h3>
                            <div style={{ marginTop: '6px' }}>
                              <span className="room-code-tag">CODE: {auc.roomCode}</span>
                            </div>
                          </div>

                          <span className={`status-pill status-${auc.status || 'setup'}`}>
                            <span className="dot" /> {auc.status?.toUpperCase() || 'SETUP'}
                          </span>
                        </div>

                        <div className="auction-card-body">
                          <div>Teams: <b>{auc.teamCount || (auc.teams || []).length}</b></div>
                          <div>Round: <b>#{auc.roundNumber || 0}</b></div>
                          <div>Players: <b>{(auc.players || []).length}</b></div>
                        </div>

                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            className="subtle-btn"
                            style={{ flex: 1, justifyContent: 'center' }}
                            onClick={() => openAuctionLobby(auc._id)}
                          >
                            Lobby
                          </button>

                          {auc.status === 'completed' ? (
                            <button
                              className="primary-btn"
                              style={{ flex: 1.5, justifyContent: 'center' }}
                              onClick={() => openAuctionResults(auc._id)}
                            >
                              <Trophy size={14} /> Results
                            </button>
                          ) : (
                            <button
                              className="primary-btn"
                              style={{ flex: 1.5, justifyContent: 'center' }}
                              onClick={() => openLiveAuction(auc._id)}
                            >
                              <Gavel size={14} /> Live Stage
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {auctionView === 'create' && (
              <CreateAuction
                user={user}
                onAuctionCreated={handleAuctionCreated}
                onCancel={() => setAuctionView('list')}
              />
            )}

            {auctionView === 'lobby' && (
              <AuctionLobby
                auction={currentAuction}
                user={user}
                onBack={() => { setAuctionView('list'); loadAuctions(); }}
                onEnterLiveRoom={() => setAuctionView('live')}
                onViewResults={() => setAuctionView('results')}
              />
            )}

            {auctionView === 'live' && (
              <LiveAuctionRoom
                auction={currentAuction}
                user={user}
                onBack={() => { setAuctionView('lobby'); openAuctionLobby(currentAuction._id); }}
                onViewResults={() => setAuctionView('results')}
              />
            )}

            {auctionView === 'results' && (
              <AuctionResults
                auction={currentAuction}
                onBack={() => { setAuctionView('list'); loadAuctions(); }}
              />
            )}
          </>
        )}

      </main>

      {/* ADD PLAYER MODAL */}
      {showAddForm && (
        <div
          className="modal-backdrop"
          onMouseDown={e =>
            e.target === e.currentTarget && setShowAddForm(false)
          }
        >
          <div className="modal">

            <div className="modal-head">
              <div>
                <div className="eyebrow">PLAYER REGISTRATION</div>
                <h2>Add a player</h2>
              </div>

              <button
                className="icon-btn"
                onClick={() => setShowAddForm(false)}
              >
                <X size={18}/>
              </button>
            </div>

            <p className="modal-copy">
              Player details are saved permanently in your MongoDB database.
            </p>

            <form onSubmit={savePlayer}>

              <label>
                Player name
                <input
                  required
                  maxLength="60"
                  value={form.name}
                  onChange={e =>
                    setForm({ ...form, name: e.target.value })
                  }
                  placeholder="Enter full name"
                />
              </label>

              <label>
                Playing role
                <select
                  value={form.role}
                  onChange={e =>
                    setForm({ ...form, role: e.target.value })
                  }
                >
                  {roles.map(r => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>

              <div className="form-grid">

                <label>
                  Base price (₹)
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={form.basePrice}
                    onChange={e =>
                      setForm({ ...form, basePrice: e.target.value })
                    }
                  />
                </label>

                <label>
                  Phone (optional)
                  <input
                    value={form.phone}
                    onChange={e =>
                      setForm({ ...form, phone: e.target.value })
                    }
                    placeholder="Contact number"
                  />
                </label>

              </div>

              <div className="modal-foot">
                <button
                  type="button"
                  className="subtle-btn"
                  onClick={() => setShowAddForm(false)}
                >
                  Cancel
                </button>

                <button type="submit" className="primary-btn">
                  <Plus size={17}/> Save player
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* EDIT PLAYER MODAL */}
      {editingPlayer && (
        <div
          className="modal-backdrop"
          onMouseDown={e =>
            e.target === e.currentTarget && setEditingPlayer(null)
          }
        >
          <div className="modal">

            <div className="modal-head">
              <div>
                <div className="eyebrow">PLAYER DIRECTORY</div>
                <h2>Edit Player Details</h2>
              </div>

              <button
                className="icon-btn"
                onClick={() => setEditingPlayer(null)}
              >
                <X size={18}/>
              </button>
            </div>

            <p className="modal-copy">
              Update player information. Changes apply immediately to all future auction pools.
            </p>

            <form onSubmit={updatePlayer}>

              <label>
                Player name
                <input
                  required
                  maxLength="60"
                  value={editingPlayer.name}
                  onChange={e =>
                    setEditingPlayer({ ...editingPlayer, name: e.target.value })
                  }
                  placeholder="Enter full name"
                />
              </label>

              <label>
                Playing role
                <select
                  value={editingPlayer.role}
                  onChange={e =>
                    setEditingPlayer({ ...editingPlayer, role: e.target.value })
                  }
                >
                  {roles.map(r => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>

              <div className="form-grid">

                <label>
                  Base price (₹)
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={editingPlayer.basePrice}
                    onChange={e =>
                      setEditingPlayer({ ...editingPlayer, basePrice: e.target.value })
                    }
                  />
                </label>

                <label>
                  Phone (optional)
                  <input
                    value={editingPlayer.phone}
                    onChange={e =>
                      setEditingPlayer({ ...editingPlayer, phone: e.target.value })
                    }
                    placeholder="Contact number"
                  />
                </label>

              </div>

              <label style={{ flexDirection: 'row', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={editingPlayer.isActive}
                  onChange={e =>
                    setEditingPlayer({ ...editingPlayer, isActive: e.target.checked })
                  }
                  style={{ width: '18px', height: '18px' }}
                />
                <span>Active player (eligible for auction selection)</span>
              </label>

              <div className="modal-foot">
                <button
                  type="button"
                  className="subtle-btn"
                  onClick={() => setEditingPlayer(null)}
                >
                  Cancel
                </button>

                <button type="submit" className="primary-btn">
                  <ShieldCheck size={17}/> Save changes
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
}

export default App;
