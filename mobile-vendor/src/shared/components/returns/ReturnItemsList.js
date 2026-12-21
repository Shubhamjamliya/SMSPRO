import { Div, P } from "@/dom/elements";
import { Img } from "@/dom/media";
import React from "react";
import { Package } from "@/dom/lucide";

const resolveVariantName = (item) =>
  String(item?.variantName || item?.notes || "").trim();

const resolveImage = (item) =>
  String(item?.image || item?.mainImage || "").trim();

const ReturnItemsList = ({ items = [], showRefund = true, className = "" }) => {
  const rows = Array.isArray(items) ? items : [];

  if (!rows.length) {
    return (
      <P className="text-xs text-slate-400 italic">No returned items on this request.</P>
    );
  }

  return (
    <Div className={`space-y-2 ${className}`}>
      {rows.map((item, idx) => {
        const variantName = resolveVariantName(item);
        const image = resolveImage(item);
        const returnedQty = Number(item.returnedQty ?? item.quantity ?? 0);
        const orderedQty = Number(item.orderedQty ?? 0);
        const unitPrice = Number(item.unitPrice ?? item.price ?? 0);
        const refund = Number(
          item.refundAmount ?? (unitPrice > 0 ? unitPrice * returnedQty : 0),
        );
        const key = item.lineKey || item.itemId || `${item.name || "item"}-${idx}`;

        return (
          <Div
            key={key}
            className="flex items-center justify-between gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100"
          >
            <Div className="flex items-center gap-3 min-w-0">
              <Div className="h-12 w-12 rounded-xl overflow-hidden bg-white ring-1 ring-slate-200 shrink-0 flex items-center justify-center">
                {image ? (
                  <Img
                    src={image}
                    alt={item.name || "Returned item"}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Package className="h-5 w-5 text-slate-300" />
                )}
              </Div>
              <Div className="min-w-0">
                <P className="text-xs font-bold text-slate-900 truncate">
                  {item.name || "Item"}
                </P>
                {variantName ? (
                  <P className="text-[11px] font-semibold text-primary mt-0.5">
                    {variantName}
                  </P>
                ) : null}
                <P className="text-[11px] text-slate-500 mt-0.5">
                  Returning {returnedQty}
                  {orderedQty > 0 ? ` of ${orderedQty} delivered` : ""}
                  {unitPrice > 0 ? ` · ₹${unitPrice.toFixed(2)} each` : ""}
                </P>
              </Div>
            </Div>
            {showRefund ? (
              <P className="text-xs font-black text-slate-900 shrink-0">
                ₹{refund.toFixed(2)}
              </P>
            ) : null}
          </Div>
        );
      })}
    </Div>
  );
};

export default ReturnItemsList;
