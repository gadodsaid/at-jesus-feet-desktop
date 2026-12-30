// Supabase Edge Function: at-jesus-feet-reply-push
// وسيط إرسال الإشعارات الفورية لكل «عند قدمي يسوع» (نسختا الكنائس):
// إشعار الراعي العام/لخدمة/الخاص، ردّ الراعي، الإشعار التجريبي للراعي،
// ردّ العضو على الإشعار، وردّ العضو على المناسبة. مفتاح OneSignal REST
// يُضبط مرة واحدة سرًا هنا، فلا يلصق أي راعٍ مستقبِل مفتاحًا على جهازه.
// النشر مرة واحدة على مشروع Supabase نفسه:
//   supabase functions deploy at-jesus-feet-reply-push
//   supabase secrets set ONESIGNAL_REST_API_KEY=<OneSignal REST API key>
// SUPABASE_URL وSUPABASE_SERVICE_ROLE_KEY يوفّرهما Supabase تلقائيًا للدالة.
// لا يوضع أي مفتاح سري في هذا الملف أو في بيانات التطبيق المتزامنة.
//
// التحقق خادمي من قاعدة البيانات لا من العميل: العميل يرسل rowId وrequestId
// فقط، والدالة تقرأ صف الكنيسة، وتتحقق أن طلب الإشعار والمصدر (الإشعار/الرد/
// ردّ المناسبة) موجودان فعلًا، وتأخذ النص من القاعدة، وتحسب المستلمين بنفسها:
// الخاص برقم تعريف الشخص داخل كنيسته، والعام/الخدمة بوسمي الكنيسة والخدمة،
// والتجريبي وردّ العضو إلى الراعي برقم تعريف الراعي داخل كنيسته.
// منع التكرار: طلب مُرسل يُعاد كـ duplicate بلا إرسال جديد، ومطالبة (claim)
// بمهلة قبل الإرسال تمنع إرسالين متزامنين من جهازين، وعدد المستلمين الحقيقي
// من OneSignal يُحفظ مع الطلب، وصفر مستلمين فشل ظاهر لا نجاح.
declare const Deno: any;

const ONESIGNAL_APP_ID = "3ff4f560-d425-4529-8902-74e48b778537";
const CLAIM_LEASE_MS = 120000;
const MONTHS_AR = ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"];
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

// وسم الخدمة نفسه في العميل (app.js: serviceTag) حتى تطابق الفلاتر الوسوم المربوطة
export function serviceTag(svc: unknown): string {
  let h = 0;
  const str = String(svc);
  for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  return "service_" + (h >>> 0).toString(36);
}

function cleanUrl(v: unknown, rowId: string): string {
  try {
    const u = new URL(String(v || ""));
    if (u.protocol === "https:" && u.pathname.includes("at-jesus-feet")) return u.toString();
  } catch (_) { /* fallback below */ }
  return rowId.startsWith("ajf-church-")
    ? "https://gadodsaid.github.io/at-jesus-feet-churches/"
    : "https://gadodsaid.github.io/at-jesus-feet/";
}

function dateLabel(iso: string): string {
  const parts = String(iso || "").split("-").map(Number);
  if (parts.length !== 3 || !MONTHS_AR[parts[1] - 1]) return String(iso || "");
  return "الأحد " + parts[2] + " " + MONTHS_AR[parts[1] - 1] + " " + parts[0];
}

type Resolved =
  | { ok: true; text: string; externalIds?: string[]; filters?: unknown[] }
  | { ok: false; reason: string; status: number; detail?: string };

function fail(reason: string, status: number, detail?: string): Resolved {
  return { ok: false, reason, status, detail };
}

