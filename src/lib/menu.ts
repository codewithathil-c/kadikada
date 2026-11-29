export type MenuItem = { id: number; name: string; desc: string; price: number; emoji: string; tag: string };
export const MENU: MenuItem[] = [
  { id: 1, name: "Butter Chicken", desc: "Creamy tomato gravy, charred chicken", price: 280, emoji: "🍗", tag: "Mains" },
  { id: 2, name: "Paneer Tikka", desc: "Smoky tandoori cottage cheese", price: 220, emoji: "🧀", tag: "Starters" },
  { id: 3, name: "Veg Biryani", desc: "Fragrant basmati, saffron, raita", price: 190, emoji: "🍚", tag: "Mains" },
  { id: 4, name: "Masala Dosa", desc: "Crisp crepe, spiced potato", price: 120, emoji: "🥞", tag: "Breakfast" },
  { id: 5, name: "Gulab Jamun", desc: "Warm syrup-soaked dumplings", price: 80, emoji: "🍮", tag: "Dessert" },
  { id: 6, name: "Mango Lassi", desc: "Chilled yoghurt & Alphonso mango", price: 90, emoji: "🥭", tag: "Drinks" },
];
export const STATUSES = ["placed", "preparing", "out_for_delivery", "delivered"] as const;
export type Status = (typeof STATUSES)[number];
