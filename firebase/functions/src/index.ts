import * as admin from 'firebase-admin';

admin.initializeApp();

// Export all scheduled functions
export { reminders } from './scheduled/midnight-run';

// Hard spending cap: detaches billing when the budget is exceeded
export { cap } from './cap';

// Add other triggers here as needed
