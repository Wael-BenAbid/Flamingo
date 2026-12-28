/**
 * Versions of the Flamingo app (not of the phone's system) that the owner can require.
 * Add a line at each release; appVersions.test.ts fails when one is forgotten.
 */
export interface AppVersion {
  /** Shown on phones and on the Tracking page. */
  name: string;
  /** Internal number compared by firestore.rules. */
  build: number;
}

/** Oldest first. Earlier apps do not say their version: they are refused whatever the choice. */
export const APP_VERSIONS: Record<'android' | 'ios', AppVersion[]> = {
  android: [{ name: '1.2', build: 3 }, { name: '1.3', build: 4 }, { name: '1.4', build: 5 }, { name: '1.5', build: 6 }, { name: '1.6', build: 7 }, { name: '1.7', build: 8 }, { name: '1.8', build: 9 }, { name: '1.9', build: 10 }],
  ios: [{ name: '1.1', build: 2 }, { name: '1.2', build: 3 }, { name: '1.3', build: 4 }],
};

export const latestBuild = (platform: 'android' | 'ios') => Math.max(...APP_VERSIONS[platform].map((v) => v.build));

export const versionName = (platform: 'android' | 'ios', build: number) =>
  APP_VERSIONS[platform].find((v) => v.build === build)?.name ?? `n° ${build}`;
