import Image from "next/image";
import type { ArtMotif, IndustryLocale, PhotoSlot } from "@/content/industries/types";

/**
 * Original line drawings, one per motif: thin paper strokes with a single
 * ember accent. They stand in for licensed photography until the owner
 * supplies images (PhotoSlot.src). 0 0 200 160 viewBox.
 */
const MOTIFS: Record<ArtMotif, { lines: string; accent: string }> = {
  pipe: {
    lines:
      "M20 52h70a14 14 0 0 1 14 14v58 M20 68h62 M104 124h76 M118 108h62 M80 46v28 M64 46v28 M152 102v28 M168 102v28",
    accent: "M120 132c0 7-5 12-5 12s-5-5-5-12a5 5 0 0 1 10 0z",
  },
  roof: {
    lines:
      "M24 92 100 34l76 58 M40 80v58h120V80 M84 138v-34h32v34 M132 62V40h16v34 M56 100h20v16H56z",
    accent: "M124 100h20v16h-20z",
  },
  snow: {
    lines:
      "M16 128h168 M30 112h76l14-26h28l18 26h18 M44 128a10 10 0 1 0 0-1 M150 128a10 10 0 1 0 0-1 M22 112l-6 16",
    accent:
      "M60 40v24 M48 46l24 12 M48 58l24-12 M132 28v16 M124 32l16 8 M124 40l16-8",
  },
  building: {
    lines:
      "M44 138V30h72v108 M116 62h44v76 M28 138h148 M58 46h12v12H58z M90 46h12v12H90z M58 74h12v12H58z M90 74h12v12H90z M58 102h12v12H58z M130 78h14v12h-14z M130 104h14v12h-14z",
    accent: "M72 138v-20h16v20z",
  },
  keys: {
    lines:
      "M62 74a22 22 0 1 0 0.1 0 M84 82h80 M144 82v18 M160 82v12 M40 120h120",
    accent: "M58 82a6 6 0 1 0 0.1 0",
  },
  garage: {
    lines:
      "M20 60 100 30l80 30v80 M20 60v80 M40 140V76h120v64 M40 92h120 M40 108h120 M40 124h120",
    accent: "M68 124a8 8 0 1 0 0.1 0 M132 124a8 8 0 1 0 0.1 0",
  },
  salon: {
    lines:
      "M70 30h60v62H70z M100 92v22 M74 138h52 M86 114h28l6 24H80z M150 52l20 40 M162 52l-12 40",
    accent: "M100 48a10 14 0 1 0 0.1 0",
  },
  toolbelt: {
    lines:
      "M24 70h152 M24 82h152 M48 82v44h30V82 M122 82v34h26V82 M92 50v20 M108 50v20 M92 50h16",
    accent: "M60 96h6v18h-6z",
  },
  airflow: {
    lines:
      "M26 60h96a14 14 0 1 0-14-14 M26 84h126a14 14 0 1 1-14 14 M26 108h70a12 12 0 1 1-12 12",
    accent: "M164 40v24 M152 52h24",
  },
  spark: {
    lines: "M30 132h140 M60 132V60h80v72 M76 76h48v22H76z M88 112h24",
    accent: "M104 22 88 52h16l-8 26 26-36h-16l8-20z",
  },
  leaf: {
    lines:
      "M30 130c40-6 70-40 76-96 30 30 30 84-20 104 M106 34 58 122 M18 138h164",
    accent: "M150 70a12 12 0 1 0 0.1 0",
  },
  table: {
    lines:
      "M66 76a34 34 0 1 0 68 0a34 34 0 1 0-68 0 M78 76a22 22 0 1 0 44 0a22 22 0 1 0-44 0 M40 40v16a7 7 0 0 0 14 0V40 M47 40v72 M152 112V40c9 8 10 24 7 34h-7 M20 134h160",
    accent: "M90 84c1-12 10-17 21-15c0 11-8 19-21 15z M90 84l12-9",
  },
  bell: {
    lines: "M52 108a48 48 0 0 1 96 0z M40 108h120v11H40z M100 60v-8 M92 48h16 M20 134h160",
    accent: "M56 52l-9-9 M144 52l9-9 M100 36V24",
  },
  ledger: {
    lines:
      "M100 44c-14-8-34-8-54-4v76c20-4 40-4 54 4c14-8 34-8 54-4V40c-20-4-40-4-54 4z M100 44v76 M58 58h28 M58 72h28 M58 86h18 M114 58h28",
    accent: "M114 74h28 M114 90l6 6 12-12",
  },
  pole: {
    lines:
      "M82 34h36 M82 124h36 M87 34v90 M113 34v90 M90 34a10 10 0 0 1 20 0 M90 124a10 10 0 0 0 20 0 M20 142h160",
    accent: "M87 58l26-18 M87 80l26-18 M87 102l26-18 M87 122l26-16",
  },
  scissors: {
    lines:
      "M62 106a13 13 0 1 0 0.1 0 M138 106a13 13 0 1 0 0.1 0 M69 108l57-78 M131 108L74 30 M20 142h160",
    accent: "M100 62a4 4 0 1 0 0.1 0",
  },
};

