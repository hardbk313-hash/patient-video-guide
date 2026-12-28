"use client";

import { useEffect } from "react";
import { withBase } from "@/lib/site";

export function RegisterSW() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const scope = withBase("/");
    navigator.serviceWorker.register(withBase("/sw.js"), { scope }).catch(() => undefined);
  }, []);
  return null;
}
