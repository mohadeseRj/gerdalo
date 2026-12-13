"use client";

import { Alert, Button, Chip, Link as MuiLink, Pagination, Paper, Stack, Typography } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Link, locales } from "@/i18n/routing";
import apiClient from "@/lib/api-client";
import { formatBlogDate } from "@/lib/blog-utils";
import { PageUrls } from "@/lib/pages";
import { withLocalePrefix } from "@/lib/redirects";

type AccountComment = {
  id: number;
  body: string;
  status: "pending" | "approved" | "rejected";
  is_reply: boolean;
  created_at: string | null;
  blog: { title: string; slug: string; locale: string } | null;
};

type CommentsPage = { data: AccountComment[]; current_page: number; last_page: number };

export default function AccountComments() {
  const t = useTranslations("common.accountComments");
  const locale = useLocale();
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<CommentsPage>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    setResult(undefined);
    setFailed(false);
    if (loading || !userId) return;
    const abort = new AbortController();
    apiClient<CommentsPage>(`/${locale}/v1/account/comments?page=${page}`, {
      requiresAuth: true, signal: abort.signal, cache: "no-store", disable401Redirect: true,
    }).then((comments) => {
      if (abort.signal.aborted) return;
      if (page > comments.last_page) setPage(comments.last_page);
      else setResult(comments);
    }).catch(() => {
      if (!abort.signal.aborted) setFailed(true);
    });
    return () => abort.abort();
  }, [loading, userId, locale, page, retry]);

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Stack spacing={2.5}>
        <Typography component="h1" variant="h5" fontWeight={800}>{t("title")}</Typography>
        {failed || (!loading && !userId) ? (
          <Alert severity="error" action={userId && <Button onClick={() => setRetry((count) => count + 1)}>{t("retry")}</Button>}>
            {t("error")}
          </Alert>
        ) : !result ? <Typography role="status">{t("loading")}</Typography> : result.data.length ? (
          <>
            <Stack component="ul" spacing={2} sx={{ listStyle: "none", m: 0, p: 0 }}>
              {result.data.map((comment) => {
                const blog = comment.blog;
                const sourceLocale = locales.find((supported) => supported === blog?.locale);
                return (
                  <Paper component="li" key={comment.id} variant="outlined" sx={{ p: 2 }}>
                    <Stack spacing={1.5}>
                      <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" justifyContent="space-between" gap={1}>
                        <Typography component="h2" fontWeight={700} sx={{ overflowWrap: "anywhere", minWidth: 0 }}>
                          {blog && sourceLocale ? (
                            <MuiLink href={`${withLocalePrefix(PageUrls.Website.BlogPost(blog.slug), sourceLocale)}#blog-comments`} underline="hover">
                              {blog.title}
                            </MuiLink>
                          ) : t("unavailableSource")}
                        </Typography>
                        <Chip size="small" variant="outlined" label={t(`statuses.${comment.status}`)} />
                      </Stack>
                      <Typography sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{comment.body}</Typography>
                      <Stack direction="row" useFlexGap flexWrap="wrap" gap={1.5} color="text.secondary">
                        <Typography variant="body2">{t(comment.is_reply ? "reply" : "comment")}</Typography>
                        {comment.created_at && <Typography component="time" dateTime={comment.created_at} variant="body2">
                          {formatBlogDate(comment.created_at, locale)}
                        </Typography>}
                      </Stack>
                    </Stack>
                  </Paper>
                );
              })}
            </Stack>
            {result.last_page > 1 && <Pagination count={result.last_page} page={result.current_page}
              onChange={(_, selected) => { setResult(undefined); setPage(selected); }} />}
          </>
        ) : (
          <Stack spacing={1.5} alignItems="flex-start">
            <Typography color="text.secondary">{t("empty")}</Typography>
            <Button component={Link} href={PageUrls.Website.BlogList} variant="outlined">{t("browse")}</Button>
          </Stack>
        )}
      </Stack>
    </Paper>
  );
}
