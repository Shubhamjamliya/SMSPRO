import { Button, Div, Label, P, Span } from "@/dom/elements";
import { Textarea } from "@/dom/forms";
import { useRef, useState } from "react";
import { LocateFixed } from "@/dom/lucide";
import SiteLocationPicker from "@/modules/construction/shared/SiteLocationPicker";

/**
 * Where a contractor works from: search the address, use GPS, or tap the map / drag the pin, and the place
 * is reverse-geocoded. Booking requests go to the contractors whose pin is within the dispatch radius
 * of the customer, so this pin is what decides who is offered what.
 *
 * `value` is `{ address, lat, lng, city, area, state, pincode }` or null; `onChange` gets the same shape.
 */
export default function BaseLocationField({ value, onChange, disabled = false }) {
  const [mapOk, setMapOk] = useState(null);
  const pickerRef = useRef(null);
  const pinned = Number.isFinite(Number(value?.lat)) && Number.isFinite(Number(value?.lng));

  const handlePick = (place) => {
    onChange({
      address: place.address || value?.address || "",
      lat: place.lat,
      lng: place.lng,
      city: place.city || "",
      area: place.area || "",
      state: place.state || "",
      pincode: place.pincode || "",
    });
  };

  return (
    <Div className="space-y-3">
      <SiteLocationPicker
        ref={pickerRef}
        variant="card"
        value={{ address: value?.address || "", lat: pinned ? value.lat : null, lng: pinned ? value.lng : null }}
        onPick={handlePick}
        onAvailability={setMapOk}
        disabled={disabled}
        searchExtra={(
          <Button
            type="button"
            onClick={() => pickerRef.current?.locate()}
            disabled={disabled || mapOk === false}
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-orange-300 bg-orange-50 px-3 py-2.5 text-[13px] font-semibold text-orange-700 disabled:opacity-50"
          >
            <LocateFixed className="h-4 w-4" /> Use current location (GPS)
          </Button>
        )}
      />
      {mapOk === false ? (
        <P className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          The map could not load, so the location cannot be pinned right now. Please try again in a moment.
        </P>
      ) : null}
      {pinned ? (
        <Label className="block rounded-2xl border border-gray-200 bg-white p-3.5 shadow-sm">
          <Span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-wider text-gray-400">
            Address — fix it here if it is not right
          </Span>
          <Textarea
            rows={2}
            value={value?.address || ""}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, address: e.target.value })}
            placeholder="Full address"
            className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-[14px] outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
          />
        </Label>
      ) : null}
    </Div>
  );
}
