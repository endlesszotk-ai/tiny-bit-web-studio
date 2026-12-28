/**
 * The demo's drawn map: an invented grid town around the sample shop.
 *
 * New for the demo (not in the real app). The real checkout shows OpenStreetMap
 * tiles and asks Google Maps for the road distance; the demo draws its own map
 * (components/DemoPinMap.tsx) and measures distance along its grid of streets,
 * so nothing is fetched from the network. Street names and addresses are made up.
 */

export type MapPoint = { lat: number; lng: number };
export type MapPixel = { x: number; y: number };

/** The drawn map is MAP_SIZE_PX × MAP_SIZE_PX pixels; one pixel is METERS_PER_PX metres. */
export const MAP_SIZE_PX = 1200;
export const METERS_PER_PX = 3;
/** Streets every STREET_GAP_PX pixels (300 m); every third one is a main road. */
export const STREET_GAP_PX = 100;
export const MAIN_ROAD_EVERY = 3;

/**
 * Where the drawn map sits on the globe. The real checkout's own fallback map
 * centre (central Bangkok) is used so pasted coordinates and Plus Codes look
 * like the real thing; the sample shop is not a real place.
 */
export const MAP_CENTER: MapPoint = { lat: 13.7563, lng: 100.5018 };
/** The sample shop sits at the crossing in the middle of the map. */
export const SHOP_PIXEL: MapPixel = { x: MAP_SIZE_PX / 2, y: MAP_SIZE_PX / 2 };

const METERS_PER_DEG_LAT = 110_574;
const METERS_PER_DEG_LNG = 111_320 * Math.cos((MAP_CENTER.lat * Math.PI) / 180);

const round6 = (n: number) => Number(n.toFixed(6));

export function pixelToPoint(pixel: MapPixel): MapPoint {
  const dxMeters = (pixel.x - SHOP_PIXEL.x) * METERS_PER_PX;
  const dyMeters = (pixel.y - SHOP_PIXEL.y) * METERS_PER_PX;
  return {
    lat: round6(MAP_CENTER.lat - dyMeters / METERS_PER_DEG_LAT),
    lng: round6(MAP_CENTER.lng + dxMeters / METERS_PER_DEG_LNG),
  };
}

export function pointToPixel(point: MapPoint): MapPixel {
  return {
    x: SHOP_PIXEL.x + ((point.lng - MAP_CENTER.lng) * METERS_PER_DEG_LNG) / METERS_PER_PX,
    y: SHOP_PIXEL.y - ((point.lat - MAP_CENTER.lat) * METERS_PER_DEG_LAT) / METERS_PER_PX,
  };
}

export function clampPixel(pixel: MapPixel): MapPixel {
  const clamp = (n: number) => Math.min(MAP_SIZE_PX, Math.max(0, n));
  return { x: clamp(pixel.x), y: clamp(pixel.y) };
}

/** True when the point lies on the drawn map (the only place the demo can deliver to). */
export function isInSampleArea(point: MapPoint): boolean {
  const p = pointToPixel(point);
  return p.x >= 0 && p.x <= MAP_SIZE_PX && p.y >= 0 && p.y <= MAP_SIZE_PX;
}

export const SHOP_POINT: MapPoint = pixelToPoint(SHOP_PIXEL);

/**
 * Road distance on the drawn grid town, in metres: the streets run east-west
 * and north-south, so the way along them is the sum of the two legs (from the
 * pin to the nearest street, then along the streets to the shop's crossing).
 * Null when either point is off the map. Stands in for the real road-distance
 * provider (Google Maps Routes), which never uses a straight line.
 */
export function sampleRoadDistanceMeters(from: MapPoint, to: MapPoint): number | null {
  if (!isInSampleArea(from) || !isInSampleArea(to)) return null;
  const a = pointToPixel(from);
  const b = pointToPixel(to);
  return Math.round((Math.abs(a.x - b.x) + Math.abs(a.y - b.y)) * METERS_PER_PX);
}

/** Street names, west to east (vertical) and north to south (horizontal). */
export function streetName(index: number, direction: "vertical" | "horizontal"): string {
  if (index % MAIN_ROAD_EVERY === 0) {
    const n = index / MAIN_ROAD_EVERY;
    return direction === "vertical" ? `ถนนจำลอง ${n}` : `ถนนเดโม่ ${n}`;
  }
  return direction === "vertical" ? `ซอยตัวอย่าง ${index}` : `ซอยทดลอง ${index}`;
}

/**
 * A made-up address for a pin (stands in for the real reverse geocoder, which
 * asks OpenStreetMap Nominatim). Null off the map.
 */
export function sampleAddressFor(point: MapPoint): string | null {
  if (!isInSampleArea(point)) return null;
  const p = pointToPixel(point);
  const col = Math.round(p.x / STREET_GAP_PX);
  const row = Math.round(p.y / STREET_GAP_PX);
  const nearVertical = Math.abs(p.x - col * STREET_GAP_PX) <= Math.abs(p.y - row * STREET_GAP_PX);
  const street = nearVertical ? streetName(col, "vertical") : streetName(row, "horizontal");
  const district = p.x < SHOP_PIXEL.x ? (p.y < SHOP_PIXEL.y ? "แขวงตัวอย่างเหนือ" : "แขวงตัวอย่างใต้") : p.y < SHOP_PIXEL.y ? "แขวงจำลองเหนือ" : "แขวงจำลองใต้";
  return `${street} ${district} เขตเดโม่ (ที่อยู่จำลอง)`;
}

/** Where "use my current location" puts the pin in the demo: a sample spot, not the device's location. */
export const SAMPLE_CURRENT_LOCATION: MapPoint = pixelToPoint({ x: 760, y: 470 });
