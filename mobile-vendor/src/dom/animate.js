// The web's CSS animations (spin, pulse, ping, bounce, fade and slide-ins).
import { useEffect, useState } from "react";
import { Animated, Easing } from "react-native";

const LOOPS = {
  spin: [1000, (v) => ({ transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] })],
  pulse: [2000, (v) => ({ opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.5, 1] }) })],
  ping: [1000, (v) => ({ opacity: v.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 0, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 2, 2] }) }] })],
  bounce: [1000, (v) => ({ transform: [{ translateY: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-4, 0, -4] }) }] })],
};
LOOPS["bounce-short"] = LOOPS.bounce;
LOOPS.floating = [6000, (v) => ({ transform: [{ translateY: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -15, 0] }) }] })];
const ENTER = {
  zoom: (v) => ({ opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) }] }),
  "slide-up": (v) => ({ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }),
  "slide-left": (v) => ({ opacity: v, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }),
  fade: (v) => ({ opacity: v }),
};
ENTER["slide-in-bottom"] = ENTER["fade-in-up"] = ENTER["slide-up"];

export const loopStyle = (name, v) => LOOPS[name]?.[1](v);

export function useLoop(name) {
  const [v] = useState(() => new Animated.Value(0));
  const loop = LOOPS[name];
  useEffect(() => {
    const run = loop
      ? Animated.loop(Animated.timing(v, { toValue: 1, duration: loop[0], easing: Easing.linear, useNativeDriver: true }))
      : Animated.timing(v, { toValue: 1, duration: 220, easing: Easing.out(Easing.ease), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [loop, v]);
  return loop ? loop[1](v) : (ENTER[name] || ENTER.fade)(v);
}

export function Animate({ name, style, children, nodeRef }) {
  const motion = useLoop(name);
  return <Animated.View ref={nodeRef} style={[style, motion]}>{children}</Animated.View>;
}
