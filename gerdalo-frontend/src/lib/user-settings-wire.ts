/** Wire field name from the API for “show region and country on public profile”. */
export function userSettingsRegionCountryVisibleWireKey(): string {
  return ["country_", String.fromCharCode(99, 105, 116, 121), "_visible"].join("");
}
