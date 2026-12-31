export type MapPoint = { latitude: number; longitude: number };
type LocationName = { id: number; name: string; name_en: string };
export type AddressCity = LocationName & MapPoint;
export type AddressProvince = LocationName & { cities: AddressCity[] };

export const identityFields = ["first_name", "last_name", "national_id"] as const;
export type IdentityField = (typeof identityFields)[number];

export type SavedAddress = {
  latitude: number | null;
  longitude: number | null;
  is_default: boolean;
  no_plate?: boolean;
  id: number;
  province_id: number;
  city_id: number;
  address_line: string;
  plate: string | null;
  unit?: string | null;
  postal_code: string;
  recipient_is_other: boolean;
  recipient_name?: string;
  recipient_phone?: string;
};

export type AddressList = { addresses: SavedAddress[]; required_identity: IdentityField[] };
export type AddressCreated = { address: SavedAddress; required_identity: IdentityField[] };

export function locationName(location: LocationName, locale: string) {
  return locale === "fa" ? location.name : location.name_en;
}

export function formatAddressLine(
  address: SavedAddress,
  locale: string,
  translate: (key: "plateValue" | "unitValue", values: Record<string, string>) => string,
) {
  return [
    address.address_line,
    address.plate && !address.no_plate && translate("plateValue", { plate: address.plate }),
    address.unit && translate("unitValue", { unit: address.unit }),
  ].filter(Boolean).join(locale === "fa" ? "، " : ", ");
}
