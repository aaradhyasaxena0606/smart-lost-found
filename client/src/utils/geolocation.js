/**
 * Browser geolocation helpers shared by the report forms and item filters.
 *
 * Location is requested only after an explicit user action. Coordinates are
 * returned as a plain { latitude, longitude, accuracy } object so callers can
 * store them in the existing form and filter fields without a new data model.
 */

const GEOLOCATION_OPTIONS = {
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 0,
};

export function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject({ code: 'unsupported' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
      },
      (error) => reject(error),
      GEOLOCATION_OPTIONS,
    );
  });
}

/** Six decimal places is roughly 0.1 m, the same precision the API stores. */
export function formatCoordinate(value) {
  return Number(value).toFixed(6);
}

export function formatAccuracy(accuracy) {
  if (accuracy === null || accuracy === undefined || !Number.isFinite(Number(accuracy))) return null;
  return `±${Math.round(Number(accuracy))} m`;
}

export function geolocationErrorMessage(error, fallback) {
  switch (error?.code) {
    case 1:
      return 'Location permission was denied. Allow location access in your browser, or enter the coordinates manually.';
    case 2:
      return 'Your current location is unavailable. Check that location services are enabled, or enter the coordinates manually.';
    case 3:
      return 'Location detection timed out. Try again, or enter the coordinates manually.';
    case 'unsupported':
      return 'This browser does not support location detection. Enter the coordinates manually.';
    default:
      return fallback ?? 'Could not detect your current location. Enter the coordinates manually instead.';
  }
}

export default getCurrentPosition;
