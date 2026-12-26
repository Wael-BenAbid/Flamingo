import { describe, expect, it } from 'vitest';
import gradle from '../../../FlamingoAndroid/app/build.gradle.kts?raw';
import xcode from '../../../FlamingoiOS/FlamingoiOS.xcodeproj/project.pbxproj?raw';
import { APP_VERSIONS, latestBuild, versionName } from './appVersions';

const read = (text: string, pattern: RegExp) => text.match(pattern)?.[1] ?? '';

describe('versions of the mobile apps', () => {
  it('lists the current Android app', () => {
    expect(APP_VERSIONS.android.slice(-1)[0]).toEqual({
      name: read(gradle, /versionName = "([^"]+)"/), build: Number(read(gradle, /versionCode = (\d+)/)),
    });
  });

  it('lists the current iPhone app', () => {
    expect(APP_VERSIONS.ios.slice(-1)[0]).toEqual({
      name: read(xcode, /MARKETING_VERSION = ([\d.]+);/), build: Number(read(xcode, /CURRENT_PROJECT_VERSION = (\d+);/)),
    });
  });

  it('names a version from its internal number', () => {
    expect(versionName('android', latestBuild('android'))).toBe(APP_VERSIONS.android.slice(-1)[0].name);
    expect(versionName('android', 99)).toBe('n° 99');
  });
});
