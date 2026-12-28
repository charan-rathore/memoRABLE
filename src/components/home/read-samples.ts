export type Sample = { id: string; name: string; file: string; hint: string; text: string };
export const SAMPLES: Sample[] = [
  { id: "notes", name: "Meeting notes", file: "checkout-planning.md", hint: "Change a name or a date.", text: `# Checkout planning, 12 January

We looked at why people leave at the payment step. 31% drop off there, up from 24% in October.

We agreed to move the wallet button above the card form.
We are not going to redesign the whole page this quarter.

Priya will ship the new order by Friday 16 January.
Leo to ask support for the ten most common complaints.

If this slips past the January sale we lose the busiest week.
Do we also want Apple Pay on the web?` },
  { id: "invoice", name: "Invoice", file: "invoice-2044.md", hint: "Change $3,500 and watch the sum.", text: `# Invoice INV-2044

Bill to: Meridian Ports
Issued: 15 July 2026
Due: 14 August 2026

Fleet analytics, 40 seats: $12,000
Onboarding workshop: $3,500
Subtotal: $15,500
VAT (20%): $3,100
Total: $18,600` },
  { id: "incident", name: "Incident", file: "uploads-incident.md", hint: "Tick a box, or add a line.", text: `# Uploads were down for 47 minutes

14:05 A config change set the upload limit to 0
14:23 Alerts fired, 18 minutes late
14:52 The change was rolled back

1,280 uploads failed. No files were lost.

What we are changing
- [x] Roll back the change
- [ ] Sam: read the limit from one place, by 10 December
- [ ] Priya: alert when uploads fail for 2 minutes

We will not add a manual approval step, because it would not have caught this.` },
  { id: "email", name: "Email", file: "northwind-renewal.txt", hint: "Paste one of yours.", text: `Subject: Northwind renewal

Hi team,

They want to stay, but at $84,000 a year instead of $96,000. Their contract ends on 28 February 2027.

I told Dana we can wait. She said she needs to check with finance and will reply by Thursday.

If we don't fix slow exports they may still leave.
Can the export fix be live before February?

Thanks,
Marco` },
];
