/** How a booking's state reads in the office's lists (see allBookings.service.js). */
export const STATE = {
  needs_admin: { label: "Assign a contractor", tone: "danger" },
  waiting: { label: "Waiting for contractor", tone: "warning" },
  assigned: { label: "Contractor assigned", tone: "success" },
  unpaid: { label: "Payment pending", tone: "neutral" },
  closed: { label: "Closed", tone: "neutral" },
};

export const canAssign = (row) => row?.state === "needs_admin" || row?.state === "waiting";
