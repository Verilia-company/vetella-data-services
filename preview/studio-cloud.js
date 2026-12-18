// No provider, session cookies or remote credentials in design previews.
if (location.pathname === '/onboarding') {
  location.replace('/workspace?previewRole=contributor');
}
const selected = new URLSearchParams(location.search).get('previewRole');
if(['admin','client','contributor'].includes(selected))sessionStorage.setItem('previewRole',selected);
const role=location.pathname==='/workspace/courses/editor'?'admin':sessionStorage.getItem('previewRole')||'contributor';
export const person = {
  name:
    role === "admin" ? "Sam A." : role === "client" ? "Alex J." : "Amina Kato",
  email: role + "@example.org",
  role,
  skill: "Speech and transcription",
  languages: "English",
  availability: "Weekends",
  organisation: "Example Studio",
};
export function disabled() {
  throw Error("Design preview only. No changes were sent.");
}
export const auth = {
  getSession: async () => ({
    data: { user: location.pathname === "/auth" ? null : person },
  }),
  signOut: async () => ({}),
  signIn: { email: disabled },
  signUp: { email: disabled },
  emailOtp: {
    sendVerificationOtp: disabled,
    verifyEmail: disabled,
    resetPassword: disabled,
  },
};
export async function rpc(key) {
  if (key === "studio_access") return "admin";
  if (key === "studio_editions") return {};
  disabled();
}
