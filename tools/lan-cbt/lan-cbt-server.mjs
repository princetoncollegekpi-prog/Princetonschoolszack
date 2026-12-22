import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir, readFile, rename, writeFile, copyFile } from "node:fs/promises";

const ROOT = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(process.env.LAN_CBT_DATA_DIR || resolve(ROOT, "data"));
const STORE_FILE = resolve(DATA_DIR, "lan-cbt-store.json");
const TEMP_FILE = `${STORE_FILE}.tmp`;
const BACKUP_FILE = `${STORE_FILE}.bak`;
const PAGE_FILE = resolve(ROOT, "index.html");
const PORT = Math.max(1, Math.min(65535, Number(process.env.LAN_CBT_PORT || 8787)));
const HOST = process.env.LAN_CBT_BIND || "0.0.0.0";
const ADMIN_PASSWORD = process.env.LAN_CBT_ADMIN_PASSWORD || "";
const SYNC_SECRET = process.env.LAN_SYNC_SECRET || "";
const DATA_KEY_HEX = process.env.LAN_CBT_DATA_KEY || "";
const DATA_KEY = /^[a-f0-9]{64}$/i.test(DATA_KEY_HEX) ? Buffer.from(DATA_KEY_HEX, "hex") : null;
const SESSION_MS = 12 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 12 * 1024 * 1024;
const sessions = new Map();
const loginAttempts = new Map();
let store = { version: 1, campus: null, students: {}, exams: {}, attempts: {}, importedBundles: [] };
let writeQueue = Promise.resolve();

if (ADMIN_PASSWORD.length < 16) throw new Error("Set LAN_CBT_ADMIN_PASSWORD to a strong password of at least 16 characters in .env.lan.");
if (SYNC_SECRET.length < 32) throw new Error("Set LAN_SYNC_SECRET to a random secret of at least 32 characters in .env.lan and Vercel.");
if (!DATA_KEY) throw new Error("Set LAN_CBT_DATA_KEY to exactly 64 random hexadecimal characters; it encrypts the local student and result database.");

function clean(value, max = 500) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }
function safeEqual(left, right) { const a = Buffer.from(String(left)); const b = Buffer.from(String(right)); return a.length === b.length && timingSafeEqual(a, b); }
function sign(payload) { return createHmac("sha256", SYNC_SECRET).update(JSON.stringify(payload)).digest("hex"); }
function validSignature(payload, supplied) { return typeof supplied === "string" && /^[a-f0-9]{64}$/i.test(supplied) && safeEqual(sign(payload), supplied.toLowerCase()); }

