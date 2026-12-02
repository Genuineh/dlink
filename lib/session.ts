import type { Credentials } from './types';

const secrets = new Map<string, Credentials>();
const machineSecrets = new Map<string, Credentials>();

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
  machineSecrets.clear();
}

/** DLink gateway access credentials, kept only for this app session. */
export function getMachineCredentials(machineId: string): Credentials | undefined {
  return machineSecrets.get(machineId);
}

export function setMachineCredentials(machineId: string, credentials: Credentials): void {
  machineSecrets.set(machineId, credentials);
}

export function clearMachineCredentials(machineId: string): void {
  machineSecrets.delete(machineId);
}
