import { PendingLink as Link } from "@/components/f1/pending-link"

export interface Crumb {
  name: string
  href: string
}

/** Visible breadcrumb trail. The last crumb is the current page and isn't a link. Pair with generateBreadcrumbSchema. */
export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-[15px] text-[#8f8f8f]">
      <ol className="flex flex-wrap items-center gap-y-1">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1
          return (
            <li key={c.href} className="flex items-center">
              {last ? (
                <span aria-current="page" className="text-bone">
                  {c.name}
                </span>
              ) : (
                <Link href={c.href} className="underline-offset-4 hover:text-white hover:underline">
                  {c.name}
                </Link>
              )}
              {/* As wide on the right as the room a link keeps for its spinner. */}
              {!last && <span aria-hidden className="mr-4.5">/</span>}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
