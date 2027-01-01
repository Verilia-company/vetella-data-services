# Vetella AI Data Services

The Vercel app serves the website from public/ and runs the workspace API in api/workspace.mjs. The API uses Neon Auth and the Neon Data API. The unified sign-in, registration and invitation page is /auth. Google, One Tap and verified email/password sign-in are shared by the contributor portal, client workspace and the course editor. Account roles are chosen once. Administrator access follows the existing Google email invitation workflow.

## Running locally

Use Node 24. In PowerShell, set `$env:WORKSPACE_ENV = "development"`. On macOS or Linux, run `export WORKSPACE_ENV=development`. Run the following from the repository root.

```sh
node server/build.mjs
npm test
npm start
```

Open http://localhost:3000/workspace. Full sign-in and workspace actions use the development branch's `WORKSPACE_SERVICE_KEY` in the server process environment. The public repository ships example course content. Supply the authorized private course package as `server/courses.json` in deployments that need the full curriculum. Vercel production receives the full curriculum through the sensitive `VETELLA_COURSES_BR_BASE64` environment variable (Brotli-compressed course JSON, then Base64 encoded).

## Database setup

For a fresh environment, enable Neon Auth with Google and the Neon Data API. Register the browser origin in Neon Auth and under Authorized JavaScript origins in the Google Web OAuth client. Register the Neon callback URL with Google. Enable email/password and six-digit email verification in Neon Auth. Password recovery uses an emailed code. Apply server/studio.sql, server/workspace.sql and server/studio-access.sql in that order. Apply `server/workspace-discussion.sql` then `server/workspace-community.sql` and `server/workspace-chats.sql` after the workspace schema is installed or upgraded. Set `WORKSPACE_DISCUSSIONS=enabled` in the server environment after applying that migration. For an existing Course Studio installation, apply the latter two migrations to preserve its course data and administrators. Apply `server/web-push.sql` after `server/studio-access.sql` to add the browser notification devices table and its functions (see Browser notifications). Then apply `server/sale-recipients.sql` and `server/payment-followup.sql`, in that order (see Unfinished payments). Apply `server/account-deletion.sql` last (see Account deletion).

For a new database, use the database owner connection to insert the verified Google email of the first administrator into `studio_private.admins` with `accepted=true`. Store the email in lowercase. Subsequent administrators can be invited through Workspace → Users.

Generate a separate high-entropy secret for each database branch. Store its SHA-256 hexadecimal digest in workspace_private.control (singleton=true, key_hash=digest). Configure the matching raw WORKSPACE_SERVICE_KEY only in the Vercel server environment. WORKSPACE_ENV=development selects the development branch. Production uses the production branch by default. No credentials are distributed in this package.

## Operations

Client briefs, tasks, review history, specialist credentials, contributor progress, orders, discounts and enquiries use the database. A paid order opens access after an administrator records a verified payment reference. Refund and payout actions record transfers completed through the team's payment channel. Course content and quizzes are served through the API. The course editor uses the existing versioned publishing and invitation functions.

Local demonstration accounts have no standing in the connected workspace. A learner may import lesson tracking and practical text through the Academy backup control. Quiz credit is awarded by the server. Unsigned free-course practice and unfinished form drafts can be stored on a device.

## Course pricing tests

Courses whose pricing mode is not Fixed take part in the price test `academy-ugx-v1`. Each signed-in contributor receives UGX 5,000, 15,000, 30,000 or 50,000 per course, and the price stays the same across visits.

A price counts as seen once per learner and course, the first time at least half of it is on screen: on a catalogue card, in the learning list, in a course recommendation, or at checkout. Each view records where it was first seen and when checkout was opened. Workspace → Price tests reports "Saw price" and "Opened checkout", and paid conversion is buyers divided by learners who saw the price. Views recorded before this change came from checkout only, so they count as both.

Contributors assigned more than UGX 10,000 can choose "Request sponsorship" at checkout. The sponsorship test `academy-sponsor-v1` gives each learner one of three options for that course. The split is independent of the price split.

- Choose an amount: UGX 5,000, 7,500 or 10,000.
- Name your amount: the learner enters what they can afford. The server accepts whole amounts from UGX 5,000 up to below the assigned price. The page doesn't show this range. Amounts outside it are refused without stating the minimum.
- 50% sponsorship: redeem half the assigned price.

