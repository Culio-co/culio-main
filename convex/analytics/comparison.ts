import type { QueryCtx } from "../_generated/server";
import { series, type HomeRange } from "../home/stats";
import type { Metric } from "./reportData";
import type { AnalyticsSection } from "./sections";

const plans: Record<AnalyticsSection, { label: string; metrics: string[] }> = {
  inbox: { label: "New conversations by day", metrics: ["conversations_new", "first_response", "resolution"] },
  "lead-sources": { label: "New leads by day", metrics: ["leads_new"] },
  automations: { label: "Automation entries by day", metrics: ["automation_entered", "automation_completed"] },
  segments: { label: "", metrics: [] },
  revenue: { label: "Conversions by day", metrics: ["conversions", "revenue", "reactivated"] },
  costs: { label: "Recorded WhatsApp cost by day (USD cents)", metrics: ["cost", "sms_credits_used", "messages_delivered", "replies"] },
};

export async function periodMetrics(ctx: QueryCtx, range: HomeRange, section: AnalyticsSection, currency: string) {
  const plan = plans[section];
  const data = await Promise.all(plan.metrics.map((metric, i) => {
    if (section === "revenue" && metric === "revenue") return series(ctx, range, metric, "currency:" + currency);
    if (section === "costs" && i >= 2) return range.channel === "sms" ? [] : series(ctx, { ...range, channel: "whatsapp" }, metric);
    return series(ctx, range, metric);
  }));
  const totals = data.map(rows => rows.reduce((all, row) => ({ count: all.count + row.count, sum: all.sum + row.sum }), { count: 0, sum: 0 }));
  const count = (i: number) => totals[i].count;
  const sum = (i: number) => totals[i].sum;
  const divide = (a: number, b: number) => b ? a / b : null;
  const countMetric = (label: string, i: number): Metric => ({ label, value: count(i) });
  let metrics: Metric[];
  switch (section) {
    case "inbox":
      metrics = [countMetric("New conversations", 0),
        { label: "Average first response", value: divide(sum(1), count(1)), format: "duration" },
        { label: "Average resolution time", value: divide(sum(2), count(2)), format: "duration" }];
      break;
    case "lead-sources": metrics = [countMetric("New leads", 0)]; break;
    case "automations": metrics = [countMetric("Entered", 0), countMetric("Completed", 1)]; break;
    case "segments": metrics = []; break;
    case "revenue": metrics = [countMetric("Conversions", 0),
      { label: "Recorded conversion value", value: count(1) ? sum(1) : null, format: "money", currency }, countMetric("Reactivated customers", 2)]; break;
    case "costs": metrics = [
      { label: "Recorded WhatsApp cost", value: sum(0), format: "money", currency: "USD" },
      { label: "SMS credits used", value: sum(1) },
      { label: "WhatsApp cost per delivery", value: divide(sum(0), count(2)), format: "money", currency: "USD" },
      { label: "WhatsApp cost per reply", value: divide(sum(0), count(3)), format: "money", currency: "USD" },
    ]; break;
  }
  return { metrics, trend: { label: plan.label, points: (data[0] ?? []).map(row => ({ day: row.day, value: section === "costs" ? row.sum : row.count })) } };
}
