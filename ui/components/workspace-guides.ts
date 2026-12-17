export type Role="contributor"|"admin"|"client";
type Guide=[category:string,title:string,steps:string[],destination:string,action:string,keywords?:string];
const basics:Guide[]=[
 ["Account","Sign in or change Google accounts",[
  "Open Sign in and choose the Google account or email address you used to join.",
  "If another profile opens, go to More and sign out. Sign in again and check the email before completing your profile.",
  "For an email and password account, use the password reset option on the sign-in page. If you still can’t get in, contact Support using the email on your account."
 ],"/auth","Sign in","login password forgot access wrong account gmail"],
 ["Account","Edit your profile",[
  "Open My profile from More, or use Profile in the client navigation.",
  "Update the relevant fields and save your changes. If you also manage Vetella, your staff profile and contributor profile are separate."
 ],"profile","My profile","name details photo"],
 ["Account","Find notifications and follow up",[
  "Open the bell or choose Notifications in More.",
  "Open the relevant item to see its latest status. If an email is missing, check your spam folder and confirm which account you used."
 ],"notifications","Notifications","alerts inbox emails"],
 ["Account","Send a support request",[
  "Open Support, choose the topic and check your reply email. Give the request a short subject.",
  "Describe what you expected and what happened. Include the order reference or task name where relevant. Never include a PIN or password.",
  "Send the request and save the reference shown on screen. Use it if you follow up by email."
 ],"support","Get support","ticket enquiry contact help desk"],
 ["Account","Install the workspace on your phone",[
  "Open the installation page in your normal browser. If you opened a link inside another app, open it in your browser first.",
  "On Android, use Install app or Add to Home screen. On iPhone, open Safari, tap Share and choose Add to Home Screen."
 ],"/install","Install app","PWA download shortcut"],
 ["Account","Get help when a page won’t load",[
  "Check your connection and reopen the workspace in your browser. Keep a copy of unsent work before refreshing.",
  "If the problem continues, send Support the page name, device, approximate time and error message. Leave out passwords, codes and confidential project content."
 ],"support","Contact support","failed fetch error retry bug loading offline"]
];
const chats:Guide=["Chats","Send a message, private reply or attachment",[
 "Open Chats and select the task conversation. Shared messages are visible to members of that room.",
 "For a private question, choose the private option in the task chat before sending. Check the audience shown for replies, which inherit the original message’s visibility.",
 "Use the attachment button to add an allowed photo or file. Submit actual deliverables from the task so they enter review."
],"community","Open chats","community forum files photos upload admin"];
const referralGuides:Guide[]=[
 ["Referrals","Task rewards or course points?",[
  "Share a personal link from the specific task or course. A homepage link, flyer or ordinary share link alone won’t track a referral.",
  "Tasks earn money in the task currency. Courses earn learning points you can spend on course fees. You cannot withdraw points as cash.",
  "Referrals shows course history and task activity separately. A link click or a new account alone earns nothing."
 ],"referrals","See referral activity","cash bonus money commission invite link"],
 ["Referrals","How many points does a course payment earn?",[
  "We credit 20% of the confirmed amount after discounts and redeemed points, rounded down to whole points. Every full UGX 500 earns 1 point worth UGX 100.",
  "UGX 5,000 earns 10 points. UGX 15,000 earns 30. UGX 30,000 earns 60. UGX 50,000 earns 100.",
  "Friends can see different prices for the same course. If their final payment is UGX 12,400, you earn 24 points worth UGX 2,400. A purchase covered entirely by points or discounts earns zero."
 ],"referrals","View course history","pricing price test percentage fee relative discount coupon 20%"],
 ["Referrals","Will five referrals cover my course?",[
  "Divide your remaining course fee in UGX by 100 and round up. A UGX 50,000 course needs 500 points.",
  "Five friends paying UGX 50,000 each earn you 500 points. Five paying UGX 5,000 each earn you 50 points, worth UGX 5,000.",
  "You can combine points from different courses. Your available balance determines how much you can redeem."
 ],"referrals","Check points","5 friends unlock free course cost calculator"],
 ["Referrals","Track pending, cancelled and reversed points",[
  "Awaiting payment means an order exists. Learning means a free course invitation was accepted. Only Earned points count toward your balance.",
  "A cancelled order earns nothing. A refund reverses its referral points. If you spent them, future earnings cover the shortfall first.",
  "Points you use on a pending order are reserved. Payment spends them and cancellation releases them. Check the payment status before cancelling."
 ],"referrals","Check history","refund reversal negative missing balance reserved spent cancelled"],
 ["Referrals","When is a task referral paid?",[
  "Each approved paid submission on the linked task earns the referrer 10%, rounded to the nearest cent for USD or shilling for UGX. The contributor keeps the full reward.",
  "Two approved submissions worth $20 and $30 earn $5 in total. Applying, submitting or being asked for a revision does not trigger payment.",
  "Open Referrals to follow applications, submissions and approvals. Due means the reward is owed. Paid means the payout has been recorded. Check each currency separately."
 ],"referrals","Track task rewards","cash 10% repeat approval earnings commission payout status"],
 ["Referrals","Why is a referral missing?",[
  "Check the exact task or course and whether the person used the full personal link before applying, starting or ordering. Self-referrals and duplicate credit are excluded.",
  "An existing referral cannot be replaced by another link. A course order with no cash payment earns no paid referral points.",
  "For help, choose Earnings and referrals. Include the title, date, expected reward and status. Keep private links, PINs and passwords out of the message."
 ],"support","Contact support","invalid invitation broken link troubleshoot missing reward no credit"]
];
const roles:Record<Role,Guide[]>={
 contributor:[
 ["Tasks","Reserve an upcoming opportunity",[
  "Go to Tasks, open Upcoming opportunities and choose when you could start. Select Reserve for free. Use Mine to see your reservations.",
  "These projects are under discussion. A reservation gives priority consideration for pilots. Selection, work and earnings are never guaranteed. You do not need to buy a course to reserve.",
  "Update your availability while reservations are open. Release your spot before confirmation to withdraw and give up the bonus. If you already have a pilot invitation, contact Support."
 ],"opportunities","Upcoming opportunities","book booking interest waitlist reserve prebook"],
 ["Earnings","How do paid pilots and the early bonus work?",[
  "Check Notifications or open Mine in Upcoming opportunities. Review any assigned pilot, pay and requirements before starting. A closed project can still have an outstanding paid pilot.",
  "When production is confirmed, open the live task and complete screening. A reservation does not bypass eligibility or guarantee a production place.",
  "When an opportunity shows the early bonus, each approved pilot or production submission earns the reserved contributor 10% extra, rounded to a cent or shilling. A $20 base pays $22. Revisions do not earn a second bonus. If pay shows as to be confirmed, you are notified of the final rate before production. Check Earnings for the breakdown."
 ],"opportunities","Check my invitations","early bonus pilot payment approved submissions"],

 ["Referrals","Invite someone to a course",[
  "Open a course and choose Refer & earn. Copy the personal link or share the invitation. Send the link with any flyer.",
  "Ask your friend to sign in from the link before starting. For a paid course, keep Credit this invitation on purchase selected at checkout. Their price stays the same.",
  "For a free course, they must choose Accept invitation before starting. You earn 25 points once they earn the certificate."
 ],"/academy","Browse courses","share link free certificate invite friends"],
 ["Referrals","Redeem points at checkout",[
  "Check your available learning points. Open a paid course and apply any discount first.",
  "Enter whole points under Points to use or select the maximum. Review the remaining amount before ordering.",
  "If the balance is zero, no phone payment is needed. If it is between UGX 1 and 499, use fewer points to leave at least UGX 500 for Mobile Money or cover the whole fee."
 ],"/academy","Choose a course","wallet redeem minimum checkout discount credit"],
 ["Referrals","Refer someone to a task",[
  "Open Tasks and choose Refer on a published task with space available. Closed, full or individually assigned tasks cannot accept new referrals.",
  "Send the personal link to a new or existing contributor before they apply or start. Ask them to open it, sign in and complete any eligibility steps in the same tab.",
  "The referral is recorded when they apply or start through the invitation. Share a separate link for every other task."
 ],"tasks","Find a task","eligibility join link invite onboarding"],
 ...referralGuides,
 ["Tasks","Find a task and check eligibility",[
  "Complete your languages, location and skills in My profile. Open Tasks and choose a project to see its requirements, deadline and reward.",
  "Finish any required training or assessments. Answer the eligibility questions and apply if approval is required.",
  "Check the task for the decision. You can start once you meet all requirements and the task is open."
 ],"tasks","Find tasks","join application screening qualify work onboarding"],
 ["Account","Complete your contributor profile",[
  "Follow the profile prompt on Home or open My profile. Before applying, booking or referring, enter your name, country, region, city or town, phone with country code, preferred contact and availability. Select your main language and proficiency, specialty, skill level and whether you have done paid work in it.",
  "Add other languages, equipment and work preferences. Type in long dropdowns to narrow the choices.",
  "Save each section and check your profile progress on Home. Check individual task requirements separately."
 ],"profile","Complete profile","skills devices onboarding"],
 ["Tasks","Submit work or make a correction",[
  "Open your active task. Check the instructions, submission window and whether the task accepts one or multiple submissions.",
  "Enter the requested work or link, check that reviewers can access it and submit. Confirm that it appears in Submissions.",
  "If a revision is requested, read the feedback, reopen the task and submit the corrected work for another review."
 ],"submissions","My submissions","deliver revision rejected resubmit pending status"],
 ["Tasks","Request a skills assessment",[
  "Open Assessments and check the requirements for the skill you need.",
  "Provide the requested evidence. When an assessment is available, follow its instructions and submit your work.",
  "Check the review status before returning to the task."
 ],"assessments","Assessments","competency qualification"],
 ["Earnings","Check what you’ve earned",[
  "Open Submissions to confirm the work was approved. Sending work for review does not yet earn a reward.",
  "Open Earnings and compare the amounts owed and paid in each currency. Check your payout details in My profile.",
  "For a missing payment, include the task name, submission date, amount and currency in a support request."
 ],"earnings","View earnings","payout money balance salary owed dollars ugx usd"],
 ["Learning","Start a course or resume a lesson",[
  "Open Learn and search by title or specialty. Check the price, lessons and study time.",
  "Start a free course or enrol in a paid one. Use Continue learning to return to your next step.",
  "Complete the lessons, practical work and required assessments to qualify for a certificate."
 ],"learning","My learning","academy training videos courses"],
 ["Learning","Why is my course price different?",[
  "We test several prices for the same course. Sign in to see the price assigned to your account for that course.",
  "Your offer stays consistent across devices while the test runs. Check the final amount after any discount or points before you approve payment.",
  "If a payment is already pending, check the original order in Purchases."
 ],"learning","My learning","price test course cost UGX"],
 ["Learning","Pay by Mobile Money or check a pending payment",[
  "Open the course, check the total after points or discounts and enter the number that will pay.",
  "Approve the prompt on your phone. Enter your PIN only in your provider’s prompt.",
  "If access hasn’t opened, check Purchases and reopen the order. If you were charged, avoid paying again. Send Support your order reference, date and amount."
 ],"purchases","Check purchases","order receipt iotec momo refund airtel mtn debited checkout"],
 ["Learning","Download or share a certificate",[
  "Finish the course requirements while signed in. Check the completion section for any outstanding steps.",
  "Open Certificates from More or My learning. Choose the certificate to download it or share its verification link.",
  "Only share the public certificate link if you’re comfortable sharing the details it displays."
 ],"certificates","Certificates","award verify credentials pdf"],
 chats
 ],
 admin:[
 ["Operations","Post a task with ChatGPT",[
  "Open Task assistant and copy the prompt. Add the public brief, pay per approval, headcount, submission limit and deadline in ChatGPT. Keep client details and credentials private.",
  "Paste the JSON response, then select Review task. Draft stays private. Upcoming opens reservations with a 10% early bonus. Live opens applications immediately. All three use admin screening.",
  "Check My recent assistant posts if a request times out. Identical briefs return the original task. Edit the task under Tasks for advanced options."
 ],"agent","Open Task assistant","ai agent chatgpt connector post json create"],
 ["Account","Connect or disconnect the ChatGPT plugin",[
  "If your ChatGPT workspace supports custom MCP servers, add the server URL from Task assistant using OAuth and dynamic registration. Only approve a connection you initiated.",
  "Ask ChatGPT to preview your brief. Review the full terms before allowing post_task. The connection can post tasks and check your assistant posts. It cannot pay contributors or edit tasks.",
  "Open Task assistant and select Disconnect ChatGPT to revoke the grant. Previously published tasks remain available. The connection expires after 30 days."
 ],"agent","Manage ChatGPT access","revoke plugin oauth mcp admin connector"],

 ["Operations","Open reservations and invite a paid pilot",[
  "Create a paid task for all contributors. Use a public title and summary without client details. Set the contributor cap, base pay and screening rules. Select Post as upcoming at review. Turn off the 10% early bonus if it doesn’t fit the budget, or choose Pay to be confirmed if the rate isn’t agreed yet, then Open reservations.",
  "Open the pipeline. Review availability, profile and training readiness. Open pilot, expand the roster and select an eligible volunteer. Include one deliverable, deadline and acceptance criteria in the brief.",
  "Confirm the pilot rate before sending. Each invitation creates a separate assigned task with locked terms. Use Reviews and Task finances to approve and pay it even if the project falls through."
 ],"opportunities","Manage reservations","book upcoming opportunity pilot invitations"],
 ["Finance","Confirm or close an upcoming project",[
  "Check the forecast. It estimates production assuming both the early bonus and referral costs apply to all work. Reconcile separate pilot obligations in Task finances.",
  "If pay is still to be confirmed, open Edit terms, enter the final rate and untick Pay to be confirmed. Everyone who reserved is notified. Use Put on hold to pause new reservations. Reopen before confirming. Confirm & publish activates production, preserves early bonuses and sends a workspace notification. Screening and task capacity still apply.",
  "Close permanently if negotiations end without production. Existing pilots remain separate. Reservations alone create no payment."
 ],"opportunities","Open pipeline","conversion projected margin approval bonus cancel opportunity"],

 ["Referrals","Check and record a task referral payout",[
  "Open Referrals and filter rewards by Due. Match the task, contributor, referrer, approval and currency with the submission and task finances.",
  "Pay the referrer through your payout process. Record referral payout only after confirming receipt. Recording the payout does not send money.",
  "Check Paid before repeating any transfer. Keep the contributor’s own payment separate."
 ],"referrals","Review payouts","admin due paid reconcile finance commission"],
 ["Referrals","Audit course referral points",[
  "Open Referrals and check the course, referrer, date, status and points. Use the order reference in Orders to verify payment or refund.",
  "Base the calculation on the learner’s final payment. Never use the catalogue price or another learner’s offer.",
  "Free course rewards require certification. Check for cancellations and refunds before investigating a discrepancy."
 ],"referrals","Review course referrals","admin learning rewards refund order reconciliation"],
 ...referralGuides,
 ["Operations","Create a task and set eligibility",[
  "Open Tasks and create a task. Describe the deliverable, instructions and review criteria.",
  "Set the reward, currency and client billing terms. Choose one submission or a repeating schedule and check the limits.",
  "Add training or screening questions where needed. Check the requirements and publish when the task is ready."
 ],"tasks","Manage tasks","edit deadline recurring questions pricing"],
 ["Operations","Review contributors and submissions",[
  "Open a task to inspect participants, application status and screening answers where required.",
  "Open Reviews and select submitted work. Compare it with the brief before approving or requesting a revision.",
  "Give specific feedback for corrections. Approval can create a contributor payment obligation and a referral reward."
 ],"reviews","Open reviews","quality eligibility approve reject feedback"],
 ["Finance","Reconcile task revenue and payouts",[
  "Open Task finances. Review approved work, client billing, contributor rewards and referral amounts by currency.",
  "Compare the totals with your payment records. Only mark a payout paid after the transfer is complete."
 ],"payouts","Task finances","profit earnings money payments"],
 ["Operations","Invite another administrator",[
  "Open Users and find the administrator invitation form.",
  "Enter the exact Google account email and verify the recipient before sending the invitation. The recipient should sign in with that account."
 ],"users","Manage users","staff permissions invite admins"],
 ["Operations","Switch between admin and contributor",[
  "Open More and look under Active workspace. Select the workspace you want to use.",
  "Complete contributor setup if prompted. Switching applies across devices. Return to More to switch back."
 ],"more","Open More","role profile"],
 ["Learning","Create, edit and publish a course",[
  "Open Courses and choose Create course or Edit curriculum. Organise lessons, resources, videos and assessment questions.",
  "Save the draft and check its contents before publishing. Return to Courses to set pricing, visibility and catalogue order.",
  "Check the public catalogue to confirm learners can find the course."
 ],"courses","Manage courses","academy studio curriculum pricing"],
 ["Finance","Manage course discounts",[
  "Open Discounts and choose Create discount code. Select which course the discount applies to and set the percentage.",
  "Share the code with eligible learners. The discount is applied to the price shown to the learner.",
  "Use Pause code when the promotion ends. Existing orders keep their confirmed amounts."
 ],"discounts","Discounts","coupon promo code"],
 ["Finance","Monitor course price tests",[
  "Open Price tests and choose a course. Each learner sees one of four prices, from UGX 5,000 to UGX 50,000, for that course.",
  "Compare paid conversion and revenue per checkout view. Check pending orders, points-only orders and refunds before drawing conclusions.",
  "To stop testing a course, open Courses, expand Pricing and visibility, choose Fixed price, enter the price and save. Existing orders retain their amounts."
 ],"pricing","Price tests","ab testing experiment variants analytics"],
 ["Finance","Check a course payment or refund",[
  "Open Orders and search by receipt or learner email. Confirm the course, amount and payment status.",
  "Verify payment with the provider before confirming it manually. Recording a refund revokes the purchase. Complete the actual refund before recording it."
 ],"orders","Orders","sales pending mobile money iotec"],
 ["Operations","Respond to support requests",[
  "Open Enquiries and filter for New. Search by reference, email or topic to find the request.",
  "Review the description and reply to the supplied email through our support mailbox. Verify identity before discussing account details.",
  "Mark the enquiry handled once follow-up is complete. This action does not send a reply."
 ],"enquiries","View enquiries","tickets customer support help desk"],
 ["Projects","Manage a client project",[
  "Open Projects and review the client’s brief. Start scoping and send the proposed scope for approval.",
  "After approval, record project updates and release the delivery for review. Check the history for acceptance or requested changes."
 ],"projects","Projects","delivery client scope"],
 chats
 ],
 client:[
 ["Projects","Submit a project brief",[
  "Open Projects and start a new brief. Describe your dataset, expected volume, languages and delivery format.",
  "Include the timeline and examples of acceptance criteria. Use approved sharing methods for private materials.",
  "Submit the brief and check that the project appears in your list."
 ],"projects","Open projects","new client request dataset"],
 ["Projects","Review a scope and track production",[
  "Open your project and read the latest scope and updates in its history.",
  "When the scope is ready for approval, request changes or approve it to move into production."
 ],"projects","Review projects","status milestones progress"],
 ["Projects","Accept delivery or request changes",[
  "When the delivery is ready for review, open the project and inspect the files against the agreed scope.",
  "Request delivery changes with a clear explanation of any gaps, or accept the delivery to complete the project."
 ],"projects","Review delivery","download feedback files"]
 ]
};
export const guidesFor=(role:Role)=>[...roles[role],...basics];
