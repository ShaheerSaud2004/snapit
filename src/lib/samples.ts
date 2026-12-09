import type { Kind } from "./defs";

export type Sample = {
  id: string;
  kind: Kind;
  name: string;
  src: string;
  /** width / height of the paper */
  ratio: number;
  /** Pre-recorded OpenUI Lang, streamed when no model key is configured. */
  canned: string;
};

const bill = `root = Screen("bill", "Electric bill", "Cascade Power & Light", "You owe $142.86 by Dec 22. That is $46 more than last month, mostly from colder weather.", [pay, cmp, items, facts, help])
pay = PayCard("Cascade Power & Light", 142.86, "2026-12-22", "USD", "4471-208-93", "$5.00 late fee after Dec 22")
cmp = Compare("Up 48% on last month", [{label: "Aug", value: 88.12}, {label: "Sep", value: 84.75}, {label: "Oct", value: 91.30}, {label: "Nov", value: 96.40}, {label: "Dec", value: 142.86}], "$", "You used 1,184 kWh against 792 kWh last period. Average temperature dropped from 51°F to 38°F, so this looks like heating, not an error.")
items = LineItems("What you are paying for", [{label: "Basic service charge", amount: 12.00}, {label: "Energy use, 1,184 kWh", amount: 109.52}, {label: "Winter peak adjustment", amount: 9.84, flag: "New this period"}, {label: "City franchise fee", amount: 4.60}, {label: "State & local taxes", amount: 6.90}])
facts = Facts([{label: "Account", value: "4471-208-93"}, {label: "Service period", value: "Nov 4 – Dec 3"}, {label: "Service address", value: "14 Alder Court, Apt 3B"}, {label: "Last payment", value: "$96.40 on Nov 19"}])
help = Contact("Cascade Power & Light", "Customer service", "1-800-555-0119", "help@cascadepl.example", "Mon–Fri 7am–7pm")`;

const ticket = `root = Screen("ticket", "Parking citation", "City of Portland", "A $65 fine for an expired meter on SE Hawthorne. Pay by Jan 2 or ask for a review by Dec 24.", [alert, fork, facts])
alert = Alert("warn", "The ticket describes a different car", "It lists a blue Honda Accord. Your profile says you drive a gray Honda Civic with this plate. An error in the vehicle description is something a reviewer can dismiss a citation for.")
fork = Paths("How do you want to handle it?", [contest, payit], "Contesting costs nothing and the vehicle description is wrong, so it is worth a try. If the review fails you still owe $65, not more, as long as you ask before Dec 24.")
contest = Path("Contest it", "Free · reply in 2–4 weeks", [due, letter, proof])
payit = Path("Pay $65", "Done in 10 seconds", [pay])
due = Deadline("Request a review by", "2026-12-24", "21 days from the issue date. After this you can only pay.")
letter = Letter("Parking Review, City of Portland", "Request for review: Citation PK-2291847", "To the Parking Review office,\\n\\nI am writing to request a review of citation PK-2291847, issued on December 3, 2026 at 4:42 PM on the 1200 block of SE Hawthorne Blvd (meter H-1207).\\n\\nThe citation identifies the vehicle as a blue Honda Accord. The vehicle registered to plate 7KLM 204 is a gray 2019 Honda Civic. Because the make, model and color recorded do not match my vehicle, I believe the citation was issued in error or contains a material mistake, and I ask that it be dismissed.\\n\\nI have attached a photo of my vehicle showing its color and model, a copy of my registration, and a photo of the citation.\\n\\nPlease send your decision to maya.rahman@example.com or to the address below.\\n\\nThank you for your time.\\n\\nMaya Rahman\\n14 Alder Court, Apt 3B\\nPortland, OR 97214\\n(503) 555-0142", "parkingappeals@portland.example")
proof = Checklist("Attach before you send", [{label: "Photo of your car", detail: "Show the color, the Civic badge and the plate in one shot"}, {label: "Vehicle registration", detail: "The page that lists make, model and color"}, {label: "Photo of the citation", detail: "The one you just snapped works"}])
pay = PayCard("City of Portland Parking", 65, "2027-01-02", "USD", "PK-2291847", "Rises to $95 after Jan 2")
facts = Facts([{label: "Citation", value: "PK-2291847"}, {label: "Issued", value: "Dec 3, 4:42 PM"}, {label: "Where", value: "1200 blk SE Hawthorne"}, {label: "Violation", value: "Overtime, 2 hr meter"}, {label: "Plate", value: "7KLM 204 (OR)"}, {label: "Officer", value: "#3318 R. Delgado"}])`;

