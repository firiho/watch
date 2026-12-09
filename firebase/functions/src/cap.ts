import { onMessagePublished } from 'firebase-functions/v2/pubsub';
import * as admin from 'firebase-admin';

/**
 * Pub/Sub topic the Cloud Billing budget publishes to. Connect the budget to
 * this topic in Billing -> Budgets & caps -> (budget) -> Actions.
 */
const TOPIC = 'cap';

const BILLING_API = 'https://cloudbilling.googleapis.com/v1';

interface BudgetNotification {
  budgetDisplayName?: string;
  costAmount?: number;
  budgetAmount?: number;
  currencyCode?: string;
}

/**
 * Hard spending cap for the whole project.
 *
 * Cloud Billing publishes a budget status message to the topic several times a
 * day, whether or not a threshold was crossed. When the reported cost is above
 * the budget amount, this detaches the billing account from the project. That
 * stops every paid service (Firestore beyond the free quota, phone-auth SMS,
 * this project's functions) until billing is linked again by hand in the
 * console.
 *
 * Billing data lags by hours, so real spend can pass the budget before this
 * fires. Set the budget below the amount that would actually hurt.
 */
export const cap = onMessagePublished({
  topic: TOPIC,
  maxInstances: 1,
  memory: '256MiB',
}, async (event) => {
  const notification = event.data.message.json as BudgetNotification;
  const { costAmount, budgetAmount, budgetDisplayName, currencyCode } = notification;

  if (typeof costAmount !== 'number' || typeof budgetAmount !== 'number') {
    console.warn('Ignoring message that is not a budget notification', notification);
    return;
  }

  if (costAmount <= budgetAmount) {
    console.log(`Budget "${budgetDisplayName}": ${costAmount} of ${budgetAmount} ${currencyCode}. No action.`);
    return;
  }

  const projectId = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
  if (!projectId) {
    throw new Error('Cannot disable billing: project id is not set in the environment');
  }

  const { access_token: accessToken } = await admin.credential.applicationDefault().getAccessToken();
  const url = `${BILLING_API}/projects/${projectId}/billingInfo`;
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  const current = await fetch(url, { headers });
  if (!current.ok) {
    throw new Error(`Reading billing info failed: ${current.status} ${await current.text()}`);
  }
  const { billingEnabled } = await current.json() as { billingEnabled?: boolean };
  if (!billingEnabled) {
    console.log('Over budget, but billing is already disabled.');
    return;
  }

  // An empty billingAccountName detaches the billing account from the project.
  const disabled = await fetch(url, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ billingAccountName: '' }),
  });
  if (!disabled.ok) {
    throw new Error(`Disabling billing failed: ${disabled.status} ${await disabled.text()}`);
  }

  console.error(
    `BILLING DISABLED for ${projectId}: cost ${costAmount} ${currencyCode} exceeded budget ` +
    `"${budgetDisplayName}" (${budgetAmount} ${currencyCode}). Re-link billing in the console to restore service.`
  );
});
