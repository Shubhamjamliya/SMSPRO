// Waiting on admin approval; refreshing re-reads the profile so the gate can move the provider on.
import { useCallback, useState } from "react";
import { useAuth } from "../../../context/AuthContext";
import sp from "../../../api/serviceProvider";
import { SPPendingScreen } from "../../../screens/serviceProvider/SPAuthScreens";

export default function ServiceProviderPending() {
  const { setUser } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const me = await sp.getProfile();
      if (me) setUser(me);
    } catch {
      // Keep the pending screen; the next pull retries.
    } finally {
      setRefreshing(false);
    }
  }, [setUser]);
  return <SPPendingScreen refreshing={refreshing} onRefresh={onRefresh} />;
}
