import type { ComplianceEntity, VehicleType } from "./types.ts";

/**
 * Configurable document requirements. Each rule states who it applies to and
 * why. These are UNCONFIRMED prototype defaults based on common UK practice,
 * not legal advice; XDrive compliance owners confirm the final set, and
 * "blocking" is not enforced on any workflow in this prototype.
 */
export type ComplianceRule = {
  id: string;
  entity: ComplianceEntity;
  type: string;
  /** Vehicle categories the rule applies to; empty means all. */
  vehicleTypes: VehicleType[];
  /** Applies to employed drivers, owner drivers, or both. */
  driverKinds: Array<"employed" | "owner">;
  basis: string;
  blocking: boolean;
  /** False until XDrive compliance signs the rule off. All prototype rules are unconfirmed. */
  confirmed: boolean;
};

const OVER_3_5T: VehicleType[] = ["7.5t rigid", "18t rigid", "Artic"];

export const COMPLIANCE_RULES: ComplianceRule[] = [
  { id: "git", entity: "company", type: "Goods in Transit insurance", vehicleTypes: [], driverKinds: [], basis: "Marketplace condition for carrying third-party goods", blocking: true, confirmed: false },
  { id: "pl", entity: "company", type: "Public Liability insurance", vehicleTypes: [], driverKinds: [], basis: "Marketplace condition for site collections and deliveries", blocking: true, confirmed: false },
  { id: "el", entity: "company", type: "Employers' Liability insurance", vehicleTypes: [], driverKinds: ["employed"], basis: "Legal requirement when employing staff", blocking: true, confirmed: false },
  { id: "olicence", entity: "company", type: "Operator licence", vehicleTypes: OVER_3_5T, driverKinds: [], basis: "Required for goods vehicles over 3.5t", blocking: true, confirmed: false },
  { id: "licence", entity: "driver", type: "Driving licence check", vehicleTypes: [], driverKinds: ["employed", "owner"], basis: "Entitlement for the vehicle category", blocking: true, confirmed: false },
  { id: "rtw", entity: "driver", type: "Right to work", vehicleTypes: [], driverKinds: ["employed"], basis: "Employer duty for employed drivers", blocking: true, confirmed: false },
  { id: "cpc", entity: "driver", type: "Driver CPC card", vehicleTypes: OVER_3_5T, driverKinds: ["employed", "owner"], basis: "Professional drivers of vehicles over 3.5t", blocking: true, confirmed: false },
  { id: "tacho", entity: "driver", type: "Digital tachograph card", vehicleTypes: OVER_3_5T, driverKinds: ["employed", "owner"], basis: "Vehicles fitted with tachographs", blocking: false, confirmed: false },
  { id: "vins", entity: "vehicle", type: "Vehicle insurance", vehicleTypes: [], driverKinds: [], basis: "Held by the vehicle's operator", blocking: true, confirmed: false },
  { id: "mot", entity: "vehicle", type: "MOT certificate", vehicleTypes: [], driverKinds: [], basis: "Vehicles over three years old", blocking: true, confirmed: false },
  { id: "v5c", entity: "vehicle", type: "V5C logbook", vehicleTypes: [], driverKinds: [], basis: "Proof of registered keeper", blocking: false, confirmed: false },
];

export function rulesFor(entity: ComplianceEntity, vehicleType: VehicleType | null, driverKind: "employed" | "owner" | null) {
  return COMPLIANCE_RULES.filter(
    (r) =>
      r.entity === entity &&
      (r.vehicleTypes.length === 0 || (vehicleType !== null && r.vehicleTypes.includes(vehicleType))) &&
      (r.driverKinds.length === 0 || (driverKind !== null && r.driverKinds.includes(driverKind))),
  );
}
