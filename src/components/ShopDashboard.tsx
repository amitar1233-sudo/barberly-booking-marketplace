import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Clock,
  ImagePlus,
  Landmark,
  Lock,
  Scissors,
  Store,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";

import { ShopBookings } from "@/components/ShopBookings";
import { ShopEarnings } from "@/components/ShopEarnings";
import {
  addService,
  addSlot,
  addStylist,
  describeError,
  fetchShop,
  formatSlot,
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  removeService,
  removeSlot,
  removeStylist,
  saveShop,
  styleImageUrl,
  type Shop,
  type Stylist,
} from "@/lib/shop";

const tabs = [
  { id: "shop", label: "店鋪與收款" },
  { id: "stylists", label: "理髮師" },
  { id: "services", label: "服務與時段" },
  { id: "bookings", label: "預約紀錄" },
  { id: "earnings", label: "Earnings" },
] as const;
type TabId = (typeof tabs)[number]["id"];

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/** Runs a change, then reloads the shop so the page always shows what was really saved. */
function useShopChange<T>(ownerId: string, change: (input: T) => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["shop", ownerId] }),
  });
}

function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="dash-error">
      {describeError(error)}
    </p>
  );
}

export function ShopDashboard({ ownerId }: { ownerId: string }) {
  const [params, setParams] = useSearchParams();
  const active: TabId = tabs.find((tab) => tab.id === params.get("tab"))?.id ?? "shop";
  const shop = useQuery({ queryKey: ["shop", ownerId], queryFn: () => fetchShop(ownerId) });

  return (
    <main className="dash page-width">
      <span className="eyebrow">
        <Scissors size={15} /> BARBER DASHBOARD
      </span>
      <h1>{shop.data === null ? "建立您的店鋪" : (shop.data?.name ?? "我的店鋪")}</h1>
      {shop.data && (
        <p className="dash-lead">
          主要服務 {shop.data.min_age}–{shop.data.max_age} 歲
          {shop.data.description && ` · ${shop.data.description}`}
        </p>
      )}
      <nav className="dash-tabs" aria-label="店鋪管理">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-current={active === tab.id ? "page" : undefined}
            className={active === tab.id ? "active" : ""}
            onClick={() => setParams({ tab: tab.id })}
          >
            {tab.label}
          </button>
        ))}
      </nav>
      {shop.isPending && <p className="dash-empty">載入中…</p>}
      <ErrorNote error={shop.error} />
      {shop.data !== undefined && (
        <>
          {active === "shop" && <ShopTab ownerId={ownerId} shop={shop.data} />}
          {active !== "shop" && !shop.data && (
            <p className="dash-empty">請先在「店鋪與收款」填寫並儲存店鋪資料。</p>
          )}
          {active === "stylists" && shop.data && <StylistsTab ownerId={ownerId} shop={shop.data} />}
          {active === "services" && shop.data && <ServicesTab ownerId={ownerId} shop={shop.data} />}
          {active === "bookings" && shop.data && <ShopBookings ownerId={ownerId} />}
          {active === "earnings" && shop.data && <ShopEarnings shopId={shop.data.id} />}
        </>
      )}
    </main>
  );
}

