# Drill: Log detective

**Practises:** On the Job → *Terminal Essentials*, *curl & jq*; Project Bootcamp → *Debugging Across Lambdas, Queues & Tables*.

## The situation

> It’s 09:45. The pharmacy team says some patients didn’t get their follow-up invitation this morning. Your lead drops a log export from the three services involved into the team folder and asks: *"What happened?"*

`app.log` has one JSON object per line (structured logging), like a CloudWatch export:

```json
{"time":"2027-01-06T08:14:07Z","level":"ERROR","service":"notifications","msg":"email provider timeout","request_id":"req_7f3a2c","status":504,"duration_ms":3012}
```

Answer each question with **one command or pipeline** from this folder. Write your command down before checking `ANSWERS.md`.

You need `grep`, `sort`, `uniq`, `wc`, `head` (built in) and `jq` (`brew install jq` on a Mac).

## Questions

1. How many log lines are there?
2. How many of them are errors?
3. What are the **two** most common error messages, and how many times does each appear?
4. Which service logged the most errors?
5. Which HTTP status code appears most often on errors?
6. How many requests took longer than 1,000 ms?
7. Follow request `req_7f3a2c` through the services. In what order did it pass through them, and where did it fail?
8. **Data safety:** some lines leak personal data. How many, and what should happen next?

## Hints

- Counting matches: `grep -c`.
- "Most common X": extract X, then `sort | uniq -c | sort -nr | head`.
- jq reads one JSON object per line just fine: `jq -r 'select(.level=="ERROR") | .service' app.log`.
- Numbers in jq: `select(.duration_ms > 1000)`.
- An email address looks like `something@something.something`: try `grep -E`.

## Stretch

- Show errors per minute between 08:00 and 08:30 (`jq -r '.time[0:16]'` gives the minute).
- Produce a CSV of all errors with `time,service,msg,status` using jq’s `@csv`.
- Write the same analysis as a tiny Go program reading the file line by line with `bufio.Scanner` and `encoding/json`.
