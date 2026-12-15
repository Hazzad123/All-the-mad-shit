# Log detective: answers

Try each question first. There is usually more than one good command; these are the common ones.

**1. How many lines?** **325**
```bash
wc -l app.log
```

**2. How many errors?** **61**
```bash
grep -c '"level":"ERROR"' app.log
# or
jq -c 'select(.level=="ERROR")' app.log | wc -l
```

**3. Two most common error messages:** **email provider timeout (25)**, **customer profile unavailable (17)**. (Third place is a tie at 8.)
```bash
grep '"level":"ERROR"' app.log | grep -o '"msg":"[^"]*"' | sort | uniq -c | sort -nr | head -3
# or
jq -r 'select(.level=="ERROR") | .msg' app.log | sort | uniq -c | sort -nr | head -3
```

**4. Service with the most errors:** **notifications (27)**
```bash
jq -r 'select(.level=="ERROR") | .service' app.log | sort | uniq -c | sort -nr
```

**5. Most common error status:** **504 (25)**, a gateway timeout, matching the email provider timeouts.
```bash
jq -r 'select(.level=="ERROR") | .status' app.log | sort | uniq -c | sort -nr | head -1
```

**6. Requests over 1,000 ms:** **52**
```bash
jq -c 'select(.duration_ms > 1000)' app.log | wc -l
```

**7. Following req_7f3a2c:** medicine-followup (*invite sent*) → customer-profile (*fetched contact details*) → **notifications**, where it failed with **email provider timeout (504)** after about 3 seconds.
```bash
grep 'req_7f3a2c' app.log | jq -r '.time + "  " + .service + "  " + .msg'
```

**8. Leaked personal data:** **2 lines** in notifications log a patient’s email address (`sending invite to …@example.com`).
```bash
grep -E '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]+' app.log
```
Next steps: tell your lead, follow the incident process (logging personal data may need reporting), fix the log line to use IDs only, and agree how to handle the logs already written. Don’t copy those lines into Slack or a ticket.

## What happened this morning?

Most failures are **email provider timeouts in the notifications service** (504s, slow requests). Patients whose invitation hit a timeout weren’t emailed. Sensible next steps: check the provider’s status page and the timeout and retry settings; make sure failed sends go back to *pending* and are retried; and fix the log line that leaks email addresses.
