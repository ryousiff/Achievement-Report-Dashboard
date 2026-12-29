import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { canManageAgreements } from "@/lib/access";
import { agreementRecurrences, agreementSources, MAX_ITEM_NOTES, parseAgreementInput, WHOLE_AGREEMENT } from "@/lib/client-agreements";
import { createAgreement, listAgreements, saveItemNotes, saveItemProgress, updateAgreement } from "@/lib/client-agreements-data";
import { dashboardInstructions, registerDashboardTools } from "@/lib/claude-dashboard-tools";
import type { ConnectorUser } from "@/lib/claude-oauth";
import { db } from "@/lib/db";

/** What Claude can do as the employee who connected it: "متابعة العملاء" here, everything else in claude-dashboard-tools.ts. */

const instructions = `Kaan's Achievement Dashboard, section "متابعة العملاء" (client follow-up): what each client agreed to, what is delivered, what is left.

When an employee says client work is finished (for example "خلصنا تغطية فعالية العميل"):
1. Update the team's kitchen sheet (مطبخ كان) the way you already do for them. This connector does not touch that sheet.
2. Find the client with list_clients, read their agreement with get_client_followup, and record it with mark_item_delivered.
3. If it is not clear which client, agreement, item or month they mean, or nothing matches, ask before recording. Never pick the closest one.
An item is done when the team finishes it. Do not wait for the client's approval.
Items counted automatically (Instagram posts, reports) are never recorded by hand: say they are counted on their own.

When an employee asks you to note something about an item (for example "اكتب ملاحظة على الريلز: بانتظار مواد العميل"), use set_item_note. Any item can have a note, including automatic ones. A note does not mark work as done.

When HR gives you an invoice: list the items you read, with the period and how each will be tracked, wait for them to confirm, then call create_agreement. Never send prices, totals, tax or any amount.`;

const followupOnly = `This employee approved the connection when it covered client follow-up only. If they ask for clients, accounts, reports or ads, tell them to open الإعدادات then ربط كلود in the dashboard, press "فصل كلود", and connect again to approve the rest.`;

const itemFields = {
  title: z.string().describe("The item as the client agreed it. No amounts of money."),
  quantity: z.number().int().min(1).max(1000).describe("How many. Per month when recurrence is MONTHLY. 1 for something simply done or not done."),
  recurrence: z.enum(agreementRecurrences).describe("MONTHLY: this many every month. TOTAL: this many over the whole agreement. UP_TO: a maximum if the client asks, never owed."),
  source: z.enum(agreementSources).describe("How it is counted. INSTAGRAM_POST: every feed post. INSTAGRAM_STILL: images and carousels. INSTAGRAM_IMAGE: single images/designs. INSTAGRAM_CAROUSEL: carousels. INSTAGRAM_VIDEO: reels. REPORT: approved performance reports. MANUAL: the team records it (shoots, event coverage, ads, verification, anything else)."),
  notes: z.string().max(MAX_ITEM_NOTES).optional().describe("A short note about this item, only if there is one. No amounts of money. When editing, leave it out to keep the current note; send an empty text to clear it."),
};
const agreementFields = {
  clientId: z.string().describe("From list_clients."),
  title: z.string().describe("Short name for the agreement."),
  invoiceNumber: z.string().optional(),
  startDate: z.string().describe("First day, YYYY-MM-DD."),
  endDate: z.string().describe("Last day, inclusive, YYYY-MM-DD."),
  notes: z.string().optional().describe("Anything else agreed. No amounts of money."),
};

const reply = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value) }] });
const refuse = (error: string) => ({ isError: true, content: [{ type: "text" as const, text: error }] });
const hrOnly = () => refuse("إضافة وتعديل الاتفاقات للـHR فقط. المدير يقدر يعطي الصلاحية من الإعدادات.");

