// @native
import { MapCanvas } from "@/dom/maps";
import { navigator, window } from "@/dom/browser";
import { Button, Div, P, Section, Span } from "@/dom/elements";
import { Input } from "@/dom/forms";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { toast } from "@/dom/toast";
import { MapPin, Search } from "@/dom/lucide";
import { getGoogleMapsApiKey } from "@/modules/Food/utils/googleMapsApiKey";
import { loadGoogleMaps } from "@/core/services/googleMapsLoader";

/**
 * Where the site is: search-as-you-type suggestions, plus a map pin the customer can tap or drag.
 *
 * A typed address is only ever a guess; contractors travel to a plot, so the pin is what makes it
 * exact. Choosing a suggestion, tapping the map, dragging the pin or pressing "Use my current
 * location" all end the same way — the place is reverse-geocoded and reported through `onPick`
 * as `{ address, lat, lng, city, area, state, pincode }`, which the form uses to fill the city,
 * locality and pincode fields (still editable, since Google can be wrong about a locality).
 *
 * If the map cannot load (no key, blocked, offline) it says so and calls `onAvailability(false)`,
 * so the form can fall back to typing the address rather than stopping the booking.
 */

const DEFAULT_CENTER = { lat: 22.7196, lng: 75.8577 }; // Indore, until we know better

// An empty pin is null, and Number(null) is 0: without this it reads as a pin in the sea at 0,0.
const isPoint = (p) => p?.lat != null && p?.lng != null && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng));
const PIN_ZOOM = 17;

/** Google's address components, boiled down to the fields the booking stores. */
function parseComponents(components = []) {
  const pick = (...types) => {
    for (const type of types) {
      const hit = components.find((c) => c.types.includes(type));
      if (hit) return hit.long_name;
    }
    return "";
  };
  return {
    city: pick("locality", "administrative_area_level_3", "administrative_area_level_2"),
    area: pick("sublocality_level_1", "sublocality", "neighborhood"),
    state: pick("administrative_area_level_1"),
    pincode: pick("postal_code"),
  };
}

