/**
 * Staff land on the admin dashboard by default. A staff user who is also a member can switch to the
 * member app; that choice is remembered for this browser tab only (sessionStorage).
 */
const KEY = 'msblr_member_view';

export function wantsMemberView(): boolean {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setMemberView(on: boolean): void {
  try {
    if (on) sessionStorage.setItem(KEY, '1');
    else sessionStorage.removeItem(KEY);
  } catch {
    /* storage unavailable (private mode): staff simply land on /admin */
  }
}
