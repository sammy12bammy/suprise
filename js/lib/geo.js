// Pure geo math. No three.js imports so it can be unit-tested in Node.
// Vectors are plain [x, y, z] arrays on a unit sphere unless noted.
//
// Convention: y = north pole, longitude 0 faces +z, east is +x.
// (So a globe rotated by yaw = -lng puts that longitude facing a camera on +z.)

export const EARTH_RADIUS_KM = 6371.0088; // IUGG mean radius
export const KM_PER_MILE = 1.609344;

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

export function latLngToVec3(lat, lng, r = 1) {
  const phi = lat * D2R;
  const lam = lng * D2R;
  const c = Math.cos(phi);
  return [r * c * Math.sin(lam), r * Math.sin(phi), r * c * Math.cos(lam)];
}

export function vec3ToLatLng(v) {
  const [x, y, z] = normalize(v);
  return { lat: Math.asin(Math.max(-1, Math.min(1, y))) * R2D, lng: Math.atan2(x, z) * R2D };
}

/** Great-circle distance in km (haversine formula). */
export function haversineKm(a, b) {
  const dLat = (b.lat - a.lat) * D2R;
  const dLng = (b.lng - a.lng) * D2R;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function length(v) {
  return Math.hypot(v[0], v[1], v[2]);
}

export function normalize(v) {
  const l = length(v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** Central angle between two unit vectors, robust for tiny and near-antipodal angles. */
export function centralAngle(a, b) {
  return Math.atan2(length(cross(a, b)), dot(a, b));
}

/** Spherical linear interpolation between unit vectors a and b (omega = centralAngle(a, b)). */
export function slerp(a, b, t, omega = centralAngle(a, b)) {
  const s = Math.sin(omega);
  if (s < 1e-6) return normalize([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
  const wa = Math.sin((1 - t) * omega) / s;
  const wb = Math.sin(t * omega) / s;
  return [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb];
}

/**
 * Point on a flight arc: slerp along the great circle, lifted by 1 + h·sin(πt).
 * The same function places the arc, its particles (mirrored in GLSL), and the plane,
 * so "t" is exactly the fraction of great-circle distance covered.
 */
export function arcPoint(a, b, t, h, omega = centralAngle(a, b)) {
  const p = slerp(a, b, t, omega);
  const k = 1 + h * Math.sin(Math.PI * t);
  return [p[0] * k, p[1] * k, p[2] * k];
}

/** Unit tangent of the arc at t (finite difference, direction of travel). */
export function arcTangent(a, b, t, h, omega = centralAngle(a, b), eps = 1e-3) {
  const t0 = Math.max(0, Math.min(1 - eps, t));
  const p0 = arcPoint(a, b, t0, h, omega);
  const p1 = arcPoint(a, b, t0 + eps, h, omega);
  return normalize([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]);
}

/** Arc altitude factor that looks good for a given separation (radians). */
export function arcHeightFor(omega) {
  return 0.08 + 0.16 * Math.min(1, omega / 1.6);
}
