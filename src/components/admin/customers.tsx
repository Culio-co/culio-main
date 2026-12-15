"use client";

import { SearchIcon } from "@/components/ui/search-icon";
import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { IconRefresh, IconTrash, IconX } from "@tabler/icons-react";
import { Spinner } from "@/components/ui/spinner";
import type { CustomerPage, CustomerRecord } from "../../../convex/lib/customerAdmin";
import styles from "./customers.module.css";

const date = (value: number | null) => value ? new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Accra" }) : "—";
const label = (value: string) => value.replaceAll("_", " ");

export function Customers() {
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [forbidden, setForbidden] = useState(false);
  const [search, setSearch] = useState("");
  const [plan, setPlan] = useState("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<CustomerRecord | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/admin/customers${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (!response.ok) {
          setForbidden(response.status === 401 || response.status === 403);
          throw new Error(data.error || "Couldn't load customers.");
        }
        const result = data as CustomerPage;
        setTotal(result.total);
        setCustomers(previous => cursor ? [...new Map([...previous, ...result.page].map(customer => [customer.id, customer])).values()] : result.page);
        setNextCursor(result.isDone ? null : result.continueCursor);
        setForbidden(false);
        setError("");
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Couldn't load customers.");
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load();
    return () => controller.abort();
  }, [cursor, revision]);

  function refresh() {
    setLoading(true);
    setError("");
    setCustomers([]);
    setNextCursor(null);
    setCursor(null);
    setRevision(value => value + 1);
  }

  function confirmDelete(customer: CustomerRecord) {
    setDeleting(customer);
    setConfirmation("");
    setDeleteError("");
    dialog.current?.showModal();
  }

  async function deleteCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deleting || busy || confirmation.trim().toLowerCase() !== deleting.email.toLowerCase()) return;
    setBusy(true);
    setDeleteError("");
    try {
      const response = await fetch(`/api/admin/customers/${encodeURIComponent(deleting.id)}`, {
        method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmationEmail: confirmation }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Couldn't delete this customer.");
      setNotice(`${deleting.email} and their Culio data were deleted.`);
      dialog.current?.close();
      setDeleting(null);
      setExpanded(null);
      refresh();
    } catch (failure) { setDeleteError(failure instanceof Error ? failure.message : "Couldn't delete this customer."); }
    finally { setBusy(false); }
  }

  const needle = search.trim().toLowerCase();
  const visible = customers.filter(customer => (plan === "all" || (plan === "unset" ? customer.plan === null : customer.plan === plan)) &&
    [customer.name, customer.email, customer.business?.name, customer.business?.city, customer.business?.country].some(value => value?.toLowerCase().includes(needle)));
  const pagination = <>
    <div className={styles.pagination}>
      <span role="status">{loading ? "Loading customers…" : `${visible.length} shown · ${customers.length} loaded`}{nextCursor && !loading ? " · More available" : ""}</span>
      {nextCursor && <button className={styles.quietButton} disabled={loading} onClick={() => { setLoading(true); setError(""); setCursor(nextCursor); }}>Load more</button>}
    </div>
    {nextCursor && needle && <p className={styles.scopeNote}>Search applies to loaded customers. Load more to include older accounts.</p>}
  </>;

  return (
    <div className={styles.customers}>
      <div className={styles.directoryHeader}>
      <div className={styles.totalRow}><p><strong>{total === null ? "—" : total.toLocaleString()}</strong> {total === 1 ? "customer" : "customers"}</p><span>Newest first</span></div>
      <div className={styles.toolbar}>
        <label className={styles.search}><SearchIcon className="size-4.5" aria-hidden="true" /><input aria-label="Search loaded customers" placeholder="Search loaded customers…" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <select className={styles.planFilter} aria-label="Filter by plan" value={plan} onChange={event => setPlan(event.target.value)}><option value="all">All plans</option><option value="No Plan">No Plan</option><option value="Paid">Paid</option><option value="unset">Not set</option></select>
        <button className={styles.quietButton} onClick={refresh} disabled={loading} aria-label="Refresh customers"><IconRefresh className="size-4.25" aria-hidden="true" />Refresh</button>
      </div>
      </div>
      {notice && <p role="status" className={styles.notice}>{notice}</p>}
      {error && <div role="alert" className={styles.error}><p>{error}</p>{forbidden && <Link href="/admin/login">Admin sign-in</Link>}<button className={styles.quietButton} onClick={refresh} disabled={loading}>Try again</button></div>}
      {customers.length > 0 && <div className={styles.tableWrap}><table className={styles.table}>
        <thead><tr><th className={styles.numberColumn}><span className={styles.srOnly}>Customer number</span></th><th>Customer</th><th>Business</th><th>Plan</th><th>Joined</th><th><span className={styles.srOnly}>Actions</span></th></tr></thead>
        <tbody>{visible.map(customer => <Fragment key={customer.id}>
          <tr><td className={styles.numberColumn} aria-label={`Customer number ${customer.number}`}>{customer.number}</td><td><span className={styles.name}>{customer.name || "Unnamed customer"}</span><span className={styles.secondary}>{customer.email}</span></td>
            <td><span className={styles.business}>{customer.business?.name || "Not added yet"}</span><span className={styles.secondary}>{[customer.business?.city, customer.business?.country].filter(Boolean).join(", ") || "Onboarding not started"}</span></td>
            <td><span className={`${styles.pill} ${customer.plan === "Paid" ? styles.paid : ""}`}>{customer.plan ?? "Not set"}</span></td>
            <td className={styles.joined}>{date(customer.joinedAt)}</td>
            <td><div className={styles.actions}><button className={styles.quietButton} aria-expanded={expanded === customer.id} onClick={() => setExpanded(expanded === customer.id ? null : customer.id)}>Details</button><button className={styles.deleteButton} onClick={() => confirmDelete(customer)} aria-label={`Delete data for ${customer.email}`}><IconTrash className="size-4" aria-hidden="true" />Delete data</button></div></td>
          </tr>
          {expanded === customer.id && <tr><td colSpan={6} className={styles.detailCell}><dl className={styles.details}>
            <div><dt>Email verified</dt><dd>{customer.emailVerified ? "Yes" : "No"}</dd></div>
            <div><dt>Business phone</dt><dd>{customer.business?.phone || "Not provided"}</dd></div>
            <div><dt>Branches</dt><dd>{customer.business?.branches ?? "—"}</dd></div>
            <div><dt>Onboarding</dt><dd>{customer.business?.completedAt ? "Completed" : customer.business ? `Step ${customer.business.currentStep}` : "Not started"}</dd></div>
            <div><dt>Billing status</dt><dd>{label(customer.billingStatus)}</dd></div>
            <div><dt>Billing frequency</dt><dd>{customer.frequency || "—"}</dd></div>
            <div><dt>Access until</dt><dd>{date(customer.accessUntil)}</dd></div>
            <div><dt>Cancellation scheduled</dt><dd>{customer.cancelAtPeriodEnd ? "Yes" : "No"}</dd></div>
          </dl>{customer.deletionBlocked && <p className={styles.blocked}>{customer.deletionBlocked}</p>}</td></tr>}
        </Fragment>)}{!loading && visible.length === 0 && <tr><td colSpan={6} className={styles.empty}><h2>No matching customers</h2><p>Try another search or plan filter.</p></td></tr>}</tbody>
      </table>{pagination}</div>}
      {!loading && !error && customers.length === 0 && <div className={styles.empty}><h2>No customers yet</h2><p>Registered Culio accounts will appear here.</p></div>}
      {customers.length === 0 && pagination}

      <dialog ref={dialog} className={styles.dialog} onCancel={event => { if (busy) event.preventDefault(); }} onClose={() => { if (!busy) setDeleting(null); }}>
        {deleting && <form onSubmit={deleteCustomer}>
          <div className={styles.dialogHeader}><span className={styles.dangerIcon}><IconTrash className="size-5.5" aria-hidden="true" /></span><button type="button" className={styles.close} aria-label="Close deletion confirmation" disabled={busy} onClick={() => dialog.current?.close()}><IconX className="size-5" /></button></div>
          <h2>Delete customer data?</h2><p className={styles.description}>This permanently removes <strong>{deleting.email}</strong>, their business profile, billing records, sign-in sessions, and other account data from Culio. It cannot be undone.</p>
          <p className={styles.scopeNote}>Payment-provider records and previously delivered emails or notifications are outside this deletion.</p>
          {deleting.deletionBlocked ? <p className={styles.error}>{deleting.deletionBlocked}</p> : <label className={styles.confirmLabel}>Type their email to confirm<input type="email" value={confirmation} onChange={event => setConfirmation(event.target.value)} placeholder={deleting.email} autoComplete="off" required disabled={busy} /></label>}
          {deleteError && <p className={styles.error} role="alert">{deleteError}</p>}
          <div className={styles.dialogFooter}>
            <button type="button" className={styles.quietButton} disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
            <button
              className={`${styles.dangerButton} relative`}
              type="submit"
              disabled={busy || !!deleting.deletionBlocked || confirmation.trim().toLowerCase() !== deleting.email.toLowerCase()}
              aria-busy={busy || undefined}
            >
              <span className={busy ? "opacity-0" : undefined}>Delete customer data</span>
              {busy && <Spinner aria-hidden="true" className="absolute inset-0 m-auto" />}
            </button>
          </div>
        </form>}
      </dialog>
    </div>
  );
}
