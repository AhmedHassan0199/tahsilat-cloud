const SESSION_COOKIE = "tahsilat_session";
const SESSION_DAYS = 7;
const PASSWORD_ITERATIONS = 20000;
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };
const ACCOUNTING_START_DATE = "2026-09-01";

const RESPONSIBLES = ["ا/ نورا السيد", "ا/ محمد حسن", "الشركة المصرية", "المصرية 2"];
const COLLECTION_TYPES = ["كرومو", "منتج تام علب", "منتج تام اكواب", "قص", "طباعة", "دشت", "أخرى"];
const CUSTODY_METHOD = "عهدة";
const CRC32_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      if (url.pathname.startsWith("/api/")) {
        return await handleApi(request, env, url);
      }
      return env.ASSETS.fetch(request);
    } catch (error) {
      return json({ error: error.message || "Unexpected error" }, error.status || 500);
    }
  },
};

async function handleApi(request, env, url) {
  const method = request.method.toUpperCase();
  const publicRoutes = new Set(["/api/login", "/api/login-page", "/api/health"]);
  const user = publicRoutes.has(url.pathname) ? null : await requireUser(request, env);
  if (user) authorizeApiRequest(user, url.pathname, method);

  if (url.pathname === "/api/health" && method === "GET") return health(env);
  if (url.pathname === "/api/login" && method === "POST") return login(request, env);
  if (url.pathname === "/api/login-page" && method === "POST") return loginPage(request, env);
  if (url.pathname === "/api/logout" && method === "POST") return logout(request, env, user);
  if (url.pathname === "/api/me" && method === "GET") return json({ user });
  if (url.pathname === "/api/bootstrap" && method === "GET") return bootstrap(env, user);
  if (url.pathname === "/api/dashboard" && method === "GET") return dashboard(env, url);
  if (url.pathname === "/api/collections" && method === "GET") return listCollections(env, url);
  if (url.pathname === "/api/collections" && method === "POST") return createCollection(request, env, user);
  if (url.pathname === "/api/direct-sales" && method === "POST") return createDirectSale(request, env, user);
  if (/^\/api\/direct-sales\/\d+$/.test(url.pathname)) {
    const id = idFromPath(url.pathname);
    if (method === "GET") return directSaleDetails(env, user, id);
    if (method === "PUT") return updateDirectSale(request, env, user, id);
    if (method === "DELETE") return deleteDirectSale(request, env, user, id);
  }
  if (url.pathname === "/api/gifts" && method === "POST") return createGift(request, env, user);
  if (url.pathname.startsWith("/api/collections/")) {
    const id = idFromPath(url.pathname);
    if (method === "PUT") return updateCollection(request, env, user, id);
    if (method === "DELETE") return deleteRecord(env, user, "collections", "collection", id);
  }
  if (url.pathname === "/api/expenses" && method === "GET") return listExpenses(env, url);
  if (url.pathname === "/api/expenses" && method === "POST") return createExpense(request, env, user);
  if (url.pathname.startsWith("/api/expenses/")) {
    const id = idFromPath(url.pathname);
    if (method === "PUT") return updateExpense(request, env, user, id);
    if (method === "DELETE") return deleteRecord(env, user, "expenses", "expense", id);
  }
  if (url.pathname === "/api/customers" && method === "GET") return listCustomers(env);
  if (url.pathname === "/api/customers" && method === "POST") return createCustomer(request, env, user);
  if (/^\/api\/customers\/\d+\/responsible$/.test(url.pathname) && method === "PUT") {
    return updateCustomerResponsible(request, env, user, Number(url.pathname.split("/")[3]));
  }
  if (/^\/api\/customers\/\d+$/.test(url.pathname) && method === "PUT") return updateCustomer(request, env, user, idFromPath(url.pathname));
  if (url.pathname === "/api/customer-statement" && method === "GET") return customerStatement(env, url);
  if (url.pathname === "/api/customer-statement.xlsx" && method === "GET") return customerStatementXlsx(env, url);
  if (url.pathname === "/api/receivables" && method === "GET") return receivables(env, user, url);
  if (url.pathname === "/api/receivables.xlsx" && method === "GET") return receivablesXlsx(env, user, url);
  if (url.pathname === "/api/opening-balances" && method === "GET") return listOpeningBalances(env);
  if (url.pathname === "/api/opening-balances" && method === "POST") return createOpeningBalance(request, env, user);
  if (url.pathname.startsWith("/api/opening-balances/")) {
    const customerId = idFromPath(url.pathname);
    if (method === "PUT") return updateOpeningBalance(request, env, user, customerId);
  }
  if (url.pathname === "/api/supply-orders" && method === "GET") return listSupplyOrders(env, url);
  if (url.pathname === "/api/supply-orders" && method === "POST") return createSupplyOrder(request, env, user);
  if (/^\/api\/supply-orders\/\d+\.xlsx$/.test(url.pathname) && method === "GET") return supplyOrderXlsxResponse(env, idFromExportPath(url.pathname));
  if (url.pathname.startsWith("/api/supply-orders/")) {
    const id = idFromPath(url.pathname);
    if (method === "PUT") return updateSupplyOrder(request, env, user, id);
    if (method === "DELETE") return deleteRecord(env, user, "supply_orders", "supply_order", id);
  }
  if (url.pathname === "/api/delivery-notes" && method === "GET") return listDeliveryNotes(env, user);
  if (url.pathname === "/api/delivery-notes" && method === "POST") return createDeliveryNote(request, env, user);
  if (/^\/api\/delivery-notes\/\d+\.xlsx$/.test(url.pathname) && method === "GET") return deliveryNoteXlsxResponse(env, idFromExportPath(url.pathname));
  if (/^\/api\/delivery-notes\/\d+\/cover-deliveries$/.test(url.pathname) && method === "POST") {
    return addCoverDelivery(request, env, user, Number(url.pathname.split("/")[3]));
  }
  if (/^\/api\/delivery-notes\/\d+\/cover-requirements$/.test(url.pathname) && method === "PUT") {
    return updateCoverRequirements(request, env, user, Number(url.pathname.split("/")[3]));
  }
  if (url.pathname.startsWith("/api/delivery-notes/")) {
    const id = idFromPath(url.pathname);
    if (method === "PUT") return updateDeliveryNote(request, env, user, id);
    if (method === "DELETE") return deleteDeliveryNote(env, user, id);
  }
  if (url.pathname === "/api/invoices" && method === "GET") return listInvoices(env);
  if (url.pathname === "/api/invoice-balance-preview" && method === "GET") return invoiceBalancePreview(env, url);
  if (url.pathname === "/api/invoices" && method === "POST") return createInvoice(request, env, user);
  if (/^\/api\/invoices\/\d+\.xlsx$/.test(url.pathname) && method === "GET") return invoiceXlsxResponse(env, idFromExportPath(url.pathname));
  if (url.pathname.startsWith("/api/invoices/")) {
    const id = idFromPath(url.pathname);
    if (method === "PUT") return updateInvoice(request, env, user, id);
    if (method === "DELETE") return deleteInvoice(env, user, id);
  }
  if (url.pathname === "/api/returnable-invoices" && method === "GET") return listReturnableInvoices(env);
  if (url.pathname === "/api/sales-returns" && method === "GET") return listSalesReturns(env);
  if (url.pathname === "/api/sales-returns" && method === "POST") return createSalesReturn(request, env, user);
  if (/^\/api\/sales-returns\/\d+\.xlsx$/.test(url.pathname) && method === "GET") return salesReturnXlsxResponse(env, idFromExportPath(url.pathname));
  if (/^\/api\/sales-returns\/\d+$/.test(url.pathname)) {
    const id = idFromPath(url.pathname);
    if (method === "PUT") return updateSalesReturn(request, env, user, id);
    if (method === "DELETE") return deleteSalesReturn(env, user, id);
  }
  if (url.pathname === "/api/customer-discounts" && method === "GET") return listCustomerDiscounts(env);
  if (url.pathname === "/api/customer-discounts" && method === "POST") return createCustomerDiscount(request, env, user);
  if (/^\/api\/customer-discounts\/\d+\.xlsx$/.test(url.pathname) && method === "GET") return customerDiscountXlsxResponse(env, idFromExportPath(url.pathname));
  if (/^\/api\/customer-discounts\/\d+$/.test(url.pathname)) {
    const id = idFromPath(url.pathname);
    if (method === "PUT") return updateCustomerDiscount(request, env, user, id);
    if (method === "DELETE") return deleteCustomerDiscount(env, user, id);
  }
  if (url.pathname === "/api/payment-methods" && method === "GET") return paymentMethods(env);
  if (url.pathname === "/api/payment-methods" && method === "POST") return createPaymentMethod(request, env, user);
  if (url.pathname === "/api/expense-accounts" && method === "GET") return expenseAccounts(env);
  if (url.pathname === "/api/reports/expenses" && method === "GET") return expenseReport(env, url);
  if ((url.pathname === "/api/reports/expenses.xlsx" || url.pathname === "/api/reports/expenses.xls") && method === "GET") return expenseReportXlsx(env, url);
  if (url.pathname === "/api/reports/collections" && method === "GET") return collectionReport(env, url);
  if (url.pathname === "/api/reports/collections.xlsx" && method === "GET") return collectionReportXlsx(env, url);
  if (url.pathname === "/api/reports/responsible-monthly" && method === "GET") return responsibleMonthlyReport(env);
  if (url.pathname === "/api/transfers" && method === "GET") return listTransfers(env);
  if (url.pathname === "/api/transfers" && method === "POST") return createTransfer(request, env, user);
  if (url.pathname.startsWith("/api/transfers/")) {
    const id = idFromPath(url.pathname);
    if (method === "PUT") return updateTransfer(request, env, user, id);
    if (method === "DELETE") return deleteRecord(env, user, "transfers", "transfer", id);
  }
  if (url.pathname === "/api/backup" && method === "GET") return backup(env, user);
  if (url.pathname === "/api/audit" && method === "GET") return auditLog(env, user);
  if (url.pathname === "/api/users" && method === "GET") return users(env, user);
  if (url.pathname === "/api/users" && method === "POST") return createUser(request, env, user);
  return json({ error: "Not found" }, 404);
}

function effectiveRole(user) {
  return user?.role === "user" ? "collector" : user?.role;
}

function authorizeApiRequest(user, pathname, method) {
  const role = effectiveRole(user);
  if (role === "admin") return;
  if (pathname === "/api/logout" && method === "POST") return;
  if (role === "viewer" && method === "GET") return;
  if (role === "collector") {
    const canRead = method === "GET" && (
      ["/api/me", "/api/bootstrap", "/api/collections", "/api/supply-orders", "/api/delivery-notes", "/api/invoices", "/api/customer-statement", "/api/customer-statement.xlsx", "/api/receivables", "/api/receivables.xlsx", "/api/customer-discounts", "/api/backup"].includes(pathname)
      || /^\/api\/(supply-orders|delivery-notes|invoices|customer-discounts)\/\d+\.xlsx$/.test(pathname)
    );
    const canInsert = method === "POST" && (["/api/collections", "/api/supply-orders", "/api/delivery-notes", "/api/direct-sales", "/api/gifts"].includes(pathname)
      || /^\/api\/delivery-notes\/\d+\/cover-deliveries$/.test(pathname));
    if (canRead || canInsert) return;
  }
  if (role === "planner") {
    const canRead = method === "GET" && (
      ["/api/me", "/api/bootstrap", "/api/supply-orders", "/api/backup"].includes(pathname)
      || /^\/api\/supply-orders\/\d+\.xlsx$/.test(pathname)
    );
    if (canRead) return;
  }
  if (role === "invoice_issuer") {
    const canRead = method === "GET" && (
      ["/api/me", "/api/bootstrap", "/api/supply-orders", "/api/delivery-notes", "/api/invoices", "/api/invoice-balance-preview", "/api/customer-statement", "/api/customer-statement.xlsx", "/api/receivables", "/api/receivables.xlsx", "/api/returnable-invoices", "/api/sales-returns", "/api/customer-discounts", "/api/backup"].includes(pathname)
      || /^\/api\/(supply-orders|delivery-notes|invoices|sales-returns|customer-discounts)\/\d+\.xlsx$/.test(pathname)
    );
    if (canRead || (method === "GET" && pathname === "/api/opening-balances") || (method === "POST" && ["/api/invoices", "/api/opening-balances", "/api/sales-returns"].includes(pathname))) return;
  }
  if (pathname === "/api/backup" && method === "GET") return;
  throw new HttpError("ليس لديك صلاحية للوصول إلى هذه العملية", 403);
}

function redirect(location, headers = {}) {
  return new Response(null, {
    status: 303,
    headers: { location, ...headers },
  });
}

async function health(env) {
  const checks = {};
  checks.users = await env.DB.prepare("SELECT COUNT(*) AS count FROM users").first();
  checks.sessions = await env.DB.prepare("SELECT COUNT(*) AS count FROM sessions").first();
  checks.collections = await env.DB.prepare("SELECT COUNT(*) AS count FROM collections").first();
  checks.customers = await env.DB.prepare("SELECT COUNT(*) AS count FROM customers").first().catch(() => ({ count: "migration_needed" }));
  checks.custody_holders = await env.DB.prepare("SELECT COUNT(*) AS count FROM custody_holders").first().catch(() => ({ count: "migration_needed" }));
  checks.supply_orders = await env.DB.prepare("SELECT COUNT(*) AS count FROM supply_orders").first().catch(() => ({ count: "migration_needed" }));
  checks.delivery_notes = await env.DB.prepare("SELECT COUNT(*) AS count FROM delivery_notes").first().catch(() => ({ count: "migration_needed" }));
  checks.invoices = await env.DB.prepare("SELECT COUNT(*) AS count FROM invoices").first().catch(() => ({ count: "migration_needed" }));
  checks.transfers = await env.DB.prepare("SELECT COUNT(*) AS count FROM transfers").first().catch(() => ({ count: "migration_needed" }));
  checks.expense_accounts = await env.DB.prepare("SELECT COUNT(*) AS count FROM expense_accounts").first().catch(() => ({ count: "migration_needed" }));
  checks.payment_methods = await env.DB.prepare("SELECT COUNT(*) AS count FROM payment_methods").first();
  checks.admin = await env.DB.prepare("SELECT id, username, role, active FROM users WHERE username = 'admin'").first();
  return json({ ok: true, checks });
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders },
  });
}

async function readJson(request) {
  const text = await request.text();
  return text ? JSON.parse(text) : {};
}

function idFromPath(pathname) {
  const id = Number(pathname.split("/").pop());
  if (!Number.isInteger(id) || id <= 0) throw new Error("Invalid record id");
  return id;
}

function idFromExportPath(pathname) {
  const match = pathname.match(/\/(\d+)\.xlsx$/);
  const id = Number(match?.[1] || 0);
  if (!Number.isInteger(id) || id <= 0) throw new Error("Invalid record id");
  return id;
}

function nowIso() {
  return new Date().toISOString();
}

function parseDateValue(value) {
  if (!value) return null;
  const text = String(value).trim();
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  return text;
}

function monthFromDate(value) {
  if (!value || !/^\d{4}-\d{2}/.test(value)) return null;
  return Number(value.slice(5, 7));
}

function assertAccountingDate(value, label = "تاريخ الحركة") {
  if (!value || value < ACCOUNTING_START_DATE) {
    throw new HttpError(`${label} يجب ألا يسبق ${ACCOUNTING_START_DATE}`, 400);
  }
}

function assertRecordNotArchived(record, dateColumn) {
  if (!record?.[dateColumn] || record[dateColumn] < ACCOUNTING_START_DATE) {
    throw new HttpError("هذا السجل مؤرشف للعرض فقط ولا يمكن تعديله أو حذفه", 409);
  }
}

function clientIp(request) {
  return request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "";
}

function cookieHeader(name, value, options = {}) {
  const parts = [`${name}=${value}`, "Path=/", "HttpOnly", "SameSite=Lax", "Secure"];
  if (options.maxAge !== undefined) parts.push(`Max-Age=${options.maxAge}`);
  return parts.join("; ");
}

function readCookie(request, name) {
  const cookie = request.headers.get("cookie") || "";
  for (const part of cookie.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return "";
}

async function requireUser(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) throw new HttpError("Unauthorized", 401);
  const row = await env.DB.prepare(
    `SELECT users.id, users.username, users.display_name, users.role
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.token = ? AND sessions.expires_at > ? AND users.active = 1`
  ).bind(token, nowIso()).first();
  if (!row) throw new HttpError("Unauthorized", 401);
  return row;
}

async function login(request, env) {
  try {
    const payload = await readJson(request);
    const username = String(payload.username || "").trim().toLowerCase();
    const password = String(payload.password || "");
    if (!username || !password) return json({ error: "اسم المستخدم وكلمة المرور مطلوبان" }, 400);
    const user = await env.DB.prepare("SELECT * FROM users WHERE username = ? AND active = 1").bind(username).first();
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return json({ error: "بيانات الدخول غير صحيحة" }, 401);
    }
    const token = crypto.randomUUID() + "." + crypto.randomUUID();
    const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
    await env.DB.prepare("INSERT INTO sessions(token, user_id, expires_at, created_at) VALUES(?, ?, ?, ?)")
      .bind(token, user.id, expires, nowIso())
      .run();
    await insertAudit(env, request, user, "LOGIN", "sessions", null, null, { username });
    return json(
      { user: publicUser(user) },
      200,
      { "set-cookie": cookieHeader(SESSION_COOKIE, token, { maxAge: SESSION_DAYS * 24 * 60 * 60 }) }
    );
  } catch (error) {
    console.error("login_failed", error?.stack || error?.message || error);
    throw error;
  }
}

async function loginPage(request, env) {
  try {
    const form = await request.formData();
    const username = String(form.get("username") || "").trim().toLowerCase();
    const password = String(form.get("password") || "");
    const result = await authenticate(request, env, username, password);
    if (!result.ok) return redirect("/?login_error=1");
    return redirect(`/?login=${Date.now()}`, {
      "set-cookie": cookieHeader(SESSION_COOKIE, result.token, { maxAge: SESSION_DAYS * 24 * 60 * 60 }),
    });
  } catch (error) {
    console.error("login_page_failed", error?.stack || error?.message || error);
    return redirect("/?login_error=1");
  }
}

async function authenticate(request, env, username, password) {
  if (!username || !password) return { ok: false };
  const user = await env.DB.prepare("SELECT * FROM users WHERE username = ? AND active = 1").bind(username).first();
  if (!user || !(await verifyPassword(password, user.password_hash))) return { ok: false };
  const token = crypto.randomUUID() + "." + crypto.randomUUID();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await env.DB.prepare("INSERT INTO sessions(token, user_id, expires_at, created_at) VALUES(?, ?, ?, ?)")
    .bind(token, user.id, expires, nowIso())
    .run();
  await insertAudit(env, request, user, "LOGIN", "sessions", null, null, { username });
  return { ok: true, user, token };
}

async function logout(request, env, user) {
  const token = readCookie(request, SESSION_COOKIE);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
  await insertAudit(env, request, user, "LOGOUT", "sessions", null, null, null);
  return json({ ok: true }, 200, { "set-cookie": cookieHeader(SESSION_COOKIE, "", { maxAge: 0 }) });
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    display_name: user.display_name,
    role: user.role,
  };
}

async function bootstrap(env, user) {
  const collector = effectiveRole(user) === "collector";
  const planner = effectiveRole(user) === "planner";
  const invoiceIssuer = effectiveRole(user) === "invoice_issuer";
  const restricted = collector || planner || invoiceIssuer;
  const paymentMethods = (planner || invoiceIssuer) ? { results: [] } : await env.DB.prepare("SELECT id, name, note FROM payment_methods WHERE active = 1 ORDER BY name").all();
  const expenseAccounts = restricted ? { results: [] } : await env.DB.prepare("SELECT id, category, code, name FROM expense_accounts WHERE active = 1 ORDER BY category DESC, CAST(code AS INTEGER)").all().catch(() => ({ results: [] }));
  const customers = planner ? { results: [] } : await env.DB.prepare("SELECT id, name, responsible, contact_name, mobile, address FROM customers WHERE active = 1 ORDER BY name").all().catch(() => ({ results: [] }));
  const custodyHolders = (planner || invoiceIssuer) ? { results: [] } : await env.DB.prepare("SELECT id, name FROM custody_holders WHERE active = 1 ORDER BY name").all().catch(() => ({ results: [] }));
  const designs = planner ? { results: [] } : await env.DB.prepare("SELECT id, name FROM designs WHERE active = 1 ORDER BY name").all().catch(() => ({ results: [] }));
  const productSizes = planner ? { results: [] } : await env.DB.prepare("SELECT id, name FROM product_sizes WHERE active = 1 ORDER BY name").all().catch(() => ({ results: [] }));
  const materials = planner ? { results: [] } : await env.DB.prepare("SELECT id, name FROM materials WHERE active = 1 ORDER BY name").all().catch(() => ({ results: [] }));
  const users = restricted ? { results: [] } : await env.DB.prepare("SELECT id, username, display_name, role, active, created_at FROM users ORDER BY username").all();
  return json({
    payment_methods: paymentMethods.results,
    expense_accounts: expenseAccounts.results,
    customers: customers.results,
    custody_holders: custodyHolders.results,
    designs: designs.results,
    product_sizes: productSizes.results,
    materials: materials.results,
    users: users.results,
    accounting_start_date: ACCOUNTING_START_DATE,
    responsibles: planner ? [] : RESPONSIBLES,
    collection_types: planner ? [] : COLLECTION_TYPES,
    user,
  });
}

async function dashboard(env, url) {
  const requestedFrom = parseDateValue(url.searchParams.get("from"));
  const from = !requestedFrom || requestedFrom < ACCOUNTING_START_DATE ? ACCOUNTING_START_DATE : requestedFrom;
  const to = parseDateValue(url.searchParams.get("to"));
  const granularity = url.searchParams.get("granularity") === "day" ? "day" : "month";
  if (from && to && from > to) throw new HttpError("تاريخ البداية يجب أن يسبق تاريخ النهاية", 400);
  const where = (alias, column = "entry_date") => {
    const clauses = [`${alias}.${column} IS NOT NULL`, `${alias}.${column} <> ''`];
    const binds = [];
    if (from) { clauses.push(`${alias}.${column} >= ?`); binds.push(from); }
    if (to) { clauses.push(`${alias}.${column} <= ?`); binds.push(to); }
    return { sql: clauses.join(" AND "), binds };
  };
  const cf = where("c");
  const ef = where("e");
  const tf = where("t");
  const totals = await env.DB.prepare(
    `SELECT
      COALESCE((SELECT SUM(amount) FROM collections c WHERE ${cf.sql}),0) AS collections,
      COALESCE((SELECT SUM(amount) FROM expenses e WHERE ${ef.sql}),0) AS expenses,
      COALESCE((SELECT SUM(amount) FROM collections c WHERE ${cf.sql}),0)
        - COALESCE((SELECT SUM(amount) FROM expenses e WHERE ${ef.sql} AND e.deducted_from_treasury=1),0) AS treasury,
      (SELECT COUNT(*) FROM collections c WHERE ${cf.sql}) AS collection_count,
      (SELECT COUNT(*) FROM expenses e WHERE ${ef.sql}) AS expense_count`
  ).bind(...cf.binds, ...ef.binds, ...cf.binds, ...ef.binds, ...cf.binds, ...ef.binds).first();
  const periodExprC = granularity === "day" ? "c.entry_date" : "SUBSTR(c.entry_date,1,7)";
  const periodExprE = granularity === "day" ? "e.entry_date" : "SUBSTR(e.entry_date,1,7)";
  const byPeriod = await env.DB.prepare(
    `SELECT period, SUM(collections) AS collections, SUM(expenses) AS expenses, SUM(net) AS net
     FROM (
       SELECT ${periodExprC} AS period, c.amount AS collections, 0 AS expenses, c.amount AS net FROM collections c WHERE ${cf.sql}
       UNION ALL
       SELECT ${periodExprE} AS period, 0, e.amount, CASE WHEN e.deducted_from_treasury=1 THEN -e.amount ELSE 0 END FROM expenses e WHERE ${ef.sql}
     ) GROUP BY period ORDER BY period`
  ).bind(...cf.binds, ...ef.binds).all();
  const byResponsible = await env.DB.prepare(
    `SELECT responsible, COALESCE(SUM(amount),0) AS total, COUNT(*) AS count
     FROM collections c WHERE ${cf.sql} GROUP BY responsible ORDER BY total DESC`
  ).bind(...cf.binds).all();
  const treasuryByMethod = await env.DB.prepare(
    `WITH movements AS (
      SELECT c.payment_method AS method, c.amount AS collections, 0 AS expenses, 0 AS transfers_in, 0 AS transfers_out FROM collections c WHERE ${cf.sql}
      UNION ALL SELECT e.payment_method, 0, CASE WHEN e.deducted_from_treasury=1 THEN e.amount ELSE 0 END, 0, 0 FROM expenses e WHERE ${ef.sql}
      UNION ALL SELECT t.target_method, 0, 0, t.amount, 0 FROM transfers t WHERE ${tf.sql}
      UNION ALL SELECT t.source_method, 0, 0, 0, t.amount FROM transfers t WHERE ${tf.sql}
    )
    SELECT method AS payment_method, SUM(collections) AS collections, SUM(expenses) AS expenses,
      SUM(transfers_in) AS transfers_in, SUM(transfers_out) AS transfers_out,
      SUM(collections)-SUM(expenses)+SUM(transfers_in)-SUM(transfers_out) AS balance
    FROM movements WHERE method IS NOT NULL AND method <> '' GROUP BY method ORDER BY balance DESC, method`
  ).bind(...cf.binds, ...ef.binds, ...tf.binds, ...tf.binds).all();
  const topClients = await env.DB.prepare(
    `SELECT client_name, SUM(amount) AS total, COUNT(*) AS count FROM collections c
     WHERE ${cf.sql} GROUP BY client_name ORDER BY total DESC LIMIT 10`
  ).bind(...cf.binds).all();
  const daily = await env.DB.prepare(
    `SELECT entry_date, SUM(amount) AS total, COUNT(*) AS count FROM collections c
     WHERE ${cf.sql} GROUP BY entry_date ORDER BY entry_date DESC LIMIT 30`
  ).bind(...cf.binds).all();
  const bestDay = await env.DB.prepare(
    `SELECT entry_date, SUM(amount) AS total FROM collections c WHERE ${cf.sql}
     GROUP BY entry_date ORDER BY total DESC LIMIT 1`
  ).bind(...cf.binds).first();
  const bestMonth = await env.DB.prepare(
    `SELECT SUBSTR(entry_date,1,7) AS period, SUM(amount) AS total FROM collections c WHERE ${cf.sql}
     GROUP BY period ORDER BY total DESC LIMIT 1`
  ).bind(...cf.binds).first();
  return json({
    totals,
    by_period: byPeriod.results,
    by_month: byPeriod.results,
    by_responsible: byResponsible.results,
    treasury_by_method: treasuryByMethod.results,
    top_clients: topClients.results,
    daily: daily.results,
    insights: {
      best_day: bestDay,
      best_month: bestMonth,
      largest_client: topClients.results[0] || null,
      best_responsible: byResponsible.results[0] || null,
    },
    filters: { from, to, granularity },
  });
}

