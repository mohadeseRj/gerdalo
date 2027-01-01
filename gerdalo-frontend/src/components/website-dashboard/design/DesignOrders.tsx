"use client";

import { useEffect, useState } from "react";
import { Box, Chip, Paper, Stack, Typography } from "@mui/material";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import { Link } from "@/i18n/routing";
import apiClient from "@/lib/api-client";
import { PageUrls } from "@/lib/pages";
import { designOrdersEndpoint, jobColumns, type JobCard, type JobColumn } from "@/services/designJobService";
import { date, number, plain } from "../orders/shared";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

export const columnNames: Record<JobColumn, string> = {
  contact: panelMessages.designOrders.contact, coordination: panelMessages.designOrders.coordination, assigned: panelMessages.designOrders.assigned, designing: panelMessages.designOrders.designing,
  review: panelMessages.designOrders.review, approved: panelMessages.designOrders.approved,
};

/** Orders with a pack, by the stage of their design (F-387). Urgent ones come first in every column. */
export default function DesignOrders() {
  const panelText = useTranslations("panel.designOrders");
  const [columns, setColumns] = useState<Record<JobColumn, JobCard[]>>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    apiClient<{ columns: Record<JobColumn, JobCard[]> }>(designOrdersEndpoint, { requiresAuth: true, cache: "no-store", signal: controller.signal })
      .then(data => setColumns(data.columns)).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [retry]);

  if (!columns) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;

  return <Box sx={{ display: "grid", gap: 2, alignItems: "start", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(3, minmax(0, 1fr))" } }}>
    {jobColumns.map(column => <Paper key={column} component="section" variant="outlined" sx={{ p: 2, minWidth: 0 }}>
      <Stack spacing={1.5}>
        <Typography component="h2" variant="h6">{columnNames[column]} · {number.format(columns[column].length)}</Typography>
        {!columns[column].length && <Typography variant="body2" color="text.secondary">{panelText("typography")}</Typography>}
        {columns[column].map(card => <Paper key={card.job} variant="outlined" component={Link} href={PageUrls.WebsiteDashboard.DesignOrder(card.order)}
          sx={{ p: 1.5, display: "block", color: "inherit", textDecoration: "none", overflowWrap: "anywhere" }}>
          <Stack spacing={0.5}>
            <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
              <Typography fontWeight={700}>{panelText("typography2")} {plain.format(card.order)}</Typography>
              {card.urgent && <Chip size="small" color="warning" label={panelText("label")} />}
              {card.changes && <Chip size="small" variant="outlined" label={panelText("label2")} />}
              {card.questions > 0 && <Chip size="small" color="info" label={panelText("label3", { questions: number.format(card.questions) })} />}
            </Stack>
            <Typography variant="body2">{card.product}</Typography>
            {card.designer && <Typography variant="body2" color="text.secondary">{card.designer}</Typography>}
            {card.deadline && column !== "approved" && <Typography variant="body2" color="text.secondary">{panelText("typography3")} {date(card.deadline)}</Typography>}
          </Stack>
        </Paper>)}
      </Stack>
    </Paper>)}
  </Box>;
}