async function loadStore() {
  await mkdir(DATA_DIR, { recursive: true });
  try {
    const envelope = JSON.parse(await readFile(STORE_FILE, "utf8"));
    if (envelope?.format !== "princeton-lan-cbt-encrypted-store" || envelope.version !== 1) throw new Error("LAN data file is not in the encrypted format.");
    const decipher = createDecipheriv("aes-256-gcm", DATA_KEY, Buffer.from(envelope.iv, "base64"));
    decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
    const clear = Buffer.concat([decipher.update(Buffer.from(envelope.data, "base64")), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(clear);
    if (parsed?.version === 1) store = { ...store, ...parsed };
  } catch (error) {
    if (error?.code !== "ENOENT") {
      try { const backup = JSON.parse(await readFile(BACKUP_FILE, "utf8")); if (backup?.version === 1) store = { ...store, ...backup }; else throw error; }
      catch { throw new Error(`Cannot read ${STORE_FILE}; restore the backup before starting.`); }
    }
  }
  for (const key of ["students", "exams", "attempts"]) if (!store[key] || typeof store[key] !== "object") store[key] = {};
  if (!Array.isArray(store.importedBundles)) store.importedBundles = [];
  await saveStore();
}

function saveStore() {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", DATA_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(store), "utf8"), cipher.final()]);
  const snapshot = JSON.stringify({ format: "princeton-lan-cbt-encrypted-store", version: 1, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: encrypted.toString("base64") });
  writeQueue = writeQueue.then(async () => {
    await writeFile(TEMP_FILE, snapshot, { encoding: "utf8", mode: 0o600 });
    try { await copyFile(STORE_FILE, BACKUP_FILE); } catch (error) { if (error?.code !== "ENOENT") throw error; }
    await rename(TEMP_FILE, STORE_FILE);
  });
  return writeQueue;
}

function cookies(request) {
  const result = {};
  for (const part of (request.headers.cookie || "").split(";")) {
    const at = part.indexOf("="); if (at < 1) continue;
    const key = part.slice(0, at).trim();
    try { result[key] = decodeURIComponent(part.slice(at + 1).trim()); } catch { result[key] = ""; }
  }
  return result;
}
function session(request, kind) {
  const token = cookies(request)[kind === "admin" ? "lan_admin" : "lan_student"];
  const value = token ? sessions.get(token) : null;
  if (!value || value.kind !== kind || value.expiresAt < Date.now()) { if (token) sessions.delete(token); return null; }
  value.expiresAt = Date.now() + SESSION_MS;
  return value;
}
function newSession(kind, subjectId) { const token = randomBytes(32).toString("base64url"); sessions.set(token, { kind, subjectId, expiresAt: Date.now() + SESSION_MS }); return token; }
function setCookie(response, name, token) { response.setHeader("Set-Cookie", `${name}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.floor(SESSION_MS / 1000)}`); }
function clearCookie(response, name) { response.setHeader("Set-Cookie", `${name}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`); }
function sendJson(response, status, data, headers = {}) { response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers }); response.end(JSON.stringify(data)); }
async function sendPage(response) {
  const html = await readFile(PAGE_FILE, "utf8");
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Security-Policy": "default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'" });
  response.end(html);
}
function sendDownload(response, filename, value) { const body = JSON.stringify(value, null, 2); response.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Content-Length": Buffer.byteLength(body), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }); response.end(body); }
function sameOrigin(request) { if (!request.headers.origin) return true; try { return new URL(request.headers.origin).host === request.headers.host; } catch { return false; } }
function rateLimited(key) { const now = Date.now(); const item = loginAttempts.get(key); return Boolean(item && item.until > now && item.count >= 8); }
function failLogin(key) { const now = Date.now(); const item = loginAttempts.get(key) || { count: 0, until: now + 5 * 60_000 }; if (item.until < now) { item.count = 0; item.until = now + 5 * 60_000; } item.count += 1; loginAttempts.set(key, item); }
async function bodyJson(request, limit = MAX_BODY_BYTES) {
  const length = Number(request.headers["content-length"] || 0); if (length > limit) throw Object.assign(new Error("Request is too large."), { status: 413 });
  const parts = []; let bytes = 0;
  for await (const part of request) { bytes += part.length; if (bytes > limit) throw Object.assign(new Error("Request is too large."), { status: 413 }); parts.push(part); }
  try { return JSON.parse(Buffer.concat(parts).toString("utf8")); } catch { throw Object.assign(new Error("Submit valid JSON."), { status: 400 }); }
}
function requireAdmin(request, response) { if (session(request, "admin")) return true; sendJson(response, 401, { error: "Administrator sign-in required." }); return false; }
function studentFor(request) { const login = session(request, "student"); return login ? store.students[login.subjectId] || null : null; }
function examOpen(exam, now = Date.now()) { const open = exam.opensAt ? Date.parse(exam.opensAt) : 0; const close = exam.closesAt ? Date.parse(exam.closesAt) : Number.MAX_SAFE_INTEGER; return (!open || now >= open) && (!close || now <= close); }
function secondsLeft(attempt, exam) { const elapsed = Math.max(0, Math.floor((Date.now() - Date.parse(attempt.startedAt)) / 1000)); return Math.max(0, Number(exam.durationMinutes) * 60 - elapsed); }
function shuffle(values) { const result = [...values]; for (let index = result.length - 1; index > 0; index -= 1) { const swap = randomInt(index + 1); [result[index], result[swap]] = [result[swap], result[index]]; } return result; }
function publicAttempt(attempt, student) {
  const exam = store.exams[attempt.examId]; if (!exam) return null;
  const reveal = exam.answerReleaseAt ? Date.now() >= Date.parse(exam.answerReleaseAt) : false;
  const scoreVisible = Boolean(exam.showScoreImmediately || reveal);
  return {
    attempt: { id: attempt.attemptUid, status: attempt.status, startedAt: attempt.startedAt, submittedAt: attempt.submittedAt, remainingSeconds: attempt.status === "in_progress" ? secondsLeft(attempt, exam) : 0, score: scoreVisible ? attempt.score : null, maxScore: scoreVisible ? attempt.maxScore : null, objectiveMax: scoreVisible ? attempt.objectiveMax : null, theoryMax: scoreVisible ? attempt.theoryMax : null, theoryPending: attempt.theoryPending || false, scoreVisible },
     exam: { id: exam.id, title: exam.title, examCode: exam.examCode, subject: exam.subject, instructions: exam.instructions, durationMinutes: exam.durationMinutes },
     student: { id: student.id, admissionNumber: student.admissionNumber, fullName: student.fullName },
     questions: (attempt.questionOrder?.length ? attempt.questionOrder.map((id) => exam.questions.find((question) => question.id === id)).filter(Boolean) : exam.questions).map((question) => {
       const order = attempt.optionOrder?.[question.id];
       const options = order?.length ? order.map((id) => question.options.find((option) => option.id === id)).filter(Boolean) : (question.options || []);
       return { id: question.id, type: question.type, prompt: question.prompt, imageUrl: question.imageUrl || "", options, marks: Number(question.marks || 1), answer: attempt.answers?.[question.id]?.value ?? null, flagged: Boolean(attempt.answers?.[question.id]?.flagged), ...(reveal ? { correctAnswer: question.answerKey } : {}) };
     }),
  };
}
async function submitAttempt(attempt) {
  if (!attempt || attempt.status === "submitted") return attempt;
  const exam = store.exams[attempt.examId]; if (!exam) return null;
  let score = 0; let objectiveMax = 0; let theoryMax = 0;
  for (const question of exam.questions) {
    const marks = Number(question.marks || 1);
    if (question.type === "theory") { theoryMax += marks; continue; }
    objectiveMax += marks;
    const answer = attempt.answers?.[question.id]?.value;
    if (answer !== undefined && answer !== null && String(answer).trim().toLowerCase() === String(question.answerKey ?? "").trim().toLowerCase()) score += marks;
  }
  attempt.status = "submitted"; attempt.submittedAt = new Date().toISOString(); attempt.score = Number(score.toFixed(2)); attempt.objectiveMax = Number(objectiveMax.toFixed(2)); attempt.theoryMax = Number(theoryMax.toFixed(2)); attempt.maxScore = Number((objectiveMax + theoryMax).toFixed(2)); attempt.theoryPending = theoryMax > 0;
  await saveStore(); return attempt;
}
function stateForAdmin() {
  return {
    campus: store.campus ? { id: store.campus.id, slug: store.campus.slug, name: store.campus.name } : null,
    students: Object.values(store.students).map((student) => ({ id: student.id, admissionNumber: student.admissionNumber, username: student.username, fullName: student.fullName, className: student.className || "", hasPassword: Boolean(student.passwordHash), active: student.active !== false })),
    exams: Object.values(store.exams).map((exam) => ({ id: exam.id, title: exam.title, examCode: exam.examCode, subject: exam.subject, className: exam.className, durationMinutes: exam.durationMinutes, questionCount: exam.questions.length, published: exam.published !== false })),
    attempts: Object.values(store.attempts).map((attempt) => ({ attemptUid: attempt.attemptUid, studentId: attempt.studentId, examId: attempt.examId, status: attempt.status, startedAt: attempt.startedAt, submittedAt: attempt.submittedAt, score: attempt.score, maxScore: attempt.maxScore, theoryPending: attempt.theoryPending })),
  };
}
function openBundle(file) {
  if (file?.format !== "princeton-lan-cbt-encrypted-bundle" || file.version !== 1) throw new Error("This is not an encrypted school package. Download a new one from the online platform.");
  try {
    const key = createHash("sha256").update(`lan-bundle:${SYNC_SECRET}`).digest();
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(file.iv, "base64"));
    decipher.setAuthTag(Buffer.from(file.tag, "base64"));
    return JSON.parse(Buffer.concat([decipher.update(Buffer.from(file.data, "base64")), decipher.final()]).toString("utf8"));
  } catch { throw new Error("The package could not be unlocked. Check that LAN_SYNC_SECRET matches the online platform."); }
}
function validateBundle(wrapper) {
  if (!wrapper || typeof wrapper !== "object" || !wrapper.payload || !validSignature(wrapper.payload, wrapper.signature)) throw new Error("Bundle signature is invalid. Re-export it from the online school platform.");
  const payload = wrapper.payload;
  if (payload.format !== "princeton-lan-cbt-sync" || payload.version !== 1 || !payload.campus?.id || !Array.isArray(payload.students) || !Array.isArray(payload.exams)) throw new Error("Unsupported LAN question bundle format.");
  if (payload.students.length > 15000 || payload.exams.length > 1000) throw new Error("Bundle exceeds the import limit.");
  const examCodes = new Set();
  for (const exam of payload.exams) {
    if (!exam.id || !exam.title || !/^[A-Z0-9-]{4,32}$/.test(String(exam.examCode || "")) || examCodes.has(String(exam.examCode).toUpperCase()) || !Number.isInteger(exam.durationMinutes) || exam.durationMinutes < 1 || !Array.isArray(exam.questions) || !exam.questions.length) throw new Error("Every exam needs a unique 4–32 character code, title, duration and question list.");
    examCodes.add(String(exam.examCode).toUpperCase());
    for (const question of exam.questions) {
      if (!question.id || !question.prompt || !["multiple_choice", "true_false", "theory"].includes(question.type)) throw new Error(`Exam ${exam.title} has an invalid question.`);
      if (question.type !== "theory" && !question.answerKey) throw new Error(`Exam ${exam.title} has an objective question without an answer key.`);
    }
  }
  return payload;
}

