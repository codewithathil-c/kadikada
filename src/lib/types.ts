export type Role = "admin" | "maker" | "customer" | "delivery";
export type OrderStatus = "placed" | "confirmed" | "cooking" | "ready" | "picked_up" | "out_for_delivery" | "delivered" | "rejected" | "cancelled" | "not_delivered" | "refunded";
export type Approval = "pending" | "approved" | "rejected";
export type Tag = "veg" | "egg" | "non_veg";
export type Unit = "plate" | "piece" | "packet";
export type Prep = "pending" | "cooking" | "ready";
export type PayMethod = "cod" | "upi_later" | "upi_now";
export type PaidVia = "cash" | "upi" | "already_paid" | "monthly_bill";

export interface Profile { id: string; email: string | null; name: string | null; phone: string | null; blocked: boolean; on_duty: boolean; language?: "en" | "ml" | null; pickup_address?: string | null; pickup_lat?: number | null; pickup_lng?: number | null }
export interface Settings {
  is_open: boolean; closed_message: string; open_time: string; close_time: string; min_order: number; require_item_approval: boolean;
  pickup_time: string; upi_id: string | null; upi_name: string | null; whatsapp: string | null; fssai: string | null; banner: string | null; max_days_ahead: number;
}
export interface Slot { id: string; name: string; kind: "home" | "hotel" | "any"; start_time: string; end_time: string; cutoff_time: string; sort: number; active: boolean }
export interface Category { id: string; name: string; sort: number }
export interface Area { id: string; name: string; charge: number; active: boolean }
export interface Address { id: string; label: string | null; house: string; street: string | null; landmark: string | null; area_id: string; lat: number | null; lng: number | null; delivery_areas?: { name: string; charge: number } | null }
export interface FoodItem {
  id: string; maker_id: string; category_id: string | null; name: string; name_ml?: string | null; description: string | null; photo_url: string | null;
  price: number; unit: Unit; tag: Tag; qty: number; available: boolean; approval: Approval; admin_note: string | null;
  created_at?: string;
  profiles?: { name: string | null } | null;
}
export interface Order {
  id: string; order_no: number; customer_id: string | null; status: OrderStatus; customer_name: string; customer_phone: string;
  house: string; street: string | null; landmark: string | null; area_name: string; lat: number | null; lng: number | null;
  note: string | null; subtotal: number; delivery_charge: number; total: number; payment: PayMethod;
  payment_status: "unpaid" | "paid" | "refunded"; paid_via: PaidVia | null;
  est_delivery: string | null; reject_reason: string | null; cancel_reason: string | null; not_delivered_reason: string | null; refund_reason: string | null;
  delivery_boy_id: string | null; cash_collected: number | null; upi_collected: number | null; cash_settled: boolean; created_at: string; delivered_at: string | null;
  delivery_date: string; slot_name: string | null; slot_start: string | null; slot_end: string | null; slot_id?: string | null;
  source: "web" | "phone" | "whatsapp" | "standing"; guest: boolean; guest_token?: string;
  order_items?: OrderItem[];
}
export interface OrderItem { id: string; order_id: string; item_id: string | null; maker_id: string; maker_name?: string | null; name: string; price: number; qty: number; unit: Unit; prep: Prep; packed?: boolean; collected?: boolean; food_items?: { photo_url: string | null; tag?: Tag } | null }
export interface OrderEvent { id: number; order_id?: string; status: OrderStatus; note: string | null; created_at: string }
export interface Notif { id: number; kind: string; title: string; body: string | null; link: string | null; read: boolean; created_at: string }
