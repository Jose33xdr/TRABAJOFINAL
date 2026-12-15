const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// El cierre de sesión es la única mutación que el rol AUDITOR puede ejecutar.
const AUDITOR_ALLOWED_MUTATIONS = [/^\/api\/auth\/logout\/?$/i];

/**
 * Regla transversal del rol AUDITOR: solo lectura estricta.
 *
 * Se valida en el middleware de autenticación (no solo por permisos) para que
 * ningún endpoint futuro pueda habilitar por error una creación, edición,
 * venta o eliminación a un usuario auditor.
 */
export const isAuditorMutationBlocked = (
  role: string,
  method: string,
  path: string,
) => {
  if (role !== "AUDITOR" || !MUTATING_METHODS.has(method.toUpperCase())) {
    return false;
  }

  const cleanPath = (path.split("?")[0] ?? path).replace(/\/+$/, "") || "/";

  return !AUDITOR_ALLOWED_MUTATIONS.some((pattern) => pattern.test(cleanPath));
};

export const AUDITOR_READ_ONLY_MESSAGE =
  "El rol AUDITOR es de solo lectura: no puede crear, editar, vender ni eliminar registros.";
