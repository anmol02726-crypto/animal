/**
 * filename: utils/constants.js
 * purpose: Shared enums and configuration constants for RESQ backend.
 * key exports: ROLES, CASE_STAGES, SPECIES, SEVERITY
 * author: RESQ Backend Team
 */

exports.ROLES = {
  CITIZEN: "citizen",
  NGO_OPERATOR: "ngo_operator",
  VET: "vet",
  ADMIN: "admin",
  VOLUNTEER: "volunteer",
};

exports.CASE_STAGES = [
  "REPORTED",
  "DISPATCHED",
  "EN_ROUTE",
  "ON_SCENE",
  "AT_SHELTER",
  "UNDER_TREATMENT",
  "REHABILITATED",
  "CLOSED",
];

exports.SPECIES = [
  "dog",
  "cat",
  "bird",
  "cattle",
  "reptile",
  "other",
];

exports.SEVERITY = ["CRITICAL", "URGENT", "STABLE"];

