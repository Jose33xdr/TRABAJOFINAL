import {
  AlertOctagon,
  CheckCircle2,
  FileText,
  WalletCards,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  PosCartTable,
  type PosCartItem,
  type PosAgreementOption,
  type PosValidator,
} from "../components/pos/PosCartTable";
import {
  PosCheckoutModal,
  type CheckoutValues,
} from "../components/pos/PosCheckoutModal";
import {
  PosConditionModal,
  type ConditionConfirmValues,
} from "../components/pos/PosConditionModal";
import {
  PosProductSearch,
  type PosProduct,
} from "../components/pos/PosProductSearch";
import { SaleReceipt, type SaleReceiptData } from "../components/pos/SaleReceipt";
import { useAuth } from "../context/AuthContext";
import "../components/pos/pos.module.css";
import { getRoleCode } from "../lib/access";
import { api, getApiErrorMessage } from "../lib/api";
import { nullable, numeric, runApiAction } from "../lib/actionHelpers";
import { isValidRut } from "../lib/formValidation";
import {
  getAvailableStockByProduct,
  type InventoryStockRow,
} from "../lib/posInventory";

type CashSession = {
  id: string;
  status: string;
  cashRegister?: { name: string } | null;
};
type PosData = {
  products: PosProduct[];
  stockRows: InventoryStockRow[];
  cashSessions: CashSession[];
};
type ItemsResponse<T> = { items?: T[] };
type SessionsResponse = { sessions?: CashSession[] };
type CheckoutResponse = { sale: SaleReceiptData };
type AgreementQuote = {
  lineDiscounts: Array<{ productId: string; discountAmount: number }>;
  appliedDiscount: number;
  monthlyRemaining: number | null;
  totalAmount: number;
  requiresRutValidation: boolean;
};
type CachedAgreementQuote = { key: string; quote: AgreementQuote };

type ConditionTarget = {
  product: PosProduct;
  item?: PosCartItem;
};

