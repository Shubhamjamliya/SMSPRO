// A route that only sends on to another page, like the web's <Navigate replace>.
import { Navigate } from "@/dom/router";
import { screen } from "./screen";
export const redirect = (to) => screen(function Redirect() { return <Navigate to={to} replace />; }, { scroll: false });
