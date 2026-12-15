# curl & jq: answers

**1. Health check:** **200 OK**, and the request ID is in the **`X-Request-Id`** header.
```bash
curl -i http://localhost:8080/health
```

**2. How many orders?** **12**
```bash
curl -s http://localhost:8080/v1/orders | jq '.items | length'
# or: jq '.count'
```

**3. Delivered order IDs:** ord_1, ord_3, ord_5, ord_7, ord_10, ord_11
```bash
curl -s http://localhost:8080/v1/orders | jq -r '.items[] | select(.status == "delivered") | .id'
```

**4. Value of delivered orders:** 9,898 pence = **£98.98**
```bash
curl -s http://localhost:8080/v1/orders | jq '[.items[] | select(.status == "delivered") | .total] | add / 100'
```

**5. Missing order:** **404** with `{"message":"order not found"}`
```bash
curl -i http://localhost:8080/v1/orders/ord_99
```

**6. Auth and content type:** no token → **401**; token but no `Content-Type` → **415 Unsupported Media Type**.
```bash
curl -i -X POST http://localhost:8080/v1/orders -d '{}'
curl -i -X POST http://localhost:8080/v1/orders -H "Authorization: Bearer $TOKEN" -d '{}'
```
The order of checks matters: authentication first, then content type, then the body.

**7. Valid order:** **201 Created**, with `Location: /v1/orders/ord_13` (the number goes up each time you create one).
```bash
curl -i -X POST http://localhost:8080/v1/orders \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"patientId":"pat_9","items":[{"vmpId":"vmp-amlo","quantity":28}]}'
```

**8. Empty items:** **400** with `{"message":"patientId and at least one item are required"}`. The JSON is valid, but it fails the API’s validation rules.

**9. Dispatched orders:** **3**
```bash
curl -s 'http://localhost:8080/v1/orders?status=dispatched' | jq '.count'
```
Quote URLs with `?` in them, or the shell may treat `?` as a wildcard.

**10. Verbose output:** lines starting `>` are what curl sent, including `> Authorization: Bearer dev-token-123`. Anyone who sees a real token can use it until it expires, so always remove it before sharing.
