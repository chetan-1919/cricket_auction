import { useEffect, useMemo, useState } from 'react';
import { Shield, Users, Layers, AlertCircle, ArrowLeft } from 'lucide-react';
import { auth } from '../firebase';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export default function CreateAuction({ user, onAuctionCreated, onCancel }) {
  const [auctionName, setAuctionName] = useState('');
  const [players, setPlayers] = useState([]);
  const [users, setUsers] = useState([]);
  const [selectedPlayers, setSelectedPlayers] = useState([]);

  const [teams, setTeams] = useState([
    { name: 'Team Alpha', captain: '' },
    { name: 'Team Beta', captain: '' }
  ]);

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      setError('');

      try {
        const currentUser = auth.currentUser;

        if (!currentUser) {
          throw new Error('Please log in first.');
        }

        const token = await currentUser.getIdToken();
        const headers = { Authorization: `Bearer ${token}` };

        // Ensure user is registered in MongoDB
        const profileResponse = await fetch(`${API}/api/users/me`, { headers });
        if (!profileResponse.ok) {
          const data = await profileResponse.json();
          throw new Error(data.error || 'Could not verify your account.');
        }

        const isUserAdmin = user?.role === 'admin';
        const [playersResponse, usersResponse] = await Promise.all([
          fetch(`${API}/api/players?status=active`),
          isUserAdmin
            ? fetch(`${API}/api/users`, { headers })
            : Promise.resolve({ ok: true, json: async () => [] })
        ]);

        const playersData = await playersResponse.json();
        const usersData = await usersResponse.json();

        if (!playersResponse.ok) {
          throw new Error(playersData.error || 'Could not load players.');
        }

        if (!usersResponse.ok && isUserAdmin) {
          throw new Error(usersData.error || 'Could not load registered users.');
        }

        setPlayers(Array.isArray(playersData) ? playersData : []);
        setUsers(Array.isArray(usersData) ? usersData : []);

      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [user]);

  // Determine which captains are selected
  const selectedCaptainUids = useMemo(() => {
    return teams.map(t => t.captain).filter(Boolean);
  }, [teams]);

  // Determine captain names to prevent them from being in auction player pool
  const captainNamesSet = useMemo(() => {
    const names = users
      .filter(u => selectedCaptainUids.includes(u.firebaseUid))
      .map(u => (u.name || '').trim().toLowerCase())
      .filter(Boolean);
    return new Set(names);
  }, [users, selectedCaptainUids]);

  // Automatically unselect any player whose name conflicts with an assigned captain
  useEffect(() => {
    if (captainNamesSet.size > 0 && selectedPlayers.length > 0) {
      const conflictingIds = players
        .filter(p => captainNamesSet.has((p.name || '').trim().toLowerCase()))
        .map(p => p._id);

      if (conflictingIds.some(id => selectedPlayers.includes(id))) {
        setSelectedPlayers(current =>
          current.filter(id => !conflictingIds.includes(id))
        );
      }
    }
  }, [captainNamesSet, players, selectedPlayers]);

  const togglePlayer = (id) => {
    setSelectedPlayers(current =>
      current.includes(id)
        ? current.filter(playerId => playerId !== id)
        : [...current, id]
    );
  };

  const selectAllPlayers = () => {
    const eligible = players
      .filter(p => !captainNamesSet.has((p.name || '').trim().toLowerCase()))
      .map(p => p._id);
    setSelectedPlayers(eligible);
  };

  const clearSelectedPlayers = () => {
    setSelectedPlayers([]);
  };

  const updateTeam = (index, field, value) => {
    setTeams(current =>
      current.map((team, i) =>
        i === index ? { ...team, [field]: value } : team
      )
    );
  };

  const addTeam = () => {
    setTeams(current => [
      ...current,
      {
        name: `Team ${String.fromCharCode(65 + current.length)}`,
        captain: ''
      }
    ]);
  };

  const removeTeam = (index) => {
    if (teams.length <= 2) {
      return setError('An auction must have at least two teams.');
    }
    setTeams(current => current.filter((_, i) => i !== index));
  };

  // Squad plan calculations
  const teamCount = teams.length;
  const playerCount = selectedPlayers.length;
  const hasEnoughPlayers = playerCount >= teamCount;
  const squadLimit = teamCount > 0 ? Math.floor(playerCount / teamCount) : 0;
  const sharedCount = teamCount > 0 ? playerCount % teamCount : 0;

  const createAuction = async () => {
    setError('');

    if (!auctionName.trim()) {
      return setError('Enter an auction name.');
    }

    if (teams.length < 2) {
      return setError('At least two teams are required.');
    }

    if (teams.some(team => !team.name.trim() || !team.captain)) {
      return setError('Every team must have a valid name and an assigned captain.');
    }

    if (new Set(teams.map(team => team.captain)).size !== teams.length) {
      return setError('Each team must have a unique captain. You cannot assign the same captain to multiple teams.');
    }

    if (playerCount === 0) {
      return setError('Select players for the auction.');
    }

    if (!hasEnoughPlayers) {
      return setError(`Select at least ${teamCount} players so each team receives at least one auction slot.`);
    }

    try {
      setCreating(true);

      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('Please log in again.');
      }

      const token = await currentUser.getIdToken();
      const response = await fetch(`${API}/api/auctions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: auctionName.trim(),
          teamCount: teams.length,
          playerIds: selectedPlayers,
          teams: teams.map(team => ({
            name: team.name.trim(),
            captainUid: team.captain
          }))
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Auction creation failed.');
      }

      if (onAuctionCreated) {
        onAuctionCreated(data.auction);
      }

    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="auction-creator">

      {onCancel && (
        <button className="subtle-btn" onClick={onCancel} style={{ marginBottom: '1rem' }}>
          <ArrowLeft size={16} /> Back to Auctions
        </button>
      )}

      <div className="section-head" style={{ marginBottom: '0.5rem' }}>
        <div>
          <div className="eyebrow">LEAGUE ADMIN WORKSPACE</div>
          <h1>Create Auction</h1>
        </div>
      </div>
      <p style={{ color: '#94a3b8', marginBottom: '1.5rem' }}>
        Configure teams, assign captains, and select players for your cricket auction.
      </p>

      {user?.role && user.role !== 'admin' && (
        <div className="auction-error" style={{ marginBottom: '1.25rem' }}>
          Notice: You are signed in as <strong>{user.role}</strong>. Creating an auction requires an administrator account.
        </div>
      )}

      {/* AUCTION NAME */}
      <div style={{ marginBottom: '2rem' }}>
        <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#94a3b8', marginBottom: '0.5rem' }}>
          AUCTION TITLE
        </label>
        <input
          value={auctionName}
          onChange={e => setAuctionName(e.target.value)}
          placeholder="Example: Sunday Premier League 2026"
          style={{ width: '100%', maxWidth: '600px' }}
        />
      </div>

      {/* SQUAD CALCULATION BANNER */}
      <div className="squad-plan-card" style={{
        background: hasEnoughPlayers ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)',
        border: `1px solid ${hasEnoughPlayers ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
        borderRadius: '10px',
        padding: '1rem 1.25rem',
        marginBottom: '2rem',
        display: 'flex',
        alignItems: 'center',
        gap: '1rem'
      }}>
        {hasEnoughPlayers ? (
          <Shield size={24} color="#10b981" />
        ) : (
          <AlertCircle size={24} color="#ef4444" />
        )}
        <div>
          <b style={{ color: hasEnoughPlayers ? '#10b981' : '#ef4444', display: 'block', fontSize: '0.95rem' }}>
            {hasEnoughPlayers
              ? `Squad Plan: ${squadLimit} slots per team • ${sharedCount} shared remainder player${sharedCount === 1 ? '' : 's'}`
              : `Insufficient Players: Select at least ${teamCount} players (${teamCount - playerCount} more required)`}
          </b>
          <span style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
            Initial purse: ₹5,000 / team • Minimum increment: ₹20 • Remainder players enter shared-player pool.
          </span>
        </div>
      </div>

      {/* TEAMS SETUP */}
      <div className="section-head" style={{ marginBottom: '1rem' }}>
        <div>
          <div className="eyebrow">TEAMS & CAPTAINS</div>
          <h2>Teams ({teams.length})</h2>
        </div>

        <button type="button" className="subtle-btn" onClick={addTeam}>
          + Add Team
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '2.5rem' }}>
        {teams.map((team, index) => (
          <div
            className="team-form"
            key={index}
            style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}
          >
            <input
              value={team.name}
              onChange={e => updateTeam(index, 'name', e.target.value)}
              placeholder="Team name"
              style={{ flex: 1 }}
            />

            <select
              value={team.captain}
              onChange={e => updateTeam(index, 'captain', e.target.value)}
              style={{ flex: 1.5 }}
            >
              <option value="">Select captain from registered users</option>
              {users.map(u => {
                const alreadySelected = teams.some(
                  (otherTeam, otherIndex) =>
                    otherIndex !== index &&
                    otherTeam.captain === u.firebaseUid
                );

                return (
                  <option
                    key={u.firebaseUid}
                    value={u.firebaseUid}
                    disabled={alreadySelected}
                  >
                    {u.name || u.email} ({u.role})
                    {alreadySelected ? ' — Already assigned' : ''}
                  </option>
                );
              })}
            </select>

            {teams.length > 2 && (
              <button
                type="button"
                className="subtle-btn"
                onClick={() => removeTeam(index)}
                title="Remove team"
                style={{ padding: '0.5rem 0.75rem', color: '#ef4444' }}
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>

      {/* PLAYER SELECTION */}
      <div className="section-head" style={{ marginBottom: '0.75rem' }}>
        <div>
          <div className="eyebrow">PLAYER POOL SELECTION</div>
          <h2>Select Players ({selectedPlayers.length} selected)</h2>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="button" className="subtle-btn" onClick={selectAllPlayers}>
            Select All
          </button>
          <button type="button" className="subtle-btn" onClick={clearSelectedPlayers}>
            Clear
          </button>
        </div>
      </div>

      {loading ? (
        <p>Loading active players and users...</p>
      ) : players.length === 0 ? (
        <p>No active registered players found. Add players first in the Players tab.</p>
      ) : (
        <div className="auction-player-list" style={{ maxHeight: '350px', overflowY: 'auto' }}>
          {players.map(player => {
            const id = player._id || player.id;
            const isAssignedCaptain = captainNamesSet.has((player.name || '').trim().toLowerCase());

            return (
              <label
                key={id}
                className="auction-player"
                style={{
                  opacity: isAssignedCaptain ? 0.5 : 1,
                  background: isAssignedCaptain ? 'rgba(239, 68, 68, 0.05)' : undefined
                }}
              >
                <input
                  type="checkbox"
                  checked={selectedPlayers.includes(id)}
                  onChange={() => togglePlayer(id)}
                  disabled={isAssignedCaptain}
                />

                <span>
                  <b>{player.name}</b> — {player.role || 'Player'} — ₹{player.basePrice ?? 50}
                  {isAssignedCaptain && (
                    <span style={{ color: '#ef4444', marginLeft: '0.5rem', fontSize: '0.8rem', fontWeight: 600 }}>
                      [Captain — Excluded from pool]
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      )}

      {error && (
        <div className="auction-error" style={{ marginTop: '1.5rem' }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', gap: '1rem', marginTop: '2rem', alignItems: 'center' }}>
        <button
          type="button"
          className="primary-btn"
          onClick={createAuction}
          disabled={loading || creating || !hasEnoughPlayers || (user?.role && user.role !== 'admin')}
        >
          {creating ? 'Creating Auction...' : 'Create Auction & Enter Lobby'}
        </button>

        {onCancel && (
          <button type="button" className="subtle-btn" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>

    </div>
  );
}
