// Pass reminders are scheduled on the phone, so they're phone-only. The web version hides
// the switch (AccountScreen) and these do nothing.
export async function askToRemind() { return false; }
export async function syncReminders() { return 0; }
