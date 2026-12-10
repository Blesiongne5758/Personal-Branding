import fs from 'node:fs';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function resolveFirebaseProjectId(): string {
  const envProjectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
    '';
  if (envProjectId) {
    return envProjectId;
  }

  try {
    const configUrl = new URL('../../firebase-applet-config.json', import.meta.url);
    if (fs.existsSync(configUrl)) {
      const parsed = JSON.parse(fs.readFileSync(configUrl, 'utf8')) as {
        projectId?: string;
      };
      if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        return parsed.projectId.trim();
      }
    }
  } catch {
    // Optional local config file may be gitignored in GitHub/CI environments
  }

  return '';
}

const projectId = resolveFirebaseProjectId();

if (!getApps().length) {
  initializeApp(projectId ? { projectId } : undefined);
}

export const FIREBASE_PROJECT_ID = projectId;
export const adminAuth = getAuth();
