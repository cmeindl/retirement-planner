#!/usr/bin/env bash
# Before Bash or Read: ask (never silently block) for anything that touches production or secrets.
input=$(cat)
target=$(jq -r '.tool_input.command // .tool_input.file_path // empty' <<<"$input")
if grep -Eq '(cdk|npm run) deploy|cdk (destroy|bootstrap)|aws [a-z0-9-]+ (create|update|delete|put|admin|set|add|remove|start|stop|terminate|execute)|aws s3 (cp|sync|mv|rm)|(^|[ /])\.env|\.aws/credentials' <<<"$target"; then
  jq -n '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"ask",permissionDecisionReason:"Touches production, AWS or a secrets file"}}'
fi
