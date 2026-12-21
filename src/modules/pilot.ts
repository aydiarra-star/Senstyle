export const regions = [
  "Dakar",
  "Diourbel",
  "Fatick",
  "Kaffrine",
  "Kaolack",
  "Kédougou",
  "Kolda",
  "Louga",
  "Matam",
  "Saint-Louis",
  "Sédhiou",
  "Tambacounda",
  "Thiès",
  "Ziguinchor",
];
export function parseRegistration(body: unknown) {
  if (!body || typeof body !== "object") return null;
  const { role, email, shop, region, consent } = body as Record<
    string,
    unknown
  >;
  if (
    (role !== "client" && role !== "vendeur") ||
    consent !== true ||
    typeof region !== "string" ||
    !regions.includes(region)
  )
    return null;
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email.trim())
  )
    return null;
  const name = typeof shop === "string" ? shop.trim() : "";
  if (
    role === "vendeur" &&
    (name.length < 2 || name.length > 100 || /[<>\p{Cc}]/u.test(name))
  )
    return null;
  return {
    role: role as "vendeur" | "client",
    region,
    email: email.trim().toLowerCase(),
    shop: role === "vendeur" ? name : null,
  };
}