// يحسب النص والمستلمين من بيانات القاعدة وحدها. لا يُستخدم أي نص أو مستلم
// قادم من العميل؛ request.text المحفوظ للعرض/الاحتياطي المحلي يُتجاهل هنا.
export function resolvePushRequest(data: any, request: any, rowId: string): Resolved {
  const churchId = rowId.startsWith("ajf-church-") ? rowId.slice("ajf-church-".length) : "";
  const ext = (code: unknown) => (churchId ? churchId + ":" + String(code) : String(code));
  const churchTag = { field: "tag", key: "church_id", relation: "=", value: churchId };
  const members: any[] = Array.isArray(data.members) ? data.members : [];
  const notifications: any[] = Array.isArray(data.notifications) ? data.notifications : [];
  const pastorCodes = (): string[] => {
    const codes: string[] = [];
    if (data.pastor?.code) codes.push(String(data.pastor.code));
    for (const m of members) if (m?.role === "pastor" && m.code) codes.push(String(m.code));
    return [...new Set(codes)];
  };
  const toPastor = (text: string): Resolved => {
    const codes = pastorCodes();
    if (!codes.length) return fail("no-pastor", 404, "لا راعٍ مسجّل في بيانات هذه الكنيسة.");
    return { ok: true, text, externalIds: codes.map(ext) };
  };
  // مستلمو إشعار الراعي (أو ردّه) من هدف الإشعار المحفوظ في القاعدة
  const notificationRecipients = (n: any): { externalIds?: string[]; filters?: unknown[] } | Resolved => {
    if (n.targetPersonId) {
      const person = members.find((m) => m && m.id === n.targetPersonId);
      if (!person || !person.code) return fail("target-not-found", 404, "الشخص المستهدَف بالإشعار الخاص لم يعد مسجّلًا في هذه الكنيسة.");
      return { externalIds: [ext(person.code)] };
    }
    if (!n.target || n.target === "الكل") return { filters: [churchTag] };
    const services: string[] = (Array.isArray(data.services) ? data.services : []).map((s: any) => s?.name).filter(Boolean);
    if (services.length && !services.includes(n.target)) {
      return fail("service-not-found", 404, "خدمة الإشعار لم تعد موجودة في هذه الكنيسة.");
    }
    return { filters: [churchTag, { operator: "AND" }, { field: "tag", key: serviceTag(n.target), relation: "=", value: "1" }] };
  };

  let text = "";
  let recipients: { externalIds?: string[]; filters?: unknown[] };
  switch (request.kind) {
    case "pastor-notification": {
      const n = notifications.find((x) => x && x.id === (request.notificationId || request.sourceId));
      if (!n) return fail("notification-not-found", 404, "الإشعار غير موجود في قاعدة البيانات بعد.");
      text = String(n.text || "").slice(0, 500);
      const r = notificationRecipients(n);
      if ("ok" in r) return r;
      recipients = r;
      break;
    }
    case "pastor-reply": {
      const n = notifications.find((x) => x && x.id === request.notificationId);
      const reply = n?.replies?.find((r: any) => r && r.id === request.sourceId);
      if (!n || !reply || reply.memberId !== "pastor") return fail("reply-not-found", 404, "ردّ الراعي غير موجود في قاعدة البيانات بعد.");
      text = ("ردّ الراعي: " + String(reply.text || "")).slice(0, 500);
      const r = notificationRecipients(n);
      if ("ok" in r) return r;
      recipients = r;
      break;
    }
    case "pastor-test": {
      // لا مصدر له إلا طلب الإشعار نفسه المحفوظ في القاعدة، ونصه ثابت خادميًا،
      // ومستلمه الراعي نفسه برقم تعريفه داخل كنيسته.
      const code = data.pastor?.code || pastorCodes()[0];
      if (!code) return fail("no-pastor", 404, "لا راعٍ مسجّل في بيانات هذه الكنيسة.");
      return { ok: true, text: "إشعار تجريبي من تطبيق عند قدمي يسوع ✓", externalIds: [ext(code)] };
    }
    case "member-reply": {
      const n = notifications.find((x) => x && x.id === request.notificationId);
      const reply = n?.replies?.find((r: any) => r && r.id === request.sourceId);
      if (!reply || reply.memberId === "pastor") return fail("reply-not-found", 404, "ردّ العضو غير موجود في قاعدة البيانات بعد.");
      const member = members.find((m) => m && m.id === reply.memberId);
      const name = String(reply.name || member?.name || "عضو");
      return toPastor(("ردّ " + name + ": " + String(reply.text || "")).slice(0, 500));
    }
    case "duty-response": {
      // ردّ المناسبة من القاعدة: بموقعه الدقيق إن حُفظ، وإلا بمطابقة وقته في sourceId
      let found: { date: string; role: string; resp: any } | null = null;
      const months = data.schedule?.months || {};
      if (request.dutyMonth && request.dutyDate && request.dutyRole) {
        const row = (months[request.dutyMonth] || []).find((r: any) => r && r.date === request.dutyDate);
        const resp = row?.responses?.[request.dutyRole];
        if (resp && resp.memberId === request.fromMemberId) {
          found = { date: request.dutyDate, role: request.dutyRole, resp };
        }
      } else {
        for (const rows of Object.values(months) as any[]) {
          for (const row of Array.isArray(rows) ? rows : []) {
            for (const [role, resp] of Object.entries(row?.responses || {}) as [string, any][]) {
              if (resp && resp.memberId === request.fromMemberId &&
                  String(request.sourceId || "").endsWith(String(resp.at || ""))) {
                found = { date: row.date, role, resp };
              }
            }
          }
        }
      }
      if (!found) return fail("duty-response-not-found", 404, "ردّ المناسبة غير موجود في قاعدة البيانات بعد.");
      const member = members.find((m) => m && m.id === found.resp.memberId);
      const name = String(member?.name || "عضو");
      const verdict = found.resp.status === "confirmed"
        ? "تأكيد الحضور ✓"
        : "اعتذار" + (found.resp.reason ? " — " + String(found.resp.reason) : "");
      return toPastor(("ردّ " + name + " على مناسبة " + dateLabel(found.date) +
        " (" + found.role + "): " + verdict).slice(0, 500));
    }
    default:
      return fail("unknown-kind", 400, "نوع طلب الإشعار غير معروف عند هذا الوسيط.");
  }
  if (!text.trim()) return fail("empty-text", 400, "نص الإشعار في قاعدة البيانات فارغ.");
  return { ok: true, text, ...recipients };
}