async function methodBalance(env, method) {
  const row = await env.DB.prepare(
    `SELECT
      COALESCE((SELECT SUM(amount) FROM collections WHERE payment_method = ?),0)
      - COALESCE((SELECT SUM(amount) FROM expenses WHERE payment_method = ? AND deducted_from_treasury = 1),0)
      + COALESCE((SELECT SUM(amount) FROM transfers WHERE target_method = ?),0)
      - COALESCE((SELECT SUM(amount) FROM transfers WHERE source_method = ?),0) AS balance`
  ).bind(method, method, method, method).first();
  return Number(row?.balance || 0);
}

function collectionData(payload) {
  const entryDate = parseDateValue(payload.entry_date);
  const month = payload.month ? Number(payload.month) : monthFromDate(entryDate);
  const selectedType = String(payload.collection_type || "").trim();
  const otherType = String(payload.collection_type_other || "").trim();
  const collectionType = selectedType === "أخرى" ? otherType : selectedType;
  return {
    entry_date: entryDate,
    month,
    responsible: String(payload.responsible || "").trim(),
    customer_id: Number(payload.customer_id || 0) || null,
    client_name: String(payload.client_name || "").trim(),
    collection_type: collectionType || null,
    collection_type_other: selectedType === "أخرى" ? otherType || null : null,
    amount: Number(payload.amount || 0),
    payment_method: String(payload.payment_method || "غير محدد").trim(),
    custody_holder: String(payload.custody_holder || "").trim(),
    note: String(payload.note || "").trim() || null,
  };
}

function expenseData(payload) {
  const entryDate = parseDateValue(payload.entry_date);
  const month = payload.month ? Number(payload.month) : monthFromDate(entryDate);
  return {
    entry_date: entryDate,
    month,
    expense_type: String(payload.expense_type || "مصروف").trim(),
    expense_account_id: Number(payload.expense_account_id || 0) || null,
    expense_code: null,
    expense_name: null,
    expense_category: null,
    description: String(payload.description || "").trim(),
    amount: Number(payload.amount || 0),
    payment_method: String(payload.payment_method || "غير محدد").trim(),
    deducted_from_treasury: truthy(payload.deducted_from_treasury) ? 1 : 0,
    note: String(payload.note || "").trim() || null,
  };
}

function validateCollection(data) {
  if (!RESPONSIBLES.includes(data.responsible)) throw new HttpError("المسؤول مطلوب ويجب اختياره من القائمة", 400);
  if (!data.customer_id) throw new HttpError("العميل مطلوب", 400);
  if (!data.client_name) throw new HttpError("اسم العميل مطلوب", 400);
  if (!data.collection_type) throw new HttpError("نوع التحصيل مطلوب", 400);
  if (!Number.isFinite(data.amount) || data.amount <= 0) throw new HttpError("قيمة التحصيل يجب أن تكون أكبر من صفر", 400);
}

async function applyCustomer(env, data) {
  if (!data.customer_id) return data;
  const customer = await env.DB.prepare("SELECT id, name FROM customers WHERE id = ? AND active = 1").bind(data.customer_id).first();
  if (!customer) throw new HttpError("العميل غير صحيح", 400);
  data.client_name = customer.name;
  return data;
}

function validateExpense(data) {
  if (!data.expense_account_id && !data.description) throw new HttpError("وجه الصرف مطلوب", 400);
  if (!Number.isFinite(data.amount) || data.amount <= 0) throw new HttpError("قيمة المصروف يجب أن تكون أكبر من صفر", 400);
}

async function applyExpenseAccount(env, data) {
  if (!data.expense_account_id) return data;
  const account = await env.DB.prepare("SELECT * FROM expense_accounts WHERE id = ? AND active = 1").bind(data.expense_account_id).first();
  if (!account) throw new HttpError("كود وجه الصرف غير صحيح", 400);
  data.expense_code = account.code;
  data.expense_name = account.name;
  data.expense_category = account.category;
  data.description = `${account.code} - ${account.name}`;
  return data;
}

function truthy(value) {
  return value === true || value === 1 || value === "1" || value === "true" || value === "نعم";
}

function normalizeCustomerName(value) {
  return String(value || "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizedCustomerKey(value) {
  return normalizeCustomerName(value)
    .replace(/[إأآا]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase();
}

function normalizeCustodyName(value) {
  return normalizeCustomerName(value);
}

function normalizedCustodyKey(value) {
  return normalizedCustomerKey(value);
}

function isCustodyMethod(value) {
  return value === CUSTODY_METHOD || String(value || "").startsWith(`${CUSTODY_METHOD} - `);
}

function custodyMethodName(holderName) {
  return `${CUSTODY_METHOD} - ${holderName}`;
}

async function ensureCustodyHolder(env, name) {
  const cleanName = normalizeCustodyName(name);
  if (!cleanName) throw new HttpError("اسم صاحب العهدة مطلوب", 400);
  const normalized = normalizedCustodyKey(cleanName);
  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO custody_holders(name, normalized_name, active, created_at, updated_at)
     VALUES(?, ?, 1, ?, ?)
     ON CONFLICT(normalized_name) DO UPDATE SET active=1, name=excluded.name, updated_at=excluded.updated_at`
  ).bind(cleanName, normalized, now, now).run();
  return cleanName;
}

async function applyCollectionCustody(env, data) {
  if (!isCustodyMethod(data.payment_method)) return data;
  const holderName = await ensureCustodyHolder(env, data.custody_holder || data.payment_method.replace(`${CUSTODY_METHOD} - `, ""));
  data.custody_holder = holderName;
  data.payment_method = custodyMethodName(holderName);
  return data;
}

async function applyTransferCustody(env, data) {
  if (isCustodyMethod(data.source_method)) {
    const holderName = await ensureCustodyHolder(env, data.source_custody_holder || data.source_method.replace(`${CUSTODY_METHOD} - `, ""));
    data.source_custody_holder = holderName;
    data.source_method = custodyMethodName(holderName);
  }
  if (isCustodyMethod(data.target_method)) {
    const holderName = await ensureCustodyHolder(env, data.target_custody_holder || data.target_method.replace(`${CUSTODY_METHOD} - `, ""));
    data.target_custody_holder = holderName;
    data.target_method = custodyMethodName(holderName);
  }
  return data;
}

function filters(url, kind) {
  const clauses = [];
  const binds = [];
  const month = url.searchParams.get("month");
  const method = url.searchParams.get("method");
  const q = url.searchParams.get("q");
  const customerId = url.searchParams.get("customer_id");
  if (month) {
    clauses.push("month = ?");
    binds.push(Number(month));
  }
  if (method) {
    clauses.push("payment_method = ?");
    binds.push(method);
  }
  if (customerId && kind === "collections") {
    clauses.push("customer_id = ?");
    binds.push(Number(customerId));
  }
  if (q && kind === "collections") {
    clauses.push("(client_name LIKE ? OR collection_type LIKE ? OR note LIKE ?)");
    binds.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (q && kind === "expenses") {
    clauses.push("(description LIKE ? OR note LIKE ?)");
    binds.push(`%${q}%`, `%${q}%`);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const limit = Math.min(Number(url.searchParams.get("limit") || 300), 2000);
  binds.push(limit);
  return { where, binds };
}

async function listCollections(env, url) {
  const { where, binds } = filters(url, "collections");
  const result = await env.DB.prepare(`SELECT * FROM collections ${where} ORDER BY COALESCE(entry_date, '') DESC, id DESC LIMIT ?`)
    .bind(...binds)
    .all();
  return json({ items: result.results });
}

async function listCustomers(env) {
  const result = await env.DB.prepare(
    `SELECT customers.id, customers.name, customers.contact_name, customers.mobile, customers.address, customers.responsible, customers.active, customers.created_at,
            COALESCE(opening.opening_balance, 0) AS opening_balance,
            COALESCE(period_invoices.total, 0) AS period_invoices,
            COALESCE(period_collections.total, 0) AS period_collections,
            COALESCE(period_returns.total, 0) AS period_returns,
            COALESCE(period_discounts.total, 0) AS period_discounts,
            COALESCE(period_collections.count, 0) AS collection_count,
            period_collections.last_date AS last_collection_date,
            COALESCE(opening.opening_balance, 0) + COALESCE(period_invoices.total, 0) - COALESCE(period_collections.total, 0) - COALESCE(period_returns.total, 0) - COALESCE(period_discounts.total,0) AS current_balance
     FROM customers
     LEFT JOIN customer_opening_balances opening ON opening.customer_id = customers.id AND opening.effective_date = ? AND opening.is_set=1
     LEFT JOIN (SELECT customer_id, SUM(total) AS total FROM invoices WHERE invoice_date >= ? GROUP BY customer_id) period_invoices ON period_invoices.customer_id = customers.id
     LEFT JOIN (SELECT customer_id, SUM(amount) AS total, COUNT(*) AS count, MAX(entry_date) AS last_date FROM collections WHERE entry_date >= ? GROUP BY customer_id) period_collections ON period_collections.customer_id = customers.id
     LEFT JOIN (SELECT customer_id, SUM(total) AS total FROM sales_returns WHERE return_date >= ? GROUP BY customer_id) period_returns ON period_returns.customer_id = customers.id
     LEFT JOIN (SELECT customer_id, SUM(amount) AS total FROM customer_discounts WHERE discount_date >= ? GROUP BY customer_id) period_discounts ON period_discounts.customer_id = customers.id
     WHERE customers.active = 1
     ORDER BY current_balance DESC, customers.name`
  ).bind(ACCOUNTING_START_DATE, ACCOUNTING_START_DATE, ACCOUNTING_START_DATE, ACCOUNTING_START_DATE, ACCOUNTING_START_DATE).all();
  return json({ items: result.results });
}

async function createCustomer(request, env, user) {
  assertCanWrite(user);
  const payload = await readJson(request);
  const name = normalizeCustomerName(payload.name || "");
  if (!name) throw new HttpError("اسم العميل مطلوب", 400);
  const normalized = normalizedCustomerKey(name);
  const contactName = String(payload.contact_name || "").trim() || null;
  const mobile = String(payload.mobile || "").trim() || null;
  const address = String(payload.address || "").trim() || null;
  const now = nowIso();
  const result = await env.DB.prepare(
    `INSERT INTO customers(name, normalized_name, contact_name, mobile, address, active, created_at, updated_at)
     VALUES(?, ?, ?, ?, ?, 1, ?, ?)
     ON CONFLICT(normalized_name) DO UPDATE SET active=1, name=excluded.name, contact_name=COALESCE(excluded.contact_name,customers.contact_name),mobile=COALESCE(excluded.mobile,customers.mobile),address=COALESCE(excluded.address,customers.address),updated_at=excluded.updated_at`
  ).bind(name, normalized, contactName, mobile, address, now, now).run();
  const customer = await env.DB.prepare("SELECT id, name FROM customers WHERE normalized_name = ?").bind(normalized).first();
  await insertAudit(env, request, user, "INSERT", "customers", customer?.id || result.meta.last_row_id || null, null, { name, normalized_name: normalized, contact_name: contactName, mobile, address });
  return json({ id: customer?.id || result.meta.last_row_id, name });
}

async function updateCustomer(request, env, user, id) {
  assertCanWrite(user);
  const before = await env.DB.prepare("SELECT * FROM customers WHERE id=? AND active=1").bind(id).first();
  if (!before) throw new HttpError("العميل غير موجود",404);
  const payload = await readJson(request);
  const name = normalizeCustomerName(payload.name || "");
  if (!name) throw new HttpError("اسم العميل مطلوب",400);
  const normalized = normalizedCustomerKey(name);
  const data = { name, normalized_name: normalized, contact_name: String(payload.contact_name || "").trim() || null, mobile: String(payload.mobile || "").trim() || null, address: String(payload.address || "").trim() || null };
  const duplicate = await env.DB.prepare("SELECT id FROM customers WHERE normalized_name=? AND id<>? AND active=1").bind(normalized,id).first();
  if (duplicate) throw new HttpError("يوجد عميل آخر بنفس الاسم",409);
  await env.DB.prepare("UPDATE customers SET name=?,normalized_name=?,contact_name=?,mobile=?,address=?,updated_at=? WHERE id=?").bind(data.name,data.normalized_name,data.contact_name,data.mobile,data.address,nowIso(),id).run();
  await insertAudit(env,request,user,"UPDATE","customers",id,before,{...before,...data});
  return json({ok:true,id});
}

async function updateCustomerResponsible(request, env, user, id) {
  assertCanWrite(user);
  const before = await env.DB.prepare("SELECT id, name, responsible FROM customers WHERE id=? AND active=1").bind(id).first();
  if (!before) throw new HttpError("العميل غير موجود", 404);
  const payload = await readJson(request);
  const responsible = String(payload.responsible || "").trim() || null;
  if (responsible && !RESPONSIBLES.includes(responsible)) throw new HttpError("المسؤول غير صحيح", 400);
  await env.DB.prepare("UPDATE customers SET responsible=?,updated_at=? WHERE id=?").bind(responsible, nowIso(), id).run();
  await insertAudit(env, request, user, "UPDATE_RESPONSIBLE", "customers", id, before, { ...before, responsible });
  return json({ ok: true, responsible });
}

async function listOpeningBalances(env) {
  const balances = await env.DB.prepare(
    `SELECT opening.customer_id, customers.name AS customer_name, opening.opening_balance, opening.effective_date,
            opening.created_at, opening.updated_at, creator.display_name AS created_by_name, updater.display_name AS updated_by_name
     FROM customer_opening_balances opening
     JOIN customers ON customers.id=opening.customer_id
     LEFT JOIN users creator ON creator.id=opening.created_by
     LEFT JOIN users updater ON updater.id=opening.updated_by
     WHERE opening.is_set=1
     ORDER BY customers.name`
  ).all();
  const available = await env.DB.prepare(
    `SELECT customers.id, customers.name
     FROM customers
     LEFT JOIN customer_opening_balances opening ON opening.customer_id=customers.id
     WHERE customers.active=1 AND COALESCE(customers.is_transient,0)=0 AND COALESCE(opening.is_set,0)=0
     ORDER BY customers.name`
  ).all();
  return json({ items: balances.results, available_customers: available.results });
}

async function createOpeningBalance(request, env, user) {
  const role = effectiveRole(user);
  if (!['admin', 'invoice_issuer'].includes(role)) throw new HttpError("ليس لديك صلاحية لتسجيل رصيد أول المدة", 403);
  const payload = await readJson(request);
  const customerId = Number(payload.customer_id || 0);
  const openingBalance = Number(payload.opening_balance);
  if (!customerId) throw new HttpError("العميل مطلوب", 400);
  if (!Number.isFinite(openingBalance)) throw new HttpError("رصيد أول المدة غير صحيح", 400);
  const customer = await env.DB.prepare("SELECT id,name FROM customers WHERE id=? AND active=1 AND COALESCE(is_transient,0)=0").bind(customerId).first();
  if (!customer) throw new HttpError("العميل غير صحيح", 400);
  const now = nowIso();
  const result = await env.DB.prepare(
    `INSERT INTO customer_opening_balances(customer_id,opening_balance,effective_date,updated_by,updated_at,is_set,created_by,created_at)
     VALUES(?,?,?,?,?,1,?,?)
     ON CONFLICT(customer_id) DO UPDATE SET opening_balance=excluded.opening_balance,effective_date=excluded.effective_date,
       updated_by=excluded.updated_by,updated_at=excluded.updated_at,is_set=1,created_by=excluded.created_by,created_at=excluded.created_at
     WHERE customer_opening_balances.is_set=0`
  ).bind(customerId, openingBalance, ACCOUNTING_START_DATE, user.id, now, user.id, now).run();
  if (!result.meta.changes) throw new HttpError("تم تسجيل رصيد أول المدة لهذا العميل من قبل", 409);
  await insertAudit(env, request, user, "INSERT", "customer_opening_balances", customerId, null, { customer_id: customerId, customer_name: customer.name, opening_balance: openingBalance, effective_date: ACCOUNTING_START_DATE });
  return json({ ok: true, customer_id: customerId });
}

async function updateOpeningBalance(request, env, user, customerId) {
  assertCanWrite(user);
  const before = await env.DB.prepare(
    `SELECT opening.*, customers.name AS customer_name FROM customer_opening_balances opening
     JOIN customers ON customers.id=opening.customer_id WHERE opening.customer_id=? AND opening.is_set=1`
  ).bind(customerId).first();
  if (!before) throw new HttpError("رصيد أول المدة غير موجود", 404);
  const payload = await readJson(request);
  const openingBalance = Number(payload.opening_balance);
  if (!Number.isFinite(openingBalance)) throw new HttpError("رصيد أول المدة غير صحيح", 400);
  const now = nowIso();
  await env.DB.prepare("UPDATE customer_opening_balances SET opening_balance=?,updated_by=?,updated_at=? WHERE customer_id=? AND is_set=1").bind(openingBalance, user.id, now, customerId).run();
  await insertAudit(env, request, user, "UPDATE", "customer_opening_balances", customerId, before, { ...before, opening_balance: openingBalance, updated_by: user.id, updated_at: now });
  return json({ ok: true, customer_id: customerId });
}

async function customerStatement(env, url) {
  const customerId = Number(url.searchParams.get("customer_id") || 0) || null;
  const from = parseDateValue(url.searchParams.get("date_from")) || ACCOUNTING_START_DATE;
  const to = parseDateValue(url.searchParams.get("date_to")) || new Date().toISOString().slice(0,10);
  return json(await customerStatementData(env, customerId, from, to));
}

async function customerStatementXlsx(env, url) {
  const customerId = Number(url.searchParams.get("customer_id") || 0) || null;
  const from = parseDateValue(url.searchParams.get("date_from")) || ACCOUNTING_START_DATE;
  const to = parseDateValue(url.searchParams.get("date_to")) || new Date().toISOString().slice(0,10);
  const data = await customerStatementData(env, customerId, from, to);
  const rows = [];
  const addRow = (values, style = "normal", mergeAcross = 0) => rows.push({ values, style, mergeAcross });
  addRow(["الشركة المصرية للأكواب والعبوات الورقية", "", "", "", "", "", "", "", ""], "brand", 9);
  addRow(["كشف حساب عميل"], "statementTitle", 9);
  addRow(["التاريخ", data.generated_date, "", "", "مطلوب من السادة /", data.customer.name, "", "", ""], "statementInfo");
  addRow(["موبايل", data.customer.mobile || "", "", "", "عناية الأستاذ /", data.customer.contact_name || "", "", "", ""], "statementInfo");
  addRow(["الفترة", `${data.date_from} إلى ${data.date_to}`, "", "", "العنوان /", data.customer.address || "", "", "", ""], "statementInfo");
  addRow(["", "", "", "", "", "", "", "", ""], "statementInfo");
  addRow(["م", "التاريخ", "البيان", "العدد / الكمية", "السعر", "قيمة توريدات", "تحصيلات", "الرصيد اليومي", "ملاحظات"], "statementHeader");
  data.ledger.forEach((item,index) => addRow([index+1,item.date || "",item.description,item.quantity || "",item.unit_price ?? "",item.supply_value || "",item.collection_value || "",item.balance,item.note || ""], "statementRow"));
  addRow(["", "", "باقي الرصيد المستحق", "", "", data.totals.net_supplies, data.totals.collections, data.totals.remaining, ""], "statementTotal");
  addRow(["", "الإجمالي فقط", data.balance_words, "", "", "", "", "", ""], "statementWords");
  const prepared = normalizeSheetRows(rows);
  const file = reportXlsx(`كشف حساب ${data.customer.name}`, prepared.rows, prepared.merges, {
    brandLogo: await xlsxBrandLogo(env),
    logoColumn: 7,
    statementLayout: true,
  });
  return xlsxDownload(file, `customer-statement-${data.customer.id}.xlsx`);
}

async function customerStatementData(env, customerId, dateFrom = ACCOUNTING_START_DATE, dateTo = new Date().toISOString().slice(0,10)) {
  if (!customerId) throw new HttpError("العميل مطلوب", 400);
  if (dateFrom < ACCOUNTING_START_DATE) dateFrom = ACCOUNTING_START_DATE;
  if (dateTo < dateFrom) throw new HttpError("تاريخ النهاية يجب أن يساوي أو يلي تاريخ البداية",400);
  const customer = await env.DB.prepare(
    `SELECT customers.id, customers.name, customers.contact_name, customers.mobile, customers.address, COALESCE(opening.opening_balance, 0) AS opening_balance
     FROM customers
     LEFT JOIN customer_opening_balances opening ON opening.customer_id=customers.id AND opening.effective_date=? AND opening.is_set=1
     WHERE customers.id=? AND customers.active=1`
  ).bind(ACCOUNTING_START_DATE, customerId).first();
  if (!customer) throw new HttpError("العميل غير صحيح", 400);
  const before = await env.DB.prepare(
    `SELECT ?
       + COALESCE((SELECT SUM(total) FROM invoices WHERE customer_id=? AND invoice_date>=? AND invoice_date<?),0)
       - COALESCE((SELECT SUM(amount) FROM collections WHERE customer_id=? AND entry_date>=? AND entry_date<?),0)
       - COALESCE((SELECT SUM(total) FROM sales_returns WHERE customer_id=? AND return_date>=? AND return_date<?),0)
       - COALESCE((SELECT SUM(amount) FROM customer_discounts WHERE customer_id=? AND discount_date>=? AND discount_date<?),0) AS balance`
  ).bind(Number(customer.opening_balance || 0),customerId,ACCOUNTING_START_DATE,dateFrom,customerId,ACCOUNTING_START_DATE,dateFrom,customerId,ACCOUNTING_START_DATE,dateFrom,customerId,ACCOUNTING_START_DATE,dateFrom).first();
  const invoices = await env.DB.prepare(`SELECT id,invoice_date,delivery_note_id,subtotal,serial_total,delivery_charge,total,note,created_at FROM invoices WHERE customer_id=? AND invoice_date>=? AND invoice_date<=? ORDER BY invoice_date,created_at,id`).bind(customerId,dateFrom,dateTo).all();
  const invoiceItems = await env.DB.prepare(`SELECT invoice_items.*,invoices.invoice_date,invoices.delivery_note_id,invoices.note AS invoice_note,invoices.created_at AS invoice_created_at FROM invoice_items JOIN invoices ON invoices.id=invoice_items.invoice_id WHERE invoices.customer_id=? AND invoices.invoice_date>=? AND invoices.invoice_date<=? ORDER BY invoices.invoice_date,invoices.created_at,invoices.id,invoice_items.line_no`).bind(customerId,dateFrom,dateTo).all();
  const collections = await env.DB.prepare(
    `SELECT id, entry_date, responsible, collection_type, amount, payment_method, note, created_at
     FROM collections
     WHERE customer_id = ? AND entry_date >= ? AND entry_date <= ?
     ORDER BY entry_date,created_at,id`
  ).bind(customerId, dateFrom,dateTo).all();
  const returns = await env.DB.prepare(
    `SELECT id, return_date, invoice_id, reason, items_total, serial_refund, delivery_refund, total, note, created_at
     FROM sales_returns
     WHERE customer_id = ? AND return_date >= ? AND return_date <= ?
     ORDER BY return_date,created_at,id`
  ).bind(customerId,dateFrom,dateTo).all();
  const returnItems = await env.DB.prepare(`SELECT sales_return_items.*,sales_returns.return_date,sales_returns.invoice_id,sales_returns.reason,sales_returns.note AS return_note,sales_returns.created_at AS return_created_at FROM sales_return_items JOIN sales_returns ON sales_returns.id=sales_return_items.return_id WHERE sales_returns.customer_id=? AND sales_returns.return_date>=? AND sales_returns.return_date<=? ORDER BY sales_returns.return_date,sales_returns.created_at,sales_returns.id,sales_return_items.line_no`).bind(customerId,dateFrom,dateTo).all();
  const discounts=await env.DB.prepare(`SELECT * FROM customer_discounts WHERE customer_id=? AND discount_date>=? AND discount_date<=? ORDER BY discount_date,created_at,id`).bind(customerId,dateFrom,dateTo).all();
  const events = [{kind:"opening",date:dateFrom,created_at:"",id:0,order:0,description:dateFrom===ACCOUNTING_START_DATE?"رصيد أول المدة":"رصيد سابق للفترة",quantity:"",unit_price:null,supply_value:0,collection_value:0,note:""}];
  const invoiceItemTotals = new Map();
  invoiceItems.results.forEach((item) => events.push({kind:"invoice",date:item.invoice_date,created_at:item.invoice_created_at,id:item.invoice_id,order:item.line_no,description:`فاتورة #${item.invoice_id} — ${item.product_type}${item.design_name?` — ${item.design_name}`:""}${item.size_name?` — ${item.size_name}`:""}`,quantity:`${item.quantity_amount} ${item.quantity_unit || ""}`,unit_price:Number(item.unit_price||0),supply_value:Number(item.line_total||0),collection_value:0,note:item.invoice_note||""}));
  invoiceItems.results.forEach((item)=>invoiceItemTotals.set(String(item.invoice_id),Number(invoiceItemTotals.get(String(item.invoice_id))||0)+Number(item.line_total||0)));
  invoices.results.forEach((invoice) => {
    if(Number(invoice.serial_total||0)>0) events.push({kind:"invoice",date:invoice.invoice_date,created_at:invoice.created_at,id:invoice.id,order:9001,description:`قيمة السريل — فاتورة #${invoice.id}`,quantity:"",unit_price:null,supply_value:Number(invoice.serial_total),collection_value:0,note:""});
    if(Number(invoice.delivery_charge||0)>0) events.push({kind:"invoice",date:invoice.invoice_date,created_at:invoice.created_at,id:invoice.id,order:9002,description:`مصاريف نقل — فاتورة #${invoice.id}`,quantity:"",unit_price:null,supply_value:Number(invoice.delivery_charge),collection_value:0,note:""});
    const residual=currencyValue(Number(invoice.total||0)-Number(invoiceItemTotals.get(String(invoice.id))||0)-Number(invoice.serial_total||0)-Number(invoice.delivery_charge||0));
    if(Math.abs(residual)>0.004) events.push({kind:"invoice",date:invoice.invoice_date,created_at:invoice.created_at,id:invoice.id,order:9003,description:`فاتورة #${invoice.id} — قيمة مسجلة`,quantity:"",unit_price:null,supply_value:residual,collection_value:0,note:invoice.note||""});
  });
  collections.results.forEach((item) => events.push({kind:"collection",date:item.entry_date,created_at:item.created_at,id:item.id,order:0,description:`تحصيل #${item.id}${item.payment_method?` — ${item.payment_method}`:""}`,quantity:"",unit_price:null,supply_value:0,collection_value:Number(item.amount||0),note:item.note||item.collection_type||""}));
  returnItems.results.forEach((item) => events.push({kind:"return",date:item.return_date,created_at:item.return_created_at,id:item.return_id,order:item.line_no,description:`مرتجع فاتورة #${item.invoice_id} — ${item.product_type}${item.design_name?` — ${item.design_name}`:""}`,quantity:`${item.quantity_amount} ${item.quantity_unit || ""}`,unit_price:Number(item.unit_price||0),supply_value:-Number(item.line_total||0),collection_value:0,note:item.reason||item.return_note||""}));
  returns.results.forEach((item) => {
    if(Number(item.serial_refund||0)>0) events.push({kind:"return",date:item.return_date,created_at:item.created_at,id:item.id,order:9001,description:`رد قيمة السريل — مرتجع #${item.id}`,quantity:"",unit_price:null,supply_value:-Number(item.serial_refund),collection_value:0,note:item.reason||""});
    if(Number(item.delivery_refund||0)>0) events.push({kind:"return",date:item.return_date,created_at:item.created_at,id:item.id,order:9002,description:`رد مصاريف النقل — مرتجع #${item.id}`,quantity:"",unit_price:null,supply_value:-Number(item.delivery_refund),collection_value:0,note:item.reason||""});
  });
  discounts.results.forEach((item)=>events.push({kind:"discount",date:item.discount_date,created_at:item.created_at,id:item.id,order:0,description:`خصم #${item.id} — ${item.discount_type} — فاتورة #${item.invoice_id}`,quantity:"",unit_price:null,supply_value:-Number(item.amount||0),collection_value:0,note:item.note||""}));
  const rank={opening:0,invoice:1,return:2,discount:3,collection:4};
  events.sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.created_at).localeCompare(String(b.created_at))||(rank[a.kind]-rank[b.kind])||(a.id-b.id)||(a.order-b.order));
  let running=currencyValue(before?.balance||0);
  const ledger=events.map((event,index)=>{if(index>0) running=currencyValue(running+Number(event.supply_value||0)-Number(event.collection_value||0)); return {...event,balance:running};});
  const totalInvoices = invoices.results.reduce((sum, item) => sum + Number(item.total || 0), 0);
  const totalCollections = collections.results.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const totalReturns = returns.results.reduce((sum, item) => sum + Number(item.total || 0), 0);
  const totalDiscounts=discounts.results.reduce((sum,item)=>sum+Number(item.amount||0),0);
  return {
    customer,
    period_start: ACCOUNTING_START_DATE,date_from:dateFrom,date_to:dateTo,generated_date:new Date().toISOString().slice(0,10),ledger,
    invoices: invoices.results,
    collections: collections.results,
    returns: returns.results,
    discounts:discounts.results,
    totals: {
      opening_balance: Number(customer.opening_balance || 0),
      invoices: totalInvoices,
      collections: totalCollections,
      returns: totalReturns,
      discounts:totalDiscounts,
      net_supplies:currencyValue(totalInvoices-totalReturns-totalDiscounts),
      remaining: running,
    },
    balance_words: arabicCurrencyWords(running),
  };
}

