/**
 * Server-side Firebase Admin token verifier using static firebase-applet-config.json import.
 * @author developeramjan
 */

import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });

export const adminAuth = getAuth(adminApp);

export async function verifyOptionalBearerToken(
  authHeader: string | undefined,
): Promise<DecodedIdToken | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  try {
    return await adminAuth.verifyIdToken(token);
  } catch (error) {
    console.error('Optional Firebase token verification failed:', error);
    return null;
  }
}