function ShopTab({ ownerId, shop }: { ownerId: string; shop: Shop | null }) {
  const payment = shop?.shop_payment_details;
  const [ageError, setAgeError] = useState(false);
  const save = useShopChange(ownerId, (form: FormData) =>
    saveShop(
      ownerId,
      {
        name: text(form, "name"),
        description: text(form, "description"),
        min_age: Number(form.get("min_age")),
        max_age: Number(form.get("max_age")),
      },
      {
        bank_name: text(form, "bank_name"),
        bank_code: text(form, "bank_code"),
        branch_name: text(form, "branch_name"),
        account_name: text(form, "account_name"),
        account_number: text(form, "account_number"),
      },
    ),
  );

  return (
    <form
      className="dash-grid"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const badAges = Number(form.get("min_age")) > Number(form.get("max_age"));
        setAgeError(badAges);
        if (!badAges) save.mutate(form);
      }}
    >
      <section className="dash-card">
        <h2>
          <Store size={20} /> 店鋪資料
        </h2>
        <label htmlFor="name">店鋪名稱</label>
        <input id="name" name="name" defaultValue={shop?.name} maxLength={80} required />
        <label htmlFor="description">店鋪介紹</label>
        <textarea
          id="description"
          name="description"
          rows={4}
          defaultValue={shop?.description}
          maxLength={500}
        />
        <div className="dash-row">
          <div>
            <label htmlFor="min_age">服務年齡（從）</label>
            <input
              id="min_age"
              name="min_age"
              type="number"
              min={0}
              max={120}
              defaultValue={shop?.min_age}
              required
            />
          </div>
          <div>
            <label htmlFor="max_age">服務年齡（到）</label>
            <input
              id="max_age"
              name="max_age"
              type="number"
              min={0}
              max={120}
              defaultValue={shop?.max_age}
              required
            />
          </div>
        </div>
      </section>
      <section className="dash-card">
        <h2>
          <Landmark size={20} /> 收款資訊
        </h2>
        <div className="dash-row">
          <div>
            <label htmlFor="bank_name">銀行名稱</label>
            <input
              id="bank_name"
              name="bank_name"
              defaultValue={payment?.bank_name}
              maxLength={80}
              required
            />
          </div>
          <div>
            <label htmlFor="bank_code">銀行代碼</label>
            <input
              id="bank_code"
              name="bank_code"
              inputMode="numeric"
              pattern="[0-9]{3}"
              title="3 位數字"
              defaultValue={payment?.bank_code}
              required
            />
          </div>
        </div>
        <label htmlFor="branch_name">分行</label>
        <input
          id="branch_name"
          name="branch_name"
          defaultValue={payment?.branch_name}
          maxLength={80}
        />
        <label htmlFor="account_name">戶名</label>
        <input
          id="account_name"
          name="account_name"
          defaultValue={payment?.account_name}
          maxLength={80}
          required
        />
        <label htmlFor="account_number">帳號</label>
        <input
          id="account_number"
          name="account_number"
          inputMode="numeric"
          pattern="[0-9\-]{6,20}"
          title="6 到 20 位數字，可包含連字號"
          autoComplete="off"
          defaultValue={payment?.account_number}
          required
        />
        <p className="dash-hint">
          <Lock size={13} /> 顧客看不到收款資訊；平台撥款給您時，管理員會看到。
        </p>
      </section>
      <div className="dash-actions">
        <button type="submit" className="pill primary-pill" disabled={save.isPending}>
          {save.isPending ? "儲存中…" : "儲存店鋪資料"}
        </button>
        {save.isSuccess && !save.isPending && <span role="status">已儲存</span>}
        {ageError && (
          <p role="alert" className="dash-error">
            起始年齡不能大於結束年齡。
          </p>
        )}
        <ErrorNote error={save.error} />
      </div>
    </form>
  );
}

function StylistsTab({ ownerId, shop }: { ownerId: string; shop: Shop }) {
  const [adding, setAdding] = useState(false);
  const remove = useShopChange(ownerId, removeStylist);

  return (
    <>
      {shop.stylists.map((stylist) => (
        <article key={stylist.id} className="dash-card stylist">
          <figure>
            <img src={styleImageUrl(stylist.style_image_path)} alt={stylist.style_name} />
            <figcaption>髮型風格：{stylist.style_name}</figcaption>
          </figure>
          <div>
            <span className="eyebrow">STYLIST</span>
            <h2>{stylist.name}</h2>
            <span className="barber-tag">{stylist.specialty}</span>
            {stylist.bio && <p className="stylist-bio">{stylist.bio}</p>}
            <p className="dash-hint">
              {stylist.services.length} 個服務 · {stylist.stylist_slots.length} 個時段
            </p>
            <button
              type="button"
              className="dash-remove"
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm(`要移除「${stylist.name}」和其所有服務與時段嗎？`))
                  remove.mutate(stylist);
              }}
            >
              <Trash2 size={14} /> 移除理髮師
            </button>
          </div>
        </article>
      ))}
      <ErrorNote error={remove.error} />
      {adding || shop.stylists.length === 0 ? (
        <StylistForm ownerId={ownerId} shopId={shop.id} onDone={() => setAdding(false)} />
      ) : (
        <button type="button" className="pill outline" onClick={() => setAdding(true)}>
          新增另一位理髮師
        </button>
      )}
    </>
  );
}

