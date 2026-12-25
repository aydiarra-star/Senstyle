export type SellerApplicationStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "needs_information"
  | "approved"
  | "rejected";

export type SellerApplicationInput = {
  storeName: string;
  contactName: string;
  email: string;
  region: string;
  consent: boolean;
};

export type SellerApplicationIssue =
  | "store_name_required"
  | "store_name_too_long"
  | "contact_name_required"
  | "contact_name_too_long"
  | "email_invalid"
  | "region_invalid"
  | "consent_required";

const hasControlCharacters = (value: string) => /[\p{Cc}<>]/u.test(value);

export function validateSellerApplication(
  input: SellerApplicationInput,
  allowedRegions: readonly string[],
): SellerApplicationIssue[] {
  const issues: SellerApplicationIssue[] = [];
  const storeName = input.storeName.trim();
  const contactName = input.contactName.trim();
  const email = input.email.trim();

  if (!storeName) issues.push("store_name_required");
  else if (storeName.length > 120 || hasControlCharacters(storeName)) {
    issues.push("store_name_too_long");
  }

  if (!contactName) issues.push("contact_name_required");
  else if (contactName.length > 120 || hasControlCharacters(contactName)) {
    issues.push("contact_name_too_long");
  }

  if (
    email.length > 254 ||
    !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)
  ) issues.push("email_invalid");

  if (!allowedRegions.includes(input.region)) issues.push("region_invalid");
  if (input.consent !== true) issues.push("consent_required");
  return issues;
}

const transitions: Record<SellerApplicationStatus, readonly SellerApplicationStatus[]> = {
  draft: ["submitted"],
  submitted: ["under_review"],
  under_review: ["needs_information", "approved", "rejected"],
  needs_information: ["submitted"],
  approved: [],
  rejected: [],
};

/** Pure state-machine guard; persistence and actor authorization remain server responsibilities. */
export function canTransitionSellerApplication(
  current: SellerApplicationStatus,
  next: SellerApplicationStatus,
): boolean {
  return transitions[current].includes(next);
}

export function getSellerApplicationTransitions(
  current: SellerApplicationStatus,
): SellerApplicationStatus[] {
  return [...transitions[current]];
}