Each offer lasts 24 hours and is valid once per course every 30 days. No sponsored price is below UGX 5,000. An order placed before the offer expires keeps the sponsored amount, even if payment is confirmed later. A sponsored price can't be combined with a discount code. Orders record the assigned price in `price` and the sponsored price in `sponsoredPrice`. Workspace → Price tests shows requests by assigned price and results by option, including revenue per request and course completions. The rules are in `public/assets/sponsorship.js` and `server/sponsorship.mjs`. Sponsorship records use the existing workspace records table, so no database migration is needed.

## Unfinished payments

A course order stays pending until Mobile Money confirms it. The server follows up on pending orders without anyone opening the checkout page:

1. It asks ioTec for the result of any prompt that was sent. A paid prompt unlocks the course and sends the receipt. A failed prompt records the provider's reason and tells the learner.
2. It reminds the learner 1 hour, 24 hours and 3 days after the order was placed, in the workspace inbox, by email and by browser notification. The third reminder gives the closing time. No reminder is sent while a prompt is still waiting for an answer, or to a paused account. An order older than one stage gets only the latest due reminder.
3. At the second reminder, orders of UGX 30,000 or more raise a "Call learner about unfinished payment" notice for administrators.
4. The order closes 4 days after it was placed, and never less than 24 hours after the final reminder. A closed order has the status `expired` and shows as "Closed unpaid". It releases reserved learning points, cancels a pending referral and ends a sponsored price. The learner can order again.

Reminders never include discounts, so they don't affect the price or sponsorship tests. Workspace → Orders shows each unfinished order's stage, such as "Prompt sent, no answer yet" or "Last attempt failed: …", and flags orders that need a call. The rules are in `public/assets/payment-followup.js` and `server/payment-followup.mjs`.

Runs start in two ways. In production, a workspace request starts a run in the background, at most every 5 minutes per server. A daily Vercel scheduled job calls `/api/payment-followup` at 05:17 UTC (08:17 in Kampala) to cover quiet periods. The database allows one run every 10 minutes across all servers. If `CRON_SECRET` is set in Vercel, the scheduled call can start a run after 1 minute and returns its counts. Other callers get only `{ok:true}`.

Runs have no signed-in user, so they use the functions in `server/payment-followup.sql`. These run as the Data API's anonymous role, using an anonymous token from Neon Auth because the Data API refuses requests without one, and require the workspace service key. They can read only pending orders, paused accounts and the referral records attached to pending orders. They can change only pending orders and those referral records, and add notices. They can't delete an order.

### Failed Mobile Money payments

Each order keeps its last ten prompts and how each ended (`paymentAttempts`), with ioTec's reason sorted into a group: low balance, prompt not approved in time, wrong PIN, cancelled on phone, over the Mobile Money limit, number can't pay, request not accepted, or other (`public/assets/payment-failure.js`). Buyers see advice for that group after a failed prompt and when they return to the order. Before paying, the checkout lists what they need: enough balance, an unlocked phone, and their PIN within about a minute. Admins see a 30-day breakdown of failure reasons above the order list. Orders from before this change show only their latest failure.

## Account deletion

Administrators can permanently delete a member's account from Operations → People. Open "Delete account" under the person and type their email to confirm. You can't delete your own account. You also can't delete another administrator until their administrator access has been removed.

Deletion runs in one database transaction (`public.workspace_delete_account` in `server/account-deletion.sql`), so it either completes fully or changes nothing. It can't be undone.

- Deleted: the sign-in, with its sessions, linked Google account and pending codes. Also the profile, learning progress, certificates, applications, unpaid or unfinished orders and submissions, notifications, enquiries, push devices, analytics, agent access and pending administrator invitations.
- Kept under a random `deleted-…` alias with the name, email and phone removed: paid or refunded orders (amount, date, course and Mobile Money reference), contributor payouts already made, and price-test views and sponsorships. This keeps revenue and test results correct.
- Chats: messages with no replies are deleted. A message someone replied to stays in the thread as "This message was deleted." from "Deleted member".
- Other members' records: referrals show "Deleted member". Open referral rewards for the person's unpaid or free enrolments are cancelled. Task assignments are cleared. Any other mention of the email is replaced with the alias.

## Browser notifications

Workspace notifications can also arrive as browser push messages, signed with a VAPID key pair. Push stays off until both keys are set. Signed-in members then see "Browser notifications are temporarily unavailable" under Notifications.

