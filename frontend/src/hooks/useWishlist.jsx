import { createContext, useContext, useEffect, useState } from "react";

const WishlistContext = createContext(null);

export function WishlistProvider({ userId, children }) {
  const storageKey = `grosgo-wishlist:${userId}`;
  const [ids, setIds] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(ids)); } catch {}
  }, [storageKey, ids]);

  const toggle = (id) => setIds((current) =>
    current.includes(id) ? current.filter((saved) => saved !== id) : [...current, id]
  );

  return <WishlistContext.Provider value={{ ids, toggle }}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  return useContext(WishlistContext);
}
