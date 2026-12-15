import type { AuthUser } from "../types/auth";

export const getRoleCode = (user: AuthUser | null): string | null => {
  if (!user) {
    return null;
  }

  if (typeof user.role === "string") {
    return user.role;
  }

  return user.role?.code ?? null;
};

export const getUserPermissions = (user: AuthUser | null): string[] => {
  if (!user || !Array.isArray(user.permissions)) {
    return [];
  }

  return user.permissions.map((permission) =>
    typeof permission === "string" ? permission : permission.code,
  );
};

export const hasUserPermission = (
  user: AuthUser | null,
  permission: string,
): boolean => {
  if (getRoleCode(user) === "ADMIN") {
    return true;
  }

  return getUserPermissions(user).includes(permission);
};

/**
 * Primer destino permitido al iniciar sesión.
 *
 * El rol AUDITOR no vende ni opera caja: su primer destino es la auditoría.
 */
export const getDefaultAuthenticatedPath = (user: AuthUser | null): string => {
  if (!user) {
    return "/login";
  }

  if (getRoleCode(user) === "AUDITOR" && hasUserPermission(user, "audit.read")) {
    return "/audit";
  }

  if (hasUserPermission(user, "reports.read")) {
    return "/";
  }

  const destinations = [
    { permission: "sales.create", path: "/pos" },
    { permission: "sales.read", path: "/sales" },
    { permission: "cash.read", path: "/cash" },
    { permission: "inventory.read", path: "/inventory" },
    { permission: "products.read", path: "/products" },
    { permission: "purchases.read", path: "/purchases" },
    { permission: "controlled.read", path: "/controlled" },
    { permission: "audit.read", path: "/audit" },
    { permission: "reports.read", path: "/reports" },
    { permission: "users.read", path: "/users" },
    { permission: "settings.manage", path: "/settings" },
  ];

  return (
    destinations.find((destination) =>
      hasUserPermission(user, destination.permission),
    )?.path ?? "/403"
  );
};
