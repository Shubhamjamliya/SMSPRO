import { A, Button, Div, H3, H4, P, Span } from "@/dom/elements";
import { Input } from "@/dom/forms";
import { Img } from "@/dom/media";
import { window } from "@/dom/browser";
import React, { useState, useMemo, useEffect } from "react";
import SellerPageHeader from "@/modules/seller/components/SellerPageHeader";
import Card from "@/shared/components/ui/Card";
import Badge from "@/shared/components/ui/Badge";
import {
  HiOutlineMagnifyingGlass,
  HiOutlineTruck,
  HiOutlinePhone,
  HiOutlineMapPin,
  HiOutlineClock,
  HiOutlineCheckCircle,
  HiOutlineUser,
  HiOutlineInformationCircle,
  HiOutlineArrowUturnLeft,
} from "@/dom/react-icons";
import { motion, AnimatePresence } from "@/dom/motion";
import { cn } from "@/lib/utils";
import { BlurFade } from "@/components/ui/blur-fade";
import { MagicCard } from "@/components/ui/magic-card";

import { sellerApi } from "@/modules/seller/services/sellerApi";
import { useToast } from "@/shared/components/ui/Toast";
import { Loader2 } from "@/dom/lucide";
import Pagination from "@/shared/components/ui/Pagination";
import {
  getReturnStatusLabel,
  getReturnStatusVariant,
} from "@/shared/utils/orderStatus";

const RETURN_TAB = "Return Pickups";

const ACTIVE_RETURN_PICKUP_STATUSES = new Set([
  "return_approved",
  "return_pickup_assigned",
  "return_in_transit",
]);

