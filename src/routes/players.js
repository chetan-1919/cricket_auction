import { Router } from 'express';
import Player from '../models/Player.js';
import Auction from '../models/Auction.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
const VALID_ROLES = ['Batter', 'Bowler', 'All-rounder', 'Wicketkeeper', 'Unspecified'];

// List players with optional status, role, and search filters
router.get('/', async (req, res, next) => {
  try {
    const { status, role, search } = req.query;
    const filter = {};

    if (status === 'inactive') {
      filter.isActive = false;
    } else if (status === 'all') {
      // Return both active and inactive
    } else {
      filter.isActive = true; // Default: active only
    }

    if (role && VALID_ROLES.includes(role)) {
      filter.role = role;
    }

    if (search?.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ name: regex }, { phone: regex }];
    }

    const players = await Player.find(filter).sort({ name: 1 });
    res.json(players);
  } catch (error) {
    next(error);
  }
});

// Get a single player by ID
router.get('/:id', async (req, res, next) => {
  try {
    const player = await Player.findById(req.params.id);
    if (!player) {
      return res.status(404).json({ error: 'Player not found' });
    }
    res.json(player);
  } catch (error) {
    next(error);
  }
});

// Register a new player (Admin only)
router.post('/', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { name, phone, role, basePrice } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({ error: 'Player name is required' });
    }

    if (role && !VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Invalid player role' });
    }

    const price = basePrice !== undefined ? Number(basePrice) : Number(process.env.DEFAULT_BASE_PRICE || 50);
    if (!Number.isFinite(price) || price < 1) {
      return res.status(400).json({ error: 'Base price must be a valid number of at least ₹1' });
    }

    const player = await Player.create({
      name: name.trim(),
      phone: phone?.trim() || null,
      role: role || 'Unspecified',
      basePrice: price,
      createdBy: req.user.uid
    });

    res.status(201).json(player);
  } catch (error) {
    next(error);
  }
});

// Update an existing player (Admin only)
router.put('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { name, phone, role, basePrice, isActive } = req.body;
    const player = await Player.findById(req.params.id);

    if (!player) {
      return res.status(404).json({ error: 'Player not found' });
    }

    if (name !== undefined) {
      if (!name.trim()) {
        return res.status(400).json({ error: 'Player name cannot be empty' });
      }
      player.name = name.trim();
    }

    if (role !== undefined) {
      if (!VALID_ROLES.includes(role)) {
        return res.status(400).json({ error: 'Invalid playing role' });
      }
      player.role = role;
    }

    if (basePrice !== undefined) {
      const price = Number(basePrice);
      if (!Number.isFinite(price) || price < 1) {
        return res.status(400).json({ error: 'Base price must be at least ₹1' });
      }
      player.basePrice = price;
    }

    if (phone !== undefined) {
      player.phone = phone ? String(phone).trim() : null;
    }

    if (isActive !== undefined && typeof isActive === 'boolean') {
      if (!isActive && player.isActive) {
        // Prevent deactivating if player is associated with an active auction
        const activeAuction = await Auction.findOne({
          status: { $in: ['setup', 'live', 'paused', 'blocked'] },
          'players.playerId': player._id
        }).select('name roomCode status');

        if (activeAuction) {
          return res.status(409).json({
            error: `Cannot deactivate player "${player.name}" because they are part of active auction "${activeAuction.name}" (${activeAuction.roomCode})`
          });
        }
      }
      player.isActive = isActive;
    }

    await player.save();
    res.json(player);
  } catch (error) {
    next(error);
  }
});

// Toggle or update player active status (Admin only)
router.patch('/:id/status', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { isActive } = req.body;

    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ error: 'isActive boolean flag is required' });
    }

    const player = await Player.findById(req.params.id);
    if (!player) {
      return res.status(404).json({ error: 'Player not found' });
    }

    if (!isActive && player.isActive) {
      const activeAuction = await Auction.findOne({
        status: { $in: ['setup', 'live', 'paused', 'blocked'] },
        'players.playerId': player._id
      }).select('name roomCode status');

      if (activeAuction) {
        return res.status(409).json({
          error: `Cannot deactivate player "${player.name}" because they are part of active auction "${activeAuction.name}" (${activeAuction.roomCode})`
        });
      }
    }

    player.isActive = isActive;
    await player.save();

    res.json(player);
  } catch (error) {
    next(error);
  }
});

// Delete a player (Admin only) - Safe deletion
router.delete('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const player = await Player.findById(req.params.id);
    if (!player) {
      return res.status(404).json({ error: 'Player not found' });
    }

    // 1. Check if associated with an active auction
    const activeAuction = await Auction.findOne({
      status: { $in: ['setup', 'live', 'paused', 'blocked'] },
      'players.playerId': player._id
    }).select('name roomCode status');

    if (activeAuction) {
      return res.status(409).json({
        error: `Cannot delete player "${player.name}" because they are part of active auction "${activeAuction.name}" (${activeAuction.roomCode}). Complete or remove them from the auction first.`
      });
    }

    // 2. Check if associated with any completed past auction
    const pastAuction = await Auction.findOne({
      status: 'completed',
      'players.playerId': player._id
    }).select('name roomCode');

    if (pastAuction) {
      return res.status(409).json({
        error: `Cannot permanently delete player "${player.name}" because they have historical records in completed auction "${pastAuction.name}" (${pastAuction.roomCode}). Deactivate the player instead to preserve past records.`
      });
    }

    await Player.findByIdAndDelete(player._id);

    res.json({
      success: true,
      message: `Player "${player.name}" deleted successfully`,
      deletedPlayerId: player._id
    });
  } catch (error) {
    next(error);
  }
});

export default router;
