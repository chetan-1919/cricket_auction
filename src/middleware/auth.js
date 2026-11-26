
import { getFirebaseAdmin } from '../config/firebase.js';
import User from '../models/User.js';

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ')
    ? header.slice(7)
    : null;

  // 1. Firebase authentication takes priority
  if (token) {
    try {
      const decoded = await getFirebaseAdmin()
        .auth()
        .verifyIdToken(token);

      if (!decoded.email) {
        return res.status(401).json({
          error: 'Email address is required'
        });
      }

      const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
      const userEmail = (decoded.email || '').trim().toLowerCase();
      const isVerifiedAdmin = Boolean(
        adminEmail &&
        userEmail === adminEmail &&
        decoded.email_verified === true
      );

      const updateDoc = {
        $set: {
          email: userEmail,
          name: decoded.name || '',
          photoURL: decoded.picture || ''
        }
      };

      if (isVerifiedAdmin) {
        updateDoc.$set.role = 'admin';
      } else {
        updateDoc.$setOnInsert = {
          role: 'spectator'
        };
      }

      const user = await User.findOneAndUpdate(
        { firebaseUid: decoded.uid },
        updateDoc,
        {
          new: true,
          upsert: true,
          runValidators: true
        }
      );

      if (!user.isActive) {
        return res.status(403).json({
          error: 'Your account is disabled'
        });
      }

      req.user = {
        uid: user.firebaseUid,
        email: user.email,
        role: user.role,
        name: user.name
      };

      return next();

    } catch (error) {
      console.error('Firebase authentication error:', error.message);

      return res.status(401).json({
        error: 'Invalid or expired authentication token'
      });
    }
  }

  // 2. Development authentication fallback
  const isDevAuthEnabled =
    process.env.NODE_ENV !== 'production' &&
    process.env.DEV_AUTH === 'true';

  if (isDevAuthEnabled) {
    const uid = req.headers['x-dev-user-id'];
    const role = req.headers['x-dev-role'];

    if (uid && ['admin', 'captain', 'spectator'].includes(role)) {
      req.user = {
        uid: String(uid),
        role: String(role),
        email: `${uid}@dev.local`,
        name: `Dev User (${role})`
      };

      return next();
    }

    return res.status(401).json({
      error: 'Authentication required'
    });
  }

  return res.status(401).json({
    error: 'Authentication required'
  });
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required'
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Insufficient permissions'
      });
    }

    next();
  };
}
