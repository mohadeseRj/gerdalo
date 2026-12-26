import { Alert, Button, Skeleton, Stack, type SxProps, type Theme } from "@mui/material";

export function SectionLoading({ count = 3, item, layout, label }: {
  count?: number;
  item?: SxProps<Theme>;
  layout?: SxProps<Theme>;
  label?: string;
}) {
  return <Stack role="status" aria-label={label} aria-busy sx={layout ?? { gap: 2 }}>
    {Array.from({ length: count }, (_, key) => <Skeleton key={key} variant="rounded" sx={item ?? { height: 72 }} />)}
  </Stack>;
}

export function SectionError({ message, retry, retryLabel, pending }: {
  message: string;
  retry?: () => void;
  retryLabel: string;
  pending?: boolean;
}) {
  return <Alert severity="error" action={retry && <Button onClick={retry} disabled={pending}>{retryLabel}</Button>}>
    {message}
  </Alert>;
}
