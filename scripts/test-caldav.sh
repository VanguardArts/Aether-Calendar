#!/usr/bin/env bash
# Run the CalDAV tests against a throwaway Radicale server.
# Needs Radicale: `pip install radicale`, or set RADICALE to its command.
set -euo pipefail
cd "$(dirname "$0")/.."
dir=$(mktemp -d)
port=${PORT:-5232}
echo "test:test" > "$dir/users"
${RADICALE:-python3 -m radicale} --server-hosts "127.0.0.1:$port" --storage-filesystem-folder "$dir/data" \
  --auth-type htpasswd --auth-htpasswd-filename "$dir/users" --auth-htpasswd-encryption plain \
  --logging-level warning &
pid=$!
trap 'kill $pid 2>/dev/null; rm -rf "$dir"' EXIT
for _ in $(seq 50); do curl -s "http://127.0.0.1:$port/" -o /dev/null && break; sleep 0.2; done
curl -sf -u test:test -X MKCALENDAR "http://127.0.0.1:$port/test/work/" -H "Content-Type: application/xml" --data \
  '<c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>Work</d:displayname><c:supported-calendar-component-set><c:comp name="VEVENT"/><c:comp name="VTODO"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>'
CALDAV_URL="http://127.0.0.1:$port/" npx vitest run tests/caldav.test.ts
