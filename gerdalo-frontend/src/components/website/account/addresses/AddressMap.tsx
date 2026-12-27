"use client";

import "leaflet/dist/leaflet.css";
import { Alert, Autocomplete, Box, Button, Stack, TextField } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Map } from "leaflet";
import { CircleMarker, MapContainer, Tooltip, useMapEvents } from "react-leaflet";
import { locationName, type AddressCity, type MapPoint } from "./addressTypes";

function MapSelection({ onSelect }: { onSelect: (point: MapPoint) => void }) {
  const map = useMapEvents({
    moveend: () => {
      const center = map.getCenter();
      onSelect({ latitude: center.lat, longitude: center.lng });
    },
    click: ({ latlng }) => { map.panTo(latlng); },
  });
  return null;
}

type Props = {
  city: AddressCity;
  cities: AddressCity[];
  point: MapPoint | null;
  onSelect: (point: MapPoint) => void;
  onFailure: (failed: boolean) => void;
};

export default function AddressMap({ city, cities, point, onSelect, onFailure }: Props) {
  const locale = useLocale();
  const t = useTranslations("common.accountAddresses");
  const map = useRef<Map | null>(null);
  const [failed, setFailed] = useState(false);
  const center = point ?? city;
  const scale = Math.cos(center.latitude * Math.PI / 180);
  const distance = (item: AddressCity) =>
    (item.latitude - center.latitude) ** 2 + ((item.longitude - center.longitude) * scale) ** 2;
  const nearest = cities.reduce((best, item) => distance(item) < distance(best) ? item : best);
  const outside = nearest.id !== city.id;

  useEffect(() => {
    onFailure(outside);
  }, [outside, onFailure]);

  function move(item: MapPoint) {
    map.current?.setView([item.latitude, item.longitude], 11);
    onSelect({ latitude: item.latitude, longitude: item.longitude });
  }

  return (
    <Stack spacing={1}>
      <Alert severity="info">{t("localMap")}</Alert>
      <Autocomplete options={cities} getOptionKey={item => item.id} getOptionLabel={item => locationName(item, locale)}
        onChange={(_, item) => { if (item) move(item); }}
        renderInput={params => <TextField {...params} label={t("searchCity")} />} />
      <Box role="region" aria-label={t("mapLabel")}
        sx={{ height: { xs: 280, sm: 340 }, position: "relative", isolation: "isolate", overflow: "hidden", borderRadius: 2 }}>
        <MapContainer ref={map} center={[center.latitude, center.longitude]} zoom={11}
          style={{ height: "100%", width: "100%", background: "var(--paper-100)" }}>
          <MapSelection onSelect={onSelect} />
          {cities.map(item => (
            <CircleMarker key={item.id} center={[item.latitude, item.longitude]} radius={5}
              pathOptions={{ color: "var(--ink-900)", fillColor: "var(--yellow-500)", fillOpacity: 1 }}>
              <Tooltip permanent={item.id === city.id || item.id === nearest.id}>{locationName(item, locale)}</Tooltip>
            </CircleMarker>
          ))}
        </MapContainer>
        <Box sx={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)",
          bgcolor: "var(--yellow-500)", border: "3px solid var(--ink-900)", width: 18, height: 18,
          borderRadius: "var(--radius-pill)", pointerEvents: "none", zIndex: 500 }} />
      </Box>
      <Stack direction="row" flexWrap="wrap">
        <Button type="button" onClick={() => move(city)}>{t("selectCenter")}</Button>
        <Button type="button" onClick={() => {
          setFailed(false);
          if (!navigator.geolocation) return setFailed(true);
          navigator.geolocation.getCurrentPosition(({ coords }) => move(coords), () => setFailed(true));
        }}>{t("myLocation")}</Button>
      </Stack>
      {outside && <Alert severity="warning">{t("outside")} · {locationName(nearest, locale)}</Alert>}
      {failed && <Alert severity="warning">{t("mapError")}</Alert>}
    </Stack>
  );
}
