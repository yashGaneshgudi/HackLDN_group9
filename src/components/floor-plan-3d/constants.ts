export const WALL_HEIGHT = 2.6;
export const WALL_THICKNESS = 0.12;
export const FLOOR_Y = 0;
export const M_TO_3D = 1.8;
export const FLOOR_BLOCK_GAP = 5;
/** Snap wall endpoints within this distance (metres) so corners/T-junctions connect. */
export const SNAP_TOLERANCE = 0.12;

export const ROOM_COLORS: Record<string, string> = {
  bedroom: "#c9b8f8",
  bathroom: "#8ee4c0",
  bath: "#8ee4c0",
  wc: "#8ee4c0",
  kitchen: "#f5dfa0",
  lounge: "#b3ddf5",
  living: "#b3ddf5",
  hallway: "#e2e8f0",
  hall: "#e2e8f0",
  landing: "#e2e8f0",
  dining: "#fcd9a0",
  utility: "#e0e7ff",
  cupboard: "#d4d4d8",
  store: "#d4d4d8",
};
