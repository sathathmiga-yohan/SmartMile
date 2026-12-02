import { useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, SlidersHorizontal, X } from "lucide-react";
import {
  categoryLabel,
  categories,
  Field,
  fuels,
  label,
  localDate,
  money,
  PageNav,
  Result,
  Select,
  transmissions,
  useLoad,
  VehicleCard,
  VehiclePhoto,
} from "./ui";

function FleetFilterForm({ query, submit, reset }) {
  return (
    <form className="stack" onSubmit={submit}>
      <Field name="Search">
        <input
          name="search"
          defaultValue={query.search}
          placeholder="Vehicle or model"
          maxLength={100}
        />
      </Field>
      <Field name="Category">
        <Select
          name="category"
          defaultValue={query.category}
          values={categories}
          labeler={categoryLabel}
          placeholder="All categories"
        />
      </Field>
      <Field name="Brand">
        <input
          name="brand"
          defaultValue={query.brand}
          placeholder="e.g. Toyota"
          maxLength={80}
        />
      </Field>
      <div className="form-pair">
        <Field name="Min daily LKR">
          <input
            name="min_price"
            type="number"
            min="0"
            defaultValue={query.min_price}
          />
        </Field>
        <Field name="Max daily LKR">
          <input
            name="max_price"
            type="number"
            min="0"
            defaultValue={query.max_price}
          />
        </Field>
      </div>
      <Field name="Transmission">
        <Select
          name="transmission"
          defaultValue={query.transmission}
          values={transmissions}
          placeholder="Any transmission"
        />
      </Field>
      <Field name="Fuel">
        <Select
          name="fuel_type"
          defaultValue={query.fuel_type}
          values={fuels}
          placeholder="Any fuel type"
        />
      </Field>
      <Field name="Seats">
        <input
          type="number"
          name="seats"
          min="1"
          max="30"
          defaultValue={query.seats}
        />
      </Field>
      <Field name="Pickup date">
        <input
          type="date"
          name="start_date"
          min={localDate()}
          defaultValue={query.start_date}
        />
      </Field>
      <Field name="Return date">
        <input
          type="date"
          name="end_date"
          min={localDate()}
          defaultValue={query.end_date}
        />
      </Field>
      <button>Apply filters</button>
      <button className="outline" type="button" onClick={reset}>
        Clear filters
      </button>
    </form>
  );
}

