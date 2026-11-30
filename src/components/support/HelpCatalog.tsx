import { useId } from "react";
import { Link } from "@/i18n/navigation";
import { searchHelp } from "@/product/support/help";

const COPY = {
  en: { label: "Search help articles", placeholder: "Search articles", submit: "Search", empty: "No articles." },
  fr: { label: "Rechercher dans l’aide", placeholder: "Rechercher un article", submit: "Chercher", empty: "Aucun article." },
} as const;

export function HelpCatalog({ locale, query, base }: { locale: "en" | "fr"; query: string; base: "public" | "app" }) {
  const articles = searchHelp(query, locale);
  const copy = COPY[locale];
  const inputId = useId();
  return (
    <div className="flex flex-col gap-4">
      <form className="flex max-w-xl gap-2" method="get" role="search">
        <label htmlFor={inputId} className="sr-only">
          {copy.label}
        </label>
        <input
          id={inputId}
          name="q"
          type="search"
          defaultValue={query}
          placeholder={copy.placeholder}
          enterKeyHint="search"
          className="min-h-11 w-full min-w-0 rounded-md border border-[rgb(var(--ink-rgb)/0.15)] bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus-visible:border-orange"
        />
        <button type="submit" className="min-h-11 shrink-0 rounded-md bg-navy px-4 py-2 text-sm font-semibold text-white">
          {copy.submit}
        </button>
      </form>
      <ul className="flex flex-col gap-2">
        {articles.map((article) => (
          <li key={article.id}>
            <Link
              href={base === "app" ? { pathname: "/app/help/[id]", params: { id: article.id } } : { pathname: "/help/[id]", params: { id: article.id } }}
              className="block rounded-md border border-[rgb(var(--ink-rgb)/0.1)] bg-surface px-4 py-3 transition-colors hover:border-[rgb(var(--ink-rgb)/0.2)] focus-visible:border-orange"
            >
              <span className="text-[15px] font-semibold text-heading">{article.title}</span>
              <span className="mt-1 block text-sm leading-relaxed text-muted">{article.excerpt}</span>
            </Link>
          </li>
        ))}
      </ul>
      {articles.length === 0 ? <p className="text-sm text-muted">{copy.empty}</p> : null}
    </div>
  );
}
