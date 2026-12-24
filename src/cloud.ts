import { Dexie, type Table } from 'dexie';
import dexieCloud, { type DexieCloudTable } from 'dexie-cloud-addon';
import type { Session, SetLog } from './types';

/** Public, not a secret: the sync database's address (only whitelisted origins may use it). */
export const CLOUD_URL = 'https://zhen328xx.dexie.cloud';
export const TEAM = 'ppl-team';

/** One finished workout of one person, shared with their training partners. */
export interface CloudWorkout {
  id: string;            // = local Session.shareKey
  realmId: string;
  owner?: string;
  person: string;        // cloud user id (email) whose workout this is
  personName: string;
  session: Omit<Session, 'id' | 'partnerId' | 'linkedTo' | 'origin' | 'shareKey' | 'syncHash' | 'cloudSeen'>;
  sets: Omit<SetLog, 'id' | 'sessionId'>[];
  hash: string;
  updatedAt: number;
}
export interface TeamRealm { realmId: string; name: string; represents?: string; owner?: string; ownerName?: string }
export interface TeamMember { id?: string; realmId: string; userId?: string; email?: string; name?: string; invite?: boolean; accepted?: Date; rejected?: Date; permissions?: { manage?: '*' | string[] } }

export const cloud = new Dexie(import.meta.env.VITE_PREVIEW ? 'ppl-sync-preview' : 'ppl-sync', { addons: [dexieCloud] }) as Dexie & {
  workouts: DexieCloudTable<CloudWorkout, 'id'>;
  realms: Table<TeamRealm, string>;
  members: Table<TeamMember, string>;
};
cloud.version(1).stores({
  workouts: 'id, realmId, person',
  realms: '@realmId',
  members: '@id, [realmId+email]',
  roles: '[realmId+name]',
});
cloud.cloud.configure({
  databaseUrl: CLOUD_URL,
  requireAuth: false,
  customLoginGui: true,
  socialAuth: false,
  tryUseServiceWorker: false,
});

export const meId = () => (cloud.cloud.currentUser.value?.isLoggedIn ? cloud.cloud.currentUserId : null);
