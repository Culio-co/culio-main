export type CustomerRecord = {
  id: string;
  number: number;
  name: string;
  email: string;
  emailVerified: boolean;
  joinedAt: number;
  business: { name: string; country: string; city: string; branches: number; phone: string | null; completedAt: number | null; currentStep: number } | null;
  plan: "free" | "culio" | "enterprise";
  status: string;
  hasAccess: boolean;
  billingStatus: string;
  frequency: "monthly" | "annual" | null;
  accessUntil: number | null;
  cancelAtPeriodEnd: boolean;
  deletionBlocked: string | null;
};

export type CustomerPage = { page: CustomerRecord[]; continueCursor: string; isDone: boolean; total: number };

export function deletionBlock(
  target: { id: string; email: string },
  actorId: string,
  isAdmin: boolean,
  billing: { subscriptionId?: string; status: string } | null,
  openCheckout: boolean,
) {
  if (target.id === actorId || isAdmin) return "Administrator accounts cannot be deleted here.";
  if (billing?.subscriptionId && billing.status !== "canceled") return "Cancel the recurring subscription before deleting this customer's data.";
  if (openCheckout) return "This customer has an open checkout. Wait for it to finish or expire before deleting their data.";
  return null;
}

export function customerPlan(hasAccess: boolean, storedPlan: string | undefined): CustomerRecord["plan"] {
  return hasAccess ? storedPlan === "enterprise" ? "enterprise" : "culio" : "free";
}

export function confirmationMatches(actualEmail: string, confirmation: string) {
  return Boolean(actualEmail.trim()) && actualEmail.trim().toLowerCase() === confirmation.trim().toLowerCase();
}