async function handle(request, response) {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
  const path = decodeURIComponent(url.pathname);
  if (request.method === "GET" && (path === "/" || path === "/index.html")) return sendPage(response);
  if (request.method === "GET" && path === "/api/health") return sendJson(response, 200, { ok: true, campus: store.campus?.name || null, examCount: Object.keys(store.exams).length });
  if (request.method === "POST" && !sameOrigin(request)) return sendJson(response, 403, { error: "Cross-origin request rejected." });

  if (request.method === "POST" && path === "/api/admin/login") {
    const ip = request.socket.remoteAddress || "unknown"; const key = `admin:${ip}`;
    if (rateLimited(key)) return sendJson(response, 429, { error: "Too many attempts. Wait five minutes and try again." });
    const body = await bodyJson(request, 8000);
    if (!safeEqual(body.password || "", ADMIN_PASSWORD)) { failLogin(key); return sendJson(response, 401, { error: "Administrator password could not be verified." }); }
    loginAttempts.delete(key); setCookie(response, "lan_admin", newSession("admin", "admin")); return sendJson(response, 200, { ok: true, state: stateForAdmin() });
  }
  if (request.method === "POST" && path === "/api/admin/logout") { const login = session(request, "admin"); if (login) for (const [token, value] of sessions) if (value === login) sessions.delete(token); clearCookie(response, "lan_admin"); return sendJson(response, 200, { ok: true }); }
  if (request.method === "GET" && path === "/api/admin/state") { if (!requireAdmin(request, response)) return; return sendJson(response, 200, stateForAdmin()); }
  if (request.method === "POST" && path === "/api/admin/import") {
    if (!requireAdmin(request, response)) return;
    try {
      const payload = validateBundle(openBundle(await bodyJson(request)));
      if (store.importedBundles.includes(payload.bundleId)) return sendJson(response, 409, { error: "This bundle was already imported." });
      for (const incoming of payload.exams) {
        const existing = store.exams[incoming.id];
        const hasAttempts = Object.values(store.attempts).some((attempt) => attempt.examId === incoming.id);
        const fingerprint = (exam) => JSON.stringify({ id: exam.id, title: exam.title, subject: exam.subject, classArmId: exam.classArmId, instructions: exam.instructions, durationMinutes: exam.durationMinutes, opensAt: exam.opensAt, closesAt: exam.closesAt, answerReleaseAt: exam.answerReleaseAt, allowResume: exam.allowResume, questions: exam.questions });
        if (existing && hasAttempts && fingerprint(existing) !== fingerprint(incoming)) return sendJson(response, 409, { error: `Exam ${incoming.title} already has attempts. Publish a new exam ID/version instead of changing its settings or questions.` });
      }
      store.campus = { id: payload.campus.id, slug: payload.campus.slug, name: clean(payload.campus.name, 140) };
      for (const row of payload.students) {
        const id = clean(row.id, 80); if (!id) continue; const previous = store.students[id] || {};
        store.students[id] = { ...previous, id, admissionNumber: clean(row.admissionNumber, 60), username: clean(row.username, 60), passwordSalt: clean(row.passwordSalt, 128) || previous.passwordSalt || "", passwordHash: clean(row.passwordHash, 256) || previous.passwordHash || "", fullName: clean(row.fullName, 180), classArmId: clean(row.classArmId, 80), className: clean(row.className, 120), active: row.active !== false };
      }
      for (const incoming of payload.exams) {
        const previous = store.exams[incoming.id] || {};
        const hasAttempts = Object.values(store.attempts).some((attempt) => attempt.examId === incoming.id);
        if (previous.id && hasAttempts) continue;
        store.exams[incoming.id] = { ...incoming, id: clean(incoming.id, 80), title: clean(incoming.title, 180), subject: clean(incoming.subject, 120), className: clean(incoming.className, 120), instructions: clean(incoming.instructions, 2000), durationMinutes: Number(incoming.durationMinutes), showScoreImmediately: incoming.showScoreImmediately !== false, questions: incoming.questions.map((question) => ({ ...question, id: clean(question.id, 80), prompt: clean(question.prompt, 8000), imageUrl: typeof question.imageData === "string" && question.imageData.startsWith("data:image/") ? question.imageData : clean(question.imageUrl, 1000), answerKey: String(question.answerKey || ""), explanation: clean(question.explanation, 3000), marks: Number(question.marks || 1) })), importedAt: new Date().toISOString(), published: true, previousVersionCreatedAt: previous.importedAt || null };
      }
      store.importedBundles.push(payload.bundleId); await saveStore();
      return sendJson(response, 200, { ok: true, message: `Imported ${payload.exams.length} exams and ${payload.students.length} students. Set/verify offline PINs before the exam.`, state: stateForAdmin() });
    } catch (error) { return sendJson(response, error.status || 422, { error: error.message || "Bundle import failed." }); }
  }
  if (request.method === "POST" && path === "/api/admin/student-pin") {
    if (!requireAdmin(request, response)) return;
    const body = await bodyJson(request, 8000); const student = store.students[clean(body.studentId, 80)]; const pin = clean(body.pin, 20);
    if (!student || !/^\d{6}$/.test(pin)) return sendJson(response, 422, { error: "Choose a student and enter a six-digit PIN." });
    const salt = randomBytes(16).toString("hex"); student.pinSalt = salt; student.pinHash = scryptSync(pin, salt, 64).toString("hex"); await saveStore();
    return sendJson(response, 200, { ok: true, message: "Local PIN saved as a salted hash." });
  }
  if (request.method === "GET" && path === "/api/admin/results-export") {
    if (!requireAdmin(request, response)) return;
    const payload = { format: "princeton-lan-cbt-results", version: 1, bundleId: randomUUID(), exportedAt: new Date().toISOString(), campus: store.campus, results: Object.values(store.attempts).filter((attempt) => attempt.status === "submitted") };
    return sendDownload(response, `lan-cbt-results-${new Date().toISOString().slice(0,10)}.json`, { payload, signature: sign(payload) });
  }

  if (request.method === "POST" && path === "/api/student/login") {
    const ip = request.socket.remoteAddress || "unknown"; const key = `student:${ip}`;
    if (rateLimited(key)) return sendJson(response, 429, { error: "Too many attempts. Wait five minutes and try again." });
    const body = await bodyJson(request, 8000); const username = clean(body.username, 60).toLowerCase(); const password = clean(body.password, 256);
    const student = Object.values(store.students).find((row) => row.active && String(row.admissionNumber || "").toLowerCase() === username);
    if (!student?.passwordSalt || !student.passwordHash || !password) { failLogin(key); return sendJson(response, 401, { error: "Admission number or password could not be verified. Use the same details on your school login slip." }); }
    const candidate = scryptSync(password, student.passwordSalt, 64).toString("hex");
    if (!safeEqual(candidate, student.passwordHash)) { failLogin(key); return sendJson(response, 401, { error: "Admission number or password could not be verified. Use the same details on your school login slip." }); }
    loginAttempts.delete(key); setCookie(response, "lan_student", newSession("student", student.id));
    return sendJson(response, 200, { ok: true, student: { id: student.id, admissionNumber: student.admissionNumber, username: student.username, fullName: student.fullName, className: student.className } });
  }
  if (request.method === "POST" && path === "/api/student/logout") { const login = session(request, "student"); if (login) for (const [token, value] of sessions) if (value === login) sessions.delete(token); clearCookie(response, "lan_student"); return sendJson(response, 200, { ok: true }); }
  if (request.method === "GET" && path === "/api/student/exams") {
    const student = studentFor(request); if (!student) return sendJson(response, 401, { error: "Student sign-in required." });
    const exams = Object.values(store.exams).filter((exam) => exam.published && exam.classArmId === student.classArmId).map((exam) => {
      const attempt = Object.values(store.attempts).find((row) => row.examId === exam.id && row.studentId === student.id);
      if (!examOpen(exam) && !attempt) return null;
      return { id: exam.id, title: exam.title, examCode: exam.examCode, subject: exam.subject, questionCount: exam.questions.length, durationMinutes: exam.durationMinutes, attemptStatus: attempt?.status || null };
    }).filter(Boolean);
    return sendJson(response, 200, { student: { id: student.id, fullName: student.fullName, admissionNumber: student.admissionNumber, className: student.className }, exams });
  }
  if (request.method === "POST" && path === "/api/student/exams/start") {
    const student = studentFor(request); if (!student) return sendJson(response, 401, { error: "Student sign-in required." });
    const body = await bodyJson(request, 8000); const exam = store.exams[clean(body.examId, 80)];
    if (!exam || !exam.published || exam.classArmId !== student.classArmId) return sendJson(response, 404, { error: "This exam is not assigned to your class." });
    if (clean(body.examCode, 32).toUpperCase() !== String(exam.examCode).toUpperCase()) return sendJson(response, 403, { error: "The exam code is incorrect." });
    let attempt = Object.values(store.attempts).find((row) => row.examId === exam.id && row.studentId === student.id);
    if (attempt?.status === "submitted") return sendJson(response, 200, publicAttempt(attempt, student));
    if (attempt?.status === "in_progress" && !exam.allowResume) return sendJson(response, 409, { error: "An attempt is already in progress. Ask the invigilator for help." });
    if (attempt?.status === "in_progress" && exam.allowResume) return sendJson(response, 200, publicAttempt(attempt, student));
    if (!examOpen(exam)) return sendJson(response, 404, { error: "This exam is outside its scheduled window." });
    if (!attempt) {
      const questionIds = exam.questions.map((question) => question.id);
      const optionOrder = {};
      if (exam.randomizeOptions) for (const question of exam.questions) if (Array.isArray(question.options) && question.options.length) optionOrder[question.id] = shuffle(question.options.map((option) => option.id));
      attempt = { attemptUid: randomUUID(), examId: exam.id, studentId: student.id, status: "in_progress", startedAt: new Date().toISOString(), submittedAt: null, questionOrder: exam.randomizeQuestions ? shuffle(questionIds) : questionIds, optionOrder, answers: {}, score: null, maxScore: null, objectiveMax: null, theoryMax: null, theoryPending: false };
      store.attempts[attempt.attemptUid] = attempt; await saveStore();
    }
    return sendJson(response, 200, publicAttempt(attempt, student));
  }
  const attemptRoute = path.match(/^\/api\/student\/attempt\/([0-9a-f-]{36})$/i);
  if (attemptRoute && request.method === "GET") {
    const student = studentFor(request); if (!student) return sendJson(response, 401, { error: "Student sign-in required." });
    const attempt = store.attempts[attemptRoute[1]]; if (!attempt || attempt.studentId !== student.id) return sendJson(response, 404, { error: "Attempt not found." });
    if (attempt.status === "in_progress" && secondsLeft(attempt, store.exams[attempt.examId]) <= 0) await submitAttempt(attempt);
    return sendJson(response, 200, publicAttempt(attempt, student));
  }
  if (attemptRoute && request.method === "PUT") {
    const student = studentFor(request); if (!student) return sendJson(response, 401, { error: "Student sign-in required." });
    const attempt = store.attempts[attemptRoute[1]]; if (!attempt || attempt.studentId !== student.id) return sendJson(response, 404, { error: "Attempt not found." });
    const exam = store.exams[attempt.examId]; if (attempt.status !== "in_progress") return sendJson(response, 409, { error: "This attempt is already submitted." });
    if (secondsLeft(attempt, exam) <= 0) { await submitAttempt(attempt); return sendJson(response, 409, { error: "Time expired; this attempt was submitted automatically." }); }
    const body = await bodyJson(request, 20_000); const questionId = clean(body.questionId, 80); const question = exam.questions.find((row) => row.id === questionId);
    if (!question) return sendJson(response, 422, { error: "Question is not part of this exam." });
    let answer = body.answer;
    if (question.type === "theory") answer = clean(body.answer, 10000);
    else { answer = clean(body.answer, 80); if (!question.options.some((option) => String(option.id) === answer)) return sendJson(response, 422, { error: "Choose one of the listed answer options." }); }
    attempt.answers[question.id] = { value: answer, flagged: body.flagged === true, updatedAt: new Date().toISOString() }; await saveStore();
    return sendJson(response, 200, { saved: true, remainingSeconds: secondsLeft(attempt, exam) });
  }
  if (attemptRoute && request.method === "POST") {
    const student = studentFor(request); if (!student) return sendJson(response, 401, { error: "Student sign-in required." });
    const attempt = store.attempts[attemptRoute[1]]; if (!attempt || attempt.studentId !== student.id) return sendJson(response, 404, { error: "Attempt not found." });
    if (attempt.status === "in_progress") await submitAttempt(attempt);
    return sendJson(response, 200, publicAttempt(attempt, student));
  }
  return sendJson(response, 404, { error: "Route not found." });
}