function StylistForm({
  ownerId,
  shopId,
  onDone,
}: {
  ownerId: string;
  shopId: string;
  onDone: () => void;
}) {
  const [preview, setPreview] = useState("");
  const [imageError, setImageError] = useState("");
  const add = useShopChange(ownerId, (form: FormData) =>
    addStylist(
      ownerId,
      shopId,
      {
        name: text(form, "stylist_name"),
        specialty: text(form, "specialty"),
        bio: text(form, "bio"),
        style_name: text(form, "style_name"),
      },
      form.get("style_image") as File,
    ),
  );

  function chooseImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (preview) URL.revokeObjectURL(preview);
    setPreview("");
    setImageError("");
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE_BYTES) {
      setImageError("請選擇 5 MB 以內的 PNG、JPG 或 WebP 圖片。");
      e.target.value = "";
      return;
    }
    setPreview(URL.createObjectURL(file));
  }

  return (
    <form
      className="dash-card"
      onSubmit={(e) => {
        e.preventDefault();
        add.mutate(new FormData(e.currentTarget), { onSuccess: onDone });
      }}
    >
      <h2>
        <Scissors size={20} /> 新增理髮師
      </h2>
      <div className="dash-row">
        <div>
          <label htmlFor="stylist_name">理髮師姓名</label>
          <input id="stylist_name" name="stylist_name" maxLength={80} required />
          <label htmlFor="specialty">專長</label>
          <input
            id="specialty"
            name="specialty"
            placeholder="例如：日式兒童剪髮"
            maxLength={80}
            required
          />
          <label htmlFor="bio">自我介紹</label>
          <textarea id="bio" name="bio" rows={4} maxLength={500} />
        </div>
        <div>
          <label htmlFor="style_name">髮型風格名稱</label>
          <input id="style_name" name="style_name" maxLength={80} required />
          <label htmlFor="style_image">髮型風格圖片</label>
          <div className="dash-upload">
            {preview ? (
              <img src={preview} alt="圖片預覽" />
            ) : (
              <ImagePlus size={30} strokeWidth={1.3} />
            )}
            <input
              id="style_image"
              name="style_image"
              type="file"
              accept={IMAGE_TYPES.join(",")}
              onChange={chooseImage}
              required
            />
          </div>
          {imageError && (
            <p role="alert" className="dash-error">
              {imageError}
            </p>
          )}
        </div>
      </div>
      <div className="dash-actions">
        <button type="submit" className="pill primary-pill" disabled={add.isPending}>
          {add.isPending ? "上傳中…" : "新增理髮師"}
        </button>
        <ErrorNote error={add.error} />
      </div>
    </form>
  );
}

function ServicesTab({ ownerId, shop }: { ownerId: string; shop: Shop }) {
  if (shop.stylists.length === 0)
    return <p className="dash-empty">請先到「理髮師」新增一位理髮師。</p>;
  return shop.stylists.map((stylist) => (
    <section key={stylist.id} className="dash-stylist-block">
      <h2 className="dash-stylist-name">
        {stylist.name} <span className="barber-tag">{stylist.specialty}</span>
      </h2>
      <div className="dash-grid">
        <ServiceCard ownerId={ownerId} stylist={stylist} />
        <SlotCard ownerId={ownerId} stylist={stylist} />
      </div>
    </section>
  ));
}

