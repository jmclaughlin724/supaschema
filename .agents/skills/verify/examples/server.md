# Verify a FastMCP change

Use `npm run fastmcp:list` to inspect the local server contract and `npm run fastmcp:status` to call the read-only status tool. Confirm the response is structured and the service advertises the affected tool. Exercise malformed arguments through the local client and confirm the call fails without changing data.

Run `npm run py:typecheck` and `npm run py:test` for the Python service. Record the client outcome separately from the test results.