function describeAgreement(agreement: Awaited<ReturnType<typeof listAgreements>>[number]) {
  return {
    agreementId: agreement.id,
    title: agreement.title,
    invoiceNumber: agreement.invoiceNumber,
    startDate: agreement.startDate,
    endDate: agreement.endDate,
    status: agreement.status,
    daysLeft: agreement.daysLeft,
    notes: agreement.notes,
    instagramConnected: agreement.instagramConnected,
    items: agreement.items.map((item) => ({
      itemId: item.id,
      title: item.title,
      notes: item.notes,
      recurrence: item.recurrence,
      source: item.source,
      quantity: item.quantity,
      recordedBy: item.source === "MANUAL" ? "TEAM" : "AUTOMATIC",
      // One entry per started month, or a single one for the whole agreement.
      counts: item.byPeriod
        ? agreement.periods.filter((period) => period.started).map((period) => ({ periodIndex: period.index, from: period.start, to: period.end, done: item.byPeriod![period.index], agreed: item.quantity }))
        : [{ periodIndex: WHOLE_AGREEMENT, from: agreement.startDate, to: agreement.endDate, done: item.done, agreed: item.agreed }],
      totalDone: item.done,
      totalAgreed: item.agreed,
      remaining: item.remaining,
      late: item.late,
      lastUpdate: item.updatedAt,
      lastUpdatedBy: item.updatedBy,
    })),
  };
}

