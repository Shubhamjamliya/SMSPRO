// Background tasks must be defined when the bundle loads, before the router —
// the radar ping can wake the app with no screen to render.
import "./src/lib/radarBeacon";
import "expo-router/entry";
