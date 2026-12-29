import { Box, Skeleton, Stack } from "@mui/material";
import Section from "@/components/website/ds/Section";
import { productGrid } from "@/components/website/products/product-grid";

export default function DesignerPageSkeleton() {
  return (
    <Section>
      <Stack spacing={3} sx={{ py: { xs: 3, md: 6 } }} aria-busy="true">
        <Skeleton variant="rounded" sx={{ height: 220, borderRadius: "var(--radius-lg)" }} />
        <Box sx={productGrid}>
          {[0, 1, 2, 3].map(key => <Skeleton key={key} variant="rounded" sx={{ height: 250 }} />)}
        </Box>
      </Stack>
    </Section>
  );
}
