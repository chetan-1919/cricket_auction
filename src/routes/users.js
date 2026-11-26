
import { Router } from 'express';
import User from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

// Register/update the currently logged-in user in MongoDB
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    let user = await User.findOne({
      firebaseUid: req.user.uid
    }).select('firebaseUid name email photoURL role isActive');

    // In dev mode with dev headers, ensure user document exists in MongoDB
    if (!user && process.env.NODE_ENV !== 'production' && process.env.DEV_AUTH === 'true') {
      user = await User.findOneAndUpdate(
        { firebaseUid: req.user.uid },
        {
          $setOnInsert: {
            firebaseUid: req.user.uid,
            email: req.user.email || `${req.user.uid}@dev.local`,
            name: req.user.name || `Dev User (${req.user.role})`,
            role: req.user.role || 'spectator',
            isActive: true
          }
        },
        { new: true, upsert: true }
      ).select('firebaseUid name email photoURL role isActive');
    }

    if (!user) {
      return res.status(404).json({
        error: 'User profile not found'
      });
    }

    res.json(user);
  } catch (error) {
    next(error);
  }
});

// Admin: get registered users for captain selection
router.get('/', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const users = await User.find({
      isActive: true,
      role: { $in: ['captain', 'spectator', 'admin'] }
    })
      .select('firebaseUid name email role')
      .sort({ name: 1 });

    res.json(users);
  } catch (error) {
    next(error);
  }
});

export default router;
