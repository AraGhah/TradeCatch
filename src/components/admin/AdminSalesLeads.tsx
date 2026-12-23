"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  salesLeadPageSchema,
  type SalesLead,
  type SalesLeadPage,
} from "@/product/sales-crm/types";
import { useAdminData } from "./console/api";
import {
  Badge,
  DataState,
  DataTable,
  PageHeader,
  Pager,
  formatDateTime,
  useLoadErrorText,
  useLocaleTag,
  type Column,
  type Tone,
} from "./console/ui";

const MAX_PAGE = 1000;
const STAGE_TONE: Record<SalesLead["stage"], Tone> = {
  new: "info",
  contacted: "neutral",
  qualified: "warn",
  won: "good",
  lost: "bad",
};
const parsePage = (body: unknown): SalesLeadPage => salesLeadPageSchema.parse(body);

export function AdminSalesLeads() {
  const t = useTranslations("admin.sales");
  const locale = useLocaleTag();
  const loadError = useLoadErrorText();
  const [page, setPage] = useState(1);
  const { data, error, loading, refresh, updatedAt } = useAdminData<SalesLeadPage>(
    `/api/admin/sales-leads?page=${page}`,
    { parse: parsePage },
  );

  const columns: Column<SalesLead>[] = [
    {
      id: "company",
      header: t("company"),
      primary: true,
      cell: (lead) => (
        <>
          <p className="font-semibold text-navy">{lead.company}</p>
          <p className="font-normal">{[lead.city, lead.trade].filter(Boolean).join(" · ")}</p>
          <p className="mt-1 break-all text-xs font-normal text-navy/70">{lead.id}</p>
        </>
      ),
    },
    {
      id: "contact",
      header: t("contact"),
      cell: (lead) => (
        <>
          <p>{lead.firstName} {lead.lastName}</p>
          <p className="break-all">{lead.email}</p>
          <p>{lead.phone}</p>
          <p>{lead.language === "fr" ? "Français" : "English"}</p>
        </>
      ),
    },
    {
      id: "request",
      header: t("request"),
      cell: (lead) => (
        <div className="flex max-w-sm flex-col items-start gap-1.5">
          <Badge tone={STAGE_TONE[lead.stage]}>{t(`stages.${lead.stage}`)}</Badge>
          <p className="whitespace-pre-wrap break-words">{lead.mainProblem}</p>
        </div>
      ),
    },
    {
      id: "received",
      header: t("received"),
      cell: (lead) => formatDateTime(lead.createdAt, locale),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={t("title")} intro={t("intro")} onRefresh={refresh} loading={loading} updatedAt={updatedAt} />
      <DataState
        loading={loading}
        error={error}
        hasData={Boolean(data)}
        empty={data?.leads.length === 0}
        emptyText={t("empty")}
        onRetry={refresh}
        errorText={loadError(error, t("error"))}
        loadingLabel={t("loading")}
      >
        <DataTable columns={columns} rows={data?.leads ?? []} rowKey={(lead) => lead.id} caption={t("title")} />
      </DataState>
      {data ? (
        <Pager page={page} hasNext={data.hasMore && page < MAX_PAGE} onPage={setPage} busy={loading} />
      ) : null}
    </div>
  );
}
