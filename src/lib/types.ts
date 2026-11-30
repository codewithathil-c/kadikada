export type Role = "admin" | "maker" | "customer" | "delivery";
export type OrderStatus = "placed" | "accepted" | "preparing" | "ready" | "picked_up" | "delivered" | "rejected" | "cancelled";
export type Approval = "pending" | "approved" | "rejected";
export type Tag = "veg" | "egg" | "non_veg";
export type Unit = "plate" | "piece" | "packet";
export type Prep = "pending" | "preparing" | "ready";

export interface Profile { id: string; email: string | null; name: string | null; phone: string | null; blocked: boolean; on_duty: boolean }
export interface Settings { is_open: boolean; closed_message: string; open_time: string; close_time: string; min_order: number; require_item_approval: boolean }
export interface Category { id: string; name: string; sort: number }
export interface Area { id: string; name: string; charge: number; active: boolean }
export interface Address { id: string; label: string | null; house: string; street: string | null; landmark: string | null; area_id: string; lat: number | null; lng: number | null; delivery_areas?: { name: string; charge: number } | null }
export interface FoodItem {
  id: string; maker_id: string; category_id: string | null; name: string; description: string | null; photo_url: string | null;
  price: number; unit: Unit; tag: Tag; qty: number; available: boolean; approval: Approval; admin_note: string | null;
  created_at?: string;
  profiles?: { name: string | null } | null;
}
export interface Order {
  id: string; order_no: number; customer_id: string; status: OrderStatus; customer_name: string; customer_phone: string;
  house: string; street: string | null; landmark: string | null; area_name: string; lat: number | null; lng: number | null;
  note: string | null; subtotal: number; delivery_charge: number; total: number; payment: string;
  est_delivery: string | null; reject_reason: string | null; cancel_reason: string | null;
  delivery_boy_id: string | null; cash_collected: number | null; cash_settled: boolean; created_at: string; delivered_at: string | null;
  order_items?: OrderItem[];
}
export interface OrderItem { id: string; order_id: string; item_id: string | null; maker_id: string; name: string; price: number; qty: number; unit: Unit; prep: Prep }
export interface OrderEvent { id: number; order_id: string; status: OrderStatus; note: string | null; created_at: string }
export interface Notif { id: number; kind: string; title: string; body: string | null; link: string | null; read: boolean; created_at: string }
