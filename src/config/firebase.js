
import fs from 'node:fs';
import admin from 'firebase-admin';

function parseServiceAccount(rawConfig) {
  if (!rawConfig || typeof rawConfig !== 'string') {
    return null;
  }

  let trimmed = rawConfig.trim();
  if (!trimmed) {
    return null;
  }

  // Strip single or double quotes around JSON if present
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }

  // 1. Direct JSON string
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed.private_key && typeof parsed.private_key === 'string') {
        parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
      }
      return parsed;
    } catch {
      throw new Error('Failed to parse FIREBASE_SERVICE_ACCOUNT_JSON as JSON');
    }
  }

  // 2. Base64-encoded JSON string
  try {
    const decoded = Buffer.from(trimmed, 'base64').toString('utf8').trim();
    if (decoded.startsWith('{') && decoded.endsWith('}')) {
      const parsed = JSON.parse(decoded);
      if (parsed.private_key && typeof parsed.private_key === 'string') {
        parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
      }
      return parsed;
    }
  } catch {
    // Continue to check file path
  }

  // 3. File path to JSON file
  try {
    if (fs.existsSync(trimmed)) {
      const fileContent = fs.readFileSync(trimmed, 'utf8');
      const parsed = JSON.parse(fileContent);
      if (parsed.private_key && typeof parsed.private_key === 'string') {
        parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
      }
      return parsed;
    }
  } catch (err) {
    throw new Error(`Failed to read service account file from path: ${err.message}`);
  }

  throw new Error(
    'FIREBASE_SERVICE_ACCOUNT_JSON could not be parsed as JSON, base64 JSON, or an existing file path'
  );
}

function getFirebaseAdmin() {
  if (admin.apps.length > 0) {
    return admin;
  }

  const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const useAppDefault =
    process.env.USE_APPLICATION_DEFAULT_CREDENTIALS === 'true' ||
    Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS);

  if (serviceAccountRaw) {
    try {
      const serviceAccount = parseServiceAccount(serviceAccountRaw);
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId: serviceAccount.project_id || process.env.GOOGLE_CLOUD_PROJECT
      });
      return admin;
    } catch (error) {
      console.error('Firebase Admin initialization error:', error.message);
      throw new Error('Firebase Admin initialization failed: invalid service account configuration');
    }
  }

  if (useAppDefault) {
    try {
      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        projectId: process.env.GOOGLE_CLOUD_PROJECT
      });
      return admin;
    } catch (error) {
      console.error('Firebase Admin application default credentials error:', error.message);
      throw new Error('Firebase Admin initialization failed: application default credentials error');
    }
  }

  throw new Error(
    'Firebase Admin SDK is not configured. Provide FIREBASE_SERVICE_ACCOUNT_JSON in environment or configure GOOGLE_APPLICATION_CREDENTIALS.'
  );
}

export { getFirebaseAdmin, parseServiceAccount };

