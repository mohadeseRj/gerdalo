import { Button, Stack, Typography } from "@mui/material";
import Check from "@mui/icons-material/Check";
import { useLocale, useTranslations } from "next-intl";
import { stepFields } from "./SellerFields";
import styles from "./Application.module.css";

export default function ApplicationStepper({ step, completed, busy, onChange }: {
  step: number; completed: number; busy: boolean; onChange: (step: number) => void;
}) {
  const t = useTranslations("common.seller");
  const locale = useLocale();
  const progress = t("progress", { step, total: stepFields.length });
  return <Stack gap={2}>
    <Typography aria-live="polite" fontSize={17}>{progress}</Typography>
    <nav className={styles.steps} aria-label={progress}>
      {stepFields.map((_, index) => {
        const number = index + 1;
        const label = t("step" + number);
        const done = number <= completed && number !== step;
        return <Button key={number} aria-label={label} aria-current={step === number ? "step" : undefined}
          data-completed={done} disabled={busy || number === step || number > completed + 1} onClick={() => onChange(number)}>
          <span>{done ? <Check /> : number.toLocaleString(locale)}</span>
          <span>{label}</span>
        </Button>;
      })}
    </nav>
  </Stack>;
}
