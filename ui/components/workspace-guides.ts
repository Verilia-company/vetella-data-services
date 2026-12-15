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
const roles:Record<Role,Guide[]>={
 contributor:[
 ["Tasks","Find a task and check eligibility",[
  "Complete your languages, location and skills in My profile. Open Tasks and choose a project to see its requirements, deadline and reward.",
  "Finish any required training or assessments. Answer the eligibility questions and apply if approval is required.",
  "Check the task for the decision. You can start once you meet all requirements and the task is open."
 ],"tasks","Find tasks","join application screening qualify work onboarding"],
 ["Account","Complete your contributor profile",[
  "Follow the profile prompt on Home or open My profile. Choose your primary language, country and specialty.",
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
 ["Earnings","Refer someone and earn 10%",[
  "Choose Refer on an eligible task. Share the personal link with someone who hasn’t already applied for or started that task.",
  "They must use your link for that task. A general invitation to the workspace does not earn a referral reward.",
  "Track progress in Referrals. Each approved paid submission on that task earns you 10% of its reward. If they earn $50, you earn $5 and they keep $50."
 ],"referrals","Track referrals","invite commission bonus"],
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
 ["Learning","Earn and use course referral points",[
  "Open Learn and select Refer & earn on a course. Send the personal link so the learner can accept your invitation.",
  "Qualifying paid purchases earn points based on the amount paid. For free courses the learner must earn a certificate.",
  "Check Learning points in My learning. Each point is worth UGX 100 towards course fees. Apply available points at checkout."
 ],"learning","View learning points","discount redeem wallet referral credits"],
 ["Learning","Download or share a certificate",[
  "Finish the course requirements while signed in. Check the completion section for any outstanding steps.",
  "Open Certificates from More or My learning. Choose the certificate to download it or share its verification link.",
  "Only share the public certificate link if you’re comfortable sharing the details it displays."
 ],"certificates","Certificates","award verify credentials pdf"],
 chats
 ],
 admin:[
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
