import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5000/api/v1';

export const options = {
  stages: [
    // Stage 1: 50 virtual users
    { duration: '30s', target: 50 },
    { duration: '1m', target: 50 },
    // Stage 2: 100 virtual users
    { duration: '30s', target: 100 },
    { duration: '1m', target: 100 },
    // Stage 3: 500 virtual users
    { duration: '30s', target: 500 },
    { duration: '1m', target: 500 },
    // Ramp down
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<500'],
  },
};

export function setup() {
  const res = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({
      email: __ENV.LOAD_EMAIL || 'admin@worksphere.local',
      password: __ENV.LOAD_PASSWORD || 'Admin@123',
    }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  const body = res.json();
  return { token: body?.data?.accessToken || '' };
}

export default function (data) {
  const params = {
    headers: {
      Authorization: `Bearer ${data.token}`,
    },
  };

  const healthRes = http.get(`${BASE_URL}/health`);
  check(healthRes, { 'health status is 200': (r) => r.status === 200 });

  const dashRes = http.get(`${BASE_URL}/dashboard`, params);
  check(dashRes, { 'dashboard status is 200': (r) => r.status === 200 });

  const empRes = http.get(`${BASE_URL}/employees?page=1&limit=10`, params);
  check(empRes, { 'employees status is 200': (r) => r.status === 200 });

  sleep(1);
}
