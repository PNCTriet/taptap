export type GeoReading = {
  lat: number;
  lng: number;
  accuracyMeters: number;
};

export type AveragedFix = {
  lat: number;
  lng: number;
  accuracyMeters: number;
  samples: number;
};

export type GeoErrorCode = "unsupported" | "denied" | "unavailable" | "timeout";

export function averageGeoReadings(readings: readonly GeoReading[]): AveragedFix | null {
  const usable = readings.filter(
    (reading) =>
      Number.isFinite(reading.lat) &&
      Number.isFinite(reading.lng) &&
      reading.lat >= -90 &&
      reading.lat <= 90 &&
      reading.lng >= -180 &&
      reading.lng <= 180 &&
      Number.isFinite(reading.accuracyMeters) &&
      reading.accuracyMeters >= 0
  );
  if (usable.length === 0) return null;
  const count = usable.length;
  return {
    lat: usable.reduce((sum, reading) => sum + reading.lat, 0) / count,
    lng: usable.reduce((sum, reading) => sum + reading.lng, 0) / count,
    accuracyMeters: usable.reduce((sum, reading) => sum + reading.accuracyMeters, 0) / count,
    samples: count,
  };
}

function errorCode(error: GeolocationPositionError | { code?: string }): GeoErrorCode {
  if ("code" in error && error.code === "unsupported") return "unsupported";
  const code = typeof error.code === "number" ? error.code : 2;
  if (code === 1) return "denied";
  if (code === 3) return "timeout";
  return "unavailable";
}

function readOnce(timeoutMs: number): Promise<GeoReading> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject({ code: "unsupported" });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracyMeters: position.coords.accuracy,
        });
      },
      (error) => reject(error),
      { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs }
    );
  });
}

/**
 * Takes several GPS fixes in a row and returns however many succeeded.
 * `error` is set when a reading failed. An empty `readings` array means none landed.
 */
export async function collectGeoReadings(
  samples: number,
  options?: {
    timeoutMs?: number;
    pauseMs?: number;
    onProgress?: (done: number, total: number) => void;
  }
): Promise<{ readings: GeoReading[]; error: GeoErrorCode | null }> {
  const total = Math.min(5, Math.max(1, Math.round(samples)));
  const timeoutMs = options?.timeoutMs ?? 8000;
  const pauseMs = options?.pauseMs ?? 350;
  const readings: GeoReading[] = [];
  let error: GeoErrorCode | null = null;

  for (let index = 0; index < total; index += 1) {
    options?.onProgress?.(index, total);
    try {
      readings.push(await readOnce(timeoutMs));
    } catch (caught) {
      error = errorCode(caught as GeolocationPositionError);
      break;
    }
    if (index < total - 1 && pauseMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, pauseMs));
    }
  }

  options?.onProgress?.(readings.length, total);
  return { readings, error: readings.length > 0 && readings.length === total ? null : error };
}
