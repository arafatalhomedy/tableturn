# TableTurn Decision Log

This file records every client answer or agreement that changes the build, with its date.
Client contact: Aditi Joshi (Operations Lead). Team contact: Karthika Devi S.
Point numbers follow the numbered list the team sent on 14 December 2026.

Status:
- Confirmed: the client has decided.
- Accepted assumption: the client accepted it for now and may change it after reading this log.
- Team decision: the team chose it because the design document does not name it. Pending team confirmation where stated.

## Decisions

| No. | Date | Point | Decision | Status | Source |
|-----|------|-------|----------|--------|--------|
| D1 | 14 Dec 2026 | 1. Table-QR payment | Pay first. A table-QR drink reaches the bar only after payment is recorded at the counter or by a server. | Confirmed | Aditi Joshi, 14 Dec |
| D2 | 14 Dec 2026 | 2. Food and drink in one order | The guest's name is called when the drink is ready. Food is brought to the table or called separately by the kitchen. | Confirmed | Aditi Joshi, 14 Dec |
| D3 | 14 Dec 2026 | 3. GST in the item file | Prices marked "+GST" exclude GST. Plain numbers at Koregaon Park exclude GST. Plain numbers ending in odd amounts (for example, 231) include GST: divide by 1.05 and round to the nearest rupee. Neha will check the load report. | Confirmed (clarified in D14) | Aditi Joshi, 14 Dec |
| D4 | 14 Dec 2026 | 4. Blank cafe prices | A blank price means the item is not sold at that cafe. It is marked unavailable there. | Accepted assumption | Team, 14 Dec; accepted by Aditi Joshi, 14 Dec |
| D5 | 14 Dec 2026 | 5. Seasonal items | Only Gingerbread Latte and Pumpkin Spice Latte are on sale, until 15 January 2027. Strawberry Frappe, Diwali Kaju Latte, Monsoon Masala Mocha and Mango Cold Brew are off. | Confirmed | Aditi Joshi, 14 Dec |
| D6 | 14 Dec 2026 | 6. Choices by cafe | A choice can be switched off at one cafe, for example no almond milk or oat milk at Aundh on Mondays. | Confirmed | Aditi Joshi, 14 Dec |
| D7 | 14 Dec 2026 | 7. Duplicate codes and sizes | Items are kept separate by normalised name. Regular and Large are grouped as sizes of one item (83 rows become 62 items). Old codes are kept for reference. | Accepted assumption | Team, 14 Dec; accepted by Aditi Joshi, 14 Dec |
| D8 | 14 Dec 2026 | 8. Happy hour | 20% off on drinks flagged in the item file, for both sizes, Monday to Friday, 4.00 to 6.59 pm, not at Koregaon Park. Cortado's "50%" is changed to 20%. | Accepted assumption | Team, 14 Dec; accepted by Aditi Joshi, 14 Dec |
| D9 | 14 Dec 2026 | 9. Choice prices | Each of the 11 choices with several prices gets one standard price, the most common in the sheet (for example, oat milk Rs 60, almond milk Rs 70, extra shot Rs 60). | Accepted assumption | Team, 14 Dec; accepted by Aditi Joshi, 14 Dec |
| D12 | 14 Dec 2026 | Point of contact | Karthika Devi S is the team's single point of contact. All answers stay on one thread. | Confirmed | Aditi Joshi, 14 Dec |
| D13 | 14 Dec 2026 | Design approval | The design document is not sent for approval until all answers are in. | Confirmed | Aditi Joshi, 14 Dec |
| D14 | 15 Dec 2026 | 3. GST (clarifies D3) | Cortado at Koregaon Park (231) includes GST. A plain price ending in an odd amount includes GST at every cafe, including Koregaon Park: divide by 1.05 and round to the nearest rupee (231 becomes 220). | Confirmed | Aditi Joshi, 15 Dec |
| D15 | 15 Dec 2026 | 6. Choices by cafe (clarifies D6) | The Aundh rule is a weekly rule. The system switches off almond milk and oat milk at Aundh automatically every Monday. No manager action is needed. | Confirmed | Aditi Joshi, 15 Dec |
| D16 | 15 Dec 2026 | Design approval (updates D13) | | | |
| D17 | 19 Dec 2026 | Cross-company test endpoint | Use GET /api/v1/outlets/{id}/menu from the design document, Section 6.1. Cross-company IDs return 404. | Confirmed (per design document) | Design document Section 6.1; Team, per Aditi Joshi's reply, 19 Dec |
| D18 | 19 Dec 2026 | JWT, password hashing and test libraries | Not named in the design document. Chosen: jsonwebtoken (JWT), bcrypt cost 12 (hashing), Vitest (tests). | Accepted assumption (pending team confirmation) | Design document Sections 2.2, 6.1, 11; Team, 19 Dec |
| D20 | 19 Dec 2026 | Status code for a role that is not allowed | 403 Forbidden is returned when a logged-in user's role does not permit the action. The design document does not name a code. | Team decision (pending team confirmation) | Team, 19 Dec |
| D21 | 19 Dec 2026 | Health check routes | `/health` (task card, Render) checks that the server is running. `/api/v1/health` (design Section 6.1) also checks the database, and later Redis. Both stay. | Team decision (pending team confirmation) | Design document Section 6.1; task card; Team, 19 Dec |
| D22 | 19 Dec 2026 | Login attempt limit | Not named in the design document. Chosen: 5 failed tries per email within 15 minutes, then the email is refused for 15 minutes. Stored in memory until Redis is added. | Team decision (pending team confirmation) | Skill rule 6.11; Team, 19 Dec |

## How to update this log

- When the client answers something, add a new row with the date.
- Never delete a row. If a decision changes, add a new row that says which row it replaces (for example, "Replaces D4").
