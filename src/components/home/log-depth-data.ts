import type { EntryKind } from "@/daily/types";

/** A quarter of someone's log: how many days ago, what kind, what they wrote, and how many times they have since said it still holds. */
export const PAST: Array<[ago: number, kind: EntryKind, text: string, confirmed?: number]> = [
  [1, "worked", "Moved the invoice job off the web server"], [1, "learned", "The staging database is a week behind production"], [1, "task", "Ask Priya who owns the export script"],
  [2, "worked", "Upgraded Next to 16 and fixed the image config"], [2, "decided", "Feature flags live in the repo", 1], [2, "learned", "Safari was dropping our login cookie"],
  [3, "worked", "Wrote down what to do when the queue gets stuck"], [3, "learned", "Stripe retries a webhook for three days"], [3, "worked", "Made the page load 90 kB lighter"],
  [4, "decided", "Every table records when a row was made", 2], [4, "worked", "Paired with Sam on the search ranking"], [4, "task", "Turn on the slow query log"],
  [7, "worked", "Found why the site went down at night"], [7, "learned", "Postgres is slow when a search starts with a wildcard"], [7, "worked", "Added a retry to the email sender"],
  [8, "decided", "Errors go to one channel, not five", 1], [8, "worked", "Rewrote the login test, it runs twice as fast"], [8, "learned", "Redis filled up because nothing ever expired"],
  [9, "worked", "Filled in the missing country codes"], [9, "task", "Delete the old billing endpoint in January"], [10, "worked", "Shipped search filters to everyone"],
  [10, "decided", "No deploys after four on Fridays", 3], [11, "learned", "The mobile app caches settings for a day"], [11, "worked", "Fixed the timezone bug in weekly reports"],
  [14, "worked", "Split the worker into fast and slow queues"], [14, "learned", "Screenshots need to wait for the fonts"], [15, "decided", "Public links never show our real ids", 2], [15, "worked", "Removed the unused analytics script"],
  [16, "worked", "Wrote a test for the double charge"], [16, "learned", "Our CDN changes some headers on the way out"], [17, "task", "Check the backup restores"],
  [18, "worked", "Fixed the wrong dates on the pricing page"], [18, "learned", "Dates on the server are UTC"],
  [21, "worked", "Moved secrets out of the build step"], [21, "decided", "Every error shows an id you can look up", 1], [22, "worked", "Profiled the dashboard, one query took 80%"], [22, "learned", "The upload limit is set in two places"],
  [24, "decided", "Request timeout is 5 seconds"], [24, "worked", "Measured the slowest good request, 3.1 seconds"], [25, "worked", "Cleaned up the flaky checkout test"],
  [28, "learned", "The free plan has no log retention"], [28, "worked", "Set up alerts for the payment queue"], [29, "decided", "Every database change must be safe to run twice", 1],
  [30, "learned", "Clearing the cache does not refresh old pages"], [30, "worked", "Chased a stale page for an hour"], [32, "worked", "Added pagination to the audit log"], [32, "learned", "Sessions survive a deploy, live chats do not"],
  [35, "decided", "Tests run against a real database", 2], [36, "worked", "Dropped a date library we no longer need"], [37, "learned", "GitHub cancels a workflow after six hours"],
  [39, "decided", "Use npm in the monorepo"], [39, "worked", "Merged the two config packages"], [42, "worked", "The image service now starts twice as fast"], [43, "learned", "Uploaded files are listed A to Z, capitals first"],
  [45, "decided", "Prices are stored in cents", 3], [46, "worked", "Found the memory leak in the socket server"], [49, "learned", "The queue can send the same message twice"],
  [51, "decided", "Store sessions in Redis"], [51, "worked", "Set up Redis for the job queue"], [53, "worked", "First version of the search page"], [56, "learned", "The payments team ships on Tuesdays"], [58, "decided", "One repo for web and workers", 1],
  [60, "worked", "Read the old billing code end to end"], [63, "learned", "Support answers from the audit log"], [66, "worked", "Set up my laptop and the test database"], [70, "decided", "Start with one region", 1], [74, "worked", "First commit"],
];