1. Apply `server/web-push.sql` to each database branch (see Database setup). It stores up to eight devices per member, allows one test message every 30 seconds per device and removes subscriptions that the push service reports as expired.
2. Generate one key pair per environment with the bundled package: `npx web-push generate-vapid-keys`. Both keys are URL-safe Base64 without padding. The public key is 65 bytes and the private key is 32 bytes.
3. In Vercel, add `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` to the Production environment. Mark the private key as Sensitive. Copy each key with no spaces or line breaks. A key that fails the length and format check turns push off without an error.
4. Redeploy production. Vercel applies new environment variables only to deployments created after they are saved.
5. Sign in on the live site, open Notifications, choose "Enable on this device", then "Send a test".

Both keys must come from the same generated pair. A mismatched pair passes the format check, but every push service rejects the messages. The test then reports "The browser push service could not accept this test" and the function log shows `Browser push delivery failed 403`. Hobby plans keep runtime logs for about an hour.

To replace the keys, generate a new pair and update both variables, then redeploy. Existing subscriptions were made with the old public key and stop receiving messages. Devices where notifications are already allowed subscribe again with the new key the next time the workspace opens. Push messages are signed with `mailto:info@vetella.tech` as the VAPID contact.

Preview deployments disable the workspace API, so push works only in production and in local runs. For a local run, export both variables in the shell before `npm start`.

### How members turn notifications on

- **At workspace start.** About 2.5 seconds after the workspace opens, members who haven't decided yet see a request styled like their phone's own permission dialog: an iOS alert on iPhone and iPad, an Android dialog elsewhere. It follows the phone's light or dark mode. "Allow" opens the browser's real permission prompt.
- **At useful moments.** The same request appears after a member sends a task application, submits work or starts a Mobile Money payment, with wording that fits that moment.
- **Not now.** The request waits 3 days, then 14, then 45, then 90. A request tied to an action can appear again after 24 hours. After four refusals it stops. A member who turns notifications off under Notifications is never asked again on that device. The request waits for any other open dialog, such as the install prompt, to close first.
- **Staying connected.** Each time the workspace opens it re-saves the device's subscription, at most weekly, without asking anything. The service worker re-subscribes when the browser replaces a subscription. Devices not re-saved for 90 days are removed.

### What a notification looks like

- **Content.** The notice's title and its short detail, such as a course or task name. Chat notices never include the message text.
- **Grouping.** Several notices from one action become a single notification ("And 1 more update.").
- **Priority.** Payment, order, payout and task notices are high priority and kept for 24 hours if the phone is offline. Chat notices are kept for 6 hours, and everything else for 12.
- **Retries.** A push service that is busy or unreachable is retried once.
- **Tapping a notification** opens its page and marks the notice read.
- **Icons.** Android shows a one-colour Vetella badge in the status bar. Installed apps show the unread count on their icon where the device supports it.

### Delivery numbers

Admin analytics show pushes delivered, opened and failed in the selected period, and how many people currently have push on. The daily counts live in `workspace_private.push_stats` and hold no member details.

Supported push services are Chrome and Android (FCM), Firefox, Apple (Safari and installed iPhone or iPad apps) and Microsoft Edge (Windows). On iPhone and iPad, members must add Vetella to the Home Screen and enable notifications from the installed app.

## Deployment

Vercel builds pushes to `main` for the production site at https://vetella-data-services.vercel.app. The full curriculum and workspace credentials are managed in the Vercel project environment.


## Follow-up team

Apply `db/project-team.sql` after `db/project-checkins.sql`. New sign-ups are no longer shared out automatically: they wait in Project operations → Assign until a project admin or the CEO assigns them, with a suggested split by effort and free places.

- **Effort score** (last 7 days, out of 100): 50 for people reached, 20 for feedback logged, 20 for steady days and 10 for people who came back. The weights live in `workspace_private.ops_standing`.
- **Limits**: a score of 60 earns 5 more places every 3 days. After the quiet period (3 days by default) an admin is asked if everything is OK. A day later the limit is halved and people they never contacted return to Assign. People already contacted are never moved automatically. Admins can mark themselves away for up to 14 days. Leads can change this under Team rules.
- **Contacts** are recorded when an admin opens Call, WhatsApp or Email from a contributor's page, sends a private chat message, or names a channel in a report. Opening a call link does not prove the call was answered.
- **Pay**: follow-up admins share their 21% by the number of people approved (`db/project-earnings-approved.sql`, applied after `db/project-earnings.sql`). Each approval counts in one client payment only.
- **Time active** counts minutes with Project operations open and in use. Time spent inside WhatsApp or on a call is not included.

## TrainPlex status

Each True Face person has a TrainPlex status, photo counts and money line. Without a saved status they show **Not yet joined**, **No uploads made** and **No money earned**; nothing is stored until someone updates them.