export function createClaudeServer(user: ConnectorUser) {
  const server = new McpServer({ name: "kaan-dashboard", title: "داشبورد كان", version: "1.1.0" }, { instructions: `${instructions}\n\n${user.fullAccess ? dashboardInstructions : followupOnly}` });
  if (user.fullAccess) registerDashboardTools(server, user);

  server.registerTool("list_clients", {
    title: "List clients",
    description: "Active clients in the dashboard, with their agreements in brief. Start here to get a clientId.",
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async () => {
    const [clients, agreements] = await Promise.all([db.client.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }), listAgreements()]);
    return reply({ clients: clients.map((client) => ({
      clientId: client.id,
      name: client.name,
      agreements: agreements.filter((agreement) => agreement.client.id === client.id).map(({ title, status, startDate, endDate, remaining, late }) => ({ title, status, startDate, endDate, remaining, late })),
    })) });
  });

  server.registerTool("get_client_followup", {
    title: "Read a client's follow-up",
    description: "One client's agreements: every item, how many are delivered in each month, what is left, and who updated it last.",
    inputSchema: { clientId: z.string().describe("From list_clients.") },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async ({ clientId }) => {
    const client = await db.client.findFirst({ where: { id: clientId, active: true }, select: { name: true } });
    if (!client) return refuse("العميل غير موجود.");
    return reply({ client: client.name, agreements: (await listAgreements(new Date(), clientId)).map(describeAgreement) });
  });

  server.registerTool("mark_item_delivered", {
    title: "Record delivered work",
    description: "Records how many of one item the team has finished. Only for items with recordedBy TEAM: Instagram posts and reports are counted automatically and must never be added here. Read the client first, and ask the employee if you are not sure which item or month they mean. Also used to correct a wrong count.",
    inputSchema: {
      itemId: z.string().describe("From get_client_followup."),
      periodIndex: z.number().int().describe("The periodIndex of the count being changed, from get_client_followup."),
      currentDone: z.number().int().min(0).describe("The done value you just read for that count. Nothing is saved if it has changed since."),
      newDone: z.number().int().min(0).max(1000).describe("The new total for that count, not the number to add. One more finished: currentDone + 1."),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async ({ itemId, periodIndex, currentDone, newDone }) => {
    const item = await db.clientAgreementItem.findFirst({ where: { id: itemId, agreement: { client: { active: true } } }, select: { title: true, agreement: { select: { clientId: true } } } });
    if (!item) return refuse("البند غير موجود.");
    const result = await saveItemProgress({ itemId, periodIndex, done: newDone, expected: currentDone, userId: user.id });
    if (!result.ok) return refuse(result.error);
    const saved = (await listAgreements(new Date(), item.agreement.clientId)).map(describeAgreement).flatMap((agreement) => agreement.items).find((entry) => entry.itemId === itemId);
    return reply({ saved });
  });

  server.registerTool("set_item_note", {
    title: "Write a note on an item",
    description: "Adds, edits or clears the note on one agreement item, automatic items included. Open to the whole team. Each item has one note, so read the client first: when there is already a note, keep its text and add to it unless the employee asks to replace it. Ask if you are not sure which item they mean. Never include amounts of money.",
    inputSchema: {
      itemId: z.string().describe("From get_client_followup."),
      currentNote: z.string().describe("The item's note as you just read it, or an empty text if it has none. Nothing is saved if it has changed since."),
      newNote: z.string().max(MAX_ITEM_NOTES).describe("The whole note as it should read now. An empty text clears it."),
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  }, async ({ itemId, currentNote, newNote }) => {
    if (!(await db.clientAgreementItem.findFirst({ where: { id: itemId, agreement: { client: { active: true } } }, select: { id: true } }))) return refuse("البند غير موجود.");
    const result = await saveItemNotes({ itemId, notes: newNote, expected: currentNote });
    return result.ok ? reply({ itemId, note: newNote.trim() || null }) : refuse(result.error);
  });

  server.registerTool("create_agreement", {
    title: "Add a client agreement",
    description: "HR only. Adds what a client agreed to, usually from an invoice. First show the employee the items, period and tracking you read, and call this only after they confirm. Never include prices or any amount.",
    inputSchema: { ...agreementFields, items: z.array(z.object(itemFields)).min(1).max(30) },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, async (body) => {
    if (!canManageAgreements(user)) return hrOnly();
    const input = parseAgreementInput(body);
    if (!input.ok) return refuse(input.error);
    const { clientId, invoiceNumber, title, startDate } = input.data;
    // A repeated call, or an invoice someone already entered, must not count the same work twice.
    const existing = await db.clientAgreement.findFirst({ where: { clientId, OR: [...(invoiceNumber ? [{ invoiceNumber }] : []), { title, startDate }] }, select: { id: true } });
    if (existing) return refuse(`هالاتفاق مضاف من قبل (agreementId: ${existing.id}). ما انضاف شي.`);
    const result = await createAgreement(input.data);
    return result.ok ? reply({ agreementId: result.id }) : refuse(result.error);
  });

  server.registerTool("update_agreement", {
    title: "Edit a client agreement",
    description: "HR only. Replaces an agreement's details and items. Read it first and send every item that should stay, with its itemId: an item left out is deleted together with its recorded counts. Confirm the change with the employee before calling. Never include prices or any amount.",
    inputSchema: { agreementId: z.string(), ...agreementFields, items: z.array(z.object({ itemId: z.string().optional().describe("Omit only for a new item."), ...itemFields })).min(1).max(30) },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  }, async ({ agreementId, items, ...body }) => {
    if (!canManageAgreements(user)) return hrOnly();
    const input = parseAgreementInput({ ...body, items: items.map(({ itemId, ...item }) => ({ ...item, id: itemId })) });
    if (!input.ok) return refuse(input.error);
    const existing = await db.clientAgreement.findFirst({ where: { id: agreementId, clientId: input.data.clientId }, select: { items: { select: { id: true } } } });
    if (!existing) return refuse("الاتفاق غير موجود عند هالعميل.");
    // A mistyped id would silently turn a kept item into a new one and lose its counts.
    if (input.data.items.some((item) => item.id && !existing.items.some((own) => own.id === item.id))) return refuse("فيه itemId مو من هالاتفاق. ما تغير شي.");
    const result = await updateAgreement(agreementId, input.data);
    return result.ok ? reply({ agreementId }) : refuse(result.error);
  });

  return server;
}
