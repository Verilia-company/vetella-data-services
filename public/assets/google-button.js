export function googleButton(join){
  const label=join?'Sign up with Google':'Sign in with Google';
  return '<button type="button" class="google-sign-in" data-login>'+label+'</button>';
}
