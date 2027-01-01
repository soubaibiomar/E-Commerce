#!/bin/sh
# Loads the credentials from the environment and the workflow from the repository, then starts n8n.
# It runs again only when one of them changed, so edits made in the n8n editor survive a restart.
set -eu
workflow=/zeytech/workflow.json
marker=/home/node/.n8n/zeytech-import.sha256
state=$( { cat "$workflow"; printf '%s|%s|%s' "$N8N_SERVICE_TOKEN" "$OLLAMA_BASE_URL" "$OLLAMA_MODEL"; } | sha256sum | cut -d' ' -f1)

if [ "$(cat "$marker" 2>/dev/null || true)" != "$state" ]; then
  umask 077
  file=$(mktemp)
  trap 'rm -f "$file"' EXIT
  node -e '
    const e = process.env;
    process.stdout.write(JSON.stringify([
      { id: "zeytechService01", name: "ZeyTech service token", type: "httpHeaderAuth", data: { name: "Authorization", value: "Bearer " + e.N8N_SERVICE_TOKEN } },
      { id: "zeytechOllama001", name: "Ollama on this computer", type: "ollamaApi", data: { baseUrl: e.OLLAMA_BASE_URL } },
    ]))' > "$file"
  n8n import:credentials --input="$file"
  node -e '
    const w = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    for (const n of w.nodes) if (n.type.endsWith(".lmChatOllama")) n.parameters.model = process.env.OLLAMA_MODEL;
    process.stdout.write(JSON.stringify(w))' "$workflow" > "$file"
  n8n import:workflow --input="$file"
  rm -f "$file"
  n8n publish:workflow --id=zeytechCommerceOs
  echo "$state" > "$marker"
fi
exec n8n start
