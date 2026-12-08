import Link from "next/link";

/** Identifies an independent demo or product without replacing its own navigation. */
export default function StudioEdition({ label, showcase = false }: { label: string; showcase?: boolean }) {
  return (
    <div className="yy-edition">
      <div className="yy-edition-inner">
        <Link href={showcase ? "/portfolio" : "/"}>
          <span aria-hidden="true">↖</span>
          {showcase ? "YY Builds / Portfolio" : "YY Builds"}
        </Link>
        <span className="yy-edition-tag">{label}</span>
      </div>
    </div>
  );
}
