
import { Router } from 'express';
import crypto from 'node:crypto';

import Auction from '../models/Auction.js';
import Player from '../models/Player.js';
import User from '../models/User.js';

import { requireAuth, requireRole } from '../middleware/auth.js';

import {
  calculateSquadPlan,
  getNextRoundPlayers,
  validateBid
} from '../services/auctionRules.js';

const generateUniqueRoomCode = async () => {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = crypto.randomBytes(3).toString('hex').toUpperCase();
    const existing = await Auction.findOne({ roomCode: code }).select('_id');
    if (!existing) {
      return code;
    }
  }
  return crypto.randomBytes(4).toString('hex').toUpperCase();
};

// Random player order
const shufflePlayers = (players) => {
  const shuffled = [...players];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled;
};

export default function auctionRoutes(io) {
  const router = Router();

  // LIST AUCTIONS
  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const auctions = await Auction.find()
        .select('name roomCode status teamCount roundNumber createdAt teams players')
        .sort({ createdAt: -1 });

      res.json(auctions);
    } catch (error) {
      next(error);
    }
  });

  // GET AUCTION BY ROOM CODE
  router.get('/code/:code', async (req, res, next) => {
    try {
      const code = String(req.params.code).trim().toUpperCase();
      const auction = await Auction.findOne({ roomCode: code })
        .populate('players.playerId', 'name role basePrice phone')
        .populate('teams.playerIds', 'name role basePrice phone');

      if (!auction) {
        return res.status(404).json({
          error: 'Auction room not found'
        });
      }

      res.json(auction);
    } catch (error) {
      next(error);
    }
  });

  // CREATE AUCTION
  router.post(
    '/',
    requireAuth,
    requireRole('admin'),
    async (req, res, next) => {
      try {
        const { name, teamCount, teams, playerIds } = req.body;

        if (!name?.trim()) {
          return res.status(400).json({
            error: 'Auction name is required'
          });
        }

        if (!Number.isInteger(teamCount) || teamCount < 2) {
          return res.status(400).json({
            error: 'At least two teams are required'
          });
        }

        if (!Array.isArray(teams) || teams.length !== teamCount) {
          return res.status(400).json({
            error: 'Provide exactly one team and captain per team'
          });
        }

        if (
          !Array.isArray(playerIds) ||
          playerIds.length === 0 ||
          new Set(playerIds).size !== playerIds.length
        ) {
          return res.status(400).json({
            error: 'Select unique player IDs'
          });
        }

        if (playerIds.length < teamCount) {
          return res.status(400).json({
            error: `At least one auction slot per team is required. Select at least ${teamCount} players.`
          });
        }

        if (
          teams.some(team =>
            !team.name?.trim() || !team.captainUid?.trim()
          )
        ) {
          return res.status(400).json({
            error: 'Every team must have a name and captain'
          });
        }

        const captainIds = teams.map(team => team.captainUid.trim());

        if (new Set(captainIds).size !== captainIds.length) {
          return res.status(400).json({
            error: 'Each team must have a different captain'
          });
        }

        // Verify captain accounts in MongoDB
        const captainUsers = await User.find({
          firebaseUid: { $in: captainIds },
          isActive: true
        });

        if (captainUsers.length !== captainIds.length) {
          return res.status(400).json({
            error: 'One or more captains are not registered or active'
          });
        }

        // Verify players
        const players = await Player.find({
          _id: { $in: playerIds },
          isActive: true
        });

        if (players.length !== playerIds.length) {
          return res.status(400).json({
            error: 'One or more players do not exist or are inactive'
          });
        }

        // Ensure captains cannot be included in the auction player pool
        const captainNames = new Set(
          captainUsers
            .map(u => (u.name || '').trim().toLowerCase())
            .filter(Boolean)
        );

        const conflictingPlayer = players.find(p =>
          captainNames.has((p.name || '').trim().toLowerCase())
        );

        if (conflictingPlayer) {
          return res.status(400).json({
            error: `Captain "${conflictingPlayer.name}" cannot be included in the auction player pool. Captains are separate from auction squads.`
          });
        }

        let squadPlan;
        try {
          squadPlan = calculateSquadPlan(players.length, teamCount);
        } catch (planError) {
          return res.status(400).json({ error: planError.message });
        }

        const { squadLimit, sharedCount } = squadPlan;

        const initialPurse = Number(
          process.env.DEFAULT_PURSE || 5000
        );

        const defaultBasePrice = Number(
          process.env.DEFAULT_BASE_PRICE || 50
        );

        // Assign captain role to selected users (without demoting existing admins)
        await User.updateMany(
          { firebaseUid: { $in: captainIds }, role: { $ne: 'admin' } },
          { $set: { role: 'captain' } }
        );

        const shuffledPlayers = shufflePlayers(players);
        const roomCode = await generateUniqueRoomCode();

        const createdAuction = await Auction.create({
          name: name.trim(),
          roomCode,
          createdBy: req.user.uid,
          initialPurse,
          minBidIncrement: Number(
            process.env.MIN_BID_INCREMENT || 20
          ),
          defaultBasePrice,
          teamCount,

          teams: teams.map(team => ({
            name: team.name.trim(),
            captainUid: team.captainUid.trim(),
            purse: initialPurse,
            initialPurse,
            squadLimit
          })),

          players: shuffledPlayers.map((player, index) => ({
            playerId: player._id,
            basePrice: player.basePrice ?? defaultBasePrice,
            status:
              index >= shuffledPlayers.length - sharedCount
                ? 'shared'
                : 'queued'
          })),

          sharedPlayerIds: sharedCount
            ? shuffledPlayers
                .slice(shuffledPlayers.length - sharedCount)
                .map(player => player._id)
            : []
        });

        // Re-fetch with populated players for rich response
        const auction = await Auction.findById(createdAuction._id)
          .populate('players.playerId', 'name role basePrice phone');

        res.status(201).json({
          auction,
          squadPlan: {
            squadLimit,
            sharedCount,
            note: 'Remainder players are assigned to the shared-player pool.'
          }
        });

      } catch (error) {
        next(error);
      }
    }
  );

  // GET AUCTION DETAILS
  router.get('/:id', async (req, res, next) => {
    try {
      const auction = await Auction.findById(req.params.id)
        .populate('players.playerId', 'name role basePrice phone')
        .populate('teams.playerIds', 'name role basePrice phone');

      if (!auction) {
        return res.status(404).json({
          error: 'Auction not found'
        });
      }

      res.json(auction);

    } catch (error) {
      next(error);
    }
  });

  // START NEXT ROUND
  router.post(
    '/:id/rounds/start',
    requireAuth,
    requireRole('admin'),
    async (req, res, next) => {
      try {
        const auction = await Auction.findById(req.params.id);

        if (!auction) {
          return res.status(404).json({
            error: 'Auction not found'
          });
        }

        if (auction.createdBy !== req.user.uid) {
          return res.status(403).json({
            error: 'Only the auction admin can start rounds'
          });
        }

        if (auction.status === 'completed') {
          return res.status(409).json({
            error: 'This auction is already completed'
          });
        }

        const unsold = getNextRoundPlayers(auction.players);

        const queued = auction.players.filter(
          player => player.status === 'queued'
        );

        const roundPlayers = auction.roundNumber === 0
          ? queued
          : unsold;

        if (!roundPlayers.length) {
          return res.status(409).json({
            error: 'No players available for the next round'
          });
        }

        auction.roundNumber += 1;

        roundPlayers.forEach(player => {
          player.status = 'queued';
          player.roundNumber = auction.roundNumber;
        });

        const next = roundPlayers[0];

        next.status = 'active';

        auction.currentPlayerEntryId = next._id;
        auction.currentBid = null;
        auction.highestBidTeamId = null;
        auction.status = 'live';

        await auction.save();

        io.to(`auction:${auction._id}`).to(`auction:${auction.roomCode}`).emit(
          'auction:round-started',
          {
            roundNumber: auction.roundNumber,
            currentPlayerEntryId: next._id
          }
        );

        res.json({
          roundNumber: auction.roundNumber,
          currentPlayer: next
        });

      } catch (error) {
        next(error);
      }
    }
  );

  // PLACE BID - ATOMIC UPDATE
  router.post(
    '/:id/bids',
    requireAuth,
    requireRole('captain'),
    async (req, res, next) => {
      try {
        const amount = Number(req.body.amount);

        if (!Number.isSafeInteger(amount) || amount <= 0) {
          return res.status(400).json({
            error: 'Enter a valid whole-number bid'
          });
        }

        const auction = await Auction.findById(req.params.id);

        if (!auction || auction.status !== 'live') {
          return res.status(409).json({
            error: 'Auction is not live'
          });
        }

        // Verify captain account is still active
        const captain = await User.findOne({
          firebaseUid: req.user.uid,
          role: 'captain',
          isActive: true
        });

        if (!captain) {
          return res.status(403).json({
            error: 'Captain account is not active or assigned'
          });
        }

        const team = auction.teams.find(
          t => t.captainUid === req.user.uid
        );

        if (!team) {
          return res.status(403).json({
            error: 'You are not assigned to a team in this auction'
          });
        }

        // Prevent self-outbidding
        if (
          auction.highestBidTeamId &&
          auction.highestBidTeamId.toString() === team._id.toString()
        ) {
          return res.status(400).json({
            error: 'Your team already holds the highest bid'
          });
        }

        const entry = auction.players.id(
          auction.currentPlayerEntryId
        );

        if (!entry || entry.status !== 'active') {
          return res.status(409).json({
            error: 'No active player'
          });
        }

        const remainingSlots =
          team.squadLimit - team.playerIds.length;

        const result = validateBid({
          amount,
          currentBid: auction.currentBid,
          purse: team.purse,
          remainingSlots,
          basePrice: entry.basePrice,
          increment: auction.minBidIncrement
        });

        if (!result.valid) {
          return res.status(400).json({
            error: result.reason
          });
        }

        // Compare-and-set: only one simultaneous bid can win
        const updatedAuction = await Auction.findOneAndUpdate(
          {
            _id: auction._id,
            status: 'live',
            currentPlayerEntryId: entry._id,
            currentBid: auction.currentBid,
            highestBidTeamId: auction.highestBidTeamId
          },
          {
            $set: {
              currentBid: amount,
              highestBidTeamId: team._id
            },
            $push: {
              bidHistory: {
                playerEntryId: entry._id,
                teamId: team._id,
                captainUid: req.user.uid,
                amount
              }
            }
          },
          {
            new: true,
            runValidators: true
          }
        );

        if (!updatedAuction) {
          return res.status(409).json({
            error: 'Another bid or auction update happened. Refresh and try again.'
          });
        }

        io.to(`auction:${auction._id}`).to(`auction:${auction.roomCode}`).emit(
          'auction:bid-updated',
          {
            currentBid: updatedAuction.currentBid,
            highestBidTeamId: team._id,
            teamName: team.name,
            captainUid: req.user.uid,
            playerEntryId: entry._id
          }
        );

        res.json({
          accepted: true,
          currentBid: updatedAuction.currentBid,
          highestBidTeamId: team._id
        });

      } catch (error) {
        next(error);
      }
    }
  );

  // SELL CURRENT PLAYER
  router.post(
    '/:id/players/sell',
    requireAuth,
    requireRole('admin'),
    async (req, res, next) => {
      try {
        const auction = await Auction.findById(req.params.id);

        if (!auction) {
          return res.status(404).json({ error: 'Auction not found' });
        }

        if (auction.createdBy !== req.user.uid) {
          return res.status(403).json({
            error: 'Only the auction creator can sell players'
          });
        }

        if (
          auction.status !== 'live' ||
          !auction.currentPlayerEntryId
        ) {
          return res.status(409).json({
            error: 'No active player available'
          });
        }

        if (
          auction.currentBid == null ||
          !auction.highestBidTeamId
        ) {
          return res.status(409).json({
            error: 'No bids received for this player'
          });
        }

        const entry = auction.players.id(
          auction.currentPlayerEntryId
        );

        if (!entry || entry.status !== 'active') {
          return res.status(409).json({
            error: 'Invalid active player'
          });
        }

        const team = auction.teams.id(
          auction.highestBidTeamId
        );

        if (!team) {
          return res.status(409).json({
            error: 'Winning team not found'
          });
        }

        const price = auction.currentBid;

        if (
          team.purse < price ||
          team.playerIds.length >= team.squadLimit
        ) {
          return res.status(409).json({
            error: 'Winning team cannot complete this purchase'
          });
        }

        // Atomic update: sell player and deduct purse together
        const updatedAuction = await Auction.findOneAndUpdate(
          {
            _id: auction._id,
            createdBy: req.user.uid,
            status: 'live',
            currentPlayerEntryId: entry._id,
            currentBid: price,
            highestBidTeamId: team._id,
            players: {
              $elemMatch: {
                _id: entry._id,
                status: 'active'
              }
            }
          },
          {
            $set: {
              'players.$[player].status': 'sold',
              'players.$[player].soldToTeamId': team._id,
              'players.$[player].soldPrice': price,
              currentPlayerEntryId: null,
              currentBid: null,
              highestBidTeamId: null
            },
            $inc: {
              'teams.$[team].purse': -price
            },
            $addToSet: {
              'teams.$[team].playerIds': entry.playerId
            }
          },
          {
            new: true,
            runValidators: true,
            arrayFilters: [
              {
                'player._id': entry._id,
                'player.status': 'active'
              },
              {
                'team._id': team._id,
                'team.purse': { $gte: price }
              }
            ]
          }
        );

        if (!updatedAuction) {
          return res.status(409).json({
            error: 'Auction changed. Refresh and try again.'
          });
        }

        io.to(`auction:${auction._id}`).to(`auction:${auction.roomCode}`).emit(
          'auction:player-sold',
          {
            playerEntryId: entry._id,
            playerId: entry.playerId,
            teamId: team._id,
            teamName: team.name,
            soldPrice: price,
            remainingPurse: updatedAuction.teams.id(team._id).purse
          }
        );

        res.json({
          success: true,
          message: 'Player sold successfully',
          soldPrice: price,
          teamId: team._id,
          remainingPurse:
            updatedAuction.teams.id(team._id).purse
        });

      } catch (error) {
        next(error);
      }
    }
  );


  // MARK CURRENT PLAYER UNSOLD
  router.post(
    '/:id/players/unsold',
    requireAuth,
    requireRole('admin'),
    async (req, res, next) => {
      try {
        const auction = await Auction.findById(req.params.id);

        if (!auction) {
          return res.status(404).json({
            error: 'Auction not found'
          });
        }

        if (auction.createdBy !== req.user.uid) {
          return res.status(403).json({
            error: 'Only the auction creator can mark players unsold'
          });
        }

        if (
          auction.status !== 'live' ||
          !auction.currentPlayerEntryId
        ) {
          return res.status(409).json({
            error: 'No active player available'
          });
        }

        if (auction.currentBid !== null) {
          return res.status(409).json({
            error: 'This player has bids. Sell the player first.'
          });
        }

        const entry = auction.players.id(
          auction.currentPlayerEntryId
        );

        if (!entry || entry.status !== 'active') {
          return res.status(409).json({
            error: 'Invalid active player'
          });
        }

        const updatedAuction = await Auction.findOneAndUpdate(
          {
            _id: auction._id,
            createdBy: req.user.uid,
            status: 'live',
            currentPlayerEntryId: entry._id,
            currentBid: null,
            highestBidTeamId: null,
            players: {
              $elemMatch: {
                _id: entry._id,
                status: 'active'
              }
            }
          },
          {
            $set: {
              'players.$[player].status': 'unsold',
              currentPlayerEntryId: null,
              currentBid: null,
              highestBidTeamId: null
            }
          },
          {
            new: true,
            runValidators: true,
            arrayFilters: [
              {
                'player._id': entry._id,
                'player.status': 'active'
              }
            ]
          }
        );

        if (!updatedAuction) {
          return res.status(409).json({
            error: 'Auction changed. Refresh and try again.'
          });
        }

        io.to(`auction:${auction._id}`).to(`auction:${auction.roomCode}`).emit(
          'auction:player-unsold',
          {
            playerEntryId: entry._id,
            playerId: entry.playerId
          }
        );

        res.json({
          success: true,
          message: 'Player marked unsold',
          playerEntryId: entry._id
        });

      } catch (error) {
        next(error);
      }
    }
  );


  // ACTIVATE NEXT PLAYER IN CURRENT ROUND
  router.post(
    '/:id/players/next',
    requireAuth,
    requireRole('admin'),
    async (req, res, next) => {
      try {
        const auction = await Auction.findById(req.params.id);

        if (!auction) {
          return res.status(404).json({
            error: 'Auction not found'
          });
        }

        if (auction.createdBy !== req.user.uid) {
          return res.status(403).json({
            error: 'Only the auction creator can move to the next player'
          });
        }

        if (auction.status !== 'live') {
          return res.status(409).json({
            error: 'Auction is not live'
          });
        }

        if (auction.currentPlayerEntryId) {
          return res.status(409).json({
            error: 'Finish the current player before moving ahead'
          });
        }

        const nextPlayer = auction.players.find(
          player =>
            player.status === 'queued' &&
            player.roundNumber === auction.roundNumber
        );

        if (!nextPlayer) {
          return res.json({
            success: true,
            roundFinished: true,
            unsoldCount: auction.players.filter(
              player => player.status === 'unsold'
            ).length,
            message: 'Current round finished'
          });
        }

        const updatedAuction = await Auction.findOneAndUpdate(
          {
            _id: auction._id,
            createdBy: req.user.uid,
            status: 'live',
            currentPlayerEntryId: null,
            roundNumber: auction.roundNumber,
            players: {
              $elemMatch: {
                _id: nextPlayer._id,
                status: 'queued',
                roundNumber: auction.roundNumber
              }
            }
          },
          {
            $set: {
              'players.$[player].status': 'active',
              currentPlayerEntryId: nextPlayer._id,
              currentBid: null,
              highestBidTeamId: null
            }
          },
          {
            new: true,
            runValidators: true,
            arrayFilters: [
              {
                'player._id': nextPlayer._id,
                'player.status': 'queued',
                'player.roundNumber': auction.roundNumber
              }
            ]
          }
        );

        if (!updatedAuction) {
          return res.status(409).json({
            error: 'Auction changed. Refresh and try again.'
          });
        }

        io.to(`auction:${auction._id}`).to(`auction:${auction.roomCode}`).emit(
          'auction:next-player',
          {
            playerEntryId: nextPlayer._id,
            playerId: nextPlayer.playerId,
            roundNumber: auction.roundNumber
          }
        );

        res.json({
          success: true,
          currentPlayer: nextPlayer
        });

      } catch (error) {
        next(error);
      }
    }
  );

  // PAUSE AUCTION
  router.post(
    '/:id/pause',
    requireAuth,
    requireRole('admin'),
    async (req, res, next) => {
      try {
        const auction = await Auction.findById(req.params.id);

        if (!auction) {
          return res.status(404).json({ error: 'Auction not found' });
        }

        if (auction.createdBy !== req.user.uid) {
          return res.status(403).json({ error: 'Only the auction creator can pause the auction' });
        }

        if (auction.status !== 'live') {
          return res.status(409).json({ error: `Cannot pause auction in "${auction.status}" state` });
        }

        auction.status = 'paused';
        await auction.save();

        io.to(`auction:${auction._id}`).to(`auction:${auction.roomCode}`).emit(
          'auction:paused',
          {
            auctionId: auction._id,
            status: 'paused',
            message: 'Auction paused by admin'
          }
        );

        res.json({ success: true, status: 'paused', message: 'Auction paused' });
      } catch (error) {
        next(error);
      }
    }
  );

  // RESUME AUCTION
  router.post(
    '/:id/resume',
    requireAuth,
    requireRole('admin'),
    async (req, res, next) => {
      try {
        const auction = await Auction.findById(req.params.id);

        if (!auction) {
          return res.status(404).json({ error: 'Auction not found' });
        }

        if (auction.createdBy !== req.user.uid) {
          return res.status(403).json({ error: 'Only the auction creator can resume the auction' });
        }

        if (auction.status !== 'paused') {
          return res.status(409).json({ error: `Cannot resume auction from "${auction.status}" state` });
        }

        auction.status = 'live';
        await auction.save();

        io.to(`auction:${auction._id}`).to(`auction:${auction.roomCode}`).emit(
          'auction:resumed',
          {
            auctionId: auction._id,
            status: 'live',
            message: 'Auction resumed by admin'
          }
        );

        res.json({ success: true, status: 'live', message: 'Auction resumed' });
      } catch (error) {
        next(error);
      }
    }
  );

  // END / COMPLETE AUCTION
  router.post(
    '/:id/end',
    requireAuth,
    requireRole('admin'),
    async (req, res, next) => {
      try {
        const auction = await Auction.findById(req.params.id);

        if (!auction) {
          return res.status(404).json({ error: 'Auction not found' });
        }

        if (auction.createdBy !== req.user.uid) {
          return res.status(403).json({ error: 'Only the auction creator can finish the auction' });
        }

        if (auction.status === 'completed') {
          return res.status(409).json({ error: 'Auction is already completed' });
        }

        // If a player was currently active, return them to unsold
        if (auction.currentPlayerEntryId) {
          const activeEntry = auction.players.id(auction.currentPlayerEntryId);
          if (activeEntry && activeEntry.status === 'active') {
            activeEntry.status = 'unsold';
          }
        }

        auction.status = 'completed';
        auction.currentPlayerEntryId = null;
        auction.currentBid = null;
        auction.highestBidTeamId = null;
        await auction.save();

        io.to(`auction:${auction._id}`).to(`auction:${auction.roomCode}`).emit(
          'auction:completed',
          {
            auctionId: auction._id,
            status: 'completed',
            message: 'Auction finalized and marked completed'
          }
        );

        res.json({ success: true, status: 'completed', message: 'Auction finalized successfully' });
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}
