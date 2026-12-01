/** Guests have no account: remember their order links on this phone so the Orders tab can show them. */
const KEY = "kadiveetta.myOrders";
export interface SavedOrder { token: string; order_no: number; at: string }
export const savedOrders = (): SavedOrder[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
export const saveOrder = (o: SavedOrder) => { try { localStorage.setItem(KEY, JSON.stringify([o, ...savedOrders().filter((x) => x.token !== o.token)].slice(0, 30))); } catch { /* private mode */ } };
