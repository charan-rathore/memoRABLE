Which queue should we use?

Problem
We lose about 40 jobs a day when a worker restarts.

Options
- Keep Redis lists. No new service, but jobs can still be lost.
- RabbitMQ. Rejected because nobody here has run it.
- Postgres table. Slower, but we already back it up.

We are going with the Postgres table. It handles 900 jobs a second in our test and we need 60.

Lena will move the email jobs first, then Theo moves reports the week after.

It could get slow if the table is never cleaned.