export function Fleet() {
  const [params, setParams] = useSearchParams();
  const drawer = useRef(null);
  const query = Object.fromEntries(params);
  const result = useLoad("/vehicles", query, true);
  const dates = new URLSearchParams(
    [...params].filter(([k]) => ["start_date", "end_date"].includes(k)),
  ).toString();
  function submit(event) {
    event.preventDefault();
    const filters = Object.fromEntries(
      [...new FormData(event.currentTarget)].filter(([, value]) => value),
    );
    setParams(query.sort ? { ...filters, sort: query.sort } : filters);
    drawer.current.close();
  }
  function reset() {
    setParams({});
    drawer.current.close();
  }
  return (
    <section className="wrap page fleet-page">
      <div className="page-intro">
        <h1>Our fleet.</h1>
        <p>Find the right vehicle for the road ahead.</p>
      </div>
      <button
        className="outline filter-button"
        aria-haspopup="dialog"
        aria-controls="fleet-filters"
        onClick={() => drawer.current.showModal()}
      >
        <SlidersHorizontal size={18} /> Show filters
      </button>
      <dialog
        id="fleet-filters"
        ref={drawer}
        className="filter-drawer"
        aria-labelledby="drawer-title"
      >
        <div className="drawer-header">
          <h2 id="drawer-title">Filter fleet</h2>
          <button
            className="outline"
            aria-label="Close filters"
            onClick={() => drawer.current.close()}
          >
            <X size={19} />
          </button>
        </div>
        <FleetFilterForm
          key={params.toString()}
          query={query}
          submit={submit}
          reset={reset}
        />
      </dialog>
      <div className="fleet-layout">
        <aside className="filter-panel">
          <h2>Filter fleet</h2>
          <FleetFilterForm
            key={params.toString()}
            query={query}
            submit={submit}
            reset={reset}
          />
        </aside>
        <div className="fleet-results">
          <div className="fleet-toolbar">
            <p className="result-count" aria-live="polite">
              {result.data && (
                <>{result.data.total} {result.data.total === 1 ? "vehicle" : "vehicles"} found</>
              )}
            </p>
            <Field name="Sort by">
              <Select
                value={query.sort || "newest"}
                values={["newest", "price_asc", "price_desc", "name"]}
                labeler={(value) => ({
                  newest: "Newest",
                  price_asc: "Price low to high",
                  price_desc: "Price high to low",
                  name: "Name",
                })[value]}
                onChange={(event) => {
                  const next = new URLSearchParams(params);
                  next.set("sort", event.target.value);
                  next.delete("page");
                  setParams(next);
                }}
              />
            </Field>
          </div>
          <Result result={result}>
            {(data) => (
              <>
                {data.items.length ? (
                  <div className="vehicle-grid fleet-grid">
                    {data.items.map((vehicle) => (
                      <VehicleCard
                        key={vehicle.id}
                        vehicle={vehicle}
                        query={dates ? "?" + dates : ""}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="state">No vehicles match these filters.</p>
                )}
                <PageNav
                  data={data}
                  onPage={(page) => setParams({ ...query, page })}
                />
              </>
            )}
          </Result>
        </div>
      </div>
    </section>
  );
}
export function RentalDates({ initial, onQuote }) {
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        onQuote(Object.fromEntries(new FormData(event.currentTarget)));
      }}
    >
      <div className="form-pair">
        <Field name="Pickup date">
          <input
            name="start_date"
            type="date"
            min={localDate()}
            defaultValue={initial.start_date}
            required
          />
        </Field>
        <Field name="Return date">
          <input
            name="end_date"
            type="date"
            min={localDate()}
            defaultValue={initial.end_date}
            required
          />
        </Field>
      </div>
      <button className="outline">Check availability</button>
    </form>
  );
}
export function Quote({ quote, dates, children }) {
  return (
    <Result result={quote}>
      {(data) => (
        <div className="quote">
          <p>
            <strong>
              {data.available
                ? "Available for selected dates"
                : "Unavailable for selected dates"}
            </strong>
          </p>
          <p>
            {dates.start_date} to {dates.end_date}
          </p>
          <p>
            {data.rental_days} {data.rental_days === 1 ? "day" : "days"} ×{" "}
            {money(data.price_per_day)}{" "}
            <strong>{money(data.total_amount)}</strong>
          </p>
          {data.available && children}
        </div>
      )}
    </Result>
  );
}
export function VehicleDetails() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const initial = Object.fromEntries(params);
  const [dates, setDates] = useState(
    initial.start_date && initial.end_date ? initial : null,
  );
  const [image, setImage] = useState(null);
  const result = useLoad("/vehicles/" + id, {}, true);
  const quote = useLoad(
    dates ? "/vehicles/" + id + "/availability" : null,
    dates,
    true,
  );
  const related = useLoad(
    result.data ? "/vehicles" : null,
    { category: result.data?.category, page_size: 4 },
    true,
  );
  return (
    <section className="wrap page">
      <Link className="text-link" to="/fleet">
        ← Back to fleet
      </Link>
      <Result result={result}>
        {(vehicle) => (
          <>
            <div className="page-intro">
              <h1>{vehicle.name}</h1>
              <p>
                {categoryLabel(vehicle.category)} · {vehicle.manufacturing_year}
              </p>
            </div>
            <div className="detail-grid">
              <div>
                <VehiclePhoto
                  vehicle={vehicle}
                  image={vehicle.images.find((item) => item.id === image)}
                  className="detail-photo"
                />
                {vehicle.images.length > 1 && (
                  <div className="thumbs">
                    {vehicle.images.map((item) => (
                      <button
                        className="outline"
                        key={item.id}
                        onClick={() => setImage(item.id)}
                        aria-label={"Show " + item.alt_text}
                      >
                        <VehiclePhoto vehicle={vehicle} image={item} />
                      </button>
                    ))}
                  </div>
                )}
                <h2>Vehicle details</h2>
                <p>{vehicle.description}</p>
                <dl className="details">
                  {Object.entries({
                    Transmission: label(vehicle.transmission),
                    Fuel: label(vehicle.fuel_type),
                    Seats: vehicle.seats,
                    Color: vehicle.color,
                    Mileage: vehicle.mileage + " km",
                    Status: label(vehicle.status),
                  }).map(([key, value]) => (
                    <div key={key}>
                      <dt>{key}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <aside className="panel stack">
                <h2>
                  {money(vehicle.price_per_day)} <small>/ day</small>
                </h2>
                <RentalDates initial={initial} onQuote={setDates} />
                <Quote quote={quote} dates={dates}>
                  <Link
                    className="button"
                    to={
                      "/account/book/" + id + "?" + new URLSearchParams(dates)
                    }
                  >
                    Book now <ArrowRight size={17} />
                  </Link>
                </Quote>
              </aside>
            </div>
            <Result result={related}>
              {(data) => {
                const others = data.items
                  .filter((item) => item.id !== vehicle.id)
                  .slice(0, 3);
                return (
                  others.length > 0 && (
                    <section className="section">
                      <h2>Related vehicles</h2>
                      <div className="vehicle-grid">
                        {others.map((item) => (
                          <VehicleCard key={item.id} vehicle={item} />
                        ))}
                      </div>
                    </section>
                  )
                );
              }}
            </Result>
          </>
        )}
      </Result>
    </section>
  );
}
