import { Badge } from "@/components/ui/kit";
import { T } from "@/lib/strings";
import type { OrderStatus } from "@/lib/types";

const tone: Record<OrderStatus, "gray" | "green" | "orange" | "red" | "blue" | "yellow"> = {
  placed: "yellow", accepted: "blue", preparing: "orange", ready: "green", picked_up: "blue", delivered: "green", rejected: "red", cancelled: "red",
};
export const StatusBadge = ({ s }: { s: OrderStatus }) => <Badge tone={tone[s]}>{T.status[s]}</Badge>;