/** A motif on its own, for small spots such as the Solutions menu. */
export function MotifIcon({ motif, width = 40 }: { motif: ArtMotif; width?: number }) {
  const art = MOTIFS[motif];
  return (
    <svg viewBox="0 0 200 160" width={width} height={width * 0.8} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path pathLength={1} d={art.lines} stroke="#f4f1ec" strokeOpacity="0.85" strokeWidth="5" />
      <path pathLength={1} d={art.accent} stroke="var(--color-orange)" strokeWidth="6" />
    </svg>
  );
}

export function IndustryArt({
  id,
  motif,
  caption,
  className = "",
}: {
  /** Unique on the page: names the SVG pattern. */
  id: string;
  motif: ArtMotif;
  /** Left out where the drawing sits next to its own title. */
  caption?: string;
  className?: string;
}) {
  const art = MOTIFS[motif];
  return (
    <figure
      className={`tc-industry-art relative m-0 flex h-full flex-col justify-between overflow-hidden rounded-[var(--radius-lg)] border border-white/10 bg-ink-panel ${className || "min-h-[160px]"}`}
    >
      <svg
        viewBox="0 0 200 160"
        aria-hidden="true"
        focusable="false"
        className="absolute inset-0 h-full w-full"
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <pattern id={`grid-${id}`} width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M20 0H0v20" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="200" height="160" fill={`url(#grid-${id})`} />
        <path
          pathLength={1}
          data-art="lines"
          d={art.lines}
          fill="none"
          stroke="rgba(244,241,236,0.78)"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          pathLength={1}
          data-art="accent"
          d={art.accent}
          fill="none"
          stroke="var(--color-orange)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {caption ? (
        <figcaption className="relative mt-auto p-4 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-white/70">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

/**
 * A photo slot: the owner's licensed photo when one is set, otherwise the
 * original composition above. Photos are local files only (validated), with
 * explicit dimensions, lazy-loaded unless `priority`.
 */
export function IndustryPhoto({
  slot,
  locale,
  className = "",
  sizes = "(min-width: 1024px) 40vw, 100vw",
  priority = false,
  captioned = true,
}: {
  slot: PhotoSlot;
  locale: IndustryLocale;
  className?: string;
  sizes?: string;
  priority?: boolean;
  captioned?: boolean;
}) {
  if (slot.src && slot.width && slot.height) {
    return (
      <figure className={`relative m-0 overflow-hidden rounded-[var(--radius-lg)] ${className}`}>
        <Image
          src={slot.src}
          alt={slot.alt[locale]}
          width={slot.width}
          height={slot.height}
          sizes={sizes}
          priority={priority}
          className="h-full w-full object-cover"
        />
      </figure>
    );
  }
  return <IndustryArt id={slot.id} motif={slot.motif} caption={captioned ? slot.caption[locale] : undefined} className={className} />;
}