const server = createServer(async (request, response) => {
  try { await handle(request, response); }
  catch (error) { console.error("LAN CBT request failed", error); if (!response.headersSent) sendJson(response, error.status || 500, { error: error.status ? error.message : "LAN CBT server error." }); else response.end(); }
});

await loadStore();
setInterval(() => {
  for (const attempt of Object.values(store.attempts)) if (attempt.status === "in_progress" && store.exams[attempt.examId] && secondsLeft(attempt, store.exams[attempt.examId]) <= 0) void submitAttempt(attempt);
}, 1500).unref();

server.listen(PORT, HOST, () => {
  const addresses = Object.values(networkInterfaces()).flat().filter((item) => item && item.family === "IPv4" && !item.internal).map((item) => `http://${item.address}:${PORT}`);
  console.log("\nPrinceton Schools LAN CBT is running without internet access.");
  console.log(`Admin/student page: http://localhost:${PORT}`);
  for (const address of addresses) console.log(`School Wi-Fi address: ${address}`);
  console.log(`Local data: ${STORE_FILE}`);
  console.log("Keep this computer powered on and connected to the school router for the exam session.\n");
});
const shutdown = () => { server.close(async () => { await saveStore().catch(() => undefined); process.exit(0); }); setTimeout(() => process.exit(1), 5000).unref(); };
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
