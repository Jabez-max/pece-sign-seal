PECE SIGN AND SEAL — REQUIREMENT I: FOLLOW-UP NOTIFICATIONS
LOCAL INSTALLATION PACKAGE

WHAT THIS ADDS
1. One customer inquiry status-update email after an inquiry has remained in
   `pending` or `reviewing` for at least 2 days.
2. One quotation response reminder after a quotation has remained in `sent`
   for at least 3 days, provided it has not expired.
3. A FollowUpNotification MongoDB collection records sent follow-ups and
   prevents the same follow-up from being sent again for the same record.
4. A protected scheduler endpoint with a dry-run mode.

FILES
- models/FollowUpNotification.ts
- lib/email-follow-ups.ts
- app/api/cron/customer-follow-ups/route.ts

IMPORTANT BEHAVIOR
- Existing inquiry acknowledgments and quotation confirmation emails are not
  changed.
- Inquiry follow-ups are skipped when inquiry status is `quoted` or `closed`.
- Quotation follow-ups are sent only while quotation status is `sent` and its
  validUntil date has not passed.
- Accepted, rejected, expired, and draft quotations are not followed up.
- Only one inquiry follow-up and one quotation follow-up are sent per record.
- The messages are transactional follow-ups related to a customer's existing
  inquiry or quotation; they are not marketing campaigns.
- This endpoint does not run automatically by itself. For now it is called
  manually for local testing. Scheduler hosting configuration can be done
  later after all pending requirements and local tests are complete.

INSTALL
1. Extract this ZIP into the project root and merge the folders.
2. Confirm the existing `lib/email.ts` exports `sendEmail` and
   `escapeEmailHtml`. The currently installed PECE email service does export
   both helpers.
3. Keep your existing CRON_SECRET in `.env.local` (do not paste it into chat).
4. Start the local project with `npm.cmd run dev`.

DRY-RUN TEST (PowerShell)
$secret = "YOUR_LOCAL_CRON_SECRET"
$headers = @{ Authorization = "Bearer $secret" }
Invoke-RestMethod `
  -Uri "http://localhost:3000/api/cron/customer-follow-ups?dryRun=true" `
  -Headers $headers `
  -Method Get

The dry run sends no email and writes no follow-up logs. It returns counts
for scanned inquiries, scanned quotations, and wouldSend.

ACTUAL SEND TEST
Only after verifying that every eligible record uses a test email address,
call the endpoint without `?dryRun=true`:

Invoke-RestMethod `
  -Uri "http://localhost:3000/api/cron/customer-follow-ups" `
  -Headers $headers `
  -Method Get

Do not run actual mode against live customer records during testing.

LOCAL VALIDATION
After installing, run:
- npx.cmd tsc --noEmit
- npm.cmd run build

This package was prepared against the project fields and status values
visible in the shared PECE source files. It has not been installed into or
run against the user's local MongoDB instance, so the project typecheck,
build, and runtime tests must still be completed locally.
