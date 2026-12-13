import type de from '../de/auth';

const auth: typeof de = {
  loginTitle: 'Sign in',
  signupTitle: 'Create account',
  signupPageTitle: 'Sign up',
  tagline: 'How visible is your brand in ChatGPT, Gemini, Claude & Google?',
  name: 'Name',
  email: 'Email',
  password: 'Password',
  passwordHint: 'At least 8 characters.',
  busy: 'One moment …',
  noAccount: 'No account yet?',
  signupLink: 'Sign up',
  haveAccount: 'Already have an account?',
  loginLink: 'Sign in',
  errors: {
    invalidCredentials: 'Incorrect email or password.',
    userExists: 'An account with this email already exists.',
    passwordTooShort: 'Your password needs at least 8 characters.',
    invalidEmail: 'Please enter a valid email address.',
    generic: 'Something went wrong. Please try again.',
  },
  exists: {
    text: 'We couldn’t create a new account with these details. Already have one? Sign in or reset your password.',
    login: 'Sign in',
    reset: 'Reset password',
  },
  purchase: {
    steps: 'Step 1 of 3 · Account → Order → Payment',
    title: 'Where should we send the report?',
    sub: 'With your email and password you can get back to your report and actions later.',
    product: (product: string, domain: string, price: string) => (domain ? `${product} for ${domain} · ${price} net` : `${product} · ${price} net`),
    submit: 'Continue to order',
  },
  signupForReport: 'Create an account to order your report',
  verifyHint: 'We’ll email you to confirm your address.',
  closed: {
    title: 'Sign-up is closed',
    text: 'New accounts can’t be created on this instance. Please contact the person who runs Askmetry here.',
    toLogin: 'Go to sign in',
  },
};
export default auth;
