Postmortem: login errors on 18 November

Summary: For 26 minutes, one in five logins failed.

Timeline
--------
09:12 Deploy finished
09:15 Login errors climb to 21%
09:31 Mei turns off the new flag
09:38 Errors are back to normal

Root cause
----------
The new flag read a setting that did not exist in production.

Actions
-------
1. Mei to add a check for missing settings
2. Write a test for the flag being off
3. Raj: show the login error rate on the main dashboard by Friday
