# Uploads were down for 47 minutes

On 3 December 2026 nobody could upload files between 14:05 and 14:52 UTC. 1,280 uploads failed. No files were lost.

## What happened
- 14:05 A config change set the upload size limit to 0.
- 14:11 The first customer wrote in.
- 14:23 Alerts fired, 18 minutes after it started.
- 14:52 The change was rolled back and uploads worked again.

## Why
The limit is set in two places, and the deploy only checked one of them.

## What we are changing
- [x] Roll back the change
- [ ] Sam: read the limit from one place, by 10 December
- [ ] Priya: alert when uploads fail for more than 2 minutes, by 8 December

We will not add a manual approval step, because it would not have caught this.
