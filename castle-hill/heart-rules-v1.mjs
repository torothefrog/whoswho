import { inBlast } from './flock-rules-v1.mjs';

export const HEART_MS = 2000;
export const HEART_RADIUS = 9;
export const newHeartState = () => ({ id: 0, until: 0, points: 0, scored: false });

// Only the host applies a guest's event. Retransmissions cannot score twice.
export function acceptHeart(state, event, { now, x, z, creeperPresent, guestActive }) {
  if (!event || event[0] <= state.id || now < state.until || !guestActive) return state;
  const [id, atX, atZ] = event;
  const scored = creeperPresent && inBlast(x, z, atX, atZ, HEART_RADIUS);
  return { id, until: now + HEART_MS, points: state.points + Number(scored), scored };
}

export function packHeart(state, now) {
  return [state.id, Math.max(0, Math.ceil(state.until - now)), state.points, state.scored];
}
