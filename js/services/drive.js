/**
 * drive.js — Google Drive integration stub
 * Integration point ready; credentials configured separately in Google Cloud Console.
 * See README for setup instructions.
 */

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const FILE_NAME = 'liev_backup.json';

let _accessToken = null;
let _lastBackup = null;
let _pendingTimer = null;

// Set your Google Cloud OAuth client ID here after configuring in Cloud Console
const CLIENT_ID = '__GOOGLE_CLIENT_ID__'; // replace before deploy

export function isDriveConfigured() {
  return CLIENT_ID !== '__GOOGLE_CLIENT_ID__';
}

export async function signInWithGoogle() {
  if (!isDriveConfigured()) {
    console.warn('[Drive] CLIENT_ID not configured');
    return false;
  }
  return new Promise((resolve) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: DRIVE_SCOPE,
      callback: (response) => {
        if (response.access_token) {
          _accessToken = response.access_token;
          resolve(true);
        } else {
          resolve(false);
        }
      },
    });
    client.requestAccessToken();
  });
}

export function isSignedIn() {
  return !!_accessToken;
}

export function getLastBackupTime() {
  return _lastBackup;
}

async function findBackupFile() {
  if (!_accessToken) return null;
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=name='${FILE_NAME}'`,
    { headers: { Authorization: `Bearer ${_accessToken}` } }
  );
  const data = await res.json();
  return data.files?.[0]?.id || null;
}

export async function backupToDrive(exportData) {
  if (!_accessToken) return false;
  try {
    const json = JSON.stringify(exportData, null, 2);
    const existingId = await findBackupFile();
    const url = existingId
      ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=media`
      : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`;

    if (!existingId) {
      const meta = JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'] });
      const form = new FormData();
      form.append('metadata', new Blob([meta], { type: 'application/json' }));
      form.append('file', new Blob([json], { type: 'application/json' }));
      await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${_accessToken}` }, body: form });
    } else {
      await fetch(url, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${_accessToken}`, 'Content-Type': 'application/json' },
        body: json,
      });
    }

    _lastBackup = new Date();
    return true;
  } catch (e) {
    console.error('[Drive] Backup failed', e);
    return false;
  }
}

export async function restoreFromDrive() {
  if (!_accessToken) return null;
  try {
    const fileId = await findBackupFile();
    if (!fileId) return null;
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
      { headers: { Authorization: `Bearer ${_accessToken}` } }
    );
    return await res.json();
  } catch (e) {
    console.error('[Drive] Restore failed', e);
    return null;
  }
}

// Schedule backup: 2-3 minutes after last change
export function scheduleBackup(exportFn) {
  if (!_accessToken) return;
  if (_pendingTimer) clearTimeout(_pendingTimer);
  _pendingTimer = setTimeout(async () => {
    const data = await exportFn();
    await backupToDrive(data);
  }, 2.5 * 60 * 1000);
}
