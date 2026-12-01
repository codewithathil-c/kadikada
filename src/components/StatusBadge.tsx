import { Badge } from "@/components/ui/kit";
import { T } from "@/lib/strings";
import type { OrderStatus } from "@/lib/types";

const tone: Record<OrderStatus, "gray" | "green" | "orange" | "red" | "blue" | "yellow"> = {
  placed: "yellow", confirmed: "blue", cooking: "orange", ready: "green", picked_up: "blue", out_for_delivery: "blue", delivered: "green", rejected: "red", cancelled: "red",
  not_delivered: "red", refunded: "gray",
};
export const StatusBadge = ({ s }: { s: OrderStatus }) => <Badge tone={tone[s]}>{T.status[s]}</Badge>;
