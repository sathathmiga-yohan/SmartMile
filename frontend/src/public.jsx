import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CarFront,
  ChevronDown,
  KeyRound,
  ListChecks,
  Tag,
  Target,
  Users,
  Menu,
  X,
} from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { api, publicRequest } from "./api";
import {
  categoryLabel,
  categories,
  Field,
  Feedback,
  localDate,
  Result,
  Select,
  useAuth,
  useLoad,
  VehicleCard,
} from "./ui";

const navigation = [
  ["/", "Home"],
  ["/about", "About"],
  ["/fleet", "Our Fleet"],
];
const categoryImages = [
  "vehicle-04",
  "vehicle-09",
  "vehicle-08",
  "vehicle-01",
  "vehicle-12",
];
const questions = [
  [
    "How is my rental calculated?",
    "Your rental total equals the daily rate multiplied by the number of rental days. The pickup date is included and the return date is excluded.",
  ],
  [
    "Is my vehicle reserved as soon as I book?",
    "Your request starts as pending. A vehicle is reserved for those dates when SmartMile confirms your booking.",
  ],
  [
    "Can I cancel a booking?",
    "You can cancel a pending request, or a confirmed booking before the pickup date, from My Bookings.",
  ],
  [
    "Can I book a vehicle that is currently rented?",
    "Yes. Choose your dates to check whether the vehicle is available during your rental period.",
  ],
  [
    "Can I pay online?",
    "SmartMile shows your rental amount and tracks your booking. Online payments are not available.",
  ],
];

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  return (
    <>
      <a href="#content" className="skip">
        Skip to content
      </a>
      <header className="site-header">
        <Link className="wordmark" to="/" onClick={() => setOpen(false)}>
          SmartMile<span>.</span>
        </Link>
        <button
          className="menu-toggle outline"
          aria-expanded={open}
          aria-controls="site-nav"
          onClick={() => setOpen(!open)}
          aria-label={open ? "Close menu" : "Open menu"}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav
          id="site-nav"
          className={open ? "open" : ""}
          aria-label="Main navigation"
        >
          {navigation.map(([to, text]) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setOpen(false)}
            >
              {text}
            </NavLink>
          ))}
          <Link
            to={
              user?.role === "ADMIN" ? "/admin" : user ? "/account" : "/login"
            }
            onClick={() => setOpen(false)}
          >
            {user ? "My account" : "Login"}
          </Link>
          <Link
            className="button black"
            to="/contact"
            onClick={() => setOpen(false)}
          >
            Contact us
          </Link>
        </nav>
      </header>
      <main id="content">
        <Outlet />
      </main>
      <footer>
        <div className="wrap footer-inner">
          <div>
            <Link className="wordmark" to="/">
              SmartMile<span>.</span>
            </Link>
            <p>Drive Your Desire.</p>
          </div>
          <nav aria-label="Footer">
            {[...navigation, ["/contact", "Contact"]].map(([to, text]) => (
              <Link key={to} to={to}>
                {text}
              </Link>
            ))}
          </nav>
          <small>© {new Date().getFullYear()} SmartMile</small>
        </div>
      </footer>
    </>
  );
}
function Reveal({ children }) {
  const off = useReducedMotion();
  return (
    <motion.div
      initial={off ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.45 }}
    >
      {children}
    </motion.div>
  );
}
function FaqList() {
  return (
    <div className="faq-list">
      {questions.map(([q, a]) => (
        <details key={q}>
          <summary>
            {q}
            <ChevronDown size={19} />
          </summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  );
}
export function Home() {
  const navigate = useNavigate();
  const off = useReducedMotion();
  const featured = useLoad("/vehicles", { page_size: 3 }, true);
  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <motion.div
          className="hero-photo"
          initial={off ? false : { scale: 1.045 }}
          animate={{ scale: 1 }}
          transition={{ duration: 1.3, ease: "easeOut" }}
        />
        <div className="hero-shade" />
        <motion.h1
          id="hero-title"
          initial={off ? false : { y: 28, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.65 }}
        >
          <span>Drive your</span>
          <span>Desire</span>
        </motion.h1>
        <motion.div
          className="hero-copy"
          initial={off ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.7, delay: 0.25 }}
        >
          <p>
            Discover a collection of exceptional vehicles, available whenever
            the road calls.
          </p>
          <Link className="button black" to="/fleet">
            Explore Our Fleet <ArrowUpRight size={17} />
          </Link>
        </motion.div>
        <a
          className="hero-scroll"
          href="#rental-search"
          aria-label="Scroll to rental search"
        >
          <ChevronDown size={24} />
        </a>
      </section>
      <section id="rental-search" className="wrap rental-section">
        <div>
          <h2>Find your next drive.</h2>
          <p>Choose your dates and explore the fleet.</p>
        </div>
        <form
          className="rental-form"
          onSubmit={(event) => {
            event.preventDefault();
            navigate(
              "/fleet?" +
                new URLSearchParams(
                  [...new FormData(event.currentTarget)].filter(([, v]) => v),
                ),
            );
          }}
        >
          <Field name="Pickup date">
            <input type="date" name="start_date" min={localDate()} required />
          </Field>
          <Field name="Return date">
            <input type="date" name="end_date" min={localDate()} required />
          </Field>
          <Field name="Vehicle category">
            <Select
              name="category"
              values={categories}
              labeler={categoryLabel}
              placeholder="All categories"
            />
          </Field>
          <button>
            Find a vehicle <ArrowRight size={17} />
          </button>
        </form>
      </section>
      <section className="wrap section">
        <Reveal>
          <div className="section-head">
            <div>
              <h2>The collection.</h2>
              <p>Explore vehicles in the SmartMile fleet.</p>
            </div>
            <Link className="text-link" to="/fleet">
              View all vehicles <ArrowUpRight size={16} />
            </Link>
          </div>
          <Result result={featured}>
            {(data) =>
              data.items.length ? (
                <div className="vehicle-grid">
                  {data.items.map((vehicle) => (
                    <VehicleCard vehicle={vehicle} key={vehicle.id} />
                  ))}
                </div>
              ) : (
                <p className="state">The fleet is currently empty.</p>
              )
            }
          </Result>
        </Reveal>
      </section>
      <section className="wrap section">
        <Reveal>
          <h2>Choose your style.</h2>
          <div className="category-grid">
            {categories.map((category, index) => (
              <Link key={category} to={"/fleet?category=" + category}>
                <img
                  src={"/images/" + categoryImages[index] + ".webp"}
                  alt=""
                  loading="lazy"
                />
                <span>
                  {categoryLabel(category)}
                  <ArrowUpRight size={18} />
                </span>
              </Link>
            ))}
          </div>
        </Reveal>
      </section>
      <section className="wrap section" aria-labelledby="works-title">
        <Reveal>
          <div className="works-intro">
            <h2 id="works-title">How SmartMile Works</h2>
            <p>From choosing a vehicle to picking up the keys.</p>
          </div>
          <ol className="steps">
            <li>
              <span className="step-icon"><CarFront aria-hidden="true" /></span>
              <div>
                <h3>Choose a vehicle</h3>
                <p>Find a car that fits your plans.</p>
              </div>
            </li>
            <li>
              <span className="step-icon"><CalendarDays aria-hidden="true" /></span>
              <div>
                <h3>Request your dates</h3>
                <p>Review the rental amount and send a booking request.</p>
              </div>
            </li>
            <li>
              <span className="step-icon"><KeyRound aria-hidden="true" /></span>
              <div>
                <h3>Get ready to drive</h3>
                <p>Check your account for confirmation before pickup.</p>
              </div>
            </li>
          </ol>
        </Reveal>
      </section>
      <section className="benefits-section" aria-labelledby="benefits-title">
        <div className="wrap section">
          <Reveal>
            <div className="benefits-layout">
              <img
                className="benefits-photo"
                src="/images/editorial.webp"
                alt="Blue touring sedan in the tea country of Sri Lanka"
                loading="lazy"
              />
              <div>
                <h2 id="benefits-title">Why Choose SmartMile?</h2>
                <ul className="benefits-list">
                  <li>
                    <Tag aria-hidden="true" />
                    <div>
                      <h3>Clear daily rates</h3>
                      <p>See the full rental amount before you send a request.</p>
                    </div>
                  </li>
                  <li>
                    <CarFront aria-hidden="true" />
                    <div>
                      <h3>A fleet for different trips</h3>
                      <p>Browse by category, seats or fuel type.</p>
                    </div>
                  </li>
                  <li>
                    <ListChecks aria-hidden="true" />
                    <div>
                      <h3>Bookings in one place</h3>
                      <p>Track confirmations, upcoming pickups and past rentals online.</p>
                    </div>
                  </li>
                </ul>
                <Link className="text-link" to="/about">
                  About SmartMile <ArrowUpRight size={17} />
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
export function About() {
  return (
    <section className="wrap page about-page">
      <div className="about-intro">
        <div className="page-intro">
          <h1>About SmartMile</h1>
          <p>Vehicle rentals for everyday journeys and special occasions.</p>
        </div>
        <img
          src="/images/editorial.webp"
          alt="Blue touring sedan on a mountain road in Sri Lanka"
        />
      </div>
      <div className="about-values">
        <article>
          <span className="about-icon"><Target aria-hidden="true" /></span>
          <h2>Our mission</h2>
          <p>Make it easy to find and book a vehicle that fits your trip.</p>
        </article>
        <article>
          <span className="about-icon"><Users aria-hidden="true" /></span>
          <h2>Our commitment</h2>
          <p>Show daily rates and availability up front, and keep your booking details in one place from confirmation to return.</p>
        </article>
      </div>
      <Link to="/fleet" className="button">
        Browse fleet <ArrowRight size={17} />
      </Link>
    </section>
  );
}
export function Faq() {
  return (
    <section className="wrap page narrow">
      <h1>Frequently asked questions.</h1>
      <FaqList />
    </section>
  );
}
export function Contact() {
  return (
    <section className="wrap page narrow">
      <h1>Contact SmartMile.</h1>
      <ContactForm />
    </section>
  );
}
function ContactForm() {
  const [state, setState] = useState({});
  return (
    <form
      className="stack panel"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const values = Object.fromEntries(new FormData(form));
        setState({ busy: true });
        try {
          await api.post("/contact", values, publicRequest);
          form.reset();
          setState({ message: "Your inquiry has been saved." });
        } catch (error) {
          setState({ error });
        }
      }}
    >
      <Field name="Name">
        <input
          name="name"
          autoComplete="name"
          required
          minLength={2}
          maxLength={120}
        />
      </Field>
      <Field name="Email">
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
        />
      </Field>
      <Field name="Message">
        <textarea name="message" required minLength={10} maxLength={3000} />
      </Field>
      <Feedback {...state} />
      <button disabled={state.busy}>
        {state.busy ? "Sending…" : "Send inquiry"}
      </button>
    </form>
  );
}