function ServiceCard({ ownerId, stylist }: { ownerId: string; stylist: Stylist }) {
  const add = useShopChange(ownerId, (form: FormData) =>
    addService(stylist.id, {
      name: text(form, "service_name"),
      description: text(form, "service_description"),
      price_twd: Number(form.get("price")),
      duration_minutes: Number(form.get("duration")),
    }),
  );
  const remove = useShopChange(ownerId, removeService);
  const id = (name: string) => `${name}-${stylist.id}`;

  return (
    <div className="dash-card">
      <h2>
        <Scissors size={20} /> 服務項目（{stylist.services.length}）
      </h2>
      <ul className="dash-list">
        {stylist.services.map((service) => (
          <li key={service.id}>
            <div>
              <strong>{service.name}</strong>
              {service.description && <p>{service.description}</p>}
              <small>
                <Clock size={12} /> {service.duration_minutes} 分鐘
              </small>
            </div>
            <b>NT${service.price_twd.toLocaleString("en-US")}</b>
            <button
              type="button"
              className="dash-remove"
              aria-label={`移除服務 ${service.name}`}
              disabled={remove.isPending}
              onClick={() => remove.mutate(service.id)}
            >
              <Trash2 size={15} />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="dash-subform"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          add.mutate(new FormData(form), { onSuccess: () => form.reset() });
        }}
      >
        <label htmlFor={id("service_name")}>服務名稱</label>
        <input id={id("service_name")} name="service_name" maxLength={80} required />
        <label htmlFor={id("service_description")}>服務說明</label>
        <input id={id("service_description")} name="service_description" maxLength={300} />
        <div className="dash-row">
          <div>
            <label htmlFor={id("price")}>價格（NT$）</label>
            <input id={id("price")} name="price" type="number" min={0} max={100000} required />
          </div>
          <div>
            <label htmlFor={id("duration")}>所需時間（分鐘）</label>
            <input id={id("duration")} name="duration" type="number" min={5} max={480} required />
          </div>
        </div>
        <button type="submit" className="pill outline" disabled={add.isPending}>
          新增服務
        </button>
        <ErrorNote error={add.error ?? remove.error} />
      </form>
    </div>
  );
}

function SlotCard({ ownerId, stylist }: { ownerId: string; stylist: Stylist }) {
  const [timeError, setTimeError] = useState(false);
  const add = useShopChange(ownerId, ({ start, end }: { start: Date; end: Date }) =>
    addSlot(stylist.id, start, end),
  );
  const remove = useShopChange(ownerId, removeSlot);
  const id = (name: string) => `${name}-${stylist.id}`;

  return (
    <div className="dash-card">
      <h2>
        <CalendarDays size={20} /> 服務時段（{stylist.stylist_slots.length}）
      </h2>
      <ul className="dash-list">
        {stylist.stylist_slots.map((slot) => {
          const { day, time } = formatSlot(slot);
          return (
            <li key={slot.id}>
              <div>
                <strong>{day}</strong>
              </div>
              <b>{time}</b>
              <button
                type="button"
                className="dash-remove"
                aria-label={`移除時段 ${day} ${time}`}
                disabled={remove.isPending}
                onClick={() => remove.mutate(slot.id)}
              >
                <Trash2 size={15} />
              </button>
            </li>
          );
        })}
      </ul>
      <form
        className="dash-subform"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          // Without an offset these are read in the barber's own time zone.
          const start = new Date(`${text(form, "date")}T${text(form, "start")}`);
          const end = new Date(`${text(form, "date")}T${text(form, "end")}`);
          setTimeError(end <= start);
          if (end > start) add.mutate({ start, end });
        }}
      >
        <label htmlFor={id("date")}>日期</label>
        <input id={id("date")} name="date" type="date" required />
        <div className="dash-row">
          <div>
            <label htmlFor={id("start")}>開始時間</label>
            <input id={id("start")} name="start" type="time" required />
          </div>
          <div>
            <label htmlFor={id("end")}>結束時間</label>
            <input id={id("end")} name="end" type="time" required />
          </div>
        </div>
        <button type="submit" className="pill outline" disabled={add.isPending}>
          新增時段
        </button>
        {timeError && (
          <p role="alert" className="dash-error">
            結束時間必須晚於開始時間。
          </p>
        )}
        <ErrorNote error={add.error ?? remove.error} />
      </form>
    </div>
  );
}
