import { getRouteApi } from "@tanstack/react-router";
import { useMemo } from "react";

import { buildCatalog, type Catalog } from "@/lib/catalog";

const root = getRouteApi("__root__");

/** Built-in collections merged with the ones the root route loaded from the owner's server. */
export function useCatalog(): Catalog {
  const remote = root.useLoaderData();
  return useMemo(() => buildCatalog(remote?.collections ?? [], remote?.prices ?? {}), [remote]);
}