async function receivablesData(env, user, url) {
  const role = effectiveRole(user);
  if (!["admin", "viewer", "collector", "invoice_issuer"].includes(role)) throw new HttpError("ليس لديك صلاحية لعرض المديونيات", 403);
  const result = await env.DB.prepare(
    `SELECT customers.id,customers.name,customers.responsible,
            COALESCE(opening.opening_balance,0) AS opening_balance,
            COALESCE(inv.total,0) AS invoices,
            COALESCE(col.total,0) AS collections,
            COALESCE(ret.total,0) AS returns,
            COALESCE(dis.total,0) AS discounts,
            COALESCE(opening.opening_balance,0)+COALESCE(inv.total,0)-COALESCE(col.total,0)-COALESCE(ret.total,0)-COALESCE(dis.total,0) AS balance,
            inv.last_date AS last_invoice_date,col.last_date AS last_collection_date
     FROM customers
     LEFT JOIN customer_opening_balances opening ON opening.customer_id=customers.id AND opening.effective_date=? AND opening.is_set=1
     LEFT JOIN (SELECT customer_id,SUM(total) AS total,MAX(invoice_date) AS last_date FROM invoices WHERE invoice_date>=? GROUP BY customer_id) inv ON inv.customer_id=customers.id
     LEFT JOIN (SELECT customer_id,SUM(amount) AS total,MAX(entry_date) AS last_date FROM collections WHERE entry_date>=? GROUP BY customer_id) col ON col.customer_id=customers.id
     LEFT JOIN (SELECT customer_id,SUM(total) AS total FROM sales_returns WHERE return_date>=? GROUP BY customer_id) ret ON ret.customer_id=customers.id
     LEFT JOIN (SELECT customer_id,SUM(amount) AS total FROM customer_discounts WHERE discount_date>=? GROUP BY customer_id) dis ON dis.customer_id=customers.id
     WHERE customers.active=1 AND COALESCE(customers.is_transient,0)=0`
  ).bind(ACCOUNTING_START_DATE,ACCOUNTING_START_DATE,ACCOUNTING_START_DATE,ACCOUNTING_START_DATE,ACCOUNTING_START_DATE).all();
  const today = new Date().toISOString().slice(0,10);
  const q = normalizedCustomerKey(url.searchParams.get("q") || "");
  const requestedResponsible = String(url.searchParams.get("responsible") || "").trim();
  const responsible = role === "collector" ? String(user.display_name || "").trim() : requestedResponsible;
  const status = String(url.searchParams.get("status") || "debt");
  const minDebt = Math.max(0, Number(url.searchParams.get("min_debt") || 0) || 0);
  const inactiveDays = Math.max(0, Number(url.searchParams.get("inactive_days") || 0) || 0);
  const sort = url.searchParams.get("sort") === "asc" ? "asc" : "desc";
  const baseRows = result.results.map((row) => {
    const balance = currencyValue(row.balance);
    const days = row.last_collection_date ? Math.max(0, Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${row.last_collection_date}T00:00:00Z`)) / 86400000)) : null;
    return { ...row, opening_balance: currencyValue(row.opening_balance), invoices: currencyValue(row.invoices), collections: currencyValue(row.collections), returns: currencyValue(row.returns), discounts:currencyValue(row.discounts), balance, days_since_last_collection: days };
  }).filter((row) => {
    if (q && !normalizedCustomerKey(row.name).includes(q)) return false;
    if (responsible && row.responsible !== responsible) return false;
    if (minDebt > 0 && row.balance < minDebt) return false;
    if (inactiveDays > 0 && row.days_since_last_collection !== null && row.days_since_last_collection < inactiveDays) return false;
    return true;
  });
  const rows = baseRows.filter((row) => {
    if (status === "debt") return row.balance > 0.004;
    if (status === "zero") return Math.abs(row.balance) <= 0.004;
    if (status === "credit") return row.balance < -0.004;
    return true;
  }).sort((left,right) => sort === "asc" ? left.balance-right.balance : right.balance-left.balance);
  const debtRows = baseRows.filter((row) => row.balance > 0.004);
  const creditRows = baseRows.filter((row) => row.balance < -0.004);
  const visibleTotals = rows.reduce((totals,row) => ({
    opening_balance: totals.opening_balance + row.opening_balance,
    invoices: totals.invoices + row.invoices,
    collections: totals.collections + row.collections,
    returns: totals.returns + row.returns,
    discounts: totals.discounts + row.discounts,
    balance: totals.balance + row.balance,
  }), { opening_balance:0, invoices:0, collections:0, returns:0, discounts:0, balance:0 });
  return {
    items: rows,
    visible_totals: Object.fromEntries(Object.entries(visibleTotals).map(([key,value]) => [key,currencyValue(value)])),
    totals: {
      debt: currencyValue(debtRows.reduce((sum,row) => sum+row.balance,0)),
      debt_customers: debtRows.length,
      credit: currencyValue(Math.abs(creditRows.reduce((sum,row) => sum+row.balance,0))),
      zero_customers: baseRows.filter((row) => Math.abs(row.balance) <= 0.004).length,
      largest_debt: debtRows.length ? Math.max(...debtRows.map((row) => row.balance)) : 0,
    },
    period_start: ACCOUNTING_START_DATE,
    scope: role === "collector" ? responsible : "all",
  };
}

async function receivables(env, user, url) {
  return json(await receivablesData(env,user,url));
}

async function receivablesXlsx(env, user, url) {
  const data = await receivablesData(env,user,url);
  const rows = [];
  const addRow = (values,style="normal",mergeAcross=0) => rows.push({values,style,mergeAcross});
  addRow(["الشركة المصرية للأكواب والعبوات الورقية","","","","","","","","",""],"brand",4);
  addRow(["تقرير مديونيات العملاء"],"title",10);
  addRow(["تاريخ التقرير",new Date().toISOString().slice(0,10),"بداية الفترة",data.period_start,"إجمالي المديونيات",data.totals.debt,"عدد العملاء المدينين",data.totals.debt_customers,"إجمالي الأرصدة الدائنة",data.totals.credit],"meta");
  addRow(["#","العميل","المسؤول","رصيد أول المدة","الفواتير","التحصيلات","المرتجعات","الخصومات","صافي المديونية","آخر فاتورة","آخر تحصيل"],"header");
  data.items.forEach((row,index) => addRow([index+1,row.name,row.responsible || "",row.opening_balance,row.invoices,row.collections,row.returns,row.discounts,row.balance,row.last_invoice_date || "",row.last_collection_date || ""]));
  addRow(["","إجمالي النتائج المعروضة","",data.visible_totals.opening_balance,data.visible_totals.invoices,data.visible_totals.collections,data.visible_totals.returns,data.visible_totals.discounts,data.visible_totals.balance,"",""] ,"total");
  const prepared = normalizeSheetRows(rows);
  return xlsxDownload(reportXlsx("مديونيات العملاء",prepared.rows,prepared.merges,{brandLogo:await xlsxBrandLogo(env),logoColumn:7}),`customer-receivables-${new Date().toISOString().slice(0,10)}.xlsx`);
}

async function listSupplyOrders(env, url) {
  const customerId = Number(url.searchParams.get("customer_id") || 0) || null;
  let result;
  if (customerId) {
    const customer = await env.DB.prepare("SELECT id, name FROM customers WHERE id=? AND active=1").bind(customerId).first();
    if (!customer) throw new HttpError("العميل غير صحيح", 400);
    result = await env.DB.prepare(
      `SELECT supply_orders.*, users.display_name AS created_by_name
       FROM supply_orders
       LEFT JOIN users ON users.id = supply_orders.created_by
       WHERE supply_orders.customer_id=? OR supply_orders.customer_name=?
       ORDER BY COALESCE(order_date, '') DESC, supply_orders.id DESC`
    ).bind(customer.id, customer.name).all();
  } else {
    result = await env.DB.prepare(
      `SELECT supply_orders.*, users.display_name AS created_by_name
       FROM supply_orders
       LEFT JOIN users ON users.id = supply_orders.created_by
       ORDER BY COALESCE(order_date, '') DESC, supply_orders.id DESC
       LIMIT 300`
    ).all();
  }
  return json({ items: result.results });
}

async function supplyOrderXlsxResponse(env, id) {
  const item = await env.DB.prepare("SELECT * FROM supply_orders WHERE id = ?").bind(id).first();
  if (!item) throw new HttpError("Record not found", 404);
  const sheet = documentSheetRows("أمر توريد", [
    ["رقم الأمر", item.id],
    ["التاريخ", item.order_date || ""],
    ["المسؤول", item.responsible || "غير محدد"],
    ["العميل", item.customer_name || ""],
    ["التصميم", item.design_name || ""],
    ["المقاس", item.size_name || ""],
    ["الخامة", item.material_name || ""],
    ["الكمية", `${item.quantity_amount || 0} ${item.quantity_unit || ""}`],
    ["السعر بدون غطاء", item.price_without_cover || 0],
    ["السعر بالغطاء", item.price_with_cover || 0],
    ["سعر السريل للون واحد", Number(item.serial_color_price || 0) > 0 ? item.serial_color_price : "لا يوجد سريل"],
    ["تكلفة النقل", item.delivery_cost_party || ""],
    ["تاريخ التوريد", item.supply_date || ""],
    ["ملاحظة", item.note || ""],
  ]);
  const file = reportXlsx(`أمر توريد ${id}`, sheet.rows, sheet.merges);
  return xlsxDownload(file, `supply-order-${id}.xlsx`);
}

function supplyOrderData(payload) {
  return {
    order_date: parseDateValue(payload.order_date) || new Date().toISOString().slice(0, 10),
    responsible: String(payload.responsible || "").trim(),
    customer_id: Number(payload.customer_id || 0) || null,
    new_customer_name: normalizeCustomerName(payload.new_customer_name || ""),
    design_id: Number(payload.design_id || 0) || null,
    new_design_name: normalizeCustomerName(payload.new_design_name || ""),
    size_id: Number(payload.size_id || 0) || null,
    new_size_name: normalizeCustomerName(payload.new_size_name || ""),
    material_id: Number(payload.material_id || 0) || null,
    new_material_name: normalizeCustomerName(payload.new_material_name || ""),
    quantity_unit: ["كيلو", "كرتونه"].includes(payload.quantity_unit) ? payload.quantity_unit : "كيلو",
    quantity_amount: Number(payload.quantity_amount || 0),
    price_without_cover: Number(payload.price_without_cover || 0),
    price_with_cover: Number(payload.price_with_cover || 0),
    serial_color_price: Number(payload.serial_color_price || 0),
    delivery_cost_party: ["المصنع", "العميل"].includes(payload.delivery_cost_party) ? payload.delivery_cost_party : "المصنع",
    supply_date: parseDateValue(payload.supply_date) || null,
    print_approval_status: String(payload.print_approval_status || "").trim() || null,
    cylinder_colors_count: String(payload.cylinder_colors_count || "").trim() || null,
    delivery_duration: String(payload.delivery_duration || "").trim() || null,
    payment_method: String(payload.payment_method || "").trim() || null,
    delivery_place: String(payload.delivery_place || "").trim() || null,
    note: String(payload.note || "").trim() || null,
  };
}

async function createSupplyOrder(request, env, user) {
  assertCanWrite(user, { allowCollector: true });
  const data = await prepareSupplyOrder(env, request, user, await readJson(request));
  const now = nowIso();
  const result = await env.DB.prepare(
    `INSERT INTO supply_orders(order_date, responsible, customer_id, customer_name, design_id, design_name, size_id, size_name, material_id, material_name, quantity_unit, quantity_amount, price_without_cover, price_with_cover, serial_color_price, delivery_cost_party, supply_date, print_approval_status, cylinder_colors_count, delivery_duration, payment_method, delivery_place, note, created_by, created_at, updated_at)
     VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    data.order_date,
    data.responsible,
    data.customer_id,
    data.customer_name,
    data.design_id,
    data.design_name,
    data.size_id,
    data.size_name,
    data.material_id,
    data.material_name,
    data.quantity_unit,
    data.quantity_amount,
    data.price_without_cover,
    data.price_with_cover,
    data.serial_color_price,
    data.delivery_cost_party,
    data.supply_date,
    data.print_approval_status,
    data.cylinder_colors_count,
    data.delivery_duration,
    data.payment_method,
    data.delivery_place,
    data.note,
    user.id,
    now,
    now
  ).run();
  await insertAudit(env, request, user, "INSERT", "supply_orders", result.meta.last_row_id, null, data);
  return json({ id: result.meta.last_row_id });
}

async function prepareSupplyOrder(env, request, user, payload) {
  const data = supplyOrderData(payload);
  const customer = await resolveSupplyCustomer(env, request, user, data);
  const design = await resolveLookup(env, request, user, "designs", data.design_id, data.new_design_name, "اسم التصميم مطلوب");
  const size = await resolveLookup(env, request, user, "product_sizes", data.size_id, data.new_size_name, "المقاس المطلوب مطلوب");
  const material = await resolveLookup(env, request, user, "materials", data.material_id, data.new_material_name, "الخامة مطلوبة");
  if (!Number.isFinite(data.quantity_amount) || data.quantity_amount <= 0) throw new HttpError("الكمية المطلوبة يجب أن تكون أكبر من صفر", 400);
  if (!Number.isFinite(data.price_without_cover) || data.price_without_cover < 0) throw new HttpError("السعر بدون غطاء غير صحيح", 400);
  if (!Number.isFinite(data.price_with_cover) || data.price_with_cover < 0) throw new HttpError("السعر بالغطاء غير صحيح", 400);
  if (!Number.isFinite(data.serial_color_price) || data.serial_color_price < 0) throw new HttpError("سعر السريل للون واحد غير صحيح", 400);
  const responsible = await resolveCustomerResponsible(env, request, user, customer, data.responsible);
  return {
    ...data,
    responsible,
    customer_id: customer.id,
    customer_name: customer.name,
    design_id: design.id,
    design_name: design.name,
    size_id: size.id,
    size_name: size.name,
    material_id: material.id,
    material_name: material.name,
  };
}

async function updateSupplyOrder(request, env, user, id) {
  assertCanWrite(user, { allowCollector: true });
  const before = await env.DB.prepare("SELECT * FROM supply_orders WHERE id = ?").bind(id).first();
  if (!before) throw new HttpError("Record not found", 404);
  const data = await prepareSupplyOrder(env, request, user, await readJson(request));
  await env.DB.prepare(
    `UPDATE supply_orders
     SET order_date=?, responsible=?, customer_id=?, customer_name=?, design_id=?, design_name=?, size_id=?, size_name=?, material_id=?, material_name=?, quantity_unit=?, quantity_amount=?, price_without_cover=?, price_with_cover=?, serial_color_price=?, delivery_cost_party=?, supply_date=?, print_approval_status=?, cylinder_colors_count=?, delivery_duration=?, payment_method=?, delivery_place=?, note=?, updated_at=?
     WHERE id=?`
  ).bind(
    data.order_date,
    data.responsible,
    data.customer_id,
    data.customer_name,
    data.design_id,
    data.design_name,
    data.size_id,
    data.size_name,
    data.material_id,
    data.material_name,
    data.quantity_unit,
    data.quantity_amount,
    data.price_without_cover,
    data.price_with_cover,
    data.serial_color_price,
    data.delivery_cost_party,
    data.supply_date,
    data.print_approval_status,
    data.cylinder_colors_count,
    data.delivery_duration,
    data.payment_method,
    data.delivery_place,
    data.note,
    nowIso(),
    id
  ).run();
  await insertAudit(env, request, user, "UPDATE", "supply_orders", id, before, data);
  return json({ ok: true });
}

async function resolveSupplyCustomer(env, request, user, data) {
  if (data.customer_id) {
    const customer = await env.DB.prepare("SELECT id, name, responsible FROM customers WHERE id = ? AND active = 1").bind(data.customer_id).first();
    if (!customer) throw new HttpError("العميل غير صحيح", 400);
    return customer;
  }
  const name = data.new_customer_name;
  if (!name) throw new HttpError("اسم العميل مطلوب", 400);
  const normalized = normalizedCustomerKey(name);
  const existing = await env.DB.prepare("SELECT id, name, responsible FROM customers WHERE normalized_name = ?").bind(normalized).first();
  if (existing) throw new HttpError("العميل موجود بالفعل، اختره من القائمة", 400);
  const now = nowIso();
  const result = await env.DB.prepare(
    `INSERT INTO customers(name, normalized_name, active, created_at, updated_at)
     VALUES(?, ?, 1, ?, ?)`
  ).bind(name, normalized, now, now).run();
  await insertAudit(env, request, user, "INSERT", "customers", result.meta.last_row_id, null, { name, normalized_name: normalized, source: "supply_order" });
  return { id: result.meta.last_row_id, name, responsible: null };
}

async function resolveCustomerResponsible(env, request, user, customer, requestedValue) {
  const fixed = String(customer.responsible || "").trim();
  if (RESPONSIBLES.includes(fixed)) return fixed;
  const requested = selectedResponsible(requestedValue);
  const before = { id: customer.id, name: customer.name, responsible: null };
  const result = await env.DB.prepare(
    "UPDATE customers SET responsible=?,updated_at=? WHERE id=? AND (responsible IS NULL OR TRIM(responsible)='')"
  ).bind(requested, nowIso(), customer.id).run();
  const current = await env.DB.prepare("SELECT responsible FROM customers WHERE id=?").bind(customer.id).first();
  if (!RESPONSIBLES.includes(current?.responsible)) throw new HttpError("تعذر تثبيت مسؤول العميل؛ أعد المحاولة", 409);
  if (result.meta.changes) {
    await insertAudit(env, request, user, "ASSIGN_RESPONSIBLE", "customers", customer.id, before, { ...before, responsible: current.responsible });
  }
  return current.responsible;
}

async function resolveLookup(env, request, user, tableName, id, newName, errorMessage) {
  if (id) {
    const item = await env.DB.prepare(`SELECT id, name FROM ${tableName} WHERE id = ? AND active = 1`).bind(id).first();
    if (!item) throw new HttpError(errorMessage, 400);
    return item;
  }
  const name = normalizeCustomerName(newName || "");
  if (!name) throw new HttpError(errorMessage, 400);
  const normalized = normalizedCustomerKey(name);
  const existing = await env.DB.prepare(`SELECT id, name FROM ${tableName} WHERE normalized_name = ?`).bind(normalized).first();
  if (existing) return existing;
  const now = nowIso();
  const result = await env.DB.prepare(
    `INSERT INTO ${tableName}(name, normalized_name, active, created_at, updated_at)
     VALUES(?, ?, 1, ?, ?)`
  ).bind(name, normalized, now, now).run();
  await insertAudit(env, request, user, "INSERT", tableName, result.meta.last_row_id, null, { name, normalized_name: normalized, source: "supply_order" });
  return { id: result.meta.last_row_id, name };
}

async function listDeliveryNotes(env, user) {
  const result = await env.DB.prepare(
    `SELECT delivery_notes.*, users.display_name AS created_by_name,
            COUNT(delivery_note_items.id) AS item_count,
            COALESCE(SUM(delivery_note_items.quantity_amount), 0) AS total_quantity
     FROM delivery_notes
     LEFT JOIN delivery_note_items ON delivery_note_items.delivery_note_id = delivery_notes.id
     LEFT JOIN users ON users.id = delivery_notes.created_by
     GROUP BY delivery_notes.id
     ORDER BY COALESCE(delivery_date, '') DESC, delivery_notes.id DESC
     LIMIT 300`
  ).all();
  const items = await env.DB.prepare(
    `SELECT delivery_note_items.*
     FROM delivery_note_items
     JOIN delivery_notes ON delivery_notes.id = delivery_note_items.delivery_note_id
     ORDER BY delivery_note_items.delivery_note_id DESC, delivery_note_items.line_no`
  ).all();
  const events = await env.DB.prepare(
    `SELECT cover_delivery_events.*, users.display_name AS created_by_name
     FROM cover_delivery_events
     LEFT JOIN users ON users.id = cover_delivery_events.created_by
     ORDER BY cover_delivery_events.delivery_date, cover_delivery_events.id`
  ).all();
  const byNote = new Map();
  const canSeeGeneralPrice = ["admin", "invoice_issuer"].includes(effectiveRole(user));
  items.results.forEach((item) => {
    const visibleItem = canSeeGeneralPrice ? item : { ...item, general_price_type: null, general_unit_price: null };
    if (!byNote.has(item.delivery_note_id)) byNote.set(item.delivery_note_id, []);
    byNote.get(item.delivery_note_id).push(visibleItem);
  });
  const eventsByNote = new Map();
  events.results.forEach((event) => {
    if (!eventsByNote.has(event.delivery_note_id)) eventsByNote.set(event.delivery_note_id, []);
    eventsByNote.get(event.delivery_note_id).push(event);
  });
  return json({ items: result.results.map((note) => ({ ...note, items: byNote.get(note.id) || [], cover_deliveries: eventsByNote.get(note.id) || [] })) });
}

async function deliveryNoteXlsxResponse(env, id) {
  const note = await deliveryNoteWithItems(env, id);
  if (!note) throw new HttpError("Record not found", 404);
  const rows = [];
  const addRow = (values, style = "normal", mergeAcross = 0) => rows.push({ values, style, mergeAcross });
  addRow(["الشركة المصرية للأكواب والعبوات الورقية", "", "", "", "", ""], "brand", 3);
  addRow([note.transaction_type === "gift" ? "إذن تسليم - هدية / بضاعة مجانية" : "إذن تسليم"], "title", 5);
  addRow(["رقم الإذن", note.id, "التاريخ", note.delivery_date || "", "العميل", note.customer_name || ""], "meta");
  addRow(["المسؤول", note.responsible || "", "ملاحظة عامة", note.note || "", "", ""], "meta");
  addRow(["", "", "", "", "", ""], "normal");
  addRow(["#", "الصنف", "التصميم", "المقاس", "المسلم / المستحق / المتبقي", "ملاحظة"], "header");
  note.items.forEach((item) => {
    const tracked = item.product_type === "غطيان" && item.required_quantity_amount != null;
    const quantity = tracked
      ? `${item.quantity_amount || 0} / ${item.required_quantity_amount} / ${Math.max(0, Number(item.required_quantity_amount) - Number(item.quantity_amount || 0))} ${item.quantity_unit || ""}`
      : `${item.quantity_amount || 0} ${item.quantity_unit || ""}`;
    addRow([item.line_no, item.product_type, item.design_name || "", item.size_name || "", quantity, item.note || ""]);
  });
  const prepared = normalizeSheetRows(rows);
  const file = reportXlsx(`إذن تسليم ${id}`, prepared.rows, prepared.merges, {
    brandLogo: await xlsxBrandLogo(env),
    logoColumn: 4,
  });
  return xlsxDownload(file, `delivery-note-${id}.xlsx`);
}

function selectedResponsible(requestedValue) {
  const requested = String(requestedValue || "").trim();
  if (!RESPONSIBLES.includes(requested)) throw new HttpError("المسؤول مطلوب ويجب اختياره من القائمة", 400);
  return requested;
}

function deliveryNoteData(payload) {
  return {
    delivery_date: parseDateValue(payload.delivery_date) || new Date().toISOString().slice(0, 10),
    customer_id: Number(payload.customer_id || 0) || null,
    responsible: String(payload.responsible || "").trim(),
    note: String(payload.note || "").trim() || null,
    items: Array.isArray(payload.items) ? payload.items : [],
  };
}

function deliveryItemData(payload, index) {
  const productType = ["كوبايات - علب", "غطيان", "ورق", "طباعة"].includes(payload.product_type) ? payload.product_type : "";
  return {
    source_item_id: Number(payload.source_item_id || 0) || null,
    line_no: index + 1,
    product_type: productType,
    design_id: Number(payload.design_id || 0) || null,
    size_id: Number(payload.size_id || 0) || null,
    quantity_unit: ["ورق", "طباعة"].includes(productType) ? "كيلو" : ["كيلو", "كرتونه"].includes(payload.quantity_unit) ? payload.quantity_unit : "كيلو",
    quantity_amount: Number(payload.quantity_amount || 0),
    required_quantity_amount: payload.required_quantity_amount === "" || payload.required_quantity_amount == null ? null : Number(payload.required_quantity_amount),
    is_general: truthy(payload.is_general) ? 1 : 0,
    general_price_type: String(payload.general_price_type || "").trim() || null,
    general_unit_price: payload.general_unit_price === "" || payload.general_unit_price == null ? null : Number(payload.general_unit_price),
    note: String(payload.note || "").trim() || null,
  };
}

async function createDeliveryNote(request, env, user) {
  assertCanWrite(user, { allowCollector: true });
  const data = await prepareDeliveryNote(env, request, user, await readJson(request));
  assertAccountingDate(data.delivery_date, "تاريخ إذن التسليم");
  const now = nowIso();
  const result = await env.DB.prepare(
    `INSERT INTO delivery_notes(delivery_date, customer_id, customer_name, responsible, note, fulfillment_status, created_by, created_at, updated_at)
     VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(data.delivery_date, data.customer_id, data.customer_name, data.responsible, data.note, data.fulfillment_status, user.id, now, now).run();
  const deliveryNoteId = result.meta.last_row_id;

  await insertDeliveryNoteItems(env, deliveryNoteId, data.items, { user, deliveryDate: data.delivery_date });
  await insertAudit(env, request, user, "INSERT", "delivery_notes", deliveryNoteId, null, data);
  return json({ id: deliveryNoteId, item_count: data.items.length });
}

async function prepareDeliveryNote(env, request, user, payload, options = { trackCovers: true }) {
  const data = deliveryNoteData(payload);
  if (!data.customer_id) throw new HttpError("العميل مطلوب", 400);
  if (!data.items.length) throw new HttpError("يجب إضافة صنف واحد على الأقل في إذن التسليم", 400);
  const customer = await env.DB.prepare("SELECT id, name, responsible FROM customers WHERE id = ? AND active = 1").bind(data.customer_id).first();
  if (!customer) throw new HttpError("العميل غير صحيح", 400);

  const items = [];
  for (let index = 0; index < data.items.length; index += 1) {
    const item = deliveryItemData(data.items[index], index);
    if (!item.product_type) throw new HttpError(`نوع الصنف مطلوب في السطر ${item.line_no}`, 400);
    if (item.product_type === "غطيان" && item.is_general) throw new HttpError(`جينيرال متاح للكوبايات والعلب فقط في السطر ${item.line_no}`, 400);
    if (["ورق", "طباعة"].includes(item.product_type) && item.is_general) throw new HttpError(`جينيرال غير متاح للصنف ${item.product_type} في السطر ${item.line_no}`, 400);
    if (item.product_type !== "غطيان" && !item.is_general && !item.design_id) throw new HttpError(`التصميم مطلوب في السطر ${item.line_no}`, 400);
    if (item.is_general) {
      if (!["with_cover", "without_cover"].includes(item.general_price_type)) throw new HttpError(`نوع سعر جينيرال مطلوب في السطر ${item.line_no}`, 400);
      if (!Number.isFinite(item.general_unit_price) || item.general_unit_price <= 0) throw new HttpError(`سعر جينيرال مطلوب ويجب أن يكون أكبر من صفر في السطر ${item.line_no}`, 400);
      item.design_id = null;
    } else {
      item.general_price_type = null;
      item.general_unit_price = null;
    }
    if (!item.size_id) throw new HttpError(`المقاس مطلوب في السطر ${item.line_no}`, 400);
    if (!Number.isFinite(item.quantity_amount) || item.quantity_amount < 0 || (item.product_type !== "غطيان" && item.quantity_amount <= 0)) throw new HttpError(`العدد غير صحيح في السطر ${item.line_no}`, 400);
    if (item.product_type === "غطيان" && options.trackCovers) {
      if (!Number.isFinite(item.required_quantity_amount) || item.required_quantity_amount <= 0) throw new HttpError(`إجمالي الغطاء المستحق مطلوب في السطر ${item.line_no}`, 400);
      if (item.quantity_amount > item.required_quantity_amount) throw new HttpError(`الغطاء المسلم أكبر من المستحق في السطر ${item.line_no}`, 400);
    } else if (item.product_type !== "غطيان") {
      item.required_quantity_amount = null;
    } else {
      item.required_quantity_amount = null;
    }
    const design = item.product_type === "غطيان"
      ? { id: null, name: "" }
      : item.is_general
        ? { id: null, name: "جينيرال" }
      : await env.DB.prepare("SELECT id, name FROM designs WHERE id = ? AND active = 1").bind(item.design_id).first();
    if (item.product_type !== "غطيان" && !item.is_general && !design) throw new HttpError(`التصميم غير صحيح في السطر ${item.line_no}`, 400);
    const size = await env.DB.prepare("SELECT id, name FROM product_sizes WHERE id = ? AND active = 1").bind(item.size_id).first();
    if (!size) throw new HttpError(`المقاس غير صحيح في السطر ${item.line_no}`, 400);
    items.push({ ...item, design_id: design.id, design_name: design.name, size_name: size.name });
  }
  const responsible = await resolveCustomerResponsible(env, request, user, customer, data.responsible);
  return {
    ...data,
    responsible,
    fulfillment_status: options.trackCovers && items.some((item) => item.product_type === "غطيان" && item.quantity_amount < item.required_quantity_amount) ? "incomplete" : "completed",
    customer_id: customer.id,
    customer_name: customer.name,
    items,
  };
}

async function insertDeliveryNoteItems(env, deliveryNoteId, items, options = {}) {
  for (const item of items) {
    const result = await env.DB.prepare(
      `INSERT INTO delivery_note_items(delivery_note_id, line_no, product_type, design_id, design_name, size_id, size_name, quantity_unit, quantity_amount, required_quantity_amount, note, supply_order_id, is_general, general_price_type, general_unit_price)
       VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      deliveryNoteId,
      item.line_no,
      item.product_type,
      item.design_id,
      item.design_name,
      item.size_id,
      item.size_name,
      item.quantity_unit,
      item.quantity_amount,
      item.required_quantity_amount,
      item.note,
      null,
      item.is_general,
      item.general_price_type,
      item.general_unit_price
    ).run();
    if (options.user && item.product_type === "غطيان" && item.quantity_amount > 0) {
      await env.DB.prepare(
        `INSERT INTO cover_delivery_events(delivery_note_id,delivery_note_item_id,delivery_date,quantity_amount,note,created_by,created_at)
         VALUES(?,?,?,?,?,?,?)`
      ).bind(deliveryNoteId, result.meta.last_row_id, options.deliveryDate, item.quantity_amount, item.note, options.user.id, nowIso()).run();
    }
  }
}

async function addCoverDelivery(request, env, user, deliveryNoteId) {
  if (!["admin", "collector"].includes(effectiveRole(user))) throw new HttpError("ليس لديك صلاحية لتسجيل تسليم الغطاء", 403);
  const payload = await readJson(request);
  const itemId = Number(payload.delivery_note_item_id || 0);
  const quantity = Number(payload.quantity_amount || 0);
  const deliveryDate = parseDateValue(payload.delivery_date) || new Date().toISOString().slice(0, 10);
  const note = String(payload.note || "").trim() || null;
  assertAccountingDate(deliveryDate, "تاريخ تسليم الغطاء");
  if (!itemId || !Number.isFinite(quantity) || quantity <= 0) throw new HttpError("كمية تسليم الغطاء غير صحيحة", 400);
  const item = await env.DB.prepare(
    `SELECT delivery_note_items.*, delivery_notes.fulfillment_status
     FROM delivery_note_items JOIN delivery_notes ON delivery_notes.id=delivery_note_items.delivery_note_id
     WHERE delivery_note_items.id=? AND delivery_note_items.delivery_note_id=? AND delivery_note_items.product_type='غطيان'`
  ).bind(itemId, deliveryNoteId).first();
  if (!item || !Number.isFinite(Number(item.required_quantity_amount))) throw new HttpError("بند الغطاء غير صالح للمتابعة", 400);
  const remaining = Number(item.required_quantity_amount) - Number(item.quantity_amount || 0);
  if (remaining <= 0) throw new HttpError("تم تسليم كامل كمية الغطاء", 400);
  if (quantity > remaining) throw new HttpError(`الكمية أكبر من المتبقي (${remaining})`, 400);
  const now = nowIso();
  const result = await env.DB.prepare(
    `UPDATE delivery_note_items SET quantity_amount=quantity_amount+? WHERE id=? AND quantity_amount+?<=required_quantity_amount`
  ).bind(quantity, itemId, quantity).run();
  if (!result.meta.changes) throw new HttpError("تعذر تسجيل الكمية؛ أعد تحميل الصفحة", 409);
  await env.DB.prepare(
    `INSERT INTO cover_delivery_events(delivery_note_id,delivery_note_item_id,delivery_date,quantity_amount,note,created_by,created_at)
     VALUES(?,?,?,?,?,?,?)`
  ).bind(deliveryNoteId, itemId, deliveryDate, quantity, note, user.id, now).run();
  const pending = await env.DB.prepare(
    `SELECT COUNT(*) AS count FROM delivery_note_items
     WHERE delivery_note_id=? AND product_type='غطيان' AND required_quantity_amount IS NOT NULL AND quantity_amount<required_quantity_amount`
  ).bind(deliveryNoteId).first();
  const status = Number(pending.count) > 0 ? "incomplete" : "completed";
  await env.DB.prepare("UPDATE delivery_notes SET fulfillment_status=?,updated_at=? WHERE id=?").bind(status, now, deliveryNoteId).run();
  await insertAudit(env, request, user, "ADD_COVER_DELIVERY", "delivery_notes", deliveryNoteId, null, { delivery_note_item_id: itemId, delivery_date: deliveryDate, quantity_amount: quantity, remaining: remaining - quantity, fulfillment_status: status });
  return json({ ok: true, remaining: remaining - quantity, fulfillment_status: status });
}

async function updateCoverRequirements(request, env, user, deliveryNoteId) {
  assertCanWrite(user);
  const note = await deliveryNoteWithItems(env, deliveryNoteId);
  if (!note) throw new HttpError("Record not found", 404);
  assertRecordNotArchived(note, "delivery_date");
  const trackedItems = note.items.filter((item) => item.product_type === "غطيان" && item.required_quantity_amount != null);
  if (!trackedItems.length) throw new HttpError("هذا الإذن لا يحتوي على غطيان قابلة للمتابعة", 400);

  const payload = await readJson(request);
  const requestedItems = Array.isArray(payload.items) ? payload.items : [];
  const requestedById = new Map();
  for (const requested of requestedItems) {
    const itemId = Number(requested.delivery_note_item_id || 0);
    const requiredQuantity = Number(requested.required_quantity_amount);
    if (!itemId || requestedById.has(itemId)) throw new HttpError("بيانات بنود الغطيان غير صحيحة", 400);
    requestedById.set(itemId, requiredQuantity);
  }
  if (requestedById.size !== trackedItems.length) throw new HttpError("يجب إرسال إجمالي المستحق لكل بنود الغطيان", 400);

  const statements = [];
  const changes = [];
  for (const item of trackedItems) {
    if (!requestedById.has(Number(item.id))) throw new HttpError("أحد بنود الغطيان غير موجود", 400);
    const requiredQuantity = requestedById.get(Number(item.id));
    const deliveredQuantity = Number(item.quantity_amount || 0);
    if (!Number.isFinite(requiredQuantity) || requiredQuantity <= 0) throw new HttpError(`إجمالي المستحق غير صحيح في البند ${item.line_no}`, 400);
    if (requiredQuantity < deliveredQuantity) throw new HttpError(`لا يمكن جعل المستحق أقل من المسلم (${deliveredQuantity}) في البند ${item.line_no}`, 400);
    statements.push(env.DB.prepare("UPDATE delivery_note_items SET required_quantity_amount=? WHERE id=? AND delivery_note_id=?").bind(requiredQuantity, item.id, deliveryNoteId));
    changes.push({ delivery_note_item_id: item.id, before: Number(item.required_quantity_amount), after: requiredQuantity, delivered: deliveredQuantity });
  }
  const status = trackedItems.some((item) => Number(item.quantity_amount || 0) < requestedById.get(Number(item.id))) ? "incomplete" : "completed";
  const now = nowIso();
  statements.push(env.DB.prepare("UPDATE delivery_notes SET fulfillment_status=?,updated_at=? WHERE id=?").bind(status, now, deliveryNoteId));
  await env.DB.batch(statements);
  await insertAudit(env, request, user, "UPDATE_COVER_REQUIREMENTS", "delivery_notes", deliveryNoteId, { fulfillment_status: note.fulfillment_status, items: trackedItems }, { fulfillment_status: status, changes });
  return json({ ok: true, fulfillment_status: status });
}

async function deliveryNoteWithItems(env, id) {
  const note = await env.DB.prepare("SELECT * FROM delivery_notes WHERE id = ?").bind(id).first();
  if (!note) return null;
  const items = await env.DB.prepare("SELECT * FROM delivery_note_items WHERE delivery_note_id = ? ORDER BY line_no").bind(id).all();
  return { ...note, items: items.results };
}

async function updateDeliveryNote(request, env, user, id) {
  assertCanWrite(user);
  const before = await deliveryNoteWithItems(env, id);
  if (!before) throw new HttpError("Record not found", 404);
  if (before.transaction_type === "direct_cash") throw new HttpError("يتم تعديل البيع النقدي المباشر من سجل التحصيلات", 409);
  assertRecordNotArchived(before, "delivery_date");
  const payload = await readJson(request);
  const trackedBefore = before.items.filter((item) => item.product_type === "غطيان" && item.required_quantity_amount != null);
  if (trackedBefore.length) {
    const requestedBySource = new Map((Array.isArray(payload.items) ? payload.items : []).map((item) => [String(item.source_item_id || ""), item]));
    for (const tracked of trackedBefore) {
      const requested = requestedBySource.get(String(tracked.id));
      if (!requested) throw new HttpError("لا يمكن حذف بند غطاء مرتبط بسجل تسليم", 409);
      const changedTracking = requested.product_type !== tracked.product_type
        || Number(requested.size_id || 0) !== Number(tracked.size_id || 0)
        || String(requested.quantity_unit || "") !== String(tracked.quantity_unit || "")
        || Number(requested.quantity_amount || 0) !== Number(tracked.quantity_amount || 0)
        || Number(requested.required_quantity_amount || 0) !== Number(tracked.required_quantity_amount || 0);
      if (changedTracking) throw new HttpError("الكمية المسلمة وإجمالي المستحق وبيانات بند الغطاء تُعدل من أدوات تتبع الغطيان فقط", 409);
    }
  }
  const activateCoverTracking = Array.isArray(payload.items) && payload.items.some((item) =>
    item.product_type === "غطيان" && item.required_quantity_amount !== "" && item.required_quantity_amount != null
  );
  const data = await prepareDeliveryNote(env, request, user, payload, { trackCovers: activateCoverTracking });
  assertAccountingDate(data.delivery_date, "تاريخ إذن التسليم");
  const linkedInvoiceRow = await env.DB.prepare("SELECT id FROM invoices WHERE delivery_note_id = ?").bind(id).first();
  const linkedInvoice = linkedInvoiceRow ? await invoiceWithItems(env, linkedInvoiceRow.id) : null;
  if (linkedInvoice) assertRecordNotArchived(linkedInvoice, "invoice_date");

  const statements = [env.DB.prepare(
    `UPDATE delivery_notes
     SET delivery_date=?, customer_id=?, customer_name=?, responsible=?, note=?, fulfillment_status=?, updated_at=?
     WHERE id=?`
  ).bind(data.delivery_date, data.customer_id, data.customer_name, data.responsible, data.note, data.fulfillment_status, nowIso(), id)];

  if (linkedInvoice) statements.push(env.DB.prepare("DELETE FROM invoice_items WHERE invoice_id = ?").bind(linkedInvoice.id));
  if (trackedBefore.length) statements.push(env.DB.prepare("DELETE FROM delivery_note_items WHERE delivery_note_id = ? AND required_quantity_amount IS NULL").bind(id));
  else statements.push(env.DB.prepare("DELETE FROM delivery_note_items WHERE delivery_note_id = ?").bind(id));
  const trackedIds = new Set(trackedBefore.map((item) => String(item.id)));
  for (const item of data.items) {
    if (item.source_item_id && trackedIds.has(String(item.source_item_id))) {
      statements.push(env.DB.prepare(
        `UPDATE delivery_note_items SET line_no=?,note=? WHERE id=? AND delivery_note_id=?`
      ).bind(item.line_no, item.note, item.source_item_id, id));
      continue;
    }
    statements.push(env.DB.prepare(
      `INSERT INTO delivery_note_items(delivery_note_id,line_no,product_type,design_id,design_name,size_id,size_name,quantity_unit,quantity_amount,required_quantity_amount,note,supply_order_id,is_general,general_price_type,general_unit_price)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(id, item.line_no, item.product_type, item.design_id, item.design_name, item.size_id, item.size_name, item.quantity_unit, item.quantity_amount, item.required_quantity_amount, item.note, null, item.is_general, item.general_price_type, item.general_unit_price));
  }

  let requiresInvoiceReview = false;
  let syncedInvoice = null;
  if (linkedInvoice) {
    const gift = linkedInvoice.transaction_type === "gift";
    const oldNoteItems = new Map(before.items.map((item) => [String(item.id), item]));
    const oldInvoiceItems = new Map(linkedInvoice.items.map((item) => [String(item.delivery_note_item_id), item]));
    const supplyOrders = new Map();
    if (!gift) {
      for (const item of data.items) {
        const oldInvoiceItem = item.source_item_id ? oldInvoiceItems.get(String(item.source_item_id)) : null;
        const supplyOrderId = Number(oldInvoiceItem?.supply_order_id || 0);
        if (!supplyOrderId || supplyOrders.has(String(supplyOrderId))) continue;
        const order = await env.DB.prepare("SELECT * FROM supply_orders WHERE id = ?").bind(supplyOrderId).first();
        if (order) supplyOrders.set(String(supplyOrderId), order);
      }
    }
    const serialEligibleOrders = new Set();
    for (const order of supplyOrders.values()) {
      if (await shouldChargeSerialOnInvoice(env, order.id, linkedInvoice.id)) serialEligibleOrders.add(String(order.id));
    }
    const customerChanged = Number(before.customer_id) !== Number(data.customer_id);
    const serialOrders = new Set();
    const syncedItems = data.items.map((item) => {
      const oldNoteItem = item.source_item_id ? oldNoteItems.get(String(item.source_item_id)) : null;
      const oldInvoiceItem = item.source_item_id ? oldInvoiceItems.get(String(item.source_item_id)) : null;
      const identityChanged = customerChanged || !oldNoteItem || !oldInvoiceItem
        || oldNoteItem.product_type !== item.product_type
        || Boolean(oldNoteItem.is_general) !== Boolean(item.is_general)
        || Number(oldNoteItem.design_id || 0) !== Number(item.design_id || 0)
        || Number(oldNoteItem.size_id || 0) !== Number(item.size_id || 0);
      if (identityChanged && !item.is_general) requiresInvoiceReview = linkedInvoice.transaction_type !== "gift";
      const preservePrice = !item.is_general && !identityChanged && oldInvoiceItem;
      const unitPrice = gift ? 0 : item.is_general ? Number(item.general_unit_price) : preservePrice ? Number(oldInvoiceItem.unit_price || 0) : 0;
      const retainedSupplyOrderId = gift || item.is_general ? null : preservePrice ? Number(oldInvoiceItem.supply_order_id || 0) || null : null;
      const orderKey = String(retainedSupplyOrderId || "");
      const order = supplyOrders.get(orderKey);
      const serial = gift || !order || !serialEligibleOrders.has(orderKey) || serialOrders.has(orderKey)
        ? { price: 0, colors: 0, total: 0 }
        : invoiceSerial(order);
      if (order) serialOrders.add(orderKey);
      return {
        ...item,
        supply_order_id: retainedSupplyOrderId,
        price_type: gift ? "gift" : item.is_general ? item.general_price_type : preservePrice ? oldInvoiceItem.price_type : "pending",
        unit_price: unitPrice,
        line_total: Number(item.quantity_amount || 0) * unitPrice,
        serial_color_price: serial.price,
        serial_colors_count: serial.colors,
        serial_total: serial.total,
      };
    });
    const subtotal = syncedItems.reduce((sum, item) => sum + item.line_total, 0);
    const serialTotal = syncedItems.reduce((sum, item) => sum + item.serial_total, 0);
    const total = subtotal + serialTotal + Number(linkedInvoice.delivery_charge || 0);
    for (const item of syncedItems) {
      statements.push(env.DB.prepare(
        `INSERT INTO invoice_items(invoice_id,delivery_note_item_id,line_no,product_type,design_id,design_name,size_id,size_name,quantity_unit,quantity_amount,supply_order_id,price_type,unit_price,line_total,serial_color_price,serial_colors_count,serial_total)
         VALUES(?,(SELECT id FROM delivery_note_items WHERE delivery_note_id=? AND line_no=?),?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      ).bind(linkedInvoice.id, id, item.line_no, item.line_no, item.product_type, item.design_id, item.design_name, item.size_id, item.size_name, item.quantity_unit, item.quantity_amount, item.supply_order_id, item.price_type, item.unit_price, item.line_total, item.serial_color_price, item.serial_colors_count, item.serial_total));
    }
    statements.push(env.DB.prepare(
      `UPDATE invoices SET customer_id=?,customer_name=?,responsible=?,subtotal=?,serial_total=?,total=?,updated_at=? WHERE id=?`
    ).bind(data.customer_id, data.customer_name, data.responsible, subtotal, serialTotal, total, nowIso(), linkedInvoice.id));
    if (linkedInvoice.collection_id) {
      statements.push(env.DB.prepare(
        `UPDATE collections SET customer_id=?,client_name=?,amount=?,updated_at=? WHERE id=?`
      ).bind(data.customer_id, data.customer_name, total, nowIso(), linkedInvoice.collection_id));
    }
    syncedInvoice = { ...linkedInvoice, customer_id: data.customer_id, customer_name: data.customer_name, responsible: data.responsible, subtotal, serial_total: serialTotal, total, items: syncedItems };
  }

  await env.DB.batch(statements);
  await insertAudit(env, request, user, "UPDATE", "delivery_notes", id, before, data);
  if (linkedInvoice) {
    const serialChanges = await normalizeSerialCharges(env, [...linkedInvoice.items,...syncedInvoice.items].map((item) => item.supply_order_id));
    syncedInvoice = await invoiceWithItems(env, linkedInvoice.id);
    await insertAudit(env, request, user, "AUTO_SYNC", "invoices", linkedInvoice.id, linkedInvoice, syncedInvoice);
    for (const change of serialChanges.filter((item) => Number(item.id) !== Number(linkedInvoice.id))) {
      await insertAudit(env, request, user, "REASSIGN_SERIAL", "invoices", change.id, change.before, change.after);
    }
  }
  return json({ ok: true, invoice_id: linkedInvoice?.id || null, requires_invoice_review: requiresInvoiceReview, invoice_total: syncedInvoice?.total ?? null });
}

async function deleteDeliveryNote(env, user, id) {
  assertCanWrite(user);
  const before = await deliveryNoteWithItems(env, id);
  if (!before) throw new HttpError("Record not found", 404);
  if (before.transaction_type === "direct_cash") throw new HttpError("يتم حذف البيع النقدي المباشر من سجل التحصيلات", 409);
  assertRecordNotArchived(before, "delivery_date");
  await env.DB.batch([
    env.DB.prepare("DELETE FROM cover_delivery_events WHERE delivery_note_id = ?").bind(id),
    env.DB.prepare("DELETE FROM delivery_note_items WHERE delivery_note_id = ?").bind(id),
    env.DB.prepare("DELETE FROM delivery_notes WHERE id = ?").bind(id),
  ]);
  await insertAudit(env, null, user, "DELETE", "delivery_notes", id, before, null);
  return json({ ok: true });
}

async function listInvoices(env) {
  const result = await env.DB.prepare(
    `SELECT invoices.*, users.display_name AS created_by_name, COUNT(invoice_items.id) AS item_count,
            MAX(CASE WHEN invoice_items.price_type='pending' THEN 1 ELSE 0 END) AS requires_review
     FROM invoices
     LEFT JOIN invoice_items ON invoice_items.invoice_id = invoices.id
     LEFT JOIN users ON users.id = invoices.created_by
     WHERE invoices.invoice_date >= ?
     GROUP BY invoices.id
     ORDER BY COALESCE(invoice_date, '') DESC, invoices.id DESC
     LIMIT 300`
  ).bind(ACCOUNTING_START_DATE).all();
  const items = await env.DB.prepare(
    `SELECT invoice_items.*
     FROM invoice_items
     JOIN invoices ON invoices.id = invoice_items.invoice_id
     WHERE invoices.invoice_date >= ?
     ORDER BY invoice_items.invoice_id DESC, invoice_items.line_no`
  ).bind(ACCOUNTING_START_DATE).all();
  const byInvoice = new Map();
  items.results.forEach((item) => {
    if (!byInvoice.has(item.invoice_id)) byInvoice.set(item.invoice_id, []);
    byInvoice.get(item.invoice_id).push(item);
  });
  const invoices = result.results.map((invoice) => ({ ...invoice, items: byInvoice.get(invoice.id) || [] }));
  return json({ items: await addInvoiceBalances(env, invoices) });
}

function accountingEventCompare(left, right) {
  const dateOrder = String(left.date || "").localeCompare(String(right.date || ""));
  if (dateOrder) return dateOrder;
  const createdOrder = String(left.created_at || "").localeCompare(String(right.created_at || ""));
  if (createdOrder) return createdOrder;
  if (left.kind !== right.kind) {
    const rank = { invoice: 0, return: 1, collection: 2 };
    return (rank[left.kind] ?? 9) - (rank[right.kind] ?? 9);
  }
  return Number(left.id || 0) - Number(right.id || 0);
}

function currencyValue(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

function arabicIntegerWords(value) {
  const n=Math.floor(Math.abs(Number(value)||0));
  if(n===0) return "صفر";
  const ones=["","واحد","اثنان","ثلاثة","أربعة","خمسة","ستة","سبعة","ثمانية","تسعة","عشرة","أحد عشر","اثنا عشر","ثلاثة عشر","أربعة عشر","خمسة عشر","ستة عشر","سبعة عشر","ثمانية عشر","تسعة عشر"];
  const tens=["","","عشرون","ثلاثون","أربعون","خمسون","ستون","سبعون","ثمانون","تسعون"];
  const hundreds=["","مائة","مائتان","ثلاثمائة","أربعمائة","خمسمائة","ستمائة","سبعمائة","ثمانمائة","تسعمائة"];
  const under1000=(x)=>{const parts=[];const h=Math.floor(x/100);const r=x%100;if(h)parts.push(hundreds[h]);if(r){if(r<20)parts.push(ones[r]);else{const o=r%10;if(o)parts.push(ones[o]);parts.push(tens[Math.floor(r/10)]);}}return parts.join(" و");};
  const groups=[[1000000000,"مليار","ملياران","مليارات"],[1000000,"مليون","مليونان","ملايين"],[1000,"ألف","ألفان","آلاف"]];
  let remaining=n;const parts=[];
  for(const [size,singular,dual,plural] of groups){const count=Math.floor(remaining/size);if(!count)continue;remaining%=size;if(count===1)parts.push(singular);else if(count===2)parts.push(dual);else if(count>=3&&count<=10)parts.push(`${under1000(count)} ${plural}`);else parts.push(`${under1000(count)} ${singular}`);}
  if(remaining)parts.push(under1000(remaining));
  return parts.join(" و");
}

function arabicCurrencyWords(value) {
  const amount=currencyValue(value);const absolute=Math.abs(amount);const pounds=Math.floor(absolute);const piastres=Math.round((absolute-pounds)*100);
  let words=`${arabicIntegerWords(pounds)} جنيهًا مصريًا`;
  if(piastres)words+=` و${arabicIntegerWords(piastres)} قرشًا`;
  if(amount<0) return `رصيد دائن لصالح العميل: ${words} لا غير`;
  if(amount===0) return "الحساب متعادل — صفر جنيه مصري لا غير";
  return `${words} لا غير`;
}

async function addInvoiceBalances(env, requestedInvoices) {
  if (!requestedInvoices.length) return [];
  const [openingRows, invoiceRows, collectionRows, returnRows,discountRows] = await Promise.all([
    env.DB.prepare(
      `SELECT customer_id, opening_balance FROM customer_opening_balances
       WHERE effective_date = ? AND is_set = 1`
    ).bind(ACCOUNTING_START_DATE).all(),
    env.DB.prepare(
      `SELECT id, customer_id, invoice_date, total, transaction_type, transaction_token, created_at
       FROM invoices WHERE invoice_date >= ? AND customer_id IS NOT NULL`
    ).bind(ACCOUNTING_START_DATE).all(),
    env.DB.prepare(
      `SELECT id, customer_id, entry_date, amount, transaction_type, transaction_token, invoice_id, created_at
       FROM collections WHERE entry_date >= ? AND customer_id IS NOT NULL`
    ).bind(ACCOUNTING_START_DATE).all(),
    env.DB.prepare(
      `SELECT id, invoice_id, customer_id, return_date, total, created_at
       FROM sales_returns WHERE return_date >= ? AND customer_id IS NOT NULL`
    ).bind(ACCOUNTING_START_DATE).all(),
    env.DB.prepare(`SELECT id,invoice_id,customer_id,discount_date,amount,created_at FROM customer_discounts WHERE discount_date>=? AND customer_id IS NOT NULL`).bind(ACCOUNTING_START_DATE).all(),
  ]);
  const openingByCustomer = new Map(openingRows.results.map((row) => [String(row.customer_id), currencyValue(row.opening_balance)]));
  const eventsByCustomer = new Map();
  const addEvent = (customerId, event) => {
    const key = String(customerId);
    if (!eventsByCustomer.has(key)) eventsByCustomer.set(key, []);
    eventsByCustomer.get(key).push(event);
  };
  invoiceRows.results.forEach((row) => addEvent(row.customer_id, { ...row, kind: "invoice", date: row.invoice_date }));
  collectionRows.results.forEach((row) => addEvent(row.customer_id, { ...row, kind: "collection", date: row.entry_date }));
  returnRows.results.forEach((row) => addEvent(row.customer_id, { ...row, kind: "return", date: row.return_date }));
  discountRows.results.forEach((row)=>addEvent(row.customer_id,{...row,kind:"discount",date:row.discount_date,total:row.amount}));

  const balancesByInvoice = new Map();
  eventsByCustomer.forEach((events, customerId) => {
    let balance = openingByCustomer.get(customerId) || 0;
    const directInvoiceByToken = new Map();
    events.sort(accountingEventCompare).forEach((event) => {
      if (event.kind === "invoice") {
        const before = balance;
        balance = currencyValue(balance + Number(event.total || 0));
        const details = {
          balance_before: before,
          balance_after_invoice: balance,
          immediate_collection_amount: 0,
          balance_after_operation: balance,
        };
        balancesByInvoice.set(String(event.id), details);
        if (event.transaction_type === "direct_cash" && event.transaction_token) {
          directInvoiceByToken.set(String(event.transaction_token), String(event.id));
        }
      } else if (event.kind === "collection") {
        balance = currencyValue(balance - Number(event.amount || 0));
        if (event.transaction_type === "direct_cash") {
          const invoiceKey = event.invoice_id ? String(event.invoice_id) : directInvoiceByToken.get(String(event.transaction_token || ""));
          const details = invoiceKey ? balancesByInvoice.get(invoiceKey) : null;
          if (details) {
            details.immediate_collection_amount = currencyValue(event.amount);
            details.balance_after_operation = balance;
          }
        }
      } else {
        balance = currencyValue(balance - Number(event.total || 0));
      }
    });
  });
  const returnsByInvoice=new Map();returnRows.results.forEach((row)=>returnsByInvoice.set(String(row.invoice_id),currencyValue(Number(returnsByInvoice.get(String(row.invoice_id))||0)+Number(row.total||0))));
  const discountsByInvoice=new Map();discountRows.results.forEach((row)=>discountsByInvoice.set(String(row.invoice_id),currencyValue(Number(discountsByInvoice.get(String(row.invoice_id))||0)+Number(row.amount||0))));
  return requestedInvoices.map((invoice) => ({
    ...invoice,
    returns_total:returnsByInvoice.get(String(invoice.id))||0,
    discounts_total:discountsByInvoice.get(String(invoice.id))||0,
    net_due:currencyValue(Number(invoice.total||0)-Number(returnsByInvoice.get(String(invoice.id))||0)-Number(discountsByInvoice.get(String(invoice.id))||0)),
    ...(balancesByInvoice.get(String(invoice.id)) || {
      balance_before: 0,
      balance_after_invoice: currencyValue(invoice.total),
      immediate_collection_amount: 0,
      balance_after_operation: currencyValue(invoice.total),
    }),
  }));
}

async function invoiceBalancePreview(env, url) {
  const customerId = Number(url.searchParams.get("customer_id") || 0);
  const invoiceDate = parseDateValue(url.searchParams.get("invoice_date"));
  const invoiceId = Number(url.searchParams.get("invoice_id") || 0) || null;
  if (!customerId || !invoiceDate || invoiceDate < ACCOUNTING_START_DATE) throw new HttpError("بيانات حساب الرصيد غير صحيحة", 400);
  if (invoiceId) {
    const existing = await invoiceWithItems(env, invoiceId);
    if (!existing || Number(existing.customer_id) !== customerId || String(existing.invoice_date || "") < ACCOUNTING_START_DATE) {
      throw new HttpError("الفاتورة غير صحيحة", 400);
    }
    if (String(existing.invoice_date) === invoiceDate) {
      const enriched = (await addInvoiceBalances(env, [existing]))[0];
      return json({ balance_before: enriched.balance_before });
    }
  }
  const row = await env.DB.prepare(
    `SELECT
       COALESCE((SELECT opening_balance FROM customer_opening_balances WHERE customer_id=? AND effective_date=? AND is_set=1),0)
       + COALESCE((SELECT SUM(total) FROM invoices WHERE customer_id=? AND invoice_date>=? AND invoice_date<=? AND (? IS NULL OR id<>?)),0)
       - COALESCE((SELECT SUM(amount) FROM collections WHERE customer_id=? AND entry_date>=? AND entry_date<=?),0)
       - COALESCE((SELECT SUM(total) FROM sales_returns WHERE customer_id=? AND return_date>=? AND return_date<=?),0)
       - COALESCE((SELECT SUM(amount) FROM customer_discounts WHERE customer_id=? AND discount_date>=? AND discount_date<=?),0) AS balance_before`
  ).bind(customerId, ACCOUNTING_START_DATE, customerId, ACCOUNTING_START_DATE, invoiceDate, invoiceId, invoiceId, customerId, ACCOUNTING_START_DATE, invoiceDate, customerId, ACCOUNTING_START_DATE, invoiceDate,customerId,ACCOUNTING_START_DATE,invoiceDate).first();
  return json({ balance_before: currencyValue(row?.balance_before) });
}

async function invoiceXlsxResponse(env, id) {
  const rawInvoice = await invoiceWithItems(env, id);
  if (!rawInvoice || String(rawInvoice.invoice_date || "") < ACCOUNTING_START_DATE) throw new HttpError("Record not found", 404);
  const invoice = (await addInvoiceBalances(env, [rawInvoice]))[0];
  if (invoice.items.some((item) => item.price_type === "pending")) throw new HttpError("يجب استكمال مراجعة وتسعير الفاتورة أولا", 409);
  const rows = [];
  const addRow = (values, style = "normal", mergeAcross = 0) => rows.push({ values, style, mergeAcross });
  addRow(["الشركة المصرية للأكواب والعبوات الورقية", "", "", "", "", "", "", "", ""], "brand", 3);
  addRow([invoice.transaction_type === "gift" ? "فاتورة هدية / بضاعة مجانية" : "فاتورة"], "title", 9);
  addRow(["رقم الفاتورة", invoice.id, "التاريخ", invoice.invoice_date || "", "العميل", invoice.customer_name || "", "المسؤول", invoice.responsible || "", ""], "meta");
  addRow(["إذن التسليم", invoice.delivery_note_id, "", "", "", "", "", "", ""], "meta");
  addRow(["", "", "", "", "", "", "", "", ""], "normal");
  addRow(["#", "الصنف", "التصميم", "المقاس", "العدد", "أمر التوريد", "السعر", "السريل", "الإجمالي"], "header");
  invoice.items.forEach((item) => addRow([item.line_no, item.product_type, item.design_name || "", item.size_name || "", `${item.quantity_amount || 0} ${item.quantity_unit || ""}`, item.supply_order_id ? `#${item.supply_order_id}` : "", item.unit_price || 0, Number(item.serial_total || 0) > 0 ? item.serial_total : "لا يوجد سريل", item.line_total || 0]));
  addRow(["", "", "", "", "", "", "", "إجمالي الأصناف", invoice.subtotal || 0], "total");
  addRow(["", "", "", "", "", "", "", "إجمالي السريل", Number(invoice.serial_total || 0) > 0 ? invoice.serial_total : "لا يوجد سريل"], "total");
  addRow(["", "", "", "", "", "", "", "مصاريف النقل", invoice.delivery_charge || 0], "total");
  addRow(["", "", "", "", "", "", "", "إجمالي الفاتورة", invoice.total || 0], "total");
  addRow(["", "", "", "", "", "", "", "إجمالي المرتجعات", invoice.returns_total || 0], "total");
  addRow(["", "", "", "", "", "", "", "إجمالي الخصومات", invoice.discounts_total || 0], "total");
  addRow(["", "", "", "", "", "", "", "صافي الفاتورة", invoice.net_due ?? invoice.total], "total");
  addRow(["", "", "", "", "", "", "", "رصيد العميل قبل الفاتورة", invoice.balance_before], "total");
  addRow(["", "", "", "", "", "", "", "الرصيد بعد الفاتورة", invoice.balance_after_invoice], "total");
  if (invoice.transaction_type === "direct_cash") {
    addRow(["", "", "", "", "", "", "", "التحصيل النقدي الفوري", invoice.immediate_collection_amount], "total");
    addRow(["", "", "", "", "", "", "", "الرصيد بعد إتمام البيع النقدي", invoice.balance_after_operation], "total");
  }
  const prepared = normalizeSheetRows(rows);
  const file = reportXlsx(`فاتورة ${id}`, prepared.rows, prepared.merges, {
    brandLogo: await xlsxBrandLogo(env),
    logoColumn: 6,
  });
  return xlsxDownload(file, `invoice-${id}.xlsx`);
}

function invoiceData(payload) {
  return {
    invoice_date: parseDateValue(payload.invoice_date) || new Date().toISOString().slice(0, 10),
    delivery_note_id: Number(payload.delivery_note_id || 0) || null,
    delivery_charge: Number(payload.delivery_charge || 0),
    note: String(payload.note || "").trim() || null,
    items: Array.isArray(payload.items) ? payload.items : [],
  };
}

function invoiceSerial(order) {
  const price = Number(order?.serial_color_price || 0);
  if (!Number.isFinite(price) || price <= 0) return { price: 0, colors: 0, total: 0 };
  const normalized = String(order?.cylinder_colors_count || "")
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));
  const colors = Math.max(1, Number.parseFloat(normalized.replace(/[^0-9.]/g, "")) || 1);
  return { price, colors, total: price * colors };
}

