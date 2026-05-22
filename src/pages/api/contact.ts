import type { APIRoute } from "astro";
import { Resend } from "resend";

export const prerender = false;

const escapeHtml = (value: string) =>
	value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#039;");

const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const getSubmissionValue = (data: FormData | Record<string, unknown>, key: string) => {
	const value = data instanceof FormData ? data.get(key) : data[key];
	return typeof value === "string" ? value.trim() : "";
};

const submissionHtml = ({
	name,
	email,
	phone,
	service,
	details,
}: {
	name: string;
	email: string;
	phone: string;
	service: string;
	details: string;
}) => `
	<div style="font-family: Arial, sans-serif; color: #111318; line-height: 1.6;">
		<h1 style="font-size: 24px; margin: 0 0 16px;">New project inquiry</h1>
		<p style="margin: 0 0 18px;">A new inquiry was submitted through the Terry Built contact form.</p>
		<table style="border-collapse: collapse; width: 100%; max-width: 640px;">
			<tr>
				<td style="border: 1px solid #d8dde3; padding: 10px; font-weight: 700;">Name</td>
				<td style="border: 1px solid #d8dde3; padding: 10px;">${escapeHtml(name)}</td>
			</tr>
			<tr>
				<td style="border: 1px solid #d8dde3; padding: 10px; font-weight: 700;">Email</td>
				<td style="border: 1px solid #d8dde3; padding: 10px;">${escapeHtml(email)}</td>
			</tr>
			<tr>
				<td style="border: 1px solid #d8dde3; padding: 10px; font-weight: 700;">Phone</td>
				<td style="border: 1px solid #d8dde3; padding: 10px;">${escapeHtml(phone || "Not provided")}</td>
			</tr>
			<tr>
				<td style="border: 1px solid #d8dde3; padding: 10px; font-weight: 700;">Project type</td>
				<td style="border: 1px solid #d8dde3; padding: 10px;">${escapeHtml(service)}</td>
			</tr>
		</table>
		<h2 style="font-size: 18px; margin: 24px 0 8px;">Project details</h2>
		<p style="white-space: pre-wrap; margin: 0; border: 1px solid #d8dde3; padding: 14px;">${escapeHtml(details)}</p>
	</div>
`;

const customerHtml = ({ name, service }: { name: string; service: string }) => `
	<div style="font-family: Arial, sans-serif; color: #111318; line-height: 1.6;">
		<h1 style="font-size: 24px; margin: 0 0 16px;">Thanks for reaching out, ${escapeHtml(name)}.</h1>
		<p style="margin: 0 0 14px;">
			We received your project inquiry for <strong>${escapeHtml(service)}</strong>.
		</p>
		<p style="margin: 0 0 14px;">
			We review each inquiry directly and will follow up within two business days with clear next steps.
		</p>
		<p style="margin: 22px 0 0;">
			Terry Built LLC<br />
			<a href="mailto:terrybuiltllc@gmail.com" style="color: #d72638;">terrybuiltllc@gmail.com</a><br />
			<a href="tel:+12087191944" style="color: #d72638;">208-719-1944</a>
		</p>
	</div>
`;

export const POST: APIRoute = async ({ request }) => {
	const resendApiKey = import.meta.env.RESEND_API_KEY ?? process.env.RESEND_API_KEY;
	const toEmail =
		import.meta.env.CONTACT_TO_EMAIL ?? process.env.CONTACT_TO_EMAIL ?? "terrybuiltllc@gmail.com";
	const fromEmail = import.meta.env.CONTACT_FROM_EMAIL ?? process.env.CONTACT_FROM_EMAIL;

	if (!resendApiKey || !fromEmail) {
		return new Response(
			JSON.stringify({
				error: "Email is not configured. Add RESEND_API_KEY and CONTACT_FROM_EMAIL.",
			}),
			{ status: 500, headers: { "Content-Type": "application/json" } },
		);
	}

	const contentType = request.headers.get("content-type") ?? "";
	const payload = contentType.includes("application/json")
		? await request.json()
		: await request.formData();

	const honeypot = getSubmissionValue(payload, "company");
	if (honeypot) {
		return new Response(JSON.stringify({ ok: true }), {
			status: 200,
			headers: { "Content-Type": "application/json" },
		});
	}

	const name = getSubmissionValue(payload, "name");
	const email = getSubmissionValue(payload, "email");
	const phone = getSubmissionValue(payload, "phone");
	const service = getSubmissionValue(payload, "service");
	const details = getSubmissionValue(payload, "details");

	if (!name || !email || !service || !details || !isValidEmail(email)) {
		return new Response(JSON.stringify({ error: "Please complete the required fields." }), {
			status: 400,
			headers: { "Content-Type": "application/json" },
		});
	}

	const resend = new Resend(resendApiKey);
	const submittedAt = new Date().toLocaleString("en-US", {
		dateStyle: "medium",
		timeStyle: "short",
		timeZone: "America/Los_Angeles",
	});

	try {
		const [ownerEmail, customerEmail] = await Promise.all([
			resend.emails.send({
				from: fromEmail,
				to: toEmail,
				replyTo: email,
				subject: `New Terry Built inquiry from ${name}`,
				html: `${submissionHtml({ name, email, phone, service, details })}<p style="font-family: Arial, sans-serif; color: #5b626d;">Submitted ${escapeHtml(submittedAt)} PT</p>`,
			}),
			resend.emails.send({
				from: fromEmail,
				to: email,
				replyTo: toEmail,
				subject: "We received your Terry Built inquiry",
				html: customerHtml({ name, service }),
			}),
		]);

		if (ownerEmail.error || customerEmail.error) {
			throw new Error(ownerEmail.error?.message ?? customerEmail.error?.message);
		}
	} catch (error) {
		console.error("Resend contact form error", error);

		return new Response(
			JSON.stringify({
				error: "Unable to send your inquiry right now. Please call or email us directly.",
			}),
			{ status: 502, headers: { "Content-Type": "application/json" } },
		);
	}

	return new Response(JSON.stringify({ ok: true }), {
		status: 200,
		headers: { "Content-Type": "application/json" },
	});
};
