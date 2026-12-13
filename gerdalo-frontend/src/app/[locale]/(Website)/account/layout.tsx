import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Section from "@/components/website/ds/Section";
import AccountNavigation from "@/components/website/account/AccountNavigation";

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <Section component="main" sx={{ py: { xs: 3, md: 6 } }}>
      <Box sx={{ display: "grid", gap: { xs: 2, md: 3 }, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "224px minmax(0, 1fr)" } }}>
        <AccountNavigation />
        <Box sx={{ minWidth: 0 }}>{children}</Box>
      </Box>
    </Section>
  );
}
