import { Div, P, Span } from "@/dom/elements";
import React from "react";

const ReturnPayoutDetails = ({ payoutDetails, refundMethod }) => {
  const method = String(refundMethod || payoutDetails?.method || "").toLowerCase();
  if (method === "wallet" || !payoutDetails) return null;

  if (method === "upi") {
    return (
      <Div className="rounded-2xl border border-slate-100 bg-slate-50 p-3 space-y-1 text-xs text-slate-700">
        <P className="font-bold text-slate-800">UPI Details</P>
        <P>
          UPI ID:{" "}
          <Span className="font-mono font-bold text-slate-900">
            {payoutDetails.upiId || "—"}
          </Span>
        </P>
      </Div>
    );
  }

  if (method === "bank") {
    return (
      <Div className="rounded-2xl border border-slate-100 bg-slate-50 p-3 space-y-1 text-xs text-slate-700">
        <P className="font-bold text-slate-800">Bank Details</P>
        <P>
          Account holder:{" "}
          <Span className="font-bold text-slate-900">
            {payoutDetails.accountHolderName || "—"}
          </Span>
        </P>
        <P>
          Account number:{" "}
          <Span className="font-mono font-bold text-slate-900">
            {payoutDetails.accountNumber || "—"}
          </Span>
        </P>
        <P>
          IFSC:{" "}
          <Span className="font-mono font-bold text-slate-900">
            {payoutDetails.ifsc || "—"}
          </Span>
        </P>
        {payoutDetails.bankName ? (
          <P>
            Bank: <Span className="font-bold text-slate-900">{payoutDetails.bankName}</Span>
          </P>
        ) : null}
      </Div>
    );
  }

  return null;
};

export default ReturnPayoutDetails;
