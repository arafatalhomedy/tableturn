# Client rules and their tests

Each client rule from the BRD, and the test that proves it. Tests are in server/test.

| Rule | Section | Test name | Status |
| --- | --- | --- | --- |
| 5% GST is added on the bill | 11, rule 1 | pricing: adds size price and choices, then 5% GST | Done |
| Happy hour: 20% off marked drinks, Monday to Friday, 4:00 to 6:59 pm, not at Koregaon Park | 11, rule 2 | pricing: keeps Happy Hour at 6:59 pm and ends it at 7:00 pm; gives no Happy Hour on Saturday; gives no Happy Hour at a cafe with no rule | Done |
| The discount is taken from the full drink, with its choices | 11, rule 3 | pricing: takes 20% off the whole drink in Happy Hour | Done |
| One drink per card on the bar screen | 11, rule 4 | To write (needs the kitchen tickets) | Not done |
| A cancellation needs a reason; "other" needs a note | 11, rule 5 | orders: lets a cashier cancel an unstarted order with a reason; needs a note when the reason is OTHER | Done |
| Nothing is deleted, only made inactive | 11, rule 6 | deactivatedAt: records when a company and outlet are switched off. Items and users: to write | Partly done |
| The price is fixed when the order is paid | 7.3, R13 | To write | Not done |
| After the bar starts, only a manager can cancel | 7.4, R18 | orders: refuses a cashier cancelling after the bar has started; lets a manager cancel after the bar has started | Done |
| A choice that removes an allergen is marked (DAIRY FREE) | 7.5, R20 | To write | Not done |
| Two waiting guests with the same name are told apart (token) | 7.5, R22 | To write | Not done |
| Sold out by cafe, by item or by one choice | 7.6, R25 | orders: refuses a sold-out item from the counter and the table QR; refuses only orders with the sold-out choice | Done |

Packing is named on the task card but is not in the BRD or the design document. It goes in the release note with this reason, unless the client explains it.
