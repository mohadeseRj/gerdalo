import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Section from "@/components/website/ds/Section";
import AccountNavigation from "@/components/website/account/AccountNavigation";
import AccountBack from "@/components/website/account/AccountBack";

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <Section component="main" sx={{ py: { xs: 3, md: 6 } }}>
      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "224px minmax(0, 1fr)" } }}>
        <Paper variant="outlined" sx={{ display: { xs: "none", lg: "block" }, alignSelf: "start", p: 1, position: "sticky", top: 96 }}>
          <AccountNavigation />
        </Paper>
        <Box sx={{ minWidth: 0 }}><AccountBack />{children}</Box>
      </Box>
    </Section>
  );
}