const prescription = `root = Screen("prescription", "Amoxicillin, 7 days", "Greenleaf Pharmacy", "One capsule three times a day for a week. Finish the whole bottle even if you feel better.", [sched, warn, supply, facts, doc])
sched = DoseSchedule("Amoxicillin", "500 mg capsule", "Take 1 capsule by mouth three times daily for 7 days.", [{time: "08:00", label: "With breakfast", amount: "1 capsule"}, {time: "14:00", label: "After lunch", amount: "1 capsule"}, {time: "20:00", label: "With dinner", amount: "1 capsule"}], 7)
warn = Alert("warn", "Label warnings", "Finish all of this medication. Take it with food if your stomach gets upset. Do not use it if you are allergic to penicillin.")
supply = Refill(21, 3, "2026-12-07", 0, "Greenleaf Pharmacy", "(503) 555-0155")
facts = Facts([{label: "Rx number", value: "7730412"}, {label: "Patient", value: "Maya Rahman"}, {label: "Prescriber", value: "Dr. Lena Park, MD"}, {label: "Looks like", value: "Pink/blue capsule, A 45"}])
doc = Contact("Greenleaf Pharmacy", "Questions about this medicine", "(503) 555-0155")`;

const form = `root = Screen("form", "Field trip permission slip", "Lincoln Elementary School", "Zayd's class visits Riverbend Science Museum on Fri Dec 18. Sign and return this by Tue Dec 15, with $12.", [filled, due, money, sign])
filled = FilledForm("Permission slip", [{label: "Student name", value: "Zayd Rahman", source: "profile"}, {label: "Grade / Teacher", value: "4th · Ms. Okafor", source: "paper"}, {label: "Parent / guardian name", value: "Maya Rahman", source: "profile"}, {label: "Daytime phone", value: "(503) 555-0142", source: "profile", kind: "phone"}, {label: "Email", value: "maya.rahman@example.com", source: "profile"}, {label: "Emergency contact", value: "Idris Rahman (uncle)", source: "profile"}, {label: "Emergency contact phone", value: "(503) 555-0177", source: "profile", kind: "phone"}, {label: "Allergies or medical conditions", value: "Peanut allergy. Carries an EpiPen.", source: "profile"}, {label: "Carrying medication on the trip?", value: "Yes", source: "profile", kind: "yesno"}, {label: "Lunch", value: "", source: "ask", kind: "choice", options: ["Bringing lunch from home", "School sack lunch"]}, {label: "I can chaperone", value: "", source: "ask", kind: "yesno"}, {label: "Photos may be shared in the newsletter", value: "", source: "ask", kind: "yesno"}])
due = Deadline("Return the slip by", "2026-12-15", "Trip is Fri Dec 18, 8:45 AM to 2:30 PM, by school bus.")
money = Alert("info", "Send $12 with the slip", "Cash or a check payable to Lincoln PTA. Because of the peanut allergy, the sack lunch is worth checking with the office before you pick it.")
sign = Signature("Maya Rahman", "I give permission for Zayd to attend the field trip on December 18, 2026.")`;

export const samples: Sample[] = [
  { id: "bill", kind: "bill", name: "Electric bill", src: "/samples/bill.svg", ratio: 800 / 1040, canned: bill },
  { id: "ticket", kind: "ticket", name: "Parking ticket", src: "/samples/ticket.svg", ratio: 560 / 1040, canned: ticket },
  { id: "prescription", kind: "prescription", name: "Prescription", src: "/samples/prescription.svg", ratio: 800 / 560, canned: prescription },
  { id: "form", kind: "form", name: "School form", src: "/samples/form.svg", ratio: 800 / 1040, canned: form },
];

export const sampleById = (id?: string | null) => samples.find((s) => s.id === id);
