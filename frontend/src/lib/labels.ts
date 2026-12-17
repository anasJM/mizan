import type { Role } from "@/lib/types";

/** French labels for enum values coming from the API. */
export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrateur",
  LAWYER: "Avocat",
  ASSISTANT: "Assistant",
};

export const ROLES: Role[] = ["ADMIN", "LAWYER", "ASSISTANT"];
