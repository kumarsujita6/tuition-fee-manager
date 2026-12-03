# Sujit Tuition Manager

A personal, offline-capable tuition ledger for a teacher. The public app contains only software and an optional fictional demo. The teacher creates a password and imports their own student list on their device.

[Open Sujit Tuition Manager](https://kumarsujita6.github.io/tuition-fee-manager/)

## Start a ledger

1. Open the app in the regular browser you will use for tuition. Create a unique password of at least 12 characters. Keep a safe copy of it.
2. Choose the first fee month. The default is the current month in Asia/Kolkata. An earlier start creates obligations for eligible students from that month.
3. Open **Students → Import students**. Select a private CSV file, or paste comma-separated or tab-separated rows. Use the columns `name,class,monthly_fee`. Review the names, monthly fees and common billing start date, then confirm. Existing name and class matches are skipped.
4. If individual joining dates differ, add those students individually or import in separate batches. Set closures and due dates in **Settings → Edit preferences** before importing if you want them applied to the initial bills.
5. Download the first encrypted backup. Keep the original import CSV, which is readable, in a private place or remove your downloaded copy when you no longer need it.

## Daily use

| Task                                         | Where to go                                                                                                                                                                                     |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full payment                                 | Fee Tracker → Mark as paid → Confirm payment. Defaults to the remaining amount, today and Cash.                                                                                                 |
| Partial or late fee                          | Choose the fee month, tap Mark as paid, then set the amount and the actual payment date.                                                                                                        |
| One receipt for several months               | Expand Allocations, choose Split, enter each month’s share and the total amount received. Add a future fee month if needed. Any remainder stays as advance credit.                              |
| Use an existing advance                      | Choose Use existing advance balance, enter its amount and the allocation for each bill. This creates a zero-cash allocation.                                                                    |
| Discount, concession, waiver, additional fee | Open the month cell in Annual Register → Adjust fee. A waiver clears the remaining bill balance.                                                                                                |
| Correction, reversal or refund               | Transactions → Receipt → Correct, Reverse or Refund. Enter a reason. Corrections reverse and replace the original, while refunds use the actual refund date.                                    |
| Parent message                               | Open a student profile → Generate reminder. An acknowledgement is available from a positive payment receipt. Edit and copy the message, or explicitly open WhatsApp and choose whether to send. |
| Print, save or share a receipt               | Open its receipt in Transactions. Choose Print / PDF, then the browser’s PDF destination, or Share receipt.                                                                                     |
| Add teaching costs                           | Expenses → Add expense. Net income includes cash movements and refunds, less expenses recorded in that period.                                                                                  |
| Promote a class                              | Students → Promote or archive students. Choose the source class, select the group, set the destination, effective month and fee, then confirm. Use Completed / archive for graduating students. |
| Change one student                           | Open their profile → Change class or fee, Archive or Reactivate. Past fee months and posted transactions are preserved.                                                                         |
| Add a class or change default fees           | Settings → Classes and fees. Defaults apply when adding students. Individual fee revisions allow exceptions.                                                                                    |
| Export a report                              | Reports → choose report and filters → XLSX, CSV or Print / PDF. Exported reports contain readable personal information.                                                                         |
| Install on Android                           | Open the published site once in Chrome online. Open the Chrome menu, choose Install app or Add to Home screen and confirm.                                                                      |

## Financial definitions

- **Expected fees** are monthly bill amounts after concessions, additional fees and waivers. There are no payments until a receipt is recorded.
- **Fees collected** in a register are amounts allocated to obligations for that fee month, including payments received on different dates. The register shows current settlement of each bill.
- **Cash received** in the dashboard and income reports is all money received by date, across Cash, UPI, Bank transfer and Other, less refunds and reversals in that date range.
- **Outstanding** is adjusted fees less allocations. Earlier outstanding carries forward unpaid balances without generating additional charges.
- **Advance credit** is net student cash less the allocations posted to that student. Assigning credit to a bill changes the allocation and leaves cash unchanged.
- **Annual projected fees** use the selected month’s active rates multiplied by the number of billable months in a full year. The annual register uses actual enrolment dates and effective revisions, and previews eligible future months. Future cells are obligations or projections, never implied payments.
- **Average monthly cash** uses the tracked months in the selected calendar year through the selected month, including zero collection months. Academic year reports use the configured starting month.
- Money is stored in integer minor units, with INR as the default currency. Changing currency changes the reporting unit and does not perform a foreign exchange conversion.

## Billing and history

Billing runs on unlock and save. Eligible missed months are filled using one bill per student and month, starting at the chosen tracking month and respecting enrolment revisions. Joining during a month incurs the full monthly fee. Archiving takes effect from the selected month. Set the following month to bill through the current month. Changes affecting a bill with posted payments or adjustments require a later effective month. The due day clips to the last calendar day of short months. Set the initial calendar before importing. Once students are enrolled, calendar changes take effect next month and retain earlier non-billable months.

Each transaction has a unique ID and receipt number. Financial corrections append linked entries. Routine student edits, enrolment changes, ledger adjustments and restorations have an audit trail. Confirmed permanent student deletion removes the student’s live financial history and changes reports. Archiving retains it.

## Backups and device transfer

Use **Settings → Download backup** at least weekly. Keep the encrypted `.stmbackup` file outside the browser. To move to a new device, create an empty ledger at the same website, choose **Restore file**, enter the backup’s password, review counts and overlapping IDs, type RESTORE and confirm. The restored data is encrypted under the destination ledger’s password. Restoration replaces the entire destination ledger. There is no merge or automatic sync, so choose one device for recording between transfers.

One encrypted local snapshot is taken before major changes. **Settings → Local snapshot** previews the preceding saved ledger and permits recovery. Snapshots, like the main ledger, can disappear when browser storage is cleared. Older downloaded backups still require the password in use when they were created. Changing the password creates a fresh local snapshot encrypted with the new password. Browser storage persistence is requested where supported.

## Privacy and security model

IndexedDB holds an AES-256-GCM encrypted envelope with a random 128-bit salt, a random 96-bit nonce for every encryption and a PBKDF2-HMAC-SHA256 work factor of 600,000. Web Crypto keys are non-extractable and held only for the unlocked session. A revision check inside an IndexedDB read/write transaction prevents an older tab from overwriting a newer save. The versioned payload is migrated and validated during unlock or restore.

Manual lock, configurable inactivity lock, no analytics, local resources, escaped display text and spreadsheet formula protection are included. The worker caches only the allowlisted application shell. Application updates wait for open tabs to close and do not clear IndexedDB. No server receives the ledger. GitHub still serves normal website requests, and explicitly opening WhatsApp passes the selected message to WhatsApp.

The lock protects data at rest. An unlocked browser, malicious extension, compromised device or untrusted software on the same origin can expose data. GitHub Pages projects under the same account can share an origin. The project path and database name are namespaces, not access controls. A dedicated origin and a trusted device provide stronger isolation. There is no remote login, password reset service or recovery key.

## Build, test and publish

Use Node.js 22 or newer. There are no runtime package dependencies or build-time package downloads.

```sh
npm test
npm run build
python -m http.server 4173 --directory dist
```

Open the localhost address printed by the server. For automated browser verification use Python with Playwright and openpyxl, plus Chrome. The browser tests create temporary fictional data in an isolated browser context.

```sh
CHROME_BIN=/path/to/chrome python tests/browser.py http://127.0.0.1:4173/ --check-update
```

Use the update check only against a local disposable build. It temporarily changes the worker and verifies that a waiting version activates after closing the app. The GitHub Actions workflow tests the ledger, builds the allowlisted files, runs browser checks, and deploys the resulting static artifact. Set the repository Pages source to GitHub Actions. Print/PDF uses the device’s print service.

`app/ledger.js` contains the accounting rules, `app/vault.js` the encryption and persistence layer, `app/reports.js` and `app/exports.js` the reports and local file writers. `app/main.js`, `app/views.js`, `app/forms.js` and `app/ui.js` implement navigation, rendering and user operations. Real imports, backups, student information and generated reports must stay outside this repository.
