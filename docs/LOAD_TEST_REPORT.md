# WorkSphere Load Testing Guide & Report

## Progressive Load Test Plan (k6)
Script: `tests/load/worksphere-load.js`

- **Stage 1**: 50 Virtual Users (30s ramp-up, 1m hold)
- **Stage 2**: 100 Virtual Users (30s ramp-up, 1m hold)
- **Stage 3**: 500 Virtual Users (30s ramp-up, 1m hold)
- **Thresholds**:
  - Error rate (`http_req_failed`) < 2%
  - p95 response time (`http_req_duration`) < 500ms

## Execution Command
Run against a controlled staging or local Docker Compose environment:
```bash
k6 run -e BASE_URL=http://localhost/api/v1 tests/load/worksphere-load.js
```

## Recorded Results
- `k6` is not installed on the current development host, so live progressive load tests (`50`, `100`, `500` VUs) have not been executed on this machine yet.
- Once `k6` is installed (or run via `grafana/k6` Docker image), record the observed `http_reqs` (RPS), `http_req_duration` (avg & p95), and `http_req_failed` (%) in this table:

| Stage (VUs) | RPS | Avg Response Time | p95 Response Time | Error % |
| --- | --- | --- | --- | --- |
| 50 VUs | Pending run | Pending run | Pending run | Pending run |
| 100 VUs | Pending run | Pending run | Pending run | Pending run |
| 500 VUs | Pending run | Pending run | Pending run | Pending run |
