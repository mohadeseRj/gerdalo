"use client";

import { Tab, Tabs } from "@mui/material";

export default function PanelLanguageTabs<Code extends string>({ id, label, active, languages, onChange }: {
  id: string;
  label: string;
  active: Code | false;
  languages: readonly { code: Code; name: string }[];
  onChange: (code: Code) => void;
}) {
  return (
    <Tabs value={active} onChange={(_, code: Code) => onChange(code)}
      aria-label={label} variant="scrollable" selectionFollowsFocus>
      {languages.map(({ code, name }) => (
        <Tab key={code} value={code} id={`${id}-tab-${code}`}
          aria-controls={`${id}-panel-${code}`} label={name} />
      ))}
    </Tabs>
  );
}
