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

For a fresh environment, enable Neon Auth with Google and the Neon Data API. Register the browser origin in Neon Auth and under Authorized JavaScript origins in the Google Web OAuth client. Register the Neon callback URL with Google. Enable email/password and six-digit email verification in Neon Auth. Password recovery uses an emailed code. Apply server/studio.sql, server/workspace.sql and server/studio-access.sql in that order. Apply `server/workspace-discussion.sql` then `server/workspace-community.sql` and `server/workspace-chats.sql` after the workspace schema is installed or upgraded. Set `WORKSPACE_DISCUSSIONS=enabled` in the server environment after applying that migration. For an existing Course Studio installation, apply the latter two migrations to preserve its course data and administrators.

For a new database, use the database owner connection to insert the verified Google email of the first administrator into `studio_private.admins` with `accepted=true`. Store the email in lowercase. Subsequent administrators can be invited through Workspace → Users.

Generate a separate high-entropy secret for each database branch. Store its SHA-256 hexadecimal digest in workspace_private.control (singleton=true, key_hash=digest). Configure the matching raw WORKSPACE_SERVICE_KEY only in the Vercel server environment. WORKSPACE_ENV=development selects the development branch. Production uses the production branch by default. No credentials are distributed in this package.

## Operations

Client briefs, tasks, review history, specialist credentials, contributor progress, orders, discounts and enquiries use the database. A paid order opens access after an administrator records a verified payment reference. Refund and payout actions record transfers completed through the team's payment channel. Course content and quizzes are served through the API. The course editor uses the existing versioned publishing and invitation functions.

Local demonstration accounts have no standing in the connected workspace. A learner may import lesson tracking and practical text through the Academy backup control. Quiz credit is awarded by the server. Unsigned free-course practice and unfinished form drafts can be stored on a device.

## Deployment

Vercel builds pushes to `main` for the production site at https://vetella-data-services.vercel.app. The full curriculum and workspace credentials are managed in the Vercel project environment.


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
