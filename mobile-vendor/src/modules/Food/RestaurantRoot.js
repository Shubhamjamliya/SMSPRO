// @native
import { useEffect } from "react";
import { loadBusinessSettings, setAppType } from "@/modules/common/utils/businessSettings";
import RoleStack from "@/shell/RoleStack";
export default function RestaurantRoot() {
  useEffect(() => {
    setAppType("restaurant");
    loadBusinessSettings().catch(() => {});
  }, []);
  return <RoleStack theme="partner-auth" />;
}
