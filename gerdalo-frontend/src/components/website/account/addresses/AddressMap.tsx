"use client";

import "leaflet/dist/leaflet.css";
import LocationOnIcon from "@mui/icons-material/LocationOn";
import { Alert, Box, Stack } from "@mui/material";
import { useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MapContainer, TileLayer, useMapEvents } from "react-leaflet";
import { locationName, type AddressCity, type MapPoint } from "./addressTypes";

const streetZoom = 16;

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
  onOutside: (outside: boolean) => void;
  onReady: () => void;
  onLoadError: () => void;
};

export default function AddressMap({ city, cities, point, onSelect, onOutside, onReady, onLoadError }: Props) {
  const locale = useLocale();
  const t = useTranslations("common.accountAddresses");
  const center = point ?? city;
  const scale = Math.cos(center.latitude * Math.PI / 180);
  const distance = (item: AddressCity) =>
    (item.latitude - center.latitude) ** 2 + ((item.longitude - center.longitude) * scale) ** 2;
  const nearest = cities.reduce((best, item) => distance(item) < distance(best) ? item : best);
  const outside = nearest.id !== city.id;

  useEffect(() => {
    onOutside(outside);
  }, [outside, onOutside]);

  return (
    <Stack spacing={1}>
      <Box role="region" aria-label={t("mapLabel")}
        sx={{ height: { xs: 280, sm: 340 }, position: "relative", isolation: "isolate", overflow: "hidden", borderRadius: 2 }}>
        <MapContainer center={[center.latitude, center.longitude]} zoom={streetZoom}
          style={{ height: "100%", width: "100%", background: "var(--paper-100)" }}>
          <TileLayer
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
            attribution={'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}
            eventHandlers={{ load: onReady, tileerror: onLoadError }}
          />
          <MapSelection onSelect={onSelect} />
        </MapContainer>
        <LocationOnIcon sx={{
          position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -91.6667%)",
          fontSize: 44, color: "var(--yellow-500)", stroke: "var(--ink-900)", strokeWidth: 1,
          pointerEvents: "none", zIndex: 500,
        }} />
      </Box>
      {outside && <Alert severity="warning">{t("outside")} · {locationName(nearest, locale)}</Alert>}
    </Stack>
  );
}
