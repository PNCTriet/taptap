"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * Off Day runs as more than one version side by side (/ , /op1, /op2). Each version wraps its routes in
 * this provider so in-app navigation (recap, back to map, sign-in return) stays inside its own path.
 */
const VariantBaseContext = createContext("");

export function VariantBaseProvider({ base, children }: { base: string; children: ReactNode }) {
  return <VariantBaseContext.Provider value={base}>{children}</VariantBaseContext.Provider>;
}

export function useVariantBase() {
  return useContext(VariantBaseContext);
}

/** "/op1" + "/wrapped" -> "/op1/wrapped"; "" + "/wrapped" -> "/wrapped". */
export function withBase(base: string, path: string) {
  return `${base}${path}`;
}
