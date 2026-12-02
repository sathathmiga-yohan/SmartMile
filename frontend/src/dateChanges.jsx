import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CalendarClock, Check, X } from "lucide-react";
import { api } from "./api";
import { Confirm, Field, PageNav, Result, Select, label, useLoad } from "./ui";

export function DateChangeStatus({ change }) {
  return (
    <span className="status" data-status={change.status}>{label(change.status)}</span>
  );
}

export function DateChangeHistory({ changes = [] }) {
  if (!changes.length) return null;
  return (
    <section className="booking-change-history">
      <h3>Date change requests</h3>
      <ul>
        {changes.map((change) => (
          <li key={change.id}>
            <span>{change.start_date} to {change.end_date}</span>{" "}
            <DateChangeStatus change={change} />
            {change.decision_reason && <p>{change.decision_reason}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DateChangeQueue() {
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "PENDING";
  const page = params.get("page") || 1;
  const result = useLoad("/admin/date-changes", { page, ...(status && { status }) });
  const [decision, setDecision] = useState(null);
  const [state, setState] = useState({});
  function choose(change, target) {
    setState({});
    setDecision({ change, target });
  }
  async function review(reason) {
    setState({ busy: true });
    try {
      await api.patch("/admin/date-changes/" + decision.change.id, {
        status: decision.target,
        reason,
      });
      setDecision(null);
      result.retry();
    } catch (error) {
      setState({ error });
    }
  }
  return (
    <>
      <h1>Date change requests.</h1>
      <form className="toolbar">
        <Field name="Status">
          <Select values={["PENDING", "APPROVED", "REJECTED"]} placeholder="All statuses"
            value={status} onChange={(event) => setParams({ status: event.target.value })}
          />
        </Field>
      </form>
      <Result result={result}>
        {(data) => (
          <>
            {data.items.length ? (
              <div className="table-scroll" role="region" aria-label="Date change requests" tabIndex={0}>
                <table>
                  <thead><tr><th>Booking</th><th>Requested rental dates</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    {data.items.map((change) => (
                      <tr key={change.id}>
                        <td><Link className="text-link" to={"/admin/bookings/" + change.booking_id}>Booking #{change.booking_id}</Link></td>
                        <td><CalendarClock size={15} aria-hidden="true" /> {change.start_date} to {change.end_date}</td>
                        <td><DateChangeStatus change={change} /></td>
                        <td>
                          {change.status === "PENDING" ? (
                            <div className="booking-row-actions">
                              <button className="outline" onClick={() => choose(change, "APPROVED")}><Check size={15} /> Approve</button>
                              <button className="outline" onClick={() => choose(change, "REJECTED")}><X size={15} /> Reject</button>
                            </div>
                          ) : change.decision_reason || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="state">No date change requests match this filter.</p>}
            <PageNav data={data} onPage={(next) => setParams({ status, page: next })} />
          </>
        )}
      </Result>
      {decision && (
        <Confirm
          title={decision.target === "APPROVED" ? "Approve date change" : "Reject date change"}
          action={decision.target === "APPROVED" ? "Approve request" : "Reject request"}
          onClose={() => setDecision(null)}
          busy={state.busy}
          error={state.error}
          withReason
          onConfirm={review}
        >
          Booking #{decision.change.booking_id} requested {decision.change.start_date} to {decision.change.end_date}.
          {decision.target === "APPROVED"
            ? " Availability will be checked again and the total recalculated."
            : " The booking will keep its current dates."}
        </Confirm>
      )}
    </>
  );
}