async function shouldChargeSerialOnInvoice(env, supplyOrderId, invoiceId = null) {
  if (!invoiceId) {
    const existing = await env.DB.prepare(
      `SELECT 1 FROM invoice_items WHERE supply_order_id=? LIMIT 1`
    ).bind(supplyOrderId).first();
    return !existing;
  }
  const earlier = await env.DB.prepare(
    `SELECT 1
     FROM invoices current_invoice
     JOIN invoice_items other_item ON other_item.supply_order_id=?
     JOIN invoices other_invoice ON other_invoice.id=other_item.invoice_id
     WHERE current_invoice.id=? AND other_invoice.id<>current_invoice.id
       AND (other_invoice.created_at<current_invoice.created_at
         OR (other_invoice.created_at=current_invoice.created_at AND other_invoice.id<current_invoice.id))
     LIMIT 1`
  ).bind(supplyOrderId, invoiceId).first();
  return !earlier;
}

async function normalizeSerialChargeForOrder(env, supplyOrderId) {
  const order = await env.DB.prepare("SELECT * FROM supply_orders WHERE id=?").bind(supplyOrderId).first();
  if (!order) return [];
  const serial = invoiceSerial(order);
  const linked = await env.DB.prepare(
    `SELECT DISTINCT invoices.id,invoices.serial_total,invoices.total,invoices.collection_id
     FROM invoice_items JOIN invoices ON invoices.id=invoice_items.invoice_id
     WHERE invoice_items.supply_order_id=? ORDER BY invoices.created_at,invoices.id`
  ).bind(supplyOrderId).all();
  if (!linked.results.length) return [];
  const ownerInvoiceId = linked.results[0].id;
  const ownerItem = await env.DB.prepare(
    "SELECT id FROM invoice_items WHERE invoice_id=? AND supply_order_id=? ORDER BY line_no,id LIMIT 1"
  ).bind(ownerInvoiceId, supplyOrderId).first();
  const statements = [env.DB.prepare(
    "UPDATE invoice_items SET serial_color_price=0,serial_colors_count=0,serial_total=0 WHERE supply_order_id=?"
  ).bind(supplyOrderId)];
  if (ownerItem && serial.total > 0) statements.push(env.DB.prepare(
    "UPDATE invoice_items SET serial_color_price=?,serial_colors_count=?,serial_total=? WHERE id=?"
  ).bind(serial.price, serial.colors, serial.total, ownerItem.id));
  await env.DB.batch(statements);
  const changed = [];
  for (const invoice of linked.results) {
    const totals = await env.DB.prepare(
      `SELECT invoices.subtotal,invoices.delivery_charge,COALESCE(SUM(invoice_items.serial_total),0) AS serial_total
       FROM invoices LEFT JOIN invoice_items ON invoice_items.invoice_id=invoices.id
       WHERE invoices.id=? GROUP BY invoices.id`
    ).bind(invoice.id).first();
    const serialTotal = currencyValue(totals?.serial_total || 0);
    const total = currencyValue(Number(totals?.subtotal || 0) + Number(totals?.delivery_charge || 0) + serialTotal);
    if (currencyValue(invoice.serial_total) === serialTotal && currencyValue(invoice.total) === total) continue;
    await env.DB.prepare("UPDATE invoices SET serial_total=?,total=?,updated_at=? WHERE id=?").bind(serialTotal,total,nowIso(),invoice.id).run();
    if (invoice.collection_id) await env.DB.prepare("UPDATE collections SET amount=?,updated_at=? WHERE id=?").bind(total,nowIso(),invoice.collection_id).run();
    changed.push({ id:invoice.id, before:{ serial_total:invoice.serial_total,total:invoice.total }, after:{ serial_total:serialTotal,total } });
  }
  return changed;
}

