import { getRouteApi } from "@tanstack/react-router";
import { useMemo } from "react";

import { buildCatalog, type Catalog } from "@/lib/catalog";
import { gramRateOf } from "@/lib/shop-rules";

const root = getRouteApi("__root__");

/** Built-in collections merged with the ones the root route loaded from the owner's server. */
export function useCatalog(): Catalog {
  const remote = root.useLoaderData();
  return useMemo(() => buildCatalog(remote?.collections ?? [], remote?.prices ?? {}), [remote]);
}

/** How many GRAM the owner asks for 100 Stars. */
export function useGramRate(): number {
  return gramRateOf(root.useLoaderData()?.prices ?? {});
}
