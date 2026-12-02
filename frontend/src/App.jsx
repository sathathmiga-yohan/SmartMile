import { Fleet, VehicleDetails } from "./fleet";
import { useEffect } from "react";
import { Link, Route, Routes, useLocation, useParams } from "react-router-dom";
import { About, Contact, Faq, Home, PublicLayout } from "./public";
import {
  AuthPage,
  BookingDetail,
  BookingList,
  BookVehicle,
  Overview,
  Portal,
  Profile,
} from "./account";
import {
  AdminOverview,
  AdminVehicles,
  CustomerDetails,
  Customers,
  Inquiries,
  VehicleEditor,
} from "./admin";
import { DateChangeQueue } from "./dateChanges";
import { Guard } from "./ui";

function RouteKey({ screen: Screen }) {
  const { id } = useParams();
  return <Screen key={id} />;
}
function ErrorPage({ forbidden = false }) {
  return (
    <section className="wrap page narrow">
      <h1>{forbidden ? "Access restricted." : "Page not found."}</h1>
      <p>
        {forbidden
          ? "Your account cannot open this page."
          : "The page you requested could not be found."}
      </p>
      <Link className="button" to="/">
        Back to SmartMile
      </Link>
    </section>
  );
}
export default function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className={pathname === "/" ? "app home" : "app"}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="about" element={<About />} />
          <Route path="fleet" element={<Fleet />} />
          <Route
            path="fleet/:id"
            element={<RouteKey screen={VehicleDetails} />}
          />
          <Route path="faq" element={<Faq />} />
          <Route path="contact" element={<Contact />} />
          <Route path="login" element={<AuthPage key="login" />} />
          <Route
            path="register"
            element={<AuthPage key="register" registering />}
          />
          <Route path="403" element={<ErrorPage forbidden />} />
          <Route path="*" element={<ErrorPage />} />
        </Route>
        <Route
          path="account"
          element={
            <Guard role="CUSTOMER">
              <Portal />
            </Guard>
          }
        >
          <Route index element={<Overview />} />
          <Route path="profile" element={<Profile />} />
          <Route path="bookings" element={<BookingList />} />
          <Route path="bookings/:id" element={<BookingDetail />} />
          <Route path="book/:id" element={<RouteKey screen={BookVehicle} />} />
        </Route>
        <Route
          path="admin"
          element={
            <Guard role="ADMIN">
              <Portal admin />
            </Guard>
          }
        >
          <Route index element={<AdminOverview />} />
          <Route path="vehicles" element={<AdminVehicles />} />
          <Route path="vehicles/new" element={<VehicleEditor adding />} />
          <Route path="vehicles/:id" element={<VehicleEditor />} />
          <Route path="bookings" element={<BookingList admin />} />
          <Route path="bookings/:id" element={<BookingDetail admin />} />
          <Route path="date-changes" element={<DateChangeQueue />} />
          <Route path="inquiries" element={<Inquiries />} />
          <Route path="customers" element={<Customers />} />
          <Route path="customers/:id" element={<CustomerDetails />} />
        </Route>
      </Routes>
    </div>
  );
}