async function normalizeSerialCharges(env, supplyOrderIds) {
  const changes = [];
  for (const supplyOrderId of new Set(supplyOrderIds.map(Number).filter(Boolean))) {
    changes.push(...await normalizeSerialChargeForOrder(env, supplyOrderId));
  }
  return changes;
}

async function createInvoice(request, env, user) {
  const role = effectiveRole(user);
  if (!["admin", "invoice_issuer"].includes(role)) throw new HttpError("ليس لديك صلاحية لإصدار الفواتير", 403);
  const data = await prepareInvoice(env, await readJson(request));
  assertAccountingDate(data.invoice_date, "تاريخ الفاتورة");
  const now = nowIso();
  const result = await env.DB.prepare(
    `INSERT INTO invoices(invoice_date, delivery_note_id, customer_id, customer_name, responsible, subtotal, serial_total, delivery_charge, total, note, created_by, created_at, updated_at)
     VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(data.invoice_date, data.delivery_note_id, data.customer_id, data.customer_name, data.responsible, data.subtotal, data.serial_total, data.delivery_charge, data.total, data.note, user.id, now, now).run();
  const invoiceId = result.meta.last_row_id;
  await insertInvoiceItems(env, invoiceId, data.items);
  const serialChanges = await normalizeSerialCharges(env, data.items.map((item) => item.supply_order_id));
  const created = await invoiceWithItems(env, invoiceId);
  await insertAudit(env, request, user, "INSERT", "invoices", invoiceId, null, created);
  for (const change of serialChanges.filter((item) => Number(item.id) !== Number(invoiceId))) {
    await insertAudit(env, request, user, "REASSIGN_SERIAL", "invoices", change.id, change.before, change.after);
  }
  return json({ id: invoiceId, subtotal: created.subtotal, delivery_charge: created.delivery_charge, total: created.total });
}

async function prepareInvoice(env, payload, invoiceId = null) {
  const data = invoiceData(payload);
  if (!data.delivery_note_id) throw new HttpError("إذن التسليم مطلوب", 400);
  if (!Number.isFinite(data.delivery_charge) || data.delivery_charge < 0) throw new HttpError("مصاريف النقل غير صحيحة", 400);
  const deliveryNote = await deliveryNoteWithItems(env, data.delivery_note_id);
  if (!deliveryNote) throw new HttpError("إذن التسليم غير صحيح", 400);
  assertAccountingDate(deliveryNote.delivery_date, "تاريخ إذن التسليم المرتبط");
  if (!deliveryNote.items.length) throw new HttpError("إذن التسليم لا يحتوي على أصناف", 400);
  if (!RESPONSIBLES.includes(String(deliveryNote.responsible || "").trim())) throw new HttpError("المسؤول غير محدد في إذن التسليم المرتبط", 400);
  const existing = await env.DB.prepare("SELECT id FROM invoices WHERE delivery_note_id = ?").bind(data.delivery_note_id).first();
  if (existing && String(existing.id) !== String(invoiceId || "")) throw new HttpError("تم إصدار فاتورة لهذا إذن التسليم بالفعل", 400);

  const payloadItems = new Map(data.items.map((item) => [String(item.delivery_note_item_id), item]));
  const items = [];
  let requiresDeliveryCharge = false;
  const serialOrders = new Set();

  for (const noteItem of deliveryNote.items) {
    const payloadItem = payloadItems.get(String(noteItem.id));
    if (!payloadItem) throw new HttpError(`بيانات الفاتورة ناقصة للسطر ${noteItem.line_no}`, 400);
    let supplyOrderId = Number(payloadItem.supply_order_id || 0) || null;
    let priceType = String(payloadItem.price_type || "").trim();
    let unitPrice = Number(payloadItem.unit_price || 0);
    let order = null;
    if (noteItem.is_general) {
      supplyOrderId = null;
      priceType = String(noteItem.general_price_type || "");
      unitPrice = Number(noteItem.general_unit_price);
      if (!["with_cover", "without_cover"].includes(priceType) || !Number.isFinite(unitPrice) || unitPrice <= 0) {
        throw new HttpError(`سعر جينيرال غير مكتمل في السطر ${noteItem.line_no}`, 400);
      }
    } else if (noteItem.product_type === "غطيان") {
      supplyOrderId = null;
      priceType = "manual";
      if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new HttpError(`سعر الغطيان غير صحيح في السطر ${noteItem.line_no}`, 400);
    } else {
      if (!supplyOrderId) throw new HttpError(`أمر التوريد مطلوب في السطر ${noteItem.line_no}`, 400);
      order = await env.DB.prepare("SELECT * FROM supply_orders WHERE id = ?").bind(supplyOrderId).first();
      if (!order) throw new HttpError(`أمر التوريد غير صحيح في السطر ${noteItem.line_no}`, 400);
      if (Number(order.customer_id) !== Number(deliveryNote.customer_id)) throw new HttpError(`أمر التوريد لا يخص نفس العميل في السطر ${noteItem.line_no}`, 400);
      if (Number(order.design_id) !== Number(noteItem.design_id) || Number(order.size_id) !== Number(noteItem.size_id)) {
        throw new HttpError(`أمر التوريد لا يطابق التصميم والمقاس في السطر ${noteItem.line_no}`, 400);
      }
      if (["ورق", "طباعة"].includes(noteItem.product_type) && order.quantity_unit !== "كيلو") {
        throw new HttpError(`أمر التوريد للصنف ${noteItem.product_type} يجب أن تكون وحدته كيلو في السطر ${noteItem.line_no}`, 400);
      }
      if (order.delivery_cost_party === "العميل") requiresDeliveryCharge = true;
      if (priceType === "with_cover") unitPrice = Number(order.price_with_cover || 0);
      else if (priceType === "without_cover") unitPrice = Number(order.price_without_cover || 0);
      else throw new HttpError(`نوع السعر مطلوب في السطر ${noteItem.line_no}`, 400);
    }

    const quantity = Number(noteItem.quantity_amount || 0);
    const lineTotal = quantity * unitPrice;
    const chargeSerial = order && !serialOrders.has(String(order.id)) && await shouldChargeSerialOnInvoice(env, order.id, invoiceId);
    const serial = chargeSerial ? invoiceSerial(order) : { price: 0, colors: 0, total: 0 };
    if (order) serialOrders.add(String(order.id));
    items.push({
      delivery_note_item_id: noteItem.id,
      line_no: noteItem.line_no,
      product_type: noteItem.product_type,
      design_id: noteItem.design_id,
      design_name: noteItem.design_name,
      size_id: noteItem.size_id,
      size_name: noteItem.size_name,
      quantity_unit: noteItem.quantity_unit,
      quantity_amount: quantity,
      supply_order_id: supplyOrderId,
      price_type: priceType,
      unit_price: unitPrice,
      line_total: lineTotal,
      serial_color_price: serial.price,
      serial_colors_count: serial.colors,
      serial_total: serial.total,
    });
  }

  if (requiresDeliveryCharge && data.delivery_charge <= 0) throw new HttpError("مصاريف النقل مطلوبة لأن أحد أوامر التوريد النقل فيه على العميل", 400);
  const subtotal = items.reduce((sum, item) => sum + item.line_total, 0);
  const serialTotal = items.reduce((sum, item) => sum + item.serial_total, 0);
  const total = subtotal + serialTotal + data.delivery_charge;
  return {
    invoice_date: data.invoice_date,
    delivery_note_id: deliveryNote.id,
    customer_id: deliveryNote.customer_id,
    customer_name: deliveryNote.customer_name,
    responsible: deliveryNote.responsible,
    subtotal,
    serial_total: serialTotal,
    delivery_charge: data.delivery_charge,
    total,
    note: data.note,
    items,
  };
}

async function insertInvoiceItems(env, invoiceId, items) {
  for (const item of items) {
    await env.DB.prepare(
      `INSERT INTO invoice_items(invoice_id, delivery_note_item_id, line_no, product_type, design_id, design_name, size_id, size_name, quantity_unit, quantity_amount, supply_order_id, price_type, unit_price, line_total, serial_color_price, serial_colors_count, serial_total)
       VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(invoiceId, item.delivery_note_item_id, item.line_no, item.product_type, item.design_id, item.design_name, item.size_id, item.size_name, item.quantity_unit, item.quantity_amount, item.supply_order_id, item.price_type, item.unit_price, item.line_total, item.serial_color_price || 0, item.serial_colors_count || 0, item.serial_total || 0).run();
  }
}

async function invoiceWithItems(env, id) {
  const invoice = await env.DB.prepare("SELECT * FROM invoices WHERE id = ?").bind(id).first();
  if (!invoice) return null;
  const items = await env.DB.prepare("SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY line_no").bind(id).all();
  return { ...invoice, items: items.results };
}

