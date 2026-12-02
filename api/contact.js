// POST /api/contact: Contact Us form.
// Emails the inquiry to CONTACT_TO and a confirmation to the visitor.
import { handle, mailer, line, text, email, personName, InputError, detailsTable, detailsText, branded, escapeHtml, PHONE } from "./_lib/mail.js";

// Keep in sync with the "Inquiry type" options in index.html.
const INQUIRY_TYPES = [
  "Web Application",
  "Mobile Application",
  "Business Process Application",
  "Seva Desk Demo",
  "Training – Entry Level (Java & Spring Boot)",
  "Training – Mid Level (Cloud & AI)",
  "Training – Advanced Level (Agentic AI)",
  "Other",
];
const BUDGETS = ["", "Under $2,000", "$2,000 – $5,000", "$5,000 – $15,000", "$15,000+"];

export default function handler(req, res) {
  return handle(req, res, async (body, cfg) => {
    const name = personName(body.name);
    const visitor = email(body.email);
    const phone = line(body.phone, "phone", { max: 40 });
    const company = line(body.company, "company", { max: 120 });
    const inquiry = line(body.inquiry_type, "inquiry type", { required: true, max: 80 });
    if (!INQUIRY_TYPES.includes(inquiry)) throw new InputError("Please choose an inquiry type.");
    const budget = line(body.budget, "budget", { max: 40 });
    if (!BUDGETS.includes(budget)) throw new InputError("Please choose a budget from the list.");
    const message = text(body.message, "your message", { required: true, max: 5000 });

    const rows = [
      ["Name", name], ["Email", visitor], ["Phone", phone], ["Company", company],
      ["Inquiry type", inquiry], ["Budget", budget], ["Message", message],
    ];
    const transport = mailer(cfg);

    // 1. Inquiry to Tech Express
    await transport.sendMail({
      from: `"Tech Express Website" <${cfg.user}>`,
      to: cfg.contactTo,
      replyTo: { name, address: visitor },
      subject: `New Tech Express inquiry: ${inquiry} from ${name}`,
      text: `New inquiry from the website\n\n${detailsText(rows)}`,
      html: `<p style="font-family:Arial,sans-serif">New inquiry from the website. Reply to this email to answer ${escapeHtml(name)}.</p>${detailsTable(rows)}`,
    });

    // 2. Confirmation to the visitor (only fixed text plus validated fields)
    await transport.sendMail({
      from: `"Tech Express" <${cfg.user}>`,
      to: { name, address: visitor },
      replyTo: cfg.user,
      subject: "We received your message – Tech Express",
      text:
`Hi ${name},

Thank you for contacting Tech Express! We've received your inquiry about "${inquiry}" and will get back to you within one business day.

Want to talk sooner? Book a free 30-minute consultation (Mon–Thu, 4–8 PM EST) at https://www.techexpressapp.com, reply to this email or call ${PHONE}.

Best regards,
Tech Express
https://www.techexpressapp.com`,
      html: branded("Thanks for reaching out!", `
<p>Hi ${escapeHtml(name)},</p>
<p>Thank you for contacting Tech Express! We've received your inquiry about <strong>${escapeHtml(inquiry)}</strong> and will get back to you within one business day.</p>
<p>Want to talk sooner? <a href="https://www.techexpressapp.com" style="color:#0E9384;font-weight:bold">Book a free 30-minute consultation</a> (Mon–Thu, 4–8 PM EST), reply to this email or call ${PHONE}.</p>`),
    });
  });
}