const SiteLocationPicker = forwardRef(function SiteLocationPicker({ value, onPick, onAvailability, disabled = false, variant = "plain", searchExtra = null }, ref) {
  const mapElRef = useRef(null);
  const inputRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const geocoderRef = useRef(null);
  const onPickRef = useRef(onPick);
  const valueRef = useRef(value);

  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [errorText, setErrorText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const setInputText = (text) => {
    if (inputRef.current) inputRef.current.value = text || "";
  };

  /** Move the pin, centre the map on it, and (unless the address is already known) look the address up. */
  const placeAt = useCallback(async (lat, lng, known = null) => {
    const google = window.google;
    const map = mapRef.current;
    if (!google?.maps || !map) return;

    const position = { lat, lng };
    if (markerRef.current) {
      markerRef.current.setPosition(position);
    } else {
      const marker = new google.maps.Marker({
        map,
        position,
        draggable: true,
        animation: google.maps.Animation.DROP,
        title: "Drag to the exact spot",
      });
      marker.addListener("dragend", () => {
        const at = marker.getPosition();
        if (at) placeAt(at.lat(), at.lng());
      });
      markerRef.current = marker;
    }
    map.panTo(position);
    if ((map.getZoom() || 0) < 16) map.setZoom(PIN_ZOOM);

    let place = known;
    if (!place) {
      setBusy(true);
      place = await new Promise((resolve) => {
        geocoderRef.current?.geocode({ location: position }, (results, geoStatus) => {
          if (geoStatus === "OK" && results?.[0]) {
            resolve({ address: results[0].formatted_address, ...parseComponents(results[0].address_components) });
          } else {
            resolve({ address: "", city: "", area: "", state: "", pincode: "" });
          }
        });
      });
      setBusy(false);
    }

    setInputText(place.address);
    onPickRef.current?.({ ...place, lat, lng });
  }, []);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      try {
        const apiKey = await getGoogleMapsApiKey();
        if (!apiKey) throw new Error("The map is not set up on this app.");
        await loadGoogleMaps(apiKey);
        if (cancelled || !mapElRef.current || !window.google?.maps) return;

        const google = window.google;
        const start = valueRef.current;
        const hasStart = isPoint(start);

        const map = new google.maps.Map(mapElRef.current, {
          center: hasStart ? { lat: Number(start.lat), lng: Number(start.lng) } : DEFAULT_CENTER,
          zoom: hasStart ? PIN_ZOOM : 13,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          clickableIcons: false,
          gestureHandling: "greedy",
        });
        mapRef.current = map;
        geocoderRef.current = new google.maps.Geocoder();

        map.addListener("click", (event) => {
          if (event.latLng) placeAt(event.latLng.lat(), event.latLng.lng());
        });

        if (inputRef.current && google.maps.places?.Autocomplete) {
          const autocomplete = new google.maps.places.Autocomplete(inputRef.current, {
            fields: ["formatted_address", "geometry", "name", "address_components"],
            componentRestrictions: { country: "in" },
          });
          autocomplete.bindTo("bounds", map);
          autocomplete.addListener("place_changed", () => {
            const place = autocomplete.getPlace();
            const location = place?.geometry?.location;
            if (!location) {
              toast.error("Pick one of the suggestions, or tap the map.");
              return;
            }
            // A named place ("Treasure Island Mall") reads better with its name in front of the address.
            const address = place.formatted_address || place.name || "";
            placeAt(location.lat(), location.lng(), {
              address: place.name && !address.startsWith(place.name) ? `${place.name}, ${address}` : address,
              ...parseComponents(place.address_components || []),
            });
          });
        }

        if (hasStart) {
          placeAt(Number(start.lat), Number(start.lng), {
            address: start.address || "",
            city: "", area: "", state: "", pincode: "",
          }).then(() => setInputText(start.address || ""));
        }

        setStatus("ready");
        onAvailability?.(true);
      } catch (error) {
        if (cancelled) return;
        setStatus("error");
        setErrorText(error?.message || "The map could not be loaded.");
        onAvailability?.(false);
      }
    };
    init();

    return () => {
      cancelled = true;
      if (window.google?.maps?.event) {
        if (mapRef.current) window.google.maps.event.clearInstanceListeners(mapRef.current);
        if (markerRef.current) window.google.maps.event.clearInstanceListeners(markerRef.current);
      }
      if (markerRef.current) markerRef.current.setMap(null);
      markerRef.current = null;
      mapRef.current = null;
    };
    // The map is created once; later value changes are read through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (inputRef.current && !inputRef.current.value && value?.address) {
      inputRef.current.value = value.address;
    }
  }, [value?.address]);

  useEffect(() => {
    if (status !== "ready" || markerRef.current) return;
    const lat = Number(value?.lat);
    const lng = Number(value?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return;
    placeAt(lat, lng, {
      address: value?.address || "",
      city: "",
      area: "",
      state: "",
      pincode: "",
    });
  }, [status, value?.lat, value?.lng, value?.address, placeAt]);

  const useMyLocation = () => {
    if (!mapRef.current) {
      toast.error("The map is still loading. Try again in a moment.");
      return;
    }
    if (!navigator.geolocation) {
      toast.error("This device cannot share its location. Search for the address instead.");
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(false);
        const { latitude, longitude, accuracy } = pos.coords;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || (latitude === 0 && longitude === 0)) {
          toast.error("The device gave an invalid location. Search for the address instead.");
          return;
        }
        placeAt(latitude, longitude);
        if (latitude < 6 || latitude > 38 || longitude < 68 || longitude > 98) {
          toast.warning("That location looks outside India. Drag the pin to the right place.");
        } else if (accuracy > 500) {
          toast.warning(`Your device gave only an approximate location (about ${Math.round(accuracy)} m off). Drag the pin to the exact spot.`);
        }
      },
      (error) => {
        setBusy(false);
        if (error?.code === 1) {
          toast.error("Location access is blocked. Allow it in the browser (lock icon in the address bar → Location), or search for the address.");
        } else if (error?.code === 3) {
          toast.error("Finding your location took too long. Try again, or search for the address.");
        } else {
          toast.error("We could not find your location. Search for the address instead.");
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  useImperativeHandle(ref, () => ({ locate: useMyLocation }));

  const hasPin = isPoint(value);

  if (status === "error") {
    return (
      <Div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
        The map is not available right now ({errorText}). Type the full site address below instead — our team will
        confirm the exact spot with you.
      </Div>
    );
  }

  if (variant === "card") {
    // Two cards: find the place (search + GPS), then pinpoint it on the map with the address underneath.
    return (
      <Div className="space-y-3">
        <Section className="rounded-2xl border border-gray-200 bg-white p-3.5 shadow-sm">
          <P className="mb-2 text-[10.5px] font-bold uppercase tracking-wider text-gray-400">Search area or landmark</P>
          <Div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              ref={inputRef}
              type="text"
              defaultValue={value?.address || ""}
              disabled={disabled || status === "loading"}
              autoComplete="off"
              placeholder={status === "loading" ? "Loading the map…" : "Search your area, street or landmark"}
              aria-label="Search the address"
              className="w-full rounded-xl border border-gray-200 bg-white py-3 pl-9 pr-3 text-[14px] font-semibold text-gray-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
            />
          </Div>
          {searchExtra}
        </Section>

        <Section className="rounded-2xl border border-gray-200 bg-white p-3.5 shadow-sm">
          <Div className="mb-2 flex items-center justify-between gap-2">
            <P className="flex items-center gap-1.5 text-[12px] font-bold text-gray-900">
              <MapPin className="h-3.5 w-3.5 text-orange-500" /> Pinpoint exact location
            </P>
            <Span className="text-[10.5px] text-gray-400">Drag or tap to adjust</Span>
          </Div>
          <Div className="relative overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
            <MapCanvas ref={mapElRef} className="h-60 w-full" />
            {status === "loading" ? (
              <Div className="absolute inset-0 flex items-center justify-center bg-gray-100 text-sm text-gray-500">Loading the map…</Div>
            ) : null}
            {busy ? (
              <Div className="pointer-events-none absolute left-2 top-2 rounded-lg bg-white/95 px-2.5 py-1 text-xs font-medium text-gray-700 shadow">
                Finding the address…
              </Div>
            ) : null}
          </Div>
          <Div className="mt-2.5 flex items-start gap-2 rounded-xl bg-gray-50 px-3 py-2.5">
            <MapPin className={`mt-0.5 h-4 w-4 shrink-0 ${hasPin ? "text-red-500" : "text-gray-300"}`} />
            <P className={`text-[12.5px] leading-snug ${hasPin ? "font-semibold text-gray-900" : "text-gray-400"}`}>
              {hasPin ? (value?.address || "Address not found — the pin is saved. Add the address below.") : "No location pinned yet. Search above, use GPS, or tap the map."}
            </P>
          </Div>
        </Section>
      </Div>
    );
  }

  return (
    <Div className="space-y-2.5">
      <Div>
        <Input
          ref={inputRef}
          type="text"
          defaultValue={value?.address || ""}
          disabled={disabled || status === "loading"}
          autoComplete="off"
          placeholder={status === "loading" ? "Loading the map…" : "Search the site address, area or landmark"}
          aria-label="Search the site address"
          className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <P className="mt-1 text-xs text-gray-500">
          Choose a suggestion, then tap the map or drag the pin onto the exact plot.
        </P>
      </Div>

      <Div className="relative overflow-hidden rounded-md border border-gray-300 bg-gray-100">
        <MapCanvas ref={mapElRef} className="h-64 w-full" />
        {status === "loading" ? (
          <Div className="absolute inset-0 flex items-center justify-center bg-gray-100 text-sm text-gray-500">
            Loading the map…
          </Div>
        ) : null}
        {busy ? (
          <Div className="pointer-events-none absolute left-2 top-2 rounded bg-white/95 px-2 py-1 text-xs font-medium text-gray-700 shadow">
            Finding the address…
          </Div>
        ) : null}
        <Button
          type="button"
          onClick={useMyLocation}
          disabled={disabled || status !== "ready" || busy}
          className="absolute right-2 top-2 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 shadow ring-1 ring-gray-300 disabled:opacity-50"
        >
          Use my current location
        </Button>
      </Div>

      <Div
        className={`rounded-md border px-3 py-2.5 text-sm ${
          hasPin ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-gray-200 bg-gray-50 text-gray-500"
        }`}
      >
        {hasPin ? (
          <>
            <P className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Pinned location</P>
            <P className="mt-0.5">{value?.address || "Address not found — the pin is saved, add details below."}</P>
          </>
        ) : (
          "No location pinned yet."
        )}
      </Div>
    </Div>
  );
});

export default SiteLocationPicker;
