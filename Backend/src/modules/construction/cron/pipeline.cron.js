import { checkOpenPayments } from '../services/materialPayment.service.js';
import { sweepCredits } from '../services/supplierWallet.service.js';
import { expireOffers } from '../services/firstAccept.service.js';
import { expireEnquiries } from '../services/supplierDispatch.service.js';
import cron from 'node-cron';
import {
    expireStalePackageOffers, remindExpiringPackageOffers, escalateUnassignedRequests,
} from '../services/packageDispatch.service.js';
import { escalateStaleApprovals, remindWaitingCustomers, findDelayedStages, markStagesAlerted } from '../services/stage.service.js';
import { releaseDueRetentions, reconcileAllProjects } from '../services/handover.service.js';
import { recalculateAllScores } from '../services/score.service.js';
import { notify } from '../services/notify.service.js';
import { alertOverdue } from '../services/sla.service.js';
import { remindOldPrices } from '../services/supplierPrice.service.js';
import { sendDailyReminders } from '../services/dailyUpdate.service.js';
import { sendWeeklySummaries } from '../services/weeklySummary.service.js';
import { isAnyModuleEnabled } from '../../../core/modules/moduleEnabled.service.js';
import { logger } from '../../../utils/logger.js';
import { customerProjectBase } from '../utils/packageLinks.js';

/**
 * Keeps site-visit requests moving (packages, budget-friendly services and
 * their contractor offers).
 *
 * Paid site-visit requests nobody answered in time need to move on to the next
 * batch of contractors — an unanswered offer is the slowest possible non-answer,
 * so it is reclaimed and offered further down the ranking.
 *
 * Every 15 minutes: response windows are measured in hours, so a daily sweep
 * would waste most of a day, and a per-minute one would be pointless load.
 */
export function startConstructionPipelineCron() {
    cron.schedule('*/15 * * * *', async () => {
        try {
            if (!(await isAnyModuleEnabled(['construction', 'amc']))) return;

            // Remind BEFORE expiring, and not in parallel: an offer that lapses this run
            // should not be nudged in the same breath.
            await remindExpiringPackageOffers().catch((err) => {
                logger.warn(`[construction] package offer reminders failed: ${err.message}`);
            });

            await escalateUnassignedRequests().catch((err) => {
                logger.warn(`[construction] unassigned request sweep failed: ${err.message}`);
            });
            await sweepCredits().catch((err) => {
                logger.warn(`[construction] supplier wallet sweep failed: ${err.message}`);
            });
            await alertOverdue().catch((err) => {
                logger.warn(`[construction] deadline sweep failed: ${err.message}`);
            });
        } catch (error) {
            logger.error(`[construction] pipeline sweep failed: ${error.message}`);
        }
    });
    // Site-visit offers ring for a minute, so their sweep cannot wait fifteen.
    cron.schedule('* * * * *', async () => {
        try {
            if (!(await isAnyModuleEnabled(['construction', 'amc']))) return;
            const { expired } = await expireStalePackageOffers();
            if (expired) logger.info(`[construction] ${expired} site visit(s) had offers lapse`);
            await expireEnquiries();
            await expireOffers();
            await checkOpenPayments();
        } catch (error) {
            logger.error(`[construction] offer sweep failed: ${error.message}`);
        }
    });
    logger.info('[construction] pipeline cron scheduled (every 15 minutes, offers every minute)');
}

/**
 * Daily project sweep — the jobs that keep money and schedules honest.
 *
 *   Stale approvals   (10:00 India time.) BRD Q13. A customer who goes quiet must not be able to
 *                     withhold a contractor's payment indefinitely, so the stage
 *                     is flagged for supervisor review. Auto-approval only runs
 *                     if the platform has explicitly opted into it.
 *   Delay alerts      BRD C18. "Small delays get discussed early instead of
 *                     becoming big arguments later."
 *   Retention         BRD §13 step 7. Released once the defect liability period
 *                     ends, so nobody has to chase it.
 *   Reconciliation    BRD §13. "Held, released and pending amounts must always
 *                     add up exactly to the agreed project price." This is the
 *                     job that proves it, and it REPORTS rather than repairs —
 *                     money drifting is a thing a person should look at.
 *
 * 03:00 daily, half an hour after the document expiry sweep so the two never
 * contend for the same connection pool.
 */
