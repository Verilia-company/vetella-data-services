// Change this identifier whenever the notices or consent terms change.
export const policyVersion = "2026-12-15.1";
export const agreements = [
  ["consent", "I consent to Vetella using my account and profile information to run my workspace.", "Workspace consent", "/privacy#consent"],
  ["dataPolicy", "I agree to follow the data handling policy.", "Data handling policy", "/privacy#data"],
  ["privacyPolicy", "I have read the privacy policy.", "Privacy policy", "/privacy#privacy"],
];

export function consentFields() {
  return '<fieldset class="consent-fields"><legend>Consent &amp; privacy</legend>' +
    '<p>Review each document before continuing. Links open in a new tab.</p>' +
    agreements.map(([key, text, title, url]) =>
      '<div><a href="'+url+'" target="_blank" rel="noopener noreferrer">'+title+'</a>'+
      '<label><input type="checkbox" name="'+key+'" value="'+policyVersion+'" required><span>'+text+'</span></label></div>'
    ).join('') + '<label data-optional-analytics><input type="checkbox" name="analytics" value="yes"><span>Optional · Share pseudonymous usage events with PostHog. Change anytime under More.</span></label><small>Version '+policyVersion+' · You can stop here or contact info@vetella.tech with questions.</small></fieldset>';
}
