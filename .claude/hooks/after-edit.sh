#!/usr/bin/env bash
# After an edit: format the file and type-check, so mistakes do not use up CI minutes.
cd "$CLAUDE_PROJECT_DIR" || exit 0
file=$(jq -r '.tool_input.file_path // empty')
case "$file" in
  *.ts | *.tsx) npx prettier --write "$file" >/dev/null && { npm run -s typecheck >&2 || exit 2; } ;;
  *.mjs | *.js | *.json | *.css | *.md) npx prettier --write --ignore-unknown "$file" >/dev/null ;;
esac
