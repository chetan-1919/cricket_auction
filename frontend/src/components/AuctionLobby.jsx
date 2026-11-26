import React, { useState } from 'react';
import {
  ArrowLeft, Copy, Check, Users, Shield, Coins,
  Clock, Award, HelpCircle, Layers, Play, Gavel, Trophy
} from 'lucide-react';

export default function AuctionLobby({
  auction,
  onBack,
  onEnterLiveRoom,
  onViewResults,
  user
}) {
  const [copied, setCopied] = useState(false);

  if (!auction) {
    return (
      <div className="empty">
        <b>No auction selected.</b>
        <button className="primary-btn" onClick={onBack}>
          <ArrowLeft size={16} /> Back to Auctions
        </button>
      </div>
    );
  }

  const copyRoomCode = () => {
    if (auction.roomCode) {
      navigator.clipboard.writeText(auction.roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const teams = auction.teams || [];
  const players = auction.players || [];
  const sharedPlayers = players.filter(p => p.status === 'shared');
  const auctionPool = players.filter(p => p.status !== 'shared');
  const squadLimit = teams[0]?.squadLimit || Math.floor(players.length / (teams.length || 1));

  const isCompleted = auction.status === 'completed';

  return (
    <div className="auction-lobby">

      {/* TOP HEADER */}
      <div className="lobby-topbar">
        <button className="subtle-btn" onClick={onBack}>
          <ArrowLeft size={16} /> Back to Auctions
        </button>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <div className="lobby-room-badge">
            <span>ROOM CODE</span>
            <strong>{auction.roomCode}</strong>
            <button
              className="icon-btn-small"
              onClick={copyRoomCode}
              title="Copy room code"
            >
              {copied ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
            </button>
            {copied && <span className="copied-tooltip">Copied!</span>}
          </div>

          {isCompleted ? (
            <button className="primary-btn" onClick={onViewResults}>
              <Trophy size={16} /> View Final Results
            </button>
          ) : (
            <button className="primary-btn" onClick={onEnterLiveRoom}>
              <Gavel size={16} /> Enter Live Auction Stage
            </button>
          )}
        </div>
      </div>

      {/* HERO BANNER */}
      <div className="lobby-hero">
        <div>
          <div className="eyebrow">AUCTION LOBBY & SQUAD SETUP</div>
          <h1>{auction.name}</h1>
          <p>
            {isCompleted
              ? 'This auction is finalized and completed. Check team rosters and final results below.'
              : `Auction is configured and ready. Captains and spectators can join live using room code ${auction.roomCode}.`}
          </p>
        </div>

        <div className="status-pill status-setup">
          <span className="dot" /> {auction.status?.toUpperCase() || 'SETUP'}
        </div>
      </div>

      {/* STATS OVERVIEW */}
      <div className="stats" style={{ marginTop: '1.5rem', marginBottom: '2rem' }}>
        <div className="stat-card">
          <div className="stat-icon"><Shield size={18} /></div>
          <div>
            <span>Teams</span>
            <strong>{teams.length}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon"><Users size={18} /></div>
          <div>
            <span>Squad Slots / Team</span>
            <strong>{squadLimit}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon"><Layers size={18} /></div>
          <div>
            <span>Shared Players</span>
            <strong>{sharedPlayers.length}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon"><Coins size={18} /></div>
          <div>
            <span>Initial Purse</span>
            <strong>₹{Number(auction.initialPurse || 5000).toLocaleString('en-IN')}</strong>
          </div>
        </div>
      </div>

      {/* TEAMS SECTION */}
      <div className="section-head" style={{ marginTop: '1rem' }}>
        <div>
          <div className="eyebrow">PARTICIPATING TEAMS</div>
          <h2>Teams & Captains ({teams.length})</h2>
        </div>
      </div>

      <div className="teams-grid">
        {teams.map((team, idx) => (
          <div className="team-card" key={team._id || idx}>
            <div className="team-card-header">
              <div className="team-badge">T{idx + 1}</div>
              <div>
                <h3>{team.name}</h3>
                <span className="captain-tag">Captain: {team.captainUid}</span>
              </div>
            </div>

            <div className="team-card-metrics">
              <div>
                <span>Purse Available</span>
                <b>₹{Number(team.purse ?? auction.initialPurse ?? 5000).toLocaleString('en-IN')}</b>
              </div>
              <div>
                <span>Squad Capacity</span>
                <b>{(team.playerIds || []).length} / {team.squadLimit || squadLimit}</b>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* PLAYERS SECTION */}
      <div className="section-head" style={{ marginTop: '2.5rem' }}>
        <div>
          <div className="eyebrow">AUCTION ROSTER</div>
          <h2>Selected Player Pool ({players.length})</h2>
        </div>
      </div>

      {/* MAIN AUCTION POOL */}
      <div className="table-card" style={{ marginBottom: '1.5rem' }}>
        <div className="table-toolbar">
          <b>Main Auction Squad ({auctionPool.length} players)</b>
          <span className="subtle-note">Each team will acquire {squadLimit} players</span>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ORDER</th>
                <th>PLAYER</th>
                <th>PLAYING ROLE</th>
                <th>BASE PRICE</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {auctionPool.map((entry, i) => {
                const p = entry.playerId || entry;
                return (
                  <tr key={entry._id || i}>
                    <td style={{ color: '#94a3b8', fontWeight: 600 }}>#{i + 1}</td>
                    <td>
                      <div className="player-cell">
                        <div className="avatar">{(p.name || 'P')[0]?.toUpperCase()}</div>
                        <div>
                          <b>{p.name || 'Unknown Player'}</b>
                          <span>{p.phone || 'No phone'}</span>
                        </div>
                      </div>
                    </td>
                    <td><span className="role-tag">{p.role || 'Unspecified'}</span></td>
                    <td className="price">₹{Number(entry.basePrice || p.basePrice || 50).toLocaleString('en-IN')}</td>
                    <td><span className="status-badge-queued">Queued</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* SHARED PLAYERS POOL */}
      {sharedPlayers.length > 0 && (
        <div className="table-card">
          <div className="table-toolbar" style={{ borderLeft: '3px solid #38bdf8' }}>
            <div>
              <b>Shared Remainder Pool ({sharedPlayers.length} player{sharedPlayers.length > 1 ? 's' : ''})</b>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>
                Designated outside team ownership per equal squad sizing rules.
              </p>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>PLAYER</th>
                  <th>PLAYING ROLE</th>
                  <th>BASE PRICE</th>
                  <th>DESIGNATION</th>
                </tr>
              </thead>
              <tbody>
                {sharedPlayers.map((entry, i) => {
                  const p = entry.playerId || entry;
                  return (
                    <tr key={entry._id || i}>
                      <td>
                        <div className="player-cell">
                          <div className="avatar" style={{ background: 'rgba(56, 189, 248, 0.2)', color: '#38bdf8' }}>
                            {(p.name || 'P')[0]?.toUpperCase()}
                          </div>
                          <div>
                            <b>{p.name || 'Unknown Player'}</b>
                            <span>{p.phone || 'No phone'}</span>
                          </div>
                        </div>
                      </td>
                      <td><span className="role-tag">{p.role || 'Unspecified'}</span></td>
                      <td className="price">₹{Number(entry.basePrice || p.basePrice || 50).toLocaleString('en-IN')}</td>
                      <td><span className="status-badge-shared">Shared Player</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* FOOTER ACTIONS */}
      <div style={{ marginTop: '2.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button className="subtle-btn" onClick={onBack}>
          <ArrowLeft size={16} /> Back to Auctions
        </button>

        {isCompleted ? (
          <button className="primary-btn" onClick={onViewResults}>
            <Trophy size={16} /> View Final Results & Summary
          </button>
        ) : (
          <button className="primary-btn" onClick={onEnterLiveRoom}>
            <Gavel size={16} /> Enter Live Auction Stage
          </button>
        )}
      </div>
    </div>
  );
}
