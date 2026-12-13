"use client";

import "leaflet/dist/leaflet.css";
import { Alert, Box, Button, Stack } from "@mui/material";
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { Map } from "leaflet";
import { CircleMarker, MapContainer, TileLayer, useMapEvents } from "react-leaflet";
import type { AddressCity, MapPoint } from "./addressTypes";

function MapSelection({ onSelect }: { onSelect: (point: MapPoint) => void }) {
  useMapEvents({ click: ({ latlng }) => onSelect({ latitude: latlng.lat, longitude: latlng.lng }) });
  return null;
}

type Props = { city: AddressCity; point: MapPoint | null; onSelect: (point: MapPoint) => void };

export default function AddressMap({ city, point, onSelect }: Props) {
  const t = useTranslations("common.accountAddresses");
  const map = useRef<Map | null>(null);
  const [tileError, setTileError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  return (
    <Stack spacing={1}>
      <Box role="region" aria-label={t("mapLabel")}
        sx={{ height: { xs: 280, sm: 340 }, position: "relative", isolation: "isolate", overflow: "hidden", borderRadius: 2 }}>
        <MapContainer ref={map} center={[point?.latitude ?? city.latitude, point?.longitude ?? city.longitude]} zoom={13}
          style={{ height: "100%", width: "100%" }}>
          <TileLayer key={attempt} maxZoom={19} url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution={'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}
            eventHandlers={{ tileerror: () => setTileError(true), tileload: () => setTileError(false) }} />
          <MapSelection onSelect={onSelect} />
          {point && <CircleMarker center={[point.latitude, point.longitude]} interactive={false} radius={9}
            pathOptions={{ color: "#fff", weight: 3, fillColor: "#17633d", fillOpacity: 1 }} />}
        </MapContainer>
        <Button size="small" variant="contained" type="button" onClick={() => {
          const center = map.current?.getCenter();
          if (center) onSelect({ latitude: center.lat, longitude: center.lng });
        }} sx={{ position: "absolute", bottom: 23, insetInlineStart: 10, zIndex: 500 }}>
          {t("selectCenter")}
        </Button>
      </Box>
      {tileError && (
        <Alert severity="warning" action={<Button onClick={() => { setTileError(false); setAttempt((previous) => previous + 1); }}>{t("retry")}</Button>}>
          {t("mapError")}
        </Alert>
      )}
    </Stack>
  );
}
