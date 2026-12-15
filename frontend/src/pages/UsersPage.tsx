import { KeyRound, Plus, RefreshCcw, Search, UsersRound } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { ActionModal, type ActionField } from "../components/ui/ActionModal";
import { PageLoader } from "../components/feedback/PageLoader";
import { PageHeader } from "../components/ui/PageHeader";
import { ResponsiveTable } from "../components/ui/ResponsiveTable";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useResource } from "../hooks/useResource";
import { api, getApiErrorMessage } from "../lib/api";
import { nullable, runApiAction } from "../lib/actionHelpers";
import { translateChoiceLabel } from "../lib/choiceLabels";

type PermissionItem = {
  id: string;
  code: string;
  name: string;
  module: string;
};

type Role = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  isSystem?: boolean;
  isActive?: boolean;
  permissions?: Array<{ permission: PermissionItem }>;
  _count?: { users: number };
};
type User = {
  id: string;
  rut: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone?: string | null;
  username: string;
  status: string;
  role: Role;
};
type FormValues = Record<string, string | number | boolean>;

const norm = (v: string) =>
  v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const defaultUserInitialValues = { status: "ACTIVE" };

export const UsersPage = () => {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission("users.create");
  const canUpdate = hasPermission("users.update");
  const canDelete = hasPermission("users.delete");

  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [roleCode, setRoleCode] = useState("");
  const [roleName, setRoleName] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [roleActive, setRoleActive] = useState(true);
  const [rolePermissionIds, setRolePermissionIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const userSel = useCallback((p: { items: User[] }) => p.items, []);
  const roleSel = useCallback((p: { roles: Role[] }) => p.roles, []);
  const permSel = useCallback((p: { permissions: PermissionItem[] }) => p.permissions, []);

  const usersRes = useResource<User[], { items: User[] }>(
    "/users?limit=100",
    userSel,
  );
  const rolesRes = useResource<Role[], { roles: Role[] }>(
    "/access/roles",
    roleSel,
  );
  const permsRes = useResource<PermissionItem[], { permissions: PermissionItem[] }>(
    "/access/permissions",
    permSel,
  );

  const rows = useMemo(() => usersRes.data ?? [], [usersRes.data]);
  const roles = useMemo(() => rolesRes.data ?? [], [rolesRes.data]);
  const allPermissions = useMemo(() => permsRes.data ?? [], [permsRes.data]);
  const activeRoles = useMemo(
    () => roles.filter((r) => r.isActive !== false),
    [roles],
  );

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          !q ||
          norm(
            [
              r.firstName,
              r.lastName,
              r.username,
              r.rut,
              r.email ?? "",
              r.role?.name ?? "",
            ].join(" "),
          ).includes(norm(q)),
      ),
    [rows, q],
  );

  const fields = useMemo<ActionField[]>(
    () => [
      {
        name: "rut",
        label: "RUT de la persona",
        required: true,
        group: "Datos de la persona",
        help: "Es el RUT de quien usará la cuenta. Lo encuentras en su cédula de identidad o en su contrato.",
      },
      {
        name: "firstName",
        label: "Nombres",
        required: true,
        minLength: 2,
        maxLength: 100,
        group: "Datos de la persona",
        example: "Camila",
      },
      {
        name: "lastName",
        label: "Apellidos",
        required: true,
        minLength: 2,
        maxLength: 100,
        group: "Datos de la persona",
        example: "Rojas Fuentes",
      },
      {
        name: "username",
        label: "Nombre de usuario",
        required: true,
        minLength: 3,
        maxLength: 80,
        group: "Acceso al sistema",
        groupDescription: "Con estos datos la persona entrará a FarmaGestión.",
        example: "crojas",
        hint: "Lo escribirá para iniciar sesión. Al menos 3 caracteres, sin espacios.",
      },
      {
        name: "password",
        label: editing ? "Nueva contraseña" : "Contraseña",
        type: "password",
        required: !editing,
        minLength: 8,
        group: "Acceso al sistema",
        placeholder: editing ? "Déjala vacía para no cambiarla" : "Mínimo 8 caracteres",
        hint: editing
          ? "Solo escríbela si quieres cambiarla. Si la dejas vacía, se mantiene la contraseña actual."
          : "Mínimo 8 caracteres. Entrégasela a la persona de forma privada y pídele que no la comparta.",
      },
      {
        name: "roleId",
        label: "Rol (qué puede hacer)",
        type: "select",
        required: true,
        group: "Acceso al sistema",
        hint: "El rol define qué pantallas y acciones puede usar la persona.",
        help: "Elige el rol que corresponde a su trabajo en la farmacia. Si no sabes cuál asignar, pregúntale a quien administra la farmacia: un rol con más permisos de los necesarios permite hacer cambios sensibles.",
        emptyOptionsHint: "No hay roles activos disponibles.",
        options: activeRoles.map((r) => ({ value: r.id, label: r.name })),
      },
      {
        name: "status",
        label: "Estado de la cuenta",
        type: "select",
        required: true,
        group: "Acceso al sistema",
        hint: "Para una persona nueva que empieza a trabajar, elige «Activo».",
        optionHelp: {
          ACTIVE: "Activo: puede iniciar sesión y trabajar con normalidad.",
          INACTIVE: "Inactivo: no puede iniciar sesión. Úsalo cuando la persona deja de trabajar en la farmacia.",
          BLOCKED: "Bloqueado: acceso suspendido, por ejemplo por un problema de seguridad. Un administrador debe reactivarlo.",
        },
        options: ["ACTIVE", "INACTIVE", "BLOCKED"].map((v) => ({
          value: v,
          label: translateChoiceLabel(v),
        })),
      },
      {
        name: "email",
        label: "Correo electrónico",
        type: "email",
        maxLength: 150,
        advanced: true,
        example: "nombre@correo.cl",
        hint: "Correo de contacto de la persona.",
      },
      {
        name: "phone",
        label: "Teléfono",
        maxLength: 30,
        advanced: true,
        example: "+56 9 1234 5678",
      },
    ],
    [editing, activeRoles],
  );

  const close = () => {
    setOpen(false);
    setEditing(null);
    setActionError("");
  };

  const save = async (v: FormValues) => {
    const payload: Record<string, unknown> = {
      rut: String(v.rut),
      firstName: String(v.firstName),
      lastName: String(v.lastName),
      email: nullable(v.email),
      phone: nullable(v.phone),
      username: String(v.username),
      roleId: String(v.roleId),
      status: String(v.status || "ACTIVE"),
    };
    if (String(v.password ?? "").trim()) {
      payload.password = String(v.password);
    }
    await runApiAction(
      () =>
        editing
          ? api.patch(`/users/${editing.id}`, payload)
          : api.post("/users", payload),
      setBusy,
      setActionError,
      async () => {
        await usersRes.reload();
        close();
      },
      editing
        ? `Listo: se guardaron los cambios de ${String(payload.firstName)} ${String(payload.lastName)}.`
        : `Listo: se creó la cuenta de ${String(payload.firstName)} ${String(payload.lastName)}.`,
    );
  };

  const remove = async (r: User) => {
    if (!confirm(`¿Eliminar o desactivar a ${r.firstName} ${r.lastName}?`)) {
      return;
    }
    try {
      await api.delete(`/users/${r.id}`);
      await usersRes.reload();
    } catch (error: unknown) {
      setActionError(getApiErrorMessage(error));
    }
  };

  const initialValues = useMemo<Record<string, unknown>>(
    () =>
      editing
        ? { ...editing, roleId: editing.role?.id, password: "" }
        : defaultUserInitialValues,
    [editing],
  );

  return (
    <div className="module-v2">
      <PageHeader
        eyebrow="Administración"
        title="Usuarios"
        description="Gestiona cuentas, roles y accesos del sistema."
        actions={
          <div className="module-toolbar-actions">
            <button
              className="button button--secondary"
              onClick={() => void usersRes.reload()}
            >
              <RefreshCcw size={17} />
              Actualizar
            </button>
            {canCreate ? (
              <button
                className="button button--secondary"
                onClick={() => {
                  setEditingRole(null);
                  setRoleCode("");
                  setRoleName("");
                  setRoleDescription("");
                  setRoleActive(true);
                  setRolePermissionIds([]);
                  setActionError("");
                  setRoleModalOpen(true);
                }}
              >
                <KeyRound size={17} />
                Nuevo rol
              </button>
            ) : null}
            {canCreate ? (
              <button
                className="button button--primary"
                onClick={() => {
                  setEditing(null);
                  setOpen(true);
                }}
              >
                <Plus size={17} />
                Nuevo usuario
              </button>
            ) : null}
          </div>
        }
      />
      {usersRes.loading ? <PageLoader /> : null}
      {usersRes.error || rolesRes.error || actionError ? (
        <div className="alert alert--error">
          {usersRes.error || rolesRes.error || actionError}
        </div>
      ) : null}
      {!usersRes.loading ? (
        <>
          <section className="module-v2__kpis">
            <article className="module-kpi">
              <span className="module-kpi__icon module-kpi__icon--green">
                <UsersRound size={19} />
              </span>
              <div>
                <span>Usuarios</span>
                <strong>{rows.length}</strong>
                <small>Cuentas</small>
              </div>
            </article>
            <article className="module-kpi">
              <span className="module-kpi__icon module-kpi__icon--blue">
                <UsersRound size={19} />
              </span>
              <div>
                <span>Activos</span>
                <strong>
                  {rows.filter((r) => r.status === "ACTIVE").length}
                </strong>
                <small>Habilitados</small>
              </div>
            </article>
            <article className="module-kpi">
              <span className="module-kpi__icon module-kpi__icon--amber">
                <KeyRound size={19} />
              </span>
              <div>
                <span>Roles</span>
                <strong>{activeRoles.length}</strong>
                <small>Perfiles</small>
              </div>
            </article>
            <article className="module-kpi">
              <span className="module-kpi__icon module-kpi__icon--violet">
                <UsersRound size={19} />
              </span>
              <div>
                <span>Bloqueados</span>
                <strong>
                  {rows.filter((r) => r.status === "BLOCKED").length}
                </strong>
                <small>Sin acceso</small>
              </div>
            </article>
          </section>
          <section className="module-panel">
            <div className="module-panel__header module-panel__header--filters">
              <div>
                <span className="module-panel__eyebrow">Accesos</span>
                <h2>Usuarios del sistema</h2>
              </div>
              <label className="module-search">
                <Search size={16} />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Nombre, usuario, RUT..."
                />
              </label>
            </div>
            {filtered.length ? (
              <ResponsiveTable
                rows={filtered}
                getKey={(r) => r.id}
                columns={[
                  {
                    key: "name",
                    header: "Usuario",
                    render: (r) => (
                      <div className="cell-stack">
                        <strong>
                          {r.firstName} {r.lastName}
                        </strong>
                        <span>@{r.username}</span>
                      </div>
                    ),
                  },
                  { key: "rut", header: "RUT", render: (r) => r.rut },
                  {
                    key: "role",
                    header: "Rol",
                    render: (r) => r.role?.name ?? "—",
                  },
                  {
                    key: "email",
                    header: "Correo",
                    render: (r) => r.email ?? "—",
                  },
                  {
                    key: "status",
                    header: "Estado",
                    render: (r) => <StatusBadge value={r.status} />,
                  },
                  {
                    key: "actions",
                    header: "Acciones",
                    render: (r) =>
                      canUpdate || canDelete ? (
                        <div className="row-actions">
                          {canUpdate ? (
                            <button
                              className="row-action"
                              onClick={() => {
                                setEditing(r);
                                setOpen(true);
                              }}
                            >
                              Editar
                            </button>
                          ) : null}
                          {canDelete ? (
                            <button
                              className="row-action row-action--danger"
                              onClick={() => void remove(r)}
                            >
                              Eliminar
                            </button>
                          ) : null}
                        </div>
                      ) : (
                        <span>—</span>
                      ),
                  },
                ]}
              />
            ) : (
              <div className="module-empty">
                <span className="module-empty__icon">
                  <UsersRound size={27} />
                </span>
                <strong>Sin usuarios</strong>
                <p>No hay usuarios registrados.</p>
              </div>
            )}
          </section>

          <section className="module-panel">
            <div className="module-panel__header">
              <div>
                <span className="module-panel__eyebrow">RBAC</span>
                <h2>Roles y permisos</h2>
              </div>
            </div>
            <ResponsiveTable
              rows={roles}
              getKey={(r) => r.id}
              columns={[
                {
                  key: "name",
                  header: "Rol",
                  render: (r) => (
                    <div className="cell-stack">
                      <strong>{r.name}</strong>
                      <span>{r.code}</span>
                    </div>
                  ),
                },
                {
                  key: "description",
                  header: "Descripción",
                  render: (r) => r.description ?? "—",
                },
                {
                  key: "permissions",
                  header: "Permisos",
                  render: (r) => `${r.permissions?.length ?? 0} asignados`,
                },
                {
                  key: "users",
                  header: "Usuarios",
                  render: (r) => r._count?.users ?? 0,
                },
                {
                  key: "status",
                  header: "Estado",
                  render: (r) => (
                    <StatusBadge value={r.isActive === false ? "INACTIVE" : "ACTIVE"} />
                  ),
                },
                {
                  key: "actions",
                  header: "Acciones",
                  render: (r) =>
                    canUpdate && r.code !== "ADMIN" ? (
                      <button
                        className="row-action"
                        onClick={() => {
                          setEditingRole(r);
                          setRoleCode(r.code);
                          setRoleName(r.name);
                          setRoleDescription(r.description ?? "");
                          setRoleActive(r.isActive !== false);
                          setRolePermissionIds(
                            (r.permissions ?? []).map((p) => p.permission.id),
                          );
                          setActionError("");
                          setRoleModalOpen(true);
                        }}
                      >
                        Permisos
                      </button>
                    ) : (
                      <span>{r.code === "ADMIN" ? "Sistema" : "—"}</span>
                    ),
                },
              ]}
            />
          </section>
        </>
      ) : null}
      {roleModalOpen ? (
        <div className="receipt-overlay">
          <section className="receipt-dialog" role="dialog" aria-modal="true" style={{ maxWidth: 640, padding: "1.25rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <h3>{editingRole ? `Editar rol: ${editingRole.name}` : "Nuevo rol"}</h3>
              <button className="button button--secondary button--sm" onClick={() => setRoleModalOpen(false)}>
                Cerrar
              </button>
            </div>
            <div style={{ display: "grid", gap: "0.75rem" }}>
              {!editingRole ? (
                <label className="cell-stack">
                  <span>Código (ej: SUPERVISOR)</span>
                  <input
                    className="module-select"
                    value={roleCode}
                    onChange={(e) => setRoleCode(e.target.value.toUpperCase())}
                    placeholder="SUPERVISOR"
                  />
                </label>
              ) : null}
              <label className="cell-stack">
                <span>Nombre</span>
                <input
                  className="module-select"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                />
              </label>
              <label className="cell-stack">
                <span>Descripción</span>
                <input
                  className="module-select"
                  value={roleDescription}
                  onChange={(e) => setRoleDescription(e.target.value)}
                />
              </label>
              {!editingRole?.isSystem ? (
                <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={roleActive}
                    onChange={(e) => setRoleActive(e.target.checked)}
                  />
                  <span>Rol activo</span>
                </label>
              ) : null}
              <div>
                <strong style={{ display: "block", marginBottom: 6 }}>Permisos asignados</strong>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 6, maxHeight: 240, overflowY: "auto", padding: 8, border: "1px solid #d9e2ec", borderRadius: 8 }}>
                  {allPermissions.map((perm) => {
                    const checked = rolePermissionIds.includes(perm.id);
                    return (
                      <label key={perm.id} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.85rem" }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setRolePermissionIds((current) =>
                              e.target.checked
                                ? [...current, perm.id]
                                : current.filter((id) => id !== perm.id),
                            )
                          }
                        />
                        <span>{perm.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
                <button className="button button--secondary" onClick={() => setRoleModalOpen(false)}>
                  Cancelar
                </button>
                <button
                  className="button button--primary"
                  disabled={busy}
                  onClick={() => {
                    void runApiAction(
                      () =>
                        editingRole
                          ? api.patch(`/access/roles/${editingRole.id}`, {
                              name: roleName.trim(),
                              description: nullable(roleDescription),
                              isActive: roleActive,
                              permissionIds: rolePermissionIds,
                            })
                          : api.post("/access/roles", {
                              code: roleCode.trim(),
                              name: roleName.trim(),
                              description: nullable(roleDescription),
                              isActive: roleActive,
                              permissionIds: rolePermissionIds,
                            }),
                      setBusy,
                      setActionError,
                      async () => {
                        setRoleModalOpen(false);
                        await rolesRes.reload();
                      },
                      editingRole ? "Rol actualizado" : "Rol creado",
                    );
                  }}
                >
                  Guardar rol
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : null}
      <ActionModal
        open={open}
        title={editing ? "Editar usuario" : "Nuevo usuario"}
        description={
          editing
            ? "Estos son los datos actuales. Cambia solo lo que necesites; la contraseña solo cambia si escribes una nueva."
            : "Crea la cuenta de una persona del equipo para que pueda entrar al sistema."
        }
        confirmLabel={editing ? "Guardar cambios" : "Crear usuario"}
        advancedTitle="Datos de contacto (opcional)"
        advancedDescription="Correo y teléfono de la persona."
        advancedOpenByDefault={Boolean(editing)}
        fields={fields}
        initialValues={initialValues}
        busy={busy}
        error={actionError}
        onClose={close}
        onSubmit={save}
      />
    </div>
  );
};