async function updateInvoice(request, env, user, id) {
  assertCanWrite(user);
  const before = await invoiceWithItems(env, id);
  if (!before) throw new HttpError("Record not found", 404);
  if (before.transaction_type === "direct_cash") throw new HttpError("يتم تعديل البيع النقدي المباشر من سجل التحصيلات", 409);
  const linkedReturn = await env.DB.prepare("SELECT id FROM sales_returns WHERE invoice_id=? LIMIT 1").bind(id).first();
  if (linkedReturn) throw new HttpError("لا يمكن تعديل فاتورة مرتبطة بمرتجع مبيعات؛ عدّل أو احذف المرتجع أولًا", 409);
  const linkedDiscount=await env.DB.prepare("SELECT id FROM customer_discounts WHERE invoice_id=? LIMIT 1").bind(id).first();
  if(linkedDiscount)throw new HttpError("لا يمكن تعديل فاتورة مرتبطة بخصم؛ عدّل أو احذف الخصم أولًا",409);
  assertRecordNotArchived(before, "invoice_date");
  const data = await prepareInvoice(env, await readJson(request), id);
  assertAccountingDate(data.invoice_date, "تاريخ الفاتورة");
  await env.DB.prepare(
    `UPDATE invoices
     SET invoice_date=?, delivery_note_id=?, customer_id=?, customer_name=?, responsible=?, subtotal=?, serial_total=?, delivery_charge=?, total=?, note=?, updated_at=?
     WHERE id=?`
  ).bind(data.invoice_date, data.delivery_note_id, data.customer_id, data.customer_name, data.responsible, data.subtotal, data.serial_total, data.delivery_charge, data.total, data.note, nowIso(), id).run();
  await env.DB.prepare("DELETE FROM invoice_items WHERE invoice_id = ?").bind(id).run();
  await insertInvoiceItems(env, id, data.items);
  const serialChanges = await normalizeSerialCharges(env, [...before.items,...data.items].map((item) => item.supply_order_id));
  const after = await invoiceWithItems(env, id);
  await insertAudit(env, request, user, "UPDATE", "invoices", id, before, after);
  for (const change of serialChanges.filter((item) => Number(item.id) !== Number(id))) {
    await insertAudit(env, request, user, "REASSIGN_SERIAL", "invoices", change.id, change.before, change.after);
  }
  return json({ ok: true, total: after.total });
}

async function deleteInvoice(env, user, id) {
  assertCanWrite(user);
  const before = await invoiceWithItems(env, id);
  if (!before) throw new HttpError("Record not found", 404);
  if (before.transaction_type === "direct_cash") throw new HttpError("يتم حذف البيع النقدي المباشر من سجل التحصيلات", 409);
  const linkedReturn = await env.DB.prepare("SELECT id FROM sales_returns WHERE invoice_id=? LIMIT 1").bind(id).first();
  if (linkedReturn) throw new HttpError("لا يمكن حذف فاتورة مرتبطة بمرتجع مبيعات", 409);
  const linkedDiscount=await env.DB.prepare("SELECT id FROM customer_discounts WHERE invoice_id=? LIMIT 1").bind(id).first();
  if(linkedDiscount)throw new HttpError("لا يمكن حذف فاتورة مرتبطة بخصم",409);
  assertRecordNotArchived(before, "invoice_date");
  const serialOrderIds = before.items.filter((item) => Number(item.serial_total || 0) > 0).map((item) => item.supply_order_id);
  await env.DB.prepare("DELETE FROM invoice_items WHERE invoice_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM invoices WHERE id = ?").bind(id).run();
  const serialChanges = await normalizeSerialCharges(env, serialOrderIds);
  await insertAudit(env, null, user, "DELETE", "invoices", id, before, null);
  for (const change of serialChanges) await insertAudit(env, null, user, "REASSIGN_SERIAL", "invoices", change.id, change.before, change.after);
  return json({ ok: true });
}

async function listReturnableInvoices(env) {
  const headers = await env.DB.prepare(
    `SELECT invoices.id,invoices.invoice_date,invoices.customer_id,invoices.customer_name,invoices.subtotal,invoices.serial_total,invoices.delivery_charge,invoices.total
     FROM invoices
     WHERE COALESCE(invoices.transaction_type,'standard')='standard'
     ORDER BY COALESCE(invoices.invoice_date,'') DESC,invoices.id DESC`
  ).all();
  const items = await env.DB.prepare(
    `SELECT invoice_items.*,
            COALESCE((SELECT SUM(sales_return_items.quantity_amount)
                      FROM sales_return_items
                      JOIN sales_returns ON sales_returns.id=sales_return_items.return_id
                      WHERE sales_return_items.invoice_item_id=invoice_items.id),0) AS returned_quantity
     FROM invoice_items
     JOIN invoices ON invoices.id=invoice_items.invoice_id
     WHERE COALESCE(invoices.transaction_type,'standard')='standard'
     ORDER BY invoice_items.invoice_id DESC,invoice_items.line_no`
  ).all();
  const byInvoice = new Map();
  items.results.forEach((item) => {
    item.remaining_quantity = currencyValue(Number(item.quantity_amount || 0) - Number(item.returned_quantity || 0));
    if (!byInvoice.has(item.invoice_id)) byInvoice.set(item.invoice_id, []);
    byInvoice.get(item.invoice_id).push(item);
  });
  return json({ items: headers.results.map((invoice) => ({ ...invoice, items: byInvoice.get(invoice.id) || [] })) });
}

async function salesReturnWithItems(env, id) {
  const header = await env.DB.prepare(
    `SELECT sales_returns.*,users.display_name AS created_by_name
     FROM sales_returns LEFT JOIN users ON users.id=sales_returns.created_by WHERE sales_returns.id=?`
  ).bind(id).first();
  if (!header) return null;
  const items = await env.DB.prepare("SELECT * FROM sales_return_items WHERE return_id=? ORDER BY line_no").bind(id).all();
  return { ...header, items: items.results };
}

async function listSalesReturns(env) {
  const headers = await env.DB.prepare(
    `SELECT sales_returns.*,users.display_name AS created_by_name,COUNT(sales_return_items.id) AS item_count
     FROM sales_returns
     LEFT JOIN users ON users.id=sales_returns.created_by
     LEFT JOIN sales_return_items ON sales_return_items.return_id=sales_returns.id
     GROUP BY sales_returns.id ORDER BY sales_returns.return_date DESC,sales_returns.id DESC LIMIT 300`
  ).all();
  const items = await env.DB.prepare("SELECT * FROM sales_return_items ORDER BY return_id DESC,line_no").all();
  const byReturn = new Map();
  items.results.forEach((item) => {
    if (!byReturn.has(item.return_id)) byReturn.set(item.return_id, []);
    byReturn.get(item.return_id).push(item);
  });
  return json({ items: headers.results.map((item) => ({ ...item, items: byReturn.get(item.id) || [] })) });
}

async function prepareSalesReturn(env, payload, returnId = null, user = null) {
  const returnDate = parseDateValue(payload.return_date) || new Date().toISOString().slice(0, 10);
  assertAccountingDate(returnDate, "تاريخ المرتجع");
  const invoiceId = Number(payload.invoice_id || 0);
  const reason = String(payload.reason || "").trim();
  const note = String(payload.note || "").trim() || null;
  if (!invoiceId) throw new HttpError("الفاتورة الأصلية مطلوبة", 400);
  if (!reason) throw new HttpError("سبب المرتجع مطلوب", 400);
  const invoice = await invoiceWithItems(env, invoiceId);
  if (!invoice) throw new HttpError("الفاتورة الأصلية غير صحيحة", 400);
  if (String(invoice.transaction_type || "standard") !== "standard") throw new HttpError("المرتجعات غير متاحة للبيع النقدي المباشر أو الهدية", 400);
  if (returnDate < String(invoice.invoice_date || "")) throw new HttpError("تاريخ المرتجع لا يمكن أن يسبق تاريخ الفاتورة", 400);
  const current = returnId ? await salesReturnWithItems(env, returnId) : null;
  if (current && Number(current.invoice_id) !== invoiceId) throw new HttpError("لا يمكن تغيير الفاتورة الأصلية للمرتجع", 400);
  const requested = Array.isArray(payload.items) ? payload.items : [];
  const invoiceItems = new Map(invoice.items.map((item) => [String(item.id), item]));
  const items = [];
  for (const row of requested) {
    const quantity = Number(row.quantity_amount || 0);
    if (!Number.isFinite(quantity) || quantity <= 0) continue;
    const original = invoiceItems.get(String(row.invoice_item_id));
    if (!original) throw new HttpError("أحد أصناف المرتجع لا ينتمي إلى الفاتورة", 400);
    const already = await env.DB.prepare(
      `SELECT COALESCE(SUM(sales_return_items.quantity_amount),0) AS total
       FROM sales_return_items JOIN sales_returns ON sales_returns.id=sales_return_items.return_id
       WHERE sales_return_items.invoice_item_id=? AND (? IS NULL OR sales_returns.id<>?)`
    ).bind(original.id, returnId, returnId).first();
    const remaining = currencyValue(Number(original.quantity_amount || 0) - Number(already?.total || 0));
    if (quantity > remaining) throw new HttpError(`الكمية المرتجعة في السطر ${original.line_no} تتجاوز المتاح (${remaining})`, 400);
    const condition = String(row.item_condition || "").trim();
    if (!condition) throw new HttpError(`حالة الصنف مطلوبة في السطر ${original.line_no}`, 400);
    items.push({
      invoice_item_id: original.id, line_no: original.line_no, product_type: original.product_type,
      design_name: original.design_name, size_name: original.size_name, quantity_unit: original.quantity_unit,
      quantity_amount: quantity, unit_price: Number(original.unit_price || 0),
      line_total: currencyValue(quantity * Number(original.unit_price || 0)), item_condition: condition,
    });
  }
  if (!items.length) throw new HttpError("أدخل كمية مرتجعة لصنف واحد على الأقل", 400);
  let serialRefund = Number(payload.refund_serial ? invoice.serial_total || 0 : 0);
  let deliveryRefund = Number(payload.refund_delivery ? invoice.delivery_charge || 0 : 0);
  if ((serialRefund > 0 || deliveryRefund > 0) && effectiveRole(user) !== "admin") throw new HttpError("رد السريل أو مصاريف النقل متاح للـAdmin فقط", 403);
  const priorRefunds = await env.DB.prepare(
    `SELECT COALESCE(SUM(serial_refund),0) AS serial_refund,COALESCE(SUM(delivery_refund),0) AS delivery_refund
     FROM sales_returns WHERE invoice_id=? AND (? IS NULL OR id<>?)`
  ).bind(invoiceId, returnId, returnId).first();
  if (serialRefund > 0 && Number(priorRefunds.serial_refund || 0) > 0) throw new HttpError("تم رد قيمة السريل لهذه الفاتورة من قبل", 409);
  if (deliveryRefund > 0 && Number(priorRefunds.delivery_refund || 0) > 0) throw new HttpError("تم رد مصاريف النقل لهذه الفاتورة من قبل", 409);
  const itemsTotal = currencyValue(items.reduce((sum, item) => sum + item.line_total, 0));
  return { return_date: returnDate, invoice_id: invoiceId, customer_id: invoice.customer_id, customer_name: invoice.customer_name, reason, items_total: itemsTotal, serial_refund: serialRefund, delivery_refund: deliveryRefund, total: currencyValue(itemsTotal + serialRefund + deliveryRefund), note, items };
}

function salesReturnItemStatements(env, returnId, items) {
  return items.map((item) => env.DB.prepare(
    `INSERT INTO sales_return_items(return_id,invoice_item_id,line_no,product_type,design_name,size_name,quantity_unit,quantity_amount,unit_price,line_total,item_condition)
     VALUES(?,?,?,?,?,?,?,?,?,?,?)`
  ).bind(returnId,item.invoice_item_id,item.line_no,item.product_type,item.design_name,item.size_name,item.quantity_unit,item.quantity_amount,item.unit_price,item.line_total,item.item_condition));
}

async function createSalesReturn(request, env, user) {
  if (!["admin", "invoice_issuer"].includes(effectiveRole(user))) throw new HttpError("ليس لديك صلاحية لتسجيل المرتجعات", 403);
  const data = await prepareSalesReturn(env, await readJson(request), null, user);
  const now = nowIso();
  const result = await env.DB.prepare(
    `INSERT INTO sales_returns(return_date,invoice_id,customer_id,customer_name,reason,items_total,serial_refund,delivery_refund,total,note,created_by,created_at,updated_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).bind(data.return_date,data.invoice_id,data.customer_id,data.customer_name,data.reason,data.items_total,data.serial_refund,data.delivery_refund,data.total,data.note,user.id,now,now).run();
  await env.DB.batch(salesReturnItemStatements(env, result.meta.last_row_id, data.items));
  await insertAudit(env, request, user, "INSERT", "sales_returns", result.meta.last_row_id, null, data);
  return json({ id: result.meta.last_row_id, total: data.total });
}

async function updateSalesReturn(request, env, user, id) {
  assertCanWrite(user);
  const before = await salesReturnWithItems(env, id);
  if (!before) throw new HttpError("المرتجع غير موجود", 404);
  const data = await prepareSalesReturn(env, await readJson(request), id, user);
  const now = nowIso();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sales_return_items WHERE return_id=?").bind(id),
    env.DB.prepare(`UPDATE sales_returns SET return_date=?,reason=?,items_total=?,serial_refund=?,delivery_refund=?,total=?,note=?,updated_at=? WHERE id=?`).bind(data.return_date,data.reason,data.items_total,data.serial_refund,data.delivery_refund,data.total,data.note,now,id),
    ...salesReturnItemStatements(env, id, data.items),
  ]);
  await insertAudit(env, request, user, "UPDATE", "sales_returns", id, before, data);
  return json({ ok: true, total: data.total });
}

async function deleteSalesReturn(env, user, id) {
  assertCanWrite(user);
  const before = await salesReturnWithItems(env, id);
  if (!before) throw new HttpError("المرتجع غير موجود", 404);
  await env.DB.batch([env.DB.prepare("DELETE FROM sales_return_items WHERE return_id=?").bind(id),env.DB.prepare("DELETE FROM sales_returns WHERE id=?").bind(id)]);
  await insertAudit(env, null, user, "DELETE", "sales_returns", id, before, null);
  return json({ ok: true });
}

async function salesReturnXlsxResponse(env, id) {
  const item = await salesReturnWithItems(env, id);
  if (!item) throw new HttpError("المرتجع غير موجود", 404);
  const rows = [];
  const addRow = (values, style="normal", mergeAcross=0) => rows.push({ values, style, mergeAcross });
  addRow(["الشركة المصرية للأكواب والعبوات الورقية","","","","","",""],"brand",3);
  addRow(["بيان مرتجع مبيعات / إشعار دائن"],"title",7);
  addRow(["رقم المرتجع",item.id,"التاريخ",item.return_date,"العميل",item.customer_name,"الفاتورة الأصلية",item.invoice_id],"meta");
  addRow(["السبب",item.reason,"ملاحظة",item.note || "","","","",""],"meta");
  addRow(["#","الصنف","التصميم","المقاس","الكمية","الحالة","السعر","الإجمالي"],"header");
  item.items.forEach((row) => addRow([row.line_no,row.product_type,row.design_name || "",row.size_name || "",`${row.quantity_amount} ${row.quantity_unit}`,row.item_condition,row.unit_price,row.line_total]));
  addRow(["","","","","","","إجمالي الأصناف",item.items_total],"total");
  addRow(["","","","","","","رد السريل",item.serial_refund],"total");
  addRow(["","","","","","","رد مصاريف النقل",item.delivery_refund],"total");
  addRow(["","","","","","","إجمالي الإشعار الدائن",item.total],"total");
  const prepared = normalizeSheetRows(rows);
  return xlsxDownload(reportXlsx(`مرتجع ${id}`,prepared.rows,prepared.merges,{brandLogo:await xlsxBrandLogo(env),logoColumn:5}),`sales-return-${id}.xlsx`);
}

async function customerDiscountWithInvoice(env, id) {
  return env.DB.prepare(`SELECT customer_discounts.*,users.display_name AS created_by_name,
    invoices.total AS invoice_total,invoices.invoice_date
    FROM customer_discounts LEFT JOIN users ON users.id=customer_discounts.created_by
    JOIN invoices ON invoices.id=customer_discounts.invoice_id WHERE customer_discounts.id=?`).bind(id).first();
}

async function listCustomerDiscounts(env) {
  const result = await env.DB.prepare(`SELECT customer_discounts.*,users.display_name AS created_by_name,
    invoices.total AS invoice_total,invoices.invoice_date
    FROM customer_discounts LEFT JOIN users ON users.id=customer_discounts.created_by
    JOIN invoices ON invoices.id=customer_discounts.invoice_id
    ORDER BY customer_discounts.discount_date DESC,customer_discounts.id DESC LIMIT 500`).all();
  return json({items:result.results});
}

async function prepareCustomerDiscount(env, payload, discountId=null) {
  const discountDate=parseDateValue(payload.discount_date)||new Date().toISOString().slice(0,10);
  assertAccountingDate(discountDate,"تاريخ الخصم");
  const invoiceId=Number(payload.invoice_id||0); const amount=currencyValue(payload.amount);
  const type=String(payload.discount_type||"").trim(); const note=String(payload.note||"").trim()||null;
  if(!invoiceId) throw new HttpError("الفاتورة مطلوبة",400);
  if(!type) throw new HttpError("نوع الخصم مطلوب",400);
  if(!(amount>0)) throw new HttpError("قيمة الخصم يجب أن تكون أكبر من صفر",400);
  const invoice=await env.DB.prepare("SELECT * FROM invoices WHERE id=?").bind(invoiceId).first();
  if(!invoice) throw new HttpError("الفاتورة غير صحيحة",400);
  if(String(invoice.transaction_type||"standard")!=="standard") throw new HttpError("الخصومات غير متاحة للبيع النقدي المباشر أو الهدية",400);
  if(discountDate<String(invoice.invoice_date||"")) throw new HttpError("تاريخ الخصم لا يمكن أن يسبق تاريخ الفاتورة",400);
  const current=discountId?await customerDiscountWithInvoice(env,discountId):null;
  if(current&&Number(current.invoice_id)!==invoiceId) throw new HttpError("لا يمكن تغيير الفاتورة الأصلية للخصم",400);
  const used=await env.DB.prepare(`SELECT
    COALESCE((SELECT SUM(total) FROM sales_returns WHERE invoice_id=?),0)+
    COALESCE((SELECT SUM(amount) FROM customer_discounts WHERE invoice_id=? AND (? IS NULL OR id<>?)),0) AS total`).bind(invoiceId,invoiceId,discountId,discountId).first();
  const available=currencyValue(Number(invoice.total||0)-Number(used?.total||0));
  if(amount>available+0.004) throw new HttpError(`قيمة الخصم تتجاوز المتاح على الفاتورة (${available})`,400);
  return {discount_date:discountDate,invoice_id:invoiceId,customer_id:invoice.customer_id,customer_name:invoice.customer_name,discount_type:type,amount,note};
}

async function createCustomerDiscount(request,env,user){
  assertCanWrite(user); const data=await prepareCustomerDiscount(env,await readJson(request)); const now=nowIso();
  const result=await env.DB.prepare(`INSERT INTO customer_discounts(discount_date,invoice_id,customer_id,customer_name,discount_type,amount,note,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)`).bind(data.discount_date,data.invoice_id,data.customer_id,data.customer_name,data.discount_type,data.amount,data.note,user.id,now,now).run();
  await insertAudit(env,request,user,"INSERT","customer_discounts",result.meta.last_row_id,null,data);
  return json({id:result.meta.last_row_id,amount:data.amount});
}

async function updateCustomerDiscount(request,env,user,id){
  assertCanWrite(user); const before=await customerDiscountWithInvoice(env,id); if(!before)throw new HttpError("الخصم غير موجود",404);
  const data=await prepareCustomerDiscount(env,await readJson(request),id); const now=nowIso();
  await env.DB.prepare(`UPDATE customer_discounts SET discount_date=?,discount_type=?,amount=?,note=?,updated_at=? WHERE id=?`).bind(data.discount_date,data.discount_type,data.amount,data.note,now,id).run();
  await insertAudit(env,request,user,"UPDATE","customer_discounts",id,before,data); return json({ok:true,amount:data.amount});
}

async function deleteCustomerDiscount(env,user,id){
  assertCanWrite(user); const before=await customerDiscountWithInvoice(env,id); if(!before)throw new HttpError("الخصم غير موجود",404);
  await env.DB.prepare("DELETE FROM customer_discounts WHERE id=?").bind(id).run();
  await insertAudit(env,null,user,"DELETE","customer_discounts",id,before,null); return json({ok:true});
}

async function customerDiscountXlsxResponse(env,id){
  const item=await customerDiscountWithInvoice(env,id); if(!item)throw new HttpError("الخصم غير موجود",404);
  const prepared=documentSheetRows("إشعار خصم",[["رقم الإشعار",item.id],["التاريخ",item.discount_date],["العميل",item.customer_name],["الفاتورة الأصلية",item.invoice_id],["نوع الخصم",item.discount_type],["قيمة الخصم",item.amount],["ملاحظة",item.note||""]]);
  return xlsxDownload(reportXlsx(`إشعار خصم ${id}`,prepared.rows,prepared.merges,{brandLogo:await xlsxBrandLogo(env),logoColumn:3}),`customer-discount-${id}.xlsx`);
}

async function createDirectSale(request, env, user) {
  if (!["admin", "collector"].includes(effectiveRole(user))) throw new HttpError("ليس لديك صلاحية لتسجيل البيع النقدي", 403);
  const payload = await readJson(request);
  const entryDate = parseDateValue(payload.entry_date) || new Date().toISOString().slice(0, 10);
  assertAccountingDate(entryDate, "تاريخ البيع النقدي");
  const responsible = String(payload.responsible || "").trim();
  const noteResponsible = selectedResponsible(payload.responsible);
  const paymentMethod = String(payload.payment_method || "").trim();
  const deliveryCharge = Number(payload.delivery_charge || 0);
  const note = String(payload.note || "").trim() || null;
  const token = crypto.randomUUID();
  if (!responsible) throw new HttpError("المسؤول مطلوب", 400);
  if (!paymentMethod) throw new HttpError("طريقة التحصيل مطلوبة", 400);
  if (!Number.isFinite(deliveryCharge) || deliveryCharge < 0) throw new HttpError("مصاريف النقل غير صحيحة", 400);

  let customer = null;
  let customerKey = "";
  let customerName = "";
  const customerId = Number(payload.customer_id || 0) || null;
  if (customerId) {
    customer = await env.DB.prepare("SELECT id, name, normalized_name FROM customers WHERE id=? AND active=1").bind(customerId).first();
    if (!customer) throw new HttpError("العميل غير صحيح", 400);
    customerName = customer.name;
    customerKey = customer.normalized_name;
  } else {
    customerName = normalizeCustomerName(payload.manual_customer_name);
    if (!customerName) throw new HttpError("اسم العميل مطلوب", 400);
    const saveCustomer = truthy(payload.save_customer);
    const normalKey = normalizedCustomerKey(customerName);
    const existing = await env.DB.prepare("SELECT id, name, normalized_name FROM customers WHERE normalized_name=?").bind(normalKey).first();
    if (existing && saveCustomer) {
      customer = existing;
      customerName = existing.name;
      customerKey = existing.normalized_name;
    } else {
      customerKey = saveCustomer ? normalKey : `${normalKey}#عابر#${token}`;
    }
  }

  const rawItems = Array.isArray(payload.items) ? payload.items : [];
  if (!rawItems.length) throw new HttpError("يجب إضافة صنف واحد على الأقل", 400);
  if (rawItems.length > 50) throw new HttpError("الحد الأقصى هو 50 صنفًا في الفاتورة الواحدة", 400);
  const items = [];
  for (let index = 0; index < rawItems.length; index += 1) {
    const raw = rawItems[index];
    const productType = ["كوبايات - علب", "غطيان"].includes(raw.product_type) ? raw.product_type : "";
    const designName = String(raw.design_name || "").trim().slice(0, 200);
    const sizeId = Number(raw.size_id || 0) || null;
    const quantityUnit = ["كيلو", "كرتونه"].includes(raw.quantity_unit) ? raw.quantity_unit : "كرتونه";
    const quantity = Number(raw.quantity_amount || 0);
    const unitPrice = Number(raw.unit_price || 0);
    if (!productType || !designName || !sizeId || quantity <= 0 || unitPrice < 0 || !Number.isFinite(quantity) || !Number.isFinite(unitPrice)) throw new HttpError(`بيانات الصنف ${index + 1} غير صحيحة`, 400);
    const size = await env.DB.prepare("SELECT id,name FROM product_sizes WHERE id=? AND active=1").bind(sizeId).first();
    if (!size) throw new HttpError(`المقاس غير صحيح في الصنف ${index + 1}`, 400);
    items.push({ line_no: index + 1, product_type: productType, design_id: null, design_name: designName, size_id: size.id, size_name: size.name, quantity_unit: quantityUnit, quantity_amount: quantity, unit_price: unitPrice, line_total: quantity * unitPrice, note: String(raw.note || "").trim() || null });
  }
  const subtotal = items.reduce((sum, item) => sum + item.line_total, 0);
  const total = subtotal + deliveryCharge;
  if (!(total > 0)) throw new HttpError("إجمالي البيع يجب أن يكون أكبر من صفر", 400);
  const now = nowIso();
  const statements = [];
  if (!customer) {
    statements.push(env.DB.prepare(`INSERT INTO customers(name,normalized_name,active,is_transient,created_at,updated_at) VALUES(?,?,?, ?,?,?)`)
      .bind(customerName, customerKey, truthy(payload.save_customer) ? 1 : 0, truthy(payload.save_customer) ? 0 : 1, now, now));
  }
  statements.push(env.DB.prepare(`INSERT INTO delivery_notes(delivery_date,customer_id,customer_name,responsible,note,created_by,created_at,updated_at,transaction_type,transaction_token)
    VALUES(?,(SELECT id FROM customers WHERE normalized_name=?),?,?,?,?,?,?,'direct_cash',?)`).bind(entryDate, customerKey, customerName, noteResponsible, note, user.id, now, now, token));
  for (const item of items) statements.push(env.DB.prepare(`INSERT INTO delivery_note_items(delivery_note_id,line_no,product_type,design_id,design_name,size_id,size_name,quantity_unit,quantity_amount,note)
    VALUES((SELECT id FROM delivery_notes WHERE transaction_token=?),?,?,?,?,?,?,?,?,?)`).bind(token, item.line_no, item.product_type, item.design_id, item.design_name, item.size_id, item.size_name, item.quantity_unit, item.quantity_amount, item.note));
  statements.push(env.DB.prepare(`INSERT INTO invoices(invoice_date,delivery_note_id,customer_id,customer_name,responsible,subtotal,delivery_charge,total,note,created_by,created_at,updated_at,transaction_type,payment_status,transaction_token)
    VALUES(?,(SELECT id FROM delivery_notes WHERE transaction_token=?),(SELECT id FROM customers WHERE normalized_name=?),?,?,?,?,?,?,?,?,?,'direct_cash','paid',?)`).bind(entryDate, token, customerKey, customerName, noteResponsible, subtotal, deliveryCharge, total, note, user.id, now, now, token));
  for (const item of items) statements.push(env.DB.prepare(`INSERT INTO invoice_items(invoice_id,delivery_note_item_id,line_no,product_type,design_id,design_name,size_id,size_name,quantity_unit,quantity_amount,supply_order_id,price_type,unit_price,line_total)
    VALUES((SELECT id FROM invoices WHERE transaction_token=?),(SELECT id FROM delivery_note_items WHERE delivery_note_id=(SELECT id FROM delivery_notes WHERE transaction_token=?) AND line_no=?),?,?,?,?,?,?,?,?,NULL,'manual',?,?)`).bind(token, token, item.line_no, item.line_no, item.product_type, item.design_id, item.design_name, item.size_id, item.size_name, item.quantity_unit, item.quantity_amount, item.unit_price, item.line_total));
  statements.push(env.DB.prepare(`INSERT INTO collections(entry_date,month,responsible,customer_id,client_name,collection_type,amount,payment_method,note,created_at,updated_at,transaction_type,delivery_note_id,invoice_id,transaction_token)
    VALUES(?,?,?,?,?,'بيع نقدي مباشر',?,?,?,?,?,'direct_cash',(SELECT id FROM delivery_notes WHERE transaction_token=?),(SELECT id FROM invoices WHERE transaction_token=?),?)`).bind(entryDate, monthFromDate(entryDate), responsible, customer ? customer.id : null, customerName, total, paymentMethod, note, now, now, token, token, token));
  // The customer subquery is needed when the customer was created in this same atomic batch.
  if (!customer) statements[statements.length - 1] = env.DB.prepare(`INSERT INTO collections(entry_date,month,responsible,customer_id,client_name,collection_type,amount,payment_method,note,created_at,updated_at,transaction_type,delivery_note_id,invoice_id,transaction_token)
    VALUES(?,?,?,(SELECT id FROM customers WHERE normalized_name=?),?,'بيع نقدي مباشر',?,?,?,?,?,'direct_cash',(SELECT id FROM delivery_notes WHERE transaction_token=?),(SELECT id FROM invoices WHERE transaction_token=?),?)`).bind(entryDate, monthFromDate(entryDate), responsible, customerKey, customerName, total, paymentMethod, note, now, now, token, token, token);
  statements.push(env.DB.prepare("UPDATE invoices SET collection_id=(SELECT id FROM collections WHERE transaction_token=?) WHERE transaction_token=?").bind(token, token));
  await env.DB.batch(statements);
  const created = await env.DB.prepare("SELECT id,invoice_id,delivery_note_id,amount FROM collections WHERE transaction_token=?").bind(token).first();
  await insertAudit(env, request, user, "INSERT", "direct_sales", created?.id, null, { ...created, customer_name: customerName, item_count: items.length });
  return json(created);
}

