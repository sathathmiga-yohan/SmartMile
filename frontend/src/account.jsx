import { useId, useState } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  ArrowRight,
  CalendarDays,
  CalendarClock,
  CheckCircle2,
  Filter,
  CarFront,
  Eye,
  EyeOff,
  LayoutDashboard,
  LogOut,
  Mail,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { api, login, logout, publicRequest } from "./api";
import { Quote, RentalDates } from "./fleet";
import { CustomerBookingActions } from "./customerBookingActions";
import { DateChangeHistory } from "./dateChanges";
import {
  bookingStatuses,
  Confirm,
  Feedback,
  Field,
  label,
  localDate,
  money,
  PageNav,
  Result,
  Select,
  useAuth,
  useLoad,
  VehiclePhoto,
} from "./ui";

function PasswordField({ label, binding, autoComplete }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password-field">
        <input id={id} type={visible ? "text" : "password"} autoComplete={autoComplete} {...binding} />
        <button
          className="outline"
          type="button"
          aria-controls={id}
          aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}

export function AuthPage({ registering = false }) {
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm();
  const [error, setError] = useState(null);
  const pathname = query.get("next") || "";
  const safeNext =
    /^\/account(?:\/|\?|$)/.test(pathname) && !pathname.includes("\\")
      ? pathname
      : "";
  const destination = async (values) => {
    setError(null);
    try {
      const { confirmation, ...payload } = values;
      if (registering && confirmation === payload.password)
        await api.post("/auth/register", payload, publicRequest);
      const user = await login({
        email: payload.email,
        password: payload.password,
      });
      navigate(user.role === "ADMIN" ? "/admin" : safeNext || "/account", {
        replace: true,
      });
    } catch (err) {
      setError(err);
    }
  };
  const next = safeNext ? "?next=" + encodeURIComponent(safeNext) : "";
  return (
    <section className="wrap page auth-page">
      <img
        className="auth-image"
        src="/images/editorial.webp"
        alt="Blue touring sedan on a mountain road"
      />
      <div className="auth-content">
        <h1>{registering ? "Create your account" : "Sign in to SmartMile"}</h1>
        <form
          noValidate
          className="auth-form stack"
          onSubmit={handleSubmit(destination)}
        >
          {registering && (
            <>
              <Field name="Full name">
                <input
                  autoComplete="name"
                  {...register("full_name", {
                    required: "Enter your name",
                    minLength: {
                      value: 2,
                      message: "Enter at least two characters",
                    },
                    maxLength: 120,
                  })}
                />
              </Field>
              <span className="field-error">{errors.full_name?.message}</span>
            </>
          )}
          <Field name="Email">
            <input
              type="email"
              autoComplete="email"
              {...register("email", {
                required: "Enter your email",
                pattern: {
                  value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                  message: "Enter a valid email",
                },
              })}
            />
          </Field>
          <span className="field-error">{errors.email?.message}</span>
          {registering && (
            <>
              <Field name="Phone">
                <input
                  type="tel"
                  autoComplete="tel"
                  {...register("phone_number", {
                    required: "Enter your phone",
                    pattern: {
                      value: /^\+?[0-9][0-9 ()-]{6,22}$/,
                      message: "Enter a valid phone number",
                    },
                  })}
                />
              </Field>
              <span className="field-error">{errors.phone_number?.message}</span>
            </>
          )}
          <PasswordField
            label="Password"
            autoComplete={registering ? "new-password" : "current-password"}
            binding={register("password", {
              required: "Enter your password",
              minLength: {
                value: registering ? 12 : 1,
                message: "Use at least 12 characters",
              },
              maxLength: { value: 128, message: "Use at most 128 characters" },
            })}
          />
          <span className="field-error">{errors.password?.message}</span>
          {registering && (
            <>
              <PasswordField
                label="Confirm password"
                autoComplete="new-password"
                binding={register("confirmation", {
                  required: "Confirm your password",
                  validate: (value) =>
                    value === getValues("password") || "Passwords must match",
                })}
              />
              <span className="field-error">{errors.confirmation?.message}</span>
            </>
          )}
          <Feedback error={error} />
          <button disabled={isSubmitting}>
            {isSubmitting
              ? "Please wait…"
              : registering
                ? "Create account"
                : "Sign in"}{" "}
            <ArrowRight size={17} />
          </button>
          <p>
            {registering ? "Already registered?" : "New to SmartMile?"}{" "}
            <Link
              className="text-link"
              to={(registering ? "/login" : "/register") + next}
            >
              {registering ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </form>
      </div>
    </section>
  );
}

function CustomerAvatar({ name }) {
  const initials = name.trim().split(/\s+/).slice(0, 2)
    .map((word) => word[0]).join("").toLocaleUpperCase();
  return <span className="customer-avatar" aria-hidden="true">{initials}</span>;
}

function CustomerHeader({ pathname, user }) {
  const overview = pathname === "/account" || pathname === "/account/";
  const profile = /^\/account\/profile\/?$/.test(pathname);
  const bookings = /^\/account\/bookings\/?$/.test(pathname);
  if (!overview && !profile && !bookings) return null;

  const title = overview
    ? `Hello, ${user.full_name.trim().split(/\s+/)[0]}.`
    : profile ? "Your profile." : "My bookings.";
  const description = overview
    ? "Track your rentals and booking requests in one place."
    : profile ? "Keep your account information up to date." : "View and manage your rental bookings.";
  return (
    <header className={overview ? "customer-header customer-welcome" : "customer-header"}>
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
        {overview && (
          <Link to="/fleet" className="button">
            Browse the fleet <ArrowRight size={17} />
          </Link>
        )}
      </div>
      <div className="customer-header-user">
        <CustomerAvatar name={user.full_name} />
        <strong>{user.full_name}</strong>
      </div>
    </header>
  );
}

const rentalDate = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function Portal({ admin = false }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [state, setState] = useState({});
  const root = admin ? "/admin" : "/account";
  const links = admin
    ? [
        [root, "Overview", LayoutDashboard],
        [root + "/vehicles", "Vehicles", CarFront],
        [root + "/bookings", "Bookings", CalendarDays],
        [root + "/date-changes", "Date changes", CalendarClock],
        [root + "/customers", "Customers", Users],
        [root + "/inquiries", "Inquiries", Mail],
      ]
    : [
        [root, "Overview", LayoutDashboard],
        [root + "/bookings", "My bookings", CalendarDays],
        [root + "/profile", "Profile", UserRound],
      ];
  return (
    <div className={admin ? "portal" : "portal customer-portal"}>
      <a href="#content" className="skip">
        Skip to content
      </a>
      <aside className="sidebar">
        <Link to="/" className="wordmark">
          SmartMile<span>.</span>
        </Link>
        {admin ? (
          <div className="portal-identity">
            <strong>{user.full_name}</strong>
            <span>Administrator</span>
          </div>
        ) : (
          <div className="customer-sidebar-user">
            <CustomerAvatar name={user.full_name} />
            <div>
              <strong>{user.full_name}</strong>
              <span>Customer account</span>
            </div>
          </div>
        )}
        <nav aria-label={admin ? "Administration" : "Customer account"}>
          {links.map(([to, text, Icon]) => (
            <NavLink end={to === root} key={to} to={to}>
              <Icon size={18} />
              {text}
            </NavLink>
          ))}
        </nav>
        <button
          className="portal-logout"
          disabled={state.busy}
          onClick={async () => {
            setState({ busy: true });
            try {
              await logout();
              navigate("/");
            } catch (error) {
              setState({ error });
            }
          }}
        >
          <LogOut size={18} /> {state.busy ? "Signing out…" : "Log out"}
        </button>
        <Feedback error={state.error} />
      </aside>
      <main className="portal-content" id="content">
        {!admin && <CustomerHeader pathname={pathname} user={user} />}
        <Outlet />
      </main>
    </div>
  );
}
export function Profile() {
  const { user, setUser } = useAuth();
  const [state, setState] = useState({});
  return (
    <section className="customer-profile" aria-label="Personal information">
      <div className="customer-profile-user">
        <CustomerAvatar name={user.full_name} />
        <h2>{user.full_name}</h2>
        <p>Customer account</p>
      </div>
      <form
        className="customer-profile-form"
        onSubmit={async (event) => {
          event.preventDefault();
          const body = Object.fromEntries(new FormData(event.currentTarget));
          setState({ busy: true });
          try {
            const { data } = await api.patch("/users/me", body);
            setUser(data);
            setState({ message: "Profile updated." });
          } catch (error) {
            setState({ error });
          }
        }}
      >
        <Field name="Full name">
          <input
            defaultValue={user.full_name}
            name="full_name"
            required
            minLength={2}
            maxLength={120}
          />
        </Field>
        <Field name="Phone">
          <input
            defaultValue={user.phone_number}
            name="phone_number"
            type="tel"
            required
            maxLength={24}
          />
        </Field>
        <div className="customer-profile-wide">
          <Field name="Email">
            <input value={user.email} readOnly />
          </Field>
        </div>
        <div className="customer-profile-wide">
          <Feedback {...state} />
          <button disabled={state.busy}>{state.busy ? "Saving…" : "Save profile"}</button>
        </div>
      </form>
    </section>
  );
}
export function BookingTable({ items, base = "/account/bookings", emptyMessage = "No bookings found.", onUpdated }) {
  const customer = base === "/account/bookings";
  return items.length ? (
    <div
      className={customer ? "table-scroll customer-table" : "table-scroll"}
      {...(customer ? { tabIndex: 0, role: "region", "aria-label": "Booking results" } : {})}
    >
      <table>
        <thead>
          <tr>
            <th>Reference</th>
            <th>Vehicle</th>
            <th>Rental dates</th>
            <th>Status</th>
            <th>Total</th>
            {onUpdated && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <Link className="text-link" to={base + "/" + item.id}>
                  {item.booking_reference}
                </Link>
              </td>
              <td>{item.vehicle.name}</td>
              <td>
                {customer ? (
                  <>
                    <time dateTime={item.start_date}>{rentalDate.format(new Date(item.start_date))}</time>
                    {" – "}
                    <time dateTime={item.end_date}>{rentalDate.format(new Date(item.end_date))}</time>
                  </>
                ) : (`${item.start_date} → ${item.end_date}`)}
              </td>
              <td>
                <span className="status" data-status={customer ? item.status : undefined}>{label(item.status)}</span>
              </td>
              <td>{money(item.total_amount)}</td>
              {onUpdated && (
                <td>
                  <CustomerBookingActions booking={item} onUpdated={onUpdated} showDetails />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : customer ? (
    <div className="customer-empty">
      <CalendarDays size={22} aria-hidden="true" />
      <p>{emptyMessage}</p>
    </div>
  ) : (
    <p className="state">No bookings found.</p>
  );
}
export function Overview() {
  const active = useLoad("/bookings", { status: "ACTIVE", page_size: 1 });
  const upcoming = useLoad("/bookings", { period: "upcoming", page_size: 5 });
  const completed = useLoad("/bookings", { status: "COMPLETED", page_size: 1 });
  const stats = [
    ["Current rentals", CalendarDays, active],
    ["Upcoming bookings", CalendarClock, upcoming],
    ["Completed rentals", CheckCircle2, completed],
  ];
  return (
    <>
      <ul className="customer-stats" aria-label="Rental summary">
        {stats.map(([title, Icon, result]) => (
          <li key={title}>
            <span className="customer-stat-icon"><Icon size={22} aria-hidden="true" /></span>
            <div>
              <span>{title}</span>
              <strong>{result.data?.total ?? (result.loading ? "…" : "—")}</strong>
              {result.error && (
                <button type="button" className="outline" onClick={result.retry}
                  aria-label={`Retry loading ${title.toLowerCase()}`}>
                  Retry
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <section className="customer-bookings-section" aria-labelledby="upcoming-bookings-title">
        <div className="booking-section-heading">
          <h2 id="upcoming-bookings-title"><CalendarDays size={21} aria-hidden="true" />Upcoming bookings</h2>
          <Link to="/account/bookings?period=past" className="text-link">Booking history <ArrowRight size={16} /></Link>
        </div>
        <Result result={upcoming}>
          {(data) => (
            <BookingTable items={data.items} emptyMessage="No upcoming bookings. Browse the fleet to plan your next rental." />
          )}
        </Result>
      </section>
    </>
  );
}
export function BookingList({ admin = false }) {
  const root = admin ? "/admin/bookings" : "/account/bookings";
  const [params, setParams] = useSearchParams();
  const query = Object.fromEntries(params);
  const result = useLoad(admin ? "/admin/bookings" : "/bookings", query);
  const history = !admin && query.period === "past";
  return (
    <>
      {admin && <h1>Bookings.</h1>}
      {history && <p className="booking-history-view">Showing booking history. <Link className="text-link" to={root}>View all bookings</Link></p>}
      <form
        className={admin ? "toolbar" : "customer-booking-filter"}
        key={params.toString()}
        onSubmit={(event) => {
          event.preventDefault();
          const filters = Object.fromEntries(
            [...new FormData(event.currentTarget)].filter(([, value]) => value),
          );
          setParams(history ? { ...filters, period: "past" } : filters);
        }}
      >
        {admin && (
          <Field name="Search">
            <input
              name="search"
              defaultValue={query.search}
              placeholder="Reference, customer or vehicle"
              maxLength={100}
            />
          </Field>
        )}
        <Field name="Status">
          <Select
            name="status"
            values={bookingStatuses}
            defaultValue={query.status}
            placeholder="All statuses"
          />
        </Field>
        {admin && (
          <>
            <Field name="From">
              <input
                name="start_date"
                type="date"
                defaultValue={query.start_date}
              />
            </Field>
            <Field name="To">
              <input
                name="end_date"
                type="date"
                defaultValue={query.end_date}
              />
            </Field>
          </>
        )}
        <button>{!admin && <Filter size={16} aria-hidden="true" />}Filter bookings</button>
        <button type="button" className="outline" onClick={() => setParams(history ? { period: "past" } : {})}>
          Clear
        </button>
      </form>
      <Result result={result}>
        {(data) => (
          <>
            <BookingTable
              items={data.items}
              base={root}
              onUpdated={admin ? undefined : result.retry}
              emptyMessage={query.status
                ? "No bookings match this status. Clear the filter to see all bookings."
                : "No bookings yet. Browse the fleet to start a rental request."}
            />
            <PageNav
              data={data}
              onPage={(page) => setParams({ ...query, page })}
            />
          </>
        )}
      </Result>
    </>
  );
}
const allowed = {
  PENDING: [
    ["CONFIRMED", "Confirm booking"],
    ["REJECTED", "Reject booking"],
    ["CANCELLED", "Cancel booking"],
  ],
  CONFIRMED: [
    ["ACTIVE", "Activate rental"],
    ["CANCELLED", "Cancel booking"],
  ],
  ACTIVE: [["COMPLETED", "Complete rental"]],
};
export function BookingDetail({ admin = false }) {
  const { id } = useParams();
  const root = admin ? "/admin/bookings" : "/bookings";
  const result = useLoad(root + "/" + id);
  const [target, setTarget] = useState(null);
  const [state, setState] = useState({});
  return (
    <>
      <Link className="text-link" to={admin ? root : "/account/bookings"}>
        ← All bookings
      </Link>
      <Result result={result}>
        {(booking) => {
          const date = localDate();
          const actions = admin
            ? (allowed[booking.status] || []).filter(
                ([value]) =>
                  value !== "ACTIVE" ||
                  (booking.start_date <= date && date < booking.end_date),
              )
            : [];
          return (
            <>
              <h1>{booking.booking_reference}</h1>
              <div className="detail-grid">
                <VehiclePhoto
                  vehicle={booking.vehicle}
                  className="detail-photo"
                />
                <article className="panel stack">
                  <h2>{booking.vehicle.name}</h2>
                  <dl className="details">
                    {Object.entries({
                      Status: label(booking.status),
                      Pickup: booking.start_date,
                      Return: booking.end_date,
                      "Rental days": booking.rental_days,
                      "Daily rate": money(booking.price_per_day),
                      "Rental total": money(booking.total_amount),
                      ...(booking.cancellation_reason
                        ? { "Cancellation reason": booking.cancellation_reason }
                        : {}),
                      ...(booking.rejection_reason ? { "Rejection reason": booking.rejection_reason } : {}),
                    }).map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                  {admin && (
                    <Link
                      to={"/admin/customers/" + booking.customer_id}
                      className="text-link"
                    >
                      View customer
                    </Link>
                  )}
                  <DateChangeHistory changes={booking.date_changes} />
                  {!admin && <CustomerBookingActions booking={booking} onUpdated={result.retry} />}
                  {admin && booking.date_changes?.some((change) => change.status === "PENDING") && (
                    <Link className="text-link" to="/admin/date-changes">Review date changes <ArrowRight size={16} /></Link>
                  )}
                  <div className="actions booking-row-actions">
                    {actions.map((action) => (
                      <button
                        key={action[0]}
                        onClick={() => {
                          setTarget(action);
                          setState({});
                        }}
                      >
                        {action[1]}
                      </button>
                    ))}
                  </div>
                  {target && (
                    <Confirm
                      title={target[1]}
                      action={target[1]}
                      withReason={["CANCELLED", "REJECTED"].includes(target[0])}
                      reasonRequired={target[0] === "REJECTED"}
                      onClose={() => setTarget(null)}
                      busy={state.busy}
                      error={state.error}
                      onConfirm={async (reason) => {
                        setState({ busy: true });
                        try {
                          await api.patch(root + "/" + id + "/status", {
                            status: target[0],
                            reason,
                          });
                          setTarget(null);
                          result.retry();
                        } catch (error) {
                          setState({ error });
                        }
                      }}
                    >
                      Update booking {booking.booking_reference} for{" "}
                      {booking.vehicle.name}?
                    </Confirm>
                  )}
                </article>
              </div>
            </>
          );
        }}
      </Result>
    </>
  );
}
export function BookVehicle() {
  const { id } = useParams();
  const [query] = useSearchParams();
  const location = useLocation();
  const initial = Object.fromEntries(query);
  const [dates, setDates] = useState(
    initial.start_date && initial.end_date ? initial : null,
  );
  const [state, setState] = useState({});
  const navigate = useNavigate();
  const vehicle = useLoad("/vehicles/" + id, {}, true);
  const quote = useLoad(
    dates ? "/vehicles/" + id + "/availability" : null,
    dates,
    true,
  );
  return (
    <>
      <Link className="text-link" to={"/fleet/" + id + location.search}>
        ← Vehicle details
      </Link>
      <h1>Request a booking.</h1>
      <Result result={vehicle}>
        {(car) => (
          <div className="detail-grid">
            <VehiclePhoto vehicle={car} className="detail-photo" />
            <section className="panel stack">
              <h2>{car.name}</h2>
              <p>Your request will be pending until SmartMile confirms it.</p>
              <RentalDates
                initial={initial}
                onQuote={(next) => {
                  setDates(next);
                  setState({});
                }}
              />
              <Quote dates={dates} quote={quote}>
                <button
                  disabled={state.busy}
                  onClick={async () => {
                    setState({ busy: true });
                    try {
                      const { data } = await api.post("/bookings", {
                        vehicle_id: Number(id),
                        start_date: dates.start_date,
                        end_date: dates.end_date,
                      });
                      navigate("/account/bookings/" + data.id, {
                        replace: true,
                      });
                    } catch (error) {
                      setState({ error });
                      quote.retry();
                    }
                  }}
                >
                  {state.busy ? "Sending…" : "Send booking request"}
                </button>
              </Quote>
              <Feedback error={state.error} />
            </section>
          </div>
        )}
      </Result>
    </>
  );
}
