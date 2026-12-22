#!/usr/bin/env bash
# Usage: commit-identity.sh [old-commit] [new-commit]. Fails if a commit carries an email that is not the owner's or Claude's.
before="${1:-}"; after="${2:-HEAD}"
own='^(357662514\+)?g-avinash21@users\.noreply\.github\.com$'
known='^(noreply@anthropic\.com|noreply@github\.com|[0-9]+\+(github-actions|dependabot)\[bot\]@users\.noreply\.github\.com)$'
old_personal='d3e2cd815d83327fd8e76669506045c7d7e1bfd7be96268883b08127805b394a' # sha256 of the owner's own older address, so it is not written here
if [[ "$before" =~ ^0*$ ]] || ! git merge-base --is-ancestor "$before" "$after" 2>/dev/null; then range=(-n 20 "$after"); else range=("$before..$after"); fi
bad=0
while read -r c; do
  while read -r mail; do
    [ -z "$mail" ] && continue
    mail="${mail,,}"
    [[ "$mail" =~ $own || "$mail" =~ $known ]] && continue
    if [ "$(printf %s "$mail" | sha256sum | cut -d' ' -f1)" = "$old_personal" ]; then
      echo "::warning::${c:0:7} shows your personal email in public. On GitHub: Settings > Emails > tick 'Keep my email addresses private'."; continue
    fi
    echo "::error::${c:0:7} carries '$mail', which is not the owner or Claude. GitHub may credit a stranger. Correct the email of this commit."; bad=1
  done < <( { git show -s --format='%ae%n%ce' "$c"; git show -s --format=%B "$c" | grep -i '^co-authored-by:' | grep -o '<[^>]*>' | tr -d '<>'; } | sort -u )
done < <(git rev-list "${range[@]}")
[ "$bad" = 0 ] && echo 'All commits carry the right names.'
exit "$bad"