- Apply `db/true-face-trainplex-status.sql` after `db/true-face-trainplex.sql` and `db/project-team.sql`. It is safe to run again.
- Owners, studio admins and project admins can update everyone. Follow-up admins can update the people assigned to them, from the person's page. Contributors only read their own.
- Leads can paste rows from the vendor page in the TrainPlex tab. TrainPlex's "Accepted" is saved as **Sent to QC** and counts as $4 earned, but not paid yet.
- Only **Approved & paid** shows as paid. Earned here is a status label: a TrainPlex status never approves a Vetella submission, balance or referral.
- Every change is kept in `workspace_private.true_face_changes`.

## Task operations

- Pick any Academy requirements and require an admin eligibility decision when a task needs screening. Pending and declined applicants cannot join. Changing screening questions or criteria requires a fresh application from contributors who have yet to start.
- Set one submission per contributor for a one-off task or up to 100 for repeat work. Optional opening and closing dates use Kampala time. A requested revision reuses its original submission, including after the deadline.
- Task rewards and billing default to USD, with UGX available for local work. Existing records without a currency are treated as UGX. Currency is fixed after work starts, and balances are shown separately by currency. Set contributor rewards per approved submission and choose a client billing rate per approval, once per contributor, or once per task. Each submission keeps the rate and reward in effect when it was sent for review. Task finances show approved billable work, contributor shares and payouts due, and Vetella's share before other costs. Reconcile actual receipts separately.
- Started contributors can open a discussion from the task. Tasks linked to the same project share a discussion. A private thread is visible to its contributor and Vetella admins, and replies inherit that audience.

## Next.js frontend preview

Run `npm ci` with Node 24 and `npm run preview` in a POSIX shell. Open
http://localhost:3000/ for public pages, /workspace for the dashboard,
or /workspace/courses?previewRole=admin for course management and editing.
Use the preview links to switch between sample roles. Run `npm test`
after the build to include generated route and asset checks.

Vercel preview builds replace the cloud adapters in dist with local example
data and disable both API handlers. No credentials are needed. Discussion
messages disappear on reload. Other server writes and verification are
disabled. Use only sample information. The production entry points and
authorization rules must be tested separately before switching over.

The build compiles existing public HTML content into App Router pages with
React navigation and shared layout. Contributors, admins and clients use
one /workspace shell. The session determines the dashboard and available
sections. Old portal URLs and /mobile redirect to /workspace. React renders
the navigation, contributor dashboard, task details and profile forms.
Specialist panels still use shared JavaScript view builders and handlers.
Run npm start for the local Next.js export with development API handlers.

## Upcoming opportunities: pay and early bonus

An Upcoming opportunity has two switches. You'll find them on the last step of the task builder, and they are also available to the assistant tools as `earlyBonus` and `payPending`.

- **10% early bonus** (on by default). Turn it off to pay the base rate only. Once someone has reserved with the bonus, it stays on.
- **Pay to be confirmed.** Opens reservations before the rate is agreed. Any pay entered shows as an estimate, and the rate may change. Pilots can still run. **Confirm & publish** stays blocked until an admin enters the final rate and unticks the switch in Edit terms. Everyone who reserved then gets an "Opportunity · pay confirmed" notice. After that the rate can only go up.

## Tracks

Contributors pick the kinds of work they want. There are four Tracks: Language & Transcription, Egocentric & Video Collection, Annotation, and AI/ML Evaluation. They are defined in `public/assets/tracks.js`.

- **Matching.** A Track is a "Good match" when one of the person's profile specialties belongs to it. Anyone can join any Track. A Track that doesn't match yet lists Academy courses that build the skills.
- **Joining.** Each member ticks off the Track's equipment list and sends a sample through `track-sample`. Video and audio go in as share links (Google Drive, Dropbox or OneDrive), and the form explains how to make a link public. Each person gets three attempts.
- **Review.** Admins get a "Track sample to review" notice. They mark each sample **Qualified** or **Try again** on the Tracks page (`track-review`), and another admin must review an admin's own sample. Qualified is a badge only; it never blocks joining or applying.
- **Forums.** Each Track has a forum in Chats (`@track:<id>`, from `server/tracks.sql`), open to its members and admins. Messages show names and sign-in profile pictures. Members can start conversations and reply, and replies alert the original poster.
- **Tasks.** A task belongs to a Track through its type or specialty, or an admin's choice in the builder ("Track forum"). Open tasks are pinned to the top of that Track's forum, and members get a "New in <Track>" notice when one is published.
