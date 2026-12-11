/**
 * Whether a contractor wants new work of this kind right now: online and working as that kind.
 * Profiles saved before the switches existed count as online, working as Construction.
 */
export const takingWork = (type) => ({
  isOnline: { $ne: false },
  workMode: type === 'amc' ? 'amc' : { $ne: 'amc' },
});

/** Which switch a package booking falls under; null for a lookup that is not a booking. */
export const workTypeOf = (request) => {
  const segment = request?.package?.segment;
  if (!segment) return null;
  return segment === 'amc' ? 'amc' : 'construction';
};
