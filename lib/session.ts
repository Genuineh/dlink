import type { Credentials } from './types';

const secrets = new Map<string, Credentials>();

/** VNC passwords live in memory for this app session only. */
export function getCredentials(profileId: string): Credentials | undefined {
  return secrets.get(profileId);
}

export function setCredentials(profileId: string, credentials: Credentials): void {
  secrets.set(profileId, credentials);
}

export function clearCredentials(profileId: string): void {
  secrets.delete(profileId);
}

export function clearAllCredentials(): void {
  secrets.clear();
}
