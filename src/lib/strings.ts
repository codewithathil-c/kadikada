import { ml } from "./strings.ml";

/**
 * ALL interface text lives here (English). Malayalam overrides live in strings.ml.ts and are merged
 * on top when the user picks Malayalam; anything not translated falls back to English.
 */
const en = {
  app: { name: "لُقْمَة", tagline: "Evening snacks from home kitchens" },
  common: {
    loading: "Loading…", save: "Save", saved: "Saved", cancel: "Cancel", close: "Close", edit: "Edit", delete: "Delete", add: "Add",
    search: "Search", confirm: "Confirm", retry: "Retry", call: "Call", openMaps: "Open in Google Maps", all: "All", today: "Today",
    week: "This week", month: "This month", total: "Total", subtotal: "Subtotal", delivery: "Delivery", items: "items", name: "Name",
    phone: "Phone", email: "Email", note: "Note", reason: "Reason", signOut: "Sign out", more: "More", continue: "Continue",
    price: "Price", itemsTitle: "Items", back: "Back", less: "Remove one", more1: "Add one", minutes: "minutes", loadMore: "Load more", sure: "Are you sure?",
  },
  nav: { home: "Home", saved: "Saved", menu: "Menu", cart: "Cart", orders: "Orders", profile: "Profile", toPrepare: "Cooking list", myItems: "My items", earnings: "Earnings",
    deliveries: "Run", summary: "Summary", dashboard: "Home", items: "Items", users: "Users", more: "More", newOrder: "New order", report: "Report" },
  auth: {
    headline: "Evening snacks, made at home", subline: "Order from home kitchens in your neighbourhood", footer: "Fresh from home kitchens · Cash or UPI on delivery", browseAsGuest: "Order without an account", loginTitle: "Welcome back", signupTitle: "Create your account", tabLogin: "Log in", tabSignup: "Sign up", password: "Password",
    passwordHint: "At least 6 characters", confirmPassword: "Confirm password", showPassword: "Show password", hidePassword: "Hide password",
    login: "Log in", signup: "Create account", or: "or", google: "Continue with Google", forgot: "Forgot password?",
    phoneTab: "Phone OTP", emailTab: "Email", sendOtp: "Send OTP", verifyOtp: "Verify & continue", resendOtp: "Resend OTP", changeNumber: "Change number",
    otpLabel: "6-digit OTP", otpSent: (p: string) => `We sent a 6-digit code to +91 ${p}`, otpResent: "OTP sent again.",
    forgotTitle: "Reset your password", forgotHint: "Enter your email and we'll send you a link to choose a new password.", sendReset: "Send reset link",
    resetSent: "If that email has an account, a reset link is on its way. Check your inbox (and spam).", backToLogin: "← Back to log in",
    checkEmail: "Almost there! We sent a confirmation link to your email. Open it, then come back and log in.",
    resend: "Resend confirmation email", resent: "Confirmation email sent again.",
    newPasswordTitle: "Choose a new password", newPassword: "New password", savePassword: "Save password", passwordUpdated: "Password updated. You are logged in.",
    setupTitle: "We couldn't load your account", setupHint: "The shop database may not be fully set up yet. If you are the owner, run the SQL files in supabase/migrations, then try again.",
    tryAgain: "Try again", setupGrants: "Permission problem: in the Supabase SQL editor, run supabase/migrations/003_grants.sql, then tap Try again.", urlError: "Login did not complete",
    errors: {
      wrongLogin: "Wrong email or password. Please check and try again.",
      unconfirmed: "Please confirm your email first. Open the link we sent you.",
      exists: "This email is already registered. Please log in instead.",
      weak: "That password is too weak. Use at least 6 characters.",
      mismatch: "The two passwords do not match.",
      rateLimit: "Too many attempts. Please wait a few minutes and try again.",
      signupOff: "New sign-ups are switched off right now.",
      badEmail: "That email address does not look right.",
      offline: "Can't reach the server. Check your internet connection.",
      samePassword: "Choose a password different from your old one.",
      linkExpired: "This link has expired. Please request a new one.",
      phoneDisabled: "Phone OTP is not enabled in Supabase yet. Enable Authentication → Providers → Phone in your Supabase Dashboard.",
      badOtp: "Invalid or expired OTP code. Please check and try again.",
      generic: "Something went wrong. Please try again.",
    },
  },
  onboarding: {
    title: "Welcome! Tell us about you", hint: "We need your name and a verified phone number so we can deliver your order.",
    phoneHint: "10-digit Indian mobile number", cta: "Start ordering", verifyPhone: "Verify phone", verified: "Verified",
    verifyHint: "Verify your phone number with an OTP to continue.",
  },
  status: { placed: "Placed", confirmed: "Confirmed", cooking: "Cooking", ready: "Ready", picked_up: "Picked up", out_for_delivery: "Out for delivery", delivered: "Delivered",
    rejected: "Rejected", cancelled: "Cancelled", not_delivered: "Not delivered", refunded: "Refunded" },
  prep: { pending: "Waiting", cooking: "Cooking", ready: "Ready" },
  approval: { pending: "Pending", approved: "Approved", rejected: "Rejected" },
  unit: { plate: "plate", piece: "piece", packet: "packet" },
  tag: { veg: "Veg", egg: "Egg", non_veg: "Non-veg" },
  role: { admin: "Admin", maker: "Food maker", customer: "Customer", delivery: "Delivery" },
  fav: { save: "Save this snack", remove: "Remove from saved", title: "Saved snacks", emptyTitle: "No saved snacks yet", emptyHint: "Tap the heart on any snack to keep it here for quick ordering.", browse: "Find snacks" },
  home: {
    address: "Delivery address", deliverTo: "Deliver to", addAddress: "Add your address", chooseAddress: "Choose address", openSearch: "Search", closeSearch: "Close search",
    tiles: { all: "All", veg: "Veg", egg: "Egg", non_veg: "Non-veg" }, diet: "Diet",
    chipFavs: "Saved", under: (n: number) => `Under ₹${n}`, filters: "Sort & filter", sortBy: "Sort by", price: "Price", any: "Any", done: "Show snacks", reset: "Reset",
    sort: { rec: "Recommended", low: "Price: low to high", high: "Price: high to low" },
    popular: "Popular picks", fresh: "Fresh today", viewAll: "View all", allSnacks: "All snacks", results: (n: number) => `${n} ${n === 1 ? "snack" : "snacks"} found`, clearFilters: "Clear",
    heroOrder: "Order now", heroBrowse: "Browse menu", heroAdd: "View snack", heroOpenBadge: "Open now", until: (t: string) => `until ${t}`,
    heroLines: ["Fresh.", "Homemade.", "Delicious."], heroSub: "Boiled, fried & sweet evening snacks, made at home and delivered hot.",
    heroClosedSub: (t: string) => `Opens at ${t}`, heroDishKicker: "Fresh today", heroLeft: (n: number) => `Only ${n} left today`,
    heroDeliveryLines: ["At your", "door."], heroDeliverySub: (c: string) => `Delivery from ${c} · pay cash on delivery`, heroCod: "Cash on delivery",
    reorderTitle: "Hungry again?", reorder: "Reorder", saveTitle: "Save your favourites", saveText: "Tap the ♥ on any snack and find it again in Saved.", saveCta: "See saved",
    noMatch: "No snacks match these filters",
  },
  menu: {
    search: "Search snacks…", soldOut: "Sold out", closed: "Closed", add: "Add", emptyTitle: "Nothing here yet", emptyHint: "No snacks match right now. Check back in the evening!",
    noMatchTitle: "No snacks found", noMatchHint: "Try a different word, or clear the search.", clear: "Clear",
    greeting: { morning: "Good morning", afternoon: "Good afternoon", evening: "Good evening" }, tagline: "Fresh snacks from home kitchens",
    pillOpen: (t: string) => `Open · until ${t}`, pillOpensAt: (t: string) => `Opens ${t}`, pillTomorrow: (t: string) => `Opens tomorrow ${t}`,
    outsideHours: "Ordering is closed for now", opensAt: (a: string, b: string) => `Ordering is open from ${a} to ${b}.`,
    closedHint: (a: string) => `You can browse the menu now. Ordering opens at ${a}.`, closedTomorrowHint: (a: string) => `You can browse now and order tomorrow from ${a}.`,
    fewLeft: (n: number) => `Only ${n} left`, count: (n: number) => `${n} ${n === 1 ? "item" : "items"}`, results: (n: number) => `${n} ${n === 1 ? "result" : "results"}`,
    viewCart: "View cart", photoCredit: "Sample photo · credits", otherSection: "More snacks", addToCart: "Add to cart", updateCart: "Update cart", removeFromCart: "Remove", perUnit: (u: string) => `per ${u}`,
  },
  cart: {
    title: "Your cart", emptyTitle: "Your cart is empty", emptyHint: "Add some tasty snacks from the menu.", browse: "Browse menu", deliverTo: "Delivery address",
    phone: "Contact number", note: "Note for the kitchen", notePh: "e.g. less spicy, no onion", cod: "Cash on delivery", codHint: "Pay when your order arrives", place: "Place order",
    minOrder: (m: string) => `Minimum order is ${m}.`, fixItems: "Some items are sold out or low on stock. Please update your cart.",
    priceNote: "Final prices are confirmed by the shop when you place the order.", blocked: "Your account is blocked. Please contact the shop.",
    addMore: "Add more items", bill: "Bill details", itemTotal: "Item total", deliveryFee: "Delivery fee", toPay: "To pay", payment: "Payment", total: "Total",
    reasonAddress: "Choose a delivery address to continue", reasonClosed: "Ordering is closed right now", reasonMin: (m: string) => `Add ${m} more to reach the minimum order`, reasonBlocked: "Your account is blocked",
    placing: "Placing order…", free: "Free", needAddress: "No saved address yet", needAddressHint: "Add where we should deliver your snacks.",
  },
  addr: {
    add: "Add address", edit: "Edit address", label: "Name this address (optional)", labelPh: "Home, Work…", house: "House name / number", street: "Street",
    landmark: "Landmark", area: "Delivery area", chooseArea: "Choose your area", pinHint: "Tap the map to drop a pin at your doorstep", pinSet: "Pin placed. Drag it to adjust.",
    useMyLocation: "Use my location",
  },
  location: {
    title: "Select your location", searchPh: "Search an area or address", turnOn: "Turn on Location", locating: "Finding you…",
    addNew: "Add New Address", request: "Request Address", emptyTitle: "You don't have any saved addresses",
    emptyHint: "Add a new address and continue ordering", savedTitle: "Saved addresses", areasTitle: "Delivery areas",
    gpsDetected: "Current location", gpsDenied: "Location permission denied. Allow location access or add an address manually.",
    noMatches: "No matching areas or addresses found", loginToSave: "Log in to save addresses to your account",
  },
  orders: {
    title: "My Orders", subtitle: "Track your delicious journey", number: (n: number) => `Order #${n}`, emptyTitle: "No orders yet", emptyHint: "Your orders will show up here.", again: "Order Again", addedToCart: "Items added to your cart",
    notFound: "Order not found", rejectedWhy: "Reason", cancelledWhy: "Reason", estimated: "Estimated delivery", arriveBy: "Arriving by", deliveryBoy: "Your delivery partner", timeline: "Order timeline",
    deliverTo: "Delivering to", placedAt: "Placed", cancel: "Cancel order", cancelHint: "You can cancel until the kitchen accepts your order.", track: "Track Order",
    inProgress: "In Progress", past: "Past Orders", viewAll: "View All", showLess: "Show Less", orderCount: (n: number) => `${n} ${n === 1 ? "Order" : "Orders"}`, summary: "Order summary", partnerRole: "Delivery partner",
    step: { placed: "Placed", confirmed: "Confirmed", cooking: "Cooking", ready: "Ready", picked_up: "Picked up", out_for_delivery: "On the way", delivered: "Delivered" },
    hero: {
      placed: ["Order placed", "We'll confirm it at the cutoff time. You can still cancel until then."],
      confirmed: ["Order confirmed", "It's on the cooking list. Fresh cooking starts in the afternoon."],
      cooking: ["Cooking your snacks", "Fresh from the home kitchen."],
      ready: ["Packed and ready", "Our delivery partner is collecting it from the kitchen."],
      picked_up: ["Picked up", "Your snacks have left the kitchen."],
      out_for_delivery: ["On the way to you", "Your order is out for delivery."],
      delivered: ["Delivered. Enjoy!", "Hope you love your snacks."],
      rejected: ["Order not accepted", "Sorry, the kitchen could not take this order."],
      cancelled: ["Order cancelled", "This order was cancelled."],
      not_delivered: ["We couldn't deliver", "Our team will call you to sort it out."],
      refunded: ["Refunded", "Your money has been returned."],
    },
    slot: "Delivery", cookedAt: (t: string) => `Cooked at ${t}`, madeBy: (n: string) => `Made by ${n}`, payStatus: { unpaid: "Not paid yet", paid: "Paid", refunded: "Refunded" },
    cancelUntil: (t: string) => `You can cancel until ${t} on the delivery day.`, saveLink: "Bookmark this page to check your order any time.",
    guestTitle: "Orders on this phone", guestHint: "Orders you placed without logging in are kept on this phone.", login: "Log in to see all your orders",
  },
  profile: { title: "Profile", details: "Your details", addresses: "Saved addresses", noAddresses: "No saved addresses yet.", noAddressesHint: "Save an address once and checkout takes seconds.", accountSection: "Account" },
  items: {
    mine: "My items", add: "Add item", edit: "Edit item", photo: "Photo", description: "Description", todayQty: "Max per day", todayQtyHint: "The most you can make on one day. Orders stop when this is reached.", nameMl: "Name in Malayalam (optional)", category: "Category", unit: "Unit", tag: "Type",
    availableToday: "Available today", needsApproval: "Changes to the name, price or photo need the admin's approval before customers see the item.",
    adminNote: "Admin note", left: "left", on: "On", off: "Off", emptyTitle: "No items yet", emptyHint: "Add your first snack with a photo and price.",
  },
  today: {
    title: "Cooking list", forDay: (d: string) => `For ${d}`, lockedTitle: "Orders are still coming in", lockedHint: (t: string) => `The list is final at ${t}. You'll get an alert.`,
    totals: "Total to cook", orders: (n: number) => `${n} ${n === 1 ? "order" : "orders"}`, startCooking: "Started cooking", allReady: "Ready for pickup", done: "All ready ✓",
    packing: "Packing list", packed: "Packed", pickupBy: (t: string) => `Keep it ready by ${t}`, emptyTitle: "No orders for this day", emptyHint: "Your cooking list appears here when customers order your dishes.",
    tomorrow: "Tomorrow", today: "Today", cooking: "Cooking now", readyN: (a: number, b: number) => `${a} of ${b} ready`, onTheWay: "Collected",
  },
  queue: { secNew: "New — start cooking", secCooking: "Cooking", secReady: "Ready for pickup", startShort: "Start", readyShort: "Ready", startAll: (n: number) => `Start all (${n})`, readyAll: (n: number) => `All ready (${n})`, title: "Orders to prepare", emptyTitle: "Nothing to prepare", emptyHint: "New orders appear here as soon as the admin accepts them.", start: "Start preparing", ready: "Mark ready", readyDone: "Ready ✓" },
  earn: { byDay: "Day by day", title: "My earnings", note: "Counts delivered orders only.", emptyTitle: "No earnings yet", emptyHint: "Delivered items will be counted here." },
  run: {
    title: "Today's run", noRunTitle: "No run assigned", noRunHint: "When the admin assigns today's orders to you, the pickup list shows here.",
    step1: "1. Pick up from kitchens", step2: "2. Deliver", collected: "Collected ✓", collect: "Mark collected", notReady: "Not ready yet", packs: (n: number) => `${n} ${n === 1 ? "pack" : "packs"}`,
    start: "Start deliveries", startHint: "Collect from all kitchens first", delivered: "Delivered", notDelivered: "Not delivered", howPaid: "How did they pay?",
    cash: "Cash", upi: "UPI", alreadyPaid: "Already paid", monthly: "Monthly bill", amount: "Amount received (₹)", showQr: "Show UPI QR", toCollect: "To collect",
    paid: "Paid ✓", reasons: ["Not at home", "Phone not reachable", "Wrong address", "Refused the order", "Other"], cashInHand: "Cash in hand", upiTotal: "UPI received",
    doneCount: (a: number, b: number) => `${a} of ${b} done`, offline: "You're offline: showing the last saved list.", call: "Call", map: "Map", allDone: "All done for today 🎉",
    pending: "Still to deliver", finished: "Done",
    markPickedUp: "Mark picked up", outForDelivery: "Out for delivery", track: "Track",
    updatePayment: "Update payment", paymentUpdated: "Payment updated", timeline: "Delivery tracking", settledBadge: "Settled",
  },
  delivery: {
    onHint: "You will get new orders", map: "Map", history: "Recent days", toHandOverTotal: "Cash to hand over", title: "My deliveries", onDuty: "On duty", offDuty: "Off duty", dutyHint: "Turn on to receive deliveries", emptyTitle: "No deliveries assigned", emptyHint: "Stay on duty — new orders will show up here.",
    collect: "Collect", pickedUp: "Picked up", waiting: "Waiting for food to be ready", delivered: "Delivered", cashCollected: "Cash collected (₹)", summary: "Today's summary",
    doneToday: "Delivered today", cashToday: "Cash collected today", deliveries: "deliveries", toHandOver: "to hand over", settled: "Settled ✓", noHistory: "No deliveries yet",
  },
  pwa: {
    installTitle: "Install لُقْمَة", installText: "Add it to your home screen for one-tap ordering.", installButton: "Install",
    iosInstallText: "Tap the Share icon (□↑) in your browser bar, then “Add to Home Screen”.", dismiss: "Not now",
  },
  push: {
    title: "Phone alerts", subtitle: "Get a sound and a pop-up for new orders and updates, even when the app is closed.",
    turnOn: "Turn on alerts", turnOff: "Turn off", sendTest: "Send a test alert", on: "Alerts are on for this phone ✓",
    testSent: "Test sent. Close or minimise the app and it should arrive in a few seconds.", turnedOff: "Alerts turned off for this phone.",
    bannerTitle: "Never miss an update", bannerText: "Turn on alerts to hear about orders even when the app is closed.",
    denied: "Alerts are blocked in your browser. Open the site settings for this app, allow Notifications, then come back.",
    needsInstall: "On iPhone, alerts only work after you install the app: tap Share, choose “Add to Home Screen”, open لُقْمَة from your home screen, then turn alerts on here.",
    unsupported: "This browser can't show phone alerts. Try Chrome on Android, or install the app.",
    notConfigured: "Phone alerts aren't switched on for this shop yet. (Owner: set VITE_VAPID_PUBLIC_KEY in Vercel and redeploy.)",
    errDenied: "Notifications are blocked for this site. Allow them in your browser settings and try again.",
    errDismissed: "You didn't allow notifications, so alerts stay off.", errUnsupported: "This browser can't show phone alerts.",
    errNotConfigured: "Phone alerts are not set up yet.", errNotReady: "The app is still starting. Please try again in a moment.",
    errSubscribe: "Your browser could not set up alerts. Private/incognito windows do not support them; use a normal window or the installed app.",
  },
  notif: { title: "Notifications", earlier: "Earlier", markAll: "Mark all read", emptyTitle: "All caught up", emptyHint: "Updates will appear here." },
  admin: {
    allReviewed: "All caught up", allReviewedHint: "No dishes are waiting for your approval.", changeRole: "Change role", toCollect: "Cash to collect", settleAll: "Settle all",
    nextStep: "Next step", by: (m: string) => `Made by ${m}`,
    colNew: "New orders", colKitchen: "In the kitchen", colDelivery: "Out for delivery", colDone: "Done", nothingHere: "Nothing here",
    needsAction: "Needs action", last7: "Last 7 days", salesWeek: "Sales", unassigned: "Unassigned", openNow: "Shop is open", closedNow: "Shop is closed", tapToChange: "Tap to change",
    colTitles: "Orders board", allOrders: "All", dashboard: "Today", salesToday: "Sales today", ordersToday: "Orders today", waitingApproval: "Items to approve", shopStatus: "Shop", shopOpen: "Open", shopClosed: "Closed",
    noOrdersToday: "No orders yet today", noOrdersHint: "New orders will pop up here with a sound.", newOrderAlert: "New order!", viewOrder: "View order",
    orders: "Orders", searchOrders: "Search by #, name or phone", active: "Active", rejectedCancelled: "Rejected / cancelled", noOrders: "No orders found",
    accept: "Accept order", reject: "Reject", cancelOrder: "Cancel order", assign: "Assign delivery boy", reassign: "Reassign", estimatedIn: "Delivery in about", accepted: "Order accepted",
    assigned: "Delivery boy assigned", deliveryBoy: "Delivery boy", chooseBoy: "Choose…", activeOrders: "active orders", noBoysOnDuty: "No delivery boy is on duty right now.", customer: "Customer",
    notAssigned: "Not assigned yet", notSettled: "Not settled", foodItems: "Food items", noItems: "No items here", approve: "Approve", rejectItem: "Reject item (note for the maker)",
    users: "Users", searchUsers: "Search name, email or phone", you: "you", blocked: "Blocked", block: "Block", unblock: "Unblock", lastLogin: "Last login", neverLoggedIn: "Never", makers: "Food makers", tapForDays: "Tap to see daily earnings",
    deliveryBoys: "Delivery boys", noBoys: "No delivery boys yet", noBoysHint: "Go to Users and change someone's role to Delivery.", markSettled: "Mark cash settled", settledOk: "Marked as settled",
    settings: "Settings", activity: "Activity log", byUser: "User", byAction: "Action", from: "From", to: "To", noActivity: "No activity found", system: "System",
  },
  checkout: {
    when: "When should we deliver?", slotLeft: (t: string) => `Order in ${t}`, closedAt: (t: string) => `Closed at ${t}`, cutoffNote: (t: string) => `Order before ${t} on the day`,
    you: "Your details", house: "House name / number", street: "Street / road", landmark: "Landmark", area: "Area", pay: "How will you pay?",
    payOpts: { cod: ["Cash on delivery", "Pay the delivery partner"], upi_later: ["UPI on delivery", "Scan the QR when it arrives"], upi_now: ["Pay now by UPI", "Pay now, we'll mark it paid"] },
    loginInstead: "Have an account? Log in", guestNote: "No account needed. We'll send your order link.", successTitle: "Order placed!", successSub: (d: string, w: string) => `Delivery ${d}, ${w}`,
    sendWa: "Send order on WhatsApp", track: "Track my order", payNow: "Pay now", payLater: "Once paid, the shop will mark it as paid.", reasonName: "Enter your name and phone",
    reasonHouse: "Enter your house name and area", reasonSlot: "Choose a delivery time", waText: (n: number, total: string, when: string) => `Hi! I placed order #${n} (${total}) for ${when}.`,
    orderFor: "Ordering for", change: "Change",
  },
  menuPre: {
    cutoff: (slot: string, left: string, t: string) => `Order in ${left} for today's ${slot} delivery (closes ${t})`, tomorrow: (w: string) => `Today's orders are closed. Pre-order now for tomorrow, ${w}.`,
    paused: "We're not taking orders right now", fssai: (n: string) => `FSSAI reg. no. ${n}`, whatsapp: "Order on WhatsApp", forDay: (d: string) => `Stock for ${d}`,
  },
  pay: { scan: "Scan with any UPI app", openApp: "Open UPI app", markPaid: "Mark as paid", paidVia: { cash: "Cash", upi: "UPI", already_paid: "Paid in advance", monthly_bill: "Monthly bill" },
    method: { cod: "Cash on delivery", upi_later: "UPI on delivery", upi_now: "UPI paid now" } },
  lang: { title: "Language", en: "English", ml: "മലയാളം" },
  report: {
    title: "Daily report", sales: "Sales (delivered)", booked: "Booked", cash: "Cash", upi: "UPI", unpaid: "Delivered but unpaid", items: "Dishes sold", makers: "Makers",
    slots: "Orders by delivery time", statuses: "Orders by status", notDelivered: "Not delivered", pieces: "pieces", share: "Share on WhatsApp", none: "No orders for this day",
  },
  newOrder: {
    title: "New order by phone", source: "Order came by", phone: "Phone", whatsapp: "WhatsApp", customer: "Customer", items: "Dishes", add: "Add dish", place: "Save order",
    placed: (n: number) => `Order #${n} saved`, after: "Cutoff has passed: this order goes straight to the cooking list.",
  },
  ops: {
    runCutoff: "Run cutoff now", cutoffDone: (n: number) => `${n} orders confirmed`, assignRun: "Assign delivery run", assignHint: "Give every order for this day and time to one delivery boy.",
    assigned: (n: number) => `${n} orders assigned`, markPaid: "Mark paid", refund: "Refund", retry: "Try delivery again", reject: "Reject", cancel: "Cancel order", paidOk: "Marked as paid",
    pickupAddress: "Pickup address (for the delivery boy)", pickupSaved: "Pickup address saved", forDate: "Delivery date", todayOrders: "Today's deliveries", tomorrowOrders: "Tomorrow",
    phoneOrder: "Phone order", guest: "Guest", payment: "Payment",
  },
  settings: {
    slots: "Delivery times", slotsHint: "Customers pick one of these. Orders close at the cutoff time on the delivery day.", slotName: "Name", start: "From", end: "To", cutoff: "Cutoff",
    kind: { home: "Homes", hotel: "Hotels only", any: "Everyone" }, forWho: "For", addSlot: "Add delivery time", pickupTime: "Pickup from makers at", upiId: "UPI ID", upiName: "Name on UPI",
    whatsapp: "WhatsApp number", fssai: "FSSAI registration number", banner: "Notice on the menu (optional)", daysAhead: "Pre-order up to (days ahead)", payments: "Payments & contact",
    openHint: "Turn off to close the shop immediately.", approvalHint: "New dishes and changes to name, price or photo wait for you to approve.", hours: "Ordering hours", hoursHint: "Customers can browse any time but can only order between these times (India time).", noAreas: "No delivery areas yet. Customers cannot order until you add one.", unsaved: "You have unsaved changes", discard: "Discard",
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
    order_confirmed: "Order confirmed", order_not_delivered: "Not delivered", order_refunded: "Refunded",
  },
};

