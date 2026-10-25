#!/usr/bin/env bash
# Keep the scheduled workflows running. GitHub disables schedules in a public repository after
# 60 days without a commit. This re-enables both workflows on every run and, once the last commit
# is 45 days old, pushes an empty commit. Pushes made with the workflow token start no workflows.
# Needs: GH_TOKEN, GITHUB_REPOSITORY, and permissions "actions: write" and "contents: write".
set -euo pipefail

for wf in pages.yml selftest.yml; do
  if gh api -X PUT "repos/$GITHUB_REPOSITORY/actions/workflows/$wf/enable" >/dev/null; then
    echo "enabled $wf"
  else
    echo "could not re-enable $wf (continuing)"
  fi
done

last=$(git log -1 --format=%ct)
age=$(( ( $(date +%s) - last ) / 86400 ))
echo "last commit: $age days ago"
if [ "$age" -ge 45 ]; then
  git config user.name "github-actions[bot]"
  git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  git commit --allow-empty -m "keep-alive: $age days without a commit; scheduled workflows stay enabled"
  git push
fi
