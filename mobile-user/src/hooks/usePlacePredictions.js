import { useEffect, useRef, useState } from "react";
import { autocompletePlaces, getPlaceDetails, newSessionToken } from "../api/places";
import useLatest from "./useLatest";

export const MIN_PLACE_QUERY = 3; // the server's minimum

/** Suggestions for what is being typed; `active` is false while the text is only being shown. */
export default function usePlacePredictions(text, active, bias) {
  const [state, setState] = useState({ rows: [], searching: false });
  const tokenRef = useRef(newSessionToken());
  const biasRef = useLatest(bias);
  const query = active ? String(text || "").trim() : "";
  const valid = query.length >= MIN_PLACE_QUERY;

  useEffect(() => {
    if (!valid) return undefined;
    let alive = true;
    const t = setTimeout(() => {
      setState((s) => ({ ...s, searching: true }));
      autocompletePlaces(query, { sessionToken: tokenRef.current, ...biasRef.current })
        .then((rows) => alive && setState({ rows, searching: false }))
        .catch(() => alive && setState({ rows: [], searching: false }));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query, valid, biasRef]);

  const resolve = async (row) => {
    const place = await getPlaceDetails(row.placeId, { sessionToken: tokenRef.current });
    tokenRef.current = newSessionToken();
    if (place?.lat == null) throw new Error("No position");
    return { name: place.address ? row.mainText : "", address: place.address || row.description, lat: place.lat, lng: place.lng };
  };
  return { rows: valid ? state.rows : [], searching: valid && state.searching, resolve };
}
