import { useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Plus } from "lucide-react";
import { api } from "./api";
import { BookingTable } from "./account";
import {
  appTimezone,
  categories,
  categoryLabel,
  Confirm,
  Feedback,
  Field,
  fleetStatuses,
  fuels,
  label,
  money,
  PageNav,
  Result,
  Select,
  transmissions,
  useLoad,
  VehiclePhoto,
} from "./ui";

export function AdminOverview() {
  const result = useLoad("/admin/dashboard");
  return (
    <>
      <h1>Operations overview.</h1>
      <Result result={result}>
        {(data) => (
          <>
            <div className="stats">
              {Object.entries({
                Customers: data.total_customers,
                Vehicles: data.total_vehicles,
                Bookings: data.total_bookings,
                "Completed rental booking value": money(
                  data.completed_rental_booking_value,
                ),
              }).map(([key, value]) => (
                <article className="panel" key={key}>
                  <span>{key}</span>
                  <strong>{value}</strong>
                </article>
              ))}
            </div>
            <div className="summaries">
              {[
                ["Fleet status", data.fleet_status],
                ["Booking status", data.booking_status],
              ].map(([name, counts]) => (
                <section className="panel" key={name}>
                  <h2>{name}</h2>
                  <dl className="details">
                    {Object.entries(counts).map(([key, value]) => (
                      <div key={key}>
                        <dt>{label(key)}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
            <section className="portal-section">
              <h2>Recent bookings</h2>
              <BookingTable
                items={data.recent_bookings}
                base="/admin/bookings"
              />
            </section>
          </>
        )}
      </Result>
    </>
  );
}
function Toolbar({ params, setParams, children, placeholder }) {
  return (
    <form
      className="toolbar"
      key={params.toString()}
      onSubmit={(event) => {
        event.preventDefault();
        setParams([...new FormData(event.currentTarget)].filter(([, v]) => v));
      }}
    >
      <Field name="Search">
        <input
          name="search"
          defaultValue={params.get("search") || ""}
          placeholder={placeholder}
          maxLength={100}
        />
      </Field>
      {children}
      <button>Search</button>
      <button className="outline" type="button" onClick={() => setParams({})}>
        Clear
      </button>
    </form>
  );
}
export function AdminVehicles() {
  const [params, setParams] = useSearchParams();
  const query = Object.fromEntries(params);
  const result = useLoad("/admin/vehicles", query);
  return (
    <>
      <div className="section-head">
        <h1>Vehicles.</h1>
        <Link to="/admin/vehicles/new" className="button">
          <Plus size={18} /> Add vehicle
        </Link>
      </div>
      <Toolbar
        params={params}
        setParams={setParams}
        placeholder="Name, brand or model"
      >
        <Field name="Category">
          <Select
            name="category"
            values={categories}
            labeler={categoryLabel}
            placeholder="All categories"
            defaultValue={query.category}
          />
        </Field>
        <Field name="Status">
          <Select
            name="status"
            values={fleetStatuses}
            placeholder="All statuses"
            defaultValue={query.status}
          />
        </Field>
      </Toolbar>
      <Result result={result}>
        {(data) => (
          <>
            {data.items.length ? (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Vehicle</th>
                      <th>Registration</th>
                      <th>Category</th>
                      <th>Status</th>
                      <th>Daily rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((vehicle) => (
                      <tr key={vehicle.id}>
                        <td>
                          <Link
                            className="text-link"
                            to={"/admin/vehicles/" + vehicle.id}
                          >
                            {vehicle.name}
                          </Link>
                        </td>
                        <td>{vehicle.registration_number}</td>
                        <td>{categoryLabel(vehicle.category)}</td>
                        <td>
                          <span className="status">
                            {label(vehicle.status)}
                          </span>
                        </td>
                        <td>{money(vehicle.price_per_day)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="state">No matching vehicles.</p>
            )}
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
const vehicleText = [
  ["name", "Vehicle name", 120],
  ["brand", "Brand", 80],
  ["model", "Model", 80],
  ["registration_number", "Registration number", 24],
  ["color", "Color", 60],
];
const vehicleNumbers = [
  [
    "manufacturing_year",
    "Manufacturing year",
    1950,
    new Date().getFullYear() + 1,
  ],
  ["seats", "Seats", 1, 30],
  ["mileage", "Mileage (km)", 0, 2000000],
  ["price_per_day", "Daily price (LKR)", 0.01, 9999999999.99],
];
function VehicleForm({ vehicle, onSave }) {
  const [state, setState] = useState({});
  const statuses =
    vehicle?.status === "RENTED"
      ? ["RENTED"]
      : fleetStatuses.filter((item) => item !== "RENTED");
  return (
    <form
      key={vehicle?.id}
      className="panel stack"
      onSubmit={async (event) => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(event.currentTarget));
        setState({ busy: true });
        try {
          const { data } = vehicle
            ? await api.patch("/admin/vehicles/" + vehicle.id, values)
            : await api.post("/admin/vehicles", values);
          setState({ message: "Vehicle saved." });
          onSave(data);
        } catch (error) {
          setState({ error });
        }
      }}
    >
      <div className="form-grid">
        {vehicleText.map(([name, title, max]) => (
          <Field key={name} name={title}>
            <input
              name={name}
              defaultValue={vehicle?.[name]}
              required
              maxLength={max}
            />
          </Field>
        ))}
        {vehicleNumbers.map(([name, title, min, max]) => (
          <Field key={name} name={title}>
            <input
              type="number"
              name={name}
              required
              defaultValue={vehicle?.[name]}
              min={min}
              max={max}
              step={name === "price_per_day" ? ".01" : "1"}
            />
          </Field>
        ))}
        <Field name="Category">
          <Select
            name="category"
            labeler={categoryLabel}
            values={categories}
            defaultValue={vehicle?.category}
          />
        </Field>
        <Field name="Transmission">
          <Select
            name="transmission"
            values={transmissions}
            defaultValue={vehicle?.transmission}
          />
        </Field>
        <Field name="Fuel">
          <Select
            name="fuel_type"
            values={fuels}
            defaultValue={vehicle?.fuel_type}
          />
        </Field>
        <Field name="Status">
          <Select
            name="status"
            values={statuses}
            defaultValue={vehicle?.status || "AVAILABLE"}
          />
        </Field>
      </div>
      <Field name="Description">
        <textarea
          name="description"
          defaultValue={vehicle?.description}
          required
          maxLength={4000}
        />
      </Field>
      <Feedback {...state} />
      <button disabled={state.busy}>
        {state.busy ? "Saving…" : "Save vehicle"}
      </button>
    </form>
  );
}
function VehicleImages({ vehicle, result }) {
  const [state, setState] = useState({});
  const [target, setTarget] = useState(null);
  const path = "/admin/vehicles/" + vehicle.id + "/images";
  return (
    <section className="portal-section">
      <h2>Vehicle photos</h2>
      <div className="photo-admin-grid">
        {vehicle.images.map((image) => (
          <article key={image.id}>
            <VehiclePhoto vehicle={vehicle} image={image} />
            <p>
              {image.alt_text}
              {image.is_primary ? " · Primary" : ""}
            </p>
            <button className="outline" onClick={() => setTarget(image)}>
              Remove photo
            </button>
          </article>
        ))}
      </div>
      <form
        className="panel stack"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const body = new FormData(form);
          setState({ busy: true });
          try {
            await api.post(path, body);
            form.reset();
            result.retry();
          } catch (error) {
            setState({ error });
          }
        }}
      >
        <Field name="Photo (JPEG, PNG or WebP, up to 5 MB)">
          <input
            required
            type="file"
            accept="image/jpeg,image/png,image/webp"
            name="file"
          />
        </Field>
        <Field name="Alt text">
          <input name="alt_text" maxLength={150} />
        </Field>
        <label className="checkbox">
          <input type="checkbox" name="primary" value="true" /> Set as primary
          photo
        </label>
        <Feedback error={!target ? state.error : null} />
        <button disabled={state.busy}>Upload photo</button>
      </form>
      {target && (
        <Confirm
          title="Remove photo?"
          action="Remove photo"
          onClose={() => {
            setTarget(null);
            setState({});
          }}
          busy={state.busy}
          error={state.error}
          onConfirm={async () => {
            setState({ busy: true });
            try {
              await api.delete(path + "/" + target.id);
              setTarget(null);
              result.retry();
            } catch (error) {
              setState({ error });
            }
          }}
        >
          Remove this photo from the vehicle gallery?
        </Confirm>
      )}
    </section>
  );
}
export function VehicleEditor({ adding = false }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const result = useLoad(adding ? null : "/admin/vehicles/" + id);
  const [action, setAction] = useState(false);
  const [state, setState] = useState({});
  return (
    <>
      <Link className="text-link" to="/admin/vehicles">
        ← Vehicles
      </Link>
      <h1>{adding ? "Add vehicle." : "Edit vehicle."}</h1>
      {adding ? (
        <VehicleForm
          onSave={(vehicle) =>
            navigate("/admin/vehicles/" + vehicle.id, { replace: true })
          }
        />
      ) : (
        <Result result={result}>
          {(vehicle) => (
            <>
              <VehicleForm vehicle={vehicle} onSave={result.retry} />
              <VehicleImages vehicle={vehicle} result={result} />
              <button className="outline" onClick={() => setAction(true)}>
                Remove vehicle
              </button>
              {action && (
                <Confirm
                  title="Remove vehicle?"
                  action="Remove vehicle"
                  busy={state.busy}
                  error={state.error}
                  onClose={() => {
                    setAction(false);
                    setState({});
                  }}
                  onConfirm={async () => {
                    setState({ busy: true });
                    try {
                      await api.delete("/admin/vehicles/" + id);
                      navigate("/admin/vehicles");
                    } catch (error) {
                      setState({ error });
                    }
                  }}
                >
                  Vehicles with booking history are deactivated. A vehicle
                  without bookings is deleted.
                </Confirm>
              )}
            </>
          )}
        </Result>
      )}
    </>
  );
}
export function Customers() {
  const [params, setParams] = useSearchParams();
  const query = Object.fromEntries(params);
  const result = useLoad("/admin/customers", query);
  return (
    <>
      <h1>Customers.</h1>
      <Toolbar
        params={params}
        setParams={setParams}
        placeholder="Name or email"
      />
      <Result result={result}>
        {(data) => (
          <>
            {data.items.length ? (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Phone</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((user) => (
                      <tr key={user.id}>
                        <td>
                          <Link
                            className="text-link"
                            to={"/admin/customers/" + user.id}
                          >
                            {user.full_name}
                          </Link>
                        </td>
                        <td>{user.email}</td>
                        <td>{user.phone_number}</td>
                        <td>{user.is_active ? "Active" : "Inactive"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="state">No customers found.</p>
            )}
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
export function CustomerDetails() {
  const { id } = useParams();
  const [page, setPage] = useState(1);
  const [action, setAction] = useState(false);
  const [state, setState] = useState({});
  const result = useLoad("/admin/customers/" + id, { page });
  return (
    <>
      <Link to="/admin/customers" className="text-link">
        ← Customers
      </Link>
      <Result result={result}>
        {({ user, bookings }) => (
          <>
            <h1>{user.full_name}</h1>
            <section className="panel stack">
              <dl className="details">
                {Object.entries({
                  Email: user.email,
                  Phone: user.phone_number,
                  Status: user.is_active ? "Active" : "Inactive",
                }).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <button onClick={() => setAction(true)}>
                {user.is_active ? "Deactivate" : "Activate"} account
              </button>
            </section>
            <section className="portal-section">
              <h2>Booking history</h2>
              <BookingTable items={bookings.items} base="/admin/bookings" />
              <PageNav data={bookings} onPage={setPage} />
            </section>
            {action && (
              <Confirm
                title="Change account status?"
                action={
                  user.is_active ? "Deactivate account" : "Activate account"
                }
                onClose={() => setAction(false)}
                busy={state.busy}
                error={state.error}
                onConfirm={async () => {
                  setState({ busy: true });
                  try {
                    await api.patch("/admin/customers/" + id + "/status", {
                      is_active: !user.is_active,
                    });
                    setAction(false);
                    setState({});
                    result.retry();
                  } catch (error) {
                    setState({ error });
                  }
                }}
              >
                Update account access for {user.full_name}?
              </Confirm>
            )}
          </>
        )}
      </Result>
    </>
  );
}

export function Inquiries() {
  const [page, setPage] = useState(1);
  const result = useLoad("/admin/inquiries", { page });
  return (
    <>
      <h1>Contact inquiries.</h1>
      <Result result={result}>
        {(data) => (
          <>
            {data.items.length ? (
              <div className="stack">
                {data.items.map((item) => (
                  <article key={item.id} className="panel">
                    <h2>{item.name}</h2>
                    <p>
                      {item.email} ·{" "}
                      {new Intl.DateTimeFormat("en-LK", {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: appTimezone,
                      }).format(new Date(item.created_at))}
                    </p>
                    <p className="inquiry-message">{item.message}</p>
                  </article>
                ))}
              </div>
            ) : (
              <p className="state">No inquiries yet.</p>
            )}
            <PageNav data={data} onPage={setPage} />
          </>
        )}
      </Result>
    </>
  );
}
