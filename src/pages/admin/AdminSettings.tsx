import { useEffect, useRef, useState } from "react";
import {
  Bike,
  CalendarClock,
  Check,
  Clock,
  CreditCard,
  GripVertical,
  Layers,
  MapPin,
  Plus,
  Settings as SettingsIcon,
  Store,
  Trash2,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useShop } from "@/lib/shop";
import { hhmm } from "@/lib/format";
import { Field, Input, Select, Skeleton, Switch, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { StickyBar } from "@/components/StickyBar";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { Area, Category, Settings, Slot } from "@/lib/types";

type Db = (fn: () => PromiseLike<{ error: { message: string } | null }>, ok?: string) => Promise<unknown>;
type SettingsTab = "general" | "delivery" | "areas" | "categories" | "payments";

export default function AdminSettings() {
  const { settings, areas, categories, slots, reload } = useShop();
  const { run, busy } = useAction();
  const [tab, setTab] = useState<SettingsTab>("general");
  const [f, setF] = useState(() => toForm(null));
  const [newArea, setNewArea] = useState({ name: "", charge: "" });
  const [newCat, setNewCat] = useState("");
  const slotsRef = useRef<HTMLDivElement>(null);
  const areasRef = useRef<HTMLDivElement>(null);
  const catsRef = useRef<HTMLDivElement>(null);
  const scrollBottom = (ref: React.RefObject<HTMLDivElement | null>) =>
    requestAnimationFrame(() => ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: "smooth" }));
  useEffect(() => {
    if (settings) setF(toForm(settings));
  }, [settings]);

  if (!settings) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-56" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-72 rounded-3xl" />
          <Skeleton className="h-72 rounded-3xl" />
        </div>
      </div>
    );
  }

  const db: Db = (fn, ok) =>
    run(async () => {
      const { error } = await fn();
      if (error) throw new Error(error.message);
      reload();
    }, ok);

  const dirty = JSON.stringify(f) !== JSON.stringify(toForm(settings));
  const save = () =>
    db(
      () =>
        supabase
          .from("shop_settings")
          .update({
            is_open: f.is_open,
            closed_message: f.closed_message,
            min_order: Number(f.min_order) || 0,
            require_item_approval: f.require_item_approval,
            pickup_time: f.pickup_time,
            max_days_ahead: Math.max(0, Math.min(30, parseInt(f.max_days_ahead) || 0)),
            banner: f.banner.trim() || null,
            upi_id: f.upi_id.trim() || null,
            upi_name: f.upi_name.trim() || null,
            whatsapp: f.whatsapp.replace(/\D/g, "").slice(-10) || null,
            fssai: f.fssai.trim() || null,
          })
          .eq("id", 1),
      T.common.saved,
    );

  const tf = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const tabs: { id: SettingsTab; label: string; Icon: typeof SettingsIcon }[] = [
    { id: "general", label: "General", Icon: SettingsIcon },
    { id: "delivery", label: "Delivery", Icon: Bike },
    { id: "areas", label: "Areas & Charges", Icon: MapPin },
    { id: "categories", label: "Food Categories", Icon: Layers },
    { id: "payments", label: "Payments & Contact", Icon: CreditCard },
  ];

  const showAll = tab === "general";

  return (
    <div className="space-y-5 pb-28">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">{T.admin.settings}</h1>
          <p className="text-sm text-muted">Manage your shop, delivery, payments and more.</p>
        </div>
        <Button
          disabled={busy || !dirty || !f.pickup_time}
          onClick={save}
          className="rounded-xl px-4 shadow-sm"
        >
          <Check size={16} />
          Save Changes
        </Button>
      </div>

      {/* Category Tabs */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto py-0.5">
        {tabs.map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition",
                active
                  ? "bg-brand text-white shadow-sm"
                  : "border border-black/[0.07] bg-white text-ink/80 hover:bg-black/[0.03]",
              )}
            >
              <Icon size={14} />
              {label}
            </button>
          );
        })}
      </div>

      {/* 2-Column Bento Grid */}
      <div className={cn("grid items-start gap-4", showAll ? "lg:grid-cols-2" : "max-w-3xl")}>
        {/* Left Column */}
        {(showAll || tab === "delivery") && (
          <div className="space-y-4">
            {showAll && (
              <SettingsCard
                icon={Store}
                title={T.settings.shop}
                subtitle="Control your shop status and basic rules."
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3 rounded-2xl bg-black/[0.03] px-3.5 py-3">
                    <div>
                      <p className="text-sm font-bold text-ink">{f.is_open ? T.admin.shopOpen : T.admin.shopClosed}</p>
                      <p className="text-xs text-muted">{T.settings.openHint}</p>
                    </div>
                    <Switch checked={f.is_open} onChange={(v) => setF({ ...f, is_open: v })} />
                  </div>

                  <Field label={T.settings.closedMessage}>
                    <Input value={f.closed_message} onChange={(e) => setF({ ...f, closed_message: e.target.value })} />
                  </Field>

                  <Field label={T.settings.minOrder}>
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      value={f.min_order}
                      onChange={(e) => setF({ ...f, min_order: e.target.value })}
                    />
                  </Field>

                  <div className="flex items-start justify-between gap-3 rounded-2xl bg-black/[0.03] px-3.5 py-3">
                    <div>
                      <p className="text-sm font-bold text-ink">{T.settings.needApproval}</p>
                      <p className="text-xs text-muted">{T.settings.approvalHint}</p>
                    </div>
                    <Switch
                      checked={f.require_item_approval}
                      onChange={(v) => setF({ ...f, require_item_approval: v })}
                    />
                  </div>
                </div>
              </SettingsCard>
            )}

            <SettingsCard
              icon={Clock}
              title={T.settings.slots}
              subtitle={T.settings.slotsHint}
            >
              <div className="space-y-3">
                <div ref={slotsRef} className="max-h-64 space-y-3 overflow-y-auto pr-1">
                  {slots.map((sl) => (
                    <SlotRow key={sl.id} s={sl} db={db} busy={busy} />
                  ))}
                </div>
                <Button
                  variant="outline"
                  className="w-full rounded-xl border-dashed"
                  disabled={busy}
                  onClick={async () => {
                    await db(() =>
                      supabase.from("slots").insert({
                        name: "New delivery time",
                        kind: "home",
                        start_time: "17:00",
                        end_time: "18:00",
                        cutoff_time: "13:00",
                        sort: slots.length + 1,
                      }),
                    );
                    scrollBottom(slotsRef);
                  }}
                >
                  <Plus size={16} />
                  {T.settings.addSlot}
                </Button>
              </div>
            </SettingsCard>

            <SettingsCard icon={CalendarClock} title="Pickup & Pre-order">
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Field label={T.settings.pickupTime}>
                    <Input type="time" value={f.pickup_time} onChange={tf("pickup_time")} />
                  </Field>
                  <Field label={T.settings.daysAhead}>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={30}
                      value={f.max_days_ahead}
                      onChange={tf("max_days_ahead")}
                    />
                  </Field>
                </div>
                <Field label={T.settings.banner}>
                  <Input
                    value={f.banner}
                    maxLength={160}
                    placeholder="e.g. Fresh items available daily"
                    onChange={tf("banner")}
                  />
                </Field>
              </div>
            </SettingsCard>
          </div>
        )}

        {/* Right Column */}
        {(showAll || tab === "areas" || tab === "categories" || tab === "payments") && (
          <div className="space-y-4">
            {(showAll || tab === "areas") && (
              <SettingsCard
                icon={MapPin}
                title={T.settings.areas}
                subtitle="Add delivery areas, set charges and enable/disable."
              >
                <div className="space-y-2.5">
                  <div ref={areasRef} className="max-h-52 space-y-2.5 overflow-y-auto pr-1">
                    {areas.length === 0 && (
                      <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">{T.settings.noAreas}</p>
                    )}
                    {areas.map((a) => (
                      <AreaRow key={a.id} a={a} db={db} busy={busy} />
                    ))}
                  </div>
                  <div className="flex gap-2 border-t border-dashed border-black/15 pt-3">
                    <Input
                      placeholder={T.settings.areaName}
                      value={newArea.name}
                      onChange={(e) => setNewArea({ ...newArea, name: e.target.value })}
                    />
                    <Input
                      className="w-24 shrink-0"
                      type="number"
                      inputMode="decimal"
                      placeholder="₹ Charge"
                      aria-label="Delivery charge"
                      value={newArea.charge}
                      onChange={(e) => setNewArea({ ...newArea, charge: e.target.value })}
                    />
                    <Button
                      disabled={busy || !newArea.name.trim()}
                      onClick={async () => {
                        await db(() =>
                          supabase
                            .from("delivery_areas")
                            .insert({ name: newArea.name.trim(), charge: Number(newArea.charge) || 0 }),
                        );
                        setNewArea({ name: "", charge: "" });
                        scrollBottom(areasRef);
                      }}
                    >
                      {T.common.add}
                    </Button>
                  </div>
                </div>
              </SettingsCard>
            )}

            {(showAll || tab === "categories") && (
              <SettingsCard
                icon={Layers}
                title={T.settings.categories}
                subtitle="Create and manage food categories."
              >
                <div className="space-y-2.5">
                  <div ref={catsRef} className="max-h-52 space-y-2.5 overflow-y-auto pr-1">
                    {categories.map((c) => (
                      <CatRow key={c.id} c={c} db={db} busy={busy} />
                    ))}
                  </div>
                  <div className="flex gap-2 border-t border-dashed border-black/15 pt-3">
                    <Input
                      placeholder={T.settings.categoryName}
                      value={newCat}
                      onChange={(e) => setNewCat(e.target.value)}
                    />
                    <Button
                      disabled={busy || !newCat.trim()}
                      onClick={async () => {
                        await db(() =>
                          supabase
                            .from("categories")
                            .insert({ name: newCat.trim(), sort: categories.length + 1 }),
                        );
                        setNewCat("");
                        scrollBottom(catsRef);
                      }}
                    >
                      {T.common.add}
                    </Button>
                  </div>
                </div>
              </SettingsCard>
            )}

            {(showAll || tab === "payments") && (
              <SettingsCard icon={CreditCard} title={T.settings.payments}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={T.settings.upiId}>
                    <Input value={f.upi_id} placeholder="name@okbank" autoCapitalize="none" onChange={tf("upi_id")} />
                  </Field>
                  <Field label={T.settings.upiName}>
                    <Input value={f.upi_name} onChange={tf("upi_name")} />
                  </Field>
                  <Field label={T.settings.whatsapp}>
                    <Input inputMode="numeric" value={f.whatsapp} placeholder="98xxxxxxxx" onChange={tf("whatsapp")} />
                  </Field>
                  <Field label={T.settings.fssai}>
                    <Input value={f.fssai} onChange={tf("fssai")} />
                  </Field>
                </div>
              </SettingsCard>
            )}
          </div>
        )}
      </div>

      {dirty && (
        <StickyBar>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-white p-3 shadow-float">
            <p className="pl-1 text-sm font-bold">{T.settings.unsaved}</p>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setF(toForm(settings))}>
                {T.settings.discard}
              </Button>
              <Button disabled={busy || !f.pickup_time} onClick={save}>
                {T.common.save}
              </Button>
            </div>
          </div>
        </StickyBar>
      )}
    </div>
  );
}

