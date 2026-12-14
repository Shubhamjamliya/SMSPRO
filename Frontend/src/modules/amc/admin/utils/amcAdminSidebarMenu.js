/**
 * AMC admin sidebar. Section `permissionKey`s mirror the backend's `amc::*` keys
 * (core/constants/permissions.js), so an employee's role filters this menu the
 * same way it gates the API.
 *
 * Ordered by how the office works through a day: the dashboard, then who the contractors are,
 * then the bookings and quotations that need action, then the visits — and only after that the
 * catalogue and settings, which are set up once and rarely touched.
 */
export const amcAdminSidebarMenu = [
  {
    type: "section",
    title: "Overview",
    permissionKey: "requests",
    items: [
      { type: "link", label: "Dashboard", icon: "LayoutDashboard", path: "/admin/amc/dashboard", permissionKey: "list" },
    ],
  },
  {
    // The boxes on the customer's AMC home, and who has bought them. Near the top because
    // this is what customers see first; the catalogue below only feeds it.
    type: "section",
    title: "Memberships",
    permissionKey: "memberships",
    items: [
      { type: "link", label: "Membership plans", icon: "Award", path: "/admin/amc/memberships", permissionKey: "list" },
    ],
  },
  {
    type: "section",
    title: "Members",
    permissionKey: "subscriptions",
    items: [
      { type: "link", label: "Members", icon: "Ticket", path: "/admin/amc/members", permissionKey: "list" },
    ],
  },
  {
    type: "section",
    title: "Finance",
    permissionKey: "finance",
    items: [
      { type: "link", label: "Money overview", icon: "IndianRupee", path: "/admin/amc/finance/overview", permissionKey: "list" },
      { type: "link", label: "Transactions", icon: "CreditCard", path: "/admin/amc/finance/transactions", permissionKey: "list" },
      { type: "link", label: "Refunds", icon: "Wallet", path: "/admin/amc/finance/refunds", permissionKey: "list" },
      { type: "link", label: "GST report", icon: "Receipt", path: "/admin/amc/finance/gst", permissionKey: "list" },
    ],
  },
  {
    type: "section",
    title: "Contractors",
    permissionKey: "contractors",
    items: [
      { type: "link", label: "New requests", icon: "FolderPlus", path: "/admin/amc/contractor-requests", permissionKey: "list" },
      { type: "link", label: "All contractors", icon: "Users", path: "/admin/amc/contractors", permissionKey: "list" },
    ],
  },
  {
    type: "section",
    title: "Bookings",
    permissionKey: "requests",
    items: [
      { type: "link", label: "All bookings", icon: "LayoutGrid", path: "/admin/amc/all-bookings", permissionKey: "list" },
      { type: "link", label: "Requests", icon: "ClipboardCheck", path: "/admin/amc/requests", permissionKey: "list" },
    ],
  },
  {
    type: "section",
    title: "Quotations",
    permissionKey: "quotations",
    items: [
      { type: "link", label: "Quotations", icon: "FileText", path: "/admin/amc/quotations", permissionKey: "list" },
    ],
  },
  {
    type: "section",
    title: "Maintenance",
    permissionKey: "visits",
    items: [
      { type: "link", label: "Visits", icon: "Calendar", path: "/admin/amc/visits", permissionKey: "list" },
    ],
  },
  {
    // Read top-down the way the catalogue nests: a category holds services, a service holds plans.
    type: "section",
    title: "Catalogue",
    permissionKey: "catalog",
    items: [
      // Icon keys must exist in AdminSidebar's `iconMap`, or the item falls back to a fork and knife.
      { type: "link", label: "Categories", icon: "LayoutGrid", path: "/admin/amc/categories", permissionKey: "list" },
      { type: "link", label: "Services", icon: "FolderTree", path: "/admin/amc/services", permissionKey: "list" },
      { type: "link", label: "Plans", icon: "Package", path: "/admin/amc/plans", permissionKey: "list" },
      { type: "link", label: "Add-ons", icon: "Plus", path: "/admin/amc/addons", permissionKey: "list" },
    ],
  },
  {
    // Shared with Construction: one zone map and one trade list serve both modules,
    // so editing either here changes it there too.
    type: "section",
    title: "Field operations",
    permissionKey: "zones",
    items: [
      { type: "link", label: "Service zones", icon: "Globe", path: "/admin/amc/zones", permissionKey: "list" },
      { type: "link", label: "Professions", icon: "Briefcase", path: "/admin/amc/professions", permissionKey: "list" },
    ],
  },
  {
    type: "section",
    title: "Home management",
    permissionKey: "settings",
    items: [
      { type: "link", label: "Home manage", icon: "Image", path: "/admin/amc/home-management", permissionKey: "list" },
    ],
  },
  {
    type: "section",
    title: "Configuration",
    permissionKey: "settings",
    items: [
      { type: "link", label: "Settings", icon: "Settings", path: "/admin/amc/settings", permissionKey: "list" },
    ],
  },
];