export type Strings = typeof en;
type DeepPartial<X> = { [K in keyof X]?: X[K] extends (...a: never[]) => unknown ? X[K] : X[K] extends readonly unknown[] ? X[K] : X[K] extends object ? DeepPartial<X[K]> : X[K] };
export type Overrides = DeepPartial<Strings>;

export type Lang = "en" | "ml";
const LANG_KEY = "kadiveetta.lang";
export const savedLang = (): Lang | null => { try { const v = localStorage.getItem(LANG_KEY); return v === "ml" || v === "en" ? v : null; } catch { return null; } };
export const lang: Lang = savedLang() ?? "en";
/** Save the choice and reload so every screen re-renders in the new language. */
export const setLang = (l: Lang, reload = true) => { try { localStorage.setItem(LANG_KEY, l); } catch { /* private mode */ } if (reload && l !== lang) location.reload(); };

function merge<A>(base: A, over: unknown): A {
  if (!over || typeof over !== "object" || Array.isArray(over)) return (over ?? base) as A;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over)) {
    const b = out[k];
    out[k] = b && typeof b === "object" && !Array.isArray(b) && typeof v === "object" && !Array.isArray(v) ? merge(b, v) : v;
  }
  return out as A;
}
export const T: Strings = lang === "ml" ? merge(en, ml) : en;
/** dish name in the chosen language */
export const dishName = (i: { name: string; name_ml?: string | null }) => (lang === "ml" && i.name_ml) || i.name;
