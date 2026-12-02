// POST /api/book: free consultation booking request.
// Emails the request to BOOKING_TO and a confirmation to the visitor.
import { handle, mailer, line, text, email, personName, InputError, detailsTable, detailsText, branded, escapeHtml, PHONE } from "./_lib/mail.js";

// Keep in sync with the booking settings in index.html (CONFIG.booking*).
const DAYS = [1, 2, 3, 4];      // Mon–Thu
const START_HOUR = 16;          // 4 PM EST
const END_HOUR = 20;            // 8 PM EST
const SLOT_MINUTES = 30;
const WEEKS_AHEAD = 3;

function todayInET() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = t => +parts.find(p => p.type === t).value;
  return Date.UTC(get("year"), get("month") - 1, get("day"));
}

function checkDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
  if (!m) throw new InputError("Please choose a date.");
  const ts = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(ts);
  const today = todayInET();
  const latest = today + (WEEKS_AHEAD * 7 + 1) * 86400000;
  if (d.getUTCDate() !== +m[3] || ts < today || ts > latest || !DAYS.includes(d.getUTCDay())) {
    throw new InputError("That date isn't available. Please choose another.");
  }
  return d.toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

function fmt(mins) {
  const h = Math.floor(mins / 60), mm = mins % 60;
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function checkTime(value) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(value ?? ""));
  if (!m) throw new InputError("Please choose a time.");
  const mins = +m[1] * 60 + +m[2];
  if (mins < START_HOUR * 60 || mins + SLOT_MINUTES > END_HOUR * 60 || (mins - START_HOUR * 60) % SLOT_MINUTES) {
    throw new InputError("That time isn't available. Please choose another.");
  }
  return `${fmt(mins)} – ${fmt(mins + SLOT_MINUTES)} EST`;
}

export default function handler(req, res) {
  return handle(req, res, async (body, cfg) => {
    const date = checkDate(body.date);
    const time = checkTime(body.time);
    const name = personName(body.name);
    const visitor = email(body.email);
    const phone = line(body.phone, "your phone", { required: true, max: 40 });
    const company = line(body.company, "company", { max: 120 });
    const details = text(body.project_details, "what you'd like to discuss", { required: true, max: 3000 });
    const tz = line(body.visitor_time_zone, "time zone", { max: 60 });

    const rows = [
      ["Date", date], ["Time", time], ["Name", name], ["Email", visitor], ["Phone", phone],
      ["Company", company], ["Visitor time zone", tz], ["Wants to discuss", details],
    ];
    const transport = mailer(cfg);

    // 1. Booking request to Tech Express
    await transport.sendMail({
      from: `"Tech Express Website" <${cfg.user}>`,
      to: cfg.bookingTo,
      replyTo: { name, address: visitor },
      subject: `Consultation request: ${date}, ${time} – ${name}`,
      text: `New free consultation request\n\n${detailsText(rows)}\n\nReply to this email to confirm with ${name}.`,
      html: `<p style="font-family:Arial,sans-serif">New free consultation request. Reply to this email to confirm with ${escapeHtml(name)}.</p>${detailsTable(rows)}`,
    });

    // 2. Confirmation to the visitor (only fixed text plus validated fields)
    const when = `${date}, ${time}`;
    await transport.sendMail({
      from: `"Tech Express" <${cfg.user}>`,
      to: { name, address: visitor },
      replyTo: cfg.bookingTo,
      subject: `Your Tech Express consultation request – ${date}`,
      text:
`Hi ${name},

Thank you for booking a free 30-minute consultation with Tech Express!

Your requested time:
${when}

We'll email you shortly to confirm this slot and send the meeting link.

Need to reschedule or have questions? Just reply to this email or call ${PHONE}.

Best regards,
Tech Express
https://www.techexpressapp.com`,
      html: branded("Your consultation request is in!", `
<p>Hi ${escapeHtml(name)},</p>
<p>Thank you for booking a <strong>free 30-minute consultation</strong> with Tech Express!</p>
<p style="background:#E6FAF7;border-radius:10px;padding:14px 16px;color:#0B1F3A"><strong>Your requested time</strong><br>${escapeHtml(when)}</p>
<p>We'll email you shortly to confirm this slot and send the meeting link.</p>
<p>Need to reschedule or have questions? Just reply to this email or call ${PHONE}.</p>`),
    });
  });
}
