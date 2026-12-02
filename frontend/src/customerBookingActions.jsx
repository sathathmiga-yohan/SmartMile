import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, Eye, RotateCcw, X } from "lucide-react";
import { api } from "./api";
import { Confirm, Field, localDate } from "./ui";
import { DateChangeStatus } from "./dateChanges";

export function CustomerBookingActions({ booking, onUpdated, showDetails = false }) {
  const [action, setAction] = useState(null);
  const [state, setState] = useState({});
  const today = localDate();
  const pending = booking.status === "PENDING";
  const beforePickup = booking.status === "CONFIRMED" && booking.start_date > today;
  const canCancel = pending || beforePickup;
  const latest = booking.date_changes?.[0];
  const canRequest = ((pending && booking.start_date >= today) || beforePickup)
    && latest?.status !== "PENDING";
  const canRebook = ["COMPLETED", "CANCELLED"].includes(booking.status);
  function open(next) {
    setState({});
    setAction(next);
  }
  async function submit(reason, fields) {
    setState({ busy: true });
    const base = "/bookings/" + booking.id;
    try {
      if (action === "cancel") {
        await api.post(base + "/cancel", { reason });
      } else {
        await api.post(base + "/date-changes", {
          start_date: fields.get("start_date"),
          end_date: fields.get("end_date"),
        });
      }
      setAction(null);
      onUpdated();
    } catch (error) {
      setState({ error });
    }
  }
  return (
    <>
      <div className="booking-row-actions">
        {showDetails && (
          <Link className="button outline" to={"/account/bookings/" + booking.id}>
            <Eye size={15} /> View details
          </Link>
        )}
        {canCancel && <button className="outline" onClick={() => open("cancel")}><X size={15} /> Cancel booking</button>}
        {canRebook && (
          booking.vehicle.status === "INACTIVE" ? <span>Vehicle unavailable</span> : (
            <Link className="button outline" to={"/account/book/" + booking.vehicle_id}>
              <RotateCcw size={15} /> Book again
            </Link>
          )
        )}
        {canRequest && <button className="outline" onClick={() => open("date")}><CalendarClock size={15} /> Request date change</button>}
      </div>
      {showDetails && latest && <p className="booking-change-status">Date change: <DateChangeStatus change={latest} /></p>}
      {action && (
        <Confirm
          title={action === "cancel" ? "Cancel booking" : "Request date change"}
          action={action === "cancel" ? "Cancel booking" : "Send request"}
          withReason={action === "cancel"}
          busy={state.busy}
          error={state.error}
          onClose={() => setAction(null)}
          onConfirm={submit}
          fields={action === "date" && (
            <div className="booking-change-fields">
              <Field name="New pickup"><input type="date" name="start_date" min={today} defaultValue={booking.start_date} required /></Field>
              <Field name="New return"><input type="date" name="end_date" min={today} defaultValue={booking.end_date} required /></Field>
            </div>
          )}
        >
          {action === "cancel"
            ? "Cancel booking " + booking.booking_reference + " for " + booking.vehicle.name + "?"
            : "Your current rental dates will stay in place until SmartMile approves the request."}
        </Confirm>
      )}
    </>
  );
}

