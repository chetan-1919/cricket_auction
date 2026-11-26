import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Gavel, ArrowLeft, Shield, Users, Coins, Clock,
  Check, Play, Pause, Square, AlertCircle, ChevronRight,
  TrendingUp, RefreshCw, Trophy, Volume2, UserCheck, Eye, Copy, RotateCcw,
  Search
} from 'lucide-react';
import { getSocket, connectSocket } from '../services/socket';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export default function LiveAuctionRoom({
  auction: initialAuction,
  user,
  onBack,
  onViewResults
}) {
  const [auction, setAuction] = useState(initialAuction);
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [copied, setCopied] = useState(false);

  // Custom bid input
  const [customBidAmount, setCustomBidAmount] = useState('');
  const [submittingBid, setSubmittingBid] = useState(false);

  // Active view tab: 'stage' | 'roster' | 'teams'
  const [activeTab, setActiveTab] = useState('stage');

  // Registered players roster search & filters for captains
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterRoleFilter, setRosterRoleFilter] = useState('All');
  const [rosterStatusFilter, setRosterStatusFilter] = useState('all');

  // Bid ticker history
  const [liveBids, setLiveBids] = useState(auction?.bidHistory || []);

  const auctionId = auction?._id;
  const roomCode = auction?.roomCode;

  // Refresh entire auction state from server
  const fetchAuctionState = useCallback(async () => {
    if (!auctionId) return;
    try {
      const response = await fetch(`${API}/api/auctions/${auctionId}`);
      const data = await response.json();
      if (response.ok) {
        setAuction(data);
        if (data.bidHistory) {
          setLiveBids(data.bidHistory);
        }
      }
    } catch (err) {
      console.warn('Failed to refetch auction state:', err);
    }
  }, [auctionId]);

  // Determine user role in this specific auction
  const isAdmin = user?.role === 'admin' || auction?.createdBy === (user?.firebaseUid || user?.uid);

  const myTeam = useMemo(() => {
    if (!auction?.teams || !user) return null;
    const uid = user.firebaseUid || user.uid;
    return auction.teams.find(t => t.captainUid === uid) || null;
  }, [auction, user]);

  const isCaptain = Boolean(myTeam);
  const isSpectator = !isAdmin && !isCaptain;

  // Current active player on stage
  const activeEntry = useMemo(() => {
    if (!auction?.players || !auction?.currentPlayerEntryId) return null;
    return auction.players.find(p => p._id?.toString() === auction.currentPlayerEntryId?.toString()) || null;
  }, [auction]);

  const activePlayer = useMemo(() => {
    if (!activeEntry) return null;
    return activeEntry.playerId || activeEntry;
  }, [activeEntry]);

  // Current highest bidding team
  const highestBidTeam = useMemo(() => {
    if (!auction?.highestBidTeamId || !auction?.teams) return null;
    return auction.teams.find(t => t._id?.toString() === auction.highestBidTeamId?.toString()) || null;
  }, [auction]);

  // Captain calculation: Maximum allowable bid
  const captainMaxBid = useMemo(() => {
    if (!myTeam || !activeEntry) return 0;
    const remainingSlots = myTeam.squadLimit - (myTeam.playerIds?.length || 0);
    if (remainingSlots < 1) return 0;
    const basePrice = activeEntry.basePrice || auction.defaultBasePrice || 50;
    return myTeam.purse - ((remainingSlots - 1) * basePrice);
  }, [myTeam, activeEntry, auction]);

  // Minimum next allowed bid
  const minNextBid = useMemo(() => {
    if (!activeEntry) return 0;
    const inc = auction?.minBidIncrement || 20;
    const base = activeEntry.basePrice || auction?.defaultBasePrice || 50;
    return auction.currentBid == null ? base : auction.currentBid + inc;
  }, [activeEntry, auction]);

  const isMyTeamHighest = Boolean(
    myTeam && auction?.highestBidTeamId && auction.highestBidTeamId?.toString() === myTeam._id?.toString()
  );

  // Queued in current round vs unsold pool
  const queuedCount = useMemo(() => {
    return (auction?.players || []).filter(
      p => p.status === 'queued' && p.roundNumber === auction?.roundNumber
    ).length;
  }, [auction]);

  const unsoldCount = useMemo(() => {
    return (auction?.players || []).filter(p => p.status === 'unsold').length;
  }, [auction]);

  // All registered players in this auction (searchable & filterable for captains)
  const allRegisteredPlayers = useMemo(() => {
    const list = auction?.players || [];
    const q = rosterSearch.trim().toLowerCase();

    return list.filter(entry => {
      const p = entry.playerId || entry;
      const matchesQuery =
        !q ||
        (p.name || '').toLowerCase().includes(q) ||
        (p.role || '').toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q);

      const matchesRole = rosterRoleFilter === 'All' || p.role === rosterRoleFilter;
      const matchesStatus = rosterStatusFilter === 'all' || entry.status === rosterStatusFilter;

      return matchesQuery && matchesRole && matchesStatus;
    });
  }, [auction, rosterSearch, rosterRoleFilter, rosterStatusFilter]);

  // Next upcoming players in queue for current round
  const upcomingQueuedPlayers = useMemo(() => {
    return (auction?.players || [])
      .filter(p => p.status === 'queued')
      .slice(0, 5);
  }, [auction]);

  // Setup Socket.IO connection and real-time listeners
  useEffect(() => {
    if (!auctionId) return;

    const socket = connectSocket();

    // Join room
    socket.emit('auction:join', auctionId);

    // Event listeners
    const handleBidUpdated = (payload) => {
      setAuction(prev => ({
        ...prev,
        currentBid: payload.currentBid,
        highestBidTeamId: payload.highestBidTeamId
      }));

      setLiveBids(prev => [
        {
          _id: Math.random().toString(),
          teamId: payload.highestBidTeamId,
          teamName: payload.teamName,
          captainUid: payload.captainUid,
          amount: payload.currentBid,
          createdAt: new Date().toISOString()
        },
        ...prev
      ]);
    };

    const handlePlayerSold = (payload) => {
      setActionNotice(`Sold! Player acquired for ₹${Number(payload.soldPrice).toLocaleString('en-IN')}`);
      fetchAuctionState();
    };

    const handlePlayerUnsold = () => {
      setActionNotice('Player marked unsold.');
      fetchAuctionState();
    };

    const handleRoundStarted = (payload) => {
      setActionNotice(`Round ${payload.roundNumber} started!`);
      fetchAuctionState();
    };

    const handleNextPlayer = () => {
      setActionNotice('Next player is on the auction stage.');
      fetchAuctionState();
    };

    const handlePaused = () => {
      setAuction(prev => ({ ...prev, status: 'paused' }));
    };

    const handleResumed = () => {
      setAuction(prev => ({ ...prev, status: 'live' }));
    };

    const handleCompleted = () => {
      setAuction(prev => ({ ...prev, status: 'completed' }));
    };

    socket.on('auction:bid-updated', handleBidUpdated);
    socket.on('auction:player-sold', handlePlayerSold);
    socket.on('auction:player-unsold', handlePlayerUnsold);
    socket.on('auction:round-started', handleRoundStarted);
    socket.on('auction:next-player', handleNextPlayer);
    socket.on('auction:paused', handlePaused);
    socket.on('auction:resumed', handleResumed);
    socket.on('auction:completed', handleCompleted);

    return () => {
      socket.off('auction:bid-updated', handleBidUpdated);
      socket.off('auction:player-sold', handlePlayerSold);
      socket.off('auction:player-unsold', handlePlayerUnsold);
      socket.off('auction:round-started', handleRoundStarted);
      socket.off('auction:next-player', handleNextPlayer);
      socket.off('auction:paused', handlePaused);
      socket.off('auction:resumed', handleResumed);
      socket.off('auction:completed', handleCompleted);
      socket.emit('auction:leave', auctionId);
    };
  }, [auctionId, fetchAuctionState]);

  // Copy Room Code
  const copyRoomCode = () => {
    if (roomCode) {
      navigator.clipboard.writeText(roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Admin Actions
  const handleStartRound = async () => {
    setActionError('');
    setActionNotice('');
    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API}/api/auctions/${auctionId}/rounds/start`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to start round');
      await fetchAuctionState();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleNextPlayer = async () => {
    setActionError('');
    setActionNotice('');
    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API}/api/auctions/${auctionId}/players/next`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to advance to next player');
      if (data.roundFinished) {
        setActionNotice(
          data.unsoldCount > 0
            ? `Round ${auction.roundNumber} complete! ${data.unsoldCount} player(s) went unsold. You can start Round ${auction.roundNumber + 1} with unsold players, or finalize the auction.`
            : `All players resolved in this round! You can finalize the auction.`
        );
      }
      await fetchAuctionState();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSellPlayer = async () => {
    setActionError('');
    setActionNotice('');
    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API}/api/auctions/${auctionId}/players/sell`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to complete player sale');
      await fetchAuctionState();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleUnsoldPlayer = async () => {
    setActionError('');
    setActionNotice('');
    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API}/api/auctions/${auctionId}/players/unsold`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to mark player unsold');
      await fetchAuctionState();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePauseAuction = async () => {
    setActionError('');
    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API}/api/auctions/${auctionId}/pause`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to pause auction');
      await fetchAuctionState();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResumeAuction = async () => {
    setActionError('');
    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API}/api/auctions/${auctionId}/resume`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to resume auction');
      await fetchAuctionState();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEndAuction = async () => {
    if (!window.confirm('Are you sure you want to end and finalize this auction?')) {
      return;
    }

    setActionError('');
    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API}/api/auctions/${auctionId}/end`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to finalize auction');
      await fetchAuctionState();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Captain Bidding Action
  const placeBid = async (amount) => {
    if (!isCaptain || !myTeam) return;
    setActionError('');
    setActionNotice('');

    const bidVal = Number(amount);
    if (!Number.isInteger(bidVal) || bidVal < minNextBid) {
      return setActionError(`Minimum bid required is ₹${minNextBid}`);
    }

    if (bidVal > captainMaxBid) {
      return setActionError(
        `Bid exceeds maximum allowed ₹${captainMaxBid}. You must reserve funds for remaining squad slots.`
      );
    }

    try {
      setSubmittingBid(true);
      const token = await user.getIdToken();
      const res = await fetch(`${API}/api/auctions/${auctionId}/bids`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ amount: bidVal })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Bid rejected by server');
      }

      setCustomBidAmount('');
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSubmittingBid(false);
    }
  };

  return (
    <div className="live-auction-room">

      {/* TOPBAR */}
      <div className="lobby-topbar">
        <button className="subtle-btn" onClick={onBack}>
          <ArrowLeft size={16} /> Exit Room
        </button>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <div className="lobby-room-badge">
            <span>ROOM CODE</span>
            <strong>{roomCode}</strong>
            <button className="icon-btn-small" onClick={copyRoomCode} title="Copy room code">
              {copied ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
            </button>
            {copied && <span className="copied-tooltip">Copied!</span>}
          </div>

          <span className={`status-pill status-${auction.status || 'setup'}`}>
            <span className="dot" /> {auction.status?.toUpperCase() || 'SETUP'}
          </span>

          <button className="icon-btn" onClick={fetchAuctionState} title="Refresh live room">
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      {/* ROLE BANNER */}
      {isAdmin && (
        <div className="role-banner admin-banner">
          <Shield size={16} />
          <span><strong>Administrator Control Mode</strong> — You have full authority over rounds, timer, SOLD, UNSOLD and auction completion.</span>
        </div>
      )}

      {isCaptain && myTeam && (
        <div className="role-banner captain-banner">
          <UserCheck size={16} />
          <span>
            <strong>Captain of {myTeam.name}</strong> • Available Purse: <strong>₹{Number(myTeam.purse).toLocaleString('en-IN')}</strong> • Max Bid: <strong>₹{Number(captainMaxBid).toLocaleString('en-IN')}</strong> • Squad: <strong>{(myTeam.playerIds || []).length} / {myTeam.squadLimit}</strong>
          </span>
        </div>
      )}

      {isSpectator && (
        <div className="role-banner spectator-banner">
          <Eye size={16} />
          <span><strong>Spectator Mode</strong> — Live read-only stream. Real-time updates synchronized across all participants.</span>
        </div>
      )}

      {/* NOTICES & ALERTS */}
      {actionNotice && (
        <div className="notice" style={{ marginTop: '0.75rem' }}>
          <Volume2 size={16} />
          {actionNotice}
          <button onClick={() => setActionNotice('')}><Check size={14} /></button>
        </div>
      )}

      {actionError && (
        <div className="error" style={{ marginTop: '0.75rem' }}>
          <AlertCircle size={16} />
          {actionError}
          <button onClick={() => setActionError('')}>✕</button>
        </div>
      )}

      {/* COMPLETED BANNER */}
      {auction.status === 'completed' && (
        <div className="auction-completed-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Trophy size={28} color="#f59e0b" />
            <div>
              <h3>Auction Completed</h3>
              <p>All bidding is concluded. Final rosters and remaining purses have been recorded.</p>
            </div>
          </div>
          <button className="primary-btn" onClick={onViewResults}>
            View Final Results & Squads <ChevronRight size={16} />
          </button>
        </div>
      )}

      {/* STAGE & REGISTERED ROSTER TABS */}
      <div className="stage-tabs" style={{ marginBottom: '1.25rem' }}>
        <button
          type="button"
          className={`stage-tab-btn ${activeTab === 'stage' ? 'active' : ''}`}
          onClick={() => setActiveTab('stage')}
        >
          <Gavel size={15} /> Live Stage Podium
          {activeEntry && <span className="tab-live-badge">ACTIVE BID</span>}
        </button>

        <button
          type="button"
          className={`stage-tab-btn ${activeTab === 'roster' ? 'active' : ''}`}
          onClick={() => setActiveTab('roster')}
        >
          <Users size={15} /> Registered Players ({auction.players?.length || 0})
        </button>

        <button
          type="button"
          className={`stage-tab-btn ${activeTab === 'teams' ? 'active' : ''}`}
          onClick={() => setActiveTab('teams')}
        >
          <Shield size={15} /> Team Capacities ({auction.teams?.length || 0})
        </button>
      </div>

      {/* 1. MAIN STAGE VIEW */}
      {activeTab === 'stage' && (
        <div className="live-stage-grid">

          {/* LEFT / CENTER: THE AUCTION STAGE */}
          <div className="stage-main-column">

            {/* ACTIVE STAGE CARD */}
            <div className="stage-card">

              <div className="stage-card-header">
                <div className="eyebrow">AUCTION PODIUM • ROUND #{auction.roundNumber || 0}</div>
                {activeEntry ? (
                  <span className="live-indicator"><span className="dot" /> ACTIVE BIDDING</span>
                ) : (
                  <span className="subtle-note">PODIUM IDLE</span>
                )}
              </div>

            {activePlayer ? (
              <div className="player-podium-view">
                <div className="podium-avatar">
                  {(activePlayer.name || 'P')[0]?.toUpperCase()}
                </div>

                <div className="podium-details">
                  <span className="role-tag">{activePlayer.role || 'Unspecified'}</span>
                  <h2>{activePlayer.name}</h2>
                  <div className="base-price-tag">
                    Base Price: <b>₹{Number(activeEntry.basePrice || activePlayer.basePrice || 50).toLocaleString('en-IN')}</b>
                  </div>
                </div>
              </div>
            ) : (
              <div className="empty-podium">
                <Gavel size={42} color="#38bdf8" />
                <h3>No Player on the Stage</h3>
                <p>
                  {auction.status === 'setup'
                    ? 'The auction has not started yet. Waiting for League Admin to start Round 1.'
                    : auction.status === 'completed'
                    ? 'Auction is complete. Click "View Final Results" to inspect squads.'
                    : 'Previous player was resolved. Waiting for Admin to bring up the next player.'}
                </p>

                {isAdmin && auction.status === 'setup' && (
                  <button className="primary-btn" onClick={handleStartRound} disabled={loading}>
                    <Play size={16} /> Start Round 1
                  </button>
                )}

                {isAdmin && auction.status === 'live' && (
                  <>
                    {queuedCount > 0 ? (
                      <button className="primary-btn" onClick={handleNextPlayer} disabled={loading}>
                        <ChevronRight size={16} /> Activate Next Player ({queuedCount} remaining in round)
                      </button>
                    ) : unsoldCount > 0 ? (
                      <button className="primary-btn" onClick={handleStartRound} disabled={loading}>
                        <RotateCcw size={16} /> Start Round #{auction.roundNumber + 1} ({unsoldCount} Unsold Players)
                      </button>
                    ) : (
                      <button className="btn-end" onClick={handleEndAuction} disabled={loading}>
                        <Square size={16} /> Finalize Auction
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {/* LIVE BID DISPLAY */}
            {activePlayer && (
              <div className="live-bid-display-box">
                <div>
                  <span className="bid-label">CURRENT HIGHEST BID</span>
                  <div className="big-bid-amount">
                    {auction.currentBid != null ? (
                      `₹${Number(auction.currentBid).toLocaleString('en-IN')}`
                    ) : (
                      <span className="no-bids-yet">No bids yet (Base: ₹{activeEntry.basePrice})</span>
                    )}
                  </div>
                </div>

                {highestBidTeam ? (
                  <div className="highest-bidder-pill">
                    <span>WINNING BIDDER</span>
                    <strong>{highestBidTeam.name}</strong>
                    <small>Captain: {highestBidTeam.captainUid}</small>
                  </div>
                ) : (
                  <div className="highest-bidder-pill" style={{ opacity: 0.5 }}>
                    <span>AWAITING FIRST BID</span>
                    <strong>₹{activeEntry.basePrice} to open</strong>
                  </div>
                )}
              </div>
            )}

            {/* CAPTAIN BIDDING CONSOLE */}
            {isCaptain && activePlayer && auction.status === 'live' && (
              <div className="captain-bidding-console">
                <div className="console-title">
                  <Coins size={16} color="#b8ed7c" />
                  <b>Place Bid as {myTeam.name}</b>
                  {isMyTeamHighest && (
                    <span className="highest-tag">You currently hold highest bid!</span>
                  )}
                </div>

                <div className="quick-bid-buttons">
                  {[20, 50, 100, 200].map(inc => {
                    const targetBid = auction.currentBid == null ? (activeEntry.basePrice || 50) : auction.currentBid + inc;
                    const canAfford = targetBid <= captainMaxBid;

                    return (
                      <button
                        key={inc}
                        className="quick-bid-btn"
                        onClick={() => placeBid(targetBid)}
                        disabled={submittingBid || isMyTeamHighest || !canAfford}
                      >
                        +₹{inc} <small>(₹{targetBid})</small>
                      </button>
                    );
                  })}
                </div>

                <div className="custom-bid-form">
                  <input
                    type="number"
                    step="20"
                    min={minNextBid}
                    max={captainMaxBid}
                    placeholder={`Custom bid (min ₹${minNextBid})`}
                    value={customBidAmount}
                    onChange={e => setCustomBidAmount(e.target.value)}
                    disabled={isMyTeamHighest || submittingBid}
                  />

                  <button
                    className="primary-btn"
                    onClick={() => placeBid(customBidAmount)}
                    disabled={submittingBid || isMyTeamHighest || !customBidAmount || Number(customBidAmount) < minNextBid}
                  >
                    Bid ₹{customBidAmount || minNextBid}
                  </button>
                </div>
              </div>
            )}

            {/* ADMIN CONTROLS BAR */}
            {isAdmin && (
              <div className="admin-controls-stage">
                <div className="console-title">
                  <Shield size={16} color="#38bdf8" />
                  <b>Admin Live Control Panel</b>
                </div>

                <div className="admin-actions-row">
                  {auction.status === 'setup' && (
                    <button className="primary-btn" onClick={handleStartRound} disabled={loading}>
                      <Play size={16} /> Start Round 1
                    </button>
                  )}

                  {auction.status === 'live' && (
                    <>
                      {/* Sell Player button: active if bids placed */}
                      <button
                        className="btn-sell"
                        onClick={handleSellPlayer}
                        disabled={loading || !activeEntry || auction.currentBid == null}
                        title={auction.currentBid == null ? 'Cannot sell without bids' : 'Hammer down! Sell player'}
                      >
                        <Gavel size={16} /> Sell Player (₹{auction.currentBid ?? '—'})
                      </button>

                      {/* Unsold button: active if NO bids placed */}
                      <button
                        className="btn-unsold"
                        onClick={handleUnsoldPlayer}
                        disabled={loading || !activeEntry || auction.currentBid != null}
                        title={auction.currentBid != null ? 'Player has bids. Sell instead.' : 'Pass! Mark unsold'}
                      >
                        Mark Unsold
                      </button>

                      {/* Next player button: active when current player is resolved */}
                      {queuedCount > 0 ? (
                        <button
                          className="btn-next"
                          onClick={handleNextPlayer}
                          disabled={loading || activeEntry}
                        >
                          Next Player ({queuedCount}) <ChevronRight size={16} />
                        </button>
                      ) : unsoldCount > 0 && !activeEntry ? (
                        <button
                          className="primary-btn"
                          onClick={handleStartRound}
                          disabled={loading}
                          title="Start next round with remaining unsold players"
                        >
                          <RotateCcw size={14} /> Start Round #{auction.roundNumber + 1} ({unsoldCount} Unsold)
                        </button>
                      ) : null}

                      {/* Pause */}
                      <button className="subtle-btn" onClick={handlePauseAuction} disabled={loading}>
                        <Pause size={14} /> Pause
                      </button>
                    </>
                  )}

                  {auction.status === 'paused' && (
                    <button className="btn-sell" onClick={handleResumeAuction} disabled={loading}>
                      <Play size={16} /> Resume Auction
                    </button>
                  )}

                  {auction.status !== 'completed' && (
                    <button className="btn-end" onClick={handleEndAuction} disabled={loading}>
                      <Square size={14} /> Finalize Auction
                    </button>
                  )}
                </div>
              </div>
            )}

          </div>

          {/* TEAMS SCOREBOARD & LIVE ROSTERS */}
          <div className="section-head" style={{ marginTop: '2rem' }}>
            <div>
              <div className="eyebrow">STANDINGS & PURSE TRACKER</div>
              <h2>Team Squad Capacities</h2>
            </div>
          </div>

          <div className="teams-grid">
            {(auction.teams || []).map((t, idx) => (
              <div
                className="team-card"
                key={t._id || idx}
                style={{
                  border: t._id?.toString() === auction.highestBidTeamId?.toString()
                    ? '1px solid #10b981'
                    : undefined
                }}
              >
                <div className="team-card-header">
                  <div className="team-badge">T{idx + 1}</div>
                  <div>
                    <h3>{t.name}</h3>
                    <span className="captain-tag">Captain: {t.captainUid}</span>
                  </div>
                </div>

                <div className="team-card-metrics">
                  <div>
                    <span>Available Purse</span>
                    <b style={{ color: '#10b981' }}>₹{Number(t.purse).toLocaleString('en-IN')}</b>
                  </div>
                  <div>
                    <span>Squad Size</span>
                    <b>{(t.playerIds || []).length} / {t.squadLimit}</b>
                  </div>
                </div>
              </div>
            ))}
          </div>

        </div>

        {/* RIGHT COLUMN: REAL-TIME BID TICKER & ROSTER */}
        <div className="stage-sidebar-column">

          {/* LIVE TICKER CARD */}
          <div className="ticker-card">
            <div className="ticker-header">
              <TrendingUp size={16} color="#10b981" />
              <b>Live Bid Stream</b>
            </div>

            <div className="ticker-feed">
              {liveBids.length === 0 ? (
                <div className="empty-ticker">
                  <small>No bids placed yet in this session.</small>
                </div>
              ) : (
                liveBids.slice(0, 15).map((bid, i) => (
                  <div className="ticker-item" key={bid._id || i}>
                    <div>
                      <strong>{bid.teamName || 'Team'}</strong>
                      <span>{bid.captainUid || 'Captain'}</span>
                    </div>
                    <div className="ticker-amount">
                      ₹{Number(bid.amount).toLocaleString('en-IN')}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* PLAYER ROSTER BREAKDOWN */}
          <div className="roster-overview-card">
            <b>Roster Summary</b>
            <div className="roster-stats-list">
              <div>
                <span>Total Auction Players</span>
                <b>{auction.players?.length || 0}</b>
              </div>
              <div>
                <span>Sold</span>
                <b style={{ color: '#10b981' }}>{auction.players?.filter(p => p.status === 'sold').length || 0}</b>
              </div>
              <div>
                <span>Unsold (Next Round)</span>
                <b style={{ color: '#f59e0b' }}>{auction.players?.filter(p => p.status === 'unsold').length || 0}</b>
              </div>
              <div>
                <span>Queued (Current Round)</span>
                <b>{auction.players?.filter(p => p.status === 'queued').length || 0}</b>
              </div>
              <div>
                <span>Shared Pool</span>
                <b style={{ color: '#38bdf8' }}>{auction.players?.filter(p => p.status === 'shared').length || 0}</b>
              </div>
            </div>
          </div>

          {/* UPCOMING PLAYERS QUICK PREVIEW FOR CAPTAINS */}
          <div className="roster-overview-card" style={{ marginTop: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <b style={{ margin: 0 }}>Next in Queue</b>
              <button
                type="button"
                className="subtle-btn"
                style={{ height: '26px', fontSize: '10px', padding: '0 8px' }}
                onClick={() => setActiveTab('roster')}
              >
                All Players ({auction.players?.length}) &rarr;
              </button>
            </div>

            {upcomingQueuedPlayers.length === 0 ? (
              <p style={{ fontSize: '11px', color: '#64748b', margin: 0 }}>No queued players left in this round.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {upcomingQueuedPlayers.map((entry, idx) => {
                  const p = entry.playerId || entry;
                  return (
                    <div
                      key={entry._id || idx}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        background: '#09111b',
                        padding: '6px 10px',
                        borderRadius: '6px',
                        border: '1px solid #1a2736',
                        fontSize: '11px'
                      }}
                    >
                      <div>
                        <strong style={{ color: '#edf2f8', display: 'block' }}>{p.name || 'Player'}</strong>
                        <span style={{ color: '#64748b', fontSize: '10px' }}>{p.role || 'Unspecified'}</span>
                      </div>
                      <span style={{ color: '#b8ed7c', fontWeight: 600 }}>
                        ₹{Number(entry.basePrice || p.basePrice || 50).toLocaleString('en-IN')}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>

      </div>
      )}

      {/* 2. REGISTERED PLAYERS ROSTER TAB (AVAILABLE FOR ALL CAPTAINS & PARTICIPANTS) */}
      {activeTab === 'roster' && (
        <div className="auction-roster-view">

          {/* ACTIVE ON-STAGE BANNER WHILE VIEWING ROSTER */}
          {activePlayer && (
            <div
              className="active-player-live-banner"
              onClick={() => setActiveTab('stage')}
              style={{
                background: 'linear-gradient(90deg, #103222, #0d1e2b)',
                border: '1px solid #10b981',
                borderRadius: '10px',
                padding: '12px 18px',
                marginBottom: '1.25rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                cursor: 'pointer'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="live-indicator"><span className="dot" /> ON STAGE NOW</span>
                <strong style={{ color: '#f8fafc', fontSize: '14px' }}>
                  {activePlayer.name} ({activePlayer.role})
                </strong>
                <span style={{ color: '#b8ed7c', fontSize: '13px', fontWeight: 700 }}>
                  {auction.currentBid != null ? `Highest Bid: ₹${Number(auction.currentBid).toLocaleString('en-IN')}` : `Base Price: ₹${activeEntry.basePrice}`}
                </span>
              </div>
              <button type="button" className="primary-btn" style={{ height: '32px', fontSize: '11px' }}>
                Jump to Podium & Bid &rarr;
              </button>
            </div>
          )}

          <div className="section-head" style={{ marginBottom: '1rem' }}>
            <div>
              <div className="eyebrow">AUCTION ROSTER & POOL</div>
              <h2>All Registered Players ({auction.players?.length || 0})</h2>
            </div>
            <button type="button" className="subtle-btn" onClick={() => setActiveTab('stage')}>
              <Gavel size={14} /> Back to Live Stage
            </button>
          </div>

          {/* TABLE CARD */}
          <div className="table-card">
            {/* TOOLBAR: SEARCH & FILTERS */}
            <div className="table-toolbar" style={{ height: 'auto', minHeight: '62px', padding: '12px 16px', flexWrap: 'wrap', gap: '10px' }}>
              <div className="search" style={{ minWidth: '220px', flex: 1 }}>
                <Search size={15} />
                <input
                  value={rosterSearch}
                  onChange={e => setRosterSearch(e.target.value)}
                  placeholder="Search registered players by name or role..."
                />
              </div>

              <div className="toolbar-filters" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {/* ROLE FILTER */}
                <select
                  value={rosterRoleFilter}
                  onChange={e => setRosterRoleFilter(e.target.value)}
                  className="filter-select"
                >
                  <option value="All">All Roles</option>
                  <option value="Batter">Batter</option>
                  <option value="Bowler">Bowler</option>
                  <option value="All-rounder">All-rounder</option>
                  <option value="Wicketkeeper">Wicketkeeper</option>
                  <option value="Unspecified">Unspecified</option>
                </select>

                {/* STATUS FILTER */}
                <select
                  value={rosterStatusFilter}
                  onChange={e => setRosterStatusFilter(e.target.value)}
                  className="filter-select"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active (On Stage)</option>
                  <option value="queued">Queued (Upcoming)</option>
                  <option value="sold">Sold</option>
                  <option value="unsold">Unsold</option>
                  <option value="shared">Shared Pool</option>
                </select>
              </div>
            </div>

            {/* PLAYERS TABLE */}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ORDER</th>
                    <th>PLAYER</th>
                    <th>PLAYING ROLE</th>
                    <th>BASE PRICE</th>
                    <th>AUCTION STATUS</th>
                    <th>DETAILS / PURCHASER</th>
                  </tr>
                </thead>
                <tbody>
                  {allRegisteredPlayers.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                        No registered players match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    allRegisteredPlayers.map((entry, idx) => {
                      const p = entry.playerId || entry;
                      const soldTeam = entry.soldToTeamId
                        ? auction.teams?.find(t => t._id?.toString() === entry.soldToTeamId?.toString())
                        : null;

                      return (
                        <tr key={entry._id || idx}>
                          <td style={{ color: '#64748b', fontWeight: 600 }}>#{idx + 1}</td>
                          <td>
                            <div className="player-cell">
                              <div className="avatar">{(p.name || 'P')[0]?.toUpperCase()}</div>
                              <div>
                                <b>{p.name || 'Player'}</b>
                                <span>{p.phone || '—'}</span>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="role-tag">{p.role || 'Unspecified'}</span>
                          </td>
                          <td className="price">
                            ₹{Number(entry.basePrice || p.basePrice || 50).toLocaleString('en-IN')}
                          </td>
                          <td>
                            {entry.status === 'active' && (
                              <span className="live-indicator"><span className="dot" /> ON STAGE</span>
                            )}
                            {entry.status === 'queued' && (
                              <span className="status-badge-queued">Queued (Round #{entry.roundNumber || 1})</span>
                            )}
                            {entry.status === 'sold' && (
                              <span className="status-tag-sold">SOLD</span>
                            )}
                            {entry.status === 'unsold' && (
                              <span className="status-badge-unsold">Unsold</span>
                            )}
                            {entry.status === 'shared' && (
                              <span className="status-badge-shared">Shared Pool</span>
                            )}
                          </td>
                          <td>
                            {entry.status === 'sold' && soldTeam ? (
                              <div style={{ fontSize: '11px' }}>
                                <strong style={{ color: '#b8ed7c' }}>₹{Number(entry.soldPrice).toLocaleString('en-IN')}</strong>
                                <span style={{ color: '#94a3b8', marginLeft: '6px' }}>by {soldTeam.name}</span>
                              </div>
                            ) : entry.status === 'active' ? (
                              <button
                                type="button"
                                className="primary-btn"
                                style={{ height: '30px', fontSize: '10px', padding: '0 10px' }}
                                onClick={() => setActiveTab('stage')}
                              >
                                View Live Bids
                              </button>
                            ) : (
                              <span style={{ color: '#64748b', fontSize: '11px' }}>—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. TEAM SQUADS & CAPACITIES TAB */}
      {activeTab === 'teams' && (
        <div className="auction-teams-view">
          <div className="section-head" style={{ marginBottom: '1rem' }}>
            <div>
              <div className="eyebrow">TEAMS & PURSE USAGE</div>
              <h2>Participating Teams ({auction.teams?.length || 0})</h2>
            </div>
            <button type="button" className="subtle-btn" onClick={() => setActiveTab('stage')}>
              <Gavel size={14} /> Back to Live Stage
            </button>
          </div>

          <div className="teams-grid">
            {(auction.teams || []).map((t, idx) => {
              const teamSoldEntries = (auction.players || []).filter(
                p => p.soldToTeamId?.toString() === t._id?.toString()
              );

              return (
                <div
                  className="team-card"
                  key={t._id || idx}
                  style={{
                    border: t._id?.toString() === auction.highestBidTeamId?.toString()
                      ? '1px solid #10b981'
                      : undefined
                  }}
                >
                  <div className="team-card-header">
                    <div className="team-badge">T{idx + 1}</div>
                    <div>
                      <h3>{t.name}</h3>
                      <span className="captain-tag">Captain: {t.captainUid}</span>
                    </div>
                  </div>

                  <div className="team-card-metrics">
                    <div>
                      <span>Purse Remaining</span>
                      <b style={{ color: '#10b981' }}>₹{Number(t.purse).toLocaleString('en-IN')}</b>
                    </div>
                    <div>
                      <span>Squad Slots</span>
                      <b>{(t.playerIds || []).length} / {t.squadLimit}</b>
                    </div>
                  </div>

                  <div style={{ marginTop: '10px' }}>
                    <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700, letterSpacing: '0.8px', marginBottom: '6px' }}>
                      ACQUIRED PLAYERS ({teamSoldEntries.length})
                    </div>
                    {teamSoldEntries.length === 0 ? (
                      <p style={{ fontSize: '11px', color: '#64748b', margin: 0 }}>No players acquired yet.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {teamSoldEntries.map((entry, pIdx) => {
                          const p = entry.playerId || entry;
                          return (
                            <div
                              key={entry._id || pIdx}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                background: '#09111b',
                                padding: '4px 8px',
                                borderRadius: '4px',
                                fontSize: '11px'
                              }}
                            >
                              <span>{p.name || 'Player'} ({p.role || 'Role'})</span>
                              <strong style={{ color: '#b8ed7c' }}>₹{entry.soldPrice}</strong>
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
        </div>
      )}

    </div>
  );
}