async function directSaleSnapshot(env, id) {
  const collection = await env.DB.prepare("SELECT * FROM collections WHERE id=? AND transaction_type='direct_cash'").bind(id).first();
  if (!collection) return null;
  const invoice = collection.invoice_id ? await invoiceWithItems(env, collection.invoice_id) : null;
  const deliveryNote = collection.delivery_note_id ? await deliveryNoteWithItems(env, collection.delivery_note_id) : null;
  const customer = collection.customer_id ? await env.DB.prepare("SELECT id,name,normalized_name,active,is_transient FROM customers WHERE id=?").bind(collection.customer_id).first() : null;
  return { collection, invoice, delivery_note: deliveryNote, customer };
}

async function directSaleDetails(env, user, id) {
  assertCanWrite(user);
  const snapshot = await directSaleSnapshot(env, id);
  if (!snapshot?.invoice || !snapshot?.delivery_note) throw new HttpError("عملية البيع النقدي غير مكتملة أو غير موجودة", 404);
  const noteItems = new Map(snapshot.delivery_note.items.map((item) => [String(item.id), item]));
  const editableItems = snapshot.invoice.items.length
    ? snapshot.invoice.items.map((item) => ({
      product_type: item.product_type,
      design_name: item.design_name,
      size_id: item.size_id,
      quantity_unit: item.quantity_unit,
      quantity_amount: item.quantity_amount,
      unit_price: item.unit_price,
      note: noteItems.get(String(item.delivery_note_item_id))?.note || null,
    }))
    : snapshot.delivery_note.items.map((item) => ({
      product_type: item.product_type,
      design_name: item.design_name,
      size_id: item.size_id,
      quantity_unit: item.quantity_unit,
      quantity_amount: item.quantity_amount,
      unit_price: snapshot.delivery_note.items.length === 1 && Number(item.quantity_amount) > 0
        ? Number(snapshot.invoice.subtotal || 0) / Number(item.quantity_amount)
        : 0,
      note: item.note || null,
    }));
  return json({
    id: snapshot.collection.id,
    entry_date: snapshot.collection.entry_date,
    responsible: snapshot.collection.responsible,
    customer_id: snapshot.customer?.active && !snapshot.customer?.is_transient ? snapshot.customer.id : null,
    manual_customer_name: snapshot.collection.client_name,
    save_customer: snapshot.customer?.active && !snapshot.customer?.is_transient ? 1 : 0,
    customer_is_transient: snapshot.customer?.is_transient ? 1 : 0,
    payment_method: snapshot.collection.payment_method,
    delivery_charge: snapshot.invoice.delivery_charge,
    note: snapshot.collection.note,
    invoice_id: snapshot.invoice.id,
    delivery_note_id: snapshot.delivery_note.id,
    items: editableItems,
  });
}

async function updateDirectSale(request, env, user, id) {
  assertCanWrite(user);
  const before = await directSaleSnapshot(env, id);
  if (!before?.invoice || !before?.delivery_note) throw new HttpError("عملية البيع النقدي غير مكتملة أو غير موجودة", 404);
  assertRecordNotArchived(before.collection, "entry_date");
  const payload = await readJson(request);
  const entryDate = parseDateValue(payload.entry_date) || new Date().toISOString().slice(0, 10);
  assertAccountingDate(entryDate, "تاريخ البيع النقدي");
  const responsible = selectedResponsible(payload.responsible);
  const paymentMethod = String(payload.payment_method || "").trim();
  const deliveryCharge = Number(payload.delivery_charge || 0);
  const note = String(payload.note || "").trim() || null;
  if (!paymentMethod) throw new HttpError("طريقة التحصيل مطلوبة", 400);
  if (!Number.isFinite(deliveryCharge) || deliveryCharge < 0) throw new HttpError("مصاريف النقل غير صحيحة", 400);

  const rawItems = Array.isArray(payload.items) ? payload.items : [];
  if (!rawItems.length) throw new HttpError("يجب إضافة صنف واحد على الأقل", 400);
  if (rawItems.length > 50) throw new HttpError("الحد الأقصى هو 50 صنفًا في الفاتورة الواحدة", 400);
  const items = [];
  for (let index = 0; index < rawItems.length; index += 1) {
    const raw = rawItems[index];
    const productType = ["كوبايات - علب", "غطيان"].includes(raw.product_type) ? raw.product_type : "";
    const designName = String(raw.design_name || "").trim().slice(0, 200);
    const sizeId = Number(raw.size_id || 0) || null;
    const quantityUnit = ["كيلو", "كرتونه"].includes(raw.quantity_unit) ? raw.quantity_unit : "كرتونه";
    const quantity = Number(raw.quantity_amount || 0);
    const unitPrice = Number(raw.unit_price || 0);
    if (!productType || !designName || !sizeId || quantity <= 0 || unitPrice < 0 || !Number.isFinite(quantity) || !Number.isFinite(unitPrice)) throw new HttpError(`بيانات الصنف ${index + 1} غير صحيحة`, 400);
    const size = await env.DB.prepare("SELECT id,name FROM product_sizes WHERE id=? AND active=1").bind(sizeId).first();
    if (!size) throw new HttpError(`المقاس غير صحيح في الصنف ${index + 1}`, 400);
    items.push({ line_no: index + 1, product_type: productType, design_id: null, design_name: designName, size_id: size.id, size_name: size.name, quantity_unit: quantityUnit, quantity_amount: quantity, unit_price: unitPrice, line_total: quantity * unitPrice, note: String(raw.note || "").trim() || null });
  }
  const subtotal = items.reduce((sum, item) => sum + item.line_total, 0);
  const total = subtotal + deliveryCharge;
  if (!(total > 0)) throw new HttpError("إجمالي البيع يجب أن يكون أكبر من صفر", 400);

  const statements = [];
  let customerId = Number(payload.customer_id || 0) || null;
  let customerName = "";
  if (customerId) {
    const customer = await env.DB.prepare("SELECT id,name FROM customers WHERE id=? AND active=1").bind(customerId).first();
    if (!customer) throw new HttpError("العميل غير صحيح", 400);
    customerName = customer.name;
  } else {
    customerName = normalizeCustomerName(payload.manual_customer_name);
    if (!customerName) throw new HttpError("اسم العميل مطلوب", 400);
    const saveCustomer = truthy(payload.save_customer);
    const normalKey = normalizedCustomerKey(customerName);
    const existing = saveCustomer ? await env.DB.prepare("SELECT id,name FROM customers WHERE normalized_name=?").bind(normalKey).first() : null;
    if (existing) {
      customerId = existing.id;
      customerName = existing.name;
    } else if (before.customer?.is_transient) {
      customerId = before.customer.id;
      const key = saveCustomer ? normalKey : before.customer.normalized_name;
      statements.push(env.DB.prepare("UPDATE customers SET name=?,normalized_name=?,active=?,is_transient=?,updated_at=? WHERE id=?").bind(customerName, key, saveCustomer ? 1 : 0, saveCustomer ? 0 : 1, nowIso(), customerId));
    } else {
      const key = saveCustomer ? normalKey : `${normalKey}#عابر#${crypto.randomUUID()}`;
      const created = await env.DB.prepare("INSERT INTO customers(name,normalized_name,active,is_transient,created_at,updated_at) VALUES(?,?,?,?,?,?)").bind(customerName, key, saveCustomer ? 1 : 0, saveCustomer ? 0 : 1, nowIso(), nowIso()).run();
      customerId = created.meta.last_row_id;
    }
  }

  const now = nowIso();
  statements.push(env.DB.prepare("DELETE FROM invoice_items WHERE invoice_id=?").bind(before.invoice.id));
  statements.push(env.DB.prepare("DELETE FROM cover_delivery_events WHERE delivery_note_id=?").bind(before.delivery_note.id));
  statements.push(env.DB.prepare("DELETE FROM delivery_note_items WHERE delivery_note_id=?").bind(before.delivery_note.id));
  statements.push(env.DB.prepare("UPDATE delivery_notes SET delivery_date=?,customer_id=?,customer_name=?,responsible=?,note=?,fulfillment_status='completed',updated_at=? WHERE id=?").bind(entryDate, customerId, customerName, responsible, note, now, before.delivery_note.id));
  for (const item of items) statements.push(env.DB.prepare(`INSERT INTO delivery_note_items(delivery_note_id,line_no,product_type,design_id,design_name,size_id,size_name,quantity_unit,quantity_amount,note)
    VALUES(?,?,?,?,?,?,?,?,?,?)`).bind(before.delivery_note.id, item.line_no, item.product_type, item.design_id, item.design_name, item.size_id, item.size_name, item.quantity_unit, item.quantity_amount, item.note));
  statements.push(env.DB.prepare("UPDATE invoices SET invoice_date=?,delivery_note_id=?,customer_id=?,customer_name=?,responsible=?,subtotal=?,serial_total=0,delivery_charge=?,total=?,note=?,payment_status='paid',updated_at=? WHERE id=?").bind(entryDate, before.delivery_note.id, customerId, customerName, responsible, subtotal, deliveryCharge, total, note, now, before.invoice.id));
  for (const item of items) statements.push(env.DB.prepare(`INSERT INTO invoice_items(invoice_id,delivery_note_item_id,line_no,product_type,design_id,design_name,size_id,size_name,quantity_unit,quantity_amount,supply_order_id,price_type,unit_price,line_total,serial_color_price,serial_colors_count,serial_total)
    VALUES(?,(SELECT id FROM delivery_note_items WHERE delivery_note_id=? AND line_no=?),?,?,?,?,?,?,?,?,NULL,'manual',?,?,0,0,0)`).bind(before.invoice.id, before.delivery_note.id, item.line_no, item.line_no, item.product_type, item.design_id, item.design_name, item.size_id, item.size_name, item.quantity_unit, item.quantity_amount, item.unit_price, item.line_total));
  statements.push(env.DB.prepare("UPDATE collections SET entry_date=?,month=?,responsible=?,customer_id=?,client_name=?,collection_type='بيع نقدي مباشر',collection_type_other=NULL,amount=?,payment_method=?,note=?,updated_at=? WHERE id=?").bind(entryDate, monthFromDate(entryDate), responsible, customerId, customerName, total, paymentMethod, note, now, id));
  await env.DB.batch(statements);
  const after = await directSaleSnapshot(env, id);
  await insertAudit(env, request, user, "UPDATE", "direct_sales", id, before, after);
  return json({ ok: true, id, invoice_id: before.invoice.id, delivery_note_id: before.delivery_note.id, amount: total });
}

async function deleteDirectSale(request, env, user, id) {
  assertCanWrite(user);
  const before = await directSaleSnapshot(env, id);
  if (!before?.invoice || !before?.delivery_note) throw new HttpError("عملية البيع النقدي غير مكتملة أو غير موجودة", 404);
  assertRecordNotArchived(before.collection, "entry_date");
  await env.DB.batch([
    env.DB.prepare("UPDATE invoices SET collection_id=NULL WHERE id=?").bind(before.invoice.id),
    env.DB.prepare("UPDATE collections SET invoice_id=NULL,delivery_note_id=NULL WHERE id=?").bind(id),
    env.DB.prepare("DELETE FROM invoice_items WHERE invoice_id=?").bind(before.invoice.id),
    env.DB.prepare("DELETE FROM invoices WHERE id=?").bind(before.invoice.id),
    env.DB.prepare("DELETE FROM cover_delivery_events WHERE delivery_note_id=?").bind(before.delivery_note.id),
    env.DB.prepare("DELETE FROM delivery_note_items WHERE delivery_note_id=?").bind(before.delivery_note.id),
    env.DB.prepare("DELETE FROM delivery_notes WHERE id=?").bind(before.delivery_note.id),
    env.DB.prepare("DELETE FROM collections WHERE id=?").bind(id),
  ]);
  await insertAudit(env, request, user, "DELETE", "direct_sales", id, before, null);
  return json({ ok: true, invoice_id: before.invoice.id, delivery_note_id: before.delivery_note.id });
}

async function createGift(request, env, user) {
  if (!["admin", "collector"].includes(effectiveRole(user))) throw new HttpError("ليس لديك صلاحية لتسجيل الهدية", 403);
  const payload = await readJson(request);
  const noteResponsible = selectedResponsible(payload.responsible);
  const entryDate = parseDateValue(payload.entry_date) || new Date().toISOString().slice(0, 10);
  assertAccountingDate(entryDate, "تاريخ الهدية");
  const userNote = String(payload.note || "").trim();
  const note = userNote ? `هدية / بضاعة مجانية - ${userNote}` : "هدية / بضاعة مجانية";
  const token = crypto.randomUUID();
  let customer = null;
  let customerKey = "";
  let customerName = "";
  const customerId = Number(payload.customer_id || 0) || null;
  if (customerId) {
    customer = await env.DB.prepare("SELECT id,name,normalized_name FROM customers WHERE id=? AND active=1").bind(customerId).first();
    if (!customer) throw new HttpError("العميل غير صحيح", 400);
    customerName = customer.name;
    customerKey = customer.normalized_name;
  } else {
    customerName = normalizeCustomerName(payload.manual_customer_name);
    if (!customerName) throw new HttpError("اسم العميل مطلوب", 400);
    const saveCustomer = truthy(payload.save_customer);
    const normalKey = normalizedCustomerKey(customerName);
    const existing = await env.DB.prepare("SELECT id,name,normalized_name FROM customers WHERE normalized_name=?").bind(normalKey).first();
    if (existing && saveCustomer) {
      customer = existing;
      customerName = existing.name;
      customerKey = existing.normalized_name;
    } else {
      customerKey = saveCustomer ? normalKey : `${normalKey}#هدية#${token}`;
    }
  }
  const rawItems = Array.isArray(payload.items) ? payload.items : [];
  if (!rawItems.length) throw new HttpError("يجب إضافة صنف واحد على الأقل", 400);
  const items = [];
  for (let index = 0; index < rawItems.length; index += 1) {
    const raw = rawItems[index];
    const productType = ["كوبايات - علب", "غطيان"].includes(raw.product_type) ? raw.product_type : "";
    const designId = Number(raw.design_id || 0) || null;
    const sizeId = Number(raw.size_id || 0) || null;
    const quantityUnit = ["كيلو", "كرتونه"].includes(raw.quantity_unit) ? raw.quantity_unit : "كرتونه";
    const quantity = Number(raw.quantity_amount || 0);
    if (!productType || !sizeId || !Number.isFinite(quantity) || quantity <= 0) throw new HttpError(`بيانات الصنف ${index + 1} غير صحيحة`, 400);
    const design = productType === "غطيان" ? { id: null, name: "" } : await env.DB.prepare("SELECT id,name FROM designs WHERE id=? AND active=1").bind(designId).first();
    const size = await env.DB.prepare("SELECT id,name FROM product_sizes WHERE id=? AND active=1").bind(sizeId).first();
    if (!design || !size) throw new HttpError(`التصميم أو المقاس غير صحيح في الصنف ${index + 1}`, 400);
    items.push({ line_no: index + 1, product_type: productType, design_id: design.id, design_name: design.name, size_id: size.id, size_name: size.name, quantity_unit: quantityUnit, quantity_amount: quantity, note: String(raw.note || "").trim() || null });
  }
  const now = nowIso();
  const statements = [];
  if (!customer) statements.push(env.DB.prepare("INSERT INTO customers(name,normalized_name,active,is_transient,created_at,updated_at) VALUES(?,?,?,?,?,?)")
    .bind(customerName, customerKey, truthy(payload.save_customer) ? 1 : 0, truthy(payload.save_customer) ? 0 : 1, now, now));
  statements.push(env.DB.prepare(`INSERT INTO delivery_notes(delivery_date,customer_id,customer_name,responsible,note,created_by,created_at,updated_at,transaction_type,transaction_token)
    VALUES(?,(SELECT id FROM customers WHERE normalized_name=?),?,?,?,?,?,?,'gift',?)`).bind(entryDate, customerKey, customerName, noteResponsible, note, user.id, now, now, token));
  for (const item of items) statements.push(env.DB.prepare(`INSERT INTO delivery_note_items(delivery_note_id,line_no,product_type,design_id,design_name,size_id,size_name,quantity_unit,quantity_amount,note)
    VALUES((SELECT id FROM delivery_notes WHERE transaction_token=?),?,?,?,?,?,?,?,?,?)`).bind(token, item.line_no, item.product_type, item.design_id, item.design_name, item.size_id, item.size_name, item.quantity_unit, item.quantity_amount, item.note));
  statements.push(env.DB.prepare(`INSERT INTO invoices(invoice_date,delivery_note_id,customer_id,customer_name,responsible,subtotal,delivery_charge,total,note,created_by,created_at,updated_at,transaction_type,payment_status,transaction_token)
    VALUES(?,(SELECT id FROM delivery_notes WHERE transaction_token=?),(SELECT id FROM customers WHERE normalized_name=?),?,?,0,0,0,?,?,?,?,'gift','not_applicable',?)`).bind(entryDate, token, customerKey, customerName, noteResponsible, note, user.id, now, now, token));
  for (const item of items) statements.push(env.DB.prepare(`INSERT INTO invoice_items(invoice_id,delivery_note_item_id,line_no,product_type,design_id,design_name,size_id,size_name,quantity_unit,quantity_amount,supply_order_id,price_type,unit_price,line_total)
    VALUES((SELECT id FROM invoices WHERE transaction_token=?),(SELECT id FROM delivery_note_items WHERE delivery_note_id=(SELECT id FROM delivery_notes WHERE transaction_token=?) AND line_no=?),?,?,?,?,?,?,?,?,NULL,'gift',0,0)`).bind(token, token, item.line_no, item.line_no, item.product_type, item.design_id, item.design_name, item.size_id, item.size_name, item.quantity_unit, item.quantity_amount));
  await env.DB.batch(statements);
  const created = await env.DB.prepare("SELECT id,delivery_note_id,total FROM invoices WHERE transaction_token=?").bind(token).first();
  await insertAudit(env, request, user, "INSERT", "gifts", created?.id, null, { ...created, customer_name: customerName, item_count: items.length });
  return json({ invoice_id: created?.id, delivery_note_id: created?.delivery_note_id, total: 0 });
}

