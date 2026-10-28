import cron from 'node-cron';
import { sendDueReminders } from '../services/amcVisit.service.js';
import { logger } from '../../../utils/logger.js';

/**
 * Reminds the customer and the contractor about an AMC maintenance visit that is coming up.
 * Once a day is enough — a visit is a calendar date — and each visit is reminded only once
 * (tracked on the visit itself). Deliberately not behind the module kill-switch: visits of
 * contracts already signed must keep being honoured.
 */
export function startAmcVisitReminderCron() {
    cron.schedule('0 8 * * *', async () => {
        try {
            const sent = await sendDueReminders();
            if (sent) logger.info(`[amc] visit reminders sent: ${sent}`);
        } catch (error) {
            logger.error(`[amc] visit reminder sweep failed: ${error.message}`);
        }
    });
    logger.info('[amc] visit reminder cron scheduled (daily 08:00)');
}
