import { useEffect } from "react";

export function useDocumentTitle(title: string) {
  useEffect(() => {
    const prev = document.title;
    document.title = title ? `${title} | KVS Arrango` : "KVS Arrango";
    return () => { document.title = prev; };
  }, [title]);
}
