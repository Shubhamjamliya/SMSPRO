// Only the notification bell wiggle used gsap; the native bell animates itself.
const timeline = { to: () => timeline, from: () => timeline, kill() {}, pause() {}, play() {} };
export const gsap = { to: () => timeline, from: () => timeline, fromTo: () => timeline, set() {}, timeline: () => timeline, killTweensOf() {}, context: (fn) => { fn?.(); return { revert() {} }; } };
export default gsap;