async function createCollection(request, env, user) {
  assertCanWrite(user, { allowCollector: true });
  const data = await applyCollectionCustody(env, await applyCustomer(env, collectionData(await readJson(request))));
  validateCollection(data);
  assertAccountingDate(data.entry_date, "تاريخ التحصيل");
  const now = nowIso();
  const result = await env.DB.prepare(
    `INSERT INTO collections(entry_date, month, responsible, customer_id, client_name, collection_type, collection_type_other, amount, payment_method, note, created_at, updated_at)
     VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(data.entry_date, data.month, data.responsible, data.customer_id, data.client_name, data.collection_type, data.collection_type_other, data.amount, data.payment_method, data.note, now, now).run();
  await insertAudit(env, request, user, "INSERT", "collections", result.meta.last_row_id, null, data);
  return json({ id: result.meta.last_row_id });
}

async function updateCollection(request, env, user, id) {
  assertCanWrite(user);
  const before = await env.DB.prepare("SELECT * FROM collections WHERE id = ?").bind(id).first();
  if (!before) throw new HttpError("Record not found", 404);
  if (before.transaction_type === "direct_cash") throw new HttpError("استخدم نموذج البيع النقدي المباشر لتعديل هذه العملية", 409);
  assertRecordNotArchived(before, "entry_date");
  const data = await applyCollectionCustody(env, await applyCustomer(env, collectionData(await readJson(request))));
  validateCollection(data);
  assertAccountingDate(data.entry_date, "تاريخ التحصيل");
  await env.DB.prepare(
    `UPDATE collections
     SET entry_date=?, month=?, responsible=?, customer_id=?, client_name=?, collection_type=?, collection_type_other=?, amount=?, payment_method=?, note=?, updated_at=?
     WHERE id=?`
  ).bind(data.entry_date, data.month, data.responsible, data.customer_id, data.client_name, data.collection_type, data.collection_type_other, data.amount, data.payment_method, data.note, nowIso(), id).run();
  await insertAudit(env, request, user, "UPDATE", "collections", id, before, data);
  return json({ ok: true });
}

async function listExpenses(env, url) {
  const { where, binds } = filters(url, "expenses");
  const result = await env.DB.prepare(`SELECT * FROM expenses ${where} ORDER BY COALESCE(entry_date, '') DESC, id DESC LIMIT ?`)
    .bind(...binds)
    .all();
  return json({ items: result.results });
}

async function createExpense(request, env, user) {
  assertCanWrite(user);
  const data = await applyExpenseAccount(env, expenseData(await readJson(request)));
  validateExpense(data);
  const now = nowIso();
  const result = await env.DB.prepare(
    `INSERT INTO expenses(entry_date, month, expense_type, expense_account_id, expense_code, expense_name, expense_category, description, amount, payment_method, deducted_from_treasury, note, created_at, updated_at)
     VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(data.entry_date, data.month, data.expense_type, data.expense_account_id, data.expense_code, data.expense_name, data.expense_category, data.description, data.amount, data.payment_method, data.deducted_from_treasury, data.note, now, now).run();
  await insertAudit(env, request, user, "INSERT", "expenses", result.meta.last_row_id, null, data);
  return json({ id: result.meta.last_row_id });
}

async function updateExpense(request, env, user, id) {
  assertCanWrite(user);
  const before = await env.DB.prepare("SELECT * FROM expenses WHERE id = ?").bind(id).first();
  if (!before) throw new HttpError("Record not found", 404);
  const data = await applyExpenseAccount(env, expenseData(await readJson(request)));
  validateExpense(data);
  await env.DB.prepare(
    `UPDATE expenses
     SET entry_date=?, month=?, expense_type=?, expense_account_id=?, expense_code=?, expense_name=?, expense_category=?, description=?, amount=?, payment_method=?, deducted_from_treasury=?, note=?, updated_at=?
     WHERE id=?`
  ).bind(data.entry_date, data.month, data.expense_type, data.expense_account_id, data.expense_code, data.expense_name, data.expense_category, data.description, data.amount, data.payment_method, data.deducted_from_treasury, data.note, nowIso(), id).run();
  await insertAudit(env, request, user, "UPDATE", "expenses", id, before, data);
  return json({ ok: true });
}

async function deleteRecord(env, user, tableName, entity, id) {
  assertCanWrite(user);
  const before = await env.DB.prepare(`SELECT * FROM ${tableName} WHERE id = ?`).bind(id).first();
  if (!before) throw new HttpError("Record not found", 404);
  if (tableName === "collections" && before.transaction_type === "direct_cash") throw new HttpError("استخدم حذف البيع النقدي المباشر لحذف العملية المترابطة", 409);
  if (tableName === "collections") assertRecordNotArchived(before, "entry_date");
  if (tableName === "supply_orders" && (!before.order_date || before.order_date < ACCOUNTING_START_DATE)) {
    throw new HttpError("أمر التوريد القديم يظل متاحًا للاستخدام والتعديل ولا يمكن حذفه", 409);
  }
  await env.DB.prepare(`DELETE FROM ${tableName} WHERE id = ?`).bind(id).run();
  await insertAudit(env, null, user, "DELETE", tableName, id, before, null);
  return json({ ok: true });
}

async function paymentMethods(env) {
  const result = await env.DB.prepare("SELECT * FROM payment_methods WHERE active = 1 ORDER BY name").all();
  return json({ items: result.results });
}

async function expenseAccounts(env) {
  const result = await env.DB.prepare("SELECT id, category, code, name FROM expense_accounts WHERE active = 1 ORDER BY category DESC, CAST(code AS INTEGER)").all();
  return json({ items: result.results });
}

async function createPaymentMethod(request, env, user) {
  assertCanWrite(user);
  const payload = await readJson(request);
  const name = String(payload.name || "").trim();
  if (!name) throw new HttpError("اسم طريقة الدفع مطلوب", 400);
  const result = await env.DB.prepare("INSERT OR IGNORE INTO payment_methods(name, note, active, created_at) VALUES(?, ?, 1, ?)")
    .bind(name, payload.note || null, nowIso())
    .run();
  await insertAudit(env, request, user, "INSERT", "payment_methods", result.meta.last_row_id || null, null, { name, note: payload.note || null });
  return json({ ok: true });
}

function reportDates(url) {
  return {
    dateFrom: parseDateValue(url.searchParams.get("date_from")) || "0000-01-01",
    dateTo: parseDateValue(url.searchParams.get("date_to")) || "9999-12-31",
  };
}

async function collectionReportData(env, url) {
  const { dateFrom, dateTo } = reportDates(url);
  const customerId = Number(url.searchParams.get("customer_id") || 0) || null;
  const responsible = String(url.searchParams.get("responsible") || "").trim();
  const collectionType = String(url.searchParams.get("collection_type") || "").trim();
  const filters = ["COALESCE(entry_date, '') >= ?", "COALESCE(entry_date, '') <= ?"];
  const binds = [dateFrom, dateTo];
  if (customerId) {
    filters.push("customer_id = ?");
    binds.push(customerId);
  }
  if (responsible) {
    filters.push("responsible = ?");
    binds.push(responsible);
  }
  if (collectionType) {
    filters.push("collection_type = ?");
    binds.push(collectionType);
  }
  const whereSql = filters.join(" AND ");
  const items = await env.DB.prepare(
    `SELECT id, entry_date, month, responsible, customer_id, client_name, collection_type, amount, payment_method, note
     FROM collections
     WHERE ${whereSql}
     ORDER BY entry_date, id`
  ).bind(...binds).all();
  const totals = await env.DB.prepare(
    `SELECT COALESCE(client_name, 'غير محدد') AS client_name,
            COALESCE(collection_type, 'غير محدد') AS collection_type,
            COALESCE(responsible, 'غير محدد') AS responsible,
            SUM(amount) AS total,
            COUNT(*) AS count
     FROM collections
     WHERE ${whereSql}
     GROUP BY client_name, collection_type, responsible
     ORDER BY total DESC, client_name, collection_type, responsible`
  ).bind(...binds).all();
  const totalAmount = items.results.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  return { date_from: dateFrom, date_to: dateTo, customer_id: customerId, responsible, collection_type: collectionType, total: totalAmount, items: items.results, totals: totals.results };
}

async function collectionReport(env, url) {
  return json(await collectionReportData(env, url));
}

async function collectionReportXlsx(env, url) {
  const data = await collectionReportData(env, url);
  const file = collectionXlsx(data);
  return new Response(file, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="collections-${data.date_from}-to-${data.date_to}.xlsx"`,
    },
  });
}

async function expenseReportData(env, url) {
  const { dateFrom, dateTo } = reportDates(url);
  const category = String(url.searchParams.get("expense_type") || "").trim();
  const codes = url.searchParams.getAll("code").map((code) => String(code || "").trim()).filter(Boolean);
  const filters = ["COALESCE(entry_date, '') >= ?", "COALESCE(entry_date, '') <= ?"];
  const binds = [dateFrom, dateTo];
  if (category) {
    filters.push("expense_category = ?");
    binds.push(category);
  }
  if (codes.length) {
    filters.push(`expense_code IN (${codes.map(() => "?").join(",")})`);
    binds.push(...codes);
  }
  const whereSql = filters.join(" AND ");
  const items = await env.DB.prepare(
    `SELECT id, entry_date, month, expense_type, expense_category, expense_code, expense_name, description, amount, payment_method, deducted_from_treasury, note
     FROM expenses
     WHERE ${whereSql}
     ORDER BY entry_date, id`
  ).bind(...binds).all();
  const totals = await env.DB.prepare(
    `SELECT COALESCE(expense_category, 'غير محدد') AS expense_category,
            COALESCE(expense_code, '') AS expense_code,
            COALESCE(expense_name, description, 'غير محدد') AS expense_name,
            SUM(amount) AS total,
            COUNT(*) AS count
     FROM expenses
     WHERE ${whereSql}
     GROUP BY expense_category, expense_code, expense_name
     ORDER BY expense_category, CAST(expense_code AS INTEGER), expense_name`
  ).bind(...binds).all();
  const totalAmount = items.results.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  return { date_from: dateFrom, date_to: dateTo, expense_type: category, codes, total: totalAmount, items: items.results, totals: totals.results };
}

async function expenseReport(env, url) {
  return json(await expenseReportData(env, url));
}

async function expenseReportXlsx(env, url) {
  const data = await expenseReportData(env, url);
  const file = expenseXlsx(data);
  return new Response(file, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="expenses-${data.date_from}-to-${data.date_to}.xlsx"`,
    },
  });
}

async function responsibleMonthlyReport(env) {
  const result = await env.DB.prepare(
    `WITH months(m) AS (VALUES (1),(2),(3),(4),(5),(6),(7),(8),(9),(10),(11),(12))
     SELECT m AS month,
       COALESCE((SELECT SUM(amount) FROM collections WHERE month=m AND responsible='ا/ نورا السيد'),0) AS noura,
       COALESCE((SELECT SUM(amount) FROM collections WHERE month=m AND responsible='ا/ محمد حسن'),0) AS mohamed_hassan,
       COALESCE((SELECT SUM(amount) FROM collections WHERE month=m AND responsible='الشركة المصرية'),0) AS egyptian,
       COALESCE((SELECT SUM(amount) FROM collections WHERE month=m AND responsible='المصرية 2'),0) AS egyptian_2,
       COALESCE((SELECT SUM(amount) FROM collections WHERE month=m),0) AS total
     FROM months
     ORDER BY m`
  ).all();
  return json({ items: result.results });
}

function expenseXlsx(data) {
  const { rows, merges } = expenseSheetRows(data);
  return reportXlsx("تقرير المصروفات", rows, merges);
}

function collectionXlsx(data) {
  const { rows, merges } = collectionSheetRows(data);
  return reportXlsx("تقرير التحصيلات", rows, merges);
}

async function xlsxBrandLogo(env) {
  try {
    const response = await env.ASSETS.fetch(new Request("https://assets.local/epc-logo.png"));
    return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

function reportXlsx(title, rows, merges, options = {}) {
  const branded = options.brandLogo instanceof Uint8Array && options.brandLogo.length > 0;
  const files = {
    "[Content_Types].xml": contentTypesXml(branded),
    "_rels/.rels": rootRelsXml(),
    "docProps/core.xml": corePropsXml(title),
    "docProps/app.xml": appPropsXml(),
    "xl/workbook.xml": workbookXml(title),
    "xl/_rels/workbook.xml.rels": workbookRelsXml(),
    "xl/styles.xml": workbookStylesXml(),
    "xl/worksheets/sheet1.xml": worksheetXml(rows, merges, branded, options),
  };
  if (branded) {
    files["xl/media/image1.png"] = options.brandLogo;
    files["xl/drawings/drawing1.xml"] = drawingXml(options.logoColumn || 0);
    files["xl/drawings/_rels/drawing1.xml.rels"] = drawingRelsXml();
    files["xl/worksheets/_rels/sheet1.xml.rels"] = worksheetRelsXml();
  }
  return zipStore(files);
}

function xlsxDownload(file, filename) {
  return new Response(file, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${filename}"`,
    },
  });
}

function documentSheetRows(title, pairs) {
  const rows = [];
  const addRow = (values, style = "normal", mergeAcross = 0) => rows.push({ values, style, mergeAcross });
  addRow([title], "title", 4);
  addRow(["البند", "القيمة", "", ""], "header");
  pairs.forEach(([label, value]) => addRow([label, value, "", ""]));
  return normalizeSheetRows(rows);
}

function normalizeSheetRows(sourceRows) {
  const merges = [];
  const rows = sourceRows.map((row, index) => {
    if (row.mergeAcross > 1) merges.push(`A${index + 1}:${columnName(row.mergeAcross)}${index + 1}`);
    return { values: row.values, style: row.style || "normal" };
  });
  return { rows, merges };
}

function collectionSheetRows(data) {
  const period = `${data.date_from === "0000-01-01" ? "البداية" : data.date_from} - ${data.date_to === "9999-12-31" ? "النهاية" : data.date_to}`;
  const filters = [
    data.responsible ? `المسؤول: ${data.responsible}` : "كل المسؤولين",
    data.collection_type ? `نوع التحصيل: ${data.collection_type}` : "كل الأنواع",
  ].join(" / ");
  const rows = [];
  const merges = [];
  const addRow = (values, style = "normal", mergeAcross = 0) => {
    const rowNumber = rows.length + 1;
    rows.push({ values, style });
    if (mergeAcross > 1) merges.push(`A${rowNumber}:${columnName(mergeAcross)}${rowNumber}`);
  };

  addRow(["تقرير التحصيلات"], "title", 5);
  addRow(["الفترة", period, "الفلاتر", filters, "الإجمالي", data.total], "meta");
  addRow(["", "", "", "", ""], "normal");
  addRow(["العميل", "نوع التحصيل", "المسؤول", "عدد التحصيلات", "الإجمالي"], "header");
  data.totals.forEach((item) => {
    addRow([
      item.client_name || "",
      item.collection_type || "",
      item.responsible || "",
      item.count || 0,
      item.total || 0,
    ], "normal");
  });
  if (!data.totals.length) {
    addRow(["لا توجد تحصيلات مطابقة للفلاتر"], "normal", 5);
  }
  return { rows, merges };
}

function expenseSheetRows(data) {
  const groups = new Map();
  data.totals.forEach((item) => {
    const category = item.expense_category || "غير محدد";
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(item);
  });
  const period = `${data.date_from === "0000-01-01" ? "البداية" : data.date_from} - ${data.date_to === "9999-12-31" ? "النهاية" : data.date_to}`;
  const typeLabel = data.expense_type || "كل الأنواع";
  const selectedCodes = data.codes.length ? data.codes.join("، ") : "كل الأكواد";
  const rows = [];
  const merges = [];
  const addRow = (values, style = "normal", mergeAcross = 0) => {
    const rowNumber = rows.length + 1;
    rows.push({ values, style });
    if (mergeAcross > 1) merges.push(`A${rowNumber}:${columnName(mergeAcross)}${rowNumber}`);
  };

  addRow(["تقرير المصروفات"], "title", 4);
  addRow(["الفترة", period, "النوع", typeLabel], "meta");
  addRow(["الأكواد", selectedCodes, "الإجمالي", data.total], "meta");
  addRow(["", "", "", ""], "normal");

  groups.forEach((items, category) => {
    const categoryTotal = items.reduce((sum, item) => sum + Number(item.total || 0), 0);
    addRow([category], "section", 4);
    addRow(["رقم المصروف", "اسم المصروف", "عدد العمليات", "القيمة"], "header");
    items.forEach((item) => {
      addRow([
        item.expense_code || "",
        item.expense_name || "",
        item.count || 0,
        item.total || 0,
      ], "normal");
    });
    addRow(["", "إجمالي", "", categoryTotal], "total");
    addRow(["", "", "", ""], "normal");
  });

  if (!groups.size) {
    addRow(["لا توجد مصروفات مطابقة للفلاتر"], "normal", 4);
  }

  return { rows, merges };
}

function worksheetXml(rows, merges, branded = false, options = {}) {
  const styleIds = { normal: 0, title: 1, section: 2, header: 3, meta: 4, total: 5, brand: 6, statementTitle:7, statementInfo:8, statementHeader:9, statementRow:10, statementTotal:11, statementWords:12 };
  const columns=options.statementLayout
    ? '<col min="1" max="1" width="7" customWidth="1"/><col min="2" max="2" width="14" customWidth="1"/><col min="3" max="3" width="42" customWidth="1"/><col min="4" max="4" width="18" customWidth="1"/><col min="5" max="8" width="16" customWidth="1"/><col min="9" max="9" width="28" customWidth="1"/>'
    : '<col min="1" max="1" width="22" customWidth="1"/><col min="2" max="2" width="34" customWidth="1"/><col min="3" max="3" width="20" customWidth="1"/><col min="4" max="4" width="18" customWidth="1"/><col min="5" max="5" width="18" customWidth="1"/><col min="6" max="6" width="18" customWidth="1"/>';
  return `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetPr>${options.statementLayout?'<pageSetUpPr fitToPage="1"/>':''}</sheetPr>
  <sheetViews><sheetView rightToLeft="1" showGridLines="0" workbookViewId="0"/></sheetViews>
  <cols>${columns}</cols>
  <sheetData>
${rows.map((row, index) => xlsxRow(row, index + 1, styleIds[row.style] ?? 0)).join("\n")}
  </sheetData>
  ${merges.length ? `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells>` : ""}
  <pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>
  ${options.statementLayout?'<pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/>':''}
  ${branded ? '<drawing r:id="rId1"/>' : ""}
</worksheet>`;
}

function xlsxRow(row, rowNumber, styleId) {
  const heights={brand:62,statementTitle:30,statementHeader:28,statementRow:23,statementTotal:26,statementWords:30};
  const height = heights[row.style] ? ` ht="${heights[row.style]}" customHeight="1"` : "";
  return `    <row r="${rowNumber}"${height}>${row.values.map((value, index) => xlsxCell(value, `${columnName(index + 1)}${rowNumber}`, styleId)).join("")}</row>`;
}

function xlsxCell(value, ref, styleId) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return `<c r="${ref}" s="${styleId}"><v>${value}</v></c>`;
  }
  return `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t>${xmlEscape(value)}</t></is></c>`;
}

function columnName(index) {
  let name = "";
  let n = index;
  while (n > 0) {
    const remainder = (n - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function contentTypesXml(branded = false) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${branded ? '<Default Extension="png" ContentType="image/png"/>' : ""}
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${branded ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : ""}
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;
}

function rootRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;
}

function workbookXml(sheetName = "تقرير") {
  const safeSheetName = String(sheetName || "تقرير").replace(/[\[\]\*\?\/\\:]/g, " ").slice(0, 31) || "تقرير";
  return `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <workbookViews><workbookView xWindow="0" yWindow="0" windowWidth="16384" windowHeight="8192"/></workbookViews>
  <sheets><sheet name="${xmlEscape(safeSheetName)}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;
}

function workbookRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
}

function workbookStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="16"/><name val="Arial"/></font><font><b/><sz val="12"/><name val="Arial"/></font><font><b/><sz val="15"/><name val="Arial"/><color rgb="FF111827"/></font></fonts>
  <fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9EAF7"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE2F0D9"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill></fills>
  <borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFA6A6A6"/></left><right style="thin"><color rgb="FFA6A6A6"/></right><top style="thin"><color rgb="FFA6A6A6"/></top><bottom style="thin"><color rgb="FFA6A6A6"/></bottom><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="13">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="4" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="4" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="4" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
}

function worksheetRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>
</Relationships>`;
}

function drawingRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>
</Relationships>`;
}

function drawingXml(column) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <xdr:oneCellAnchor>
    <xdr:from><xdr:col>${column}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
    <xdr:ext cx="685800" cy="762000"/>
    <xdr:pic>
      <xdr:nvPicPr><xdr:cNvPr id="1" name="EPC Logo"/><xdr:cNvPicPr/></xdr:nvPicPr>
      <xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>
      <xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="685800" cy="762000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>
    </xdr:pic>
    <xdr:clientData/>
  </xdr:oneCellAnchor>
</xdr:wsDr>`;
}

function corePropsXml(title = "تقرير") {
  return `<?xml version="1.0" encoding="UTF-8"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${xmlEscape(title)}</dc:title>
  <dc:creator>تحصيلات</dc:creator>
  <cp:lastModifiedBy>تحصيلات</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${xmlEscape(nowIso())}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${xmlEscape(nowIso())}</dcterms:modified>
</cp:coreProperties>`;
}

function appPropsXml() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>Microsoft Excel</Application>
</Properties>`;
}

function zipStore(files) {
  const encoder = new TextEncoder();
  const entries = Object.entries(files).map(([name, content]) => {
    const nameBytes = encoder.encode(name);
    const data = typeof content === "string" ? encoder.encode(content) : content;
    return { name, nameBytes, data, crc: crc32(data) };
  });
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  entries.forEach((entry) => {
    const local = zipLocalHeader(entry);
    localParts.push(local, entry.data);
    centralParts.push(zipCentralHeader(entry, offset));
    offset += local.length + entry.data.length;
  });
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = zipEndRecord(entries.length, centralSize, offset);
  return concatBytes([...localParts, ...centralParts, end]);
}

function zipLocalHeader(entry) {
  const header = new Uint8Array(30 + entry.nameBytes.length);
  const view = new DataView(header.buffer);
  const { time, date } = zipDosTimestamp();
  view.setUint32(0, 0x04034b50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 0x0800, true);
  view.setUint16(8, 0, true);
  view.setUint16(10, time, true);
  view.setUint16(12, date, true);
  view.setUint32(14, entry.crc, true);
  view.setUint32(18, entry.data.length, true);
  view.setUint32(22, entry.data.length, true);
  view.setUint16(26, entry.nameBytes.length, true);
  header.set(entry.nameBytes, 30);
  return header;
}

function zipCentralHeader(entry, offset) {
  const header = new Uint8Array(46 + entry.nameBytes.length);
  const view = new DataView(header.buffer);
  const { time, date } = zipDosTimestamp();
  view.setUint32(0, 0x02014b50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 20, true);
  view.setUint16(8, 0x0800, true);
  view.setUint16(10, 0, true);
  view.setUint16(12, time, true);
  view.setUint16(14, date, true);
  view.setUint32(16, entry.crc, true);
  view.setUint32(20, entry.data.length, true);
  view.setUint32(24, entry.data.length, true);
  view.setUint16(28, entry.nameBytes.length, true);
  view.setUint32(42, offset, true);
  header.set(entry.nameBytes, 46);
  return header;
}

function zipEndRecord(count, centralSize, centralOffset) {
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, count, true);
  view.setUint16(10, count, true);
  view.setUint32(12, centralSize, true);
  view.setUint32(16, centralOffset, true);
  return end;
}

function zipDosTimestamp() {
  const date = new Date();
  const year = Math.max(date.getFullYear(), 1980);
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

function concatBytes(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  parts.forEach((part) => {
    out.set(part, offset);
    offset += part.length;
  });
  return out;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function xmlEscape(value) {
  return String(value ?? "").replace(/[<>&'"]/g, (char) => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    "'": "&apos;",
    '"': "&quot;",
  })[char]);
}

function transferData(payload) {
  return {
    entry_date: parseDateValue(payload.entry_date) || new Date().toISOString().slice(0, 10),
    source_method: String(payload.source_method || "").trim(),
    target_method: String(payload.target_method || "").trim(),
    source_custody_holder: String(payload.source_custody_holder || "").trim(),
    target_custody_holder: String(payload.target_custody_holder || "").trim(),
    amount: Number(payload.amount || 0),
    note: String(payload.note || "").trim() || null,
  };
}

function validateTransfer(data) {
  if (!data.source_method) throw new HttpError("طريقة الدفع المصدر مطلوبة", 400);
  if (!data.target_method) throw new HttpError("طريقة الدفع الهدف مطلوبة", 400);
  if (data.source_method === data.target_method) throw new HttpError("لا يمكن التوسيط لنفس طريقة الدفع", 400);
  if (!Number.isFinite(data.amount) || data.amount <= 0) throw new HttpError("قيمة التوسيط يجب أن تكون أكبر من صفر", 400);
}

async function listTransfers(env) {
  const result = await env.DB.prepare(
    `SELECT transfers.*, users.display_name AS created_by_name
     FROM transfers
     LEFT JOIN users ON users.id = transfers.created_by
     ORDER BY COALESCE(entry_date, '') DESC, id DESC
     LIMIT 500`
  ).all();
  return json({ items: result.results });
}

async function createTransfer(request, env, user) {
  assertCanWrite(user);
  const data = await applyTransferCustody(env, transferData(await readJson(request)));
  validateTransfer(data);
  const available = await methodBalance(env, data.source_method);
  if (data.amount > available) {
    throw new HttpError(`الرصيد المتاح في المصدر ${available} ولا يكفي للتوسيط`, 400);
  }
  const result = await env.DB.prepare(
    `INSERT INTO transfers(entry_date, source_method, target_method, amount, note, created_by, created_at)
     VALUES(?, ?, ?, ?, ?, ?, ?)`
  ).bind(data.entry_date, data.source_method, data.target_method, data.amount, data.note, user.id, nowIso()).run();
  await insertAudit(env, request, user, "INSERT", "transfers", result.meta.last_row_id, null, data);
  return json({ id: result.meta.last_row_id });
}

async function updateTransfer(request, env, user, id) {
  assertCanWrite(user);
  const before = await env.DB.prepare("SELECT * FROM transfers WHERE id = ?").bind(id).first();
  if (!before) throw new HttpError("Record not found", 404);
  const data = await applyTransferCustody(env, transferData(await readJson(request)));
  validateTransfer(data);
  const currentSourceBalance = await methodBalance(env, data.source_method);
  const available = currentSourceBalance
    + (before.source_method === data.source_method ? Number(before.amount || 0) : 0)
    - (before.target_method === data.source_method ? Number(before.amount || 0) : 0);
  if (data.amount > available) {
    throw new HttpError(`الرصيد المتاح في المصدر ${available} ولا يكفي للتوسيط`, 400);
  }
  await env.DB.prepare(
    `UPDATE transfers
     SET entry_date=?, source_method=?, target_method=?, amount=?, note=?
     WHERE id=?`
  ).bind(data.entry_date, data.source_method, data.target_method, data.amount, data.note, id).run();
  await insertAudit(env, request, user, "UPDATE", "transfers", id, before, data);
  return json({ ok: true });
}

async function auditLog(env, user) {
  if (!["admin", "viewer"].includes(effectiveRole(user))) throw new HttpError("Admins and viewers only", 403);
  const result = await env.DB.prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 300").all();
  return json({ items: result.results });
}

async function backup(env, user) {
  if (!user) throw new HttpError("Authentication required", 401);
  const tables = {};
  const backupTables = ["users", "payment_methods", "expense_accounts", "customers", "custody_holders", "designs", "product_sizes", "materials", "collections", "expenses", "transfers", "supply_orders", "delivery_notes", "delivery_note_items", "cover_delivery_events", "invoices", "invoice_items", "sales_returns", "sales_return_items", "customer_discounts", "audit_logs"];
  for (const table of backupTables) {
    const result = await env.DB.prepare(`SELECT * FROM ${table} ORDER BY id`).all();
    tables[table] = result.results.map((row) => {
      if (table !== "users") return row;
      const copy = { ...row };
      delete copy.password_hash;
      return copy;
    });
  }
  tables.customer_opening_balances = (await env.DB.prepare("SELECT * FROM customer_opening_balances ORDER BY customer_id").all()).results;
  return json({
    exported_at: nowIso(),
    format: "tahsilat-d1-json-v1",
    note: "Password hashes and sessions are intentionally excluded from browser backups.",
    tables,
  });
}

async function users(env, user) {
  if (!["admin", "viewer"].includes(effectiveRole(user))) throw new HttpError("Admins and viewers only", 403);
  const result = await env.DB.prepare("SELECT id, username, display_name, role, active, created_at FROM users ORDER BY username").all();
  return json({ items: result.results });
}

async function createUser(request, env, user) {
  if (user.role !== "admin") throw new HttpError("Admins only", 403);
  const payload = await readJson(request);
  const username = String(payload.username || "").trim().toLowerCase();
  const displayName = String(payload.display_name || username).trim();
  const role = ["admin", "collector", "planner", "invoice_issuer", "viewer"].includes(payload.role) ? payload.role : "collector";
  const password = String(payload.password || "");
  if (!username || password.length < 8) throw new HttpError("اسم المستخدم مطلوب وكلمة المرور 8 أحرف على الأقل", 400);
  const hash = await hashPassword(password);
  const result = await env.DB.prepare(
    "INSERT INTO users(username, display_name, password_hash, role, active, created_at) VALUES(?, ?, ?, ?, 1, ?)"
  ).bind(username, displayName, hash, role, nowIso()).run();
  await insertAudit(env, request, user, "INSERT", "users", result.meta.last_row_id, null, { username, displayName, role });
  return json({ id: result.meta.last_row_id });
}

function assertCanWrite(user, { allowCollector = false } = {}) {
  const role = effectiveRole(user);
  if (role !== "admin" && !(allowCollector && role === "collector")) {
    throw new HttpError("ليس لديك صلاحية للتعديل", 403);
  }
}

async function insertAudit(env, request, user, action, tableName, recordId, beforeData, afterData) {
  await env.DB.prepare(
    `INSERT INTO audit_logs(user_id, username, action, table_name, record_id, before_data, after_data, ip_address, user_agent, created_at)
     VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    user?.id || null,
    user?.username || "system",
    action,
    tableName,
    recordId,
    beforeData ? JSON.stringify(beforeData) : null,
    afterData ? JSON.stringify(afterData) : null,
    request ? clientIp(request) : "",
    request ? request.headers.get("user-agent") || "" : "",
    nowIso()
  ).run();
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt);
  return `pbkdf2$${PASSWORD_ITERATIONS}$${toBase64(salt)}$${toBase64(hash)}`;
}

async function verifyPassword(password, encoded) {
  const parts = String(encoded || "").split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  const salt = fromBase64(parts[2]);
  const expected = fromBase64(parts[3]);
  const actual = await pbkdf2(password, salt, iterations);
  return timingSafeEqual(actual, expected);
}

async function pbkdf2(password, salt, iterations = PASSWORD_ITERATIONS) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256
  );
  return new Uint8Array(bits);
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

function toBase64(bytes) {
  let binary = "";
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)));
  return btoa(binary);
}

function fromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

class HttpError extends Error {
  constructor(message, status = 500) {
    super(message);
    this.status = status;
  }
}
