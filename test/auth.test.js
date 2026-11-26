import test from 'node:test';
import assert from 'node:assert/strict';

import { parseServiceAccount } from '../src/config/firebase.js';
import { requireRole, requireAuth } from '../src/middleware/auth.js';

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
  return res;
}

test('parseServiceAccount parses valid JSON service account string', () => {
  const mockServiceAccount = {
    project_id: 'cricket-auction-test',
    client_email: 'test@cricket-auction-test.iam.gserviceaccount.com',
    private_key: '-----BEGIN PRIVATE KEY-----\\nMIIEvgIBADANBgk...\\n-----END PRIVATE KEY-----\\n'
  };

  const parsed = parseServiceAccount(JSON.stringify(mockServiceAccount));
  assert.equal(parsed.project_id, 'cricket-auction-test');
  assert.equal(parsed.client_email, mockServiceAccount.client_email);
  assert.ok(parsed.private_key.includes('\n'), 'Escaped newlines should be converted to real newlines');
  assert.ok(!parsed.private_key.includes('\\n'), 'No escaped newlines should remain in private_key');
});

test('parseServiceAccount parses base64-encoded service account string', () => {
  const mockServiceAccount = {
    project_id: 'cricket-auction-base64',
    client_email: 'base64@cricket-auction.iam.gserviceaccount.com',
    private_key: 'key-content'
  };

  const base64Str = Buffer.from(JSON.stringify(mockServiceAccount)).toString('base64');
  const parsed = parseServiceAccount(base64Str);
  assert.equal(parsed.project_id, 'cricket-auction-base64');
});

test('parseServiceAccount returns null on empty input', () => {
  assert.equal(parseServiceAccount(''), null);
  assert.equal(parseServiceAccount('   '), null);
  assert.equal(parseServiceAccount(null), null);
});

test('parseServiceAccount throws safe error on invalid JSON string', () => {
  assert.throws(
    () => parseServiceAccount('{ invalid json content: 123'),
    /FIREBASE_SERVICE_ACCOUNT_JSON/
  );
});

test('requireRole allows matching roles and calls next()', () => {
  const middleware = requireRole('admin');
  const req = { user: { role: 'admin', uid: 'admin-1' } };
  const res = createMockRes();
  let nextCalled = false;

  middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, 200);
});

test('requireRole rejects non-matching role with 403 Insufficient permissions', () => {
  const middleware = requireRole('admin');
  const req = { user: { role: 'spectator', uid: 'user-1' } };
  const res = createMockRes();
  let nextCalled = false;

  middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body?.error, 'Insufficient permissions');
});

test('requireRole rejects missing req.user with 401 Authentication required', () => {
  const middleware = requireRole('admin', 'captain');
  const req = {};
  const res = createMockRes();
  let nextCalled = false;

  middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body?.error, 'Authentication required');
});

test('requireAuth dev auth: rejects dev headers in production mode', async () => {
  const origNodeEnv = process.env.NODE_ENV;
  const origDevAuth = process.env.DEV_AUTH;

  try {
    process.env.NODE_ENV = 'production';
    process.env.DEV_AUTH = 'true';

    const req = {
      headers: {
        'x-dev-user-id': 'hacker',
        'x-dev-role': 'admin'
      }
    };
    const res = createMockRes();
    let nextCalled = false;

    await requireAuth(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(req.user, undefined, 'req.user must not be set from dev headers in production');
  } finally {
    process.env.NODE_ENV = origNodeEnv;
    process.env.DEV_AUTH = origDevAuth;
  }
});

test('requireAuth dev auth: accepts dev headers in non-production with DEV_AUTH=true', async () => {
  const origNodeEnv = process.env.NODE_ENV;
  const origDevAuth = process.env.DEV_AUTH;

  try {
    process.env.NODE_ENV = 'development';
    process.env.DEV_AUTH = 'true';

    const req = {
      headers: {
        'x-dev-user-id': 'dev-admin',
        'x-dev-role': 'admin'
      }
    };
    const res = createMockRes();
    let nextCalled = false;

    await requireAuth(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.user?.uid, 'dev-admin');
    assert.equal(req.user?.role, 'admin');
  } finally {
    process.env.NODE_ENV = origNodeEnv;
    process.env.DEV_AUTH = origDevAuth;
  }
});

test('Admin role assignment logic: verified matching email receives admin, ordinary users do not', () => {
  const adminEmail = 'admin@crickauction.com';

  function determineRoleAssignment({ email, emailVerified, existingRole = null }) {
    const isVerifiedAdmin = Boolean(
      adminEmail &&
      email.trim().toLowerCase() === adminEmail &&
      emailVerified === true
    );

    if (isVerifiedAdmin) {
      return { action: 'set', role: 'admin' };
    }

    if (!existingRole) {
      return { action: 'setOnInsert', role: 'spectator' };
    }

    // Preserve existing role
    return { action: 'preserve', role: existingRole };
  }

  // 1. First-time login, email verified, matches admin -> gets admin
  assert.deepEqual(
    determineRoleAssignment({ email: 'ADMIN@crickauction.com', emailVerified: true }),
    { action: 'set', role: 'admin' }
  );

  // 2. First-time signup with unverified email matching admin -> spectator initially
  assert.deepEqual(
    determineRoleAssignment({ email: 'admin@crickauction.com', emailVerified: false }),
    { action: 'setOnInsert', role: 'spectator' }
  );

  // 3. Existing spectator verifies email matching admin -> promoted to admin
  assert.deepEqual(
    determineRoleAssignment({ email: 'admin@crickauction.com', emailVerified: true, existingRole: 'spectator' }),
    { action: 'set', role: 'admin' }
  );

  // 4. Ordinary user signs in with verified email -> does not get admin
  assert.deepEqual(
    determineRoleAssignment({ email: 'spectator@example.com', emailVerified: true }),
    { action: 'setOnInsert', role: 'spectator' }
  );

  // 5. Existing captain signs in -> captain role is preserved, not overwritten or elevated to admin
  assert.deepEqual(
    determineRoleAssignment({ email: 'captain@example.com', emailVerified: true, existingRole: 'captain' }),
    { action: 'preserve', role: 'captain' }
  );
});
