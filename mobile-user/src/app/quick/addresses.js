import { Redirect } from "expo-router";

// The app has one address page; the web grocery copy does the same job.
export default function Screen() {
  return <Redirect href="/address-selector?from=/quick" />;
}
