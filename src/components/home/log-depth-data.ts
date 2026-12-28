import type { EntryKind } from "@/daily/types";

/** A quarter of someone's log: how many days ago, what kind, what they wrote, and how many times they have since said it still holds. */
export const PAST: Array<[ago: number, kind: EntryKind, text: string, confirmed?: number]> = [
  [1, "worked", "Moved the invoice job off the web server"], [1, "learned", "The staging database is a week behind production"], [1, "task", "Ask Priya who owns the export script"],
  [2, "worked", "Upgraded Next to 16 and fixed the image config"], [2, "decided", "Feature flags live in the repo", 1], [2, "learned", "Safari drops the cookie without SameSite"],
  [3, "worked", "Wrote the runbook for a stuck queue"], [3, "learned", "Stripe retries a webhook for three days"], [3, "worked", "Cut the bundle by 90 kB"],
  [4, "decided", "Every table gets a created_at column", 2], [4, "worked", "Paired with Sam on the search ranking"], [4, "task", "Turn on slow query logs"],
  [7, "worked", "Traced the 502s to a health check that was too strict"], [7, "learned", "Postgres won't use the index on a LIKE with a leading wildcard"], [7, "worked", "Added a retry to the email sender"],
  [8, "decided", "Errors go to one channel, not five", 1], [8, "worked", "Rewrote the login test, it no longer sleeps"], [8, "learned", "A Redis key with no expiry filled the cache"],
  [9, "worked", "Backfilled the missing country codes"], [9, "task", "Delete the old billing endpoint in January"], [10, "worked", "Shipped search filters to everyone"],
  [10, "decided", "No deploys after four on Fridays", 3], [11, "learned", "The mobile app caches settings for a day"], [11, "worked", "Fixed the timezone bug in weekly reports"],
  [14, "worked", "Split the worker into fast and slow queues"], [14, "learned", "Playwright waits for fonts before a screenshot"], [15, "decided", "Use UUIDs for public ids", 2], [15, "worked", "Removed the unused analytics script"],
  [16, "worked", "Wrote a test for the double charge"], [16, "learned", "Cloudflare strips the etag when it compresses"], [17, "task", "Check the backup restores"],
  [18, "worked", "Fixed the hydration mismatch on the pricing page"], [18, "learned", "Dates on the server are UTC"],
  [21, "worked", "Moved secrets out of the build step"], [21, "decided", "API errors always carry a request id", 1], [22, "worked", "Profiled the dashboard, one query took 80%"], [22, "learned", "The upload limit is set in two places"],
  [24, "decided", "Request timeout is 5 seconds"], [24, "worked", "Measured the slowest good request, 3.1 seconds"], [25, "worked", "Cleaned up the flaky checkout test"],
  [28, "learned", "The free plan has no log retention"], [28, "worked", "Set up alerts for the payment queue"], [29, "decided", "Write migrations that can run twice", 1],
  [30, "learned", "revalidateTag only purges the Data Cache"], [30, "worked", "Chased a stale page for an hour"], [32, "worked", "Added pagination to the audit log"], [32, "learned", "Sessions survive a deploy, sockets don't"],
  [35, "decided", "Tests run against a real database", 2], [36, "worked", "Dropped moment for the built-in Intl"], [37, "learned", "GitHub cancels a workflow after six hours"],
  [39, "decided", "Use npm in the monorepo"], [39, "worked", "Merged the two config packages"], [42, "worked", "Halved the cold start of the image service"], [43, "learned", "S3 lists objects in byte order"],
  [45, "decided", "Prices are stored in cents", 3], [46, "worked", "Found the memory leak in the socket server"], [49, "learned", "The queue delivers a message at least once"],
  [51, "decided", "Store sessions in Redis"], [51, "worked", "Set up Redis for the job queue"], [53, "worked", "First version of the search page"], [56, "learned", "The payments team ships on Tuesdays"], [58, "decided", "One repo for web and workers", 1],
  [60, "worked", "Read the old billing code end to end"], [63, "learned", "Support answers from the audit log"], [66, "worked", "Set up my laptop and the test database"], [70, "decided", "Start with one region", 1], [74, "worked", "First commit"],
];