const norm = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export const PosPage = () => {
  const { user } = useAuth();
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [stockRows, setStockRows] = useState<InventoryStockRow[]>([]);
  const [cashSessions, setCashSessions] = useState<CashSession[]>([]);
  const [agreements, setAgreements] = useState<PosAgreementOption[]>([]);
  const [selectedAgreementId, setSelectedAgreementId] = useState("");
  const [customerRut, setCustomerRut] = useState("");
  const [agreementQuote, setAgreementQuote] =
    useState<CachedAgreementQuote | null>(null);
  const [quoteFailure, setQuoteFailure] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("TODAS");
  const [prescriptionFilter, setPrescriptionFilter] = useState("ALL");
  const [conditionTarget, setConditionTarget] = useState<ConditionTarget | null>(
    null,
  );
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [completedSale, setCompletedSale] = useState<SaleReceiptData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const fetchData = useCallback(async (): Promise<
    PosData & {
      agreements: PosAgreementOption[];
    }
  > => {
    const [
      productsResponse,
      stockResponse,
      sessionsResponse,
      agreementsResponse,
    ] = await Promise.all([
      api.get<ItemsResponse<PosProduct>>("/products?limit=100&active=true"),
      api.get<ItemsResponse<InventoryStockRow>>("/inventory/stock?limit=100"),
      api.get<SessionsResponse>("/cash/sessions?limit=100"),
      api.get<ItemsResponse<PosAgreementOption>>(
        "/agreements?limit=100&active=true",
      ),
    ]);

    return {
      products: productsResponse.data.items ?? [],
      stockRows: stockResponse.data.items ?? [],
      cashSessions: sessionsResponse.data.sessions ?? [],
      agreements: agreementsResponse.data.items ?? [],
    };
  }, []);

  const applyData = useCallback(
    (
      data: PosData & {
        agreements: PosAgreementOption[];
      },
    ) => {
      setProducts(data.products);
      setStockRows(data.stockRows);
      setCashSessions(data.cashSessions);
      setAgreements(data.agreements);
    },
    [],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      applyData(await fetchData());
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [applyData, fetchData]);

  useEffect(() => {
    let active = true;

    void fetchData()
      .then((data) => {
        if (active) {
          applyData(data);
          setLoading(false);
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(getApiErrorMessage(requestError));
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [applyData, fetchData]);

  const stockByProduct = useMemo(
    () => getAvailableStockByProduct(stockRows),
    [stockRows],
  );

  const categories = useMemo(
    () => [
      "TODAS",
      ...Array.from(
        new Set(
          products
            .map((product) => product.category?.name)
            .filter((name): name is string => Boolean(name)),
        ),
      ).sort((a, b) => a.localeCompare(b, "es")),
    ],
    [products],
  );

  const filtered = useMemo(
    () =>
      products.filter(
        (product) =>
          product.isActive &&
          (category === "TODAS" || product.category?.name === category) &&
          (prescriptionFilter === "ALL" ||
            product.prescriptionType === prescriptionFilter) &&
          (!query ||
            norm(
              [
                product.name,
                product.sku,
                product.barcode ?? "",
                product.category?.name ?? "",
              ].join(" "),
            ).includes(norm(query))),
      ),
    [products, category, prescriptionFilter, query],
  );

  const openCash =
    cashSessions.find((session) => session.status === "OPEN") ?? null;
  const currentUserRole = getRoleCode(user);
  const canAuthorizeRetained =
    currentUserRole === "ADMIN" ||
    currentUserRole === "QUIMICO_FARMACEUTICO";
  const currentUserName = user
    ? `${user.firstName} ${user.lastName}`
    : "";
  const total = cart.reduce(
    (sum, item) =>
      sum +
      Math.max(
        0,
        Math.round(Number(item.product.salePrice) * item.quantity) -
          Math.round(item.discountAmount),
      ),
    0,
  );
  const selectedAgreement =
    agreements.find((agreement) => agreement.id === selectedAgreementId) ?? null;
  const requiresAgreementRut = Boolean(
    selectedAgreement &&
      (selectedAgreement.requiresRutValidation ||
        selectedAgreement.monthlyCoverageLimit !== null ||
        selectedAgreement.productRules.some(
          (rule) => rule.requiresRutValidation,
        )),
  );
  const quoteKey = selectedAgreementId
    ? JSON.stringify({
        agreementId: selectedAgreementId,
        customerRut: customerRut.trim(),
        items: cart.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
          discountAmount: item.manualDiscountAmount,
        })),
      })
    : "";
  const currentAgreementQuote =
    agreementQuote?.key === quoteKey ? agreementQuote.quote : null;
  const agreementDiscount = currentAgreementQuote?.appliedDiscount ?? 0;
  const totalAfterAgreement = currentAgreementQuote?.totalAmount ?? total;
  const quoteReady = !selectedAgreementId || Boolean(currentAgreementQuote);
  const quoteError =
    selectedAgreement && requiresAgreementRut && !isValidRut(customerRut)
      ? customerRut
        ? "El RUT ingresado no es válido."
        : "Ingresa el RUT del cliente para cotizar este convenio."
      : quoteFailure?.key === quoteKey
        ? quoteFailure.message
        : "";
  const quoteLoading = Boolean(
    selectedAgreementId &&
      cart.length &&
      !currentAgreementQuote &&
      !quoteError,
  );
  const monthlyRemaining = currentAgreementQuote?.monthlyRemaining ?? null;

  useEffect(() => {
    if (
      !selectedAgreementId ||
      !cart.length ||
      (requiresAgreementRut && !isValidRut(customerRut))
    ) {
      return;
    }

    let active = true;
    const requestKey = quoteKey;
    const timeout = window.setTimeout(() => {
      setQuoteFailure(null);
      void api
        .post<{ quote: AgreementQuote }>("/agreements/quote", {
          agreementId: selectedAgreementId,
          customerRut: customerRut.trim() || null,
          items: cart.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
            discountAmount: item.manualDiscountAmount,
          })),
        })
        .then((response) => {
          if (active) {
            setAgreementQuote({ key: requestKey, quote: response.data.quote });
          }
        })
        .catch((requestError: unknown) => {
          if (active) {
            setQuoteFailure({
              key: requestKey,
              message: getApiErrorMessage(requestError),
            });
          }
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [
    cart,
    customerRut,
    quoteKey,
    requiresAgreementRut,
    selectedAgreementId,
  ]);
  const units = cart.reduce((sum, item) => sum + item.quantity, 0);
  const hasAvailableStock = products.some(
    (product) =>
      product.isActive && (stockByProduct.get(product.id) ?? 0) > 0,
  );

  const retainedUnits = cart
    .filter((item) => item.saleCondition === "RETAINED")
    .reduce((sum, item) => sum + item.quantity, 0);

  const simpleUnits = cart
    .filter((item) => item.saleCondition === "SIMPLE")
    .reduce((sum, item) => sum + item.quantity, 0);

  // Calcula el tema y color de la página de venta según los productos en la venta actual
  // o según el filtro seleccionado por el usuario
  const currentSaleTheme = useMemo(() => {
    if (cart.length > 0) {
      if (retainedUnits > 0) return "retained";
      if (simpleUnits > 0) return "simple";
      return "free";
    }

    if (prescriptionFilter === "RETAINED") return "retained";
    if (prescriptionFilter === "SIMPLE") return "simple";
    if (prescriptionFilter === "NONE") return "free";

    return "default";
  }, [cart.length, retainedUnits, simpleUnits, prescriptionFilter]);

  const add = (product: PosProduct) => {
    const stock = stockByProduct.get(product.id) ?? 0;
    if (stock <= 0) return;

    const existing = cart.find((item) => item.product.id === product.id);

    setError("");

    if (existing) {
      if (existing.quantity + 1 > stock) {
        setError(`Stock insuficiente de ${product.name}.`);
        return;
      }
      setCart((current) =>
        current.map((item) =>
          item.product.id === product.id
            ? {
                ...item,
                stock,
                maxQuantity: stock,
                quantity: Math.min(item.quantity + 1, stock),
              }
            : item,
        ),
      );
      return;
    }

    // Flujo obligatorio en POS: Antes de agregar un producto al carrito,
    // despliega una ventana modal de confirmación que solicita explícitamente
    // la receta y la condición correspondiente
    setConditionTarget({ product });
  };

  const confirmCondition = (values: ConditionConfirmValues) => {
    if (!conditionTarget) return;

    const stock = stockByProduct.get(conditionTarget.product.id) ?? 0;

    if (conditionTarget.item) {
      setCart((current) =>
        current.map((item) =>
          item.product.id === conditionTarget.product.id
            ? {
                ...item,
                saleCondition: values.saleCondition,
                validator: values.validator,
              }
            : item,
        ),
      );
    } else {
      setCart((current) => [
        ...current,
        {
          product: conditionTarget.product,
          quantity: 1,
          discountAmount: 0,
          manualDiscountAmount: 0,
          stock,
          maxQuantity: stock,
          saleCondition: values.saleCondition,
          validator: values.validator,
        },
      ]);
    }

    setConditionTarget(null);
  };

  const updateQuantity = (productId: string, quantity: number) =>
    setCart((current) =>
      current
        .map((item) => {
          if (item.product.id !== productId) return item;

          const nextQuantity = Math.min(
            Math.max(quantity, 0),
            item.maxQuantity,
          );
          const discountAmount = Math.min(
            item.manualDiscountAmount,
            Number(item.product.salePrice) * nextQuantity,
          );
          return {
            ...item,
            quantity: nextQuantity,
            discountAmount,
            manualDiscountAmount: discountAmount,
          };
        })
        .filter((item) => item.quantity > 0),
    );

  const updateDiscount = (productId: string, discountAmount: number) =>
    setCart((current) =>
      current.map((item) => {
        if (item.product.id !== productId) return item;

        const lineGross = Number(item.product.salePrice) * item.quantity;
        const safeDiscount = Number.isFinite(discountAmount)
          ? discountAmount
          : 0;

        return {
          ...item,
          discountAmount: Math.min(Math.max(safeDiscount, 0), lineGross),
          manualDiscountAmount: Math.min(Math.max(safeDiscount, 0), lineGross),
        };
      }),
    );

  const selectAgreement = (agreementId: string) => {
    setSelectedAgreementId(agreementId);
  };

  const checkoutInitialValues = useMemo(
    () => ({
      paymentMethod: "CASH",
      taxDocumentType: "RECEIPT",
      prescriptionFormat: "PHYSICAL",
      customerRut,
    }),
    [customerRut],
  );

  const checkout = async (values: CheckoutValues, prescriptionFile?: File) => {
    if (!openCash) {
      setError("Debes abrir una caja antes de cobrar.");
      return;
    }

    if (!cart.length) {
      setError("Agrega al menos un producto a la venta.");
      return;
    }

    if (selectedAgreementId && !quoteReady) {
      setError("Espera a que se calcule el beneficio del convenio antes de cobrar.");
      return;
    }

    if (totalAfterAgreement <= 0) {
      setError("El total a cobrar debe ser mayor que $0.");
      return;
    }

    const missingCondition = cart.find(
      (item) => !item.saleCondition || !item.product.prescriptionType,
    );
    if (missingCondition) {
      setError(
        `Confirma la condición de venta de ${missingCondition.product.name}.`,
      );
      return;
    }

    const validator: PosValidator | null =
      cart.find(
        (item) => item.saleCondition === "RETAINED" && item.validator,
      )?.validator ?? null;

    if (retainedUnits > 0 && !validator) {
      setError(
        "La venta con receta retenida exige autorización de un Químico Farmacéutico o Administrador.",
      );
      return;
    }

    const prescriptionCode = nullable(values.prescriptionCode);
    const prescriptionFormat = String(values.prescriptionFormat || "PHYSICAL");
    const prescriptionIssuedAt = nullable(values.prescriptionIssuedAt);
    const prescriptionPatientRut = nullable(values.prescriptionPatientRut);
    const prescriptionPatientName = nullable(values.prescriptionPatientName);
    const prescriptionPrescriberName = nullable(values.prescriptionPrescriberName);
    const prescriptionPrescriberRut = nullable(values.prescriptionPrescriberRut);

    if (
      retainedUnits > 0 &&
      (!prescriptionIssuedAt ||
        !prescriptionPatientRut ||
        !prescriptionPatientName ||
        !prescriptionPrescriberName)
    ) {
      setError(
        "Para dispensar receta retenida debes completar fecha de emisión, RUT y nombre de quien retira, y nombre del prescriptor.",
      );
      return;
    }
    if (
      retainedUnits > 0 &&
      prescriptionFormat === "DIGITAL" &&
      !prescriptionCode
    ) {
      setError("El folio de la receta electrónica es obligatorio.");
      return;
    }

    const taxDocumentType = String(values.taxDocumentType);
    const customerRut = nullable(values.customerRut);
    const customerBusinessName = nullable(values.customerBusinessName);
    const customerBusinessActivity = nullable(values.customerBusinessActivity);
    const customerAddress = nullable(values.customerAddress);

    if (
      taxDocumentType === "INVOICE" &&
      (!customerRut ||
        !customerBusinessName ||
        !customerBusinessActivity ||
        !customerAddress)
    ) {
      setError(
        "Para emitir factura debes completar RUT cliente, razón social, giro y dirección.",
      );
      return;
    }
    if (requiresAgreementRut && !customerRut) {
      setError("Ingresa el RUT del cliente para aplicar este convenio.");
      return;
    }

    const agreementId = selectedAgreementId || null;
    let payableTotal = totalAfterAgreement;
    if (agreementId) {
      try {
        const quoteResponse = await api.post<{ quote: AgreementQuote }>(
          "/agreements/quote",
          {
            agreementId,
            customerRut,
            items: cart.map((item) => ({
              productId: item.product.id,
              quantity: item.quantity,
              discountAmount: item.manualDiscountAmount,
            })),
          },
        );
        const freshQuote = quoteResponse.data.quote;
        const freshKey = JSON.stringify({
          agreementId,
          customerRut: (customerRut ?? "").trim(),
          items: cart.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
            discountAmount: item.manualDiscountAmount,
          })),
        });
        setAgreementQuote({ key: freshKey, quote: freshQuote });
        setCustomerRut(customerRut ?? "");
        if (freshQuote.totalAmount !== Math.round(totalAfterAgreement)) {
          setError(
            "El beneficio o saldo mensual cambió. Revisa el nuevo total y vuelve a confirmar el cobro.",
          );
          return;
        }
        payableTotal = freshQuote.totalAmount;
      } catch (requestError) {
        setError(getApiErrorMessage(requestError));
        return;
      }
    }
    const finalTotal = numeric(payableTotal);

    let receipt: SaleReceiptData | null = null;
    const succeeded = await runApiAction(
      async () => {
        let prescriptionDocumentKey: string | null = null;
        if (retainedUnits > 0 && prescriptionFile) {
          const formData = new FormData();
          formData.append("file", prescriptionFile);
          const uploadResponse = await api.post<{ documentKey: string }>(
            "/sales/prescription-document",
            formData,
            { headers: { "Content-Type": "multipart/form-data" } },
          );
          prescriptionDocumentKey = uploadResponse.data.documentKey;
        }

        const response = await api.post<CheckoutResponse>("/sales/checkout", {
          code: `VTA-${Date.now()}`,
          cashSessionId: openCash.id,
          customerRut,
          customerBusinessName,
          customerBusinessActivity,
          customerAddress,
          notes: nullable(values.notes),
          taxRate: 19,
          taxDocumentType,
          agreementId,
          validator,
          ...(retainedUnits > 0
            ? {
                prescription: {
                  code: prescriptionCode ?? "",
                  format: prescriptionFormat,
                  issuedAt: prescriptionIssuedAt,
                  patientRut: prescriptionPatientRut,
                  patientName: prescriptionPatientName,
                  prescriberName: prescriptionPrescriberName,
                  prescriberRut: prescriptionPrescriberRut,
                  documentKey: prescriptionDocumentKey,
                },
              }
            : {}),
          items: cart.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
            discountAmount: item.discountAmount,
            saleCondition: item.saleCondition,
            locationId: null,
          })),
          payments: [
            {
              method: String(values.paymentMethod),
              amount: finalTotal,
              referenceCode:
                String(values.paymentMethod) === "CASH"
                  ? null
                  : nullable(values.referenceCode),
            },
          ],
        });
        receipt = response.data.sale;
      },
      setBusy,
      setError,
      async () => {
        setCart([]);
        setSelectedAgreementId("");
        setCustomerRut("");
        setCheckoutOpen(false);
        await load();
      },
    );
    if (succeeded && receipt) setCompletedSale(receipt);
  };

  return (
    <div className={`pos-v2 pos-theme--${currentSaleTheme}`}>
      <header className="pos-v2__header">
        <div>
          <span className="pos-v2__eyebrow">
            {currentSaleTheme === "retained"
              ? "🔴 Punto de venta · Control Receta Retenida"
              : currentSaleTheme === "simple"
                ? "🟡 Punto de venta · Venta con Receta Simple"
                : currentSaleTheme === "free"
                  ? "🟢 Punto de venta · Venta Libre Directa"
                  : "Punto de venta"}
          </span>
          <h1>Punto de Venta (POS)</h1>
          <p>
            Venta de mostrador con trazabilidad por lote (FEFO), diferenciación
            visual por estilo de receta y control estricto de recetas retenidas.
          </p>
        </div>
        <div
          className={`pos-v2__cash ${openCash ? "pos-v2__cash--open" : ""}`}
        >
          <WalletCards size={17} />
          <div>
            <span>Estado de caja</span>
            <strong>
              {openCash
                ? (openCash.cashRegister?.name ?? "Caja abierta")
                : "Sin caja abierta"}
            </strong>
          </div>
        </div>
      </header>

      {/* BANNER DINÁMICO DE ESTILO DE RECETA / COLOR DE PÁGINA */}
      {currentSaleTheme === "retained" && (
        <div className="pos-mode-banner pos-mode-banner--retained" role="alert">
          <div className="pos-mode-banner__icon">
            <AlertOctagon size={28} />
          </div>
          <div className="pos-mode-banner__content">
            <div className="pos-mode-banner__top">
              <span className="pos-mode-banner__badge">🔴 VENTA CONTROLADA</span>
              <h3>MODO ACTIVO: MEDICAMENTO SÍ O SÍ CON RECETA RETENIDA</h3>
            </div>
            <p>
              ⚠️ <strong>AVISO OBLIGATORIO ANTES DE VENDER:</strong> Esta venta contiene medicamentos bajo control legal estricto.
              El medicamento <strong>SÍ O SÍ requiere que solicite y verifique la receta médica correspondiente</strong> y que la venta cuente con la autorización del Químico Farmacéutico o Administrador.
              No se solicita folio ni se retiene la receta física.
            </p>
          </div>
        </div>
      )}

      {currentSaleTheme === "simple" && (
        <div className="pos-mode-banner pos-mode-banner--simple" role="status">
          <div className="pos-mode-banner__icon">
            <FileText size={26} />
          </div>
          <div className="pos-mode-banner__content">
            <div className="pos-mode-banner__top">
              <span className="pos-mode-banner__badge">🟡 VENTA BAJO RECETA</span>
              <h3>MODO ACTIVO: VENTA CON RECETA MÉDICA SIMPLE</h3>
            </div>
            <p>
              📋 <strong>VERIFICACIÓN DE RECETA:</strong> Esta venta incluye medicamentos de venta bajo receta simple.
              Debe <strong>solicitar y examinar la receta médica del cliente</strong> antes de dispensar el producto (se comprueba la prescripción y se devuelve al cliente).
            </p>
          </div>
        </div>
      )}

      {currentSaleTheme === "free" && (
        <div className="pos-mode-banner pos-mode-banner--free" role="status">
          <div className="pos-mode-banner__icon">
            <CheckCircle2 size={24} />
          </div>
          <div className="pos-mode-banner__content">
            <div className="pos-mode-banner__top">
              <span className="pos-mode-banner__badge">🟢 VENTA LIBRE</span>
              <h3>MODO ACTIVO: VENTA DIRECTA DE MOSTRADOR (SIN RECETA)</h3>
            </div>
            <p>
              ✅ Productos de venta directa en farmacia. No requieren presentación ni retención de receta médica.
            </p>
          </div>
        </div>
      )}

      {error ? <div className="alert alert--error">{error}</div> : null}

      {!loading && (!openCash || !hasAvailableStock) ? (
        <div className="alert" role="status">
          <strong>Antes de vender:</strong>{" "}
          {!openCash ? "abre una caja. " : ""}
          {!hasAvailableStock
            ? "recibe una compra con lote y cantidad para habilitar productos. "
            : ""}
          <span>
            {!openCash ? <Link to="/cash">Ir a Control de caja</Link> : null}
            {!openCash && !hasAvailableStock ? " · " : null}
            {!hasAvailableStock ? (
              <Link to="/purchases">Ir a Compras</Link>
            ) : null}
          </span>
        </div>
      ) : null}

      <section className="pos-v2__layout">
        <PosProductSearch
          query={query}
          category={category}
          categories={categories}
          prescriptionFilter={prescriptionFilter}
          products={filtered}
          stockByProduct={stockByProduct}
          loading={loading}
          onQueryChange={setQuery}
          onCategoryChange={setCategory}
          onPrescriptionFilterChange={setPrescriptionFilter}
          onReload={() => void load()}
          onAddProduct={add}
        />

        <PosCartTable
          cart={cart}
          units={units}
          total={totalAfterAgreement}
          agreementDiscount={agreementDiscount}
          monthlyRemaining={monthlyRemaining}
          quoteLoading={quoteLoading}
          quoteError={quoteError}
          quoteReady={quoteReady}
          requiresAgreementRut={requiresAgreementRut}
          customerRut={customerRut}
          hasOpenCash={Boolean(openCash)}
          agreements={agreements}
          selectedAgreementId={selectedAgreementId}
          onCustomerRutChange={setCustomerRut}
          onAgreementChange={selectAgreement}
          onUpdateQuantity={updateQuantity}
          onUpdateDiscount={updateDiscount}
          onRemoveItem={(productId) =>
            setCart((current) =>
              current.filter((candidate) => candidate.product.id !== productId),
            )
          }
          onEditCondition={(item) =>
            setConditionTarget({ product: item.product, item })
          }
          onOpenCheckout={() => setCheckoutOpen(true)}
        />
      </section>

      {conditionTarget ? (
        <PosConditionModal
          key={`${conditionTarget.product.id}-${Boolean(conditionTarget.item)}`}
          open
          productName={conditionTarget.product.name}
          registeredCondition={conditionTarget.product.prescriptionType}
          initialCondition={
            conditionTarget.item?.saleCondition ??
            conditionTarget.product.prescriptionType
          }
          initialValidator={conditionTarget.item?.validator}
          canAuthorizeRetained={canAuthorizeRetained}
          currentUserName={currentUserName}
          onClose={() => setConditionTarget(null)}
          onConfirm={confirmCondition}
        />
      ) : null}

      <PosCheckoutModal
        key={checkoutOpen ? "open" : "closed"}
        open={checkoutOpen}
        total={total}
        initialValues={checkoutInitialValues}
        busy={busy}
        error={error}
        hasRetained={retainedUnits > 0}
        hasSimple={simpleUnits > 0}
        requiresCustomerRut={requiresAgreementRut}
        onClose={() => setCheckoutOpen(false)}
        onSubmit={checkout}
      />
      {completedSale ? (
        <SaleReceipt
          sale={completedSale}
          onClose={() => setCompletedSale(null)}
        />
      ) : null}
    </div>
  );
};
