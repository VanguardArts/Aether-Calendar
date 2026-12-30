import { useEffect, useState } from "react";

import type { StoreDoc } from "@/lib/core/store";
import { loadStore, onStoreChange } from "@/lib/data/privateStore";

export function useStore(): StoreDoc | null {
  const [doc, setDoc] = useState<StoreDoc | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => void loadStore().then((d) => live && setDoc(d), () => {});
    read();
    const off = onStoreChange(read);
    return () => {
      live = false;
      off();
    };
  }, []);
  return doc;
}
