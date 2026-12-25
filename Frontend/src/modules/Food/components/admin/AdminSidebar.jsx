import { useState, useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { adminSidebarMenu } from "@food/utils/adminSidebarMenu";
import { quickAdminSidebarMenu } from "@food/utils/quickAdminSidebarMenu";

import { commonAdminSidebarMenu } from "@food/utils/commonAdminSidebarMenu";
import { porterAdminSidebarMenu } from "@/modules/porter/admin/utils/porterAdminSidebarMenu";
import { taxiAdminSidebarMenu } from "@/modules/taxi/admin/utils/taxiAdminSidebarMenu";
import { homeServiceAdminSidebarMenu as serviceProviderAdminSidebarMenu } from "@/modules/homeService/admin/homeServiceAdminSidebarMenu";
import { constructionAdminSidebarMenu } from "@/modules/construction/admin/utils/constructionAdminSidebarMenu";
import { securityAdminSidebarMenu } from "@/modules/security/admin/securityAdminSidebarMenu";
import { amcAdminSidebarMenu } from "@/modules/amc/admin/utils/amcAdminSidebarMenu";
import {
  Search,
  FileText,
  Calendar,
  Clock,
  Receipt,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Link as LinkIcon,
  UtensilsCrossed,
  Building2,
  FolderTree,
  Plus,
  Utensils,
  Megaphone,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  X,
  LayoutDashboard,
  Gift,
  IndianRupee,
  Image,
  Bell,
  MessageSquare,
  Mail,
  Users,
  Wallet,
  Award,
  Truck,
  Car,
  Package,
  CreditCard,
  Settings,
  UserCog,
  User,
  Globe,
  Palette,
  Camera,
  LogIn,
  Database,
  Zap,
  Phone,
  PiggyBank,
  Lock,
  ClipboardCheck,
  ClipboardList,
  CircleHelp,
  MessageCircle,
  Share2,
  Smartphone,
  Monitor,
  Briefcase,
  Ticket,
  UserPlus,
  FolderPlus,
  LayoutGrid,
  QrCode,
  UserCheck,
  ScanLine,
  FileSignature,
  Scale,
  HardHat,
  BarChart3,
  History,
  UserCheck,
  SlidersHorizontal,
  FileCheck,
  Trash2,
  Bike,
  Banknote,
} from "lucide-react";
import { cn } from "@food/utils/utils";
import { Input } from "@food/components/ui/input";
import {
  getCachedSettings,
  loadBusinessSettings,
  getCompanyName,
  getAppLogo,
  getAppFavicon,
  updateBrowserFavicon,
} from "@common/utils/businessSettings";
import { normalizeEnabledModules } from "@common/utils/enabledModules";
import { adminAPI } from "@food/api";
import constructionAdminApi from "@/modules/construction/admin/services/adminApi";
import { getCurrentUser } from "@food/utils/auth";
import { useAuth } from "@core/context/AuthContext";
import {
  extractAdminPermissions,
  extractAdminRoleId,
  fetchAdminRolePermissions,
  getFirstAccessibleAdminPath,
  hasAnyRootAccess,
} from "@food/utils/adminPermissions";

const debugLog = (...args) => {};
const debugWarn = (...args) => {};
const debugError = (...args) => {};

// Default enable-state used before settings load.
const DEFAULT_ENABLED_MODULES = {
  food: true,
  quickCommerce: true,
  porter: true,
  taxi: true,
  serviceProvider: true,
};

// Icon mapping
const iconMap = {
  QrCode,
  UserCheck,
  ScanLine,
  LayoutDashboard,
  UtensilsCrossed,
  Building2,
  FileText,
  Calendar,
  Clock,
  Receipt,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Link: LinkIcon,
  FolderTree,
  Plus,
  Utensils,
  Megaphone,
  Gift,
  IndianRupee,
  Image,
  Bell,
  MessageSquare,
  Mail,
  Users,
  Wallet,
  Award,
  Truck,
  Car,
  Package,
  CreditCard,
  Settings,
  UserCog,
  User,
  Globe,
  Palette,
  Camera,
  LogIn,
  Database,
  Zap,
  Phone,

  PiggyBank,
  Lock,

  ClipboardCheck,
  ClipboardList,
  CircleHelp,
  MessageCircle,
  Share2,
  Smartphone,
  Monitor,
  Briefcase,

  X,
  LayoutGrid,
  Ticket,
  UserPlus,
  FolderPlus,
  FileSignature,
  Scale,
  HardHat,
  BarChart3,
  History,
  UserCheck,
  SlidersHorizontal,
  FileCheck,
  Trash2,
  Bike,
  Banknote,
};

/** Which sidebar entry shows which count from /construction/admin/sidebar-counts. */
const CONSTRUCTION_BADGE_PATHS = {
  "/admin/construction/end-to-end/residential/requests": "residential.requests",
  "/admin/construction/end-to-end/residential/quotations": "residential.quotations",
  "/admin/construction/end-to-end/commercial/requests": "commercial.requests",
  "/admin/construction/end-to-end/commercial/quotations": "commercial.quotations",
  "/admin/construction/budget-friendly/requests": "budget.requests",
  "/admin/construction/budget-friendly/quotations": "budget.quotations",
  "/admin/construction/material-requests": "materials.requests",
  "/admin/construction/disputes": "disputes",
  "/admin/construction/contractors": "contractorApprovals",
  "/admin/construction/payments/contractor": "payoutsDue",
};

/**
 * A quiet "how many there are" count beside an entry (as opposed to the red badge, which means "this
 * needs you"). Contractors: how many can take work now, with the rest in the tooltip.
 */
const CONSTRUCTION_INFO_PATHS = {
  "/admin/construction/contractors": (counts) =>
    counts.contractorsActive === undefined
      ? null
      : {
        value: counts.contractorsActive,
        title: `${counts.contractorsActive} active contractor${counts.contractorsActive === 1 ? "" : "s"}${
          counts.contractorsSuspended ? ` · ${counts.contractorsSuspended} suspended` : ""
        }${counts.contractorApprovals ? ` · ${counts.contractorApprovals} awaiting review` : ""}`,
      },
};

export default function AdminSidebar({
  isOpen = false,
  onClose,
  onCollapseChange,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [badges, setBadges] = useState({});
  // Construction: what is waiting on the office, by sidebar entry (see CONSTRUCTION_BADGE_PATHS).
  const [constructionCounts, setConstructionCounts] = useState({});
  const [enabledModules, setEnabledModules] = useState(() =>
    normalizeEnabledModules(getCachedSettings()?.modules),
  );

  useEffect(() => {
    const fetchBadges = async () => {
      try {
        const res = await adminAPI.getSidebarBadges();
        if (res?.data?.success) {
          setBadges(res.data.counts || {});
        }
      } catch (error) {
        debugError("Error fetching sidebar badges:", error);
      }
    };
    fetchBadges();
    const timer = setInterval(fetchBadges, 60000);
    return () => clearInterval(timer);
  }, []);

  const getBadgeCount = (label = "", path = "") => {
    const l = label.toLowerCase();
    const p = path?.toLowerCase() || "";

    // Construction entries are matched by their exact path.
    const constructionKey = CONSTRUCTION_BADGE_PATHS[path];
    if (constructionKey) return constructionCounts[constructionKey] || 0;

    if (l.includes("menu approval") || l.includes("food approval"))
      return badges.foodApprovals;
    if (l === "menus" || l === "foods") return badges.foods;
    if (l === "restaurants" || l.includes("new joining request"))
      return badges.restaurants;
    if (l.includes("restaurant complaints")) return badges.restaurantComplaints;
    if (p.includes("orders/pending")) return badges.orders;
    if (p.includes("offline-payments")) return badges.offlinePayments;
    if (l.includes("support tickets"))
      return l.includes("delivery")
        ? badges.deliverySupportTickets
        : badges.userSupportTickets;
    if (l.includes("withdrawal"))
      return l.includes("delivery")
        ? badges.deliveryWithdrawals
        : badges.restaurantWithdrawals;
    if (l.includes("emergency help")) return badges.emergencyHelp;
    if (l.includes("earning addon history")) return badges.earningAddons;
    if (l.includes("safety emergency reports")) return badges.safetyReports;
    if (l === "deliveryman" && !p.includes("join-request"))
      return badges.deliveryPartners; // expandable parent
    if (l.includes("join request") || p.includes("join-request"))
      return badges.deliveryPartners;
    return 0;
  };
  const [logoUrl, setLogoUrl] = useState(() => getAppLogo("admin"));
  const [faviconUrl, setFaviconUrl] = useState(() => getAppFavicon("admin"));
  const [companyName, setCompanyName] = useState(() => getCompanyName());
  const [logoError, setLogoError] = useState(false);
  const [faviconError, setFaviconError] = useState(false);

  // Load business settings logo
  useEffect(() => {
    const applySettingsLogo = (settings) => {
      const adminLogo = getAppLogo("admin");
      if (adminLogo) {
        setLogoUrl(adminLogo);
        setLogoError(false);
      }
      const adminFav = getAppFavicon("admin");
      if (adminFav) {
        updateBrowserFavicon(adminFav);
        setFaviconUrl(adminFav);
        setFaviconError(false);
      }
      if (settings?.companyName) {
        setCompanyName(settings.companyName);
      }
    };

    const loadLogo = async () => {
      try {
        let cached = getCachedSettings();
        if (cached) applySettingsLogo(cached);

        const settings = await loadBusinessSettings();
        if (settings) applySettingsLogo(settings);
      } catch (error) {
        debugError("Error loading logo:", error);
      }
    };

    loadLogo();
    const timeoutId = setTimeout(loadLogo, 100);

    const handleUpdate = (e) => {
      const settings = e?.detail || getCachedSettings();
      if (settings) {
        applySettingsLogo(settings);
        if (settings.modules) {
          setEnabledModules(normalizeEnabledModules(settings.modules));
        }
      }
    };
    window.addEventListener("businessSettingsUpdated", handleUpdate);

    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener("businessSettingsUpdated", handleUpdate);
    };
  }, []);

  // Get initial states from consolidated admin_sidebar_state
  const getInitialStates = () => {
    try {
      const saved = localStorage.getItem("admin_sidebar_state");
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      debugError("Error loading sidebar state:", e);
    }
    return { isCollapsed: false, expandedSections: {} };
  };

  const [isCollapsed, setIsCollapsed] = useState(
    () => getInitialStates().isCollapsed,
  );
  const [expandedSections, setExpandedSections] = useState(() => {
    const initialState = getInitialStates().expandedSections;
    if (Object.keys(initialState || {}).length > 0) return initialState;

    // Generate defaults if empty
    const state = {};
    adminSidebarMenu.forEach((item) => {
      if (item.type === "section") {
        item.items.forEach((subItem) => {
          if (subItem.type === "expandable") {
            state[subItem.label.toLowerCase().replace(/\s+/g, "")] = false;
          }
        });
      }
    });
    return state;
  });

  // Save states to consolidated localStorage and notify parent
  useEffect(() => {
    try {
      const currentState = JSON.parse(
        localStorage.getItem("admin_sidebar_state") || "{}",
      );
      localStorage.setItem(
        "admin_sidebar_state",
        JSON.stringify({
          ...currentState,
          isCollapsed,
        }),
      );
      if (onCollapseChange) {
        onCollapseChange(isCollapsed);
      }
    } catch (e) {
      debugError("Error saving sidebar collapsed state:", e);
    }
  }, [isCollapsed, onCollapseChange]);

  // Notify parent on initial load
  useEffect(() => {
    if (onCollapseChange) {
      onCollapseChange(isCollapsed);
    }
  }, []);

  const toggleCollapse = () => {
    setIsCollapsed((prev) => !prev);
  };

  const getExpandableSectionKeys = (menuData = []) => {
    const keys = [];
    menuData.forEach((item) => {
      if (item.type === "section" && Array.isArray(item.items)) {
        item.items.forEach((subItem) => {
          if (subItem.type === "expandable" && subItem.label) {
            keys.push(subItem.label.toLowerCase().replace(/\s+/g, ""));
          }
        });
      }
    });
    return keys;
  };

  const isQuickAdmin = location.pathname.startsWith("/admin/quick-commerce");
  const isCommonAdmin = location.pathname.startsWith("/admin/global-settings");
  const isPorterAdmin = location.pathname.startsWith("/admin/porter");
  const isTaxiAdmin = location.pathname.startsWith("/admin/taxi");
  const isServiceProviderAdmin = location.pathname.startsWith("/admin/home-service");
  const isConstructionAdmin = location.pathname.startsWith("/admin/construction");

  // The construction counts refresh every minute, and straight away when the tab is looked at again.
  useEffect(() => {
    if (!isConstructionAdmin) return undefined;
    let live = true;
    const fetchCounts = () => {
      if (document.visibilityState === "hidden") return;
      constructionAdminApi
        .getSidebarCounts()
        .then((counts) => live && setConstructionCounts(counts || {}))
        .catch(() => {});
    };
    fetchCounts();
    const timer = setInterval(fetchCounts, 60000);
    document.addEventListener("visibilitychange", fetchCounts);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", fetchCounts);
    };
  }, [isConstructionAdmin]);
  const isSecurityAdmin = location.pathname.startsWith("/admin/security");
  const isAmcAdmin = location.pathname.startsWith("/admin/amc");

  const { user: authUser } = useAuth();
  const user = useMemo(() => authUser || getCurrentUser("admin"), [authUser]);
  const [resolvedPermissions, setResolvedPermissions] = useState({});

  useEffect(() => {
    let isMounted = true;

    const resolvePermissions = async () => {
      if (!user || user.role === "ADMIN") {
        if (isMounted) setResolvedPermissions({});
        return;
      }

      const existingPermissions = extractAdminPermissions(user);
      if (Object.keys(existingPermissions).length > 0) {
        if (isMounted) setResolvedPermissions(existingPermissions);
        return;
      }

      const roleId = extractAdminRoleId(user);
      if (!roleId) {
        if (isMounted) setResolvedPermissions({});
        return;
      }

      try {
        const rolePermissions = await fetchAdminRolePermissions(roleId);
        if (isMounted) setResolvedPermissions(rolePermissions);
      } catch {
        if (isMounted) setResolvedPermissions({});
      }
    };

    resolvePermissions();
    return () => {
      isMounted = false;
    };
  }, [user]);

  const activeMenuData = useMemo(() => {
    let menu = adminSidebarMenu;
    let rootKey = "food";
    if (isQuickAdmin) {
      menu = quickAdminSidebarMenu;
      rootKey = "quick";
    } else if (isCommonAdmin) {
      menu = commonAdminSidebarMenu;
      rootKey = "global";
    } else if (isPorterAdmin) {
      menu = porterAdminSidebarMenu;
      rootKey = "porter";
    } else if (isTaxiAdmin) {
      menu = taxiAdminSidebarMenu;
      rootKey = "taxi";
    } else if (isServiceProviderAdmin) {
      menu = serviceProviderAdminSidebarMenu;
      rootKey = "serviceProvider";
    } else if (isConstructionAdmin) {
      menu = constructionAdminSidebarMenu;
      rootKey = "construction";
    } else if (isSecurityAdmin) {
      menu = securityAdminSidebarMenu;
      rootKey = "security";
    } else if (isAmcAdmin) {
      menu = amcAdminSidebarMenu;
      rootKey = "amc";
    } else {
      menu = adminSidebarMenu;
      rootKey = "food";
    }

    // Special case for the "Module Switcher" or shared links if they exist
    // But since we are filtering the WHOLE menu based on the active admin context:
    if (isQuickAdmin && !enabledModules.quickCommerce) return [];
    if (isPorterAdmin && !enabledModules.porter) return [];
    if (isTaxiAdmin && !enabledModules.taxi) return [];
    if (isServiceProviderAdmin && !enabledModules.serviceProvider) return [];
    if (isConstructionAdmin && !enabledModules.construction) return [];
    if (isSecurityAdmin && enabledModules.security === false) return [];
    if (isAmcAdmin && enabledModules.amc === false) return [];

    if (
      !isQuickAdmin &&
      !isCommonAdmin &&
      !isPorterAdmin &&
      !isTaxiAdmin &&
      !isServiceProviderAdmin &&
      !isConstructionAdmin &&
      !isSecurityAdmin &&
      !isAmcAdmin &&
      !enabledModules.food
    )
      return [];

    // Filter by permissions if employee
    if (user && user.role !== "ADMIN") {
      const permissions = resolvedPermissions;
      const filterMenuByPermissions = (menuList, parentKey) => {
        return menuList
          .map((item) => {
            if (!item.permissionKey) return null;
            const currentKey = `${parentKey}::${item.permissionKey}`;
            const hasView = permissions[currentKey]?.view === true;
            if (item.type === "section" && item.items) {
              if (!hasView) return null;
              const filteredItems = filterMenuByPermissions(
                item.items,
                currentKey,
              );
              if (filteredItems.length === 0) return null;
              return { ...item, items: filteredItems };
            }

            if (item.type === "expandable" && item.subItems) {
              if (!hasView) return null;
              const filteredSubItems = filterMenuByPermissions(
                item.subItems,
                currentKey,
              );
              if (filteredSubItems.length === 0) return null;
              return { ...item, subItems: filteredSubItems };
            }

            if (!hasView) return null;

            return item;
          })
          .filter(Boolean);
      };
      return filterMenuByPermissions(menu, rootKey);
    }

    return menu;
  }, [
    isQuickAdmin,
    isCommonAdmin,
    isPorterAdmin,
    isTaxiAdmin,
    isServiceProviderAdmin,
    isConstructionAdmin,
    isSecurityAdmin,
    isAmcAdmin,
    enabledModules,
    resolvedPermissions,
    user,
  ]);

  // Ensure expandable keys exist for whichever admin module is active (food/quick)
  useEffect(() => {
    const activeKeys = getExpandableSectionKeys(activeMenuData);
    setExpandedSections((prev) => {
      const next = { ...prev };
      activeKeys.forEach((key) => {
        if (typeof next[key] !== "boolean") {
          next[key] = false;
        }
      });
      return next;
    });
  }, [activeMenuData]);

  const canAccessFoodModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "food");
  const canAccessQuickModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "quick");
  const canAccessGlobalModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "global");
  const canAccessPorterModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "porter");
  const canAccessTaxiModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "taxi");
  const canAccessServiceProviderModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "serviceProvider");
  const canAccessConstructionModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "construction");
  const canAccessSecurityModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "security");
  const canAccessAmcModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "amc");

  const switchAdminModule = (target) => {
    if (target === "quick") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/quick-commerce"
          : getFirstAccessibleAdminPath(
              quickAdminSidebarMenu,
              resolvedPermissions,
              "quick",
            ) || "/admin/quick-commerce";
      navigate(targetPath);
    } else if (target === "common") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/global-settings"
          : getFirstAccessibleAdminPath(
              commonAdminSidebarMenu,
              resolvedPermissions,
              "global",
            ) || "/admin/global-settings";
      navigate(targetPath);
    } else if (target === "porter") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/porter"
          : getFirstAccessibleAdminPath(
              porterAdminSidebarMenu,
              resolvedPermissions,
              "porter",
            ) || "/admin/porter";
      navigate(targetPath);
    } else if (target === "taxi") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/taxi"
          : getFirstAccessibleAdminPath(
              taxiAdminSidebarMenu,
              resolvedPermissions,
              "taxi",
            ) || "/admin/taxi";
      navigate(targetPath);
    } else if (target === "serviceProvider") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/home-service"
          : getFirstAccessibleAdminPath(
              serviceProviderAdminSidebarMenu,
              resolvedPermissions,
              "serviceProvider",
            ) || "/admin/home-service";
      navigate(targetPath);
    } else if (target === "security") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/security"
          : getFirstAccessibleAdminPath(securityAdminSidebarMenu, resolvedPermissions, "security") || "/admin/security";
      navigate(targetPath);
    } else if (target === "amc") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/amc"
          : getFirstAccessibleAdminPath(amcAdminSidebarMenu, resolvedPermissions, "amc") || "/admin/amc";
      navigate(targetPath);
    } else if (target === "construction") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/construction"
          : getFirstAccessibleAdminPath(
              constructionAdminSidebarMenu,
              resolvedPermissions,
              "construction",
            ) || "/admin/construction";
      navigate(targetPath);
    } else {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/food"
          : getFirstAccessibleAdminPath(
              adminSidebarMenu,
              resolvedPermissions,
              "food",
            ) || "/admin/food";
      navigate(targetPath);
    }
    if (window.innerWidth < 1024 && onClose) {
      onClose();
    }
  };

  // Filter menu items based on search query
  const filteredMenuData = useMemo(() => {
    if (!searchQuery.trim()) {
      return activeMenuData;
    }

    const query = searchQuery.toLowerCase().trim();
    const filtered = [];

    activeMenuData.forEach((item) => {
      if (item.type === "link") {
        if (item.label.toLowerCase().includes(query)) {
          filtered.push(item);
        }
      } else if (item.type === "section") {
        const filteredItems = [];

        item.items.forEach((subItem) => {
          if (subItem.type === "link") {
            if (subItem.label.toLowerCase().includes(query)) {
              filteredItems.push(subItem);
            }
          } else if (subItem.type === "expandable") {
            const matchesLabel = subItem.label.toLowerCase().includes(query);
            const matchingSubItems =
              subItem.subItems?.filter((si) =>
                si.label.toLowerCase().includes(query),
              ) || [];

            if (matchesLabel || matchingSubItems.length > 0) {
              filteredItems.push({
                ...subItem,
                subItems: matchesLabel ? subItem.subItems : matchingSubItems,
              });
            }
          }
        });

        if (filteredItems.length > 0) {
          filtered.push({
            ...item,
            items: filteredItems,
          });
        }
      }
    });

    return filtered;
  }, [searchQuery, activeMenuData]);

  // Auto-expand sections with matches when searching
  useEffect(() => {
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();

      setExpandedSections((prev) => {
        const newExpandedState = { ...prev };

        activeMenuData.forEach((item) => {
          if (item.type === "section") {
            item.items.forEach((subItem) => {
              if (subItem.type === "expandable") {
                const matchesLabel = subItem.label
                  .toLowerCase()
                  .includes(query);
                const hasMatchingSubItems = subItem.subItems?.some((si) =>
                  si.label.toLowerCase().includes(query),
                );

                if (matchesLabel || hasMatchingSubItems) {
                  const sectionKey = subItem.label
                    .toLowerCase()
                    .replace(/\s+/g, "");
                  newExpandedState[sectionKey] = true;
                }
              }
            });
          }
        });

        return newExpandedState;
      });
    }
  }, [searchQuery, activeMenuData]);

  const allMenuPaths = useMemo(() => {
    const paths = [];
    const collect = (items) => {
      (items || []).forEach((item) => {
        if (item.path) paths.push(item.path);
        if (item.items) collect(item.items);
        if (item.subItems) collect(item.subItems);
      });
    };
    collect(activeMenuData);
    return paths;
  }, [activeMenuData]);

  const isActive = (path, allPaths = allMenuPaths) => {
    const currentPath = location.pathname.replace(/\/+$/, "") || "/";
    const targetPath = String(path || "").replace(/\/+$/, "") || "/";
    const matchesPath = (candidatePath) =>
      currentPath === candidatePath ||
      currentPath.startsWith(`${candidatePath}/`);

    if (targetPath === "/admin" || targetPath === "/admin/food") {
      return currentPath === targetPath;
    }

    // Always resolve against the most specific matching route so prefix siblings
    // (e.g. /budget-friendly vs /budget-friendly/requests) do not both highlight.
    const candidates = allPaths.length > 0 ? allPaths : allMenuPaths;
    if (candidates.length > 0) {
      const normalized = candidates
        .map((p) => String(p || "").replace(/\/+$/, "") || "/")
        .sort((a, b) => b.length - a.length);
      const bestMatch = normalized.find(matchesPath);
      return bestMatch === targetPath;
    }

    return matchesPath(targetPath);
  };

  useEffect(() => {
    try {
      const currentState = JSON.parse(
        localStorage.getItem("admin_sidebar_state") || "{}",
      );
      localStorage.setItem(
        "admin_sidebar_state",
        JSON.stringify({
          ...currentState,
          expandedSections,
        }),
      );
    } catch (e) {
      debugError("Error saving sidebar state:", e);
    }
  }, [expandedSections]);

  const toggleSection = (sectionKey) => {
    setExpandedSections((prev) => {
      const isCurrentlyOpen = Boolean(prev[sectionKey]);
      const keys = Array.from(new Set([...Object.keys(prev), sectionKey]));

      // Accordion behavior:
      // 1) If current section is open -> close it.
      // 2) If current section is closed -> open it and close all others.
      if (isCurrentlyOpen) {
        return {
          ...prev,
          [sectionKey]: false,
        };
      }

      const next = {};
      keys.forEach((key) => {
        next[key] = key === sectionKey;
      });
      return next;
    });
  };

  const renderMenuItem = (item, index, isInSection = false) => {
    if (item.type === "link") {
      const Icon = iconMap[item.icon] || LayoutGrid;
      const active = isActive(item.path);
      const badgeCount = getBadgeCount(item.label, item.path);
      return (
        <Link
          key={index}
          to={item.path}
          onClick={() => {
            if (window.innerWidth < 1024 && onClose) {
              onClose();
            }
          }}
          className={cn(
            "relative flex min-h-0 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[12.5px] leading-tight transition-colors text-left group",
            active
              ? "bg-[#FF6A00]/15 text-[#FF8C42] font-semibold ring-1 ring-inset ring-[#FF6A00]/30"
              : "text-neutral-300 font-medium hover:bg-white/[0.06] hover:text-white",
            isCollapsed && "justify-center px-2 py-2",
          )}
          title={isCollapsed ? item.label : undefined}
        >
          <Icon
            className={cn(
              "h-4 w-4 shrink-0 transition-colors",
              active
                ? "text-[#FF6A00]"
                : "text-neutral-400 group-hover:text-neutral-200",
            )}
          />
          {!isCollapsed && (
            <div className="flex flex-1 items-center justify-between overflow-hidden">
              <span
                className={cn(
                  "truncate text-left",
                  active || isInSection ? "font-semibold" : "font-medium",
                )}
              >
                {item.label}
              </span>
              {(() => {
                const info = isConstructionAdmin ? CONSTRUCTION_INFO_PATHS[item.path]?.(constructionCounts) : null;
                return info ? (
                  <span
                    title={info.title}
                    className="ml-1.5 shrink-0 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-center text-[10px] font-bold leading-none text-emerald-400 min-w-[18px]"
                  >
                    {info.value}
                  </span>
                ) : null;
              })()}
              {badgeCount > 0 && (
                <span className="ml-1.5 shrink-0 rounded-full bg-red-600 px-1.5 py-0.5 text-center text-[10px] font-bold leading-none text-white min-w-[18px]">
                  {badgeCount > 99 ? "99+" : badgeCount}
                </span>
              )}
            </div>
          )}
          {isCollapsed && badgeCount > 0 && (
            <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-red-600 ring-2 ring-neutral-950" />
          )}
        </Link>
      );
    }

    if (item.type === "expandable") {
      const Icon = iconMap[item.icon] || LayoutGrid;
      const sectionKey = item.label.toLowerCase().replace(/\s+/g, "");
      const isExpanded = expandedSections[sectionKey] || false;
      const allSubPaths = (item.subItems || []).map((si) => si.path);
      const childBadgeTotal = (item.subItems || []).reduce(
        (sum, si) => sum + (getBadgeCount(si.label || "", si.path) || 0),
        0,
      );
      const hasActiveChild = (item.subItems || []).some((si) =>
        isActive(si.path, allSubPaths),
      );
      const badgeCount = getBadgeCount(item.label, item.path) || (isConstructionAdmin ? childBadgeTotal : 0);

      if (isCollapsed) {
        return (
          <div key={index}>
            <button
              type="button"
              onClick={() => toggleSection(sectionKey)}
              className={cn(
                "relative flex min-h-0 w-full items-center justify-center rounded-lg px-2 py-2 transition-colors",
                hasActiveChild
                  ? "bg-[#FF6A00]/15 text-[#FF8C42]"
                  : "text-neutral-400 hover:bg-white/[0.06] hover:text-white",
              )}
              title={item.label}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {badgeCount > 0 && (
                <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-red-600 ring-2 ring-neutral-950" />
              )}
            </button>
          </div>
        );
      }

      return (
        <div key={index}>
          <button
            type="button"
            onClick={() => toggleSection(sectionKey)}
            className={cn(
              "group flex min-h-0 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] leading-tight transition-colors text-left",
              hasActiveChild
                ? "text-white font-semibold"
                : "text-neutral-300 font-medium hover:bg-white/[0.06] hover:text-white",
            )}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0 transition-colors",
                  hasActiveChild
                    ? "text-[#FF6A00]"
                    : "text-neutral-400 group-hover:text-neutral-200",
                )}
              />
              <span className="truncate text-left">{item.label}</span>
              {badgeCount > 0 && (
                <span className="ml-1 shrink-0 rounded-full bg-red-600 px-1.5 py-0.5 text-center text-[10px] font-bold leading-none text-white min-w-[18px]">
                  {badgeCount > 99 ? "99+" : badgeCount}
                </span>
              )}
            </div>
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 shrink-0 text-neutral-500 transition-transform duration-200",
                isExpanded ? "rotate-0" : "-rotate-90",
              )}
            />
          </button>
          {isExpanded && item.subItems && (
            <div className="ml-4 mt-0.5 space-y-0.5 overflow-hidden border-l border-neutral-800 pl-2.5 submenu-animate">
              {item.subItems.map((subItem, subIndex) => {
                const subItemLabel =
                  subItem.label ||
                  subItem.title ||
                  subItem.name ||
                  (subItem.permissionKey === "modules" ? "Modules" : "");
                const subActive = isActive(subItem.path, allSubPaths);
                const subBadge = getBadgeCount(subItemLabel, subItem.path);
                return (
                  <Link
                    key={subIndex}
                    to={subItem.path}
                    onClick={() => {
                      if (window.innerWidth < 1024 && onClose) {
                        onClose();
                      }
                    }}
                    className={cn(
                      "flex min-h-0 w-full items-center gap-2 rounded-md px-2 py-1 text-[12px] leading-tight transition-colors text-left",
                      subActive
                        ? "bg-[#FF6A00]/15 text-[#FF8C42] font-semibold"
                        : "text-neutral-400 font-medium hover:bg-white/[0.06] hover:text-neutral-100",
                    )}
                    title={subItemLabel}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 shrink-0 rounded-full transition-colors",
                        subActive ? "bg-[#FF6A00]" : "bg-neutral-600",
                      )}
                    />
                    <span className="flex-1 truncate text-left leading-5">
                      {subItemLabel}
                    </span>
                    {subBadge > 0 && (
                      <span className="ml-1 shrink-0 rounded-full bg-red-600 px-1.5 py-0.5 text-center text-[10px] font-bold leading-none text-white min-w-[18px]">
                        {subBadge > 99 ? "99+" : subBadge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    return null;
  };

  // Tab order matches the service picker.
  const moduleTabs = [
    {
      key: "construction",
      label: "Construction",
      enabled: enabledModules.construction,
      visible: canAccessConstructionModule,
      active: isConstructionAdmin,
      onClick: () => switchAdminModule("construction"),
    },
    {
      key: "security",
      label: "Security",
      enabled: enabledModules.security !== false,
      visible: canAccessSecurityModule,
      active: isSecurityAdmin,
      onClick: () => switchAdminModule("security"),
    },
    {
      key: "serviceProvider",
      label: "Home Service",
      enabled: enabledModules.serviceProvider,
      visible: canAccessServiceProviderModule,
      active: isServiceProviderAdmin,
      onClick: () => switchAdminModule("serviceProvider"),
    },
    {
      key: "amc",
      label: "AMC",
      enabled: enabledModules.amc !== false,
      visible: canAccessAmcModule,
      active: isAmcAdmin,
      onClick: () => switchAdminModule("amc"),
    },
    {
      key: "food",
      label: "Food",
      enabled: enabledModules.food,
      visible: canAccessFoodModule,
      active:
        !isQuickAdmin &&
        !isCommonAdmin &&
        !isPorterAdmin &&
        !isTaxiAdmin &&
        !isServiceProviderAdmin &&
        !isConstructionAdmin &&
        !isSecurityAdmin &&
        !isAmcAdmin,
      onClick: () => switchAdminModule("food"),
    },
    {
      key: "quick",
      label: "Quick",
      enabled: enabledModules.quickCommerce,
      visible: canAccessQuickModule,
      active: isQuickAdmin,
      onClick: () => switchAdminModule("quick"),
    },
    {
      key: "taxi",
      label: "Taxi",
      enabled: enabledModules.taxi,
      visible: canAccessTaxiModule,
      active: isTaxiAdmin,
      onClick: () => switchAdminModule("taxi"),
    },
    {
      key: "porter",
      label: "Porter",
      enabled: enabledModules.porter,
      visible: canAccessPorterModule,
      active: isPorterAdmin,
      onClick: () => switchAdminModule("porter"),
    },
  ];

  const visibleModuleTabs = moduleTabs.filter(
    (tab) => tab.enabled && tab.visible,
  );

  const moduleTabColors = {
    food: "bg-orange-500 shadow-orange-500/30",
    quick: "bg-green-500 shadow-green-500/30",
    porter: "bg-[#3B82F6] shadow-[#3B82F6]/30",
    taxi: "bg-red-500 shadow-red-500/30",
    serviceProvider: "bg-violet-500 shadow-violet-500/30",
    construction: "bg-[#FF6A00] shadow-[#FF6A00]/30",
    security: "bg-[#A97E2C] shadow-[#A97E2C]/30",
    amc: "bg-teal-600 shadow-teal-600/30",
  };

  return (
    <>
      <style>{`
        @keyframes expandDown {
          from {
            opacity: 0;
            max-height: 0;
            transform: translateY(-4px);
          }
          to {
            opacity: 1;
            max-height: 500px;
            transform: translateY(0);
          }
        }

        .submenu-animate {
          animation: expandDown 0.2s ease-out forwards;
        }

        .admin-sidebar-scroll {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue', sans-serif;
          scrollbar-width: thin;
          scrollbar-color: rgba(255, 255, 255, 0.16) transparent;
        }

        .admin-sidebar-scroll::-webkit-scrollbar {
          width: 4px;
        }
        .admin-sidebar-scroll::-webkit-scrollbar-track {
          background: transparent;
        }
        .admin-sidebar-scroll::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.14);
          border-radius: 9999px;
        }
        .admin-sidebar-scroll::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.28);
        }
      `}</style>
      <div
        className={cn(
          "fixed left-0 top-0 z-[100] flex h-screen flex-col overflow-hidden border-r border-neutral-800/90 bg-[#09090B] text-neutral-100",
          "transform transition-all duration-300 ease-in-out",
          "lg:translate-x-0",
          isOpen ? "translate-x-0" : "-translate-x-full",
          isCollapsed ? "w-20" : "w-64",
        )}
      >
        {/* Header with Logo and Controls */}
        <div className="shrink-0 border-b border-neutral-800/90 px-3 py-2.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            {!isCollapsed && (
              <div className="flex min-w-0 flex-1 items-center gap-2">
                {logoUrl && !logoError ? (
                  <img
                    src={logoUrl}
                    alt={companyName || "Company"}
                    className="h-7 max-w-[160px] object-contain"
                    loading="lazy"
                    onError={() => setLogoError(true)}
                  />
                ) : (
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#FF6A00] text-[11px] font-extrabold text-white">
                      {(companyName || "A")[0].toUpperCase()}
                    </span>
                    <span className="truncate text-[13px] font-bold tracking-tight text-white">
                      {companyName || "Appzeto"}
                    </span>
                  </div>
                )}
              </div>
            )}
            {isCollapsed && (
              <div className="flex flex-1 items-center justify-center">
                <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg border border-neutral-800 bg-neutral-900">
                  {faviconUrl && !faviconError ? (
                    <img
                      src={faviconUrl}
                      alt={companyName || "Company"}
                      className="h-6 w-6 object-contain"
                      loading="lazy"
                      onError={() => setFaviconError(true)}
                    />
                  ) : (
                    <span className="text-[11px] font-bold uppercase text-[#FF8C42]">
                      {(companyName || "A")[0]}
                    </span>
                  )}
                </div>
              </div>
            )}
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={toggleCollapse}
                className="flex h-7 w-7 min-h-0 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-white/10 hover:text-white"
                title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {isCollapsed ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronLeft className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex h-7 w-7 min-h-0 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
                aria-label="Close sidebar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Admin Panel + Global Settings + Module Switcher */}
          {!isCollapsed && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                  Admin Panel
                </h2>
                {canAccessGlobalModule && (
                  <button
                    key="global-settings-btn"
                    type="button"
                    onClick={() => switchAdminModule("common")}
                    className={cn(
                      "inline-flex h-6 min-h-0 items-center gap-1 rounded-md border px-2 text-[10.5px] font-semibold transition-colors",
                      isCommonAdmin
                        ? "border-[#FF6A00]/60 bg-[#FF6A00]/15 text-[#FF8C42]"
                        : "border-neutral-800 bg-neutral-900/70 text-neutral-300 hover:border-neutral-700 hover:text-white",
                    )}
                  >
                    <Settings className="h-3 w-3 shrink-0" />
                    <span>Global Settings</span>
                  </button>
                )}
              </div>

              <div
                className="flex flex-wrap gap-0.5 rounded-lg border border-neutral-800/90 bg-black/60 p-1"
                role="tablist"
                aria-label="Switch admin module"
              >
                {visibleModuleTabs.map((tab) => (
                  <button
                    key={`${tab.key}-module-btn`}
                    type="button"
                    role="tab"
                    aria-selected={tab.active}
                    title={tab.comingSoon ? `${tab.label} (coming soon)` : tab.label}
                    disabled={tab.comingSoon}
                    onClick={tab.onClick}
                    className={cn(
                      "h-6 min-h-0 rounded-md px-1.5 text-[9.5px] font-semibold leading-none tracking-normal transition-colors whitespace-nowrap",
                      tab.comingSoon
                        ? "cursor-not-allowed text-neutral-600"
                        : tab.active
                          ? cn(
                              "text-white shadow-xs",
                              moduleTabColors[tab.key] || "bg-neutral-600",
                            )
                          : "text-neutral-300 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Search Bar */}
          {!isCollapsed && (
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 z-10 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
              <Input
                type="text"
                placeholder="Search Menu..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={cn(
                  "h-8 w-full rounded-lg border border-neutral-800 bg-neutral-900/80 pl-8 text-[12px] md:text-[12px] text-neutral-100 placeholder:text-neutral-500 focus-visible:border-[#FF6A00]/60 focus-visible:ring-1 focus-visible:ring-[#FF6A00]/40 text-left",
                  searchQuery ? "pr-8" : "pr-2.5",
                )}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 z-10 flex h-5 w-5 min-h-0 -translate-y-1/2 items-center justify-center rounded text-neutral-400 hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Navigation Menu */}
        <nav className="admin-sidebar-scroll flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-2.5 py-2 space-y-1.5">
          {filteredMenuData.length === 0 && searchQuery.trim() ? (
            <div className="px-2.5 py-8 text-left">
              <p className="text-[12.5px] font-medium text-neutral-300">
                No menu items found
              </p>
              <p className="mt-1 text-[11.5px] text-neutral-500">
                Try a different search term
              </p>
            </div>
          ) : (
            filteredMenuData.map((item, index) => {
              if (item.type === "link") {
                return renderMenuItem(item, index);
              }

              if (item.type === "section") {
                return (
                  <div
                    key={index}
                    className={cn(
                      index > 0 ? "mt-1.5 pt-1.5 border-t border-neutral-800/80" : "",
                    )}
                  >
                    {!isCollapsed && (item.label || item.title) && (
                      <div className="px-2.5 py-0.5 mb-0.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                          {item.label || item.title}
                        </span>
                      </div>
                    )}
                    <div className="space-y-0.5">
                      {item.items.map((subItem, subIndex) =>
                        renderMenuItem(subItem, `${index}-${subIndex}`, true),
                      )}
                    </div>
                  </div>
                );
              }

              return null;
            })
          )}
        </nav>
      </div>
    </>
  );
}