function SettingsCard({
  icon: Icon,
  title,
  subtitle,
  children,
}: {
  icon: typeof Store;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-card">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand">
          <Icon size={18} />
        </span>
        <div>
          <h2 className="text-base font-extrabold text-ink">{title}</h2>
          {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

function toForm(s: Settings | null) {
  return {
    is_open: s?.is_open ?? true,
    closed_message: s?.closed_message ?? "",
    min_order: String(s?.min_order ?? 0),
    require_item_approval: s?.require_item_approval ?? true,
    pickup_time: hhmm(s?.pickup_time ?? "15:15"),
    max_days_ahead: String(s?.max_days_ahead ?? 7),
    banner: s?.banner ?? "",
    upi_id: s?.upi_id ?? "",
    upi_name: s?.upi_name ?? "",
    whatsapp: s?.whatsapp ?? "",
    fssai: s?.fssai ?? "",
  };
}

function SlotRow({ s, db, busy }: { s: Slot; db: Db; busy: boolean }) {
  const init = {
    name: s.name,
    kind: s.kind,
    start_time: hhmm(s.start_time),
    end_time: hhmm(s.end_time),
    cutoff_time: hhmm(s.cutoff_time),
  };
  const [f, setF] = useState(init);
  const dirty = JSON.stringify(f) !== JSON.stringify(init);
  const t = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.value });
  return (
    <div className="space-y-2.5 rounded-2xl border border-black/[0.06] bg-black/[0.015] p-3">
      <div className="flex items-center gap-2">
        <Input value={f.name} onChange={t("name")} aria-label={T.settings.slotName} />
        <Switch checked={s.active} onChange={(v) => db(() => supabase.from("slots").update({ active: v }).eq("id", s.id))} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Field label={T.settings.start}>
          <Input type="time" value={f.start_time} onChange={t("start_time")} />
        </Field>
        <Field label={T.settings.end}>
          <Input type="time" value={f.end_time} onChange={t("end_time")} />
        </Field>
        <Field label={T.settings.cutoff}>
          <Input type="time" value={f.cutoff_time} onChange={t("cutoff_time")} />
        </Field>
        <Field label={T.settings.forWho}>
          <Select value={f.kind} onChange={t("kind")}>
            {(["home", "hotel", "any"] as const).map((k) => (
              <option key={k} value={k}>
                {T.settings.kind[k]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {dirty && (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setF(init)}>
            {T.settings.discard}
          </Button>
          <Button
            size="sm"
            disabled={busy || !f.name.trim() || f.end_time <= f.start_time}
            onClick={() =>
              db(() => supabase.from("slots").update({ ...f, name: f.name.trim() }).eq("id", s.id), T.common.saved)
            }
          >
            {T.common.save}
          </Button>
        </div>
      )}
    </div>
  );
}

function AreaRow({ a, db, busy }: { a: Area; db: Db; busy: boolean }) {
  const [name, setName] = useState(a.name);
  const [charge, setCharge] = useState(String(a.charge));
  const dirty = name !== a.name || Number(charge) !== a.charge;
  return (
    <div className="flex items-center gap-2">
      <Input value={name} onChange={(e) => setName(e.target.value)} aria-label={T.settings.areaName} />
      <Input
        className="w-20 shrink-0"
        type="number"
        inputMode="decimal"
        value={charge}
        onChange={(e) => setCharge(e.target.value)}
        aria-label="Delivery charge"
      />
      {dirty && (
        <Button
          size="sm"
          disabled={busy}
          onClick={() =>
            db(
              () =>
                supabase
                  .from("delivery_areas")
                  .update({ name: name.trim(), charge: Number(charge) || 0 })
                  .eq("id", a.id),
              T.common.saved,
            )
          }
        >
          {T.common.save}
        </Button>
      )}
      <Switch checked={a.active} onChange={(v) => db(() => supabase.from("delivery_areas").update({ active: v }).eq("id", a.id))} />
    </div>
  );
}

function CatRow({ c, db, busy }: { c: Category; db: Db; busy: boolean }) {
  const [name, setName] = useState(c.name);
  return (
    <div className="flex items-center gap-2">
      <GripVertical size={16} className="shrink-0 text-black/25" />
      <Input value={name} onChange={(e) => setName(e.target.value)} aria-label={T.settings.categoryName} />
      {name !== c.name && (
        <Button
          size="sm"
          disabled={busy}
          onClick={() => db(() => supabase.from("categories").update({ name: name.trim() }).eq("id", c.id), T.common.saved)}
        >
          {T.common.save}
        </Button>
      )}
      <Button
        size="icon"
        variant="ghost"
        aria-label={T.common.delete}
        disabled={busy}
        onClick={() => confirm(T.common.sure) && db(() => supabase.from("categories").delete().eq("id", c.id))}
      >
        <Trash2 size={16} className="text-muted" />
      </Button>
    </div>
  );
}