export async function handleRelay(
  req: Request,
  deps: { env: (k: string) => string | undefined; fetch: typeof fetch },
): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, reason: "method" }, 405);
  const supabaseUrl = deps.env("SUPABASE_URL") || "";
  const serviceKey = deps.env("SUPABASE_SERVICE_ROLE_KEY") || "";
  const oneSignalKey = deps.env("ONESIGNAL_REST_API_KEY") || "";
  if (!supabaseUrl || !serviceKey) return json({ ok: false, reason: "relay-not-configured", detail: "وسيط الإشعارات غير مهيأ على الخادم." }, 503);
  if (!oneSignalKey) return json({ ok: false, reason: "relay-key-missing", detail: "سرّ مفتاح OneSignal غير مضبوط في الوسيط الخادمي." }, 503);

  let payload: Record<string, unknown>;
  try { payload = await req.json(); } catch (_) { return json({ ok: false, reason: "bad-json" }, 400); }
  const rowId = String(payload.rowId || "");
  const requestId = String(payload.requestId || "");
  if (!/^(at-jesus-feet|ajf-church-[A-Za-z0-9_-]+)$/.test(rowId) || !requestId) {
    return json({ ok: false, reason: "bad-request" }, 400);
  }
  const sbHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };
  const readData = async (): Promise<any | null> => {
    const read = await deps.fetch(
      `${supabaseUrl}/rest/v1/app_state?id=eq.${encodeURIComponent(rowId)}&select=data`,
      { headers: sbHeaders },
    );
    if (!read.ok) throw new Error("db-read HTTP " + read.status);
    const rows = await read.json().catch(() => []);
    const data = rows?.[0]?.data;
    return data && typeof data === "object" ? data : null;
  };
  const writeData = async (data: any): Promise<boolean> => {
    try {
      const r = await deps.fetch(`${supabaseUrl}/rest/v1/app_state`, {
        method: "POST",
        headers: { ...sbHeaders, Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ id: rowId, data, updated_at: new Date().toISOString() }),
      });
      return r.ok;
    } catch (_) { return false; }
  };
  const findRequest = (data: any) =>
    (Array.isArray(data?.pushRequests) ? data.pushRequests : []).find((x: any) => x && x.id === requestId);

  let data: any;
  try { data = await readData(); } catch (e) {
    return json({ ok: false, reason: "db-read", detail: String((e as Error)?.message || e) }, 502);
  }
  if (!data) return json({ ok: false, reason: "row-not-found", detail: "صف بيانات الكنيسة غير موجود." }, 404);
  let request = findRequest(data);
  if (!request) return json({ ok: false, reason: "request-not-found", detail: "طلب الإشعار غير موجود في قاعدة البيانات بعد؛ سيُعاد تلقائيًا بعد المزامنة." }, 404);
  if (request.status === "sent") {
    return json({ ok: true, duplicate: true, recipients: typeof request.recipients === "number" ? request.recipients : null });
  }

  const resolved = resolvePushRequest(data, request, rowId);
  if (!resolved.ok) return json({ ok: false, reason: resolved.reason, detail: resolved.detail || resolved.reason }, resolved.status);

  // مطالبة قبل الإرسال لمنع التكرار المتزامن: إن كانت مطالبة حديثة لغيرنا
  // لا نرسل، وإن كتبنا مطالبتنا نعيد القراءة ونتحقق أنها ما زالت لنا.
  const nowMs = Date.now();
  const claimedAtMs = request.claimedAt ? new Date(request.claimedAt).getTime() : 0;
  if (request.claimedBy && claimedAtMs && nowMs - claimedAtMs < CLAIM_LEASE_MS) {
    return json({ ok: false, reason: "in-progress", detail: "طلب الإشعار قيد الإرسال من جهاز آخر؛ لن يُكرَّر." }, 409);
  }
  const claimToken = "relay:" + (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : String(nowMs) + Math.random().toString(36).slice(2));
  request.claimedBy = claimToken;
  request.claimedAt = new Date(nowMs).toISOString();
  request._u = request.claimedAt;
  await writeData(data);
  try {
    const fresh = await readData();
    const freshReq = fresh && findRequest(fresh);
    if (freshReq?.status === "sent") {
      return json({ ok: true, duplicate: true, recipients: typeof freshReq.recipients === "number" ? freshReq.recipients : null });
    }
    if (freshReq && freshReq.claimedBy && freshReq.claimedBy !== claimToken &&
        freshReq.claimedAt && Date.now() - new Date(freshReq.claimedAt).getTime() < CLAIM_LEASE_MS) {
      return json({ ok: false, reason: "in-progress", detail: "طلب الإشعار قيد الإرسال من جهاز آخر؛ لن يُكرَّر." }, 409);
    }
    if (fresh) { data = fresh; request = freshReq || request; }
  } catch (_) { /* إعادة القراءة احتياط؛ الإرسال نفسه لا يتوقف عليها */ }

  const body: Record<string, unknown> = {
    app_id: ONESIGNAL_APP_ID,
    headings: { en: "عند قدمي يسوع", ar: "عند قدمي يسوع" },
    contents: { en: resolved.text, ar: resolved.text },
    url: cleanUrl(payload.appUrl, rowId),
  };
  if (resolved.externalIds) {
    body.include_aliases = { external_id: resolved.externalIds };
    body.target_channel = "push";
  } else {
    body.filters = resolved.filters;
  }
  let push: Response;
  let result: any;
  try {
    push = await deps.fetch("https://api.onesignal.com/notifications?c=push", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Key ${oneSignalKey}` },
      body: JSON.stringify(body),
    });
    result = await push.json().catch(() => ({}));
  } catch (e) {
    result = {};
    push = new Response(null, { status: 0 });
    result.errors = ["تعذّر الوصول إلى OneSignal من الوسيط: " + String((e as Error)?.message || e)];
  }
  const recipients = typeof result.recipients === "number" ? result.recipients : null;

  // تحديث الطلب على أحدث نسخة من القاعدة حتى لا نكتب فوق تعديلات متزامنة
  const settle = async (patch: (r: any) => void) => {
    try {
      const fresh = await readData();
      const target = fresh && findRequest(fresh);
      if (fresh && target) {
        if (target.status !== "sent") patch(target);
        await writeData(fresh);
        return target;
      }
    } catch (_) { /* يبقى الطلب منتظرًا ويُعاد؛ منع التكرار بالمطالبة والوسم */ }
    patch(request);
    await writeData(data);
    return request;
  };

  if (!push.ok || !result.id || recipients === 0) {
    // OneSignal يرد HTTP 200 مع id فارغ وerrors ككائن invalid_aliases
    // عند عدم وجود مشترك مطابق؛ هذا «لا مستلمين» لا نجاح ولا HTTP 200 مبهم.
    const noRecipients = recipients === 0 || (push.ok && !result.id);
    const detail = noRecipients
      ? "لا مشترك فوري مطابق بعد: الإشعارات الفورية غير مفعّلة أو غير مرتبطة برقم التعريف على جهاز المستقبِل في هذه النسخة. فعّلها من زر تفعيل/إعادة تفعيل الإشعارات الفورية على ذلك الجهاز ثم أعد الإرسال."
      : Array.isArray(result.errors) ? result.errors.join("؛ ")
      : result.errors?.invalid_aliases ? "لا مشترك فوري مطابق بعد: الإشعارات الفورية غير مفعّلة أو غير مرتبطة برقم التعريف على جهاز المستقبِل في هذه النسخة."
      : `HTTP ${push.status}`;
    await settle((r) => {
      if (r.status === "sent") return;
      r.status = "pending";
      r.claimedBy = null;
      r.claimedAt = null;
      r.attempts = (r.attempts || 0) + 1;
      r.nextAttemptAt = new Date(Date.now() + Math.min(3600000, 300000 * r.attempts)).toISOString();
      r.lastError = detail;
      r._u = new Date().toISOString();
    });
    return json({ ok: false, reason: noRecipients ? "no-recipients" : "onesignal", detail, recipients }, 502);
  }

  await settle((r) => {
    r.status = "sent";
    r.sentAt = new Date().toISOString();
    r._u = r.sentAt;
    r.claimedBy = null;
    r.claimedAt = null;
    r.lastError = null;
    r.recipients = recipients;
    r.sentVia = "relay";
  });
  return json({ ok: true, recipients });
}

if (typeof Deno !== "undefined" && Deno.serve) {
  Deno.serve((req: Request) => handleRelay(req, { env: (k: string) => Deno.env.get(k), fetch }));
}
