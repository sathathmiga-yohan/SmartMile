import { useContext, useEffect, useState, createContext } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import {
  ArrowRight,
  CarFront,
  ChevronLeft,
  ChevronRight,
  Fuel,
  Gauge,
  Users,
} from "lucide-react";
import { api, errorText, imageURL, observeSession, refresh } from "./api";

const AuthContext = createContext();
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState({ ready: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    observeSession(setUser);
    refresh()
      .then(() => setSession({ ready: true }))
      .catch((error) => setSession({ ready: true, error }));
  }, [attempt]);
  function retrySession() {
    setSession({ ready: false });
    setAttempt((value) => value + 1);
  }
  return (
    <AuthContext.Provider value={{ user, setUser, ...session, retrySession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function Guard({ role, children }) {
  const { user, ready, error, retrySession } = useAuth();
  const location = useLocation();
  if (!ready) return <Loading />;
  if (!user && error) return <Problem error={error} retry={retrySession} />;
  if (!user)
    return (
      <Navigate
        to={
          "/login?next=" +
          encodeURIComponent(location.pathname + location.search)
        }
        replace
      />
    );
  if (user.role !== role) return <Navigate to="/403" replace />;
  return children;
}

export function useLoad(path, params, isPublic = false) {
  const [state, setState] = useState({});
  const [version, setVersion] = useState(0);
  const key = JSON.stringify(params || {});
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api
      .get(path, {
        params: JSON.parse(key),
        signal: controller.signal,
        publicRequest: isPublic,
      })
      .then(({ data }) => setState({ path, key, version, data }))
      .catch((error) => {
        if (!controller.signal.aborted) setState({ path, key, version, error });
      });
    return () => controller.abort();
  }, [path, key, version, isPublic]);
  const matching =
    state.path === path && state.key === key && state.version === version;
  return {
    ...(matching ? state : {}),
    loading: !!path && !matching,
    retry: () => setVersion((value) => value + 1),
  };
}

export function Loading() {
  return (
    <p className="state" role="status">
      Loading…
    </p>
  );
}
export function Problem({ error, retry }) {
  return (
    <div className="state" role="alert">
      {errorText(error)}
      {retry && (
        <button className="outline" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}
export function Feedback({ error, message }) {
  return error ? (
    <p className="notice error" role="alert">
      {errorText(error)}
    </p>
  ) : message ? (
    <p className="notice" role="status">
      {message}
    </p>
  ) : null;
}
export function Result({ result, children }) {
  return result.loading ? (
    <Loading />
  ) : result.error ? (
    <Problem error={result.error} retry={result.retry} />
  ) : result.data ? (
    children(result.data)
  ) : null;
}
export const money = (value) =>
  new Intl.NumberFormat("en-LK", {
    style: "currency",
    currency: "LKR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(value);
export const label = (value) =>
  value
    ? value
        .toLowerCase()
        .replaceAll("_", " ")
        .replace(/^./, (letter) => letter.toUpperCase())
    : "";
export const appTimezone = import.meta.env.VITE_APP_TIMEZONE || "Asia/Colombo";
export const localDate = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: appTimezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const categories = ["SEDAN", "SUV", "HATCHBACK", "LUXURY", "ELECTRIC"];
export const fleetStatuses = ["AVAILABLE", "RENTED", "MAINTENANCE", "INACTIVE"];
export const bookingStatuses = [
  "PENDING",
  "CONFIRMED",
  "ACTIVE",
  "COMPLETED",
  "CANCELLED",
  "REJECTED",
];
export const transmissions = ["AUTOMATIC", "MANUAL"];
export const fuels = ["PETROL", "DIESEL", "HYBRID", "ELECTRIC"];
export const categoryLabel = (value) =>
  value === "SUV" ? value : label(value);

export function Select({ values, labeler = label, placeholder, ...props }) {
  return (
    <select {...props}>
      {placeholder && <option value="">{placeholder}</option>}
      {values.map((value) => (
        <option key={value} value={value}>
          {labeler(value)}
        </option>
      ))}
    </select>
  );
}
export function Field({ name, children }) {
  return (
    <label className="field">
      <span>{name}</span>
      {children}
    </label>
  );
}
export function VehiclePhoto({ vehicle, image, className = "" }) {
  const selected =
    image ||
    vehicle.images.find((item) => item.is_primary) ||
    vehicle.images[0];
  const src = imageURL(selected?.image_path);
  const [failed, setFailed] = useState(null);
  return src && failed !== src ? (
    <img
      className={"vehicle-photo " + className}
      src={src}
      alt={selected.alt_text || vehicle.name}
      loading="lazy"
      onError={() => setFailed(src)}
    />
  ) : (
    <div
      className={"vehicle-photo fallback " + className}
      aria-label="Vehicle image unavailable"
    >
      <CarFront size={45} strokeWidth={1} />
    </div>
  );
}
export function VehicleCard({ vehicle, query = "" }) {
  return (
    <article className="vehicle-card">
      <Link
        className="card-photo"
        to={"/fleet/" + vehicle.id + query}
        aria-label={"View " + vehicle.name}
      >
        <VehiclePhoto vehicle={vehicle} />
      </Link>
      <div className="card-content">
        <div className="card-meta">
          <span>{categoryLabel(vehicle.category)}</span>
          <span>{label(vehicle.status)}</span>
        </div>
        <h3>{vehicle.name}</h3>
        <div className="spec-row">
          <span>
            <Gauge />
            {label(vehicle.transmission)}
          </span>
          <span>
            <Fuel />
            {label(vehicle.fuel_type)}
          </span>
          <span>
            <Users />
            {vehicle.seats} seats
          </span>
        </div>
        <div className="card-foot">
          <span>
            <strong>{money(vehicle.price_per_day)}</strong> / day
          </span>
          <Link to={"/fleet/" + vehicle.id + query}>
            View details <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </article>
  );
}
export function PageNav({ data, onPage }) {
  const total = Math.max(1, Math.ceil(data.total / data.page_size));
  return (
    total > 1 && (
      <nav className="pagination" aria-label="Pagination">
        <button
          className="outline"
          disabled={data.page <= 1}
          onClick={() => onPage(data.page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft size={18} />
        </button>
        <span>
          Page {data.page} of {total}
        </span>
        <button
          className="outline"
          disabled={data.page >= total}
          onClick={() => onPage(data.page + 1)}
          aria-label="Next page"
        >
          <ChevronRight size={18} />
        </button>
      </nav>
    )
  );
}
export function Confirm({
  title,
  children,
  action,
  onClose,
  onConfirm,
  busy,
  error,
  withReason = false,
  reasonRequired = false,
  fields,
}) {
  return (
    <dialog
      ref={(element) => {
        if (element && !element.open) element.showModal();
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      aria-labelledby="dialog-title"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          onConfirm(form.get("reason") || "", form);
        }}
      >
        <h2 id="dialog-title">{title}</h2>
        <p>{children}</p>
        {withReason && (
          <Field name={reasonRequired ? "Reason (required)" : "Reason (optional)"}>
            <textarea name="reason" maxLength={500} required={reasonRequired} />
          </Field>
        )}
        {fields}
        <Feedback error={error} />
        <div className="actions">
          <button
            type="button"
            className="outline"
            disabled={busy}
            onClick={onClose}
          >
            Go back
          </button>
          <button disabled={busy}>{busy ? "Working…" : action}</button>
        </div>
      </form>
    </dialog>
  );
}
