/** Northern Tunisia, where the sun is highest at 12:20 legal time. */
const LATITUDE = 36.8;
const SOLAR_NOON = 12.33;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Sunrise and sunset, in hours of the day. Right to about a quarter of an hour. */
export function sunTimes(date: Date) {
  const day = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / 86_400_000);
  const tilt = radians(-23.44) * Math.cos((2 * Math.PI * (day + 10)) / 365);
  const latitude = radians(LATITUDE);
  const angle = Math.acos((Math.sin(radians(-0.83)) - Math.sin(latitude) * Math.sin(tilt)) / (Math.cos(latitude) * Math.cos(tilt)));
  const halfDay = angle * (12 / Math.PI);
  return { sunrise: SOLAR_NOON - halfDay, sunset: SOLAR_NOON + halfDay };
}

export type Sky = 'dawn' | 'day' | 'dusk' | 'night';

/** Sky of the moment, and how far the sun or the moon has travelled (0 rises, 1 sets). */
export function skyAt(date: Date): { sky: Sky; progress: number } {
  const { sunrise, sunset } = sunTimes(date);
  const hour = date.getHours() + date.getMinutes() / 60;
  if (hour < sunrise - 0.5 || hour >= sunset + 0.5) {
    return { sky: 'night', progress: ((hour - sunset + 24) % 24) / (24 - (sunset - sunrise)) };
  }
  return {
    sky: hour < sunrise + 1 ? 'dawn' : hour >= sunset - 1 ? 'dusk' : 'day',
    progress: Math.min(1, Math.max(0, (hour - sunrise) / (sunset - sunrise))),
  };
}
