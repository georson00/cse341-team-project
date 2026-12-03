# W06 Final Demonstration: Job Interview Preparation - Portfolio

## Two-Person Demonstrations
1. Name:
   Date:
   Insight:

2. Name:
   Date:
   Insight:

## Video Demonstration (< 7 Minutes)
- Video Link (verified in incognito/private browser):

## 6-Part Demonstration Walkthrough Notes
1. Web Services vs. SSR: JSON API endpoints decouple clients/tests from HTML rendering; trade-offs include separate client-server contracts/auth/network calls vs. single-pass SSR HTML rendering.
2. Personal MVC Code & Maintainability: Separating models, controllers/routes, and views/scripts keeps schema, request/query handling, and presentation isolated so changes in one layer do not force broad rewrites.
3. HTTP Status Codes & Rationale: Returning status codes such as 200 (success/empty valid query), 400 (invalid query/input), 401/403 (auth/permission), 404 (not found), and 500 (server error) gives clear client and test signals.
4. Route Authentication & Unauthorized Access Prevention: Session/role middleware and session regeneration (req.session.regenerate()) block unauthenticated or unauthorized callers before reaching protected handlers or mutations.
5. Pagination, Filtering, Search & MongoDB Querying: Express reads/validates req.query params (page, limit, sort, search/filter fields) and applies matching query filters, sort order, and pagination to MongoDB.
6. Personal API Test Code, Rationale & Future Tests: Vitest + Supertest tests in tests/trains.test.js verify normal responses, seeded/inserted records, pagination, search/filter, ascending/descending sort, empty 200 matches, and 400 validation errors; extra time would add boundary limits, auth/role edge cases, and broader endpoint integration tests.
