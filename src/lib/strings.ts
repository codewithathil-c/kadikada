/**
 * ALL interface text lives here. To add Malayalam later, make a second object with the same
 * shape (e.g. `ml`) and pick one by language; no page needs to change.
 */
export const T = {
  app: { name: "kadiveetta", tagline: "Evening snacks from home kitchens" },
  common: {
    loading: "Loading…", save: "Save", saved: "Saved", cancel: "Cancel", close: "Close", edit: "Edit", delete: "Delete", add: "Add",
    search: "Search", confirm: "Confirm", retry: "Retry", call: "Call", openMaps: "Open in Google Maps", all: "All", today: "Today",
    week: "This week", month: "This month", total: "Total", subtotal: "Subtotal", delivery: "Delivery", items: "items", name: "Name",
    phone: "Phone", email: "Email", note: "Note", reason: "Reason", signOut: "Sign out", more: "More", continue: "Continue",
    price: "Price", itemsTitle: "Items", minutes: "minutes", loadMore: "Load more", sure: "Are you sure?",
  },
  nav: { menu: "Menu", cart: "Cart", orders: "Orders", profile: "Profile", toPrepare: "To prepare", myItems: "My items", earnings: "Earnings",
    deliveries: "Deliveries", summary: "Summary", dashboard: "Home", items: "Items", users: "Users", more: "More" },
  auth: {
    loginTitle: "Welcome back", signupTitle: "Create your account", password: "Password", passwordHint: "At least 6 characters",
    login: "Log in", signup: "Sign up", or: "or", google: "Continue with Google", toSignup: "New here? Create an account",
    toLogin: "Already have an account? Log in", checkEmail: "Check your email and click the link to confirm, then log in.",
  },
  onboarding: { title: "Tell us about you", hint: "We need your name and phone so we can deliver your order.", phoneHint: "10-digit Indian mobile number" },
  status: { placed: "Placed", accepted: "Accepted", preparing: "Preparing", ready: "Ready", picked_up: "Out for delivery", delivered: "Delivered", rejected: "Rejected", cancelled: "Cancelled" },
  prep: { pending: "Waiting", preparing: "Preparing", ready: "Ready" },
  approval: { pending: "Pending", approved: "Approved", rejected: "Rejected" },
  unit: { plate: "plate", piece: "piece", packet: "packet" },
  tag: { veg: "Veg", egg: "Egg", non_veg: "Non-veg" },
  role: { admin: "Admin", maker: "Food maker", customer: "Customer", delivery: "Delivery" },
  menu: {
    search: "Search snacks…", soldOut: "Sold out", closed: "Ordering closed", add: "Add", emptyTitle: "Nothing here yet", emptyHint: "No snacks match right now. Check back in the evening!",
    outsideHours: "We're not taking orders right now.", opensAt: (a: string, b: string) => `Ordering is open from ${a} to ${b}.`, fewLeft: (n: number) => `Only ${n} left`,
  },
  cart: {
    title: "Your cart", emptyTitle: "Your cart is empty", emptyHint: "Add some tasty snacks from the menu.", browse: "Browse menu", deliverTo: "Deliver to",
    phone: "Phone", note: "Note for the kitchen (optional)", notePh: "e.g. less spicy", cod: "Payment: cash on delivery", place: "Place order",
    minOrder: (m: string) => `Minimum order is ${m}.`, fixItems: "Some items are sold out or low on stock. Please update your cart.",
    priceNote: "Final prices are confirmed by the shop when you place the order.", blocked: "Your account is blocked. Please contact the shop.",
  },
  addr: {
    add: "Add address", edit: "Edit address", label: "Name this address (optional)", labelPh: "Home, Work…", house: "House name / number", street: "Street",
    landmark: "Landmark", area: "Delivery area", chooseArea: "Choose your area", pinHint: "Tap the map to drop a pin at your doorstep", pinSet: "Pin placed. Drag it to adjust.",
    useMyLocation: "Use my location",
  },
  orders: {
    title: "My orders", number: (n: number) => `Order #${n}`, emptyTitle: "No orders yet", emptyHint: "Your orders will show up here.", again: "Order again", addedToCart: "Items added to your cart",
    notFound: "Order not found", rejectedWhy: "Rejected", cancelledWhy: "Cancelled", estimated: "Estimated delivery", deliveryBoy: "Your delivery partner", timeline: "Order progress",
    deliverTo: "Delivering to", placedAt: "Placed", cancel: "Cancel order",
  },
  profile: { title: "My profile", addresses: "Saved addresses", noAddresses: "No saved addresses yet." },
  items: {
    mine: "My items", add: "Add item", edit: "Edit item", photo: "Photo", description: "Description", todayQty: "Today's quantity", category: "Category", unit: "Unit", tag: "Type",
    availableToday: "Available today", needsApproval: "Changes to the name, price or photo need the admin's approval before customers see the item.",
    adminNote: "Admin note", left: "left", on: "On", off: "Off", emptyTitle: "No items yet", emptyHint: "Add your first snack with a photo and price.",
  },
  queue: { title: "Orders to prepare", emptyTitle: "Nothing to prepare", emptyHint: "New orders appear here as soon as the admin accepts them.", start: "Start preparing", ready: "Mark ready", readyDone: "Ready ✓" },
  earn: { title: "My earnings", note: "Counts delivered orders only.", emptyTitle: "No earnings yet", emptyHint: "Delivered items will be counted here." },
  delivery: {
    title: "My deliveries", onDuty: "On duty", offDuty: "Off duty", dutyHint: "Turn on to receive deliveries", emptyTitle: "No deliveries assigned", emptyHint: "Stay on duty — new orders will show up here.",
    collect: "Collect", pickedUp: "Picked up", waiting: "Waiting for food to be ready", delivered: "Delivered", cashCollected: "Cash collected (₹)", summary: "Today's summary",
    doneToday: "Delivered today", cashToday: "Cash collected today", deliveries: "deliveries", toHandOver: "to hand over", settled: "Settled ✓", noHistory: "No deliveries yet",
  },
  notif: { title: "Notifications", markAll: "Mark all read", emptyTitle: "All caught up", emptyHint: "Updates will appear here." },
  admin: {
    dashboard: "Today", salesToday: "Sales today", ordersToday: "Orders today", waitingApproval: "Items to approve", shopStatus: "Shop", shopOpen: "Open", shopClosed: "Closed",
    noOrdersToday: "No orders yet today", noOrdersHint: "New orders will pop up here with a sound.", newOrderAlert: "New order!", viewOrder: "View order",
    orders: "Orders", searchOrders: "Search by #, name or phone", active: "Active", rejectedCancelled: "Rejected / cancelled", noOrders: "No orders found",
    accept: "Accept order", reject: "Reject", cancelOrder: "Cancel order", assign: "Assign delivery boy", reassign: "Reassign", estimatedIn: "Delivery in about", accepted: "Order accepted",
    assigned: "Delivery boy assigned", deliveryBoy: "Delivery boy", chooseBoy: "Choose…", activeOrders: "active orders", noBoysOnDuty: "No delivery boy is on duty right now.", customer: "Customer",
    notAssigned: "Not assigned yet", notSettled: "Not settled", foodItems: "Food items", noItems: "No items here", approve: "Approve", rejectItem: "Reject item (note for the maker)",
    users: "Users", searchUsers: "Search name, email or phone", you: "you", blocked: "Blocked", block: "Block", unblock: "Unblock", makers: "Food makers", tapForDays: "Tap to see daily earnings",
    deliveryBoys: "Delivery boys", noBoys: "No delivery boys yet", noBoysHint: "Go to Users and change someone's role to Delivery.", markSettled: "Mark cash settled", settledOk: "Marked as settled",
    settings: "Settings", activity: "Activity log", byUser: "User", byAction: "Action", from: "From", to: "To", noActivity: "No activity found", system: "System",
  },
  settings: {
    shop: "Shop", closedMessage: "Message when closed", opens: "Ordering opens", closes: "Ordering closes", minOrder: "Minimum order (₹)", needApproval: "New food items need admin approval",
    areas: "Delivery areas & charges (₹)", areaName: "Area name", categories: "Food categories", categoryName: "Category name",
  },
  actions: {
    order_placed: "Order placed", order_accepted: "Order accepted", order_rejected: "Order rejected", order_cancelled: "Order cancelled", order_assigned: "Delivery assigned",
    order_status_changed: "Order status changed", cash_settled: "Cash settled", item_added: "Item added", item_edited: "Item edited", item_approved: "Item approved", item_rejected: "Item rejected",
    item_pending: "Item sent for approval", item_quantity_changed: "Quantity changed", item_availability_changed: "Availability changed", item_deleted: "Item deleted",
    item_prep_preparing: "Started preparing", item_prep_ready: "Marked ready", role_changed: "Role changed", user_blocked: "User blocked", user_unblocked: "User unblocked",
    duty_changed: "Duty changed", settings_update: "Settings changed", delivery_area_insert: "Area added", delivery_area_update: "Area changed", delivery_area_delete: "Area removed",
    category_insert: "Category added", category_update: "Category changed", category_delete: "Category removed",
  },
} as const;
