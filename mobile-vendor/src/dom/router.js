// react-router-dom's hooks and links on Expo Router. App routes use the web's own addresses.
import { useGlobalSearchParams, usePathname } from "expo-router";
import { useCallback, useContext, useEffect, useMemo } from "react";
import { RouteContext } from "./context";
import { A, TextElement } from "./elements";
import { go, resolvePath, stateFor } from "./navigation";

export { RouteContext };

const encode = (params) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) for (const x of Array.isArray(v) ? v : [v]) if (x !== undefined && x !== null) q.append(k, String(x));
  return q.toString();
};

/** Build the route value for the focused screen from Expo Router. */
export function useRouteValue() {
  const pathname = usePathname();
  const all = useGlobalSearchParams();
  const key = JSON.stringify(all);
  return useMemo(() => {
    const { __s, ...params } = JSON.parse(key);
    const parts = new Set(pathname.split("/").map((p) => { try { return decodeURIComponent(p); } catch { return p; } }));
    const query = Object.fromEntries(Object.entries(params).filter(([k, v]) => !(PATH_PARAMS.has(k) && parts.has(String(v)))));
    const search = encode(query);
    return { pathname: pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname, search: search ? `?${search}` : "", hash: "", params, state: stateFor(__s), key: `${pathname}${search}${__s || ""}` };
  }, [pathname, key]);
}
const PATH_PARAMS = new Set(["id", "section", "orderId", "day", "categoryId", "projectId", "requestId", "bookingId", "ticketId", "workerId"]);

const useRoute = () => useContext(RouteContext) || { pathname: "/", search: "", hash: "", params: {}, state: null, key: "root" };

export const useLocation = () => useRoute();
export const useParams = () => useRoute().params;
export function useNavigate() {
  const { pathname } = useRoute();
  return useCallback((to, options) => go(typeof to === "number" ? to : resolvePath(to, pathname), options), [pathname]);
}
export function useSearchParams() {
  const { search, pathname, state } = useRoute();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const set = useCallback((next, options = {}) => {
    const value = typeof next === "function" ? next(new URLSearchParams(search)) : next;
    const q = value instanceof URLSearchParams ? value.toString() : typeof value === "string" ? value : encode(value || {});
    go(`${pathname}${q ? `?${q}` : ""}`, { replace: true, state: options.state ?? state ?? undefined });
  }, [pathname, search, state]);
  return [params, set];
}
export const useNavigationType = () => "PUSH";

export function Navigate({ to, replace = true, state }) {
  const navigate = useNavigate();
  const target = typeof to === "string" ? to : JSON.stringify(to);
  useEffect(() => {
    navigate(to, { replace, state });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- target stands in for `to`
  }, [target]);
  return null;
}

export const matchPath = (pattern, pathname) => {
  const { path, end = true } = typeof pattern === "string" ? { path: pattern } : pattern;
  const re = new RegExp(`^${path.replace(/\/$/, "").replace(/:[^/]+/g, "([^/]+)").replace(/\*$/, ".*")}${end ? "/?$" : "(/|$)"}`);
  return re.test(pathname) ? { pathname } : null;
};

export const Link = Object.assign(function Link({ to, replace, state, onClick, children, ...props }) {
  const navigate = useNavigate();
  return <TextElement tag="a" {...props} onClick={(e) => { onClick?.(e); if (!e?.defaultPrevented) navigate(to, { replace, state }); }}>{children}</TextElement>;
}, { $inline: "text", displayName: "Link" });

export function NavLink({ to, end, className, children, ...props }) {
  const { pathname } = useRoute();
  const isActive = Boolean(matchPath({ path: typeof to === "string" ? to.split("?")[0] : to.pathname, end: Boolean(end) }, pathname));
  return <Link to={to} {...props} className={typeof className === "function" ? className({ isActive, isPending: false }) : className}>{typeof children === "function" ? children({ isActive }) : children}</Link>;
}
/** Nested pages come from the Expo Router folders, so a layout renders its child screen as `children`. */
export const Outlet = () => null;
export { A };
