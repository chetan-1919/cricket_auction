import React, { useMemo } from 'react';
import {
  Trophy, Award, ArrowLeft, Shield, Users,
  Coins, Layers, TrendingUp, CheckCircle, AlertCircle
} from 'lucide-react';

export default function AuctionResults({ auction, onBack }) {
  if (!auction) {
    return (
      <div className="empty">
        <b>No auction results found.</b>
        <button className="primary-btn" onClick={onBack}>
          <ArrowLeft size={16} /> Back to Dashboard
        </button>
      </div>
    );
  }

  const teams = auction.teams || [];
  const players = auction.players || [];
  const initialPurse = auction.initialPurse || 5000;

  // Categorize players
  const soldPlayers = useMemo(() => {
    return players
      .filter(p => p.status === 'sold')
      .map(p => {
        const team = teams.find(t => t._id?.toString() === p.soldToTeamId?.toString());
        return {
          ...p,
          teamName: team?.name || 'Unknown Team',
          playerDoc: p.playerId || {}
        };
      })
      .sort((a, b) => (b.soldPrice || 0) - (a.soldPrice || 0));
  }, [players, teams]);

  const unsoldPlayers = useMemo(() => {
    return players.filter(p => p.status === 'unsold');
  }, [players]);

  const sharedPlayers = useMemo(() => {
    return players.filter(p => p.status === 'shared');
  }, [players]);

  const totalSpent = useMemo(() => {
    return teams.reduce((acc, t) => acc + (initialPurse - (t.purse ?? initialPurse)), 0);
  }, [teams, initialPurse]);

  return (
    <div className="auction-results-page">

      {/* TOPBAR */}
      <div className="lobby-topbar">
        <button className="subtle-btn" onClick={onBack}>
          <ArrowLeft size={16} /> Back to Auctions
        </button>

        <div className="status-pill status-completed">
          <Trophy size={14} color="#f59e0b" /> AUCTION COMPLETED
        </div>
      </div>

      {/* HERO BANNER */}
      <div className="results-hero">
        <div className="trophy-badge">🏆</div>
        <div>
          <div className="eyebrow">FINAL TOURNAMENT RESULTS & SQUADS</div>
          <h1>{auction.name}</h1>
          <p>
            The auction has concluded. All squad limits, purse expenditures, and
            player assignments are finalized below.
          </p>
        </div>
      </div>

      {/* SUMMARY STATS */}
      <div className="stats" style={{ margin: '1.5rem 0 2rem' }}>
        <div className="stat-card">
          <div className="stat-icon"><Coins size={18} color="#b8ed7c" /></div>
          <div>
            <span>Total League Spend</span>
            <strong>₹{totalSpent.toLocaleString('en-IN')}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon"><CheckCircle size={18} color="#10b981" /></div>
          <div>
            <span>Players Sold</span>
            <strong>{soldPlayers.length}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon"><AlertCircle size={18} color="#f59e0b" /></div>
          <div>
            <span>Unsold Players</span>
            <strong>{unsoldPlayers.length}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon"><Layers size={18} color="#38bdf8" /></div>
          <div>
            <span>Shared Player Pool</span>
            <strong>{sharedPlayers.length}</strong>
          </div>
        </div>
      </div>

      {/* TOP BUYS LEADERBOARD */}
      {soldPlayers.length > 0 && (
        <div className="table-card" style={{ marginBottom: '2.5rem' }}>
          <div className="table-toolbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <TrendingUp size={18} color="#b8ed7c" />
              <b>Top Buys & Highest Bids Leaderboard</b>
            </div>
            <span className="subtle-note">Sorted by winning auction price</span>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>RANK</th>
                  <th>PLAYER</th>
                  <th>ROLE</th>
                  <th>PURCHASING TEAM</th>
                  <th>BASE PRICE</th>
                  <th>SOLD PRICE</th>
                </tr>
              </thead>
              <tbody>
                {soldPlayers.slice(0, 5).map((entry, index) => {
                  const p = entry.playerDoc;
                  return (
                    <tr key={entry._id || index}>
                      <td>
                        <span style={{
                          fontWeight: 700,
                          color: index === 0 ? '#f59e0b' : index === 1 ? '#94a3b8' : index === 2 ? '#b45309' : '#64748b'
                        }}>
                          #{index + 1}
                        </span>
                      </td>
                      <td>
                        <div className="player-cell">
                          <div className="avatar">{(p.name || 'P')[0]?.toUpperCase()}</div>
                          <div>
                            <b>{p.name || 'Player'}</b>
                            <span>{p.phone || '—'}</span>
                          </div>
                        </div>
                      </td>
                      <td><span className="role-tag">{p.role || 'Unspecified'}</span></td>
                      <td><strong style={{ color: '#edf2f8' }}>{entry.teamName}</strong></td>
                      <td>₹{Number(entry.basePrice || p.basePrice || 50).toLocaleString('en-IN')}</td>
                      <td className="price" style={{ fontSize: '14px', fontWeight: 700 }}>
                        ₹{Number(entry.soldPrice).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* FINAL SQUADS PER TEAM */}
      <div className="section-head">
        <div>
          <div className="eyebrow">FINAL TEAM SQUADS & PURSE USAGE</div>
          <h2>Team Rosters ({teams.length} Teams)</h2>
        </div>
      </div>

      <div className="teams-grid" style={{ marginBottom: '2.5rem' }}>
        {teams.map((team, idx) => {
          const acquiredPlayerEntries = players.filter(
            p => p.soldToTeamId?.toString() === team._id?.toString()
          );
          const moneySpent = initialPurse - (team.purse ?? initialPurse);

          return (
            <div className="team-card" key={team._id || idx} style={{ border: '1px solid #283e56' }}>
              <div className="team-card-header">
                <div className="team-badge">T{idx + 1}</div>
                <div>
                  <h3>{team.name}</h3>
                  <span className="captain-tag">Captain: {team.captainUid}</span>
                </div>
              </div>

              <div className="team-card-metrics">
                <div>
                  <span>Purse Left</span>
                  <b style={{ color: '#10b981' }}>₹{Number(team.purse ?? 0).toLocaleString('en-IN')}</b>
                </div>
                <div>
                  <span>Total Spent</span>
                  <b style={{ color: '#38bdf8' }}>₹{moneySpent.toLocaleString('en-IN')}</b>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700, letterSpacing: '0.8px', marginBottom: '8px' }}>
                  ACQUIRED SQUAD ({acquiredPlayerEntries.length} / {team.squadLimit})
                </div>

                {acquiredPlayerEntries.length === 0 ? (
                  <p style={{ fontSize: '11px', color: '#64748b', margin: 0 }}>No players acquired.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {acquiredPlayerEntries.map((entry, pIdx) => {
                      const p = entry.playerId || entry;
                      return (
                        <div
                          key={entry._id || pIdx}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            background: '#0a121c',
                            padding: '6px 10px',
                            borderRadius: '6px',
                            fontSize: '11px'
                          }}
                        >
                          <div>
                            <b style={{ color: '#e2e8f0' }}>{p.name || 'Player'}</b>
                            <span style={{ color: '#64748b', marginLeft: '6px' }}>({p.role || 'Unspecified'})</span>
                          </div>
                          <strong style={{ color: '#b8ed7c' }}>₹{Number(entry.soldPrice).toLocaleString('en-IN')}</strong>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* UNSOLD & SHARED PLAYERS */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '3rem' }}>
        {/* UNSOLD */}
        <div className="table-card">
          <div className="table-toolbar">
            <b>Unsold Players ({unsoldPlayers.length})</b>
            <span className="subtle-note">No bids received</span>
          </div>

          <div className="table-wrap">
            {unsoldPlayers.length === 0 ? (
              <div className="empty" style={{ minHeight: '120px' }}>
                <p>All queued players were sold!</p>
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>PLAYER</th>
                    <th>ROLE</th>
                    <th>BASE PRICE</th>
                  </tr>
                </thead>
                <tbody>
                  {unsoldPlayers.map((entry, i) => {
                    const p = entry.playerId || entry;
                    return (
                      <tr key={entry._id || i}>
                        <td><b>{p.name || 'Player'}</b></td>
                        <td><span className="role-tag">{p.role || 'Unspecified'}</span></td>
                        <td>₹{Number(entry.basePrice || p.basePrice || 50).toLocaleString('en-IN')}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* SHARED POOL */}
        <div className="table-card">
          <div className="table-toolbar">
            <b>Shared Player Pool ({sharedPlayers.length})</b>
            <span className="subtle-note">Outside team ownership</span>
          </div>

          <div className="table-wrap">
            {sharedPlayers.length === 0 ? (
              <div className="empty" style={{ minHeight: '120px' }}>
                <p>No remainder players in this auction.</p>
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>PLAYER</th>
                    <th>ROLE</th>
                    <th>BASE PRICE</th>
                  </tr>
                </thead>
                <tbody>
                  {sharedPlayers.map((entry, i) => {
                    const p = entry.playerId || entry;
                    return (
                      <tr key={entry._id || i}>
                        <td><b>{p.name || 'Player'}</b></td>
                        <td><span className="role-tag">{p.role || 'Unspecified'}</span></td>
                        <td>₹{Number(entry.basePrice || p.basePrice || 50).toLocaleString('en-IN')}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '2rem' }}>
        <button className="primary-btn" onClick={onBack}>
          <ArrowLeft size={16} /> Return to League Dashboard
        </button>
      </div>

    </div>
  );
}
