import { useTranslations } from "next-intl";
import { LoadingRegion, Skeleton, SkeletonRows, SkeletonTiles } from "@/components/ui/Skeleton";

/** The rough shape of a console page (title, figures, a table) while it loads. */
export default function AdminLoading() {
  const t = useTranslations("feedback");
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <Skeleton className="h-9 w-64 max-w-full" />
      <LoadingRegion label={t("loading")}>
        <SkeletonTiles count={3} />
        <SkeletonRows rows={5} columns={4} />
      </LoadingRegion>
    </div>
  );
}