const formatMoney = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const DeliveryTracking = () => {
  const [deliveries, setDeliveries] = useState([]);
  const [returnPickups, setReturnPickups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState("Active");
  const { showToast } = useToast();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    fetchDeliveries();
  }, []);

  const fetchDeliveries = async () => {
    try {
      setLoading(true);
      const [response, returnsResponse] = await Promise.all([
        sellerApi.getOrders(),
        sellerApi.getReturns().catch(() => null),
      ]);
      // Only show orders that are confirmed, packed, or out for delivery (Tracking flow)
      const payload = response.data.result || {};
      const orderList = Array.isArray(payload.items)
        ? payload.items
        : (response.data.results || []);

      const formattedDeliveries = orderList
        .filter(order => order.status !== 'pending' && order.status !== 'cancelled')
        .map(order => {
          let uiStatus = "Active";
          if (order.status === 'delivered') uiStatus = "Delivered";
          else if (order.status === 'out_for_delivery') uiStatus = "On the Way";
          else uiStatus = "Picked Up";

          return {
            id: order._id,
            orderId: order.orderId,
            status: uiStatus,
            deliveryBoy: order.deliveryBoy ? {
              name: order.deliveryBoy.name,
              phone: order.deliveryBoy.phone,
              avatar: order.deliveryBoy.name?.charAt(0) || "?",
              image: order.deliveryBoy.image || "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=100&h=100&fit=crop",
              rating: order.deliveryBoy.rating || 4.5,
            } : {
              name: "Not Assigned",
              phone: "N/A",
              avatar: "?",
              image: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=100&h=100&fit=crop",
              rating: 0,
            },
            location: order.status === 'delivered' && order.updatedAt
              ? `Delivered at ${new Date(order.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              : "In Progress",
            orderDate: order.createdAt
              ? new Date(order.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
              : "",
            startTime: order.createdAt
              ? new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : "",
            estimatedDelivery: "20-30 mins",
            customerName: order.customer?.name || "Customer",
            address: order.address
              ? `${order.address.address || ""}, ${order.address.city || ""}`.trim()
              : "",
            addressCoords: order.address?.location || null,
          };
        });

      setDeliveries(formattedDeliveries);

      const returnList = Array.isArray(returnsResponse?.data?.result?.items)
        ? returnsResponse.data.result.items
        : [];

      setReturnPickups(
        returnList
          .filter((row) => row.returnStatus && row.returnStatus !== "return_requested")
          .map((row) => {
            const partner = row.deliveryPartner;
            const requestedAt = row.returnRequestedAt || row.updatedAt;
            return {
              id: row.id || row.returnId,
              orderId: row.orderId,
              isReturn: true,
              returnStatus: row.returnStatus,
              status: getReturnStatusLabel(row.returnStatus),
              refundAmount: Number(row.returnRefundAmount || 0),
              pickupCharge: Number(row.pickupCharge || row.returnPickupCharge || 0),
              itemCount: Array.isArray(row.returnItems) ? row.returnItems.length : 0,
              deliveryBoy: partner
                ? {
                    name: partner.name || "Delivery Partner",
                    phone: partner.phone || "N/A",
                    avatar: partner.name?.charAt(0) || "?",
                    image:
                      "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=100&h=100&fit=crop",
                    rating: 0,
                  }
                : {
                    name: "Not Assigned",
                    phone: "N/A",
                    avatar: "?",
                    image:
                      "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=100&h=100&fit=crop",
                    rating: 0,
                  },
              location: row.dispatch?.completedAt
                ? `Picked up at ${new Date(row.dispatch.completedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                : "Awaiting pickup",
              orderDate: requestedAt
                ? new Date(requestedAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })
                : "",
              startTime: requestedAt
                ? new Date(requestedAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "",
              customerName: row.customer?.name || "Customer",
              address: row.address
                ? `${row.address.address || ""}, ${row.address.city || ""}`.trim()
                : "",
              addressCoords: row.address?.location || null,
            };
          }),
      );
    } catch (error) {
      console.error("Tracking Error:", error);
      showToast("Failed to fetch tracking data", "error");
    } finally {
      setLoading(false);
    }
  };

  const tabs = ["Active", "Completed", RETURN_TAB, "All"];

  const filteredDeliveries = useMemo(() => {
    const source = activeTab === RETURN_TAB ? returnPickups : deliveries;
    const result = source.filter((dlv) => {
      const matchesSearch =
        (dlv.orderId || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
        dlv.deliveryBoy.name.toLowerCase().includes(searchTerm.toLowerCase());

      if (activeTab === RETURN_TAB) return matchesSearch;

      const isCompleted = dlv.status === "Delivered";
      if (activeTab === "Active") return matchesSearch && !isCompleted;
      if (activeTab === "Completed") return matchesSearch && isCompleted;
      return matchesSearch;
    });
    // Reset to first page if current page exceeds total pages
    const totalPages = Math.max(1, Math.ceil(result.length / pageSize));
    if (page > totalPages) {
      setPage(1);
    }
    return result;
  }, [deliveries, returnPickups, searchTerm, activeTab, page, pageSize]);

  const paginatedDeliveries = useMemo(() => {
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    return filteredDeliveries.slice(start, end);
  }, [filteredDeliveries, page, pageSize]);

  const stats = useMemo(
    () => [
      {
        label: "On the Way",
        value: deliveries.filter((d) => d.status === "On the Way").length,
        icon: HiOutlineTruck,
        color: "text-primary",
        bg: "bg-primary/5",
      },
      {
        label: "At Store",
        value: deliveries.filter((d) => d.status === "Picked Up").length,
        icon: HiOutlineMapPin,
        color: "text-amber-600",
        bg: "bg-amber-50",
      },
      {
        label: "Completed Today",
        value: deliveries.filter((d) => d.status === "Delivered").length,
        icon: HiOutlineCheckCircle,
        color: "text-emerald-600",
        bg: "bg-emerald-50",
      },
      {
        label: "Return Pickups",
        value: returnPickups.filter((r) =>
          ACTIVE_RETURN_PICKUP_STATUSES.has(r.returnStatus),
        ).length,
        icon: HiOutlineArrowUturnLeft,
        color: "text-rose-600",
        bg: "bg-rose-50",
      },
    ],
    [deliveries, returnPickups],
  );

  const getStatusVariant = (dlv) => {
    if (dlv.isReturn) return getReturnStatusVariant(dlv.returnStatus);
    switch (dlv.status) {
      case "On the Way":
        return "info";
      case "Picked Up":
        return "warning";
      case "Delivered":
        return "success";
      default:
        return "primary";
    }
  };

  return (
    <Div className="space-y-6 pb-16">
      <BlurFade delay={0.1}>
        <SellerPageHeader
          title="Delivery Tracking"
          badge={
            <Badge
              variant="primary"
              className="text-[9px] px-1.5 py-0 font-bold tracking-wider uppercase bg-primary/10 text-primary">
              Live Fleet
            </Badge>
          }
          description="Monitor active deliveries, return pickups and assigned delivery partners."
        />
      </BlurFade>

      {/* Stats Grid */}
      {loading ? (
        <Div className="min-h-[400px] flex flex-col items-center justify-center bg-white rounded-3xl border border-slate-100 shadow-sm">
          <Loader2 className="h-10 w-10 text-primary animate-spin" />
          <P className="text-slate-600 font-bold mt-4 uppercase tracking-widest text-xs">Tracking Fleet...</P>
        </Div>
      ) : (
        <>
          <Div className="grid grid-cols-1 gap-4">
            {stats.map((stat, i) => (
              <BlurFade key={i} delay={0.1 + i * 0.05}>
                <MagicCard
                  className="border-none shadow-sm ring-1 ring-slate-100 p-0 overflow-hidden group bg-white"
                  gradientColor={
                    stat.color === "text-primary"
                      ? "#FBF7EC"
                      : stat.color === "text-amber-600"
                        ? "#FBF7EC"
                        : stat.color === "text-rose-600"
                          ? "#ffe4e6"
                          : "#dcfce7"
                  }>
                  <Div className="flex items-center gap-4 p-5 relative z-10">
                    <Div
                      className={cn(
                        "h-14 w-14 rounded-lg flex items-center justify-center transition-transform duration-500 shadow-sm",
                        stat.bg,
                        stat.color,
                      )}>
                      <stat.icon className="h-7 w-7" />
                    </Div>
                    <Div className="flex flex-col">
                      <P className="text-xs font-black text-slate-600 uppercase tracking-widest">
                        {stat.label}
                      </P>
                      <H4 className="text-3xl font-black text-slate-900 tracking-tight leading-none mt-1">
                        {stat.value}
                      </H4>
                    </Div>
                  </Div>
                </MagicCard>
              </BlurFade>
            ))}
          </Div>

          <BlurFade delay={0.3}>
            <Card className="border-none shadow-xl ring-1 ring-slate-100 overflow-hidden rounded-lg bg-white">
              {/* Tabs & Search */}
              <Div className="border-b border-slate-100 bg-slate-50/30">
                <Div className="flex flex-col justify-between px-6">
                  <Div className="flex items-center">
                    {tabs.map((tab) => (
                      <Button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={cn(
                          "relative py-5 px-6 text-[10px] font-black uppercase tracking-widest transition-all duration-300",
                          activeTab === tab
                            ? "text-primary bg-white/50"
                            : "text-slate-600",
                        )}>
                        {tab}
                        {activeTab === tab && (
                          <motion.div
                            layoutId="tab-underline-tracking"
                            className="absolute bottom-0 left-0 right-0 h-1 bg-primary rounded-t-full mx-4"
                          />
                        )}
                      </Button>
                    ))}
                  </Div>
                  <Div className="py-3 w-full">
                    <Div className="relative group">
                      <HiOutlineMagnifyingGlass className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-600 group-focus-within:text-primary transition-all" />
                      <Input
                        type="text"
                        placeholder="Search Order ID or Partner..."
                        className="w-full pl-10 pr-4 py-2 bg-slate-100/50 border-none rounded-lg text-sm font-bold text-slate-700 placeholder:text-slate-500 focus:ring-2 focus:ring-primary/10 transition-all outline-none"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                      />
                    </Div>
                  </Div>
                </Div>
              </Div>

              {/* Delivery List */}
              <Div className="p-4 space-y-4">
                <AnimatePresence mode="popLayout">
                  {paginatedDeliveries.map((dlv, idx) => (
                    <motion.div
                      key={dlv.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ delay: idx * 0.05 }}
                      className="group relative bg-white rounded-lg border border-slate-100 p-2 transition-all duration-500 min-w-0">
                      <Div className="flex flex-col items-stretch gap-3">
                        {/* Partner Info Section */}
                        <Div className="p-3 bg-slate-50/50 rounded-lg border border-transparent transition-all min-w-0">
                          <Div className="flex items-center gap-3">
                            <Div className="relative shrink-0">
                              <Div className="h-12 w-12 rounded-lg overflow-hidden ring-2 ring-white shadow-md">
                                <Img
                                  src={dlv.deliveryBoy.image}
                                  alt={dlv.deliveryBoy.name}
                                  className="h-full w-full object-cover transition-transform duration-700"
                                />
                              </Div>
                              {dlv.deliveryBoy.rating > 0 && (
                                <Div className="absolute -bottom-0.5 -right-0.5 h-5 w-5 bg-emerald-500 rounded-md border-2 border-white flex items-center justify-center text-white text-[9px] font-black shadow-sm">
                                  {dlv.deliveryBoy.rating}
                                </Div>
                              )}
                            </Div>
                            <Div className="flex-1 min-w-0">
                              <P
                                className={cn(
                                  "text-[9px] font-black uppercase tracking-[0.2em] mb-0.5",
                                  dlv.isReturn ? "text-rose-600" : "text-primary",
                                )}>
                                {dlv.isReturn ? "Return Pickup Rider" : "Delivery Partner"}
                              </P>
                              <H3 className="text-sm font-black text-slate-900 leading-none truncate">
                                {dlv.deliveryBoy.name}
                              </H3>
                              <A
                                href={`tel:${dlv.deliveryBoy.phone}`}
                                className="inline-flex items-center gap-1.5 mt-1.5 px-2.5 py-1.5 bg-white rounded-lg text-[10px] font-black text-slate-800 shadow-sm border border-slate-100 transition-all"
                              >
                                <HiOutlinePhone className="h-3 w-3 shrink-0" />
                                <Span className="truncate">{dlv.deliveryBoy.phone}</Span>
                              </A>
                            </Div>
                          </Div>
                        </Div>

                        {/* Order Info Section */}
                        <Div className="flex-1 p-3 flex flex-col justify-between min-w-0">
                          <Div className="flex flex-col gap-2 mb-3">
                            <Div className="min-w-0">
                              <Div className="flex flex-wrap items-center gap-2 mb-1">
                                <Span className="text-[11px] font-black text-slate-900 tracking-tight break-all">
                                  #{dlv.orderId}
                                </Span>
                                <Badge
                                  variant={getStatusVariant(dlv)}
                                  className="text-[8px] font-black px-2 py-0.5 rounded-full uppercase tracking-widest shrink-0"
                                >
                                  {dlv.status}
                                </Badge>
                                {dlv.isReturn && (
                                  <Span className="inline-flex items-center gap-1 text-[8px] font-black px-2 py-0.5 rounded-full uppercase tracking-widest bg-rose-50 text-rose-600 shrink-0">
                                    <HiOutlineArrowUturnLeft className="h-3 w-3" />
                                    Return
                                  </Span>
                                )}
                              </Div>
                              <H4 className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5 flex-wrap">
                                <HiOutlineUser className="h-3 w-3 text-slate-600 shrink-0" />
                                Customer:{" "}
                                <Span className="text-slate-900 capitalize">{dlv.customerName}</Span>
                              </H4>
                            </Div>
                            <Div className="shrink-0">
                              <P className="text-[9px] font-black text-slate-600 uppercase tracking-widest">
                                {dlv.isReturn ? "Return Requested" : "Order Date & Time"}
                              </P>
                              <P className="text-xs font-black text-primary tracking-tight">
                                {dlv.orderDate && dlv.startTime ? `${dlv.orderDate} • ${dlv.startTime}` : dlv.startTime || dlv.orderDate || "—"}
                              </P>
                            </Div>
                          </Div>

                          <Div className="bg-slate-50/50 p-3 rounded-lg border border-slate-100/50 min-w-0">
                            <Div className="flex items-center justify-between gap-2 mb-1.5">
                              <P className="text-[9px] font-black text-slate-600 uppercase tracking-widest flex items-center gap-2">
                                <HiOutlineMapPin className="h-3 w-3 text-primary shrink-0" />
                                {dlv.isReturn ? "Pickup Address" : "Customer Address"}
                              </P>
                              {dlv.addressCoords &&
                                typeof dlv.addressCoords.lat === "number" &&
                                typeof dlv.addressCoords.lng === "number" && (
                                  <Button
                                    type="button"
                                    onClick={() => {
                                      const { lat, lng } = dlv.addressCoords;
                                      window.open(
                                        `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
                                        "_blank",
                                      );
                                    }}
                                    className="text-[10px] font-bold text-primary"
                                  >
                                    View on map
                                  </Button>
                                )}
                            </Div>
                            <P className="text-[11px] font-bold text-slate-700 leading-relaxed break-words">
                              {dlv.address}
                            </P>
                          </Div>

                          {dlv.isReturn && (
                            <Div className="mt-3 grid grid-cols-2 gap-2">
                              <Div className="rounded-lg bg-rose-50/60 border border-rose-100 p-2.5">
                                <P className="text-[8px] font-black text-rose-500 uppercase tracking-widest">
                                  Refund to customer
                                </P>
                                <P className="text-sm font-black text-rose-700">
                                  {formatMoney(dlv.refundAmount)}
                                </P>
                              </Div>
                              <Div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
                                <P className="text-[8px] font-black text-slate-500 uppercase tracking-widest">
                                  Pickup fee
                                </P>
                                <P className="text-sm font-black text-slate-800">
                                  {formatMoney(dlv.pickupCharge)}
                                </P>
                              </Div>
                              <Div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
                                <P className="text-[8px] font-black text-slate-500 uppercase tracking-widest">
                                  Items
                                </P>
                                <P className="text-sm font-black text-slate-800">
                                  {dlv.itemCount}
                                </P>
                              </Div>
                            </Div>
                          )}
                        </Div>

                        {/* Action Button Section */}
                        <Div className="flex items-center justify-center p-2 shrink-0">
                          <Div
                            className={cn(
                              "h-10 w-10 rounded-lg flex items-center justify-center text-white shadow-xl",
                              dlv.isReturn
                                ? "bg-rose-500 shadow-rose-500/20"
                                : "bg-primary shadow-primary/20",
                            )}>
                            {dlv.isReturn ? (
                              <HiOutlineArrowUturnLeft className="h-5 w-5 transition-transform" />
                            ) : (
                              <HiOutlineTruck className="h-5 w-5 transition-transform" />
                            )}
                          </Div>
                        </Div>
                      </Div>
                    </motion.div>
                  ))}
                </AnimatePresence>

                {filteredDeliveries.length === 0 && (
                  <Div className="flex flex-col items-center justify-center py-20 bg-slate-50/50 rounded-lg border border-dashed border-slate-200">
                    <Div className="h-20 w-20 bg-white rounded-lg flex items-center justify-center shadow-sm mb-4">
                      <HiOutlineTruck className="h-10 w-10 text-slate-200" />
                    </Div>
                    <H3 className="text-base font-black text-slate-900">
                      {activeTab === RETURN_TAB
                        ? "No return pickups in progress"
                        : "No active tracking found"}
                    </H3>
                    <P className="text-sm text-slate-600 font-bold uppercase tracking-widest mt-2">
                      Adjust filters or search terms
                    </P>
                  </Div>
                )}
              </Div>

              {/* Pagination */}
              {filteredDeliveries.length > 0 && (
                <Div className="px-4 pb-4">
                  <Pagination
                    page={page}
                    totalPages={Math.max(1, Math.ceil(filteredDeliveries.length / pageSize))}
                    total={filteredDeliveries.length}
                    pageSize={pageSize}
                    onPageChange={(newPage) => setPage(newPage)}
                    onPageSizeChange={(newSize) => {
                      setPageSize(newSize);
                      setPage(1);
                    }}
                    loading={loading}
                  />
                </Div>
              )}
            </Card>
          </BlurFade>
        </>
      )}
    </Div>
  );
};

export default DeliveryTracking;