export function startConstructionProjectCron() {
    cron.schedule('0 3 * * *', async () => {
        try {
            if (!(await isAnyModuleEnabled(['construction', 'amc']))) return;

            const [retentions, reconciliation] = await Promise.all([
                releaseDueRetentions(),
                reconcileAllProjects({ repair: false }),
            ]);

            // BRD C18 — tell both sides once, not every night.
            const delayed = await findDelayedStages();
            for (const stage of delayed) {
                const project = stage.projectId;
                if (!project) continue;
                const message = `"${stage.name}" passed its target date of `
                    + `${new Date(stage.targetDate).toLocaleDateString('en-IN')}.`;
                await Promise.all([
                    notify({
                        ownerType: 'USER',
                        ownerId: project.customerId,
                        source: 'STAGE_DELAYED',
                        title: 'A stage is running late',
                        message,
                        link: customerProjectBase(project),
                        metadata: { projectId: String(project._id), stageId: String(stage._id) },
                    }),
                    notify({
                        ownerType: 'CONTRACTOR',
                        ownerId: project.contractorId,
                        source: 'STAGE_DELAYED',
                        title: 'A stage is past its target date',
                        message,
                        link: `/contractor/projects/${project._id}`,
                        metadata: { projectId: String(project._id), stageId: String(stage._id) },
                    }),
                ]);
            }
            await markStagesAlerted(delayed.map((s) => s._id));

            if (retentions.released || delayed.length) {
                logger.info(
                    `[construction] project sweep: ${retentions.released} retention(s) released, `
                    + `${delayed.length} delay alert(s)`,
                );
            }
            if (reconciliation.drifted.length) {
                logger.error(
                    `[construction] ${reconciliation.drifted.length} project(s) have money drift — `
                    + 'investigate before it compounds',
                );
            }
        } catch (error) {
            logger.error(`[construction] project sweep failed: ${error.message}`);
        }
    });
    // 10:00 India time: these reach people's phones, so not in the night with the rest.
    cron.schedule('0 10 * * *', async () => {
        try {
            if (!(await isAnyModuleEnabled(['construction', 'amc']))) return;
            await remindOldPrices().catch((error) => logger.error(`[construction] price reminder failed: ${error.message}`));
            const { reminded } = await remindWaitingCustomers();
            const { escalated, autoApproved } = await escalateStaleApprovals();
            if (reminded || escalated || autoApproved) {
                logger.info(`[construction] waiting approvals: ${reminded} reminded, ${escalated} escalated, ${autoApproved} auto-approved`);
            }
        } catch (error) {
            logger.error(`[construction] approval sweep failed: ${error.message}`);
        }
    }, { timezone: 'Asia/Kolkata' });
    // Hourly: the office picks the hour, and a restart must not lose the day's reminder.
    cron.schedule('5 6-22 * * *', async () => {
        try {
            if (!(await isAnyModuleEnabled(['construction']))) return;
            const { sent } = await sendDailyReminders();
            if (sent) logger.info(`[construction] ${sent} daily update reminder(s) sent`);
        } catch (error) {
            logger.error(`[construction] daily reminder sweep failed: ${error.message}`);
        }
    }, { timezone: 'Asia/Kolkata' });
    // Mondays 09:00 India time, when customers will actually read it.
    cron.schedule('0 9 * * 1', async () => {
        try {
            if (!(await isAnyModuleEnabled(['construction']))) return;
            const { sent } = await sendWeeklySummaries();
            if (sent) logger.info(`[construction] ${sent} weekly project update(s) sent`);
        } catch (error) {
            logger.error(`[construction] weekly update sweep failed: ${error.message}`);
        }
    }, { timezone: 'Asia/Kolkata' });
    logger.info('[construction] project cron scheduled (daily 03:00, weekly updates Monday 09:00 IST)');
}

/**
 * Nightly trust-score recalculation (BRD W18).
 *
 * Recalculated rather than incremented, so a missed or replayed event cannot
 * corrupt the number — the worst case is a score that is a day stale, and this
 * job is what fixes that.
 *
 * 03:30, half an hour after the project sweep: disputes resolved and retentions
 * released by that sweep are the inputs to this one, so it must run after it,
 * not alongside it.
 */
export function startConstructionScoreCron() {
  cron.schedule('30 3 * * *', async () => {
    try {
      if (!(await isAnyModuleEnabled(['construction', 'amc']))) return;
      const result = await recalculateAllScores();
      if (result.updated) {
        logger.info(
          `[construction] trust scores: ${result.updated}/${result.total} recalculated`
          + (result.failures.length ? `, ${result.failures.length} failed` : ''),
        );
      }
    } catch (error) {
      logger.error(`[construction] score sweep failed: ${error.message}`);
    }
  });
  logger.info('[construction] score cron scheduled (daily 03:30)');
}
