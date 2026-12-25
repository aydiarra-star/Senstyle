export const DELIVERY_MODES = ["seller_delivery", "pickup", "meeting_point"] as const;
export const DELIVERY_FEE_TYPES = ["to_agree", "free", "fixed", "quote"] as const;

export type SellerDeliveryInput = {
  deliveryModes: (typeof DELIVERY_MODES)[number][];
  deliveryZones: string[];
  feeType: (typeof DELIVERY_FEE_TYPES)[number];
  feeAmountXof: number | null;
  estimatedDelay: string | null;
  instructions: string | null;
  isPublic: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseSellerDeliveryInput(value: unknown): SellerDeliveryInput | null {
  if (!isRecord(value)) return null;
  if (!Array.isArray(value.deliveryModes) || value.deliveryModes.length < 1 ||
      value.deliveryModes.length > DELIVERY_MODES.length ||
      value.deliveryModes.some((mode) => typeof mode !== "string" ||
        !DELIVERY_MODES.includes(mode as (typeof DELIVERY_MODES)[number])) ||
      new Set(value.deliveryModes).size !== value.deliveryModes.length) return null;
  if (!Array.isArray(value.deliveryZones) || value.deliveryZones.length > 20 ||
      value.deliveryZones.some((zone) => typeof zone !== "string" ||
        zone.trim().length < 2 || zone.trim().length > 80) ||
      new Set(value.deliveryZones.map((zone) =>
        typeof zone === "string" ? zone.trim().toLocaleLowerCase("fr") : ""
      )).size !== value.deliveryZones.length) return null;
  if (typeof value.feeType !== "string" ||
      !DELIVERY_FEE_TYPES.includes(value.feeType as (typeof DELIVERY_FEE_TYPES)[number])) return null;
  const feeAmountXof = value.feeAmountXof === null ? null : value.feeAmountXof;
  if (value.feeType === "fixed") {
    if (typeof feeAmountXof !== "number" || !Number.isSafeInteger(feeAmountXof) || feeAmountXof <= 0) return null;
  } else if (feeAmountXof !== null) return null;
  const estimatedDelay = value.estimatedDelay === null ? null :
    typeof value.estimatedDelay === "string" ? value.estimatedDelay.trim() : "";
  const instructions = value.instructions === null ? null :
    typeof value.instructions === "string" ? value.instructions.trim() : "";
  if (estimatedDelay !== null && (estimatedDelay.length < 2 || estimatedDelay.length > 120)) return null;
  if (instructions !== null && instructions.length > 500) return null;
  if (typeof value.isPublic !== "boolean" || (value.isPublic && value.deliveryZones.length === 0)) return null;
  return {
    deliveryModes: value.deliveryModes as SellerDeliveryInput["deliveryModes"],
    deliveryZones: value.deliveryZones.map((zone) => (zone as string).trim()),
    feeType: value.feeType as SellerDeliveryInput["feeType"],
    feeAmountXof: feeAmountXof as number | null,
    estimatedDelay: estimatedDelay || null,
    instructions: instructions || null,
    isPublic: value.isPublic,
  };
}
